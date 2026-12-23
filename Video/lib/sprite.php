<?php
// The seek-bar preview sheets (one picture with a small frame every few seconds, cached in storage/thumbs).
// Made when you hover a seek bar (sprite.php) or in the background after a scan (spritebg.php): both use sprite_make() below.
const SPRITE_V = 2;   // 2 = big sharp tiles (320 px, good JPEG quality, up to 200 frames). Sheets made before (160 px tiles, blurry) are made again.
function sprite_files($path) { $d = dirname(__DIR__, 2).'/storage/thumbs/'; $h = md5($path); return [$h, $d.$h.'.sprite.jpg', $d.$h.'.sprite.json']; }   // [hash, picture, numbers]
function sprite_meta($img, $meta) {   // the numbers of a finished sheet, or null (missing, broken or an old low-quality one)
    $m = json_decode((string)@file_get_contents($meta), true);
    return (is_file($img) && is_array($m) && (int)($m['v'] ?? 1) >= SPRITE_V) ? $m : null;
}
// Makes the sheet of one video with a single ffmpeg run. $r = row of the videos table (path, dur, w, h). Returns true when the sheet exists afterwards;
// a video that cannot have one gets "<sheet>.fail" so nobody tries again. $low = run ffmpeg at the lowest priority (the background worker).
function sprite_make($r, $file, $img, $meta, $low = false) {
    global $cfg;
    @mkdir(dirname($img), 0777, true);
    $dur = (float)$r['dur']; if ($dur <= 0) { $p = probe_one($file); $dur = $p ? (float)$p['dur'] : 0; }
    if ($dur < 4) { touch("$img.fail"); return false; }
    $tw = 320; $ar = ((int)$r['w'] > 0 && (int)$r['h'] > 0) ? (int)$r['h'] / (int)$r['w'] : 9 / 16; $th0 = max(2, (int)round($tw * $ar));   // tile height (a phone video is tall)
    $maxN = max(40, min(200, (int)floor(12000000 / ($tw * $th0))));   // about 12 megapixels for the whole sheet: sharp, but a phone can still decode it
    $step = max(2, (int)ceil($dur / $maxN)); $n = (int)ceil($dur / $step); $cols = 10; $rows = (int)ceil($n / $cols); $tmp = "$img.tmp.jpg"; @unlink($tmp);
    // -skip_frame nokey: only key frames are decoded (a 2 h movie takes seconds, not minutes); fps=1/step then picks one frame every $step seconds.
    // A short video with hardly any key frames gives no picture that way: then it is read completely (cheap for a short one).
    $pre = ($low && DIRECTORY_SEPARATOR === '/') ? 'nice -n 19 ' : '';
    foreach (ff_hw_candidates() as $hwargs) {   // GPU first, then the CPU (and for short videos a full read when there are too few key frames)
        foreach (($dur <= 1200 ? ['-skip_frame nokey ', ''] : ['-skip_frame nokey ']) as $skip) {
            @unlink($tmp);
            exec(sprintf('%s"%s" -v error -y %s%s-i %s -an -sn -vf fps=1/%d,scale=%d:-2:flags=lanczos,tile=%dx%d -frames:v 1 -q:v 3 %s 2>&1',
                $pre, $cfg['ffmpeg'], $hwargs !== '' ? $hwargs.' ' : '', $skip, escapeshellarg($file), $step, $tw, $cols, $rows, escapeshellarg($tmp)));
            if (is_file($tmp) && filesize($tmp) > 500 && ($sz = @getimagesize($tmp))) {
                @rename($tmp, $img);
                file_put_contents($meta, json_encode(['cols' => $cols, 'tw' => (int)round($sz[0] / $cols), 'th' => (int)round($sz[1] / $rows), 'step' => $step, 'n' => $n, 'v' => SPRITE_V]));
                return true;
            }
        }
    }
    @unlink($tmp); touch("$img.fail"); return false;
}

// ---- the background worker: makes the missing sheets one by one after a scan, so the first hover on a video is already instant ----
function spritebg_state() { $f = dirname(__DIR__, 2).'/storage/spritebg.json'; return is_file($f) ? (json_decode((string)@file_get_contents($f), true) ?: []) : []; }
function spritebg_running() {   // is a worker alive right now? (it holds a lock on storage/spritebg.lock)
    $h = @fopen(dirname(__DIR__, 2).'/storage/spritebg.lock', 'c'); if (!$h) return false;
    $free = flock($h, LOCK_EX | LOCK_NB); if ($free) flock($h, LOCK_UN); fclose($h); return !$free;
}
function spritebg_start($force = false) {   // starts the worker (detached). It does nothing when one already runs, when you switched it off, or when it ended only a moment ago.
    $st = dirname(__DIR__, 2).'/storage/'; if (is_file($st.'spritebg.off')) return false;
    if (spritebg_running()) return false;
    $s = spritebg_state(); if (!$force && !empty($s['ended']) && time() - (int)$s['ended'] < 600) return false;
    if (!function_exists('popen') || !defined('PHP_BINARY') || PHP_BINARY === '') return false;
    $w = escapeshellarg(__DIR__.'/../spritebg.php'); $php = escapeshellarg(PHP_BINARY);
    $cmd = DIRECTORY_SEPARATOR === '\\' ? 'start /B "" ' . $php . ' ' . $w . ' >NUL 2>&1' : 'nohup ' . $php . ' ' . $w . ' >/dev/null 2>&1 &';
    $p = @popen($cmd, 'r'); if ($p) pclose($p); return (bool)$p;
}
