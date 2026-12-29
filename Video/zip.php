<?php
// Download the selected videos as one .zip.  POST ids=1,2,3   (check=1: only answer how many files / bytes it would be)
error_reporting(0); ini_set('display_errors', '0'); set_time_limit(0);
require_once __DIR__.'/../Shared/authlib.php'; au_gate_plain();
require __DIR__.'/lib/db.php';
require __DIR__.'/../Shared/zipstream.php';

$ids = array_values(array_unique(array_filter(array_map('intval', explode(',', (string)($_POST['ids'] ?? ''))))));
$files = []; $used = []; $bytes = 0;
$st = $db->prepare('SELECT path,name FROM videos WHERE id=?');
foreach ($ids as $id) {
    $st->execute([$id]); $r = $st->fetch(PDO::FETCH_ASSOC); $st->closeCursor();
    $p = $r ? "$root/{$r['path']}" : '';
    if (!$p || !is_file($p)) continue;
    $size = filesize($p); $bytes += $size;
    $files[] = ['name' => zs_unique($r['name'], $used), 'path' => $p, 'size' => $size, 'mtime' => filemtime($p)];
}
require_once __DIR__.'/../Shared/dlslots.php';
if (isset($_POST['check'])) { header('Content-Type: application/json'); $busy = dl_busy(); echo json_encode($busy ? ['error' => $busy] : ['count' => count($files), 'bytes' => $bytes]); exit; }
dl_take();
if (!$files) { http_response_code(404); exit('Nothing to download'); }
if (count($files) === 1) { zs_headers('application/octet-stream', $files[0]['name'], $files[0]['size']); readfile($files[0]['path']); exit; }   // one video needs no zip
zs_send('videos-'.date('Y-m-d_Hi').'.zip', $files);
