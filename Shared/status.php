<?php
require_once __DIR__.'/authlib.php'; au_gate_json(); require_once __DIR__.'/sessions.php';
require_once __DIR__.'/imglib.php';
// Read-only status for the hub + settings page (JSON). Cheap by default; ?full=1 also measures folder sizes and tests ffmpeg.
// POST a=markers  deletes only the "failed" marker files (thumbs/*.fail, mthumbs/*.none) so those covers/thumbnails are tried again.
error_reporting(0); ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
$root = dirname(__DIR__); $st = $root.'/storage'; $full = isset($_GET['full']);

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' && ($_POST['a'] ?? '') === 'markers') {
    $n = 0;
    foreach ([glob($st.'/thumbs/*.fail') ?: [], glob($st.'/mthumbs/*.none') ?: [], glob($st.'/mthumbs/*.fail') ?: []] as $list) foreach ($list as $f) if (@unlink($f)) $n++;
    echo json_encode(['ok' => 1, 'removed' => $n]); exit;
}

$out = ['php' => PHP_VERSION, 'os' => PHP_OS_FAMILY, 'time' => time(), 'full' => $full];
$mods = function_exists('apache_get_modules') ? apache_get_modules() : null;   // speed: is PHP's code cache on, does Apache compress and cache?
$cb = img_cwebp_bin() !== '';
$out['perf'] = ['opcache' => function_exists('opcache_get_status') ? (bool)(@opcache_get_status(false)['opcache_enabled'] ?? false) : false, 'server' => (string)($_SERVER['SERVER_SOFTWARE'] ?? ''), 'deflate' => $mods === null ? null : in_array('mod_deflate', $mods, true), 'expires' => $mods === null ? null : in_array('mod_expires', $mods, true), 'webp' => $cb || function_exists('imagewebp')];
$out['ext'] = ['sqlite' => pdo_sqlite_ready(), 'gd' => function_exists('imagecreatetruecolor'), 'cwebp' => $cb, 'zip' => class_exists('ZipArchive'), 'mbstring' => extension_loaded('mbstring')];

// ffmpeg (path comes from Video/config.php). Cheap mode only checks that a full path exists; null = "not known"
$cfg = @include $root.'/Video/config.php'; $ff = is_array($cfg) && !empty($cfg['ffmpeg']) ? $cfg['ffmpeg'] : 'ffmpeg';
$ok = (strpbrk($ff, '/\\') !== false && is_file($ff)) ? true : null;
if ($ok === null && strpbrk($ff, '/\\') === false) foreach (explode(PATH_SEPARATOR, (string)getenv('PATH')) as $__d) if ($__d !== '' && @is_file(rtrim($__d, '/\\').'/'.$ff.(DIRECTORY_SEPARATOR === '\\' ? '.exe' : ''))) { $ok = true; break; }   // plain "ffmpeg": look for it in the PATH (a file check, nothing is run) so the chip is green instead of orange
if ($full && function_exists('exec')) { $o = []; $rc = 1; @exec('"'.$ff.'" -version 2>&1', $o, $rc); $ok = $rc === 0; }
$out['ffmpeg'] = $ok;

// library numbers
$v = ['count' => null, 'favs' => null, 'bytes' => null, 'lastScan' => is_file($st.'/.lastscan') ? filemtime($st.'/.lastscan') : null];
if (pdo_sqlite_ready() && is_file($st.'/library.db')) {
    try {
        $db = new PDO('sqlite:'.$st.'/library.db', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 2]);
        $v['count'] = (int)$db->query('SELECT COUNT(*) FROM videos')->fetchColumn();
        try { $v['favs'] = sess_fav_count($db); } catch (Throwable $e) {}
        if ($full) $v['bytes'] = (int)$db->query('SELECT COALESCE(SUM(size),0) FROM videos')->fetchColumn();
    } catch (Throwable $e) {}
}
$out['video'] = $v;
$m = ['folders' => null, 'favs' => null];
$mr = $st.'/manga';
if (is_dir($mr)) { $n = 0; foreach (@scandir($mr) ?: [] as $e) if ($e !== '.' && $e !== '..' && $e[0] !== '.' && is_dir($mr.'/'.$e)) $n++; $m['folders'] = $n; }
$sj = is_file(sess_file('mstate.json')) ? json_decode(@file_get_contents(sess_file('mstate.json')), true) : null;
if (is_array($sj)) $m['favs'] = count($sj['favs'] ?? []);
$out['manga'] = $m;
$bn = [];   // what waits in the recycle bin (cheap count: indexed items + top-level folders left by older versions; the bin page has the exact list)
require_once __DIR__.'/binlib.php'; $bi = bi_load();
foreach (['videos' => 'recycle bin/videos', 'manga' => 'recycle bin/manga', 'trash' => 'manga/( for delete )'] as $k => $d) {
    $n = 0; $roots = [];
    foreach ($bi[$k] as $key => $e) if (file_exists($st.'/'.$d.'/'.$key)) { $n++; $roots[explode('/', (string)$key)[0]] = 1; }
    if (is_dir($st.'/'.$d)) foreach (@scandir($st.'/'.$d) ?: [] as $e) if ($e !== '.' && $e !== '..' && !in_array($e, ['Thumbs.db', 'desktop.ini', '.DS_Store'], true) && !isset($roots[$e])) $n++;
    $bn[$k] = $n;
}
$out['bin'] = $bn;
$out['disk'] = ['free' => @disk_free_space($st) ?: null, 'total' => @disk_total_space($st) ?: null];

if ($full) {   // sizes of the cache folders (capped at ~3 s: "approx" = it stopped early)
    $deadline = microtime(true) + 3.0;
    $size = function ($d) use ($deadline) {
        $t = 0; $n = 0; $cut = false;
        if (!is_dir($d)) return ['bytes' => 0, 'files' => 0, 'approx' => false];
        try { foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($d, FilesystemIterator::SKIP_DOTS)) as $f) { if ($f->isFile()) { $t += $f->getSize(); $n++; } if (($n & 255) === 0 && microtime(true) > $deadline) { $cut = true; break; } } } catch (Throwable $e) {}
        return ['bytes' => $t, 'files' => $n, 'approx' => $cut];
    };
    $out['sizes'] = ['thumbs' => $size($st.'/thumbs'), 'web' => $size($st.'/web'), 'lite' => $size($st.'/lite'), 'mthumbs' => $size($st.'/mthumbs'), 'mcache' => $size($st.'/mcache'), 'videos' => $size($st.'/videos'), 'manga' => $size($st.'/manga')];
    $out['markers'] = count(glob($st.'/thumbs/*.fail') ?: []) + count(glob($st.'/mthumbs/*.none') ?: []) + count(glob($st.'/mthumbs/*.fail') ?: []);
}
echo json_encode($out, JSON_INVALID_UTF8_SUBSTITUTE);
