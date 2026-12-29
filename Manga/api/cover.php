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
$file = mthumb_find($out);
if ($dir && is_file("$out.none") && (filemtime($dir) > filemtime("$out.none") || time() - filemtime("$out.none") > 600)) @unlink("$out.none");   // "no picture" is only remembered for a while: pictures may arrive later
if ($dir && $file === null && !is_file("$out.none")) {
    $slot = mthumb_slot($cd); $orig = null;
    if ($slot) {
        try {
            if (mthumb_find($out) !== null || is_file("$out.none")) $src = null;   // another request may have made it while we waited
            else {
                $src = is_file($dir) ? (($zl = zipImages($dir)) ? 'ZIP|'.$dir.'|'.$zl[0] : null) : firstImage($dir, 3);
                if (!$src) touch("$out.none");
                elseif (!makeThumb($src, $out)) $orig = $src;   // no cwebp/GD or format unsupported: send the original instead
            }
        } finally { mthumb_unlock($slot); }
    } else {   // all slots stayed busy: do not pile up more decodes, send the original (or the placeholder below) now
        $src = is_file($dir) ? (($zl = zipImages($dir)) ? 'ZIP|'.$dir.'|'.$zl[0] : null) : firstImage($dir, 3);
        if ($src) $orig = $src;
    }
    if ($orig !== null) mthumb_orig($orig);
    $file = mthumb_find($out);
}
if ($file !== null && function_exists('rm_active') && rm_active() && rm_get()['thumbs']) {   // data saver: a ~220 px WebP of the cover (about a quarter of the size), kept for a day
    $sf = rm_variant('c|'.$rel.'|'.filemtime($file), function () use ($file) { return @file_get_contents($file); }, ['w' => 220, 'q' => 55, 'min' => 0, 'spread' => false]);
    if ($sf) rm_send($sf, 86400);
}
if ($file !== null) {   // revalidate instead of caching for a month: a cover you just changed must show up at once
    $etag = '"' . md5($rel . '|' . filemtime($file)) . '"';
    header('ETag: ' . $etag); header('Cache-Control: public, max-age=0, must-revalidate');
    if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) { http_response_code(304); exit; }
    header('Content-Type: ' . mthumb_mime($file)); readfile($file); exit;
}
header('Content-Type: image/svg+xml');
echo '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 4"><rect width="3" height="4" fill="#1b1b21"/><path d="M1.1 1.6l1 .5-1 .5z" fill="#555"/></svg>';
