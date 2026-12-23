<?php
// Favorites and recently read chapters
error_reporting(0); ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
require __DIR__.'/../lib/fs.php';
$a = $_GET['a'] ?? 'get'; $post = $_SERVER['REQUEST_METHOD'] === 'POST'; $st = st_load();
$rel = trim(str_replace('\\', '/', $_POST['path'] ?? $_GET['path'] ?? ''), '/');
$out = fn($d) => print(json_encode($d, JSON_INVALID_UTF8_SUBSTITUTE | JSON_UNESCAPED_UNICODE));
if ($a === 'recent') {   // the hub home only needs the newest few: no clean-up, no favourites, and only these few folders are checked
    $live = mlive(); $n = max(1, min(24, (int)($_GET['limit'] ?? 3))); $rec = [];
    foreach ($st['recent'] as $p) { if (!$live || mexists($p)) { $rec[] = (string)$p; if (count($rec) >= $n) break; } }
    echo json_encode(['recent' => $rec]); exit;
}
if ($a === 'get') {   // also forgets folders that were deleted or moved
    $live = mlive();   // library drive offline / unmounted (empty mount point): keep everything, forget nothing
    if ($live && !empty($st['trash']) && is_array($st['trash'])) {   // a folder moved back out of ( for delete ): its favorite comes back
        $back = []; foreach ($st['trash'] as $p => $f) if (mexists($p)) $back[(string)$p] = $f;
        if ($back) { $lk = mlock(); $st = st_load(); foreach ($back as $p => $f) { $st['favs'][$p] = $f; unset($st['trash'][$p]); } st_save($st); flock($lk, LOCK_UN); fclose($lk); }
    }
    $gone = []; $favs = []; $rec = [];
    foreach ($st['favs'] as $p => $f) { if ($live && !mexists($p)) { $gone[] = (string)$p; continue; } $favs[] = ['p' => (string)$p, 's' => (string)($f['s'] ?? ''), 't' => (int)($f['t'] ?? 0)]; }
    foreach ($st['recent'] as $p) { if (!$live || mexists($p)) $rec[] = $p; else $gone[] = $p; }
    if ($gone) {   // forget deleted / moved folders (re-read under the lock, so a favorite clicked at the same moment is not lost)
        $lk = mlock(); $st = st_load();
        foreach ($gone as $p) unset($st['favs'][$p]);
        $st['recent'] = array_values(array_diff($st['recent'], $gone)); st_save($st);
    }
    usort($favs, fn($x, $y) => strnatcasecmp($x['p'], $y['p']));
    $out(['favs' => $favs, 'recent' => $rec]); exit;
}
if ($a === 'info') {
    $m = mtags_load(); $ma = mart_load(); $man = $m[$rel] ?? []; $dw = []; $art = (string)($ma[$rel] ?? ''); $ad = false;
    try { require_once __DIR__.'/../lib/mdict.php'; mdict_prepare(''); $o = mdict_one($rel); foreach ($o['tags'] as $tag => $why) { if (!in_array($tag, $man, true)) $man[] = $tag; $dw[$tag] = $why; } if ($art === '' && $o['artist']) { $art = $o['artist'][0]; $ad = true; } } catch (Throwable $e) {}
    $out(['manual' => $man, 'dict' => (object)$dw, 'fav' => $st['favs'][$rel] ?? null, 'artist' => $art, 'artist_dict' => $ad]); exit;
}
if ($a === 'fav' && $post) {
    $rel = (string)crel($rel); if ($rel === '') { $out(['error' => 'Folder not found']); exit; }
    $lk = mlock(); $st = st_load();   // read-modify-write under the lock
    if (($_POST['on'] ?? '0') === '1') $st['favs'][$rel] = ['s' => mb_substr(trim($_POST['status'] ?? ''), 0, 40), 't' => $st['favs'][$rel]['t'] ?? time()];
    else unset($st['favs'][$rel]);
    st_save($st); $out(['ok' => 1]); exit;
}
if ($a === 'seen' && $post) {   // last 24 chapters you opened, newest first (also counted for the hub dashboard)
    if (($c0 = crel($rel)) !== null && $c0 !== '') { require_once __DIR__.'/../../Shared/statslib.php'; $day = date('Y-m-d'); $ser = strpos($c0, '/') !== false ? dirname($c0) : $c0; stats_update(function (&$d) use ($day, $ser) { $d['days'][$day]['mc'] = ($d['days'][$day]['mc'] ?? 0) + 1; $m = &$d['man'][$ser]; $m['n'] = ($m['n'] ?? 0) + 1; $m['t'] = time(); }); }
    if (($c = crel($rel)) !== null) { $lk = mlock(); $st = st_load(); $r = array_values(array_filter($st['recent'], fn($p) => $p !== $c)); array_unshift($r, $c); $st['recent'] = array_slice($r, 0, 24); st_save($st); }
    $out(['ok' => 1]); exit;
}
$out(['error' => 'Unknown action']);
