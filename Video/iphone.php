<?php
// iPhone playback check.  Open  http://<your-pc-ip>/<project>/Video/iphone.php  (also from the phone, on your own network).
// 1) speed test of THIS server (is it the network / XAMPP?)  2) does the server answer Range requests?  3) which of your files start slowly / cannot play, and why.
function is_lan() { $a = $_SERVER['REMOTE_ADDR'] ?? ''; return $a === '::1' || preg_match('/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|fe80:|f[cd][0-9a-f]{2}:)/i', $a) === 1; }
if (!is_lan()) { http_response_code(403); exit('local network only'); }
if (isset($_GET['speed'])) {   // N megabytes of data, no compression, no cache
    $n = max(1, min(100, (int)$_GET['speed'])); @ini_set('zlib.output_compression', '0'); while (ob_get_level()) ob_end_clean();
    header('Content-Type: application/octet-stream'); header('Content-Length: '.($n << 20)); header('Cache-Control: no-store'); header('Content-Encoding: identity');
    $chunk = str_repeat('0123456789abcdef', 4096); for ($i = 0; $i < $n * 16; $i++) { echo $chunk; flush(); if (connection_aborted()) break; }
    exit;
}
error_reporting(E_ALL & ~E_NOTICE & ~E_DEPRECATED); ini_set('display_errors', '0');
require_once __DIR__.'/../Shared/authlib.php'; au_gate_json();
require __DIR__.'/lib/db.php'; require __DIR__.'/lib/mp4.php';
$e = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
$rows = $root ? $db->query('SELECT id,path,size,dur FROM videos ORDER BY name')->fetchAll(PDO::FETCH_ASSOC) : [];
if (isset($_GET['probe'])) {   // one file in detail
    $r = null; foreach ($rows as $x) if ((int)$x['id'] === (int)$_GET['probe']) $r = $x;
    header('Content-Type: text/plain; charset=utf-8'); if (!$r) exit('not found');
    $f = "$root/{$r['path']}"; $lay = mp4_layout($f); $pr = probe_video($f, $cfg['ffprobe'] ?? 'ffprobe'); $h = md5($r['path']);
    echo $r['path']."\nsize: ".round($r['size'] / 1048576)." MB\nconverted copy (storage/web): ".(is_file(__DIR__."/../storage/web/$h.mp4") ? 'yes - the player uses it' : 'no')."\n";
    echo 'index (moov) position: '.($lay['moov'] === null ? 'n/a' : $lay['moov'].' bytes ('.($lay['faststart'] ? 'at the front: good' : 'at the END: slow start').')')."\n";
    echo $pr ? "video: {$pr['vcodec']} {$pr['profile']} {$pr['pix']} {$pr['w']}x{$pr['h']} {$pr['fps']} fps\naudio: {$pr['acodec']}\nbitrate: {$pr['mbps']} Mbit/s\nlength: ".round($pr['dur'] / 60, 1)." min\n" : "ffprobe: not available (set ffprobe in Video/config.php)\n";
    $p = iphone_problems($r['path'], $lay, $pr); echo "\nVERDICT: ".($p ? "NOT iPhone-friendly:\n  - ".implode("\n  - ", $p)."\n\nFix: run  C:\\xampp\\php\\php.exe Video\\tools\\convert.php  (makes a fast H.264/AAC copy; the original stays)" : "fine for iPhone")."\n"; exit;
}
?><!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"><script src="../Shared/js/nozoom.js?v=<?= (int)@filemtime(__DIR__.'/../Shared/js/nozoom.js') ?>"></script><title>iPhone playback check</title>
<style>body{font:15px/1.45 system-ui,sans-serif;background:#0b0d14;color:#e8ecf6;margin:0;padding:14px;max-width:900px;margin:auto}h1{font-size:1.2rem}h2{font-size:1rem;margin:22px 0 6px}button,select{font:inherit;padding:9px 14px;border-radius:12px;border:1px solid #3a4258;background:#1a2030;color:inherit;margin:3px 4px 3px 0}
pre{background:#12151f;padding:10px;border-radius:10px;white-space:pre-wrap;min-height:2.4em}table{border-collapse:collapse;width:100%}td,th{padding:6px 8px;border-bottom:1px solid #232a3b;text-align:left;font-size:.85rem}.bad{color:#ff8a8a}.ok{color:#7be0a0}small{opacity:.7}a{color:#7cc4ff}</style></head><body>
<h1>iPhone playback check</h1>
<h2>1. Speed of this server (run it on the phone)</h2>
<button onclick="speed(10)">Test 10 MB</button><button onclick="speed(40)">Test 40 MB</button><pre id="s1">Below ~20 Mbit/s = network / Wi-Fi / XAMPP is the problem, not your files. 40+ Mbit/s = fine.</pre>
<h2>2. Does the server answer Range requests for a real video?</h2>
<select id="vsel"><?php foreach (array_slice($rows, 0, 400) as $r) echo '<option value="../storage/videos/'.$e(implode('/', array_map('rawurlencode', explode('/', $r['path'])))).'">'.$e($r['path']).'</option>'; ?></select><button onclick="rng()">Test</button><pre id="s2">Needs 206 Partial Content. Without it iPhone downloads the whole file before it plays.</pre>
<h2>3. Your files</h2><small>"index at END" = slow start on iPhone. Click a name for codecs and the fix.</small>
<table><tr><th>File</th><th>MB</th><th>Mbit/s</th><th>Index</th><th>Copy</th><th>Verdict</th></tr>
<?php $bad = 0; foreach (array_slice($rows, 0, 600) as $r) { $f = "$root/{$r['path']}"; $lay = in_array(strtolower(pathinfo($r['path'], PATHINFO_EXTENSION)), ['mp4', 'm4v', 'mov'], true) ? mp4_layout($f) : ['faststart' => null, 'moov' => null];
    $web = is_file(__DIR__.'/../storage/web/'.md5($r['path']).'.mp4'); $p = $web ? [] : iphone_problems($r['path'], $lay); if ($p) $bad++;
    echo '<tr><td><a href="?probe='.(int)$r['id'].'" target="_blank">'.$e($r['path']).'</a></td><td>'.round($r['size'] / 1048576).'</td><td data-mb="'.((float)$r['dur'] > 0 ? round($r['size'] * 8 / (float)$r['dur'] / 1e6, 1) : '').'">'.((float)$r['dur'] > 0 ? round($r['size'] * 8 / (float)$r['dur'] / 1e6, 1) : '-').'</td><td>'.($lay['faststart'] === null ? '-' : ($lay['faststart'] ? 'front' : '<b class="bad">END</b>')).'</td><td>'.($web ? 'yes' : 'no').'</td><td class="'.($p ? 'bad' : 'ok').'">'.($p ? $e($p[0]) : 'ok').'</td></tr>'; } ?>
</table><p><?= $bad ?> of <?= min(count($rows), 600) ?> files need preparing: run <code>C:\xampp\php\php.exe Video\tools\convert.php</code> on the PC.</p>
<script>
function mark(sp) { document.querySelectorAll('td[data-mb]').forEach(td => { const m = +td.dataset.mb; td.classList.toggle('bad', !!m && m > sp * 0.7); td.title = m && m > sp * 0.7 ? 'needs ' + m + ' Mbit/s, the connection gave ' + sp : ''; }); }
const out = (id, t) => document.getElementById(id).textContent = t, mbps = (b, ms) => (b * 8 / 1e6 / (ms / 1000)).toFixed(1);
async function speed(n) { out('s1', 'testing…'); const t = performance.now(); try { const r = await fetch('?speed=' + n + '&t=' + Date.now(), {cache: 'no-store'}); const b = (await r.arrayBuffer()).byteLength; const ms = performance.now() - t; out('s1', n + ' MB in ' + (ms / 1000).toFixed(1) + ' s = ' + mbps(b, ms) + ' Mbit/s' + '\nFiles whose Mbit/s (table below) is red need MORE than 70% of this speed: they stall on this connection however they are encoded. Re-encode them smaller (convert.php) or get a faster Wi-Fi.'); mark(+mbps(b, ms)); } catch (e) { out('s1', 'failed: ' + e); } }
async function rng() { const u = document.getElementById('vsel').value; out('s2', 'testing…'); try { let t = performance.now(); const r = await fetch(u, {headers: {Range: 'bytes=0-4194303'}, cache: 'no-store'}); const b = (await r.arrayBuffer()).byteLength, ms = performance.now() - t;
  const cr = r.headers.get('Content-Range') || '(none)', ar = r.headers.get('Accept-Ranges') || '(none)', ce = r.headers.get('Content-Encoding') || '(none)';
  out('s2', 'status ' + r.status + (r.status === 206 ? '  OK: Range works' : '  PROBLEM: server ignored Range') + '\nreceived ' + (b / 1048576).toFixed(1) + ' MB in ' + (ms / 1000).toFixed(1) + ' s = ' + mbps(b, ms) + ' Mbit/s\nContent-Range: ' + cr + '   Accept-Ranges: ' + ar + '   Content-Encoding: ' + ce + (ce !== '(none)' ? '\nPROBLEM: the file is compressed on the fly - Range/length break. Add the .htaccess from Video/tools/videos.htaccess.txt' : '')); } catch (e) { out('s2', 'failed: ' + e); } }
</script></body></html>
