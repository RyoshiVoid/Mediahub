<?php // Library folders: owner only.
require __DIR__.'/Shared/authlib.php'; require __DIR__.'/Shared/folders.php';
au_csrf(); au_gate_page(); if (acct_rank() < 3) au_forbidden_page('Only the owner can do this');
$msg = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $t = trim((string)($_POST['target'] ?? ''), " \t\""); $name = trim((string)($_POST['name'] ?? '')) ?: basename(str_replace('\\', '/', $t));
    $k = (string)($_POST['remove'] ?? ''); $msg = isset($_POST['back']) ? fd_relist((string)$_POST['back']) : (isset($_POST['remove']) ? (isset(fd_list()[$k]) ? fd_remove($k) : fd_unlist($k)) : fd_add((string)($_POST['kind'] ?? ''), $name, $t));
    if ($msg === '') $msg = 'Done. Now rescan the library.';
}
$dir = realpath((string)($_GET['dir'] ?? '')) ?: (realpath((string)(getenv('HOME') ?: getenv('USERPROFILE'))) ?: realpath('/'));
$e = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE);
function fd_size($p) {   // bytes and files inside a folder; stops after 4 s so a huge drive never hangs the page
    $b = 0; $n = 0; $end = microtime(true) + 4; $more = false;
    try { foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($p, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::LEAVES_ONLY, RecursiveIteratorIterator::CATCH_GET_CHILD) as $f) {
        if ($f->isFile()) { $b += $f->getSize(); $n++; } if (microtime(true) > $end) { $more = true; break; } } } catch (Throwable $x) { return ['error' => 'cannot read']; }
    return ['bytes' => $b, 'files' => $n, 'more' => $more];
}
function fd_all() {   // every folder in the library: the ones found in storage/ and the ones you added
    $o = []; $added = fd_list();
    foreach (['videos', 'manga'] as $k) { $base = __DIR__.'/storage/'.$k; foreach (@scandir($base) ?: [] as $n) {
        $p = "$base/$n"; $key = "$k/$n"; if ($n[0] === '.' || (!is_dir($p) && !isset($added[$key]))) continue;
        $o[] = ['kind' => $k, 'name' => $n, 'key' => $key, 'path' => $added[$key] ?? (realpath($p) ?: $p), 'added' => isset($added[$key])]; } }
    return $o;
}
// the file manager window opens on the computer that runs the hub, so only someone sitting at it may ask for it
$here = in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true) && !(function_exists('sess_proxied') && sess_proxied());
if (isset($_GET['list'])) { header('Content-Type: application/json'); header('Cache-Control: no-store'); echo json_encode(fd_all()); exit; }
if (isset($_POST['pick'])) {
    header('Content-Type: application/json'); if (!$here) { echo json_encode(['error' => 'Only on the computer that runs the hub']); exit; }
    set_time_limit(0);
    if (DIRECTORY_SEPARATOR === '\\') $cmd = 'powershell -NoProfile -STA -Command "Add-Type -AssemblyName System.Windows.Forms; [Console]::OutputEncoding=[Text.Encoding]::UTF8; $f=New-Object System.Windows.Forms.FolderBrowserDialog; $t=New-Object System.Windows.Forms.Form -Property @{TopMost=$true}; if($f.ShowDialog($t) -eq \'OK\'){$f.SelectedPath}"';
    elseif (PHP_OS_FAMILY === 'Darwin') $cmd = 'osascript -e \'POSIX path of (choose folder)\' 2>/dev/null';
    else { $tool = trim((string)shell_exec('command -v zenity || command -v kdialog')); if ($tool === '') { echo json_encode(['error' => 'Install zenity or kdialog, or paste the path']); exit; }
        $cmd = escapeshellarg($tool).(substr($tool, -7) === 'kdialog' ? ' --getexistingdirectory "$HOME"' : ' --file-selection --directory').' 2>/dev/null'; }
    echo json_encode(['path' => trim((string)shell_exec($cmd))]); exit;
}
$embed = !empty($_GET['embed']);
if (isset($_GET['size'])) { header('Content-Type: application/json'); header('Cache-Control: no-store'); $p = realpath((string)$_GET['size']); echo json_encode($p && is_dir($p) ? fd_size($p) : ['error' => 'not found']); exit; }
header('Cache-Control: no-store');
?>
<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"><script src="Shared/js/nozoom.js?v=<?= (int)@filemtime(__DIR__.'/Shared/js/nozoom.js') ?>"></script><title>Library folders</title>
<style>
:root{--bg:#f6f6f8;--card:#fff;--ink:#1b1c22;--dim:#6b6e7a;--line:#e2e3e9;--a:#6c63d9;color-scheme:light dark}
@media(prefers-color-scheme:dark){:root{--bg:#141416;--card:#1f1f23;--ink:#ececf1;--dim:#9a9ca8;--line:#313138;--a:#a49cf5}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,sans-serif;padding:env(safe-area-inset-top,0) 0 env(safe-area-inset-bottom,0)}
main{max-width:720px;margin:auto;padding:20px 14px}a{color:var(--a);text-decoration:none}h1{font-size:1.5rem;margin:8px 0 16px}h2{font-size:.95rem;margin:0 0 10px}
section{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:16px;margin-bottom:14px}
.row{display:flex;gap:10px;align-items:center;padding:10px 0;border-top:1px solid var(--line)}.row>div,.row>a{flex:1;min-width:0;overflow-wrap:anywhere}
small{display:block;color:var(--dim)}.size{color:var(--dim);font-size:.82rem;white-space:nowrap}
input,select,button{font:inherit;color:inherit;border:1px solid var(--line);background:var(--bg);border-radius:999px;padding:9px 16px}
input{width:100%}button{cursor:pointer;transition:transform .12s,border-color .12s}button:hover{border-color:var(--a)}button:active{transform:scale(.97)}
.primary{background:var(--a);border-color:var(--a);color:var(--bg);font-weight:600}.bar{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.msg{border-color:var(--a)}
</style></head><body><main>
<a href="settings.php<?= $embed ? '?embed=1' : '' ?>#library">← Library</a><h1>Library folders</h1>
<?php if ($msg !== '') echo '<section class="msg">'.$e($msg).'</section>'; ?>
<section><h2>In your library</h2>
<?php if (!fd_all()) echo '<small>No folders yet.</small>'; foreach (fd_all() as $f): ?>
<form method="post" class="row"><div><b><?= $e($f['name']) ?></b> · <?= $e($f['kind']) ?><small><?= $e($f['path']) ?><?= $f['added'] ? (is_dir($f['path']) ? '' : ' (not found)') : ' · in storage/' ?></small></div>
<span class="size" data-size="<?= $e($f['path']) ?>">…</span><button name="remove" value="<?= $e($f['key']) ?>" onclick="return confirm(<?= $e(json_encode($f['added'] ? 'Stop reading this folder? Its files stay where they are.' : 'Stop reading this folder? It is moved to storage/unlisted, nothing is deleted.')) ?>)">Remove</button></form>
<?php endforeach; ?></section>
<?php $off = array_merge(glob(__DIR__.'/storage/unlisted/videos/*', GLOB_ONLYDIR) ?: [], glob(__DIR__.'/storage/unlisted/manga/*', GLOB_ONLYDIR) ?: []); if ($off): ?>
<section><h2>Removed</h2><?php foreach ($off as $p): $key = basename(dirname($p)).'/'.basename($p); ?><form method="post" class="row"><div><?= $e($key) ?></div><button name="back" value="<?= $e($key) ?>">Add back</button></form><?php endforeach; ?></section>
<?php endif; ?>
<section><h2>Add a folder</h2>
<form method="get"><?php if ($embed) echo '<input type="hidden" name="embed" value="1">'; ?><input name="dir" value="<?= $e($dir) ?>" aria-label="Folder path">
<div class="bar"><?php if ($here): ?><button type="button" id="pick">Choose with file manager</button><?php endif; ?><button>Open</button><select name="kind" form="add" aria-label="Section"><option value="videos">Videos</option><option value="manga">Manga</option></select>
<button class="primary" form="add" onclick="document.getElementById('t').value=document.querySelector('[name=dir]').value">Add this folder</button>
<?php if (DIRECTORY_SEPARATOR === '\\') foreach (range('A', 'Z') as $d) if (@is_dir("$d:\\")) echo '<a href="?'.($embed ? 'embed=1&' : '').'dir='.rawurlencode("$d:\\").'">'.$d.':</a> '; ?></div></form>
<form method="post" id="add"><input type="hidden" name="target" id="t" value="<?= $e($dir) ?>"></form>
<div class="row"><a href="?<?= $embed ? 'embed=1&' : '' ?>dir=<?= rawurlencode(dirname($dir)) ?>">↑ Up one folder</a></div>
<?php foreach (@scandir($dir) ?: [] as $n): $full = $dir.DIRECTORY_SEPARATOR.$n; if ($n[0] === '.' || !is_dir($full)) continue; ?>
<div class="row"><a href="?<?= $embed ? 'embed=1&' : '' ?>dir=<?= rawurlencode($full) ?>"><?= $e($n) ?></a><span class="size" data-size="<?= $e($full) ?>">…</span></div>
<?php endforeach; ?></section>
</main><script>
document.getElementById('pick')?.addEventListener('click', async function () {
  const b = this, label = b.textContent; b.disabled = true; b.textContent = 'Pick in the window that opened…';
  try { const d = await (await fetch('folders.php', {method: 'POST', body: new URLSearchParams({pick: 1})})).json();
    if (d.path) document.querySelector('[name=dir]').value = d.path; else if (d.error) alert(d.error);
  } catch (x) { alert('Could not open the file manager'); }
  b.disabled = false; b.textContent = label;
});
// sizes are counted one folder at a time, so the page opens at once
(async function () {
  for (const el of document.querySelectorAll('[data-size]')) {
    try {
      const d = await (await fetch('folders.php?size=' + encodeURIComponent(el.dataset.size))).json();
      if (d.error) { el.textContent = d.error; continue; }
      let n = d.bytes, i = 0; const u = ['B', 'KB', 'MB', 'GB', 'TB']; while (n >= 1024 && i < 4) { n /= 1024; i++; }
      el.textContent = (d.more ? 'over ' : '') + n.toFixed(i ? 1 : 0) + ' ' + u[i] + ' · ' + d.files + (d.more ? '+' : '') + ' files';
    } catch (x) { el.textContent = 'unknown'; }
  }
})();
</script></body></html>
