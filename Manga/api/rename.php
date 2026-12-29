<?php
// Renames a folder on disk and saves its hand-made tags.
error_reporting(0); ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
require __DIR__.'/../lib/fs.php';
$fail = function ($m) { echo json_encode(['error' => $m]); exit; };
if ($_SERVER['REQUEST_METHOD'] !== 'POST') $fail('POST only');
$old = crel(trim(str_replace('\\', '/', $_POST['path'] ?? ''), '/'));   // canonical path; null = missing, or "." / the library root itself
$virt = $old !== null && !safeDir($old) && mvirt($old);   // a grouped series: only its tags / artist / favourite are saved here (its name: api/library.php?a=regroup&op=rename)
$dir = $old === null ? null : ($virt ? '' : safeDir($old));
if (!$dir && !$virt) $fail('Folder not found');
$name = trim($_POST['name'] ?? '', " \t\n\r.");
if ($virt) $name = basename($old);
if ($name === '' || mb_strlen($name) > 200 || preg_match('/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i', $name) || preg_match('/[\x00-\x1f\\\\\/:*?"<>|]/', $name)) $fail('That name is empty, reserved (CON, NUL, COM1...) or has characters Windows does not allow  \ / : * ? " < > |');
if (is_file($dir)) { $ext = '.'.pathinfo($dir, PATHINFO_EXTENSION); if (strcasecmp(substr($name, -strlen($ext)), $ext) !== 0) $name .= $ext; }   // a .cbz / .zip keeps its extension
$i = strrpos($old, '/'); $parent = $i === false ? '' : substr($old, 0, $i);
$new = ($parent === '' ? '' : "$parent/").$name;
if ($new !== $old && !sess_is_owner()) $fail('Only the owner can rename folders');   // members may edit tags, not rename on disk
$lk = mlock();   // tags / favorites / recent are read-modify-written below: no parallel request may overwrite them
if ($new !== $old) {
    $ex = realpath(dirname($dir).DIRECTORY_SEPARATOR.$name); if ($ex !== false && $ex !== $dir) $fail('A folder with that name already exists');   // (naruto -> Naruto is the same folder on Windows, not a clash)
    $done = false;
    for ($i = 0; $i < 12 && !$done; $i++) { $done = @rename($dir, dirname($dir).DIRECTORY_SEPARATOR.$name); if (!$done) { clearstatcache(); usleep(300000); } }
    if (!$done) $fail('Windows says the folder is still in use. Close the reader or any open pictures from it and try again.');
    $cd = sroot().'/mthumbs/'; foreach (['.jpg', '.webp'] as $e) if (is_file($cd.md5($old).$e)) @rename($cd.md5($old).$e, $cd.md5($new).$e);
}
$m = mtags_load(); $m2 = [];
foreach ($m as $p => $t) $m2[($p === $old || strpos($p, "$old/") === 0) ? $new.substr($p, strlen($old)) : $p] = $t;   // tags follow the rename
if (!isset($_POST['keep'])) {   // keep=1 (bulk tag rename from the tag editor): leave the folder's own tags alone
    $tags = array_values(array_unique(array_filter(array_map('mslug', json_decode($_POST['tags'] ?? '[]', true) ?: []))));
    try { require_once __DIR__.'/../lib/mdict.php'; $tags = mdict_editor($old, $tags); } catch (Throwable $e) {}   // the dictionary's tags are not copied into your own
    if ($tags) $m2[$new] = $tags; else unset($m2[$new]);
}
mtags_save($m2);
$ma = mart_load(); $ma2 = [];   // the artist follows the rename; the editor may also set / clear it (no artist field sent = leave it alone)
foreach ($ma as $p => $t) $ma2[($p === $old || strpos($p, "$old/") === 0) ? $new.substr($p, strlen($old)) : $p] = $t;
if (isset($_POST['artist'])) { $t = trim(mb_substr(preg_replace('/\s+/u', ' ', (string)$_POST['artist']), 0, 120)); $mine = true; try { require_once __DIR__.'/../lib/mdict.php'; $mine = mdict_artist_edit($old, $t, isset($ma[$old])); } catch (Throwable $e) {} if ($t !== '' && $mine) $ma2[$new] = $t; else unset($ma2[$new]); }
if ($ma2 !== $ma) mart_save($ma2);
// favorites + recent follow the rename, then apply the favorite checkbox / tag chosen in the editor
$st = st_load(); $nf = []; $mv = fn($p) => ($p === $old || strpos($p, "$old/") === 0) ? $new.substr($p, strlen($old)) : $p;
foreach ($st['favs'] as $p => $f) $nf[$mv($p)] = $f;
$st['favs'] = $nf; $st['recent'] = array_map($mv, $st['recent']);
if (isset($_POST['fav'])) {
    if ($_POST['fav'] === '1') $st['favs'][$new] = ['s' => mb_substr(trim($_POST['status'] ?? ''), 0, 40), 't' => $st['favs'][$new]['t'] ?? time()]; else unset($st['favs'][$new]);
}
st_save($st);
echo json_encode(['ok' => 1, 'path' => $new], JSON_UNESCAPED_UNICODE);
