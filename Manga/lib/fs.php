<?php
error_reporting(E_ALL & ~E_NOTICE & ~E_DEPRECATED); ini_set('display_errors', '0'); ini_set('log_errors', '1'); ini_set('error_log', __DIR__.'/../../storage/error.log');   // never printed into images / JSON, logged to storage/error.log instead
require_once __DIR__.'/../../Shared/sessions.php';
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
function makeThumb($src, $out, $w = 320) {   // 3:4 cover crop; returns false if GD can't do it
    if (!function_exists('imagecreatetruecolor')) return false;
    $fn = ['jpg' => 'imagecreatefromjpeg', 'jpeg' => 'imagecreatefromjpeg', 'png' => 'imagecreatefrompng', 'gif' => 'imagecreatefromgif',
           'webp' => 'imagecreatefromwebp', 'avif' => 'imagecreatefromavif'][strtolower(pathinfo($src, PATHINFO_EXTENSION))] ?? null;
    if (strncmp($src, 'ZIP|', 4) === 0) { $zd = zipData($src); $im = $zd === null ? false : @imagecreatefromstring($zd); }   // picture inside an archive
    else $im = ($fn && function_exists($fn)) ? @$fn($src) : false;
    if (!$im) return false;
    $sw = imagesx($im); $sh = imagesy($im); $cw = $sw; $ch = $sh; $x = 0;
    if ($sw * 4 > $sh * 3) { $cw = (int)($sh * 3 / 4); $x = (int)(($sw - $cw) / 2); } else { $ch = (int)($sw * 4 / 3); }
    $th = (int)round($w * 4 / 3); $dst = imagecreatetruecolor($w, $th);
    imagecopyresampled($dst, $im, 0, 0, $x, 0, $w, $th, $cw, $ch);
    $tmp = $out.'.'.getmypid().'.tmp';   // own temp name: two requests for the same cover no longer write into one file
    imagejpeg($dst, $tmp, 72); unset($im, $dst);   // free the decoded picture right away
    if (is_file($tmp) && @rename($tmp, $out)) return true;
    @unlink($tmp); return is_file($out);
}
function mthumb_orig($src) {   // GD missing or format unsupported: send the original picture bytes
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
