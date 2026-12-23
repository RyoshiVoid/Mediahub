<?php
// ONE-FILE BACKUP of everything you built up (not the videos / manga themselves, not the accounts):
//   ?a=export  -> a download: settings, tags, favourites, tag types, collections, bookmarks, positions, stats ...
//   POST a=import (form field "data" = the file) -> puts it back. A safety copy of the current state goes to storage/backups/ first.
// Things the app keys by video id (positions, bookmarks, stats) are saved by file PATH, so a backup also works after library.db was rebuilt or on another computer.
error_reporting(0); ini_set('display_errors', '0');
require_once __DIR__ . '/../authlib.php'; au_gate_json();
if (!sess_is_owner()) au_json(403, ['error' => 'Only the first session can make or restore backups']);   // they cover the owner's files
$st = dirname(__DIR__, 2) . '/storage';
const BK_PLAIN = ['settings-sync.json', 'collections.json', 'mstate.json', 'mtags.json', 'mnames.json', 'mmarks.json', 'mtagtypes.json', 'vtagtypes.json', 'tagkinds.json', 'tags.json', 'favs.json'];
// vsegments.json (intro / ending times) is keyed by video id like the bookmarks: saved by path, merged on restore
const BK_BYID = ['vstate.json', 'vmarks.json', 'stats.json'];
function bk_read($f) { $d = is_file($f) ? json_decode((string)file_get_contents($f), true) : null; return is_array($d) ? $d : null; }
function bk_write($f, $d) { $t = $f . '.' . getmypid() . '.tmp'; if (@file_put_contents($t, json_encode($d, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE)) === false) return false; return @rename($t, $f) || @file_put_contents($f, json_encode($d, JSON_UNESCAPED_UNICODE), LOCK_EX) !== false; }
$db = null; $paths = []; $ids = [];   // id <-> path of the Video library (when there is one)
if (pdo_sqlite_ready() && is_file($st . '/library.db')) { try { require_once dirname(__DIR__, 2) . '/Video/lib/db.php'; foreach ($db->query('SELECT id,path FROM videos')->fetchAll(PDO::FETCH_NUM) as [$i, $p]) { $paths[(int)$i] = $p; $ids[$p] = (int)$i; } } catch (Throwable $e) { $db = null; } }
function bk_build($st, $paths) {
    $files = []; foreach (BK_PLAIN as $n) if (($d = bk_read("$st/$n")) !== null) $files[$n] = $d;
    $v = bk_read("$st/vstate.json"); if ($v && $paths) { $o = []; foreach ((array)($v['pos'] ?? []) as $id => $e) if (isset($paths[(int)$id])) $o[$paths[(int)$id]] = $e; $files['vstate.json'] = ['pos' => $o]; }
    $m = bk_read("$st/vmarks.json"); if ($m && $paths) { $o = []; foreach ((array)($m['m'] ?? []) as $id => $e) if (isset($paths[(int)$id])) $o[$paths[(int)$id]] = $e; $files['vmarks.json'] = ['m' => $o]; }
    $g = bk_read("$st/vsegments.json"); if ($g && $paths) { $o = []; foreach ((array)($g['s'] ?? []) as $id => $e) if (isset($paths[(int)$id]) && $e) $o[$paths[(int)$id]] = $e; $files['vsegments.json'] = ['s' => $o]; }
    $s = bk_read("$st/stats.json"); if ($s) { if ($paths) { $o = []; foreach ((array)($s['vid'] ?? []) as $id => $e) if (isset($paths[(int)$id])) $o[$paths[(int)$id]] = $e; $s['vid'] = $o; } else $s['vid'] = []; $files['stats.json'] = $s; }
    return ['app' => 'media-hub-backup', 'v' => 1, 'created' => date('c'), 'files' => $files];
}
$a = (string)($_GET['a'] ?? '');
if ($a === 'export') {
    $b = bk_build($st, $paths); $j = json_encode($b, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_PRETTY_PRINT);
    header('Content-Type: application/json; charset=utf-8'); header('Content-Disposition: attachment; filename="media-hub-backup-' . date('Y-m-d') . '.json"'); header('Cache-Control: no-store'); echo $j; exit;
}
if ($a === 'import' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    au_confirm();
    $b = json_decode((string)($_POST['data'] ?? ''), true);
    if (!is_array($b) || ($b['app'] ?? '') !== 'media-hub-backup' || (int)($b['v'] ?? 0) !== 1 || !is_array($b['files'] ?? null)) au_json(400, ['error' => 'This is not a backup file of this app']);
    @mkdir("$st/backups", 0777, true); $safe = "$st/backups/before-restore-" . date('Ymd-His') . '.json'; bk_write($safe, bk_build($st, $paths));
    $old = glob("$st/backups/before-restore-*.json") ?: []; sort($old); foreach (array_slice($old, 0, max(0, count($old) - 5)) as $f) @unlink($f);   // keep the last 5 safety copies
    $done = []; $skipped = []; $F = $b['files'];
    foreach (BK_PLAIN as $n) if (is_array($F[$n] ?? null)) { if (bk_write("$st/$n", $F[$n])) $done[] = $n; else $skipped[] = $n; }
    // by path -> by id of THIS library; merged with what is there now: the newer entry wins / marks are added
    $mapped = ['pos' => 0, 'marks' => 0, 'stats' => 0];
    if ($ids && is_array($F['vstate.json']['pos'] ?? null)) { $cur = bk_read("$st/vstate.json") ?? []; $pos = is_array($cur['pos'] ?? null) ? $cur['pos'] : [];
        foreach ($F['vstate.json']['pos'] as $p => $e) if (isset($ids[$p]) && is_array($e)) { $id = $ids[$p]; if (!isset($pos[$id]) || (int)($pos[$id]['u'] ?? 0) < (int)($e['u'] ?? 0)) { $pos[$id] = $e; $mapped['pos']++; } }
        bk_write("$st/vstate.json", ['pos' => $pos]); $done[] = 'vstate.json'; }
    if ($ids && is_array($F['vmarks.json']['m'] ?? null)) { $cur = bk_read("$st/vmarks.json") ?? []; $mm = is_array($cur['m'] ?? null) ? $cur['m'] : [];
        foreach ($F['vmarks.json']['m'] as $p => $list) if (isset($ids[$p]) && is_array($list)) { $id = $ids[$p]; $have = []; foreach ((array)($mm[$id] ?? []) as $x) if (isset($x['i'])) $have[$x['i']] = 1;
            foreach ($list as $x) if (is_array($x) && isset($x['i']) && !isset($have[$x['i']])) { $mm[$id][] = $x; $mapped['marks']++; } }
        bk_write("$st/vmarks.json", ['m' => $mm]); $done[] = 'vmarks.json'; }
    if ($ids && is_array($F['vsegments.json']['s'] ?? null)) { $cur = bk_read("$st/vsegments.json") ?? []; $sg = is_array($cur['s'] ?? null) ? $cur['s'] : [];
        foreach ($F['vsegments.json']['s'] as $p => $list) if (isset($ids[$p]) && is_array($list) && empty($sg[$ids[$p]])) $sg[$ids[$p]] = $list;
        bk_write("$st/vsegments.json", ['s' => $sg ?: new stdClass]); $done[] = 'vsegments.json'; }
    if (is_array($F['stats.json'] ?? null)) { $cur = bk_read("$st/stats.json") ?? ['days' => [], 'vid' => [], 'man' => []]; $s = $F['stats.json'];
        foreach ((array)($s['days'] ?? []) as $d => $e) foreach ((array)$e as $k => $n) $cur['days'][$d][$k] = max((int)($cur['days'][$d][$k] ?? 0), (int)$n);
        foreach ((array)($s['vid'] ?? []) as $p => $e) if (isset($ids[$p]) && is_array($e)) foreach ($e as $k => $n) $cur['vid'][$ids[$p]][$k] = max((int)($cur['vid'][$ids[$p]][$k] ?? 0), (int)$n);
        foreach ((array)($s['man'] ?? []) as $p => $e) if (is_array($e)) foreach ($e as $k => $n) $cur['man'][$p][$k] = max((int)($cur['man'][$p][$k] ?? 0), (int)$n);
        bk_write("$st/stats.json", $cur); $mapped['stats'] = count((array)($s['days'] ?? [])); $done[] = 'stats.json'; }
    // the Video database: tags / favourites / tag types come back for the files that exist now (added, nothing is removed)
    $dbn = 0;
    if ($db) { try {
        $bk = bk_read("$st/tags.json") ?? []; $fb = bk_read("$st/favs.json") ?? [];
        $tg = $db->prepare('INSERT OR IGNORE INTO tags(video_id,tag,lvl) VALUES(?,?,?)'); $fv = $db->prepare('INSERT OR IGNORE INTO favs VALUES(?,?,?)');
        $db->beginTransaction(); foreach ($ids as $p => $id) { if (isset($bk[$p]) || isset($fb[$p])) { video_meta($id, $p, $bk, $fb, $tg, $fv); $dbn++; } }
        $ik = $db->prepare('INSERT OR REPLACE INTO tagkind VALUES(?,?)');
        foreach ((bk_read("$st/tagkinds.json") ?? []) as $kt => $kk) if (in_array($kk, ['top', 'cat', 'char', 'tag'], true) || preg_match('/^u[0-9a-f]{6}$/', (string)$kk)) $ik->execute([(string)$kt, $kk]);
        bump($db); $db->commit(); rules_sync($db, true); backup($db); kinds_backup($db);
    } catch (Throwable $e) { try { if ($db->inTransaction()) $db->rollBack(); } catch (Throwable $x) {} $skipped[] = 'video database (' . $e->getMessage() . ')'; } }
    echo json_encode(['ok' => 1, 'restored' => $done, 'skipped' => $skipped, 'videos_touched' => $dbn, 'mapped' => $mapped, 'safety_copy' => basename($safe), 'created' => (string)($b['created'] ?? '')]); exit;
}
au_json(400, ['error' => 'Unknown action']);
