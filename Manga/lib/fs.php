<?php
error_reporting(E_ALL & ~E_NOTICE & ~E_DEPRECATED); ini_set('display_errors', '0'); ini_set('log_errors', '1'); ini_set('error_log', __DIR__.'/../../storage/error.log');   // never printed into images / JSON, logged to storage/error.log instead
require_once __DIR__.'/../../Shared/sessions.php';
require_once __DIR__.'/../../Shared/imglib.php';
// Shared helpers: safe paths, one-level folder listing (cached), cover thumbnails
const IMG = ['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif'];
const TRASH = '( for delete )';   // folder the editor moves "deleted" folders into; the site never reads it, you can delete it yourself later
const ARC = ['cbz', 'zip'];   // archives that count as chapters (needs PHP's ZipArchive; .rar/.cbr/.7z cannot be read by PHP)
function isArc($n) { return class_exists('ZipArchive') && in_array(strtolower(pathinfo($n, PATHINFO_EXTENSION)), ARC, true); }
function zipImages($file) {   // picture entries of an archive in natural order. chapter.php and page.php both use THIS list, so index i = same page everywhere
    $z = new ZipArchive; if ($z->open($file) !== true) return [];
    $l = []; for ($i = 0; $i < $z->numFiles; $i++) { $n = (string)$z->getNameIndex($i); if ($n === '' || substr($n, -1) === '/' || junk($n)) continue; if (in_array(strtolower(pathinfo($n, PATHINFO_EXTENSION)), IMG, true)) $l[] = $n; }
    $z->close(); natcasesort($l); return array_values($l);
}
function zipData($tok) {   // "ZIP|<archive>|<entry>" -> the picture's bytes (used for covers)
    $p = explode('|', $tok, 3); if (count($p) < 3) return null;
    $z = new ZipArchive; if ($z->open($p[1]) !== true) return null;
    $d = $z->getFromName($p[2]); $z->close(); return $d === false ? null : $d;
}
function mroot() { return realpath(__DIR__.'/../../storage/manga'); }
function sroot() { return realpath(__DIR__.'/../../storage') ?: __DIR__.'/../../storage'; }   // data folder (mtags, mstate, caches). dirname(mroot()) was wrong when storage/manga is a junction / symlink
function skip($n) { return strncmp($n, '._', 2) === 0 || in_array($n, ['.DS_Store', '.AppleDouble', '.TemporaryItems', '.Trashes', '.Spotlight-V100', '.fseventsd', '@eaDir', '#recycle', '__MACOSX', '$RECYCLE.BIN', 'System Volume Information', 'Thumbs.db', 'desktop.ini', TRASH], true); }   // OS / NAS junk (a series called ".hack" stays visible)
function junk($p) { foreach (explode('/', str_replace('\\', '/', $p)) as $s) if ($s !== '' && skip($s)) return true; return false; }
function mvirt($rel) { try { require_once __DIR__.'/mdb.php'; return mdb_vfind($rel); } catch (Throwable $e) { return null; } }   // "Category/Group title" of a grouped series (nothing on disk) -> its node
function mexists($rel) { return (bool)(safeDir((string)$rel) || mvirt((string)$rel)); }   // a real folder, or a grouped series
function crel($rel) { $r = mroot(); $d = safeDir($rel); if ($r && $d && $d !== $r) return str_replace('\\', '/', substr($d, strlen($r) + 1)); return mvirt($rel) ? trim(str_replace('\\', '/', (string)$rel), '/') : null; }   // canonical "series/chapter" path; null = missing, or the library root itself
function mlive() { try { return ($r = mroot()) && (new FilesystemIterator($r))->valid(); } catch (Throwable $e) { return false; } }   // false = library drive offline / empty mount point
function matomic($f, $s) { if ($s === false || $s === '') return false; $t = $f.'.'.getmypid().'.tmp'; if (file_put_contents($t, $s) !== false && @rename($t, $f)) return true; @unlink($t); return file_put_contents($f, $s, LOCK_EX) !== false; }   // never leaves a half-written (or empty) file behind
function mlock() {   // serialises read-modify-write of mtags.json / mstate.json; released when the script ends (or by the caller)
    static $h = null;
    if (is_resource($h)) return $h;   // already held by this request: a second handle on Windows would wait for ourselves forever
    $h = @fopen(sroot().'/.mlock', 'c'); if ($h) flock($h, LOCK_EX); return $h;
}
function safeDir($rel) {
    $r = mroot(); if (!$r || strpos($rel, "\0") !== false || junk($rel)) return null;
    $p = realpath($r.DIRECTORY_SEPARATOR.$rel);
    if (!$p || !(is_dir($p) || (is_file($p) && isArc($p)))) return null;   // a folder, or a .cbz / .zip chapter
    if ($p === $r || strpos($p, $r.DIRECTORY_SEPARATOR) === 0) return $p;
    require_once __DIR__.'/../../Shared/folders.php';
    $rel = trim(str_replace('\\', '/', $rel), '/');   // an added folder: keep the path inside the library, not where the link points
    return (!preg_match('~(^|/)\.\.?(/|$)~', $rel) && fd_allowed($p)) ? $r.DIRECTORY_SEPARATOR.$rel : null;
}
function codeless($n) {   // "[177013] Title" / "Title [nhentai 177013]" -> "Title": the number in [] helps you FIND a book but must not decide its place in the list
    $s = trim(preg_replace('/\s*\[\s*(?:(?:nhentai|nh)[\s#:_-]*|#)?\d+\s*\]\s*/iu', ' ', $n) ?? $n); return $s === '' ? $n : $s;
}
function natList($dir) { $l = array_values(array_filter(array_diff(@scandir($dir) ?: [], ['.', '..']), fn($n) => !skip($n))); natcasesort($l); return array_values($l); }
function firstImage($dir, $depth = 3) {
    $subs = [];
    foreach (natList($dir) as $n) {
        $f = $dir.DIRECTORY_SEPARATOR.$n;
        if (is_dir($f)) { $subs[] = $f; continue; }
        if (isArc($n)) { if ($z = zipImages($f)) return 'ZIP|'.$f.'|'.$z[0]; continue; }
        if (in_array(strtolower(pathinfo($n, PATHINFO_EXTENSION)), IMG)) return $f;
    }
    if ($depth > 0) foreach ($subs as $s) if ($i = firstImage($s, $depth - 1)) return $i;
    return null;
}
// One directory level only (no recursion, no page lists). Cached until the folder changes.
function listing($rel) {
    $dir = safeDir($rel); if (!$dir) return null;
    if (is_file($dir)) return ['path' => $rel, 'dirs' => [], 'imgs' => count(zipImages($dir)), 'arc' => 1];   // an archive is a chapter: no sub-folders, its pictures are inside
    $cache = sroot().'/mcache/'.md5($rel).'.json'; $m = filemtime($dir);
    if (is_file($cache) && ($c = json_decode(file_get_contents($cache), true)) && $c['m'] === $m && ($c['v'] ?? 0) === 2) return $c['d'];
    $dirs = []; $imgs = 0;
    foreach (new DirectoryIterator($dir) as $f) {
        if ($f->isDot() || skip($f->getFilename())) continue;
        if ($f->isDir() || ($f->isFile() && isArc($f->getFilename()))) $dirs[] = $f->getFilename();   // archives are listed like chapter folders
        elseif (in_array(strtolower($f->getExtension()), array_merge(IMG, ['pdf']))) $imgs++;
    }
    usort($dirs, fn($a, $b) => strnatcasecmp(codeless($a), codeless($b)) ?: strnatcasecmp($a, $b));   // [numbers] are ignored when sorting
    $d = ['path' => $rel, 'dirs' => array_values($dirs), 'imgs' => $imgs];
    @mkdir(dirname($cache), 0777, true);
    matomic($cache, json_encode(['m' => $m, 'v' => 2, 'd' => $d], JSON_INVALID_UTF8_SUBSTITUTE));
    return $d;
}
function mthumb_find($out) {   // cached cover/thumb: prefer new WebP cache, still serve older JPEG cache files
    $webp = preg_replace('/\.jpe?g$/i', '.webp', $out);
    if ($webp !== $out && is_file($webp) && filesize($webp) > 0) return $webp;
    return (is_file($out) && filesize($out) > 0) ? $out : null;
}
function mthumb_mime($f) { return strtolower(pathinfo($f, PATHINFO_EXTENSION)) === 'webp' ? 'image/webp' : 'image/jpeg'; }
function makeThumb($src, $out, $w = 320) {   // 3:4 cover crop; returns the written path (WebP via cwebp, else JPEG via GD) or false
    $zip = strncmp($src, 'ZIP|', 4) === 0;
    $data = $zip ? zipData($src) : null;
    if ($zip && !is_string($data)) return false;
    $inf = $zip ? @getimagesizefromstring($data) : @getimagesize($src);
    if (!$inf || $inf[0] < 1 || $inf[1] < 1) return false;
    [$sw, $sh, $type] = $inf;
    $th = (int)round($w * 4 / 3); $cw = $sw; $ch = $sh; $x = 0;   // same crop as before: 3:4, wide pictures centred, tall ones from the top
    if ($sw * 4 > $sh * 3) { $cw = (int)($sh * 3 / 4); $x = (int)(($sw - $cw) / 2); } else { $ch = (int)($sw * 4 / 3); }
    if ($cw < 1 || $ch < 1) return false;
    $base = preg_replace('/\.[A-Za-z0-9]+$/', '', $out); $webpOut = $base.'.webp'; $jpgOut = $base.'.jpg';
    // 1. cwebp: crops + resizes + encodes in one native pass (JPEG/PNG/WebP sources), writes WebP
    if (img_cwebp_type($type) && img_cwebp_bin() !== '' && function_exists('exec')) {
        $srcPath = $src; $tmpSrc = '';
        if ($zip) { $tmpSrc = $base.'.'.getmypid().'.src'; if (@file_put_contents($tmpSrc, $data) === strlen($data)) $srcPath = $tmpSrc; else $srcPath = ''; }
        $tmp = $base.'.'.getmypid().'.tmp';
        $ok = $srcPath !== '' && img_cwebp_run($srcPath, $tmp, 72, [$x, 0, $cw, $ch], [$w, $th]);
        if ($tmpSrc !== '') @unlink($tmpSrc);
        if ($ok && @rename($tmp, $webpOut)) { @unlink($jpgOut); return $webpOut; }
        @unlink($tmp);
    }
    // 2. GD fallback (old JPEG cache format; also handles GIF/AVIF when GD can read them)
    if (!function_exists('imagecreatetruecolor') || !function_exists('imagejpeg')) return false;
    $fn = [IMAGETYPE_JPEG => 'imagecreatefromjpeg', IMAGETYPE_PNG => 'imagecreatefrompng', IMAGETYPE_GIF => 'imagecreatefromgif', IMAGETYPE_WEBP => 'imagecreatefromwebp'][$type] ?? null;
    if ($fn === null && defined('IMAGETYPE_AVIF') && $type === IMAGETYPE_AVIF) $fn = 'imagecreatefromavif';   // PHP 8.1+ only
    if ($zip) $im = @imagecreatefromstring($data);   // also works for uploads whose temporary file has no extension
    else $im = ($fn && function_exists($fn)) ? @$fn($src) : false;
    if (!$im) return false;
    $dst = imagecreatetruecolor($w, $th);
    imagecopyresampled($dst, $im, 0, 0, $x, 0, $w, $th, $cw, $ch);
    $tmp = $jpgOut.'.'.getmypid().'.tmp';   // own temp name: two requests for the same cover no longer write into one file
    imagejpeg($dst, $tmp, 72); unset($im, $dst);   // free the decoded picture right away
    if (is_file($tmp) && @rename($tmp, $jpgOut)) { @unlink($webpOut); return $jpgOut; }
    @unlink($tmp); return is_file($jpgOut) ? $jpgOut : false;
}
function mthumb_orig($src) {   // no cwebp/GD or format unsupported: send the original picture bytes
    $mt = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'avif' => 'image/avif', 'gif' => 'image/gif'][strtolower(pathinfo($src, PATHINFO_EXTENSION))] ?? 'application/octet-stream';
    header("Content-Type: $mt"); header('Cache-Control: public,max-age=86400'); if (strncmp($src, 'ZIP|', 4) === 0) echo (string)zipData($src); else readfile($src); exit;
}
function mthumb_jobs() {   // how many manga pictures may be decoded at once: the Speed setting (default 2), capped at 4 to keep memory in check
    $f = sroot().'/perf.json'; $d = is_file($f) ? json_decode((string)@file_get_contents($f), true) : null;
    $n = is_array($d) && isset($d['jobs']) ? (int)$d['jobs'] : 2;
    return max(1, min(4, $n));
}
function mthumb_slot($dir, $wait = 40) {   // one of N lock slots shared by cover.php / pthumb.php; null when all stayed busy for $wait seconds
    @mkdir($dir, 0777, true); $n = mthumb_jobs(); $end = microtime(true) + max(0, $wait);
    do {
        for ($i = 0; $i < $n; $i++) { $h = @fopen($dir.'/.lock'.($i ? $i : ''), 'c'); if ($h && flock($h, LOCK_EX | LOCK_NB)) return $h; if ($h) fclose($h); }
        if (microtime(true) >= $end) break;
        usleep(20000);
    } while (true);
    return null;
}
function mthumb_unlock($h) { if ($h) { flock($h, LOCK_UN); fclose($h); } }

// Hand-made tags per folder, stored in storage/mtags.json  {"cat/series": ["tag", ...]}
function mtags_load() { $f = sroot().'/mtags.json'; return is_file($f) ? (json_decode(file_get_contents($f), true) ?: []) : []; }
// Artist per folder / chapter, written by hand (storage/martists.json  {"cat/series/chapter": "name"}). Follows renames like the tags do.
function mart_load() { $f = sroot().'/martists.json'; return is_file($f) ? (json_decode(file_get_contents($f), true) ?: []) : []; }
function mart_save($m) { matomic(sroot().'/martists.json', json_encode($m ?: new stdClass, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE)); }
function mtags_save($m) { matomic(sroot().'/mtags.json', json_encode($m, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE)); }
function mslug($s) {   // tag name: lowercase words joined by "-"; the booru style  sara_(genshin_impact)  (what the name dictionary writes for characters) is kept exactly as it is
    $l = mb_strtolower((string)$s); if (mb_strlen($l) <= 90 && preg_match('/^[\p{L}\p{N}]+(?:_[\p{L}\p{N}]+)*_\([\p{L}\p{N}]+(?:_[\p{L}\p{N}]+)*\)$/u', $l)) return $l;
    return mb_substr(trim(preg_replace('/[^\p{L}\p{N}]+/u', '-', $l), '-'), 0, 40);
}

// Favorites + recently read chapters (storage/mstate.json): {"favs": {"path": {"s": "status", "t": time}}, "recent": ["path", ...]}
function st_file() { return sess_file('mstate.json'); }   // per session (Settings > Connection > Sessions)
function st_load() { $f = st_file(); $d = is_file($f) ? json_decode(file_get_contents($f), true) : null; return (is_array($d) ? $d : []) + ['favs' => [], 'recent' => []]; }
function st_save($d) { matomic(st_file(), json_encode($d, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE)); }
require_once __DIR__.'/../../Shared/authlib.php'; if (!defined('AU_NOGATE')) au_gate_json();   // PIN lock: every Manga endpoint (and the recycle bin, which loads this file) needs an unlocked session
