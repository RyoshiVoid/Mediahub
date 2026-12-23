<?php
// Router for PHP's built-in web server (the thing started with "php -S"). Start the hub with  ./run.sh  (see there).
//
// Why this file exists - "php -S" is NOT Apache:
//   1. it has no byte-range support for files: a video can only be played from its start, so skipping in the timeline does not work and the
//      browser has to download (almost) the whole file before it can show a frame. Here every file of storage/videos|web|lite|thumbs|manga|... is
//      streamed by Shared/media.php, which answers Range requests (and checks who is asking).
//   2. it ignores every .htaccess: storage/library.db, users.db (accounts), tags.json ... could be downloaded by anybody who can reach
//      the server. Here those files get "403 Forbidden", like the rules in storage/.htaccess do under Apache.
//   3. no compression / caching headers for scripts and styles: here they are compressed once (kept in the temp folder) and cached by the browser.
//      The pages and the answers of the API (the video list ...) are compressed on the fly too.
// Nothing else is changed: every other URL is handled by "php -S" exactly as before ("return false").
if (PHP_SAPI !== 'cli-server') return false;

$raw = parse_url((string)($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);
$path = '/'.ltrim(preg_replace('~/+~', '/', str_replace('\\', '/', rawurldecode(is_string($raw) ? $raw : '/'))), '/');
if (strpos($path, "\0") !== false || preg_match('~(^|/)\.\.(/|$)~', $path)) { http_response_code(400); exit('Bad request'); }
$deny = function () { http_response_code(403); header('Content-Type: text/plain; charset=utf-8'); exit('Forbidden'); };

$inStorage = strncmp($path, '/storage/', 9) === 0;
if (preg_match('~/\.[^/]~', $path)) $deny();                                                           // .htaccess, .lock, .mlock, .canary.json ...
if ($inStorage && preg_match('~^/storage/avatars(/|$)~i', $path)) $deny();   // profile pictures: only through Shared/api/avatar.php (sign-in checked)
if ($inStorage && preg_match('~^/storage/database(/|$)~i', $path)) $deny();
if (preg_match('~^/database(/|$)~i', $path)) $deny();
if (preg_match('~^/(bin|php)(/|$)~i', $path)) $deny();   // the bundled programs (PHP, ffmpeg, mediatool) are only run by the server, never downloaded
if ($inStorage && preg_match('~\.(json|db(-wal|-shm|-journal)?|sqlite3?|log|tmp|lock|php[0-9]?|phtml)$~i', $path)) $deny();   // the data files of the hub (same list as storage/.htaccess)

// media: always through Shared/media.php (Range + sign-in check)
if ($inStorage && preg_match('~^/storage/(videos|web|lite|thumbs|manga|mthumbs|audio|mvar)/.+~', $path)) {
    $_GET['f'] = substr($path, 9);
    require __DIR__.'/Shared/media.php';
    return true;
}

// scripts and styles: compressed + cached (a link like  file.js?v=123  never changes, so it may be kept for a month)
$file = realpath(__DIR__.$path);
if ($file !== false && !$inStorage && is_file($file) && strpos($file, realpath(__DIR__).DIRECTORY_SEPARATOR) === 0 && preg_match('~\.(css|js|mjs|svg)$~i', $file, $m)) {
    $types = ['css' => 'text/css; charset=utf-8', 'js' => 'text/javascript; charset=utf-8', 'mjs' => 'text/javascript; charset=utf-8', 'svg' => 'image/svg+xml'];
    $mt = (int)filemtime($file); $size = (int)filesize($file); $etag = '"'.dechex($mt).'-'.dechex($size).'"';
    header('Content-Type: '.$types[strtolower($m[1])]); header('Vary: Accept-Encoding'); header('ETag: '.$etag); header('Last-Modified: '.gmdate('D, d M Y H:i:s', $mt).' GMT');
    header('Cache-Control: '.(isset($_GET['v']) ? 'public, max-age=2592000, immutable' : 'no-cache'));
    if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) { http_response_code(304); return true; }
    $send = $file;
    if (stripos((string)($_SERVER['HTTP_ACCEPT_ENCODING'] ?? ''), 'gzip') !== false && function_exists('gzencode')) {
        $gz = sys_get_temp_dir().DIRECTORY_SEPARATOR.'hubgz-'.md5($file).'-'.dechex($mt).'-'.dechex($size).'.gz';
        if (!is_file($gz)) { $tmp = $gz.'.'.getmypid(); if (@file_put_contents($tmp, gzencode((string)file_get_contents($file), 6)) !== false) @rename($tmp, $gz); }
        if (is_file($gz)) { header('Content-Encoding: gzip'); $send = $gz; }
    }
    header('Content-Length: '.filesize($send));
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'HEAD') readfile($send);
    return true;
}

// pages and answers of the API (HTML, JSON, subtitles): compressed on the way out. The video list and the pages were sent as plain text, which is slow on wifi / phones.
// Only when the browser accepts gzip, only whole answers of 1 KB or more that are text, and never for the streaming endpoints (speed test, zip download, pictures).
if (stripos((string)($_SERVER['HTTP_ACCEPT_ENCODING'] ?? ''), 'gzip') !== false && function_exists('gzencode') && ($_SERVER['REQUEST_METHOD'] ?? '') !== 'HEAD'
    && (substr($path, -1) === '/' || preg_match('~\.php$~i', $path)) && !preg_match('~/(iphone|zip|cover|thumb)\.php$~i', $path)) {
    define('HUB_GZ', 1);
    ob_start(function ($buf, $phase) {
        if (($phase & PHP_OUTPUT_HANDLER_START) === 0 || ($phase & PHP_OUTPUT_HANDLER_FINAL) === 0) return false;   // the script flushed in pieces: leave it alone
        if (strlen($buf) < 1024 || http_response_code() !== 200) return false;
        $ct = ''; foreach (headers_list() as $h) { if (stripos($h, 'Content-Encoding:') === 0 || stripos($h, 'Content-Disposition:') === 0) return false; if (stripos($h, 'Content-Type:') === 0) $ct = substr($h, 13); }
        if ($ct !== '' && !preg_match('~^\s*(text/|application/(json|javascript|xml)|image/svg)~i', $ct)) return false;
        $gz = gzencode($buf, 4); if ($gz === false || strlen($gz) >= strlen($buf)) return false;
        header('Content-Encoding: gzip'); header('Vary: Accept-Encoding'); header('Content-Length: ' . strlen($gz));
        return $gz;
    });
}

return false;   // everything else: php -S as usual (pages, API, pictures, fonts)
