<?php
// The one recycle bin for the whole hub. "Delete" in Video and in Manga only MOVES things here (Video/api.php, Manga/api/delete.php),
// and this file is the only place that can put them back or erase them for good.
//   GET  a=list      section + path. Top level: every deleted item (newest first, with where it came from: Shared/binlib.php)
//                    plus folders left by older versions; inside a folder: what it holds.
//   POST a=restore | a=purge   section + path, or paths = JSON list (a selection): results per item, one failure never stops the rest
//   POST a=empty     section + path ("" = the whole bin of that section)
// Every path is resolved through rb_path() first, so nothing outside the bin folder can ever be reached.
error_reporting(E_ALL & ~E_NOTICE & ~E_DEPRECATED); ini_set('display_errors', '0');
require_once __DIR__.'/../Manga/lib/fs.php';   // natList(), safeDir(), st_load()/st_save(), mtags_*(), TRASH; logs to storage/error.log
require_once __DIR__.'/binlib.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
$ST = dirname(__DIR__).'/storage';

// key => [label, icon, where the deleted items sit (under storage/), where they belong again]
$SRC = [
    'videos' => ['Video', 'film', 'recycle bin/videos', 'videos'],
    'manga'  => ['Manga', 'book-open', 'recycle bin/manga', 'manga'],
    'trash'  => ['Older', 'eraser', 'manga/'.TRASH, 'manga'],   // only used when storage/manga lives on another drive
];
const VEXTS = ['mp4', 'mkv', 'ts', '265', 'hevc', 'h265', 'webm', 'ogg', 'mov', 'm4v'];
const SEXTS = ['srt', 'vtt'];

function done($d) { echo json_encode($d, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE); exit; }
function binDir($sec) { global $ST, $SRC; return isset($SRC[$sec]) ? $ST.'/'.$SRC[$sec][2] : null; }
function backDir($sec) { global $ST, $SRC; return isset($SRC[$sec]) ? $ST.'/'.$SRC[$sec][3] : null; }
function isVideo($n) { return in_array(strtolower(pathinfo($n, PATHINFO_EXTENSION)), VEXTS, true); }
function isSub($n) { return in_array(strtolower(pathinfo($n, PATHINFO_EXTENSION)), SEXTS, true); }
function cleanRel($rel) {   // a relative path with no "", "." or ".." parts, or null
    $rel = trim(str_replace('\\', '/', (string)$rel), '/');
    if ($rel === '' || strpos($rel, "\0") !== false) return null;
    foreach (explode('/', $rel) as $s) if ($s === '' || $s === '.' || $s === '..') return null;
    return $rel;
}

/* a path inside a bin folder, or null. "" is the bin folder itself. */
function rb_path($sec, $rel) {
    $dir = binDir($sec); if (!$dir) return null;
    $rel = trim(str_replace('\\', '/', (string)$rel), '/');
    if ($rel !== '' && cleanRel($rel) === null) return null;
    $base = realpath($dir); if (!$base) return null;
    $full = $rel === '' ? $base : realpath($base.'/'.$rel);
    if (!$full || ($full !== $base && strpos($full, $base.DIRECTORY_SEPARATOR) !== 0)) return null;   // a link out of the bin is refused too
    return [$rel, $full];
}
/* $to is a full path; the same name is free -> keep it, otherwise "... (2)": an older copy is never overwritten */
function rb_free($to) {
    $d = str_replace('\\', '/', dirname($to)); $p = pathinfo(basename($to)); $n = basename($to);
    $ext = isset($p['extension']) && !is_dir($to) ? '.'.$p['extension'] : ''; $stem = $ext === '' ? basename($to) : $p['filename']; $i = 1;
    while (file_exists($d.'/'.$n)) { $i++; $n = $stem." ($i)$ext"; }
    return $d.'/'.$n;
}
/* Put an item back. A folder that is already there is MERGED into it: a library folder you deleted and then
   re-created has to come back as itself, never as "PornHub (2)". Only a real name clash falls back to "(2)". */
function rb_place($from, $to) {
    if (!file_exists($to)) return rb_move($from, $to) ? $to : false;
    if (is_dir($from) && is_dir($to)) {
        $ok = true;
        foreach (@scandir($from) ?: [] as $n) if ($n !== '.' && $n !== '..' && rb_place($from.DIRECTORY_SEPARATOR.$n, $to.DIRECTORY_SEPARATOR.$n) === false) $ok = false;
        @rmdir($from);   // empty now, every child moved across
        return $ok ? $to : false;
    }
    return rb_place($from, rb_free($to));
}
/* the same path seen from $base, or null when it is somewhere else */
function rb_rel($base, $full) {
    $base = realpath($base); $full = realpath($full);
    if (!$base || !$full || ($full !== $base && strpos($full, $base.DIRECTORY_SEPARATOR) !== 0)) return null;
    return $full === $base ? '' : str_replace('\\', '/', substr($full, strlen($base) + 1));
}
function rb_copy($from, $to) {
    if (is_file($from)) { @mkdir(dirname($to), 0777, true); return @copy($from, $to) && filesize($to) === filesize($from); }
    if (!is_dir($from)) return false;
    @mkdir($to, 0777, true);
    foreach (@scandir($from) ?: [] as $n) if ($n !== '.' && $n !== '..' && !rb_copy($from.DIRECTORY_SEPARATOR.$n, $to.DIRECTORY_SEPARATOR.$n)) return false;
    return true;
}
function rb_move($from, $to) {   // rename is instant on the same drive; a junction to another drive needs a copy (checked) and only then the delete
    for ($i = 0; $i < 10; $i++) { if (@rename($from, $to)) return true; clearstatcache(); usleep(250000); }
    if (!rb_copy($from, $to)) { rb_rm($to); return false; }
    return rb_rm($from);
}
function rb_rm($p) {
    if (is_link($p) || is_file($p)) return @unlink($p);
    if (!is_dir($p)) return !file_exists($p);
    foreach (@scandir($p) ?: [] as $n) if ($n !== '.' && $n !== '..') rb_rm($p.DIRECTORY_SEPARATOR.$n);
    return @rmdir($p);
}
/* folders that only existed to keep the layout are removed once they are empty (up to the bin folder itself) */
function rb_prune($dir, $stop) {
    $stop = realpath($stop); if (!$stop) return;
    for ($d = realpath($dir); $d && $d !== $stop && strpos($d, $stop.DIRECTORY_SEPARATOR) === 0; $d = dirname($d)) {
        foreach (@scandir($d) ?: [] as $n) if ($n === 'Thumbs.db' || $n === 'desktop.ini' || $n === '.DS_Store') @unlink($d.DIRECTORY_SEPARATOR.$n);
        if (!@rmdir($d)) break;
    }
}
function rb_kind($full, $n) { return is_dir($full) ? 'folder' : (isArc($n) ? 'archive' : (isVideo($n) ? 'video' : (isSub($n) ? 'sub' : 'file'))); }
/* subtitles that belong to a video in the bin: "Name.srt", "Name.en.vtt" next to it */
function rb_subs($full) {
    if (!is_file($full) || !isVideo($full)) return [];
    $stem = mb_strtolower(pathinfo($full, PATHINFO_FILENAME)); $o = [];
    foreach (natList(dirname($full)) as $n) {
        if (!isSub($n)) continue;
        $b = mb_strtolower(pathinfo($n, PATHINFO_FILENAME));
        if ($b === $stem || strpos($b, $stem.'.') === 0) $o[] = $n;
    }
    return $o;
}

/* the index of one section, minus entries whose item is not in the bin any more (erased by hand, for example) */
function rb_index($sec) {
    $base = binDir($sec); $all = bi_load(); $out = []; $drop = false;
    foreach ($all[$sec] as $k => $e) { $k = (string)$k; if (is_array($e) && cleanRel($k) !== null && file_exists($base.'/'.$k)) $out[$k] = $e; else $drop = true; }
    if ($drop) { $lk = bi_lock(); $all = bi_load(); $all[$sec] = array_intersect_key($all[$sec], $out); bi_save($all); bi_unlock($lk); }
    return $out;
}
function rb_unindex($sec, $rel) { $all = bi_load(); foreach (array_keys($all[$sec]) as $k) if (bi_under((string)$k, $rel)) unset($all[$sec][$k]); bi_save($all); }
/* does this bin folder hold anything the index does not know? (items deleted by an older version) */
function rb_loose($dir, $rel, $idx) {
    $l = natList($dir); $vs = [];
    foreach ($l as $n) if (isVideo($n)) $vs[] = mb_strtolower(pathinfo($n, PATHINFO_FILENAME));
    foreach ($l as $n) {
        $r = $rel === '' ? $n : "$rel/$n"; if (isset($idx[$r])) continue;
        $f = $dir.DIRECTORY_SEPARATOR.$n;
        if (isSub($n)) { $b = mb_strtolower(pathinfo($n, PATHINFO_FILENAME)); foreach ($vs as $s) if ($b === $s || strpos($b, $s.'.') === 0) continue 2; }   // a subtitle goes with its video
        if (!is_dir($f) || rb_loose($f, $r, $idx)) return true;
    }
    return false;
}
function rb_row($full, $key, $name) {
    $kind = rb_kind($full, $name); $subs = $kind === 'video' ? rb_subs($full) : [];
    $size = $kind === 'folder' ? 0 : (int)@filesize($full);
    foreach ($subs as $s) $size += (int)@filesize(dirname($full).DIRECTORY_SEPARATOR.$s);
    return ['key' => $key, 'name' => $name, 'kind' => $kind, 'size' => $size, 'mt' => (int)@filemtime($full), 'kids' => $kind === 'folder' ? count(natList($full)) : 0, 'subs' => count($subs)];
}
/* what the bin shows at $rel: deleted items with their origin at the top level, the plain contents inside a folder */
function rb_rows($sec, $rel = '') {
    $base = realpath(binDir($sec)); if (!$base) return [];
    $idx = rb_index($sec); $rows = []; $old = []; $dir = $rel === '' ? $base : $base.DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, $rel);
    if ($rel === '') {
        foreach ($idx as $k => $e) {
            $o = (string)($e['o'] ?? $k); $r = rb_row($base.DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, $k), $k, basename($o));
            $from = dirname($o); $r['from'] = $from === '.' ? '' : $from; $r['del'] = (int)($e['t'] ?? 0); $r['bin'] = basename($k);
            $rows[] = $r;
        }
        usort($rows, fn($a, $b) => $b['del'] <=> $a['del'] ?: strnatcasecmp($a['name'], $b['name']));
    }
    $taken = [];   // subtitles already counted with their video
    foreach ($rows as $r) if ($r['kind'] === 'video' && dirname($r['key']) === '.') foreach (rb_subs($base.DIRECTORY_SEPARATOR.$r['key']) as $s) $taken[$s] = 1;
    foreach (natList($dir) as $n) {
        $k = $rel === '' ? $n : "$rel/$n"; $f = $dir.DIRECTORY_SEPARATOR.$n;
        if ($rel === '' && (isset($idx[$k]) || (is_dir($f) && !rb_loose($f, $k, $idx)))) continue;   // listed above already / holds only indexed items
        if ($rel === '' && is_dir($f)) { $r = rb_row($f, $k, $n); $r['legacy'] = 1; $old[] = $r; continue; }
        $r = rb_row($f, $k, $n);
        if (isset($idx[$k])) { $o = (string)($idx[$k]['o'] ?? $k); $r['name'] = basename($o); $r['bin'] = $n; $r['del'] = (int)($idx[$k]['t'] ?? 0); $from = dirname($o); $r['from'] = $from === '.' ? '' : $from; }
        if ($r['kind'] === 'video') foreach (rb_subs($f) as $s) $taken[$s] = 1;
        $old[] = $r;
    }
    $old = array_values(array_filter($old, fn($r) => !($r['kind'] === 'sub' && isset($taken[basename($r['key'])]))));   // subtitles go with their video
    usort($old, fn($a, $b) => ($b['kind'] === 'folder') <=> ($a['kind'] === 'folder') ?: strnatcasecmp($a['name'], $b['name']));
    return array_merge($rows, $old);
}
function rb_counts() { global $SRC; $c = []; foreach (array_keys($SRC) as $k) $c[$k] = count(rb_rows($k)); return $c; }
/* one path per item, and nothing that sits inside another selected item */
function rb_paths() {
    $raw = $_POST['paths'] ?? null;
    if ($raw === null) return [trim(str_replace('\\', '/', (string)($_POST['path'] ?? '')), '/')];
    if (is_string($raw)) { $j = json_decode($raw, true); $raw = is_array($j) ? $j : [$raw]; }
    $l = array_values(array_unique(array_map(fn($p) => trim(str_replace('\\', '/', (string)$p), '/'), (array)$raw)));
    return array_values(array_filter($l, function ($p) use ($l) { foreach ($l as $q) if ($q !== $p && $q !== '' && bi_under($p, $q)) return false; return true; }));
}
function rb_libroot($sec) {   // the library the item goes back to, or null when its drive is offline
    if ($sec === 'videos') return realpath(backDir('videos')) ?: null;
    return mlive() ? mroot() : null;
}

/* ---------- metadata that belongs to the item: tags, favorites, covers ---------- */
function rb_vfiles($root, $rel) {   // every video at / under $rel inside the video library
    $f = $root.'/'.$rel; if (is_file($f)) return isVideo($f) ? [$rel] : [];
    $o = []; if (!is_dir($f)) return $o;
    try { foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($f, FilesystemIterator::SKIP_DOTS)) as $x) if ($x->isFile() && isVideo($x->getFilename())) $o[] = $rel.'/'.str_replace('\\', '/', substr($x->getPathname(), strlen($f) + 1)); } catch (Throwable $e) {}
    return $o;
}
function rb_forget($sec, $origs) {   // erased for good: drop saved tags / favorites / covers of those paths, unless the library has something at that path again
    global $ST;
    if (!$origs) return;
    if ($sec === 'videos') {
        $vr = realpath($ST.'/videos');
        foreach ([$ST.'/tags.json', $ST.'/favs.json'] as $f) {
            if (!is_file($f) || !is_array($d = json_decode((string)file_get_contents($f), true))) continue;
            $n = $d; foreach (array_keys($d) as $p) foreach ($origs as $o) if (bi_under((string)$p, $o) && !($vr && is_file($vr.'/'.$p))) { unset($n[$p]); break; }
            if ($n !== $d) matomic($f, json_encode($n ?: new stdClass, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE));
        }
        return;
    }
    $lk = mlock(); $st = st_load(); $m = mtags_load(); $cs = sroot().'/mthumbs/'; $chg = false; $mchg = false;
    foreach ($origs as $o) {
        foreach (array_keys($st['trash'] ?? []) as $p) if (bi_under((string)$p, $o)) { unset($st['trash'][$p]); $chg = true; }
        foreach (array_keys($m) as $p) if (bi_under((string)$p, $o) && !safeDir((string)$p)) { unset($m[$p]); $mchg = true; @unlink($cs.md5((string)$p).'.jpg'); @unlink($cs.md5((string)$p).'.webp'); }
        if (!safeDir($o)) { @unlink($cs.md5($o).'.jpg'); @unlink($cs.md5($o).'.webp'); @unlink($cs.md5($o).'.jpg.none'); }
    }
    if ($chg) st_save($st); if ($mchg) mtags_save($m);   // ($lk stays held until the request ends: it is the one the POST took first)
}
function rb_back_manga($orig, $dst) {   // put back: favorites wait in mstate.json "trash", tags in mtags.json, both under the ORIGINAL path
    $lk = mlock(); $st = st_load(); $m = mtags_load(); $chg = false; $mchg = false;
    $mv = fn($p) => $dst.substr($p, strlen($orig));
    foreach ($st['trash'] ?? [] as $p => $f) if (bi_under((string)$p, $orig) && ($np = $mv((string)$p)) && safeDir($np)) { $st['favs'][$np] = $f; unset($st['trash'][$p]); $chg = true; }
    if ($dst !== $orig) foreach ($m as $p => $t) if (bi_under((string)$p, $orig) && !isset($m[$mv((string)$p)])) { $m[$mv((string)$p)] = $t; unset($m[$p]); $mchg = true; }   // came back under another name: its own tags follow
    if ($chg) st_save($st); if ($mchg) mtags_save($m);
}

function rb_vmeta($db, $path, $m) {   // a restored video gets exactly the tags + favorite it had when it was deleted
    $q = $db->prepare('SELECT id FROM videos WHERE path=?'); $q->execute([$path]); $id = (int)$q->fetchColumn(); if (!$id || !is_array($m)) return;
    $db->beginTransaction();
    if (isset($m['tags']) && is_array($m['tags'])) {
        $db->prepare('DELETE FROM tags WHERE video_id=?')->execute([$id]);
        $ins = $db->prepare('INSERT OR IGNORE INTO tags(video_id,tag,lvl) VALUES(?,?,?)');
        foreach ($m['tags'] as $t) if (is_array($t) && ($s = slug((string)($t[0] ?? ''))) !== '') $ins->execute([$id, $s, (int)($t[1] ?? 0)]);
    }
    if (array_key_exists('fav', $m)) {
        if (is_array($m['fav'])) $db->prepare('INSERT OR REPLACE INTO favs VALUES(?,?,?)')->execute([$id, mb_substr((string)($m['fav'][0] ?? ''), 0, 40), (int)($m['fav'][1] ?? time())]);
        else $db->prepare('DELETE FROM favs WHERE video_id=?')->execute([$id]);
    }
    bump($db); $db->commit();
}

/* ---------- the two actions ---------- */
function rb_restore($sec, $rel, &$out) {
    global $vdb;
    $p = rb_path($sec, $rel); if (!$p || $p[0] === '') return 'That item is no longer in the recycle bin';
    [$rel, $full] = $p; $base = realpath(binDir($sec));
    $lib = rb_libroot($sec); if (!$lib) return $sec === 'videos' ? 'The video library (storage/videos) is not available right now' : 'The manga library (storage/manga) is not available right now (drive offline?)';
    $idx = rb_index($sec);
    $orig = cleanRel($idx[$rel]['o'] ?? '') ?? $rel;   // where it came from; items of older versions go back to the path they have inside the bin
    $home = $lib.DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, $orig);
    if (!is_dir(dirname($home)) && !@mkdir(dirname($home), 0777, true)) return 'Could not create the folder "'.dirname($orig).'" in the library';
    $subs = rb_subs($full); $bstem = pathinfo($full, PATHINFO_FILENAME);
    if (!$placed = rb_place($full, $home)) return 'Could not move it back. Is it open in another tab or program? Close it and try again.';
    $pstem = pathinfo($placed, PATHINFO_FILENAME);
    foreach ($subs as $n) rb_place(dirname($full).DIRECTORY_SEPARATOR.$n, dirname($placed).DIRECTORY_SEPARATOR.$pstem.substr($n, strlen($bstem)));   // subtitles stay paired with the name it got back
    $dst = rb_rel($lib, $placed) ?? $orig;
    $metas = [];   // library path => the tags + favorite it had when it was deleted (videos)
    if (isset($idx[$rel]['m']) && is_file($placed)) $metas[$dst] = $idx[$rel]['m'];
    foreach ($idx as $k => $e) {   // items that were deleted one by one into this folder: each takes its own name back when it is free
        if ($k === $rel || !bi_under($k, $rel) || !($want = cleanRel($e['o'] ?? ''))) continue;
        $lrel = $dst.substr($k, strlen($rel)); $landed = $lib.'/'.$lrel; $to = $lib.'/'.$want;
        if ($landed !== $to && file_exists($landed) && !file_exists($to) && is_dir(dirname($to)) && @rename($landed, $to)) $lrel = $want;
        if (isset($e['m'])) $metas[$lrel] = $e['m'];
    }
    rb_unindex($sec, $rel); rb_prune(dirname($full), $base);
    if ($sec === 'videos') {
        if ($vdb) {
            foreach (rb_vfiles($lib, $dst) as $v) try { scan_one($vdb, $v); } catch (Throwable $e) { error_log('bin restore: '.$e->getMessage()); }
            foreach ($metas as $v => $m) try { rb_vmeta($vdb, $v, $m); } catch (Throwable $e) { error_log('bin restore meta: '.$e->getMessage()); }
            if ($metas) try { backup($vdb); } catch (Throwable $e) {}
        } else @unlink(dirname(__DIR__).'/storage/.lastscan');   // Video picks it up on its next scan
    } else rb_back_manga($orig, $dst);
    $out = $dst; return '';
}
function rb_purge($sec, $rel) {
    $p = rb_path($sec, $rel); if (!$p || $p[0] === '') return 'That item is no longer in the recycle bin';
    [$rel, $full] = $p; $base = realpath(binDir($sec));
    $idx = rb_index($sec); $origs = isset($idx[$rel]) ? [] : [$rel];   // older items: their path in the bin is their old path
    foreach ($idx as $k => $e) if (bi_under($k, $rel) && ($o = cleanRel($e['o'] ?? ''))) $origs[] = $o;
    rb_rm($full); clearstatcache();
    if (file_exists($full)) return 'Could not erase everything: a file is still open in another program. Close it and try again.';
    rb_unindex($sec, $rel); rb_prune(dirname($full), $base); rb_forget($sec, array_values(array_unique($origs)));
    return '';
}

$POST = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST';
$a = $_POST['a'] ?? $_GET['a'] ?? 'list';

if ($a === 'list') {
    $sec = (string)($_GET['section'] ?? 'videos');
    if (!isset($SRC[$sec])) done(['error' => 'Unknown section']);
    $p = rb_path($sec, $_GET['path'] ?? '');
    $rows = $p ? rb_rows($sec, $p[0]) : [];
    $counts = rb_counts();
    done(['ok' => 1, 'section' => $sec, 'path' => $p ? $p[0] : '', 'items' => $rows, 'counts' => $counts, 'gone' => !$p && trim((string)($_GET['path'] ?? ''), '/') !== '',
          'label' => $SRC[$sec][0], 'icon' => $SRC[$sec][1],
          'tabs' => array_map(fn($k) => ['key' => $k, 'label' => $SRC[$k][0], 'icon' => $SRC[$k][1]], array_keys($SRC))]);
}

if ($POST && in_array($a, ['restore', 'purge', 'empty'], true)) {
    au_confirm();   // signed in + owner (acct_need): taking things out of the recycle bin
    set_time_limit(0);
    $sec = (string)($_POST['section'] ?? '');
    if (!isset($SRC[$sec])) done(['error' => 'Unknown section']);
    if ($sec !== 'videos') mlock();   // Manga's state lock first, then the bin's (the same order Manga/api/delete.php uses)
    $blk = bi_lock();   // one bin operation at a time: a double click can never restore or erase twice
    $vdb = null;
    if ($sec === 'videos' && $a === 'restore' && is_file(dirname(__DIR__).'/Video/config.php')) {   // restored videos join the library at once (tags + favorite come back from tags.json / favs.json)
        try { require_once dirname(__DIR__).'/Video/lib/db.php'; $vdb = $db; } catch (Throwable $e) { error_log('bin: video library not opened: '.$e->getMessage()); $vdb = null; }
    }
    if ($a === 'empty') {
        $p = rb_path($sec, $_POST['path'] ?? '');
        if (!$p) done(['ok' => 1, 'removed' => 0, 'counts' => rb_counts()]);   // nothing was ever deleted here
        $n = 0; $fail = [];
        foreach (natList($p[1]) as $x) { $k = $p[0] === '' ? $x : $p[0].'/'.$x; $e = rb_purge($sec, $k); if ($e === '') $n++; else $fail[$k] = $e; }
        if ($p[0] === '') foreach (array_keys(rb_index($sec)) as $k) if (rb_purge($sec, $k) === '') $n++;   // (none left normally)
        done(['ok' => 1, 'removed' => $n, 'failed' => (object)$fail, 'counts' => rb_counts()]);
    }
    $ok = []; $fail = []; $to = [];
    foreach (rb_paths() as $rel) {
        $dst = ''; try { $e = $a === 'restore' ? rb_restore($sec, $rel, $dst) : rb_purge($sec, $rel); } catch (Throwable $ex) { $e = 'Unexpected error: '.$ex->getMessage(); }   // one item can fail, the others still go through
        if ($e === '') { $ok[] = $rel; if ($a === 'restore') $to[$rel] = $dst; } else $fail[$rel] = $e;
    }
    if (count($ok) + count($fail) === 1 && $fail) done(['error' => reset($fail), 'counts' => rb_counts()]);   // one item: a plain error message
    done(['ok' => 1, 'done' => count($ok), 'okPaths' => $ok, 'to' => (object)$to, 'failed' => (object)$fail, 'counts' => rb_counts()]);
}
done(['error' => 'Unknown action']);
