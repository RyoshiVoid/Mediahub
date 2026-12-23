<?php
require __DIR__.'/lib.php';

$sb = t_sandbox();
@mkdir($sb.'/storage/videos/DriveA', 0777, true);
@mkdir($sb.'/storage/videos/DriveB', 0777, true);
file_put_contents($sb.'/storage/videos/DriveA/only.mp4', 'drive-a');
file_put_contents($sb.'/storage/videos/DriveB/keep.mp4', 'drive-b-keep');
file_put_contents($sb.'/storage/videos/DriveB/gone.mp4', 'drive-b-gone');

function scan_once($sb, $label) {
    return t_php_json($sb, <<<'PHP'
require 'Video/lib/db.php';
$n = scan_run($db);
echo json_encode(['n' => $n, 'root' => (bool)$root, 'rows' => $db->query('SELECT path FROM videos ORDER BY path')->fetchAll(PDO::FETCH_COLUMN)]);
PHP, $label);
}

$r = scan_once($sb, 'initial scan adds all three videos');
t_same($r['rows'] ?? null, ['DriveA/only.mp4', 'DriveB/gone.mp4', 'DriveB/keep.mp4'], 'initial scan finds all three files');

// DriveA is unplugged: its empty mount-point folder stays, DriveB still has files.
// The missing video below DriveA must be kept, while a genuinely removed file in a live folder is still cleaned up.
unlink($sb.'/storage/videos/DriveA/only.mp4');
$r = scan_once($sb, 'scan with one empty drive mount point');
t_same($r['rows'] ?? null, ['DriveA/only.mp4', 'DriveB/gone.mp4', 'DriveB/keep.mp4'], 'an empty top-level drive folder keeps its library rows');

unlink($sb.'/storage/videos/DriveB/gone.mp4');
$r = scan_once($sb, 'scan after a file is really removed from a live drive');
t_same($r['rows'] ?? null, ['DriveA/only.mp4', 'DriveB/keep.mp4'], 'a removed file in a non-empty drive folder is purged, the offline drive is kept');

// Everything is gone or empty: a scan must never wipe the whole library (the drive is probably unplugged).
unlink($sb.'/storage/videos/DriveB/keep.mp4');
$r = scan_once($sb, 'empty scan does not wipe the library');
t_same($r['rows'] ?? null, ['DriveA/only.mp4', 'DriveB/keep.mp4'], 'an empty scan preserves every existing row');

// The whole storage/videos directory is missing. A fresh request has no $root at all.
t_rmdir($sb.'/storage/videos');
$r = scan_once($sb, 'scan when storage/videos is missing');
t_same($r['root'] ?? null, false, 'a missing video root is detected');
t_same($r['n'] ?? null, 0, 'a missing video root reports no additions');
t_same($r['rows'] ?? null, ['DriveA/only.mp4', 'DriveB/keep.mp4'], 'a missing video root leaves existing rows untouched');

// A dangling top-level symlink (an unplugged separately mounted drive) is preserved too. The live
// DriveB file is back, so this scan has a non-empty seen set and would otherwise purge missing rows.
@mkdir($sb.'/storage/videos/DriveB', 0777, true);
file_put_contents($sb.'/storage/videos/DriveB/keep.mp4', 'drive-b-keep');
@symlink($sb.'/storage/missing-drive', $sb.'/storage/videos/DriveC');
t_cli_ok($sb, <<<'PHP'
require 'Video/lib/db.php';
$db->prepare('INSERT OR IGNORE INTO videos(path,name,size,mtime,sk) VALUES(?,?,?,?,?)')->execute(['DriveC/movie.mp4', 'movie.mp4', 1, 1700000000, 'drivec']);
PHP, 'add a row for a symlinked drive');
$r = scan_once($sb, 'scan with a dangling drive symlink');
t_same($r['rows'] ?? null, ['DriveB/keep.mp4', 'DriveC/movie.mp4'], 'a dangling top-level drive symlink keeps its rows while an actually missing top-level folder is purged');

t_done('scan/missing-drive');
