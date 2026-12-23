<?php
// "Delete" = move the folder / archive into  storage/recycle bin/manga/<same path>.  The site never reads the recycle bin, so nothing is lost: you delete it yourself later.
// If that cannot be done (e.g. storage/manga is a junction to ANOTHER drive, so the move would have to copy) it falls back to  storage/manga/( for delete )/.
error_reporting(0); ini_set('display_errors', '0');
require __DIR__.'/../lib/fs.php';
require __DIR__.'/../../Shared/binlib.php';
header('Content-Type: application/json; charset=utf-8');
$fail = function ($m) { echo json_encode(['error' => $m]); exit; };
if ($_SERVER['REQUEST_METHOD'] !== 'POST') $fail('POST only');
au_confirm();   // signed in + owner (acct_need)
$old = crel(trim(str_replace('\\', '/', $_POST['path'] ?? ''), '/'));   // canonical path; null = missing, hidden, or the library root
$dir = $old === null ? null : safeDir($old);
if (!$dir) $fail('Folder not found');
$lk = mlock();
$done = false; $to = ''; $sec = '';
foreach (['manga' => sroot().DIRECTORY_SEPARATOR.'recycle bin'.DIRECTORY_SEPARATOR.'manga', 'trash' => mroot().DIRECTORY_SEPARATOR.TRASH] as $sec => $bin) {
    $to = $base = $bin.DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, $old);   // keeps the layout: ".../Series/Chapter 3"
    if (!is_dir(dirname($to)) && !@mkdir(dirname($to), 0777, true)) continue;
    $ext = is_file($dir) ? '.'.pathinfo($base, PATHINFO_EXTENSION) : '';   // an archive becomes "Chapter (2).cbz", not "Chapter.cbz (2)"
    $stem = $ext !== '' ? substr($base, 0, -strlen($ext)) : $base;
    $n = 2; while (file_exists($to)) { $to = $stem.' ('.$n++.')'.$ext; }   // never overwrites an older one
    for ($i = 0; $i < 8 && !$done; $i++) { $done = @rename($dir, $to); if (!$done) { clearstatcache(); usleep(300000); } }
    if ($done) break;
}
if (!$done) $fail('Could not move it. Close the reader or any program that has its pictures open and try again.');
bi_add($sec, substr($to, strlen($bin) + 1), $old);   // where it came from: the bin puts it back under its own name, even as "Name (2)" in the bin
$gone = fn($p) => $p === $old || strpos($p, "$old/") === 0;
$st = st_load(); foreach (array_keys($st['favs']) as $p) if ($gone((string)$p)) { $st['trash'][(string)$p] = $st['favs'][$p]; unset($st['favs'][$p]); }   // the favorite is remembered: it comes back when the folder is moved back (own tags stay in mtags.json)
$st['recent'] = array_values(array_filter($st['recent'], fn($p) => !$gone((string)$p))); st_save($st);
echo json_encode(['ok' => 1, 'to' => str_replace('\\', '/', substr($to, strlen($bin) + 1))], JSON_UNESCAPED_UNICODE);   // (the path inside the bin, never the full disk path)
