<?php
// Streams ONE picture out of a .cbz / .zip chapter:  page.php?path=<series/chapter.cbz>&i=<number in zipImages() order>
error_reporting(0); ini_set('display_errors', '0');
require __DIR__.'/../lib/fs.php';
$rel = (string)crel(trim(str_replace('\\', '/', $_GET['path'] ?? ''), '/'));
$f = $rel === '' ? null : safeDir($rel);
$i = (int)($_GET['i'] ?? -1);
if (!$f || !is_file($f) || !isArc($f)) { http_response_code(404); exit; }
$l = zipImages($f); if (!isset($l[$i])) { http_response_code(404); exit; }
$etag = '"'.md5(filemtime($f).'|'.$i).'"';
header('ETag: '.$etag); header('Cache-Control: public, max-age=2592000');
if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) { http_response_code(304); exit; }
$z = new ZipArchive; if ($z->open($f) !== true) { http_response_code(500); exit; }
$s = $z->getStream($l[$i]); if (!$s) { http_response_code(500); exit; }
$st = $z->statName($l[$i]);
header('Content-Type: '.(['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'avif' => 'image/avif', 'gif' => 'image/gif'][strtolower(pathinfo($l[$i], PATHINFO_EXTENSION))] ?? 'application/octet-stream'));
if (!empty($st['size'])) header('Content-Length: '.$st['size']);
while (ob_get_level()) ob_end_clean();
while (!feof($s)) { echo fread($s, 65536); }
fclose($s); $z->close();
