<?php
error_reporting(E_ALL & ~E_NOTICE & ~E_DEPRECATED); ini_set('display_errors', '0'); ini_set('log_errors', '1'); ini_set('error_log', dirname(__DIR__).'/storage/error.log');
// Makes a thumbnail on first request (needs ffmpeg), then it's cached as a plain .jpg
require_once __DIR__.'/../Shared/authlib.php'; au_gate_json();
require_once __DIR__.'/../Shared/remotelib.php';
require __DIR__.'/lib/db.php';
$st = $db->prepare('SELECT path FROM videos WHERE id=?'); $st->execute([(int)($_GET['id'] ?? 0)]);
$rel = $st->fetchColumn(); $out = null;
if ($rel) {
    $dir = dirname(__DIR__).'/storage/thumbs/'; @mkdir($dir, 0777, true);
    $out = $dir.md5($rel).'.jpg';
    if (!is_file($out) && !is_file("$out.fail")) {
        set_time_limit(180);
        $lk = ff_lock($dir);   // one of the thumbnail slots; a request that finds them all busy answers at once (no PHP worker waits)
        clearstatcache();
        if ($lk) {
            try {
                if (!is_file($out) && !is_file("$out.fail")) {
                    $tmp = "$out.tmp.jpg";
                    foreach (ff_hw_candidates() as $hwargs) {   // GPU first, then the CPU: a card that cannot decode this file never costs the thumbnail
                        foreach ([8, 0] as $ss) {
                            @unlink($tmp);
                            exec(sprintf('"%s" -v error -y %s-ss %d -i %s -frames:v 1 -vf scale=400:-2 -q:v 6 %s 2>&1',
                                $cfg['ffmpeg'], $hwargs !== '' ? $hwargs.' ' : '', $ss, escapeshellarg("$root/$rel"), escapeshellarg($tmp)));
                            if (is_file($tmp) && filesize($tmp) && @getimagesize($tmp)) { @rename($tmp, $out); break 2; }
                            @unlink($tmp);
                        }
                    }
                    if (!is_file($out)) touch("$out.fail");
                }
            } finally { ff_unlock($lk); }
        } elseif (!is_file($out) && !is_file("$out.fail")) {
            header('Content-Type: image/svg+xml'); header('Cache-Control: no-store'); header('Retry-After: 1');
            echo '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4" viewBox="0 0 4 4"><rect width="4" height="4" fill="#18181d"/></svg>';
            exit;
        }
    }
}
if ($out && is_file($out) && rm_active() && rm_get()['thumbs']) {   // data saver: ~260 px WebP instead of the 400 px JPEG
    $sf = rm_variant('v|'.$out.'|'.filemtime($out), function () use ($out) { return @file_get_contents($out); }, ['w' => 260, 'q' => 55, 'min' => 0, 'spread' => false]);
    if ($sf) rm_send($sf);
}
if ($out && is_file($out)) { header('Content-Type: image/jpeg'); header('Cache-Control: public,max-age=2592000'); readfile($out); exit; }
header('Content-Type: image/svg+xml');
echo '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#18181d"/><path d="M7 3l3.5 1.5L7 6z" fill="#555"/></svg>';
