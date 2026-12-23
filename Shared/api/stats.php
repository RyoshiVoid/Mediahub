<?php
require_once __DIR__.'/../authlib.php'; au_gate_json();   // PIN lock
// Numbers for the hub dashboard (read only): watch time, most watched, library make-up, manga activity. Every part is optional: if something is missing the part is simply left out.
error_reporting(0); ini_set('display_errors', '0'); header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
require_once __DIR__ . '/../statslib.php'; require_once __DIR__ . '/../cachelib.php';
$__sig = 'v2'.hc_sig(['library.db', 'library.db-wal', sess_rel('stats.json'), sess_rel('vstate.json'), sess_rel('mstate.json'), sess_rel('vmarks.json'), sess_rel('mmarks.json'), sess_rel('user.db'), sess_rel('user.db-wal')]).date('Y-m-d');   // the numbers only change when one of these files does
if (!isset($_GET['refresh']) && ($__c = hc_get('stats'.sess_tag(), 600, $__sig)) !== null) { echo $__c; exit; }
$root = dirname(__DIR__, 2); $st = $root . '/storage'; $d = stats_load(); $out = [];
$today = date('Y-m-d'); $dayN = fn($i) => date('Y-m-d', strtotime("-$i day"));
// ---- days: the last 14 days for the chart + totals
$chart = []; for ($i = 13; $i >= 0; $i--) { $k = $dayN($i); $chart[] = ['d' => $k, 'w' => date('D', strtotime($k)), 'vs' => (int)($d['days'][$k]['vs'] ?? 0), 'mc' => (int)($d['days'][$k]['mc'] ?? 0)]; }
$sum = function ($n, $f) use ($d, $dayN) { $t = 0; for ($i = 0; $i < $n; $i++) $t += (int)($d['days'][$dayN($i)][$f] ?? 0); return $t; };
$streak = 0; for ($i = ((int)($d['days'][$today]['vs'] ?? 0) >= 60 || (int)($d['days'][$today]['mc'] ?? 0) > 0) ? 0 : 1; $i < 800; $i++) { $e = $d['days'][$dayN($i)] ?? null; if ($e && ((int)($e['vs'] ?? 0) >= 60 || (int)($e['mc'] ?? 0) > 0)) $streak++; else break; }
$allVs = 0; $allMc = 0; foreach ($d['days'] as $e) { $allVs += (int)($e['vs'] ?? 0); $allMc += (int)($e['mc'] ?? 0); }
$best = ['d' => null, 's' => 0]; foreach ($d['days'] as $k => $e) if ((int)($e['vs'] ?? 0) > $best['s']) $best = ['d' => $k, 's' => (int)$e['vs']];
$out['watch'] = ['chart' => $chart, 'today' => $sum(1, 'vs'), 'week' => $sum(7, 'vs'), 'month' => $sum(30, 'vs'), 'all' => $allVs, 'plays_week' => $sum(7, 'vn'), 'streak' => $streak, 'best' => $best, 'since' => $d['days'] ? array_key_last($d['days']) : null];
// ---- video library
$v = ['count' => null];
if (pdo_sqlite_ready() && is_file($st . '/library.db')) {
    try {
        $db = new PDO('sqlite:' . $st . '/library.db', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 2]);
        $rows = $db->query('SELECT id,path,size,COALESCE(dur,0) dur,COALESCE(h,0) h,pr FROM videos')->fetchAll(PDO::FETCH_ASSOC);
        $res = ['4K' => 0, '1080p' => 0, '720p' => 0, 'SD' => 0, 'unread' => 0]; $ext = []; $bytes = 0; $dur = 0; $read = 0;
        foreach ($rows as $r) { $bytes += (int)$r['size']; $dur += (float)$r['dur']; $e = strtolower(pathinfo($r['path'], PATHINFO_EXTENSION)); $ext[$e] = ($ext[$e] ?? 0) + 1;
            if ((int)$r['h'] <= 0) $res['unread']++; else { $read++; $h = (int)$r['h']; $res[$h >= 1900 ? '4K' : ($h >= 1000 ? '1080p' : ($h >= 700 ? '720p' : 'SD'))]++; } }
        arsort($ext); $v = ['count' => count($rows), 'bytes' => $bytes, 'dur' => (int)$dur, 'read' => $read, 'res' => $res, 'ext' => array_slice($ext, 0, 6, true), 'favs' => sess_fav_count($db)];
        $v['avg_dur'] = $read ? (int)($dur / max(1, $read)) : 0;
        // most watched
        $top = []; $vid = $d['vid']; uasort($vid, fn($a, $b) => ($b['s'] ?? 0) <=> ($a['s'] ?? 0));
        $byId = []; foreach ($rows as $r) $byId[(int)$r['id']] = $r;
        foreach ($vid as $id => $e) { if (!isset($byId[(int)$id]) || ($e['s'] ?? 0) < 30) continue; $p = $byId[(int)$id]['path']; $top[] = ['id' => (int)$id, 'name' => pathinfo($p, PATHINFO_FILENAME), 's' => (int)$e['s'], 'n' => (int)($e['n'] ?? 0), 'thumb' => 'Video/thumb.php?id=' . (int)$id]; if (count($top) >= 6) break; }
        $v['top'] = $top; $v['watched_videos'] = count(array_filter($vid, fn($e, $id) => isset($byId[(int)$id]) && ($e['s'] ?? 0) >= 30, ARRAY_FILTER_USE_BOTH));
        $vs = is_file(sess_file('vstate.json')) ? json_decode((string)file_get_contents(sess_file('vstate.json')), true) : null; $cont = 0;
        if (is_array($vs)) foreach ((array)($vs['pos'] ?? []) as $id => $e) if (empty($e['x']) && ($e['t'] ?? 0) > 10 && ($e['t'] ?? 0) < ($e['d'] ?? 0) - 20 && isset($byId[(int)$id])) $cont++;
        $v['to_continue'] = $cont;
    } catch (Throwable $e) {}
}
$out['video'] = $v;
// ---- bookmarks (counts + the 5 newest, from both sections)
$bm = ['video' => 0, 'manga' => 0, 'latest' => []]; $lat = [];
$vm = is_file(sess_file('vmarks.json')) ? json_decode((string)file_get_contents(sess_file('vmarks.json')), true) : null;
if (is_array($vm['m'] ?? null)) foreach ($vm['m'] as $id => $arr) { if (!isset($byId[(int)$id]) || !is_array($arr)) continue; foreach ($arr as $x) if (is_array($x)) { $bm['video']++; $lat[] = ['s' => 'video', 'u' => (int)($x['u'] ?? 0), 'name' => pathinfo($byId[(int)$id]['path'], PATHINFO_FILENAME), 'at' => (float)($x['t'] ?? 0), 'n' => (string)($x['n'] ?? '')]; } }
$mm = is_file(sess_file('mmarks.json')) ? json_decode((string)file_get_contents(sess_file('mmarks.json')), true) : null;
if (is_array($mm['m'] ?? null)) foreach ($mm['m'] as $path => $arr) { if (!is_array($arr)) continue; foreach ($arr as $x) if (is_array($x)) { $bm['manga']++; $lat[] = ['s' => 'manga', 'u' => (int)($x['u'] ?? 0), 'name' => basename((string)$path), 'at' => (int)($x['p'] ?? 0) + 1, 'n' => (string)($x['n'] ?? '')]; } }
usort($lat, fn($a, $b) => $b['u'] <=> $a['u']); $bm['latest'] = array_slice($lat, 0, 5); $out['bookmarks'] = $bm;
// ---- manga
$m = ['folders' => null]; $mr = $st . '/manga';
if (is_dir($mr)) { $n = 0; foreach (@scandir($mr) ?: [] as $e) if ($e !== '.' && $e !== '..' && $e[0] !== '.' && is_dir($mr . '/' . $e)) $n++; $m['folders'] = $n; }
$sj = is_file(sess_file('mstate.json')) ? json_decode((string)file_get_contents(sess_file('mstate.json')), true) : null; if (is_array($sj)) { $m['favs'] = count($sj['favs'] ?? []); $m['recent'] = count($sj['recent'] ?? []); }
$man = $d['man']; uasort($man, fn($a, $b) => ($b['n'] ?? 0) <=> ($a['n'] ?? 0)); $topm = [];
foreach ($man as $p => $e) { $topm[] = ['p' => (string)$p, 'name' => basename((string)$p), 'n' => (int)$e['n'], 'cover' => 'Manga/api/cover.php?path=' . rawurlencode((string)$p)]; if (count($topm) >= 6) break; }
$mstreak = 0; for ($i = ((int)($d['days'][$today]['mc'] ?? 0) > 0) ? 0 : 1; $i < 800; $i++) { if ((int)($d['days'][$dayN($i)]['mc'] ?? 0) > 0) $mstreak++; else break; }   // days in a row with at least one chapter read
$mbest = ['d' => null, 'n' => 0]; foreach ($d['days'] as $k => $e) if ((int)($e['mc'] ?? 0) > $mbest['n']) $mbest = ['d' => $k, 'n' => (int)$e['mc']];
$m['chapters_today'] = $sum(1, 'mc'); $m['streak'] = $mstreak; $m['best'] = $mbest;
$m['chapters_week'] = $sum(7, 'mc'); $m['chapters_month'] = $sum(30, 'mc'); $m['chapters_all'] = $allMc; $m['top'] = $topm;
$out['manga'] = $m;
$__j = json_encode($out, JSON_INVALID_UTF8_SUBSTITUTE | JSON_UNESCAPED_UNICODE); if ($__j !== false) hc_put('stats'.sess_tag(), $__sig, $__j); echo $__j;
