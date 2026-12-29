<?php
// The web side of conversions. It never touches ffmpeg itself: it writes a small JSON "job" file, starts the PHP helper (Video/tools/mediatool.php with the
// PHP command line program) and reads the progress file it keeps up to date. The same files can be used by anything else without changing a line.
//
//   storage/jobs/<id>.json            the job:      {id, kind: convert|resize|enhance, src, out, height, level, strength, hw, ffmpeg, ffprobe, registry}
//   storage/jobs/<id>.progress.json   its progress: {state: starting|running|done|error|cancelled, pct, eta, speed, message, out, bytes, updated}
//   storage/jobs/<id>.cancel          create this file to stop a job
//   storage/variants/<md5>.json       a resized copy that lives next to its original: {path, src, label, h, kind, made}  (the scanner skips these)
//   storage/web/<folders>/<name>.mp4            converted copy (plays on devices that cannot play the original), real name
//   storage/web/<folders>/<name> [enhanced].mp4 low-bitrate fix (looks better than the original, you decide)
//   storage/lite/<folders>/<name>.mp4           "light copy" for slow connections (see lib/lite.php)

function sto() { return dirname(__DIR__, 2).'/storage/'; }
function job_dir() { $d = sto().'jobs'; if (!is_dir($d)) @mkdir($d, 0777, true); return $d; }
function var_dir() { $d = sto().'variants'; if (!is_dir($d)) @mkdir($d, 0777, true); return $d; }

/* ---------------- naming (the same rules as the helper: Video/tools/mtlib.php) ---------------- */
function res_label($h) { return $h >= 2160 ? '4K' : ($h >= 1440 ? '2K' : (int)$h.'p'); }
function noext($p) { return preg_replace('/\.[^.\/\\\\]*$/', '', $p); }
function variant_name($base, $h) {   // "Show 1080p x265" -> "Show 720p x265", "Movie" -> "Movie [720p]"
    $re = '/(^|[^A-Za-z0-9])(2160p|1440p|1080p|1080i|720p|576p|540p|480p|360p|4k|2k|uhd)([^A-Za-z0-9]|$)/i'; $l = res_label($h);
    return preg_match($re, $base) ? preg_replace($re, '${1}'.$l.'${3}', $base, 1) : $base.' ['.$l.']';
}
function web_rel($path, $suffix = '') { return noext($path).$suffix.'.mp4'; }   // "Show/ep1.mkv" -> "Show/ep1.mp4"
function legacy_name($path) { return md5($path).'.mp4'; }                       // how copies were named before (random-looking)

/* The converted / light copy of a video under its real name. A copy that still has the old md5 name is moved to the real name the first time it is looked up. */
function derived_file($dir, $path, $suffix = '') {
    $b = sto().$dir.'/'; $real = $b.web_rel($path, $suffix);
    if (is_file($real)) return $real;
    if ($suffix === '') { $old = $b.legacy_name($path); if (is_file($old)) { @mkdir(dirname($real), 0777, true); if (@rename($old, $real)) return $real; return $old; } }
    return null;
}
function derived_url($dir, $file) { $rel = substr(str_replace('\\', '/', $file), strlen(str_replace('\\', '/', sto()))); return au_media_url($rel, 'm='.(int)@filemtime($file)); }

/* ---------------- resized copies (next to the original, registered so the scanner leaves them alone) ---------------- */
function variants_index() {   // [ 'by_src' => [src => [entry,...]], 'paths' => [path => true] ]
    static $ix = null; if ($ix !== null) return $ix; $ix = ['by_src' => [], 'paths' => []];
    foreach ((array)@scandir(var_dir()) as $n) {
        if (substr((string)$n, -5) !== '.json') continue; $m = json_decode((string)@file_get_contents(var_dir().'/'.$n), true);
        if (is_array($m) && !empty($m['path']) && !empty($m['src'])) { $ix['by_src'][$m['src']][] = $m; $ix['paths'][$m['path']] = true; }
    }
    return $ix;
}
function variants_paths() { return variants_index()['paths']; }
function variant_marker($outRel) { return var_dir().'/'.md5($outRel).'.json'; }

/* ---------------- the tool ---------------- */
function mt_helper() { return __DIR__.'/../tools/mediatool.php'; }
function mt_find($cfg) {   // the PHP command line program that runs the helper (not the web server's PHP: under Apache / php-fpm that is not the command line one)
    $win = DIRECTORY_SEPARATOR === '\\'; $exe = $win ? '.exe' : ''; $sep = DIRECTORY_SEPARATOR;
    $cands = [];
    if (!empty($cfg['php_cli'])) $cands[] = (string)$cfg['php_cli'];
    $env = trim((string)getenv('MEDIAHUB_PHP')); if ($env !== '') $cands[] = $env;
    if ((PHP_SAPI === 'cli' || PHP_SAPI === 'cli-server') && defined('PHP_BINARY') && PHP_BINARY !== '') $cands[] = PHP_BINARY;
    if (defined('PHP_BINDIR') && PHP_BINDIR !== '') $cands[] = rtrim(PHP_BINDIR, '/\\').$sep.'php'.$exe;
    $cands[] = dirname(__DIR__, 2).$sep.'bin'.$sep.'php'.$exe;   // the bundled PHP that run.sh / start.bat use
    foreach (explode(PATH_SEPARATOR, (string)getenv('PATH')) as $dir) if ($dir !== '') $cands[] = rtrim($dir, '/\\').$sep.'php'.$exe;
    foreach ($cands as $p) {
        if ($p === '' || !is_file($p)) continue;
        if (preg_match('/fpm|cgi|httpd|apache|nginx|phpdbg/i', basename($p))) continue;   // these cannot run a command line job
        if ($win || is_executable($p)) return realpath($p) ?: $p;
    }
    return null;
}
function mt_spawn_cmd($bin, $jobFile, $windows) {
    $helper = mt_helper();
    if ($windows) return 'start /B "" cmd /c ""'.$bin.'" "'.$helper.'" run "'.$jobFile.'" >NUL 2>&1"';
    return 'nohup '.escapeshellarg($bin).' '.escapeshellarg($helper).' run '.escapeshellarg($jobFile).' >/dev/null 2>&1 &';
}
function conv_cfg() {   // Settings > Video & Manga > Conversion
    $f = sto().'convert.json'; $d = is_file($f) ? json_decode((string)@file_get_contents($f), true) : null; $d = is_array($d) ? $d : [];
    return ['level' => in_array($d['level'] ?? '', ['balanced', 'high', 'max'], true) ? $d['level'] : 'balanced', 'strength' => in_array($d['strength'] ?? '', ['light', 'medium', 'strong'], true) ? $d['strength'] : 'medium', 'hw' => in_array($d['hw'] ?? '', ['off', 'auto', 'vaapi', 'nvenc', 'amf', 'qsv'], true) ? $d['hw'] : 'off'];
}
function job_write($j) { $f = job_dir().'/'.$j['id'].'.json'; $t = $f.'.tmp'; file_put_contents($t, json_encode($j, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)); if (!@rename($t, $f)) { @copy($t, $f); @unlink($t); } return $f; }
function job_busy() {   // is some other job running right now? -> its status, else null
    foreach ((array)@scandir(job_dir()) as $n) {
        if (substr((string)$n, -14) !== '.progress.json') continue; $p = json_decode((string)@file_get_contents(job_dir().'/'.$n), true);
        if (is_array($p) && in_array($p['state'] ?? '', ['starting', 'running'], true) && time() - (int)($p['updated'] ?? 0) < 90) return ['job' => substr($n, 0, -14)] + $p;
    }
    return null;
}
function job_status($id) {
    $id = preg_replace('/[^a-f0-9]/', '', (string)$id); $jf = job_dir()."/$id.json"; $pf = job_dir()."/$id.progress.json";
    if (!$id || !is_file($jf)) return ['state' => 'error', 'message' => 'Unknown job'];
    $p = is_file($pf) ? json_decode((string)@file_get_contents($pf), true) : null;
    if (!is_array($p)) return time() - filemtime($jf) < 40 ? ['state' => 'starting', 'pct' => 0] : ['state' => 'error', 'message' => 'The conversion helper did not start. Make sure PHP can be run from the command line (see Video/tools/README.txt).'];
    if (in_array($p['state'], ['starting', 'running'], true) && time() - (int)($p['updated'] ?? 0) > 120) return ['state' => 'error', 'message' => 'The conversion stopped unexpectedly'] + $p;
    return $p;
}
function job_cancel($id) { $id = preg_replace('/[^a-f0-9]/', '', (string)$id); if ($id && is_file(job_dir()."/$id.json")) { @file_put_contents(job_dir()."/$id.cancel", '1'); return true; } return false; }
function job_gc() { foreach ((array)@scandir(job_dir()) as $n) { $f = job_dir().'/'.$n; if (is_string($n) && $n[0] !== '.' && is_file($f) && time() - filemtime($f) > 7 * 86400) @unlink($f); } }

/* ---------------- size estimate (mirrors Estimate() in plan.go; the web side only knows the numbers in the database, so it assumes 24 fps) ---------------- */
function snap_aspect($a) { foreach ([4 / 3, 1.5, 1.6, 16 / 9, 1.85, 2.0, 2.2, 21 / 9, 2.35, 2.39, 2.4] as $s) if (abs($a - $s) / $s < 0.008) return $s; return $a; }
function est_range($kind, $level, $w, $h, $dur, $targetH = 0, $srcBytes = 0, $fps = 24.0, $copy = false) {
    if ($dur <= 0 || $h <= 0) return [0, 0];
    $oh = ($kind === 'resize' && $targetH > 0) ? $targetH & ~1 : $h & ~1; $ow = ($kind === 'resize' && $targetH > 0) ? ((int)round(snap_aspect($w / $h) * $oh) & ~1) : $w & ~1;
    if ($kind === 'convert' && $copy) return [(int)($srcBytes * 0.98), (int)($srcBytes * 1.02)];
    $bpp = ['balanced' => 0.05, 'high' => 0.07, 'max' => 0.10][$level] ?? 0.05; $up = $kind === 'resize' && $targetH > $h + 8; if ($up || $kind === 'enhance') $bpp *= 1.15;
    $typ = $ow * $oh * $fps * $bpp * $dur / 8; $audio = 192000 * $dur / 8; $lo = $typ * 0.55; $hi = $typ * 1.35;
    $srcV = $srcBytes > 0 ? max(0, $srcBytes * 8 / $dur - 160000) : 0; if ($srcV > 0) $hi = min($hi, max($srcV * $dur / 8 * 4, $lo * 1.2));
    return [(int)($lo + $audio), (int)($hi + $audio)];
}

/* A video was renamed or moved: its converted / enhanced / light copies (real names) and the list of its resized copies follow it. */
function move_derived($old, $new) {
    if ($old === $new) return;
    foreach ([['web', ''], ['web', ' [enhanced]'], ['lite', '']] as [$d, $sfx]) {
        $a = sto()."$d/".web_rel($old, $sfx); $b = sto()."$d/".web_rel($new, $sfx);
        if (is_file($a) && !file_exists($b)) { @mkdir(dirname($b), 0777, true); @rename($a, $b); }
    }
    global $root;
    foreach ((array)@scandir(var_dir()) as $n) {
        if (substr((string)$n, -5) !== '.json') continue; $f = var_dir().'/'.$n; $m = json_decode((string)@file_get_contents($f), true);
        if (!is_array($m) || ($m['src'] ?? '') !== $old) continue;
        $m['src'] = $new; $np = (dirname($new) === '.' ? '' : dirname($new).'/').basename($m['path']); if ($root && is_file("$root/$np")) $m['path'] = $np;
        @file_put_contents($f, json_encode($m, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    }
}
