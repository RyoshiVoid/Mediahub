<?php
// Bookmarks with a note inside a chapter. storage/mmarks.json = {"m":{"series/chapter":[{"i":"<id>","p":<page index, 0 = first>,"n":"note","u":ms}]}}
// GET path = the list of that chapter.  POST op = add (path, p, n) | edit (path, i, n) | delete (path, i).
error_reporting(0); ini_set('display_errors', '0');
require __DIR__.'/../lib/fs.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
$f = sess_file('mmarks.json'); $post = $_SERVER['REQUEST_METHOD'] === 'POST';
$out = fn($d) => print(json_encode($d, JSON_INVALID_UTF8_SUBSTITUTE | JSON_UNESCAPED_UNICODE));
$load = function () use ($f) { $d = is_file($f) ? json_decode((string)file_get_contents($f), true) : null; $d = is_array($d) ? $d : []; $d['m'] = is_array($d['m'] ?? null) ? $d['m'] : []; return $d; };
if (isset($_GET['all'])) {   // every bookmark of every chapter (the overview): newest first
    $d = $load(); $items = []; $total = 0;
    foreach ($d['m'] as $path => $arr) {
        $c = crel((string)$path); if ($c === null || !is_array($arr)) continue; $ms = []; $newest = 0;
        foreach ($arr as $x) if (is_array($x) && isset($x['i'])) { $ms[] = ['i' => (string)$x['i'], 'p' => (int)($x['p'] ?? 0), 'n' => (string)($x['n'] ?? ''), 'u' => (int)($x['u'] ?? 0)]; $newest = max($newest, (int)($x['u'] ?? 0)); }
        if (!$ms) continue; usort($ms, fn($a, $b) => $a['p'] <=> $b['p']); $total += count($ms); $ser = strpos($c, '/') !== false ? dirname($c) : $c;
        $items[] = ['path' => $c, 'name' => basename($c), 'series' => $ser === $c ? '' : $ser, 'cover' => 'api/cover.php?path=' . rawurlencode($ser), 'marks' => $ms, 'u' => $newest];
    }
    usort($items, fn($a, $b) => $b['u'] <=> $a['u']); $out(['items' => $items, 'total' => $total]); exit;
}
$rel = trim(str_replace('\\', '/', (string)($_POST['path'] ?? $_GET['path'] ?? '')), '/');
$c = crel($rel); if ($c === null) { $out(['error' => 'Chapter not found']); exit; }
$list = function ($d) use ($c) { $l = []; foreach ((array)($d['m'][$c] ?? []) as $x) if (is_array($x) && isset($x['i'])) $l[] = ['i' => (string)$x['i'], 'p' => (int)($x['p'] ?? 0), 'n' => (string)($x['n'] ?? '')]; usort($l, fn($a, $b) => $a['p'] <=> $b['p']); return $l; };
if (!$post) { $out(['marks' => $list($load())]); exit; }
$lk = mlock(); $d = $load(); $op = (string)($_POST['op'] ?? ''); $mi = (string)($_POST['i'] ?? ''); $now = (int)round(microtime(true) * 1000); $newi = '';
$note = fn($s) => mb_substr(trim(preg_replace('/\s+/u', ' ', (string)$s)), 0, 200);
$arr = array_values(array_filter((array)($d['m'][$c] ?? []), 'is_array'));
if ($op === 'add') {
    if (count($arr) >= 300) { $out(['error' => 'That chapter has 300 bookmarks already']); exit; }
    $newi = bin2hex(random_bytes(4)); $arr[] = ['i' => $newi, 'p' => max(0, min(5000, (int)($_POST['p'] ?? 0))), 'n' => $note($_POST['n'] ?? ''), 'u' => $now];
} elseif ($op === 'edit' || $op === 'delete') {
    $hit = false;
    foreach ($arr as $k => $x) if ((string)$x['i'] === $mi) { $hit = true; if ($op === 'delete') unset($arr[$k]); else { if (isset($_POST['n'])) $arr[$k]['n'] = $note($_POST['n']); $arr[$k]['u'] = $now; } }
    if (!$hit) { $d['m'][$c] = $arr; $out(['error' => 'That bookmark does not exist any more', 'marks' => $list($d)]); exit; }
} else { $out(['error' => 'Unknown action']); exit; }
$d['m'][$c] = array_values($arr); if (!$d['m'][$c]) unset($d['m'][$c]);
if (mlive()) foreach (array_keys($d['m']) as $k) if (crel((string)$k) === null) unset($d['m'][$k]);   // bookmarks of deleted / renamed chapters go away (only while the library drive is there)
if (!matomic($f, json_encode(['m' => $d['m'] ?: new stdClass], JSON_UNESCAPED_UNICODE))) { $out(['error' => 'Could not save (is storage/ writable?)']); exit; }
$out(['marks' => $list($d), 'i' => $newi]);
