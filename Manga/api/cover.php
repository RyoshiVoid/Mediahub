<?php
error_reporting(0); ini_set('display_errors', '0');
// Cover = first picture inside the folder. Made when the card is first seen, then cached forever.
ini_set('memory_limit', '768M'); set_time_limit(60);
require __DIR__.'/../lib/fs.php';
require_once __DIR__.'/../../Shared/remotelib.php';
$rel = trim(str_replace('\\', '/', $_GET['path'] ?? ''), '/');
if (!safeDir($rel) && ($vn = mvirt($rel))) { $q1 = mdb()->prepare("SELECT path FROM nodes WHERE parent=? AND kind='chapter' ORDER BY num, title LIMIT 1"); $q1->execute([$vn['id']]); $rel = (string)($q1->fetchColumn() ?: $rel); }   // grouped series: the cover of its first chapter
$dir = safeDir($rel);
$cd = sroot().'/mthumbs'; @mkdir($cd, 0777, true);
$out = $cd.'/'.md5($rel).'.jpg';
if ($dir && is_file("$out.none") && (filemtime($dir) > filemtime("$out.none") || time() - filemtime("$out.none") > 600)) @unlink("$out.none");   // "no picture" is only remembered for a while: pictures may arrive later
if ($dir && !is_file($out) && !is_file("$out.none")) {
    $lk = @fopen($cd.'/.lock', 'c'); if ($lk) flock($lk, LOCK_EX);   // one cover at a time (24 cards no longer decode 24 big pictures together); released at script end
    if (is_file($out)) $src = null; else $src = is_file($dir) ? (($zl = zipImages($dir)) ? 'ZIP|'.$dir.'|'.$zl[0] : null) : firstImage($dir, 3);   // (another request may have made it while we waited)
    if (!$src && !is_file($out)) touch("$out.none");
    elseif ($src && !makeThumb($src, $out)) {   // GD missing or format unsupported: send the original instead
        $mt = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'avif' => 'image/avif', 'gif' => 'image/gif'][strtolower(pathinfo($src, PATHINFO_EXTENSION))] ?? 'application/octet-stream';
        header("Content-Type: $mt"); header('Cache-Control: public,max-age=86400'); if (strncmp($src, 'ZIP|', 4) === 0) echo (string)zipData($src); else readfile($src); exit;
    }
}
if (is_file($out) && function_exists('rm_active') && rm_active() && rm_get()['thumbs']) {   // data saver: a ~220 px WebP of the cover (about a quarter of the size), kept for a day
    $sf = rm_variant('c|'.$rel.'|'.filemtime($out), function () use ($out) { return @file_get_contents($out); }, ['w' => 220, 'q' => 55, 'min' => 0, 'spread' => false]);
    if ($sf) rm_send($sf, 86400);
}
if (is_file($out)) {   // revalidate instead of caching for a month: a cover you just changed must show up at once
    $etag = '"' . md5($rel . '|' . filemtime($out)) . '"';
    header('ETag: ' . $etag); header('Cache-Control: public, max-age=0, must-revalidate');
    if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) { http_response_code(304); exit; }
    header('Content-Type: image/jpeg'); readfile($out); exit;
}
header('Content-Type: image/svg+xml');
echo '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 4"><rect width="3" height="4" fill="#1b1b21"/><path d="M1.1 1.6l1 .5-1 .5z" fill="#555"/></svg>';
