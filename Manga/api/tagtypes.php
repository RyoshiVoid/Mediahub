<?php
// Your own tag types.  storage/mtagtypes.json = {"types":[{"id","name","color"}],"assign":{"<tag>":"<built-in kind or type id>"}}
// GET = read it.  POST op = add | edit | delete | assign | assignmany | reorder | retag.  Never touches folders or tags: a type is only a label the page uses.
error_reporting(0); ini_set('display_errors', '0');
require __DIR__.'/../lib/fs.php';
require __DIR__.'/../../Shared/tagrules.php';
header('Content-Type: application/json; charset=utf-8');
const BUILTIN = ['lang', 'cat', 'tag', 'other', 'character', 'manual'];
$f = sroot().'/mtagtypes.json';
$load = function () use ($f) {
    $d = is_file($f) ? json_decode((string)file_get_contents($f), true) : null; if (!is_array($d)) $d = [];
    tt_backup_once(); $d['types'] = tt_retire(array_values(array_filter((array)($d['types'] ?? []), 'is_array'))); $d['assign'] = is_array($d['assign'] ?? null) ? $d['assign'] : [];
    return $d;
};
$out = function ($d, $x = []) { echo json_encode(['types' => $d['types'], 'assign' => $d['assign'] ?: new stdClass] + $x, JSON_UNESCAPED_UNICODE); exit; };
if ($_SERVER['REQUEST_METHOD'] !== 'POST') $out($load());
$fail = function ($m) { echo json_encode(['error' => $m]); exit; };
$lk = mlock(); $d = $load(); $op = (string)($_POST['op'] ?? '');
$known = function ($id) use (&$d) { if (in_array($id, BUILTIN, true)) return true; foreach ($d['types'] as $t) if (($t['id'] ?? '') === $id) return true; return false; };
$id = (string)($_POST['id'] ?? '');
if ($op === 'add' || $op === 'edit') {   // (all checks live in Shared/tagrules.php: the same code validates the Video types)
    [$clean, $err] = tt_clean($_POST, $d['types'], $op, $id, false); if (!$clean) $fail($err);
}
if ($op === 'add') {
    $d['types'][] = ['id' => 'u'.substr(md5($clean['name'].microtime(true)), 0, 6)] + $clean;
} elseif ($op === 'edit') {
    $hit = false; foreach ($d['types'] as $i => $t) if ($t['id'] === $id) { $d['types'][$i] = ['id' => $id] + $clean; $hit = true; }
    if (!$hit) $fail('That type does not exist any more');
} elseif ($op === 'delete') {
    $d['types'] = array_values(array_filter($d['types'], function ($t) use ($id) { return $t['id'] !== $id; }));
    foreach ($d['assign'] as $k => $v) if ($v === $id) unset($d['assign'][$k]);   // its tags go back to Automatic
} elseif ($op === 'assign') {
    $tag = (string)($_POST['tag'] ?? ''); $ty = (string)($_POST['type'] ?? '');
    if ($tag === '' || strlen($tag) > 200) $fail('No tag given');
    if ($ty === '') unset($d['assign'][$tag]); elseif ($known($ty)) $d['assign'][$tag] = $ty; else $fail('Unknown type');
} elseif ($op === 'reorder') {   // ids = JSON list of type ids in the new order
    $ids = json_decode((string)($_POST['ids'] ?? '[]'), true); $d['types'] = tt_reorder($d['types'], is_array($ids) ? $ids : []);
} elseif ($op === 'assignmany') {   // the page found these tags (it knows the rules): give all of them type "type" ('' = back to the automatic one)
    $ty = (string)($_POST['type'] ?? ''); $tags = json_decode((string)($_POST['tags'] ?? '[]'), true); if (!is_array($tags)) $tags = [];
    if ($ty !== '' && !$known($ty)) $fail('Unknown type');
    $moved = 0; foreach (array_slice($tags, 0, 5000) as $tag) { $tag = (string)$tag; if ($tag === '' || strlen($tag) > 200) continue; if ($ty === '') unset($d['assign'][$tag]); else $d['assign'][$tag] = $ty; $moved++; }
} elseif ($op === 'retag') {   // a tag was renamed (to = new name) or deleted (to = ''): its type follows it
    $from = (string)($_POST['from'] ?? ''); $to = (string)($_POST['to'] ?? ''); $ty = (string)($_POST['type'] ?? '__keep');
    if ($from !== '' && isset($d['assign'][$from])) { $a = $d['assign'][$from]; unset($d['assign'][$from]); if ($to !== '' && !isset($d['assign'][$to])) $d['assign'][$to] = $a; }
    if ($to !== '' && $ty !== '__keep') { if ($ty === '') unset($d['assign'][$to]); elseif ($known($ty)) $d['assign'][$to] = $ty; }
} else $fail('Unknown action');
if (!matomic($f, json_encode(['types' => $d['types'], 'assign' => $d['assign'] ?: new stdClass], JSON_UNESCAPED_UNICODE))) $fail('Could not save (is storage/ writable?)');
$out($d, isset($moved) ? ['moved' => $moved] : []);
