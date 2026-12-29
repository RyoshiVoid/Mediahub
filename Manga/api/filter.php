<?php
// Everything the filter bar needs: {items: {"Category/Series/Chapter": [tags, artist, mtime, uploader, type]}}
error_reporting(0); ini_set('display_errors', '0');
require_once __DIR__.'/../../Shared/authlib.php'; au_gate_json();
require __DIR__.'/../lib/fs.php';
require_once __DIR__.'/../lib/mdict.php';
require_once __DIR__.'/../../Shared/uploaders.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
mdict_prepare(); $db = mdict_db(); $it = []; $root = mroot(); $um = up_map('manga');
$add = function ($p) use (&$it, $root, $um) { if (!isset($it[$p])) $it[$p] = [[], '', (int)@filemtime("$root/$p"), up_name($um[explode('/', $p)[0]] ?? null), is_file("$root/$p") ? strtolower(pathinfo($p, PATHINFO_EXTENSION)) : 'folder']; };   // type: cbz / zip, or a folder of pictures
foreach ($db->query("SELECT path FROM nodes WHERE kind IN ('series','chapter')") as $r) $add($r['path']);
foreach ($db->query('SELECT n.path,t.tag FROM dtags t JOIN nodes n ON n.id=t.node_id') as $r) { $add($r['path']); $it[$r['path']][0][] = $r['tag']; }
foreach ($db->query('SELECT n.path,a.artist FROM dartist a JOIN nodes n ON n.id=a.node_id') as $r) { $add($r['path']); $it[$r['path']][1] = $r['artist']; }
foreach (mtags_load() as $p => $t) { $add($p); $it[$p][0] = array_values(array_unique(array_merge($it[$p][0], (array)$t))); }
foreach (mart_load() as $p => $a) { $add($p); $it[$p][1] = (string)$a; }
echo json_encode(['items' => (object)$it], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
