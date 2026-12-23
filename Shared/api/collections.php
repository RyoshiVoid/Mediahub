<?php
require_once __DIR__.'/../authlib.php'; au_gate_json();   // PIN lock
// Smart collections = saved searches, pinned as chips in Video and Manga (storage/collections.json, shared by every device).
// GET ?s=video|manga -> {items:[{id,name,st}]}.  POST (JSON) {s, op:add|rename|delete|move, ...} -> the new list.
header('Content-Type: application/json; charset=utf-8');
$sec = (string)($_GET['s'] ?? ''); $in = json_decode((string)file_get_contents('php://input'), true); if (is_array($in) && isset($in['s'])) $sec = (string)$in['s'];
if (!in_array($sec, ['video', 'manga'], true)) { echo json_encode(['error' => 'Unknown section']); exit; }
$dir = realpath(__DIR__.'/../../storage') ?: __DIR__.'/../../storage'; $file = sess_file('collections.json');   // per session
function col_state($st, $sec) {   // only known fields, right types: a saved search can never carry anything else
    $st = is_array($st) ? $st : []; $s = (fn($v, $n) => mb_substr(trim((string)$v), 0, $n));
    $o = ['q' => $s($st['q'] ?? '', 200), 'tags' => [], 'view' => preg_replace('/[^a-z]/', '', $s($st['view'] ?? '', 12)), 'status' => $s($st['status'] ?? '', 40), 'sort' => preg_replace('/[^a-z\-]/', '', $s($st['sort'] ?? '', 20))];
    foreach (array_slice(array_values((array)($st['tags'] ?? [])), 0, 12) as $t) if (is_string($t) && $t !== '') $o['tags'][] = mb_substr($t, 0, 60);
    if ($sec === 'video') { $o['minlen'] = max(0, min(86400, (int)($st['minlen'] ?? 0))); $o['minh'] = max(0, min(9000, (int)($st['minh'] ?? 0))); $o['cant'] = !empty($st['cant']); }
    else $o['path'] = mb_substr(trim(str_replace('\\', '/', (string)($st['path'] ?? '')), '/'), 0, 300);
    return $o;
}
$lk = @fopen($dir.'/.clock', 'c'); if ($lk) flock($lk, LOCK_EX);
$all = is_file($file) ? json_decode((string)file_get_contents($file), true) : null; $all = is_array($all) ? $all : []; $items = is_array($all[$sec] ?? null) ? $all[$sec] : [];
$op = is_array($in) ? (string)($in['op'] ?? '') : ''; $err = '';
if ($op !== '') {
    $id = (string)($in['id'] ?? ''); $name = mb_substr(trim(preg_replace('/\s+/u', ' ', (string)($in['name'] ?? ''))), 0, 30);
    if ($op === 'add') {
        if ($name === '') $err = 'Give it a name'; elseif (count($items) >= 40) $err = 'That is a lot of collections (40 max)';
        else $items[] = ['id' => 'c' . substr(md5($name . microtime(true)), 0, 7), 'name' => $name, 'st' => col_state($in['st'] ?? [], $sec)];
    } elseif ($op === 'rename') { if ($name === '') $err = 'Give it a name'; else foreach ($items as $i => $c) if ($c['id'] === $id) $items[$i]['name'] = $name; }
    elseif ($op === 'delete') $items = array_values(array_filter($items, fn($c) => $c['id'] !== $id));
    elseif ($op === 'move') { $d = ((int)($in['dir'] ?? 0)) < 0 ? -1 : 1; foreach ($items as $i => $c) if ($c['id'] === $id && isset($items[$i + $d])) { [$items[$i], $items[$i + $d]] = [$items[$i + $d], $items[$i]]; break; } }
    else $err = 'Unknown action';
    if (!$err) { $all[$sec] = array_values($items); $t = $file . '.' . getmypid() . '.tmp'; if (@file_put_contents($t, json_encode($all, JSON_UNESCAPED_UNICODE)) !== false) @rename($t, $file); else @file_put_contents($file, json_encode($all, JSON_UNESCAPED_UNICODE), LOCK_EX); }
}
if ($lk) { flock($lk, LOCK_UN); fclose($lk); }
echo json_encode($err ? ['error' => $err, 'items' => array_values($items)] : ['items' => array_values($items)], JSON_UNESCAPED_UNICODE);
