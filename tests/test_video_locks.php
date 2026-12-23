<?php
require __DIR__.'/lib.php';

$sb = t_sandbox();
@mkdir($sb.'/storage/thumbs', 0777, true);
@mkdir($sb.'/storage/videos', 0777, true);
file_put_contents($sb.'/storage/videos/clip.mp4', 'not-a-real-video');
file_put_contents($sb.'/storage/perf.json', json_encode(['jobs' => 2, 'hw' => false]));

function lock_cli($sb, $code, $label) {
    return t_php_json($sb, "require 'Video/lib/db.php';\n".$code, $label);
}

// Seed one video row for thumb.php / sprite.php busy replies.
t_cli_ok($sb, <<<'PHP'
require 'Video/lib/db.php';
$st = $db->prepare('INSERT OR IGNORE INTO videos(path,name,size,mtime,sk) VALUES(?,?,?,?,?)');
$st->execute(['clip.mp4', 'clip.mp4', filesize('storage/videos/clip.mp4'), filemtime('storage/videos/clip.mp4'), 'clip.mp4']);
PHP, 'seed a video row for thumbnail lock tests');

// Named thumbnail slots: two run together, a third is refused immediately, and preview locks do not collide with them.
$r = lock_cli($sb, <<<'PHP'
$dir = 'storage/thumbs';
$a = ff_lock($dir, 'thumb', 2, 0.0);
$b = ff_lock($dir, 'thumb', 2, 0.0);
$t = microtime(true);
$c = ff_lock($dir, 'thumb', 2, 0.0);
$thirdMs = (microtime(true) - $t) * 1000;
$sprite = ff_lock($dir, 'sprite', 1, 0.0);
$spriteBusy = ff_lock_busy($dir, 'sprite', 1);
$thumbBusy = ff_lock_busy($dir, 'thumb', 2);
$otherSprite = ff_lock($dir, 'sprite', 1, 0.0);
ff_unlock($sprite);
ff_unlock($a);
$reused = ff_lock($dir, 'thumb', 2, 0.0);
ff_unlock($reused);
ff_unlock($b);
$afterBusy = ff_lock_busy($dir, 'thumb', 2);
echo json_encode([
    'a' => (bool)$a, 'b' => (bool)$b, 'c' => (bool)$c, 'thirdMs' => $thirdMs,
    'sprite' => (bool)$sprite, 'spriteBusy' => $spriteBusy, 'thumbBusy' => $thumbBusy,
    'otherSprite' => (bool)$otherSprite, 'reused' => (bool)$reused, 'afterBusy' => $afterBusy,
    'files' => [is_file($dir.'/.thumb.lock'), is_file($dir.'/.thumb.lock1'), is_file($dir.'/.sprite.lock')],
]);
PHP, 'exercise named thumbnail and preview locks');
t_same($r['a'] ?? null, true, 'first thumbnail slot is acquired');
t_same($r['b'] ?? null, true, 'second thumbnail slot is acquired');
t_same($r['c'] ?? null, false, 'a third thumbnail request gets no slot');
t_assert(($r['thirdMs'] ?? 999) < 250, 'a full thumbnail queue answers immediately');
t_same($r['thumbBusy'] ?? null, true, 'thumbnail slots report busy');
t_same($r['sprite'] ?? null, true, 'a preview slot is independent of thumbnail slots');
t_same($r['spriteBusy'] ?? null, true, 'a busy preview slot reports busy');
t_same($r['otherSprite'] ?? null, false, 'only one preview slot is available');
t_same($r['reused'] ?? null, true, 'releasing a thumbnail slot makes it available again');
t_same($r['afterBusy'] ?? null, false, 'thumbnail slots report idle after unlocking');
t_same($r['files'] ?? null, [true, true, true], 'thumbnail slots and preview slots use separate lock files');

// The job limit is clamped and respected for lock slot count.
$clamp = [];
foreach ([0 => 1, 99 => 6, 3 => 3] as $jobs => $expected) {
    file_put_contents($sb.'/storage/perf.json', json_encode(['jobs' => $jobs, 'hw' => false]));
    $out = lock_cli($sb, 'echo json_encode([ff_lock_count()]);', 'read lock count for jobs='.$jobs);
    $clamp[$jobs] = $out[0] ?? null;
}
t_same($clamp[0] ?? null, 1, 'jobs=0 clamps to one thumbnail slot');
t_same($clamp[99] ?? null, 6, 'jobs=99 clamps to six thumbnail slots');
t_same($clamp[3] ?? null, 3, 'jobs=3 allows three thumbnail slots');
file_put_contents($sb.'/storage/perf.json', json_encode(['jobs' => 1, 'hw' => false]));

// Real cross-process contention: one PHP process holds the thumbnail lock while another tries to use it.
$ready = $sb.'/storage/holder-ready';
$release = $sb.'/storage/holder-release';
$holderCode = <<<'PHP'
require 'Video/lib/db.php';
$h = ff_lock('storage/thumbs', 'thumb', 1, 0.0);
file_put_contents('storage/holder-ready', $h ? '1' : '0');
for ($i = 0; $i < 100 && !is_file('storage/holder-release'); $i++) usleep(50000);
if ($h) ff_unlock($h);
PHP;
$holderFile = $sb.'/holder.php';
file_put_contents($holderFile, "<?php\n".$holderCode);
$pipes = [];
$holder = proc_open([PHP_BINARY, $holderFile], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, $sb, null, ['bypass_shell' => true]);
t_assert(is_resource($holder), 'start a lock-holding PHP process');
if (is_resource($holder)) {
    foreach ($pipes as $p) fclose($p);
    for ($i = 0; $i < 100 && !is_file($ready); $i++) usleep(20000);
    t_same(trim((string)@file_get_contents($ready)), '1', 'holding process acquired the thumbnail lock');

    $r = lock_cli($sb, <<<'PHP'
$dir = 'storage/thumbs';
$t = microtime(true);
$thumb = ff_lock($dir, 'thumb', 1, 0.25);
$waited = microtime(true) - $t;
$sprite = ff_lock($dir, 'sprite', 1, 0.0);
ff_unlock($sprite);
echo json_encode(['thumb' => (bool)$thumb, 'waited' => $waited, 'busy' => ff_lock_busy($dir, 'thumb', 1), 'sprite' => (bool)$sprite]);
PHP, 'contend with a lock held by another process');
    t_same($r['thumb'] ?? null, false, 'a held thumbnail lock refuses another process');
    t_assert(($r['waited'] ?? 0) >= 0.18 && ($r['waited'] ?? 99) < 1.5, 'bounded lock wait returns after its timeout');
    t_same($r['busy'] ?? null, true, 'held lock reports busy to another process');
    t_same($r['sprite'] ?? null, true, 'preview lock is free while another process holds a thumbnail lock');

    file_put_contents($release, '1');
    $exit = proc_close($holder);
    t_same($exit, 0, 'lock-holding process exits cleanly');
    $r = lock_cli($sb, '$h = ff_lock("storage/thumbs", "thumb", 1, 0.0); $ok = (bool)$h; if ($h) ff_unlock($h); echo json_encode([$ok]);', 'reacquire after holder exits');
    t_same($r[0] ?? null, true, 'thumbnail lock is free after the holder exits');
}

// While every thumbnail slot is busy, thumb.php answers at once with the tiny retry SVG (no worker waits, no failure file).
$file = $sb.'/storage/videos/clip.mp4';
$hash = md5('clip.mp4');
$lock = fopen($sb.'/storage/thumbs/.thumb.lock', 'c');
t_assert(is_resource($lock) && flock($lock, LOCK_EX | LOCK_NB), 'test holds the only thumbnail slot');
$srv = t_server($sb);
$r = t_request($srv, '/Video/thumb.php?id=1', 'GET', null, 'localhost');
t_same($r['status'], 200, 'busy thumbnail request succeeds');
t_contains(t_header($r, 'content-type'), 'image/svg+xml', 'busy thumbnail is an SVG placeholder');
t_same(t_header($r, 'retry-after'), '1', 'busy thumbnail asks the browser to retry');
t_same(t_header($r, 'cache-control'), 'no-store', 'busy thumbnail is not cached');
t_contains($r['body'], 'width="4" height="4"', 'busy thumbnail uses the tiny retry placeholder');
t_assert(!is_file($sb.'/storage/thumbs/'.$hash.'.jpg.fail'), 'busy thumbnail does not mark the video as failed');
if (is_resource($lock)) { flock($lock, LOCK_UN); fclose($lock); }

// The preview lock is separate: sprite.php reports busy without touching the thumbnail failure state.
$spriteLock = fopen($sb.'/storage/thumbs/.sprite.lock', 'c');
t_assert(is_resource($spriteLock) && flock($spriteLock, LOCK_EX | LOCK_NB), 'test holds the preview slot');
$r = t_request($srv, '/Video/sprite.php?id=1', 'GET', null, 'localhost');
$j = t_status_json($r);
t_same($r['status'], 200, 'busy preview request succeeds');
t_same($j['busy'] ?? null, 1, 'busy preview reports busy');
t_assert(!is_file($sb.'/storage/thumbs/'.$hash.'.sprite.jpg.fail'), 'busy preview does not mark the video as failed');
if (is_resource($spriteLock)) { flock($spriteLock, LOCK_UN); fclose($spriteLock); }

t_done('video thumbnail/preview locks');
