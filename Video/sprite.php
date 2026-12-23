<?php
error_reporting(E_ALL & ~E_NOTICE & ~E_DEPRECATED); ini_set('display_errors', '0'); ini_set('log_errors', '1'); ini_set('error_log', dirname(__DIR__).'/storage/error.log');
// Seek-bar preview: ONE picture with a small frame every few seconds (a single ffmpeg run, then cached in storage/thumbs).
// Answers JSON: {ok, url, cols, tw, th, step, n} - or {error}. The page asks for it the first time you hover a video's seek bar.
header('Content-Type: application/json; charset=utf-8');
require_once __DIR__.'/../Shared/authlib.php'; au_gate_json();
require __DIR__.'/lib/db.php';
ignore_user_abort(true);   // closing the player must not kill a run half-way

require_once __DIR__.'/lib/sprite.php';
function sprite_reply($img, $meta, $h) {   // the cached sprite + its numbers, or false
    $m = sprite_meta($img, $meta); if (!$m) return false;
    $m['ok'] = 1; $m['url'] = au_media_url("thumbs/$h.sprite.jpg", 'm='.filemtime($img)); echo json_encode($m); return true;
}
$st = $db->prepare('SELECT path,dur,w,h FROM videos WHERE id=?'); $st->execute([(int)($_GET['id'] ?? 0)]); $r = $st->fetch(PDO::FETCH_ASSOC);
$file = $r && $root ? "$root/{$r['path']}" : '';
if (!$r || !is_file($file)) { echo json_encode(['error' => 'Video not found']); exit; }
$dir = dirname(__DIR__).'/storage/thumbs/'; @mkdir($dir, 0777, true);
$h = md5($r['path']); $img = $dir."$h.sprite.jpg"; $meta = $dir."$h.sprite.json";
if (sprite_reply($img, $meta, $h)) exit;
if (is_file("$img.fail")) { echo json_encode(['error' => 'No preview for this video']); exit; }

set_time_limit(900);
$lk = ff_lock($dir, 'sprite', 1);   // its own lock: a preview never holds up a thumbnail, and only one preview runs at a time
clearstatcache();
if (!$lk) {
    if (sprite_reply($img, $meta, $h)) exit;   // finished just before we looked
    echo json_encode(['busy' => 1, 'error' => 'The preview is being made, try again']); exit;
}
try {
    if (!sprite_reply($img, $meta, $h)) {   // (another request may have made it just before we got the lock)
        ob_start();   // sprite_reply prints: keep the first, failed attempt silent
        sprite_make($r, $file, $img, $meta);
        ob_end_clean();
    }
} finally { ff_unlock($lk); }
if (!sprite_reply($img, $meta, $h)) echo json_encode(['error' => 'Could not make the preview (is ffmpeg installed?)']);
