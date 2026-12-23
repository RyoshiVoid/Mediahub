<?php
error_reporting(0); ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
require __DIR__.'/../lib/fs.php';
require_once __DIR__.'/../../Shared/remotelib.php';
$ds = rm_active(); $pr = implode('x', rm_wq());   // data saver: pictures come through img.php, re-encoded smaller (Settings > Data saver)
$rel = trim(str_replace('\\', '/', $_GET['path'] ?? ''), '/');
$rel = (string)crel($rel); $dir = $rel === '' ? null : safeDir($rel);   // canonical path (also rejects "." = the whole library)
if (!$dir) { echo json_encode(['error' => 'Folder not found']); exit; }
$pages = [];
if (is_file($dir)) {   // .cbz / .zip chapter: page.php streams the pictures out of the archive
    $v = filemtime($dir); foreach (zipImages($dir) as $i => $e) $pages[] = ($ds && !preg_match('/\.gif$/i', $e) ? 'Manga/api/img.php?p='.$pr.'&' : 'Manga/api/page.php?').'path='.rawurlencode($rel).'&i='.$i.'&v='.$v;
} else {
    foreach (natList($dir) as $n)
        if (is_file($dir.DIRECTORY_SEPARATOR.$n) && in_array(strtolower(pathinfo($n, PATHINFO_EXTENSION)), array_merge(IMG, ['pdf'])))
            $pages[] = ($ds && !preg_match('/\.(pdf|gif)$/i', $n)) ? 'Manga/api/img.php?p='.$pr.'&path='.rawurlencode($rel).'&n='.rawurlencode($n).'&v='.(int)@filemtime($dir.DIRECTORY_SEPARATOR.$n) : 'Shared/media.php?f='.rawurlencode("manga/$rel/$n");   // always through media.php (it knows who is asking)
}
$sib = [];
if (strpos($rel, '/') !== false) { $p = listing(substr($rel, 0, strrpos($rel, '/'))); $sib = $p ? $p['dirs'] : []; }
echo json_encode(['title' => basename($rel), 'pages' => $pages, 'siblings' => $sib, 'ds' => $ds ? 1 : 0], JSON_INVALID_UTF8_SUBSTITUTE | JSON_UNESCAPED_UNICODE);
