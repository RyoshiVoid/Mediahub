<?php
// Streams files of storage/ (videos, converted copies, thumbnails, manga pages) after checking who is asking - Apache and router.php never serve them directly (see authlib.php).
// ?f=videos/Folder/file.mp4   Supports HTTP Range (seeking, resume, iPhone).
error_reporting(0); ini_set('display_errors', '0');
require_once __DIR__.'/authlib.php';
au_gate_plain();
$f = str_replace('\\', '/', (string)($_GET['f'] ?? '')); $p = explode('/', $f, 2);
if (count($p) < 2 || !in_array($p[0], au_media_dirs(), true) || strpos($f, "\0") !== false) { http_response_code(404); exit; }
foreach (explode('/', $p[1]) as $s) if ($s === '..' || $s === '.' || $s === '') { http_response_code(404); exit; }
$base = realpath(au_dir().'/'.$p[0]); $full = $base ? realpath($base.'/'.$p[1]) : false;
require_once __DIR__.'/folders.php';
$inside = $full && strpos($full, $base.DIRECTORY_SEPARATOR) === 0;
// Added folders: only media files, nothing hidden (a folder may hold other private things).
// A link inside a linked folder ends up outside both: then serve it only if the library itself lists it (subtitles: a video beside them).
function lib_lists($kind, $rel) {
    $db = dirname(__DIR__).'/storage/'.($kind === 'videos' ? 'library.db' : 'manga.db'); if (!is_file($db)) return false;
    try {
        $pdo = new PDO('sqlite:'.$db); $dir = dirname($rel);
        if ($kind === 'manga') { $q = $pdo->prepare('SELECT 1 FROM nodes WHERE path=? OR path=? LIMIT 1'); $q->execute([$rel, $dir]); return (bool)$q->fetchColumn(); }
        if (preg_match('~\.(srt|vtt|jpe?g|png|webp)$~i', $rel)) { $q = $pdo->prepare('SELECT 1 FROM videos WHERE substr(path,1,?)=? LIMIT 1'); $q->execute([mb_strlen($dir) + 1, $dir.'/']); }
        else { $q = $pdo->prepare('SELECT 1 FROM videos WHERE path=? LIMIT 1'); $q->execute([$rel]); }
        return (bool)$q->fetchColumn();
    } catch (Throwable $e) { return false; }
}
$top = $base ? $base.DIRECTORY_SEPARATOR.explode('/', $p[1])[0] : ''; $to = $top !== '' ? realpath($top) : false;
// a link you made yourself directly inside storage/videos or storage/manga counts like an added folder
$linked = $full && $to && $to !== $top && fd_within($full, $to);
$extra = $full && !$inside && in_array($p[0], ['videos', 'manga'], true) && ($linked || fd_allowed($full) || lib_lists($p[0], $p[1])) && !preg_match('~(^|/)\.~', $p[1])
    && preg_match('~\.(mp4|m4v|mov|webm|mkv|ts|ogg|jpe?g|png|webp|gif|avif|pdf|srt|vtt)$~i', $full);
if (!$full || !is_file($full) || (!$inside && !$extra)) { http_response_code(404); exit; }
$ext = strtolower(pathinfo($full, PATHINFO_EXTENSION));
$mime = ['mp4' => 'video/mp4', 'm4v' => 'video/mp4', 'mov' => 'video/quicktime', 'webm' => 'video/webm', 'mkv' => 'video/x-matroska', 'ts' => 'video/mp2t', 'ogg' => 'video/ogg', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'gif' => 'image/gif', 'avif' => 'image/avif', 'pdf' => 'application/pdf'][$ext] ?? 'application/octet-stream';
$size = filesize($full); $mt = filemtime($full); $etag = '"'.dechex($mt).'-'.dechex($size).'"';
header('Content-Type: '.$mime); header('Accept-Ranges: bytes'); header('Cache-Control: private, max-age=86400'); header('ETag: '.$etag); header('Last-Modified: '.gmdate('D, d M Y H:i:s', $mt).' GMT');
if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) { http_response_code(304); exit; }
$start = 0; $end = $size - 1;
if (isset($_SERVER['HTTP_RANGE']) && preg_match('/^bytes=(\d*)-(\d*)$/', trim($_SERVER['HTTP_RANGE']), $m) && ($m[1] !== '' || $m[2] !== '')) {
    if ($m[1] === '') { $start = max(0, $size - (int)$m[2]); } else { $start = (int)$m[1]; if ($m[2] !== '') $end = min($end, (int)$m[2]); }
    if ($start > $end || $start >= $size) { http_response_code(416); header('Content-Range: bytes */'.$size); exit; }
    http_response_code(206); header("Content-Range: bytes $start-$end/$size");
}
if (!empty($_GET['dl'])) header('Content-Disposition: attachment');
header('Content-Length: '.($end - $start + 1));
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'HEAD') exit;
if (!empty($_GET['dl'])) { require_once __DIR__.'/dlslots.php'; dl_take(); }
@set_time_limit(0); ignore_user_abort(false); while (ob_get_level()) @ob_end_clean();
$h = fopen($full, 'rb'); if (!$h) { http_response_code(500); exit; }
fseek($h, $start); $left = $end - $start + 1;
while ($left > 0 && !feof($h) && !connection_aborted()) { $chunk = fread($h, min(1048576, $left)); if ($chunk === false || $chunk === '') break; echo $chunk; $left -= strlen($chunk); flush(); }
fclose($h);
