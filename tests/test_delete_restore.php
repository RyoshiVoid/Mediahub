<?php
require __DIR__.'/lib.php';

$sb = t_sandbox();

// A video with a sidecar subtitle, and a manga chapter with a favorite and a recent entry.
@mkdir($sb.'/storage/videos/Folder', 0777, true);
file_put_contents($sb.'/storage/videos/Folder/one.mp4', 'video-one');
file_put_contents($sb.'/storage/videos/Folder/one.srt', "1\n00:00:00,000 --> 00:00:01,000\none\n");
@mkdir($sb.'/storage/manga/Series/Chapter1', 0777, true);
file_put_contents($sb.'/storage/manga/Series/Chapter1/001.jpg', 'image-one');
file_put_contents($sb.'/storage/manga/Series/Chapter1/002.jpg', 'image-two');
file_put_contents($sb.'/storage/mstate.json', json_encode([
    'favs' => ['Series/Chapter1' => ['s' => 'reading', 't' => 1700000001]],
    'recent' => ['Series/Chapter1'],
]));

$videoId = (int)trim(t_cli_ok($sb, <<<'PHP'
require 'Video/lib/db.php';
$db->exec('DELETE FROM tags'); $db->exec('DELETE FROM favs'); $db->exec('DELETE FROM videos');
$file = 'storage/videos/Folder/one.mp4';
$ins = $db->prepare('INSERT INTO videos(path,name,size,mtime,sk) VALUES(?,?,?,?,?)');
$ins->execute(['Folder/one.mp4', 'one.mp4', filesize($file), filemtime($file), 'folder-one']);
$id = (int)$db->lastInsertId();
$db->prepare('INSERT INTO tags(video_id,tag,lvl) VALUES(?,?,?)')->execute([$id, 'alpha', 0]);
$db->prepare('INSERT INTO favs(video_id,status,ts) VALUES(?,?,?)')->execute([$id, 'later', 1700000000]);
echo $id;
PHP, 'seed one video with a tag and a favorite'));
t_assert($videoId > 0, 'video fixture has a database id');

$srv = t_server($sb);

$pdo = new PDO('sqlite:'.$sb.'/storage/library.db');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec('PRAGMA busy_timeout=5000');
$countVideos = function () use ($pdo) { return (int)$pdo->query('SELECT COUNT(*) FROM videos')->fetchColumn(); };
$countTags = function () use ($pdo, $videoId) { $s = $pdo->prepare('SELECT COUNT(*) FROM tags WHERE video_id=?'); $s->execute([$videoId]); return (int)$s->fetchColumn(); };

/* anonymous requests may not delete anything */
$r = t_request($srv, '/Video/api.php?a=delete', 'POST', ['id' => (string)$videoId], 'hub.example.test', ['X-Forwarded-For: 198.51.100.10']);
t_same($r['status'], 401, 'anonymous Video delete is refused');
t_assert(is_file($sb.'/storage/videos/Folder/one.mp4'), 'refused Video delete leaves the file in place');
t_same($countVideos(), 1, 'refused Video delete leaves the library row in place');

$r = t_request($srv, '/Manga/api/delete.php', 'POST', ['path' => 'Series/Chapter1'], 'hub.example.test', ['X-Forwarded-For: 198.51.100.10']);
t_same($r['status'], 401, 'anonymous Manga delete is refused');
t_assert(is_dir($sb.'/storage/manga/Series/Chapter1'), 'refused Manga delete leaves the folder in place');

/* Video delete -> recycle bin -> restore. */
$r = t_request($srv, '/Video/api.php?a=delete', 'POST', ['id' => (string)$videoId], 'localhost');
t_same($r['status'], 200, 'owner Video delete succeeds');
t_same(t_status_json($r)['ok'] ?? null, 1, 'Video delete reports ok');
t_assert(!file_exists($sb.'/storage/videos/Folder/one.mp4'), 'Video delete removes the original file');
t_assert(!file_exists($sb.'/storage/videos/Folder/one.srt'), 'Video delete moves the sidecar subtitle');
$binVid = $sb.'/storage/recycle bin/videos/Folder/one.mp4';
t_assert(is_file($binVid), 'Video delete moves the file into the recycle bin');
t_assert(is_file($sb.'/storage/recycle bin/videos/Folder/one.srt'), 'Video delete moves the subtitle with the video');
t_same($countVideos(), 0, 'Video delete removes the library row');
t_same($countTags(), 0, 'Video delete removes the video tag rows');

$index = json_decode((string)file_get_contents($sb.'/storage/binindex.json'), true);
$entry = $index['videos']['Folder/one.mp4'] ?? null;
t_assert(is_array($entry), 'Video delete writes a bin index entry');
t_same($entry['o'] ?? null, 'Folder/one.mp4', 'bin index remembers the original video path');
t_same($entry['m']['tags'] ?? null, [['alpha', 0]], 'bin index remembers the video tags');
t_same($entry['m']['fav'] ?? null, ['later', 1700000000], 'bin index remembers the video favorite');
$backupTags = json_decode((string)file_get_contents($sb.'/storage/tags.json'), true);
t_assert(isset($backupTags['Folder/one.mp4']) && in_array('alpha', $backupTags['Folder/one.mp4'], true), 'tags.json keeps the deleted video tag backup');

$r = t_request($srv, '/Shared/bin.php', 'POST', ['a' => 'restore', 'section' => 'videos', 'path' => 'Folder/one.mp4'], 'localhost');
t_same($r['status'], 200, 'owner can restore the video from the bin');
$restored = t_status_json($r);
t_same($restored['ok'] ?? null, 1, 'Video bin restore reports ok');
t_same($restored['done'] ?? null, 1, 'Video bin restore moves one item');
t_same($restored['to']['Folder/one.mp4'] ?? null, 'Folder/one.mp4', 'restored video reports its original path');
t_assert(is_file($sb.'/storage/videos/Folder/one.mp4'), 'restored video file is back at its original path');
t_assert(is_file($sb.'/storage/videos/Folder/one.srt'), 'restored subtitle is back at its original path');
t_assert(!file_exists($binVid), 'restored video is no longer in the recycle bin');
t_same($countVideos(), 1, 'Video bin restore adds the library row back');
$newVideoId = (int)$pdo->query("SELECT id FROM videos WHERE path='Folder/one.mp4'")->fetchColumn();
t_assert($newVideoId > 0, 'restored video has a library id');
$newTags = $pdo->prepare('SELECT tag FROM tags WHERE video_id=? ORDER BY tag'); $newTags->execute([$newVideoId]);
t_contains(implode(',', $newTags->fetchAll(PDO::FETCH_COLUMN)), 'alpha', 'restored video tag is back');
t_same($pdo->query("SELECT status FROM favs WHERE video_id=$newVideoId")->fetchColumn(), 'later', 'restored video favorite is back');
$index = json_decode((string)file_get_contents($sb.'/storage/binindex.json'), true);
t_assert(empty($index['videos']), 'bin index no longer lists the restored video');

/* Manga delete -> recycle bin -> restore. */
$r = t_request($srv, '/Manga/api/delete.php', 'POST', ['path' => 'Series/Chapter1'], 'localhost');
t_same($r['status'], 200, 'owner Manga delete succeeds');
$mdelete = t_status_json($r);
t_same($mdelete['ok'] ?? null, 1, 'Manga delete reports ok');
$mBinRel = $mdelete['to'] ?? 'Series/Chapter1';
t_assert(!is_dir($sb.'/storage/manga/Series/Chapter1'), 'Manga delete removes the original folder');
t_assert(is_dir($sb.'/storage/recycle bin/manga/'.$mBinRel), 'Manga delete moves the folder into the recycle bin');
$state = json_decode((string)file_get_contents($sb.'/storage/mstate.json'), true);
t_assert(!isset($state['favs']['Series/Chapter1']), 'Manga delete removes the favorite from the active state');
t_same($state['trash']['Series/Chapter1']['s'] ?? null, 'reading', 'Manga delete remembers the favorite in trash');
t_assert(!in_array('Series/Chapter1', $state['recent'] ?? [], true), 'Manga delete removes the recent entry');
$index = json_decode((string)file_get_contents($sb.'/storage/binindex.json'), true);
t_same($index['manga'][$mBinRel]['o'] ?? null, 'Series/Chapter1', 'Manga bin index remembers the original folder path');

$r = t_request($srv, '/Shared/bin.php', 'POST', ['a' => 'restore', 'section' => 'manga', 'path' => $mBinRel], 'localhost');
t_same($r['status'], 200, 'owner can restore the manga folder from the bin');
$mrestore = t_status_json($r);
t_same($mrestore['ok'] ?? null, 1, 'Manga bin restore reports ok');
t_same($mrestore['done'] ?? null, 1, 'Manga bin restore moves one item');
t_same($mrestore['to'][$mBinRel] ?? null, 'Series/Chapter1', 'restored manga reports its original path');
t_assert(is_dir($sb.'/storage/manga/Series/Chapter1'), 'restored manga folder is back');
t_same(file_get_contents($sb.'/storage/manga/Series/Chapter1/001.jpg'), 'image-one', 'restored manga picture is intact');
t_assert(!is_dir($sb.'/storage/recycle bin/manga/'.$mBinRel), 'restored manga folder is no longer in the recycle bin');
$state = json_decode((string)file_get_contents($sb.'/storage/mstate.json'), true);
t_same($state['favs']['Series/Chapter1']['s'] ?? null, 'reading', 'restored manga favorite is active again');
t_assert(empty($state['trash']), 'restored manga favorite leaves the trash');
$index = json_decode((string)file_get_contents($sb.'/storage/binindex.json'), true);
t_assert(empty($index['manga']), 'Manga bin index no longer lists the restored folder');

t_done('delete/restore');
