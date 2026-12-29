<?php
// Sort the folders / galleries of an inbox folder into  <category>/<Franchise>/<Character>/  (what the name dictionary points to). Nothing moves without a preview and a click, every batch can be undone.
// Everything that follows a folder by its PATH is rewritten when it moves: tags, artists, favourites + recent (every session), cover cache, and the ids in manga.db keep their rows.
require_once __DIR__.'/mdict.php'; require_once __DIR__.'/../../Shared/sorter.php';
function msort_inbox() { return trim((string)dict_set('sort_inbox_manga', ''), '/'); }
function msort_plan() {
    $inbox = msort_inbox(); $out = ['inbox' => $inbox, 'rows' => [], 'skipped' => [], 'nothing' => 0];
    if ($inbox === '') { $out['error'] = 'Choose the manga folder to sort first (for example your nhentai category).'; return $out; }
    $root = mroot(); if (!safeDir($inbox) || !is_dir("$root/$inbox")) { $out['error'] = 'That folder does not exist in the manga library.'; return $out; }
    $db = mdb(); if (!(int)$db->query('SELECT COUNT(*) FROM nodes')->fetchColumn()) mdb_scan(); elseif (!mdb_fresh($inbox)) mdb_scan_changed($inbox);
    $q = $db->prepare("SELECT kind FROM nodes WHERE path=?"); $q->execute([$inbox]); if ($q->fetchColumn() === 'series') { $out['error'] = 'That folder is a series (its folders are chapters). Pick a category or a plain folder of galleries.'; return $out; }
    $cat = explode('/', $inbox)[0]; $idxE = dict_index('manga');
    $q = $db->prepare("SELECT id,path,kind FROM nodes WHERE kind IN ('chapter','series') AND path LIKE ? ESCAPE '!' ORDER BY path"); $q->execute([str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $inbox).'/%']);
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $n) {
        if (dirname($n['path']) !== $inbox) continue; $name = basename($n['path']);
        $m = dict_match(mdict_sources($name), $idxE);   // only the item's own name counts: the inbox / category name must not decide
        if ($m['ambiguous']) { $out['skipped'][] = ['path' => $n['path'], 'why' => 'undecided: “'.$m['ambiguous'][0]['alias'].'” could be '.count($m['ambiguous'][0]['options']).' different things']; continue; }
        $f = $m['folder']; if (empty($f['path'])) { if (($f['reason'] ?? '') === 'nothing found') $out['nothing']++; else $out['skipped'][] = ['path' => $n['path'], 'why' => (string)$f['reason']]; continue; }
        $to = sort_clean_path($f['path']); if ($to === '') { $out['nothing']++; continue; } $to = sort_match_case($root, !empty($f['cat']) ? $to : $cat.'/'.$to);   // a dictionary category (r34 / Genshin Impact / Raiden) is the top folder itself; without one the item stays in its own category
        if ($to === $inbox) continue; $newRel = $to.'/'.$name;
        if (file_exists("$root/$newRel")) { $out['skipped'][] = ['path' => $n['path'], 'why' => 'a folder with that name is already in “'.$to.'”']; continue; }
        $out['rows'][] = ['id' => (int)$n['id'], 'from' => $n['path'], 'to' => $newRel, 'reason' => $f['reason'], 'tags' => array_column($m['tags'], 'tag')];
    }
    return $out;
}
function msort_remap($old, $new) { msort_remap_many([$old => $new]); }   // everything keyed by the path follows the move
function msort_remap_many(array $pairs) {   // old path => new path, for MANY moves in ONE pass: the tag / artist / state files are read and written once, not once per move (that was the slow part of big sorts)
    if (!$pairs) return;
    $mv = function ($p) use ($pairs) {
        if (isset($pairs[$p])) return $pairs[$p];
        $seg = explode('/', (string)$p); for ($k = count($seg) - 1; $k >= 1; $k--) { $pre = implode('/', array_slice($seg, 0, $k)); if (isset($pairs[$pre])) return $pairs[$pre].substr($p, strlen($pre)); }
        return $p;
    };
    $lk = mlock(); $m = mtags_load(); $m2 = []; foreach ($m as $p => $t) $m2[$mv($p)] = $t; if ($m2 !== $m) mtags_save($m2);
    $a = mart_load(); $a2 = []; foreach ($a as $p => $t) $a2[$mv($p)] = $t; if ($a2 !== $a) mart_save($a2);
    $files = array_merge([sroot().'/mstate.json'], glob(sroot().'/s/*/mstate.json') ?: []);   // favourites + recent of EVERY session
    foreach ($files as $f) { if (!is_file($f)) continue; $d = json_decode((string)file_get_contents($f), true); if (!is_array($d)) continue; $c = $d;
        if (!empty($d['favs']) && is_array($d['favs'])) { $nf = []; foreach ($d['favs'] as $p => $v) $nf[$mv($p)] = $v; $d['favs'] = $nf; }
        if (!empty($d['recent']) && is_array($d['recent'])) $d['recent'] = array_map($mv, $d['recent']);
        if ($d !== $c) matomic($f, json_encode($d, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE)); }
    $cd = sroot().'/mthumbs/'; foreach ($pairs as $old => $new) foreach (['.jpg', '.webp'] as $e) if (is_file($cd.md5($old).$e)) @rename($cd.md5($old).$e, $cd.md5($new).$e);
    $db = mdb(); $db->beginTransaction();
    try {   // the folder itself, and everything below it (a range on the unique path index: "old/" .. "old0"), no LIKE scan per move
        $ex = $db->prepare('UPDATE nodes SET path = ? WHERE path = ?'); $ch = $db->prepare('UPDATE nodes SET path = ? || substr(path, ?) WHERE path >= ? AND path < ?');
        foreach ($pairs as $old => $new) { $ex->execute([$new, $old]); $ch->execute([$new, strlen($old) + 1, $old.'/', $old.'0']); }
        $db->commit();
    } catch (Throwable $e) { if ($db->inTransaction()) $db->rollBack(); throw $e; }
}
function msort_pending($add = null, $flush = false) {   // moves done on disk whose tags / favourites are not renamed yet: flushed every 500 moves, at the end, and when the script dies (time limit)
    static $pend = [], $reg = false;
    if ($add) { $pend[$add[0]] = $add[1]; if (!$reg) { $reg = true; register_shutdown_function(function () { msort_pending(null, true); }); } }
    if ($pend && ($flush || count($pend) >= 500)) { $p = $pend; $pend = []; try { msort_remap_many($p); } catch (Throwable $e) { error_log('msort remap: '.$e->getMessage()); } }
}
function msort_move($old, $new, $defer = false) {   // '' = done, otherwise why not. $defer = the caller renames tags / favourites / ids afterwards in one go (msort_pending)
    $root = mroot(); $src = "$root/$old"; $dst = "$root/$new";
    if (!file_exists($src)) return 'it is not there any more'; if (file_exists($dst)) return 'something with that name is already there';
    $dd = dirname($dst); if (!is_dir($dd) && !@mkdir($dd, 0777, true)) return 'the folder could not be created';
    $done = false; for ($i = 0; $i < 12 && !$done; $i++) { $done = @rename($src, $dst); if (!$done) { clearstatcache(); usleep(300000); } }
    if (!$done) return 'Windows says the folder is still in use. Close the reader or any open pictures from it and try again.';
    if ($defer) msort_pending([$old, $new]); else msort_remap($old, $new);
    return '';
}
function msort_run(?array $ids) {   // $ids = null: everything in the plan ("Move all")
    $plan = msort_plan(); if (!empty($plan['error'])) return ['moved' => 0, 'failed' => [['path' => '', 'why' => $plan['error']]], 'batch' => null];
    $want = $ids === null ? null : array_flip($ids); $moves = []; $made = []; $fail = []; $root = mroot();
    foreach ($plan['rows'] as $r) {
        if ($want !== null && !isset($want[$r['id']])) continue; $mk = sort_made_dirs($root, dirname($r['to']));
        $err = msort_move($r['from'], $r['to'], true); if ($err === '') { $moves[] = ['id' => $r['id'], 'from' => $r['from'], 'to' => $r['to']]; $made = array_merge($made, $mk); } else $fail[] = ['path' => $r['from'], 'why' => $err];
    }
    msort_pending(null, true);   // everything that is keyed by a path follows the moves (once)
    return ['moved' => count($moves), 'failed' => $fail, 'batch' => $moves ? sort_batch_add('manga', $moves, array_values(array_unique($made))) : null];
}
function msort_undo($batchId) {
    $all = sort_log(); $root = mroot(); $db = mdb();
    foreach ($all as $i => $b) {
        if ($b['id'] !== $batchId || $b['src'] !== 'manga' || !empty($b['undone'])) continue; $res = ['restored' => 0, 'failed' => []];
        foreach (array_reverse($b['moves']) as $m) {
            $q = $db->prepare('SELECT path FROM nodes WHERE id=?'); $q->execute([$m['id']]); $now = $q->fetchColumn();
            if ($now !== $m['to']) { $res['failed'][] = ['path' => $m['to'], 'why' => 'it was moved or renamed since']; continue; }
            $err = msort_move($m['to'], $m['from'], true); if ($err === '') $res['restored']++; else $res['failed'][] = ['path' => $m['to'], 'why' => $err];
        }
        msort_pending(null, true);
        foreach (array_reverse($b['made'] ?? []) as $d) @rmdir("$root/$d");   // only folders this sort created, and only when empty again
        $all[$i]['undone'] = true; sort_log_save($all); return $res;
    }
    return ['restored' => 0, 'failed' => [['path' => '', 'why' => 'That batch was not found or is already undone']]];
}
