<?php
// Background worker: makes the missing seek-bar preview sheets one after the other (started by a scan, see spritebg_start() in lib/sprite.php).
// Command line only. One worker at a time (lock), lowest CPU priority, waits while thumbnails are being made, stops at once when storage/spritebg.stop (or spritebg.off) appears.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$_SERVER['REMOTE_ADDR'] = '127.0.0.1';
error_reporting(E_ALL & ~E_NOTICE & ~E_DEPRECATED); ini_set('display_errors', '0'); ini_set('log_errors', '1'); ini_set('error_log', dirname(__DIR__).'/storage/error.log');
set_time_limit(0); ignore_user_abort(true); chdir(__DIR__);
require __DIR__.'/lib/db.php'; require __DIR__.'/lib/sprite.php';
$st = dirname(__DIR__).'/storage/'; $lk = @fopen($st.'spritebg.lock', 'c');
if (!$lk || !flock($lk, LOCK_EX | LOCK_NB)) exit;   // another worker is running
$save = function (array $a) use ($st) { $t = $st.'spritebg.json.'.getmypid(); @file_put_contents($t, json_encode($a)); @rename($t, $st.'spritebg.json'); };
@unlink($st.'spritebg.stop');
$todo = [];
foreach ($db->query('SELECT id,path,dur,w,h FROM videos ORDER BY id DESC')->fetchAll(PDO::FETCH_ASSOC) as $r) {   // newest first
    if (!$root || !is_file("$root/{$r['path']}")) continue;
    [$h, $img, $meta] = sprite_files($r['path']);
    if (sprite_meta($img, $meta) || is_file("$img.fail")) continue;
    $todo[] = $r;
}
$total = count($todo); $done = 0; $made = 0; $t0 = time();
$save(['running' => 1, 'total' => $total, 'done' => 0, 'made' => 0, 'started' => $t0, 'updated' => time()]);
$thumbs = dirname(__DIR__).'/storage/thumbs/'; @mkdir($thumbs, 0777, true);
foreach ($todo as $r) {
    clearstatcache();
    if (is_file($st.'spritebg.stop') || is_file($st.'spritebg.off')) break;
    [$h, $img, $meta] = sprite_files($r['path']);
    if (!sprite_meta($img, $meta) && !is_file("$img.fail") && is_file("$root/{$r['path']}")) {
        $lk = null;
        while (!is_file($st.'spritebg.stop') && !is_file($st.'spritebg.off')) {   // thumbnails have priority: wait while one is made
            if (ff_lock_busy($thumbs, 'thumb')) { usleep(200000); continue; }
            $lk = ff_lock($thumbs, 'sprite', 1);
            if (!$lk) { usleep(200000); continue; }   // a hover preview is being made right now
            usleep(60000);
            if (!ff_lock_busy($thumbs, 'thumb')) break;
            ff_unlock($lk); $lk = null; usleep(200000);
        }
        if (!$lk) break;
        try {
            clearstatcache();
            if (!sprite_meta($img, $meta) && !is_file("$img.fail") && is_file("$root/{$r['path']}")) { if (sprite_make($r, "$root/{$r['path']}", $img, $meta, true)) $made++; }
        } finally { ff_unlock($lk); }
    }
    $done++; $save(['running' => 1, 'total' => $total, 'done' => $done, 'made' => $made, 'cur' => $r['path'], 'started' => $t0, 'updated' => time()]);
    usleep(200000);   // a short rest between two videos: the disk and the CPU stay free for you
}
@unlink($st.'spritebg.stop');
$save(['running' => 0, 'total' => $total, 'done' => $done, 'made' => $made, 'started' => $t0, 'ended' => time(), 'updated' => time()]);
