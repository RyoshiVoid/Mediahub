<?php
// Small picture of page i of a chapter / gallery / archive (the thumbnail grid of the gallery page). ?path=<folder or .cbz>&i=<page number from 0>
// Page numbers are the same as in chapter.php. Made once, kept in storage/mthumbs/p.
error_reporting(0); ini_set('display_errors', '0'); ini_set('memory_limit', '768M'); set_time_limit(60);
require __DIR__.'/../lib/fs.php';
$rel = trim(str_replace('\\', '/', $_GET['path'] ?? ''), '/'); $i = (int)($_GET['i'] ?? -1); $dir = $rel === '' ? null : safeDir($rel);
function pt_none() { header('Content-Type: image/svg+xml'); header('Cache-Control: public,max-age=3600'); echo '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 4"><rect width="3" height="4" fill="#1b1b21"/></svg>'; exit; }
if (!$dir || $i < 0) pt_none();
$src = null;
if (is_file($dir)) { $z = zipImages($dir); if (isset($z[$i])) $src = 'ZIP|'.$dir.'|'.$z[$i]; }
else { $n = 0; foreach (natList($dir) as $f) if (is_file("$dir/$f") && in_array(strtolower(pathinfo($f, PATHINFO_EXTENSION)), array_merge(IMG, ['pdf']), true)) { if ($n++ === $i) { if (strtolower(pathinfo($f, PATHINFO_EXTENSION)) !== 'pdf') $src = "$dir/$f"; break; } } }
if (!$src) pt_none();
$cd = sroot().'/mthumbs/p'; @mkdir($cd, 0777, true); $out = $cd.'/'.md5($rel.'|'.(int)@filemtime($dir)).'_'.$i.'.jpg';
if (!is_file($out)) {
    $lk = @fopen($cd.'/.lock', 'c'); if ($lk) flock($lk, LOCK_EX);   // one decode at a time: a 100 page gallery must not decode 100 big pictures together
    if (!is_file($out) && !makeThumb($src, $out, 200)) {   // GD missing / format unsupported: send the original
        $mt = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'avif' => 'image/avif', 'gif' => 'image/gif'][strtolower(pathinfo($src, PATHINFO_EXTENSION))] ?? 'application/octet-stream';
        header("Content-Type: $mt"); header('Cache-Control: public,max-age=86400'); if (strncmp($src, 'ZIP|', 4) === 0) echo (string)zipData($src); else readfile($src); exit;
    }
}
header('Content-Type: image/jpeg'); header('Cache-Control: public,max-age=86400'); readfile($out);
