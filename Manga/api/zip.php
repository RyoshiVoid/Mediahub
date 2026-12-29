<?php
// Download manga as .zip.
//   GET  folder=<path>          one folder as a .zip (a .cbz / .zip chapter is sent as it is)
//   POST paths=["a","b/c"]      several: every folder becomes its own .zip, all of them inside one .zip   (check=1: only count)
error_reporting(0); ini_set('display_errors', '0'); set_time_limit(0);
require __DIR__.'/../lib/fs.php';
require __DIR__.'/../../Shared/zipstream.php';
require_once __DIR__.'/../../Shared/dlslots.php';

function mz_clean($rel) {   // [canonical path, real file or folder] or null  (also rejects "." = the whole library)
    $rel = trim(str_replace('\\', '/', (string)$rel), '/');
    $rel = trim(preg_replace('#^storage/manga/?#', '', $rel), '/');   // the old button sent storage/manga/<path>
    $rel = (string)crel($rel); $d = $rel === '' ? null : safeDir($rel);
    return $d ? [$rel, $d] : null;
}
function mz_folder($dir, $root) {   // every file of a folder as zip entries, below "<root>/"
    $files = [];
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS)) as $f)
        if ($f->isFile() && !junk(substr($f->getPathname(), strlen($dir) + 1))) $files[] = $f->getPathname();
    natcasesort($files); $list = [];
    foreach ($files as $p) $list[] = ['name' => $root.'/'.str_replace('\\', '/', substr($p, strlen($dir) + 1)), 'path' => $p, 'size' => filesize($p), 'mtime' => filemtime($p)];
    return $list;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $paths = json_decode((string)($_POST['paths'] ?? ''), true);
    $items = []; $used = []; $bytes = 0;
    foreach (array_unique(array_filter((array)$paths, 'is_string')) as $raw) {
        if (!($c = mz_clean($raw))) continue; [$rel, $real] = $c; $title = basename($rel);
        if (is_file($real)) { $bytes += filesize($real); $items[] = ['name' => zs_unique($title, $used), 'path' => $real, 'size' => filesize($real), 'mtime' => filemtime($real)]; }
        else {
            $inner = mz_folder($real, $title); if (!$inner) continue;
            $bytes += array_sum(array_column($inner, 'size'));
            $items[] = ['name' => zs_unique($title.'.zip', $used), 'zip' => $inner, 'mtime' => filemtime($real)];
        }
    }
    if (isset($_POST['check'])) { header('Content-Type: application/json'); $busy = dl_busy(); echo json_encode($busy ? ['error' => $busy] : ['count' => count($items), 'bytes' => $bytes]); exit; }
    dl_take();
    if (!$items) { http_response_code(404); exit('Nothing to download'); }
    if (count($items) === 1) {   // one pick: no zip around the zip
        $i = $items[0];
        if (isset($i['zip'])) zs_send($i['name'], $i['zip']);
        else { zs_headers('application/octet-stream', $i['name'], $i['size']); readfile($i['path']); }
        exit;
    }
    zs_send('manga-'.date('Y-m-d_Hi').'.zip', $items);
    exit;
}

$c = mz_clean($_GET['folder'] ?? $_GET['path'] ?? '');
if (!$c) { http_response_code(404); exit('Folder not found'); }
[$rel, $dir] = $c;
dl_take();
if (is_file($dir)) { zs_headers('application/octet-stream', basename($dir), filesize($dir)); readfile($dir); exit; }   // already an archive
zs_send(basename($rel).'.zip', mz_folder($dir, basename($rel)));
