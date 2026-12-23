<?php // Library folders: owner only.
require __DIR__.'/Shared/authlib.php'; require __DIR__.'/Shared/folders.php';
au_csrf(); au_gate_page(); if (acct_rank() < 3) au_forbidden_page('Only the owner can do this');
$msg = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $msg = isset($_POST['remove']) ? fd_remove((string)$_POST['remove']) : fd_add((string)($_POST['kind'] ?? ''), (string)($_POST['name'] ?? ''), (string)($_POST['target'] ?? ''));
    if ($msg === '') $msg = 'Done. Now rescan the library.';
}
$dir = realpath((string)($_GET['dir'] ?? '')) ?: (realpath((string)(getenv('HOME') ?: getenv('USERPROFILE'))) ?: realpath('/'));
$e = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE);
header('Cache-Control: no-store');
?>
<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Library folders</title>
<style>body{font-family:system-ui,sans-serif;background:#0b0d14;color:#eee;max-width:700px;margin:auto;padding:16px}a{color:#8cf}input,select,button{font:inherit;padding:6px;margin:3px 0}</style>
<p><a href="settings.php">← Settings</a><h1>Library folders</h1>
<?php if ($msg !== '') echo '<p><b>'.$e($msg).'</b></p>'; ?>
<h2>Added</h2>
<?php foreach (fd_list() as $key => $target): ?>
<form method="post"><?= $e($key) ?> → <?= $e($target) ?><?= is_dir($target) ? '' : ' (not found)' ?> <button name="remove" value="<?= $e($key) ?>">Remove</button></form>
<?php endforeach; ?>
<h2>Add a folder</h2>
<form method="get"><input name="dir" value="<?= $e($dir) ?>" size="40"> <button>Go</button></form>
<form method="post"><input type="hidden" name="target" value="<?= $e($dir) ?>">
<p>Add <b><?= $e($dir) ?></b> as <select name="kind"><option value="videos">videos</option><option value="manga">manga</option></select>
named <input name="name" value="<?= $e(basename($dir)) ?>" required> <button>Add</button></form>
<ul><li><a href="?dir=<?= rawurlencode(dirname($dir)) ?>">.. (up)</a></li>
<?php foreach (@scandir($dir) ?: [] as $n): if ($n[0] === '.' || !is_dir($dir.DIRECTORY_SEPARATOR.$n)) continue; ?>
<li><a href="?dir=<?= rawurlencode($dir.DIRECTORY_SEPARATOR.$n) ?>"><?= $e($n) ?></a></li>
<?php endforeach; ?></ul>
