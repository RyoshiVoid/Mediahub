<?php
require_once __DIR__.'/../authlib.php'; au_gate_json();   // PIN lock
// Settings shared by every device that uses this server (storage/settings-sync.json). One entry per setting: {"v": value, "u": ms} or {"x": 1, "u": ms} (= removed).
// POST body (JSON): {"now": <client clock ms>, "items": [{"k": key, "v": value, "u": ms} | {"k": key, "x": 1, "u": ms}]}. The newest entry per key wins; the whole list comes back as ages (a), so a device whose clock is off cannot win by mistake.
// KEEP THE LIST BELOW IN STEP WITH Shared/js/sync.js. Left out on purpose: volume (vvol), watch / read positions (own sync), caches, "last place" bookmarks.
header('Content-Type: application/json; charset=utf-8');
$allow = '/^(hub:v1|vt|manga_theme|hubfx|vrem|vspd|vrep|vshuf|vauto|vwide|vcc|vfon|ms_goff|ms_next|ms_nextn|ms_scale|ms_size|ms_spd)$/';
$dir = realpath(__DIR__.'/../../storage') ?: __DIR__.'/../../storage'; $file = sess_file('settings-sync.json');   // per session
$in = json_decode((string)file_get_contents('php://input'), true); if (!is_array($in)) $in = [];
$now = (int)(microtime(true) * 1000); $skew = $now - (int)($in['now'] ?? $now);
$lk = @fopen($dir.'/.slock', 'c'); if ($lk) flock($lk, LOCK_EX);
$d = is_file($file) ? json_decode((string)file_get_contents($file), true) : null; $s = is_array($d['s'] ?? null) ? $d['s'] : []; $dirty = false;
foreach (array_slice(array_values(array_filter((array)($in['items'] ?? []), 'is_array')), 0, 60) as $it) {
    $k = (string)($it['k'] ?? ''); if (!preg_match($allow, $k)) continue;
    $u = max(1, min($now, (int)($it['u'] ?? 0) + $skew)); if (isset($s[$k]) && (int)$s[$k]['u'] >= $u) continue;
    if (!empty($it['x'])) $s[$k] = ['x' => 1, 'u' => $u];
    else { $v = $it['v'] ?? null; if (!is_string($v) || strlen($v) > 40000) continue; $s[$k] = ['v' => $v, 'u' => $u]; }
    $dirty = true;
}
foreach ($s as $k => $e) if (!preg_match($allow, (string)$k) || (!empty($e['x']) && $now - (int)$e['u'] > 30 * 86400000)) { unset($s[$k]); $dirty = true; }   // old removals are forgotten after 30 days
if ($dirty) { $t = $file.'.'.getmypid().'.tmp'; if (@file_put_contents($t, json_encode(['s' => $s], JSON_UNESCAPED_UNICODE)) !== false) @rename($t, $file); else @file_put_contents($file, json_encode(['s' => $s], JSON_UNESCAPED_UNICODE), LOCK_EX); }
if ($lk) { flock($lk, LOCK_UN); fclose($lk); }
$out = []; foreach ($s as $k => $e) $out[$k] = !empty($e['x']) ? ['x' => 1, 'a' => $now - (int)$e['u']] : ['v' => $e['v'], 'a' => $now - (int)$e['u']];
echo json_encode(['items' => $out ?: new stdClass], JSON_UNESCAPED_UNICODE);
