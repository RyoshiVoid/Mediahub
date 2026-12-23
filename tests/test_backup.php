<?php
require __DIR__.'/lib.php';

$sb = t_sandbox();

// Two fake video files and their library rows (no ffmpeg is needed for backup/restore).
@mkdir($sb.'/storage/videos/Folder', 0777, true);
file_put_contents($sb.'/storage/videos/Folder/a.mp4', 'A');
file_put_contents($sb.'/storage/videos/Folder/b.mp4', 'B');

$original = [
    'settings-sync.json' => ['theme' => 'midnight', 'quality' => 720],
    'collections.json' => ['set1' => ['name' => 'Favourites', 'items' => [1, 2]]],
    'mstate.json' => ['favs' => ['Manga/One' => ['s' => 'reading', 't' => 1700000000]], 'recent' => ['Manga/One']],
    'mtags.json' => ['Manga/One' => [['tag' => 'x', 'lvl' => 0]]],
    'mnames.json' => ['Manga/One' => 'One'],
    'mmarks.json' => ['Manga/One' => [['i' => 2, 't' => 'mark']]],
    'mtagtypes.json' => ['x' => 'tag'],
    'vtagtypes.json' => ['alpha' => 'u112233'],
    'tagkinds.json' => ['alpha' => 'tag', 'beta' => 'cat'],
    'tags.json' => ['Folder/a.mp4' => ['alpha', 'beta'], 'Folder/b.mp4' => ['gamma']],
    'favs.json' => ['Folder/a.mp4' => ['s' => 'favorite', 't' => 123456], 'Folder/b.mp4' => ['s' => 'later', 't' => 123457]],
    'vstate.json' => ['pos' => ['1' => ['t' => 123, 'u' => 1000], '2' => ['t' => 456, 'u' => 2000]]],
    'vmarks.json' => ['m' => ['1' => [['i' => 5, 't' => 'intro']], '2' => [['i' => 7, 't' => 'outro']]]],
    'vsegments.json' => ['s' => ['1' => [[0, 10], [20, 30]], '2' => [[5, 15]]]],
    'stats.json' => ['days' => ['2026-01-01' => ['views' => 2]], 'vid' => ['1' => ['w' => 1], '2' => ['w' => 2]], 'man' => ['Folder/a.mp4' => ['w' => 3]]],
];

// Let the first run create the schema first: its migrations may schedule their own tags.json/favs.json
// backup at shutdown, which must not overwrite the fixture files written for this test.
t_cli_ok($sb, "require 'Video/lib/db.php'; echo (int)\$db->query('PRAGMA user_version')->fetchColumn();", 'initialize the Video database');
foreach ($original as $name => $data) file_put_contents($sb.'/storage/'.$name, json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));

t_cli_ok($sb, <<<'PHP'
require 'Video/lib/db.php';
$db->exec('DELETE FROM tags'); $db->exec('DELETE FROM favs'); $db->exec('DELETE FROM videos');
$ins = $db->prepare('INSERT INTO videos(id,path,name,size,mtime,sk) VALUES(?,?,?,?,?,?)');
$ins->execute([1, 'Folder/a.mp4', 'a.mp4', 1, 1700000000, 'a']);
$ins->execute([2, 'Folder/b.mp4', 'b.mp4', 1, 1700000000, 'b']);
$db->prepare('INSERT INTO tags(video_id,tag,lvl) VALUES(?,?,?)')->execute([1, 'keep', 0]);
$db->prepare('INSERT INTO favs(video_id,status,ts) VALUES(?,?,?)')->execute([1, 'existing', 1700000000]);
echo json_encode($db->query('SELECT id,path FROM videos ORDER BY id')->fetchAll(PDO::FETCH_ASSOC));
PHP, 'seed Video library with ids 1 and 2');

$srv = t_server($sb);

$r = t_request($srv, '/Shared/api/backup.php?a=export', 'GET', null, 'localhost');
t_same($r['status'], 200, 'owner can export a backup');
$backup = t_status_json($r);
t_same($backup['app'] ?? null, 'media-hub-backup', 'export has the backup app marker');
t_same($backup['v'] ?? null, 1, 'export is version 1');
t_assert(!empty($backup['created']), 'export has a creation time');
$files = $backup['files'] ?? [];
t_assert(is_array($files), 'export has a files object');
foreach (['settings-sync.json', 'collections.json', 'mstate.json', 'mtags.json', 'mnames.json', 'mmarks.json', 'mtagtypes.json', 'vtagtypes.json', 'tagkinds.json', 'tags.json', 'favs.json'] as $n) {
    t_same($files[$n] ?? null, $original[$n], 'export round-trips '.$n);
}
t_same($files['vstate.json']['pos']['Folder/a.mp4'] ?? null, ['t' => 123, 'u' => 1000], 'export stores positions keyed by file path (a)');
t_same($files['vstate.json']['pos']['Folder/b.mp4'] ?? null, ['t' => 456, 'u' => 2000], 'export stores positions keyed by file path (b)');
t_assert(!isset($files['vstate.json']['pos']['1']), 'export does not store positions by database id');
t_same($files['vmarks.json']['m']['Folder/a.mp4'][0]['i'] ?? null, 5, 'export maps bookmarks by file path');
t_same($files['vsegments.json']['s']['Folder/b.mp4'] ?? null, [[5, 15]], 'export maps segments by file path');
t_same($files['stats.json']['vid']['Folder/a.mp4'] ?? null, ['w' => 1], 'export maps per-video stats by file path');
t_same($files['stats.json']['man']['Folder/a.mp4'] ?? null, ['w' => 3], 'export keeps file-keyed manual stats');

// Change what is on disk, then rebuild the library with different database ids. The backup must still find
// the files by path and merge its metadata into the new ids without removing what is already there.
$changedSettings = ['theme' => 'changed-before-restore'];
file_put_contents($sb.'/storage/settings-sync.json', json_encode($changedSettings));
file_put_contents($sb.'/storage/tags.json', json_encode(['Folder/a.mp4' => ['only-changed']]));
file_put_contents($sb.'/storage/favs.json', json_encode([]));
@unlink($sb.'/storage/collections.json');
foreach (['vstate.json', 'vmarks.json', 'vsegments.json', 'stats.json'] as $n) @unlink($sb.'/storage/'.$n);

t_cli_ok($sb, <<<'PHP'
require 'Video/lib/db.php';
$db->exec('DELETE FROM tags'); $db->exec('DELETE FROM favs'); $db->exec('DELETE FROM videos');
$ins = $db->prepare('INSERT INTO videos(id,path,name,size,mtime,sk) VALUES(?,?,?,?,?,?)');
$ins->execute([11, 'Folder/a.mp4', 'a.mp4', 1, 1700000000, 'a']);
$ins->execute([10, 'Folder/b.mp4', 'b.mp4', 1, 1700000000, 'b']);
$db->prepare('INSERT INTO tags(video_id,tag,lvl) VALUES(?,?,?)')->execute([11, 'keep', 0]);
$db->prepare('INSERT INTO favs(video_id,status,ts) VALUES(?,?,?)')->execute([11, 'existing', 1700000000]);
PHP, 'rebuild library with ids 11 and 10 and existing metadata');

for ($i = 1; $i <= 6; $i++) file_put_contents($sb.'/storage/backups/before-restore-20200101-00000'.$i.'.json', '{}');

$r = t_request($srv, '/Shared/api/backup.php?a=import', 'POST', ['data' => json_encode($backup)], 'localhost');
t_same($r['status'], 200, 'owner can import a backup');
$imported = t_status_json($r);
t_same($imported['ok'] ?? null, 1, 'import reports ok');
t_same($imported['created'] ?? null, $backup['created'] ?? null, 'import reports the backup creation time');
t_assert(empty($imported['skipped']), 'import did not skip any part: '.json_encode($imported['skipped'] ?? null));

foreach ($original as $name => $data) {
    $onDisk = json_decode((string)@file_get_contents($sb.'/storage/'.$name), true);
    if (in_array($name, ['vstate.json', 'vmarks.json', 'vsegments.json', 'stats.json', 'tags.json', 'favs.json'], true)) continue; // those are merged below
    t_same($onDisk, $data, 'import restores '.$name);
}
$tagsOnDisk = json_decode((string)@file_get_contents($sb.'/storage/tags.json'), true);
$tagsA = $tagsOnDisk['Folder/a.mp4'] ?? [];
sort($tagsA);
t_same($tagsA, ['alpha', 'beta', 'keep'], 'import merges backup tags with the current library tags in tags.json');
t_same($tagsOnDisk['Folder/b.mp4'] ?? null, ['gamma'], 'import restores tags for the second video');
$favsOnDisk = json_decode((string)@file_get_contents($sb.'/storage/favs.json'), true);
t_same($favsOnDisk['Folder/a.mp4']['s'] ?? null, 'existing', 'import keeps the current favorite over an older backup favorite');
t_same($favsOnDisk['Folder/b.mp4']['s'] ?? null, 'later', 'import restores the missing favorite in favs.json');

$vstate = json_decode((string)@file_get_contents($sb.'/storage/vstate.json'), true);
t_same($vstate['pos']['11'] ?? null, ['t' => 123, 'u' => 1000], 'positions are mapped to the rebuilt id 11');
t_same($vstate['pos']['10'] ?? null, ['t' => 456, 'u' => 2000], 'positions are mapped to the rebuilt id 10');
$vmarks = json_decode((string)@file_get_contents($sb.'/storage/vmarks.json'), true);
t_same($vmarks['m']['11'][0]['i'] ?? null, 5, 'bookmarks are mapped to the rebuilt id 11');
t_same($vmarks['m']['10'][0]['i'] ?? null, 7, 'bookmarks are mapped to the rebuilt id 10');
$vsegments = json_decode((string)@file_get_contents($sb.'/storage/vsegments.json'), true);
t_same($vsegments['s']['11'] ?? null, [[0, 10], [20, 30]], 'segments are mapped to the rebuilt id 11');
t_same($vsegments['s']['10'] ?? null, [[5, 15]], 'segments are mapped to the rebuilt id 10');
$stats = json_decode((string)@file_get_contents($sb.'/storage/stats.json'), true);
t_same($stats['vid']['11']['w'] ?? null, 1, 'stats are mapped to the rebuilt id 11');
t_same($stats['vid']['10']['w'] ?? null, 2, 'stats are mapped to the rebuilt id 10');
t_same($stats['days']['2026-01-01']['views'] ?? null, 2, 'daily stats are restored');
t_same($stats['man']['Folder/a.mp4']['w'] ?? null, 3, 'manual stats stay file-keyed');

$pdo = new PDO('sqlite:'.$sb.'/storage/library.db');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec('PRAGMA busy_timeout=5000');
$tagsA = $pdo->query('SELECT tag FROM tags WHERE video_id=11 ORDER BY tag')->fetchAll(PDO::FETCH_COLUMN);
$tagsB = $pdo->query('SELECT tag FROM tags WHERE video_id=10 ORDER BY tag')->fetchAll(PDO::FETCH_COLUMN);
t_same($tagsA, ['alpha', 'beta', 'keep'], 'backup tags are added and the existing tag is kept (id 11)');
t_same($tagsB, ['gamma'], 'backup tags are added to the other rebuilt id (id 10)');
t_same($pdo->query('SELECT status FROM favs WHERE video_id=11')->fetchColumn(), 'existing', 'existing favorite is not overwritten by import');
t_same($pdo->query('SELECT status FROM favs WHERE video_id=10')->fetchColumn(), 'later', 'backup favorite is added to the rebuilt video');

$safe = $imported['safety_copy'] ?? '';
t_assert($safe !== '' && is_file($sb.'/storage/backups/'.$safe), 'import writes a safety copy');
$before = $safe !== '' && is_file($sb.'/storage/backups/'.$safe) ? json_decode((string)file_get_contents($sb.'/storage/backups/'.$safe), true) : [];
t_same($before['files']['settings-sync.json'] ?? null, $changedSettings, 'safety copy contains the state from before the restore');
$old = glob($sb.'/storage/backups/before-restore-*.json') ?: [];
t_same(count($old), 5, 'only the last five safety copies are kept');
t_assert(!is_file($sb.'/storage/backups/before-restore-20200101-000001.json'), 'the oldest safety copy was trimmed');
t_assert(is_file($sb.'/storage/backups/before-restore-20200101-000006.json'), 'the newest dummy safety copy is still present');

$r = t_request($srv, '/Shared/api/backup.php?a=import', 'POST', ['data' => '{"app":"something-else","v":1,"files":{}}'], 'localhost');
t_same($r['status'], 400, 'an unrelated JSON file is rejected by import');
t_assert(isset(t_status_json($r)['error']), 'invalid backup returns an error message');
t_same(count(glob($sb.'/storage/backups/before-restore-*.json') ?: []), 5, 'a rejected import does not create another safety copy');
t_same(json_decode((string)file_get_contents($sb.'/storage/settings-sync.json'), true), $original['settings-sync.json'], 'a rejected import leaves restored settings alone');

t_done('backup/restore');
