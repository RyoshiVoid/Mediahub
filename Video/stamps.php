<?php // Timestamps: GET ?id= -> {list}; POST id, t, label (add) or id, del=<key> (owner only). Kept in database/stamps.json by file name + size, so it survives clearing storage.
error_reporting(0); ini_set('display_errors', '0');
require_once __DIR__.'/../Shared/authlib.php'; au_gate_json();
require __DIR__.'/lib/db.php'; require_once __DIR__.'/../Shared/dbdir.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
function done($d) { echo json_encode($d); exit; }
$POST = $_SERVER['REQUEST_METHOD'] === 'POST';
$q = $db->prepare('SELECT path FROM videos WHERE id=?'); $q->execute([(int)($POST ? ($_POST['id'] ?? 0) : ($_GET['id'] ?? 0))]); $p = (string)$q->fetchColumn(); $q->closeCursor();
if ($p === '' || !is_file("$root/$p")) done(['error' => 'Video not found']);
$key = sha1(basename($p).'|'.filesize("$root/$p"));
if ($POST) { au_csrf(); if (acct_role() !== 'owner') done(['error' => 'Only the owner can do this']); }
$f = fopen(db_path('stamps.json'), 'c+'); if (!$f) done(['error' => 'Cannot write to the database folder']);
flock($f, $POST ? LOCK_EX : LOCK_SH); $all = json_decode((string)stream_get_contents($f), true) ?: []; $l = $all[$key] ?? [];
if ($POST) {
    if (isset($_POST['del'])) $l = array_filter($l, fn($x) => $x['k'] !== $_POST['del']);
    else { $label = trim(mb_substr((string)($_POST['label'] ?? ''), 0, 80)); if ($label === '') done(['error' => 'Give it a name']); $l[] = ['k' => bin2hex(random_bytes(4)), 't' => max(0, (int)($_POST['t'] ?? 0)), 'label' => $label]; }
    usort($l, fn($a, $b) => $a['t'] <=> $b['t']); $all[$key] = $l;
    ftruncate($f, 0); rewind($f); fwrite($f, json_encode($all));
}
done(['list' => array_values($l)]);
