<?php
// API of the time steps.  GET ?id=  ->  {segments, episodes}   POST op = add | edit | delete | copy | chapters | fingerprint | detect
error_reporting(E_ALL & ~E_NOTICE & ~E_DEPRECATED); ini_set('display_errors', '0'); ini_set('log_errors', '1'); ini_set('error_log', dirname(__DIR__).'/storage/error.log'); set_time_limit(0);
require_once __DIR__.'/../Shared/authlib.php'; au_gate_json();
require __DIR__.'/lib/db.php';
require __DIR__.'/lib/segments.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
function done($d) { echo json_encode($d); exit; }

$POST = $_SERVER['REQUEST_METHOD'] === 'POST';
$id = (int)($POST ? ($_POST['id'] ?? 0) : ($_GET['id'] ?? 0)); $op = (string)($_POST['op'] ?? '');
$st = $db->prepare('SELECT path,dur FROM videos WHERE id=?'); $st->execute([$id]); $row = $st->fetch(PDO::FETCH_ASSOC); $st->closeCursor();
$file = $row ? "$root/{$row['path']}" : '';
if (!$file || !is_file($file)) done(['error' => 'That video is not in the library any more']);
$ids = fn() => array_map(fn($r) => (int)$r['id'], seg_episodes($db, $id));
$list = fn() => seg_load()[$id] ?? [];

if (!$POST) {
    $s = seg_load();
    if (!isset($s[$id]) && ffprobe_ok()) { $c = seg_chapters($file); seg_change(function (&$s) use ($id, $c) { if (!isset($s[$id])) $s[$id] = seg_sort($c); }); }   // first time: take the file's own chapters
    done(['segments' => $list(), 'episodes' => $ids()]);
}
if ($op === 'add' || $op === 'edit') {
    $k = (string)($_POST['k'] ?? ''); $a = max(0, (float)($_POST['a'] ?? -1)); $b = min(172800, (float)($_POST['b'] ?? -1));
    if (!in_array($k, SEG_KINDS, true) || $b - $a < 1) done(['error' => 'The end must be at least 1 second after the start']);
    $sid = (string)($_POST['i'] ?? '');
    seg_change(function (&$s) use ($id, $k, $a, $b, $sid) { $l = array_filter($s[$id] ?? [], fn($x) => $x['i'] !== $sid); $l[] = seg_new($k, $a, $b, 'manual'); $s[$id] = seg_sort($l); });
} elseif ($op === 'delete') {
    $sid = (string)($_POST['i'] ?? ''); seg_change(function (&$s) use ($id, $sid) { $s[$id] = seg_sort(array_filter($s[$id] ?? [], fn($x) => $x['i'] !== $sid)); });
} elseif ($op === 'copy') {   // the same times for every video of this folder (the intro of a series often sits at the same place)
    $mine = $list(); if (!$mine) done(['error' => 'Add a time step first']);
    $eps = $ids();
    seg_change(function (&$s) use ($id, $eps, $mine) {
        $kinds = array_column($mine, 'k');
        foreach ($eps as $e) if ($e !== $id) { $l = array_filter($s[$e] ?? [], fn($x) => !in_array($x['k'], $kinds, true)); foreach ($mine as $m) $l[] = seg_new($m['k'], $m['a'], $m['b'], 'manual'); $s[$e] = seg_sort($l); }
    });
    done(['segments' => $mine, 'count' => count($eps) - 1]);
} elseif ($op === 'chapters') {
    if (!ffprobe_ok()) done(['error' => 'ffprobe was not found']);
    $c = seg_chapters($file); if (!$c) done(['error' => 'This file has no chapters named intro / opening / ending / credits']);
    seg_change(function (&$s) use ($id, $c) { $k = array_column($c, 'k'); $s[$id] = seg_sort(array_merge(array_filter($s[$id] ?? [], fn($x) => !in_array($x['k'], $k, true)), $c)); });
} elseif ($op === 'fingerprint') {   // one video per request, so the page can show progress and nothing times out
    if (!ffprobe_ok()) done(['error' => 'ffmpeg / ffprobe was not found']);
    $dur = (float)$row['dur']; if ($dur <= 0) { $p = probe_one($file); $dur = (float)($p['dur'] ?? 0); if ($dur > 0) $db->prepare('UPDATE videos SET dur=? WHERE id=?')->execute([$dur, $id]); }
    if ($dur > 0) fp_get($file, $dur);
    done(['ok' => 1]);
} elseif ($op === 'detect') {
    $eps = array_values(array_filter(seg_episodes($db, $id), fn($r) => is_file("$root/{$r['path']}") && $r['dur'] > 30));
    if (count($eps) < 2) done(['error' => 'Auto-detect needs at least 2 episodes in the same folder']);
    $files = []; foreach ($eps as $r) $files[(int)$r['id']] = "$root/{$r['path']}";
    $n = seg_detect($eps, $files);
    done(['segments' => $list(), 'count' => $n]);
} else done(['error' => 'Unknown action']);
done(['segments' => $list()]);
