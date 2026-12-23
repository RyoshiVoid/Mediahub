<?php
// Hub numbers for Manga: how many CHAPTERS the whole library holds and how big it is.
//   chapter = a .cbz / .zip file, or a folder that has pictures (or a PDF) directly inside it.  size = every file in storage/manga.
// Walking a big library takes a while, so the answer is kept in storage/mtotals.json: an answer up to 6 hours old is used as it is, an older one is still sent at once and the library is counted again in the background (?refresh=1 counts now and waits).
// The walk stops after ~20 s on a very large library: then "approx" is true and the numbers are what was counted so far.
error_reporting(0); ini_set('display_errors', '0');
require __DIR__.'/../lib/fs.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
$cf = sroot().'/mtotals.json'; $c = is_file($cf) ? json_decode((string)@file_get_contents($cf), true) : null; $age = ($c && isset($c['t'])) ? time() - (int)$c['t'] : PHP_INT_MAX;
if (!isset($_GET['refresh']) && $c && $age < 21600) { echo json_encode($c); exit; }   // counted less than 6 hours ago: use it
// Older (or never counted): answer AT ONCE with what is known and count again after the answer has gone out, so opening the hub never waits for the disk.
$lock = @fopen($cf.'.lock', 'c'); $busy = !$lock || !flock($lock, LOCK_EX | LOCK_NB);   // only one recount at a time
if (!isset($_GET['refresh'])) {
    require_once __DIR__.'/../../Shared/cachelib.php';
    hc_reply_early(json_encode($c ? $c + ['stale' => true] : ['pending' => true]));
    if ($busy) exit;
}
elseif ($busy) { echo json_encode($c ?: ['pending' => true]); exit; }
$r = mroot(); if (!$r || !mlive()) { echo json_encode(['error' => 'Manga library not available']); exit; }
set_time_limit(60); $deadline = microtime(true) + 20; $t = ['chapters' => 0, 'bytes' => 0, 'series' => 0, 'approx' => false];
$pic = array_merge(IMG, ['pdf']);
function mt_walk($dir, $depth, &$t, $pic, $deadline) {
    if (microtime(true) > $deadline) { $t['approx'] = true; return; }
    $hasPic = false;
    foreach (@scandir($dir) ?: [] as $n) {
        if ($n === '.' || $n === '..' || skip($n)) continue;
        $f = $dir.DIRECTORY_SEPARATOR.$n;
        if (is_dir($f)) { if ($depth < 12) mt_walk($f, $depth + 1, $t, $pic, $deadline); continue; }
        $sz = (int)@filesize($f); $t['bytes'] += $sz;
        if (isArc($n)) $t['chapters']++;
        elseif (!$hasPic && in_array(strtolower(pathinfo($n, PATHINFO_EXTENSION)), $pic, true)) $hasPic = true;
    }
    if ($hasPic) $t['chapters']++;
}
foreach (@scandir($r) ?: [] as $n) if ($n !== '.' && $n !== '..' && !skip($n) && is_dir($r.DIRECTORY_SEPARATOR.$n)) { foreach (@scandir($r.DIRECTORY_SEPARATOR.$n) ?: [] as $s) if ($s !== '.' && $s !== '..' && !skip($s)) $t['series']++; }
mt_walk($r, 0, $t, $pic, $deadline);
$t['t'] = time(); $out = json_encode($t); matomic($cf, $out); if (isset($_GET['refresh'])) echo $out;
