<?php
// Data saver for slow connections. Manga pictures are scaled down + saved as WebP ONCE (storage/mvar/), then every later view is just a small cached file.
// Settings: storage/remote.json (server-wide: cache; and the owner's own choices) and storage/s/<id>/remote.json (every other account's own choices) = {"mode": "off|auto|all", "profile": "balanced|saver|ultra|custom", "width": 900, "quality": 50, "thumbs": true, "cache": 1.5}
//   off  = nobody          auto = only visitors outside your own network (default)          all = everybody, also you
// A device can override "off/auto" with the cookie hub_ds=1 (always saver) / hub_ds=0 (always full quality). "all" cannot be overridden.
require_once __DIR__.'/authlib.php';
const RM_PROFILES = ['balanced' => [1100, 62], 'saver' => [900, 50], 'ultra' => [700, 38]];   // [max width px, quality]  (double-page spreads get 1.6x the width)

function rm_file() { return au_dir().'/remote.json'; }   // server-wide: the space the small copies may use ("cache"), and the defaults before somebody chose
function rm_my_file() { return sess_file('remote.json'); }   // each account's OWN choices (who gets smaller files, page quality, thumbnails). The owner's is the same file as the server-wide one.
function rm_read($f) { $d = is_file($f) ? json_decode((string)@file_get_contents($f), true) : null; return is_array($d) ? $d : []; }
function rm_get() {
    if (isset($GLOBALS['rm_c'])) return $GLOBALS['rm_c'];
    $d = array_merge(rm_read(rm_file()), array_diff_key(rm_read(rm_my_file()), ['cache' => 1]));
    return $GLOBALS['rm_c'] = [
        'mode' => in_array($d['mode'] ?? '', ['off', 'auto', 'all'], true) ? $d['mode'] : 'auto',
        'profile' => (isset(RM_PROFILES[$d['profile'] ?? '']) || ($d['profile'] ?? '') === 'custom') ? $d['profile'] : 'saver',
        'width' => max(500, min(1600, (int)($d['width'] ?? 900))), 'quality' => max(20, min(90, (int)($d['quality'] ?? 50))),   // used by the "custom" profile
        'thumbs' => !isset($d['thumbs']) || !empty($d['thumbs']),   // also shrink covers and video thumbnails
        'cache' => max(0.25, min(50, (float)(rm_read(rm_file())['cache'] ?? 1.5)))   // GB the small copies may use
    ];
}
function rm_set(array $n) {   // only the keys that are given change; "cache" is server-wide, the rest is this account's
    unset($GLOBALS['rm_c']); @mkdir(au_dir(), 0777, true); @mkdir(dirname(rm_my_file()), 0777, true); $ok = true;
    $mine = array_diff_key($n, ['cache' => 1]); $srv = array_intersect_key($n, ['cache' => 1]);
    if ($mine) { $f = rm_my_file(); $ok = @file_put_contents($f, json_encode(array_merge(rm_read($f), $mine)), LOCK_EX) !== false && $ok; }
    if ($srv) { $f = rm_file(); $ok = @file_put_contents($f, json_encode(array_merge(rm_read($f), $srv)), LOCK_EX) !== false && $ok; }
    unset($GLOBALS['rm_c']); return $ok;
}
function rm_wq() { $c = rm_get(); return $c['profile'] === 'custom' ? [$c['width'], $c['quality']] : RM_PROFILES[$c['profile']]; }   // [max width, quality] for pages
function rm_cache_max() { return (int)(rm_get()['cache'] * 1073741824); }
function rm_client_ip() {   // behind a LOCAL proxy / tunnel (Cloudflare tunnel, nginx on the same PC) the real visitor is in a header; only trusted when the request comes from this PC itself
    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? '');
    if ($ip === '127.0.0.1' || $ip === '::1') {
        foreach (['HTTP_CF_CONNECTING_IP', 'HTTP_X_REAL_IP'] as $h) if (!empty($_SERVER[$h]) && filter_var($_SERVER[$h], FILTER_VALIDATE_IP)) return $_SERVER[$h];
        if (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) { $x = trim(explode(',', $_SERVER['HTTP_X_FORWARDED_FOR'])[0]); if (filter_var($x, FILTER_VALIDATE_IP)) return $x; }
    }
    return $ip;
}
function rm_active() {
    $c = rm_get(); if ($c['mode'] === 'all') return true;
    $ck = (string)($_COOKIE['hub_ds'] ?? ''); if ($ck === '1') return true;
    if ($c['mode'] === 'off' || $ck === '0') return false;
    return !au_is_lan(rm_client_ip());
}
function rm_status() { $c = rm_get(); $w = rm_wq(); return $c + ['active' => rm_active(), 'lan' => au_is_lan(rm_client_ip()), 'ip' => rm_client_ip(), 'webp' => function_exists('imagewebp'), 'gd' => function_exists('imagecreatefromstring'), 'wq' => $w, 'profiles' => RM_PROFILES]; }

function rm_dir() { $d = au_dir().'/mvar'; if (!is_dir($d)) @mkdir($d, 0777, true); return $d; }
function rm_files() {   // the small copies (scandir: GLOB_BRACE does not exist on every system)
    $l = @scandir(rm_dir()); $o = []; if (!$l) return $o;
    foreach ($l as $n) if ($n !== '' && $n[0] !== '.' && preg_match('/\.(webp|jpg)$/', $n)) $o[] = rm_dir().'/'.$n;
    return $o;
}
function rm_stat_file() { return rm_dir().'/.stats.json'; }
function rm_stat_get() { $d = is_file(rm_stat_file()) ? json_decode((string)@file_get_contents(rm_stat_file()), true) : null; $d = is_array($d) ? $d : []; return ['n' => (int)($d['n'] ?? 0), 'orig' => (float)($d['orig'] ?? 0), 'out' => (float)($d['out'] ?? 0), 'since' => (int)($d['since'] ?? 0)]; }
function rm_stat_add($orig, $out) {   // running total of what the conversions saved
    $h = @fopen(rm_stat_file(), 'c+'); if (!$h) return; flock($h, LOCK_EX);
    $d = json_decode((string)stream_get_contents($h), true); $d = is_array($d) ? $d : [];
    $d = ['n' => (int)($d['n'] ?? 0) + 1, 'orig' => (float)($d['orig'] ?? 0) + $orig, 'out' => (float)($d['out'] ?? 0) + $out, 'since' => (int)($d['since'] ?? time())];
    ftruncate($h, 0); rewind($h); fwrite($h, json_encode($d)); fflush($h); flock($h, LOCK_UN); fclose($h);
}
function rm_stat_reset() { @unlink(rm_stat_file()); }
function rm_cache_stat() { $n = 0; $b = 0; foreach (rm_files() as $f) { $n++; $b += (int)@filesize($f); } return ['files' => $n, 'bytes' => $b, 'max' => rm_cache_max(), 'stats' => rm_stat_get()]; }
function rm_cache_clear() { $n = 0; foreach (glob(rm_dir().'/*') ?: [] as $f) if (is_file($f) && basename($f)[0] !== '.' && @unlink($f)) $n++; return ['removed' => $n]; }
function rm_prune() {   // oldest first, until the cache is under the limit
    $l = []; $t = 0; foreach (rm_files() as $f) { $s = (int)@filesize($f); $l[$f] = [(int)@filemtime($f), $s]; $t += $s; }
    $max = rm_cache_max(); if ($t <= $max) return; uasort($l, fn($a, $b) => $a[0] <=> $b[0]);
    foreach ($l as $f => $v) { if ($t <= $max * 0.8) break; if (@unlink($f)) $t -= $v[1]; }
}
function rm_find($base) { foreach (['webp', 'jpg'] as $e) { $f = "$base.$e"; if (is_file($f) && filesize($f) > 0) return $f; } return null; }

/* cwebp (from the WebP tools, libwebp) does decode + resize + lossy WebP encode in one C pass, about twice as fast as GD in PHP.
   Used when it is installed; otherwise the GD code in rm_variant() does the same job. Set MEDIAHUB_CWEBP to a path to choose one,
   or to "0" (or an invalid path) to turn this fast path off. */
function rm_cwebp_bin() {
    $env = getenv('MEDIAHUB_CWEBP');
    if ($env !== false) { $env = trim($env); return ($env !== '' && $env !== '0' && is_file($env) && is_executable($env)) ? $env : ''; }
    $win = DIRECTORY_SEPARATOR === '\\';
    $names = $win ? ['cwebp.exe', 'cwebp.bat', 'cwebp.cmd'] : ['cwebp'];
    $dirs = array_merge(explode(PATH_SEPARATOR, (string)getenv('PATH')), $win ? [] : ['/usr/bin', '/usr/local/bin', '/opt/homebrew/bin', '/opt/local/bin']);
    foreach (array_filter($dirs) as $d) foreach ($names as $n) { $f = rtrim($d, '/\\').DIRECTORY_SEPARATOR.$n; if (is_file($f) && is_executable($f)) return $f; }
    return '';
}

/* Returns the path of the small copy (made now if needed), or null = "send the original instead" (gif, tiny, unreadable, no GD, copy not smaller).
   $key identifies the source picture + its version; $load() returns the original bytes (only called when the copy does not exist yet). */
function rm_variant($key, $load, $o = []) {   // $o: w, q (default = the chosen profile), min (originals smaller than this many bytes are left alone), spread (double pages get a wider copy)
    [$tw, $q] = rm_wq(); $tw = (int)($o['w'] ?? $tw); $q = (int)($o['q'] ?? $q); $min = (int)($o['min'] ?? 120000); $spread = $o['spread'] ?? true;
    $base = rm_dir().'/'.md5($key.'|'.$tw.'|'.$q);
    if ($f = rm_find($base)) return $f;
    if (is_file("$base.skip") || !function_exists('imagecreatefromstring')) return null;
    $slot = @fopen(rm_dir().'/.slot'.(crc32($key) & 1), 'c'); if ($slot) flock($slot, LOCK_EX);   // at most 2 conversions at once: a few friends opening a chapter must not freeze your PC
    $res = null;
    try {
        if ($f = rm_find($base)) return $res = $f;   // another request finished it while we waited
        $data = $load(); if (!is_string($data) || $data === '') return null;
        $inf = @getimagesizefromstring($data); if (!$inf) return null;
        [$sw, $sh, $type] = $inf; $osz = strlen($data);
        if ($type === IMAGETYPE_GIF || $sw * $sh > 40000000) return null;   // gif may be animated; > 40 megapixel would eat the PHP memory
        $w = ($spread && $sw > $sh * 1.15) ? (int)($tw * 1.6) : $tw;   // double-page spread
        if ($sw <= $w && $osz < $min) { @touch("$base.skip"); return null; }   // already small
        @ini_set('memory_limit', '768M'); @set_time_limit(60);
        $nh = $sw > $w ? max(1, (int)round($sh * $w / $sw)) : $sh;
        $webp = function_exists('imagewebp') && $nh <= 16000;   // WebP cannot be taller than 16383 px (long webtoon strips fall back to JPEG)
        $ext = $webp ? 'webp' : 'jpg'; $tmp = "$base.".getmypid().'.tmp';
        $ok = false;
        if ($webp && function_exists('exec') && in_array($type, [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) {
            $cb = rm_cwebp_bin(); $src = "$base.".getmypid().'.src';
            if ($cb !== '' && @file_put_contents($src, $data) === strlen($data)) {
                $cmd = escapeshellarg($cb).' -quiet -mt -q '.$q.' -m 4'.($sw > $w ? ' -resize '.$w.' 0' : '').' '.escapeshellarg($src).' -o '.escapeshellarg($tmp).(DIRECTORY_SEPARATOR === '\\' ? ' 2>NUL' : ' 2>/dev/null');
                $out = []; $rc = 1; @exec($cmd, $out, $rc);
                $ok = $rc === 0 && is_file($tmp) && filesize($tmp) > 0;
            }
            @unlink($src);
            if (!$ok) @unlink($tmp);   // cwebp could not do it: the GD code below takes over
        }
        if (!$ok) {
            $im = @imagecreatefromstring($data); if (!$im) { unset($data); return null; }
            if (!imageistruecolor($im)) imagepalettetotruecolor($im);
            if ($sw > $w) {   // imagecopyresampled (imagescale() fails with some GD builds, even on XAMPP)
                $r = imagecreatetruecolor($w, $nh);
                if ($r) { imagealphablending($r, false); imagesavealpha($r, true); }
                if (!$r || !imagecopyresampled($r, $im, 0, 0, 0, 0, $w, $nh, $sw, $sh)) { if ($r) imagedestroy($r); imagedestroy($im); unset($data); return null; }   // could not shrink: send the original, never a silent full-size copy
                imagedestroy($im); $im = $r;
            }
            if ($webp) $ok = @imagewebp($im, $tmp, $q); else { imageinterlace($im, true); $ok = @imagejpeg($im, $tmp, min(85, $q + 15)); }
            imagedestroy($im);
        }
        unset($data);
        if (!$ok || !is_file($tmp) || filesize($tmp) === 0) { @unlink($tmp); return null; }
        if (filesize($tmp) >= $osz * 0.95) { @unlink($tmp); @touch("$base.skip"); return null; }   // not worth it
        $osz2 = filesize($tmp); if (!@rename($tmp, "$base.$ext")) { @copy($tmp, "$base.$ext"); @unlink($tmp); }
        rm_stat_add($osz, $osz2);
        if (mt_rand(1, 40) === 1) rm_prune();
        return $res = (is_file("$base.$ext") ? "$base.$ext" : null);
    } finally { if ($slot) { flock($slot, LOCK_UN); fclose($slot); } }
}
function rm_send($f, $age = 2592000) {
    $ext = strtolower(pathinfo($f, PATHINFO_EXTENSION)); $mt = (int)filemtime($f); $sz = (int)filesize($f); $etag = '"'.dechex($mt).'-'.dechex($sz).'"';
    header('ETag: '.$etag); header('Cache-Control: private, max-age='.(int)$age); header('Content-Type: '.($ext === 'webp' ? 'image/webp' : 'image/jpeg'));
    if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) { http_response_code(304); exit; }
    header('Content-Length: '.$sz); while (ob_get_level()) @ob_end_clean(); readfile($f); exit;
}
