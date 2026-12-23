<?php
// Data-saver picture:  img.php?path=<series/chapter>&n=<file name>      (folder chapter)
//                      img.php?path=<series/chapter.cbz>&i=<number>      (picture inside an archive, same numbering as page.php)
// Sends a small WebP copy (made once, then cached). If no copy can be made it sends the visitor to the original picture instead.
error_reporting(0); ini_set('display_errors', '0');
require __DIR__.'/../lib/fs.php';   // PIN gate + safeDir()
require_once __DIR__.'/../../Shared/remotelib.php';
$rel = (string)crel(trim(str_replace('\\', '/', $_GET['path'] ?? ''), '/'));
$dir = $rel === '' ? null : safeDir($rel);
if (!$dir) { http_response_code(404); exit; }
if (is_file($dir)) {   // .cbz / .zip
    $l = isArc($dir) ? zipImages($dir) : []; $i = (int)($_GET['i'] ?? -1);
    if (!isset($l[$i])) { http_response_code(404); exit; }
    $entry = $l[$i];
    $key = 'z|'.$rel.'|'.filemtime($dir).'|'.filesize($dir).'|'.$entry;
    $f = rm_variant($key, function () use ($dir, $entry) {
        $z = new ZipArchive; if ($z->open($dir) !== true) return null;
        $st = $z->statName($entry); $d = ($st && $st['size'] <= 60000000) ? $z->getFromName($entry) : false; $z->close(); return $d === false ? null : $d;
    });
    if ($f) rm_send($f);
    header('Location: page.php?path='.rawurlencode($rel).'&i='.$i); exit;
}
$n = (string)($_GET['n'] ?? '');
if ($n === '' || $n !== basename($n) || strpos($n, "\0") !== false || skip($n) || !in_array(strtolower(pathinfo($n, PATHINFO_EXTENSION)), IMG, true)) { http_response_code(404); exit; }
$rp = realpath($dir.DIRECTORY_SEPARATOR.$n);
if (!$rp || !is_file($rp) || dirname($rp) !== realpath($dir)) { http_response_code(404); exit; }
$key = 'f|'.$rel.'|'.$n.'|'.filemtime($rp).'|'.filesize($rp);
$f = rm_variant($key, function () use ($rp) { return @file_get_contents($rp); });
if ($f) rm_send($f);
$orig = "manga/$rel/$n";   // no small copy possible: the normal route
header('Location: ../../Shared/media.php?f='.rawurlencode($orig));
