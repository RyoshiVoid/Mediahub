<?php
// Rename / delete YOUR OWN tags (mtags.json) on every folder inside one parent folder ("" = the whole library).
// Several tags can be passed at once. Tags that come from folder names are not changed here: those folders are renamed by api/rename.php.
error_reporting(0); ini_set('display_errors', '0');
require __DIR__.'/../lib/fs.php';
header('Content-Type: application/json; charset=utf-8');
$fail = function ($m) { echo json_encode(['error' => $m]); exit; };
if ($_SERVER['REQUEST_METHOD'] !== 'POST') $fail('POST only');
$parent = trim(str_replace('\\', '/', $_POST['parent'] ?? ''), '/');
if ($parent !== '' && !safeDir($parent)) $fail('Folder not found');
$got = $_POST['tags'] ?? [];                       // the page sends a JSON array (postJSON), a form can send tags[]
if (is_string($got)) { $j = json_decode($got, true); $got = is_array($j) ? $j : [$got]; }
$got = (array)$got;
if (!$got && isset($_POST['tag'])) $got = [$_POST['tag']];
$to = mslug((string)($_POST['to'] ?? ''));   // '' deletes the tags, anything else renames them all to that
$want = [];
foreach ($got as $g) { $s = mslug((string)$g); if ($s !== '' && !in_array($s, $want, true)) $want[] = $s; }
if (!$want) $fail('No tag given');
$lp = $_POST['paths'] ?? [];   // (decode BEFORE casting: "(array) of a JSON string" was one bogus path, so a selection never matched any folder)
if (is_string($lp)) { $j = json_decode($lp, true); $lp = is_array($j) ? $j : ($lp === '' ? [] : explode(',', $lp)); }
$lp = (array)$lp;
$only = null;   // an explicit list of folders (a selection) always wins over "everything inside $parent".
                // Once paths[] was sent we must never fall back to the whole library: a folder that has since been
                // renamed or deleted would otherwise turn a 1-folder action into an every-folder one.
if (count($lp)) { $only = []; foreach ($lp as $q) { $c = crel(trim(str_replace('\\', '/', (string)$q), '/')); if ($c !== null) $only[] = $c; } }
$lk = mlock(); $m = mtags_load(); $n = 0; $hits = []; $paths = [];
try { require_once __DIR__.'/../lib/mdict.php'; if (($_POST['op'] ?? '') !== 'add' && $to === '') mdict_bulk_forget($want, $only, $parent);   // tags of the name dictionary: forgotten on those folders, never put back
} catch (Throwable $e) {}
if (($_POST['op'] ?? '') === 'add') {   // add your own tag(s) to the picked folders (select mode). Needs paths: never "every folder".
    if ($only === null) $fail('No folders given');
    $miss = count($lp) - count($only);
    foreach ($only as $p) {
        $have = isset($m[$p]) && is_array($m[$p]) ? $m[$p] : []; $new = $have;
        foreach ($want as $w) if (!in_array($w, $new, true)) $new[] = $w;
        if ($new !== $have) { $m[$p] = $new; $n++; }
    }
    mtags_save($m);
    try { foreach ($only as $p) { $nid = mdict_node_id($p); if ($nid) foreach ($want as $w) mdict_adopt($nid, $w); } } catch (Throwable $e) {}   // a tag you add by hand is yours, even if the dictionary also made it
    echo json_encode(['ok' => 1, 'n' => $n, 'paths' => $only, 'missing' => $miss], JSON_UNESCAPED_UNICODE); exit;
}
foreach ($m as $p => $tags) {
    $p = (string)$p;
    if ($only !== null) { if (!in_array($p, $only, true)) continue; }
    else { $i = strrpos($p, '/'); $pp = $i === false ? '' : substr($p, 0, $i); if ($pp !== $parent) continue; }
    if (!is_array($tags)) continue;
    $new = []; $changed = false;
    foreach ($tags as $t) {
        if (in_array($t, $want, true)) { $changed = true; if ($to !== '' && !in_array($to, $new, true)) $new[] = $to; }
        elseif (!in_array($t, $new, true)) $new[] = $t;
    }
    if (!$changed) continue;
    if ($new) $m[$p] = $new; else unset($m[$p]);   // an empty tag list is dropped, not stored
    $n++; $paths[] = $p;
    foreach ($want as $w) if (in_array($w, $tags, true)) $hits[$w] = ($hits[$w] ?? 0) + 1;
}
mtags_save($m);
echo json_encode(['ok' => 1, 'n' => $n, 'hits' => $hits, 'paths' => $paths], JSON_UNESCAPED_UNICODE);