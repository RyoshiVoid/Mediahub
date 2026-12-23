<?php
if (!is_file(__DIR__.'/../storage/.enable_selftest')) { http_response_code(404); exit; }   // create an empty file storage/.enable_selftest to use this page, delete it afterwards
// Open http://localhost/<your-folder>/Video/selftest.php : shows WHY deleted videos could still be listed.  Add ?fix=1 to clean them (and orphan thumbnails) right now.
// Localhost only. Delete this file when you are done.
if (!in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true)) { http_response_code(403); exit('localhost only'); }
error_reporting(E_ALL & ~E_NOTICE & ~E_DEPRECATED); ini_set('display_errors', '1');
header('Content-Type: text/plain; charset=utf-8');
require_once __DIR__.'/../Shared/authlib.php'; au_gate_json();
require __DIR__.'/lib/db.php';
$b = __DIR__.'/../storage/';
echo 'PHP '.PHP_VERSION."\nvideo folder (storage/videos): ".($root ?: 'NOT FOUND')."\n";
if (!$root) exit("-> the library cannot check files without it\n");
$rows = $db->query('SELECT id,path FROM videos')->fetchAll(PDO::FETCH_ASSOC);
$miss = []; foreach ($rows as $r) if (!is_file("$root/{$r['path']}")) $miss[] = $r;
echo 'videos in the library: '.count($rows)."\nlisted, but the file is gone: ".count($miss)."\n";
foreach (array_slice($miss, 0, 10) as $m) echo "   {$m['path']}\n";
$keep = []; foreach ($rows as $r) $keep[md5($r['path'])] = 1; $orph = []; $sz = 0;
foreach (['thumbs', 'web'] as $d) foreach (glob($b.$d.'/*') ?: [] as $f) if (preg_match('/^([0-9a-f]{32})\.[a-z0-9]+(\.fail)?$/', basename($f), $m) && !isset($keep[$m[1]])) { $orph[] = $f; $sz += (int)filesize($f); }
echo 'thumbnails / converted copies of videos that do not exist: '.count($orph).' ('.round($sz / 1048576, 1)." MB)\n";
$other = []; foreach (['thumbs', 'web'] as $d) foreach (glob($b.$d.'/*') ?: [] as $f) if (!preg_match('/^[0-9a-f]{32}\.[a-z0-9]+(\.fail)?$/', basename($f))) $other[] = basename($f);
echo 'files in thumbs/ web/ with an unexpected name (never cleaned): '.count($other).($other ? ' e.g. '.implode(', ', array_slice($other, 0, 4)) : '')."\n";
$age = function ($f) { return is_file($f) ? (time() - filemtime($f)).' s ago' : 'never'; };
echo 'last automatic scan: '.$age($b.'.lastscan').'   last cache sweep: '.$age($b.'.lastsweep')."\n";
echo 'old bin folder storage/videos/for delete: '.(is_dir("$root/for delete") ? count(glob("$root/for delete/*")).' item(s) still there (the scan ignores it; use the Recycle bin page or move them)' : 'none')."\n";
$el = $b.'error.log'; echo 'error.log: '.(is_file($el) ? filesize($el)." bytes, last lines:\n".implode('', array_slice(file($el), -12)) : "none (good)\n");
if (isset($_GET['fix'])) {
    if ($miss) purge($db, array_map(function ($r) { return $r['id']; }, $miss));
    $n = 0; foreach ($orph as $f) if (@unlink($f)) $n++;
    echo "\nFIXED: removed ".count($miss)." missing video(s) from the library and $n leftover file(s). Reload the page.\n";
} else echo "\nAdd ?fix=1 to the address to clean all of this now.\n";
