<?php
// Sorting manga into the dictionary's folders.  GET ?a=plan | log     POST a=run (ids) | undo (batch) | inbox (inbox)       Moving is for the owner.
error_reporting(0); ini_set('display_errors', '0'); set_time_limit(300);
require __DIR__.'/../lib/msort.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
$a = $_GET['a'] ?? ''; $post = $_SERVER['REQUEST_METHOD'] === 'POST'; $o = fn($d) => print(json_encode($d, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE));
if ($a === 'plan') { $p = msort_plan(); $p['total'] = count($p['rows']); $p['rows'] = array_slice($p['rows'], 0, 500); $p['skipped'] = array_slice($p['skipped'], 0, 100); $o($p); exit; }
if ($a === 'log') { $o(['inbox' => msort_inbox(), 'batches' => array_values(array_reverse(array_filter(sort_log(), fn($b) => $b['src'] === 'manga')))]); exit; }
if (!$post) { $o(['error' => 'POST only']); exit; }
if (!sess_is_owner()) { $o(['error' => 'Only the owner can sort files']); exit; }
if ($a === 'inbox') { $in = trim(str_replace('\\', '/', (string)($_POST['inbox'] ?? '')), '/'); if ($in === '' || preg_match('#(^|/)\.\.(/|$)#', $in) || !safeDir($in) || !is_dir(mroot().'/'.$in)) { $o(['error' => 'That folder does not exist in the manga library']); exit; } dict_put('sort_inbox_manga', $in); $o(['inbox' => $in]); exit; }
if ($a === 'run') { $o(msort_run(!empty($_POST['all']) ? null : array_values(array_filter(array_map('intval', explode(',', (string)($_POST['ids'] ?? ''))))))); exit; }
if ($a === 'undo') { $o(msort_undo((string)($_POST['batch'] ?? ''))); exit; }
$o(['error' => 'Unknown action']);
