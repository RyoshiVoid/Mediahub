<?php
require_once __DIR__.'/../../Shared/tagrules.php';
require_once __DIR__.'/../../Shared/sessions.php';
const EXTS = ['mp4','mkv','ts','265','hevc','h265','webm','ogg','mov','m4v'];
$cfg = require __DIR__.'/../config.php';
require_once __DIR__.'/gpu.php';
$root = realpath(__DIR__.'/../../storage/videos');
define('VART', __DIR__.'/../../storage/vartists.json'); define('BK', __DIR__.'/../../storage/tags.json'); define('FAVBK', sess_file('favs.json')); define('VTYPES', __DIR__.'/../../storage/vtagtypes.json'); define('KINDBK', __DIR__.'/../../storage/tagkinds.json');   // backup of every tag: survives deleting library.db
$db = new PDO('sqlite:'.__DIR__.'/../../storage/library.db');
$db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$db->exec('PRAGMA synchronous=NORMAL'); $db->exec('PRAGMA temp_store=MEMORY; PRAGMA cache_size=-65536; PRAGMA mmap_size=268435456');   // speed: 64 MB page cache, temp tables in RAM, memory-mapped reads
$uv = (int)$db->query('PRAGMA user_version')->fetchColumn();
if ($uv < 4) {   // schema only runs once, not on every request
    foreach (['thumbs','web'] as $d) @mkdir(__DIR__."/../../storage/$d", 0777, true);
    $db->exec("PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS videos(id INTEGER PRIMARY KEY, path TEXT UNIQUE, name TEXT, size INTEGER, mtime INTEGER);
    CREATE TABLE IF NOT EXISTS tags(video_id INTEGER, tag TEXT, lvl INTEGER DEFAULT 0, PRIMARY KEY(video_id,tag));
    CREATE TABLE IF NOT EXISTS dwhy(video_id INTEGER, tag TEXT, why TEXT, PRIMARY KEY(video_id,tag));
    CREATE TABLE IF NOT EXISTS dartist(video_id INTEGER PRIMARY KEY, artist TEXT, why TEXT);
    CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v INTEGER);
    CREATE INDEX IF NOT EXISTS tg ON tags(tag);");
    try { $db->exec('ALTER TABLE tags ADD COLUMN lvl INTEGER DEFAULT 0'); } catch (Exception $e) {}
    if ($uv == 2) retag($db);
    if ($uv >= 2) relevel($db);   // remember which folder level each tag came from
    $db->exec('PRAGMA user_version=4');
}
if ($uv < 5) {   // sort key: a folder's own files first, then its sub-folders, then the next folder (A-Z, numbers in natural order)
    try { $db->exec('ALTER TABLE videos ADD COLUMN sk TEXT'); } catch (Exception $e) {}
    $db->exec('CREATE INDEX IF NOT EXISTS vsk ON videos(sk)');
    $db->beginTransaction(); $up = $db->prepare('UPDATE videos SET sk=? WHERE id=?');
    foreach ($db->query('SELECT id,path FROM videos')->fetchAll(PDO::FETCH_ASSOC) as $r) $up->execute([sortkey($r['path']), $r['id']]);
    bump($db); $db->commit(); $db->exec('PRAGMA user_version=5');
}
function perf() {   // speed profile from Settings > Speed (storage/perf.json): how many thumbnail ffmpeg jobs may run at once, and whether ffmpeg may decode on the graphics card
    static $p = null; if ($p !== null) return $p;
    $f = __DIR__.'/../../storage/perf.json'; $d = is_file($f) ? json_decode((string)@file_get_contents($f), true) : null; $d = is_array($d) ? $d : [];
    // No saved choice yet: use the graphics card when one was found (Settings still shows it on, and it can be switched off).
    $hw = array_key_exists('hw', $d) ? !empty($d['hw']) : gpu_available($GLOBALS['cfg']['ffmpeg'] ?? null);
    return $p = ['jobs' => max(1, min(6, (int)($d['jobs'] ?? 2))), 'hw' => $hw];
}
function ff_hw_candidates() {   // GPU decoder options first, then the CPU. Every thumbnail / sprite caller tries them in this order.
    return gpu_candidates($GLOBALS['cfg']['ffmpeg'] ?? gpu_ffmpeg_path(), perf()['hw']);
}
function ff_hw() { $c = ff_hw_candidates(); return $c[0] !== '' ? $c[0].' ' : ''; }   // kept for callers that only want one run
function ff_lock_count() { return max(1, min(6, perf()['jobs'])); }
function ff_lock($dir, $name = 'thumb', $slots = null, $wait = 0.0) {   // a free named slot: thumbnails and seek-bar previews never hold each other's lock
    $n = max(1, (int)($slots ?? ff_lock_count())); $dir = rtrim($dir, '/\\');
    $until = microtime(true) + max(0.0, (float)$wait);
    do {
        for ($i = 0; $i < $n; $i++) {
            $h = @fopen($dir.'/.'.$name.'.lock'.($i ? $i : ''), 'c');
            if ($h && flock($h, LOCK_EX | LOCK_NB)) return $h;
            if ($h) fclose($h);
        }
        if (microtime(true) >= $until) break;
        usleep(20000);
    } while (true);
    return null;
}
function ff_unlock($h) { if ($h) { flock($h, LOCK_UN); fclose($h); } }
function ff_lock_busy($dir, $name = 'thumb', $slots = null) {   // true while any slot of this kind is being used (no wait, no lock kept)
    $n = max(1, (int)($slots ?? ff_lock_count())); $dir = rtrim($dir, '/\\');
    for ($i = 0; $i < $n; $i++) {
        $h = @fopen($dir.'/.'.$name.'.lock'.($i ? $i : ''), 'c'); if (!$h) continue;
        if (!flock($h, LOCK_EX | LOCK_NB)) { fclose($h); return true; }
        flock($h, LOCK_UN); fclose($h);
    }
    return false;
}
function sortkey($path) {
    $parts = explode('/', $path); $n = count($parts); $k = [];
    foreach ($parts as $i => $p) $k[] = ($i === $n - 1 ? '0' : '1').preg_replace_callback('/\d+/', fn($m) => str_pad($m[0], 10, '0', STR_PAD_LEFT), mb_strtolower($p));
    return implode("\x01", $k);
}
if ($uv < 6) {   // favorites + recently watched
    $db->exec('CREATE TABLE IF NOT EXISTS favs(video_id INTEGER PRIMARY KEY, status TEXT, ts INTEGER); CREATE TABLE IF NOT EXISTS recent(video_id INTEGER PRIMARY KEY, ts INTEGER);');
    $db->exec('PRAGMA user_version=6');
}
if ($uv < 7) {   // the user can decide what a tag IS (folder / category / character / plain tag) instead of the automatic guess
    $db->exec('CREATE TABLE IF NOT EXISTS tagkind(tag TEXT PRIMARY KEY, kind TEXT)');
    if (is_file(KINDBK) && ($kj = json_decode(@file_get_contents(KINDBK), true)) && is_array($kj)) {   // restore the choices after library.db was rebuilt
        $ik = $db->prepare('INSERT OR IGNORE INTO tagkind VALUES(?,?)');
        foreach ($kj as $kt => $kk) if (in_array($kk, ['top', 'cat', 'char', 'tag'], true) || preg_match('/^u[0-9a-f]{6}$/', (string)$kk)) $ik->execute([(string)$kt, $kk]);
    }
    $db->exec('PRAGMA user_version=7');
}
if ($uv < 8) {   // length + resolution + codecs of every video, filled in by ffprobe in small background batches (a=probe)
    foreach (['dur REAL', 'w INTEGER', 'h INTEGER', 'vc TEXT', 'ac TEXT', 'pr INTEGER'] as $col) { try { $db->exec("ALTER TABLE videos ADD COLUMN $col"); } catch (Exception $e) {} }   // pr: NULL = not read yet, 1 = read, 2 = unreadable
    $db->exec('PRAGMA user_version=8');
}
if ($uv < 9) {   // partial hash for the duplicate finder: "<size>:<md5 of first + last MB>", filled only for files that share a size with another one
    try { $db->exec('ALTER TABLE videos ADD COLUMN ph TEXT'); } catch (Exception $e) {}
    $db->exec('PRAGMA user_version=9');
}
if ($uv < 10) {   // files marked "unreadable" by the old probe (a warning line broke its JSON) get another try
    $db->exec('UPDATE videos SET pr=NULL WHERE pr IN (2,3)');
    $db->exec('PRAGMA user_version=10');
}
if ($uv < 11) {   // the name dictionary's tables (they were only created for a brand new database before: an existing library did not get them)
    $db->exec('CREATE TABLE IF NOT EXISTS dwhy(video_id INTEGER, tag TEXT, why TEXT, PRIMARY KEY(video_id,tag)); CREATE TABLE IF NOT EXISTS dartist(video_id INTEGER PRIMARY KEY, artist TEXT, why TEXT); CREATE TABLE IF NOT EXISTS dictfp(video_id INTEGER PRIMARY KEY, fp INTEGER)');
    $db->exec('PRAGMA user_version=11');
}
if ($uv < 12) {   // folder names no longer make tags: the ones made earlier (lvl > 0) are removed once; your own tags (lvl 0) and the dictionary's stay
    $db->exec('DELETE FROM tags WHERE lvl > 0');
    $db->exec('PRAGMA user_version=12'); backup_soon($db);   // tags.json is written again without them
}
if ($uv < 13) {   // vres_sync only runs after the resolution inputs changed (not on every API request)
    $dirty = "INSERT OR REPLACE INTO meta(k,v) VALUES('vresdirty',1);";
    $db->exec("CREATE TRIGGER IF NOT EXISTS vres_ai AFTER INSERT ON videos WHEN NEW.w>0 AND NEW.h>0 BEGIN $dirty END;
        CREATE TRIGGER IF NOT EXISTS vres_au AFTER UPDATE OF w,h ON videos WHEN (OLD.w>0 AND OLD.h>0) OR (NEW.w>0 AND NEW.h>0) BEGIN $dirty END;
        CREATE TRIGGER IF NOT EXISTS vres_ad AFTER DELETE ON videos WHEN OLD.w>0 AND OLD.h>0 BEGIN $dirty END;
        CREATE TRIGGER IF NOT EXISTS vres_ti AFTER INSERT ON tags WHEN NEW.lvl=-3 BEGIN $dirty END;
        CREATE TRIGGER IF NOT EXISTS vres_tu AFTER UPDATE OF tag,lvl ON tags WHEN NEW.lvl=-3 OR OLD.lvl=-3 BEGIN $dirty END;
        CREATE TRIGGER IF NOT EXISTS vres_td AFTER DELETE ON tags WHEN OLD.lvl=-3 BEGIN $dirty END;
        CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v INTEGER);");
    $db->exec("INSERT OR REPLACE INTO meta(k,v) VALUES('vresdirty',1); PRAGMA user_version=13");
}
/* SESSIONS (Settings > Connection > Sessions). The library was prepared above on the shared database. A session other than the owner now gets ITS OWN connection:
   its small user.db is "main" (favourites + recently watched) and library.db is attached as "lib", so videos / tags / meta come from the library and favs / recent from the session.
   It must never fall back to the owner's favourites: if that connection cannot be made the request stops. */
$sharedDb = $db;   // the library itself: the name dictionary's sync always works on THIS connection, whoever's request it is (a friend's own small database must not get copies of its tables)
if (!sess_is_owner()) {
    try { $db = sess_user_pdo(realpath(__DIR__.'/../../storage/library.db')); }
    catch (Throwable $e) { http_response_code(500); header('Content-Type: application/json; charset=utf-8'); echo json_encode(['error' => 'Session storage is not available: '.$e->getMessage()]); exit; }
}
/* SEARCH with operators. Plain words work as before (a word must be in the name or in a tag). Extra:
   "exact phrase"  -word  -"phrase"            tag:anime  -tag:ecchi                 fav:  fav:no  (favourites)
   size:>1gb  size:<500mb  size:1gb..4gb       dur:>20m  dur:<1h30m  dur:10m..45m     res:1080  res:>=720  res:4k  res:sd
   ext:mkv  codec:hevc  audio:aac              in:folder (a word of the path)           name:word (name only)
   Unknown "key:value" is searched as plain words. Returns the free words that are left (for nothing else, the clauses are added to $w / $p). */
function search_units($v, $unit, $isTime) {
    $v = strtolower(trim($v)); $unit = strtolower($unit);
    if ($isTime) { if (preg_match('/^(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m)?(?:(\d+(?:\.\d+)?)s)?$/', $v, $m) && $v !== '') return ((float)($m[1] ?? 0)) * 3600 + ((float)($m[2] ?? 0)) * 60 + (float)($m[3] ?? 0); return is_numeric($v) ? (float)$v * 60 : null; }
    if (!preg_match('/^(\d+(?:\.\d+)?)\s*(b|kb|mb|gb|tb)?$/', $v, $m)) return null; $mul = ['b' => 1, 'kb' => 1e3, 'mb' => 1e6, 'gb' => 1e9, 'tb' => 1e12][$m[2] ?? 'mb'] ?? 1e6; return (float)$m[1] * $mul;
}
function search_num($val, $col, $isTime, array &$w, array &$p, $neg) {   // size / duration: >x  >=x  <x  <=x  =x  a..b
    $val = trim($val); $cl = null;
    if (strpos($val, '..') !== false) { [$a, $b] = array_pad(explode('..', $val, 2), 2, ''); $lo = search_units($a, '', $isTime); $hi = search_units($b, '', $isTime); if ($lo !== null && $hi !== null) { $cl = "($col>=? AND $col<=?)"; array_push($p, $lo, $hi); } }
    elseif (preg_match('/^(>=|<=|>|<|=)?(.+)$/', $val, $m)) { $x = search_units($m[2], '', $isTime); if ($x !== null) { $op = $m[1] ?: '='; $cl = $op === '=' ? "($col>=? AND $col<=?)" : "$col $op ?"; if ($op === '=') array_push($p, $x * 0.98, $x * 1.02); else $p[] = $x; } }
    if ($cl === null) return false; $w[] = ($neg ? "NOT " : "") . "(COALESCE($col,0)>0 AND $cl)"; return true;
}
function search_res($val, array &$w, array &$p, $neg) {   // res:1080 (the 1080 class), res:>=720, res:4k, res:sd
    $cls = ['4k' => 1900, '1440' => 1300, '1080' => 1000, '720' => 700, '480' => 400, 'sd' => 1]; $keys = array_keys($cls); $val = strtolower(trim($val));
    if (!preg_match('/^(>=|<=|>|<|=)?(4k|2160|1440|1080|720|480|sd)p?$/', $val, $m)) return false; $op = $m[1] ?: '='; $k = $m[2] === '2160' ? '4k' : $m[2]; $lo = $cls[$k]; $i = array_search($k, $keys); $hi = $i > 0 ? $cls[$keys[$i - 1]] : 100000;
    $cl = $op === '=' ? "(v.h>=$lo AND v.h<$hi)" : ($op === '>=' ? "v.h>=$lo" : ($op === '>' ? "v.h>=$hi" : ($op === '<' ? "(v.h>0 AND v.h<$lo)" : "(v.h>0 AND v.h<$hi)")));
    $w[] = ($neg ? 'NOT ' : '') . "(COALESCE(v.h,0)>0 AND $cl)"; return true;
}
function search_clauses($q, array &$w, array &$p) {
    $like = fn($s) => '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $s) . '%';
    $q = preg_replace('/(^|\s)(-?)fav:(?=\s|$)/iu', '$1$2fav:yes', $q);   // a bare "fav:" = favourites
    if (!preg_match_all('/(-)?(?:([a-z]+):)?(?:"([^"]*)"|(\S+))/iu', mb_strtolower(trim($q)), $ms, PREG_SET_ORDER)) return;
    foreach ($ms as $m) {
        $neg = $m[1] === '-'; $key = $m[2]; $val = isset($m[4]) && $m[4] !== '' ? $m[4] : ($m[3] ?? ''); $ok = false;
        if ($key !== '' && $val !== '') {
            if ($key === 'artist' || $key === 'by') { $ap = art_paths($val); $w[] = $ap ? 'v.path ' . ($neg ? 'NOT ' : '') . 'IN(SELECT value FROM json_each(?))' : ($neg ? '1' : '0'); if ($ap) $p[] = json_encode($ap, JSON_UNESCAPED_UNICODE); $ok = true; }   // artist:name (or by:name)
            if ($key === 'tag') { $t = slug($val); if ($t !== '') { $w[] = 'v.id ' . ($neg ? 'NOT ' : '') . 'IN(SELECT video_id FROM tags WHERE tag=?)'; $p[] = $t; $ok = true; } }
            elseif ($key === 'size') $ok = search_num($val, 'v.size', false, $w, $p, $neg);
            elseif ($key === 'dur' || $key === 'len' || $key === 'length') $ok = search_num($val, 'v.dur', true, $w, $p, $neg);
            elseif ($key === 'res' || $key === 'quality') $ok = search_res($val, $w, $p, $neg);
            elseif ($key === 'ext' && preg_match('/^[a-z0-9]{1,5}$/', $val)) { $w[] = 'v.path ' . ($neg ? 'NOT ' : '') . "LIKE ? ESCAPE '\\'"; $p[] = '%.' . $val; $ok = true; }
            elseif (($key === 'codec' || $key === 'vc') && preg_match('/^[a-z0-9_]{1,24}$/', $val)) { $w[] = ($neg ? 'NOT ' : '') . "(COALESCE(v.vc,'')=?)"; $p[] = $val; $ok = true; }
            elseif (($key === 'audio' || $key === 'ac') && preg_match('/^[a-z0-9_]{1,24}$/', $val)) { $w[] = ($neg ? 'NOT ' : '') . "(COALESCE(v.ac,'')=?)"; $p[] = $val; $ok = true; }
            elseif (($key === 'in' || $key === 'folder' || $key === 'path')) { $w[] = 'v.path ' . ($neg ? 'NOT ' : '') . "LIKE ? ESCAPE '\\'"; $p[] = $like($val); $ok = true; }
            elseif ($key === 'name') { $w[] = 'v.name ' . ($neg ? 'NOT ' : '') . "LIKE ? ESCAPE '\\'"; $p[] = $like($val); $ok = true; }
            elseif ($key === 'fav' || ($key === 'is' && $val === 'fav')) { $no = in_array($val, ['no', 'false', '0', 'none'], true); $w[] = 'v.id ' . (($neg xor $no) ? 'NOT ' : '') . 'IN(SELECT video_id FROM favs)'; $ok = true; }
        }
        if ($key === 'fav' && $val === '' ) { $w[] = 'v.id ' . ($neg ? 'NOT ' : '') . 'IN(SELECT video_id FROM favs)'; continue; }
        if ($ok) continue;
        $text = $key !== '' ? $key . ' ' . $val : $val;   // not an operator: ordinary words (also "-word")
        if ($m[3] !== '' && ($m[4] ?? '') === '' ) { $w[] = ($neg ? 'NOT ' : '') . "(v.name LIKE ? ESCAPE '\\')"; $p[] = $like($m[3]); continue; }   // "exact phrase"
        foreach (preg_split('/[^\p{L}\p{N}]+/u', $text, -1, PREG_SPLIT_NO_EMPTY) as $wd) { $ap = art_paths($wd); $w[] = ($neg ? 'NOT ' : '') . "(v.name LIKE ? OR v.id IN(SELECT video_id FROM tags WHERE tag LIKE ?)" . ($ap ? " OR v.path IN(SELECT value FROM json_each(?))" : '') . ")"; $p[] = $like($wd); $p[] = $like($wd); if ($ap) $p[] = json_encode($ap, JSON_UNESCAPED_UNICODE); }   // a word also finds the artist
    }
}
function kind_sql() {   // effective kind of a tag row (aliases t = tags, v = videos, tk = tagkind): the user's choice, else the guess from the folder level. 0 folder, 1 category, 2 character, 3 plain tag, 4 one of YOUR types (tagkind.kind = its id)
    return "COALESCE(CASE WHEN tk.kind GLOB 'u[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]' THEN 4 END, CASE tk.kind WHEN 'top' THEN 0 WHEN 'cat' THEN 1 WHEN 'char' THEN 2 WHEN 'tag' THEN 3 END, CASE WHEN t.lvl<0 THEN 3 WHEN t.lvl=0 THEN 3 WHEN t.lvl=1 THEN 0 WHEN t.lvl=(length(v.path)-length(replace(v.path,'/',''))) THEN 2 ELSE 1 END)";
}
function kinds_backup($db) {   // storage/tagkinds.json = the user's tag types, survives deleting library.db
    $o = []; foreach ($db->query('SELECT tag,kind FROM tagkind')->fetchAll(PDO::FETCH_ASSOC) as $r) $o[$r['tag']] = $r['kind'];
    atomic_write(KINDBK, json_encode($o, JSON_UNESCAPED_UNICODE));
}
function vtypes() {   // storage/vtagtypes.json = your own tag types of the Video section
    $d = is_file(VTYPES) ? json_decode((string)file_get_contents(VTYPES), true) : null;
    tt_backup_once();   // (old settings are copied once before the rules are switched off)
    return tt_retire(array_values(array_filter(is_array($d) ? (array)($d['types'] ?? []) : [], 'is_array')));
}
function vtypes_save($types) { atomic_write(VTYPES, json_encode(['types' => array_values($types)], JSON_UNESCAPED_UNICODE)); }
function vassign($db) {   // tag => type id, for the tags the user (or a rule) gave one of his own types
    $o = []; foreach ($db->query("SELECT tag,kind FROM tagkind WHERE kind GLOB 'u[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]'")->fetchAll(PDO::FETCH_NUM) as $r) $o[$r[0]] = $r[1];
    return $o;
}
function rule_text($ty, $path) {   // the text a rule reads: the file name, its folder, or the whole path (without the extension)
    $src = $ty['src'] ?? 'name'; $noext = preg_replace('/\.[^.\/]*$/', '', $path);
    if ($src === 'folder') { $p = explode('/', $noext); array_pop($p); return $p ? end($p) : ''; }
    return $src === 'path' ? str_replace('/', ' / ', $noext) : basename($noext);
}
// (lvl = -2 are the tags of the name dictionary, see lib/dictsync.php)
// Automatic types: the tags their rules find are stored as tags with lvl = -1 (protected like folder tags, never saved into tags.json).
// Runs when the rules or the library changed (rev), so renames / new files / edited rules are picked up by the next request.
function rules_sync($db, $force = false) {
    // Incremental: only the videos whose path or size changed since the last run are read by the rules again (a fingerprint per video in the table rulefp).
    // Editing a tag, a favourite or a position does not change any fingerprint, so those requests end after one cheap query. Edited rules (or $force) = every video again.
    $act = array_values(array_filter(vtypes(), fn($t) => ($t['rule'] ?? '') !== ''));
    $m = $db->query("SELECT k,v FROM meta WHERE k IN ('rulesig','rulerev')")->fetchAll(PDO::FETCH_KEY_PAIR);
    if (!$act && !isset($m['rulesig'])) return false;
    $sig = crc32(json_encode($act)); $rv = rev($db);
    if (!$force && isset($m['rulesig']) && (int)$m['rulesig'] === $sig && (int)($m['rulerev'] ?? -1) === $rv) return false;   // nothing was written since the last pass: the cheap exit of every request
    static $mk = false; if (!$mk) { $db->exec('CREATE TABLE IF NOT EXISTS rulefp(video_id INTEGER PRIMARY KEY, fp INTEGER)'); $mk = true; }
    $all = $force || !isset($m['rulesig']) || (int)$m['rulesig'] !== $sig;
    $fp = $all ? [] : $db->query('SELECT video_id,fp FROM rulefp')->fetchAll(PDO::FETCH_KEY_PAIR);
    $todo = []; $seen = [];
    foreach ($db->query('SELECT id,path,size FROM videos') as $v) {
        $f = crc32($v['path'] . "\0" . (int)$v['size']); $seen[$v['id']] = 1;
        if ($all || !isset($fp[$v['id']]) || (int)$fp[$v['id']] !== $f) $todo[$v['id']] = [$v['path'], (int)$v['size'], $f];
    }
    $gone = []; foreach ($fp as $id => $_) if (!isset($seen[$id])) $gone[] = (int)$id;
    $st = $db->prepare('INSERT INTO meta VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v');
    if (!$todo && !$gone && !$all) { $st->execute(['rulerev', $rv]); return false; }   // only a tag / favourite / position changed: no video was touched
    $old = []; foreach ($db->query('SELECT video_id,tag FROM tags WHERE lvl=-1') as $r) if ($all || isset($todo[$r[0]])) $old[$r[0] . "\t" . $r[1]] = 1;
    $new = []; $tk = [];
    if ($act) foreach ($todo as $id => [$path, $size, $f]) {
        $ctx = ['ext' => strtolower(pathinfo($path, PATHINFO_EXTENSION)), 'size' => $size];
        foreach ($act as $ty) foreach (tt_eval($ty, rule_text($ty, $path), $act, $ctx, true) as $tag) { $new[$id . "\t" . $tag] = [$id, $tag]; if (!isset($tk[$tag])) $tk[$tag] = $ty['id']; }
    }
    $db->beginTransaction(); $ch = 0;
    $del = $db->prepare('DELETE FROM tags WHERE video_id=? AND tag=? AND lvl=-1'); $ins = $db->prepare('INSERT OR IGNORE INTO tags(video_id,tag,lvl) VALUES(?,?,-1)');
    foreach ($old as $k => $_) if (!isset($new[$k])) { [$i, $t] = explode("\t", $k, 2); $del->execute([$i, $t]); $ch++; }
    foreach ($new as $k => [$i, $t]) if (!isset($old[$k])) { $ins->execute([$i, $t]); $ch++; }
    $kk = $db->prepare('INSERT OR IGNORE INTO tagkind(tag,kind) VALUES(?,?)');   // IGNORE: a type you chose for that tag yourself stays
    foreach ($tk as $t => $id) { $kk->execute([$t, $id]); $ch += $kk->rowCount(); }
    if ($ch || $all) $ch += $db->exec("DELETE FROM tagkind WHERE kind GLOB 'u[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]' AND tag NOT IN (SELECT DISTINCT tag FROM tags)");
    if ($all) $db->exec('DELETE FROM rulefp');
    elseif ($gone) $db->exec('DELETE FROM rulefp WHERE video_id IN(' . implode(',', $gone) . ')');
    $up = $db->prepare('INSERT OR REPLACE INTO rulefp(video_id,fp) VALUES(?,?)'); foreach ($todo as $id => [$path, $size, $f]) $up->execute([$id, $f]);
    if ($ch || $force) bump($db);
    $st->execute(['rulesig', $sig]); $st->execute(['rulerev', rev($db)]);
    $db->commit(); if ($ch) kinds_backup($db);
    return $ch > 0;
}
function ffprobe_ok() {   // is ffprobe installed / reachable? (cached per request)
    static $ok = null; global $cfg; if ($ok !== null) return $ok;
    $o = []; $rc = 1; @exec(sprintf('"%s" -version 2>&1', $cfg['ffprobe'] ?? 'ffprobe'), $o, $rc); return $ok = ($rc === 0);
}
function probe_run($file, &$raw = null) {   // runs ffprobe, returns its decoded JSON (or null). stderr is NOT mixed into the JSON, and a file that makes ffprobe hang is stopped after 15 s (it used to freeze the whole request, so the loop died on the same file every time)
    global $cfg; $nul = DIRECTORY_SEPARATOR === '\\' ? 'NUL' : '/dev/null'; $bin = $cfg['ffprobe'] ?? 'ffprobe'; $raw = '';
    $cmd = [$bin, '-v', 'error', '-probesize', '20000000', '-analyzeduration', '10000000', '-show_entries', 'stream=codec_type,codec_name,width,height:format=duration', '-of', 'json', $file];
    $p = function_exists('proc_open') ? @proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['file', $nul, 'w']], $pipes) : false;
    if (is_resource($p)) {
        stream_set_blocking($pipes[1], false); $t0 = microtime(true);
        while (true) {
            $raw .= (string)stream_get_contents($pipes[1]); $st = proc_get_status($p);
            if (!$st['running']) { $raw .= (string)stream_get_contents($pipes[1]); break; }
            if (microtime(true) - $t0 > 15) { @proc_terminate($p); $raw = '(ffprobe did not answer within 15 seconds)'; break; }
            usleep(15000);
        }
        fclose($pipes[1]); @proc_close($p);
    } else { $o = []; @exec(sprintf('"%s" -v error -show_entries stream=codec_type,codec_name,width,height:format=duration -of json %s 2>%s', $bin, escapeshellarg($file), $nul), $o); $raw = implode("\n", $o); }
    $j = json_decode($raw, true);
    if (!is_array($j) && ($a = strpos($raw, '{')) !== false && ($z = strrpos($raw, '}')) !== false) $j = json_decode(substr($raw, $a, $z - $a + 1), true);   // text around the JSON
    return is_array($j) ? $j : null;
}
function probe_one($file) {   // ffprobe: length, size and codecs of ONE file -> array, or null if it cannot be read
    $j = probe_run($file); return $j ? probe_parse($j) : null;
}
function probe_many($files, $onDone, $parallel = 4, $secs = 8) {   // several ffprobe at once. $files = [id => path]. No new one is started after $secs; each is stopped after 15 s
    global $cfg; $nul = DIRECTORY_SEPARATOR === '\\' ? 'NUL' : '/dev/null'; $bin = $cfg['ffprobe'] ?? 'ffprobe';
    $t0 = microtime(true); $run = [];
    while ($files || $run) {
        while ($files && count($run) < $parallel && microtime(true) - $t0 <= $secs) {
            $id = array_key_first($files); $file = $files[$id]; unset($files[$id]);
            $onDone($id, null, true);   // about to be read
            $cmd = [$bin, '-v', 'error', '-probesize', '20000000', '-analyzeduration', '10000000', '-show_entries', 'stream=codec_type,codec_name,width,height:format=duration', '-of', 'json', $file];
            // output goes to a temp file: works the same on Windows, where pipes cannot be read without blocking
            $out = tempnam(sys_get_temp_dir(), 'prb');
            $p = is_file($file) ? @proc_open($cmd, [1 => ['file', $out, 'w'], 2 => ['file', $nul, 'w']], $pipes) : false;
            if (!is_resource($p)) { @unlink($out); $onDone($id, null, false); continue; }
            $run[$id] = [$p, $out, microtime(true)];
        }
        if (!$run) break;
        usleep(10000);
        foreach ($run as $id => [$p, $out, $start]) {
            $on = proc_get_status($p)['running'];
            if ($on && microtime(true) - $start <= 15) continue;
            if ($on) proc_terminate($p);
            proc_close($p);
            $j = $on ? null : json_decode((string)file_get_contents($out), true); @unlink($out);
            unset($run[$id]);
            $onDone($id, is_array($j) ? probe_parse($j) : null, false);
        }
    }
}
function probe_parse($j) {   // ffprobe JSON -> length, size and codecs, or null
    if (empty($j['format'])) return null;
    $r = ['dur' => (float)($j['format']['duration'] ?? 0), 'w' => 0, 'h' => 0, 'vc' => '', 'ac' => ''];
    foreach ($j['streams'] ?? [] as $s) {
        if (($s['codec_type'] ?? '') === 'video' && $r['vc'] === '') { $r['vc'] = (string)($s['codec_name'] ?? ''); $r['w'] = (int)($s['width'] ?? 0); $r['h'] = (int)($s['height'] ?? 0); }
        if (($s['codec_type'] ?? '') === 'audio' && $r['ac'] === '') $r['ac'] = (string)($s['codec_name'] ?? '');
    }
    return $r;
}
function probe_batch($db, $ids = [], $max = 16, $secs = 8) {   // reads a few videos (the ones on screen first); stops after $secs so a request never waits long
    global $root; $did = 0; $done = [];
    $left = fn() => (int)$db->query('SELECT COUNT(*) FROM videos WHERE pr IS NULL')->fetchColumn();
    if (!ffprobe_ok()) return ['left' => $left(), 'did' => 0, 'error' => 'ffprobe not found'];   // nothing is marked as failed, so installing ffprobe later just works
    $rows = $ids ? $db->query('SELECT id,path FROM videos WHERE pr IS NULL AND id IN('.implode(',', array_map('intval', $ids)).') LIMIT '.(int)$max)->fetchAll(PDO::FETCH_ASSOC) : [];
    if (count($rows) < $max) {
        $have = array_column($rows, 'id');
        $rows = array_merge($rows, $db->query('SELECT id,path FROM videos WHERE pr IS NULL'.($have ? ' AND id NOT IN('.implode(',', array_map('intval', $have)).')' : '').' ORDER BY id LIMIT '.($max - count($rows)))->fetchAll(PDO::FETCH_ASSOC));
    }
    $up = $db->prepare('UPDATE videos SET dur=?,w=?,h=?,vc=?,ac=?,pr=? WHERE id=?');
    $mark = $db->prepare('UPDATE videos SET pr=3 WHERE id=?');
    $files = []; foreach ($rows as $r) $files[$r['id']] = "$root/{$r['path']}";
    probe_many($files, function ($id, $p, $starting) use ($up, $mark, &$did, &$done) {
        if ($starting) { $mark->execute([$id]); return; }   // 3 = being read: if PHP dies in the middle, the next request skips it
        if ($p) $up->execute([$p['dur'], $p['w'], $p['h'], $p['vc'], $p['ac'], 1, $id]); else $up->execute([0, 0, 0, '', '', 2, $id]);   // 2 = unreadable: not retried until the file changes
        $did++; $done[(int)$id] = 1;
    }, 4, $secs);
    if ($did) vres_sync($db);   // new sizes known: their resolution tags
    return ['left' => $left(), 'did' => $did, 'ids' => array_map('intval', array_keys($done))];
}
function vres_sync($db) {   // the RESOLUTION tag (4k, 1440p, 1080p, 720p, 480p, sd): a fact read from the picture itself (width x height from ffprobe), never from the file name. lvl -3.
    $e = 'MAX(MIN(w,h), CAST(ROUND(MAX(w,h)*9/16.0) AS INTEGER))';   // a letterboxed 1920x800 film is still 1080p
    $case = "CASE WHEN $e>=2000 THEN '4k' WHEN $e>=1300 THEN '1440p' WHEN $e>=1000 THEN '1080p' WHEN $e>=650 THEN '720p' WHEN $e>=420 THEN '480p' ELSE 'sd' END";
    try {
        if ((int)$db->query("SELECT v FROM meta WHERE k='vresdirty'")->fetchColumn() === 0) {   // no video size or resolution tag changed since the last pass
            $n = (int)$db->query('SELECT COUNT(*) FROM tags WHERE lvl=-3')->fetchColumn();
            if ($n === 0) return false;
            $rid = null; foreach (vtypes() as $ty) if (strcasecmp((string)($ty['name'] ?? ''), 'Resolution') === 0) { $rid = $ty['id'] ?? null; break; }
            if ($rid) {
                $q = $db->prepare('SELECT 1 FROM tags t WHERE t.lvl=-3 AND NOT EXISTS (SELECT 1 FROM tagkind tk WHERE tk.tag=t.tag AND tk.kind=?) LIMIT 1'); $q->execute([$rid]);
                if (!$q->fetchColumn()) return false;   // still in sync: no write statements on this request
            }
        }
        $changed = $db->exec("DELETE FROM tags WHERE lvl=-3 AND (video_id NOT IN (SELECT id FROM videos WHERE w>0 AND h>0) OR tag <> (SELECT $case FROM videos WHERE id=tags.video_id))");
        $changed += $db->exec("INSERT OR IGNORE INTO tags(video_id,tag,lvl) SELECT id, $case, -3 FROM videos WHERE w>0 AND h>0");   // (a tag of the same name that is yours stays yours)
        if ((int)$db->query('SELECT COUNT(*) FROM tags WHERE lvl=-3')->fetchColumn() > 0) {
            static $typed = false; if (!$typed) { $typed = true; require_once __DIR__.'/../../Shared/dict.php'; $types = vtypes(); [$rid, $nt] = dict_make_type($types, 'Resolution', '#c1a574', true); if ($nt) vtypes_save($nt);
                if ($rid) { $changed += $db->exec("INSERT OR IGNORE INTO tagkind(tag,kind) SELECT DISTINCT tag, '$rid' FROM tags WHERE lvl=-3"); } }
        }
        if ($changed) bump($db);
        $db->exec("INSERT OR REPLACE INTO meta(k,v) VALUES('vresdirty',0)");
        return true;
    } catch (Throwable $e2) { error_log('vres_sync: '.$e2->getMessage()); }
    return false;
}
/* ---- answer first, clean-up afterwards ----
   php -S has no fastcgi_finish_request(). api.php buffers the answer of every POST (and of ?a=rev); hub_finish_response() sends it WITH its length, so the browser stops
   waiting at once, and only then the slow work runs (the tag-rule pass, the library backup, a library scan). */
function hub_finish_response() {
    static $done = false; if ($done) return; $done = true;
    if (function_exists('fastcgi_finish_request')) { @fastcgi_finish_request(); return; }
    if (PHP_SAPI !== 'cli-server' || empty($GLOBALS['hub_ob']) || ob_get_level() !== $GLOBALS['hub_ob'] || headers_sent()) return;
    $b = (string)ob_get_clean(); ignore_user_abort(true);
    header('Content-Length: ' . strlen($b)); header('Connection: close'); echo $b;
    while (ob_get_level()) @ob_end_flush();   // also the buffer of router.php (it compresses big answers), then the web server sends the answer at once
    @flush();
}
function rev($db) { return (int)$db->query("SELECT v FROM meta WHERE k='rev'")->fetchColumn(); }
function bump($db) { $db->exec("INSERT INTO meta VALUES('rev',1) ON CONFLICT(k) DO UPDATE SET v=v+1"); }
// Watch positions shared by every device (storage/vstate.json): {"pos": {"<video id>": {"t": seconds, "d": length, "u": ms} | {"x": 1, "u": ms}}}. x = "forgotten" (kept 30 days so the other devices forget it too).
define('VSTATE', sess_file('vstate.json'));   // per session
function vlock() {   // serialises read-modify-write of vstate.json; released when the script ends
    $h = @fopen(dirname(VSTATE).'/.vlock', 'c'); if ($h) flock($h, LOCK_EX); return $h;
}
function vstate_load() { $d = is_file(VSTATE) ? json_decode((string)file_get_contents(VSTATE), true) : null; $d = is_array($d) ? $d : []; $d['pos'] = is_array($d['pos'] ?? null) ? $d['pos'] : []; return $d; }
function atomic_write($f, $data) {   // write to a temp file first, then swap it in: the backup is never half-written
    $t = $f.'.tmp';
    if (file_put_contents($t, $data, LOCK_EX) === false) return;
    if (!@rename($t, $f)) { @copy($t, $f); @unlink($t); }
}
function backup($db) { backup_drop($db); backup_now($db); }   // NOW: used where the backup must exist before something is removed (a deleted video keeps its tags / favourite in tags.json)
function backup_drop($db) { $GLOBALS['__bk_pending'] = array_values(array_filter($GLOBALS['__bk_pending'] ?? [], fn($p) => $p !== $db)); }
function backup_soon($db) {   // asks for a backup: many calls in one request (a bulk edit, an edit + the rename after it) = ONE real backup, made after the answer was sent
    foreach ($GLOBALS['__bk_pending'] ?? [] as $p) if ($p === $db) return;
    $GLOBALS['__bk_pending'][] = $db;
    static $hook = false; if (!$hook) { $hook = true; register_shutdown_function(function () { hub_finish_response(); backup_flush(); }); }
}
function backup_flush() {   // makes the asked backups now (also called before anything that edits the backup files by hand, so the order of events stays the same)
    $list = $GLOBALS['__bk_pending'] ?? []; $GLOBALS['__bk_pending'] = [];
    foreach ($list as $db) { try { backup_now($db); } catch (Throwable $e) {} }
}
function backup_write($f, $data) { if (@file_get_contents($f) !== $data) atomic_write($f, $data); }   // nothing is written when the file would not change
function backup_now($db) {
    // Merge instead of overwrite: entries of files that vanished are kept, so a unplugged drive or a moved folder never loses tags/favorites
    $old = is_file(BK) ? (json_decode(file_get_contents(BK), true) ?: []) : [];
    $tags = [];
    foreach ($db->query('SELECT v.path,t.tag FROM tags t JOIN videos v ON v.id=t.video_id WHERE t.lvl>=0') as $r) $tags[$r['path']][] = $r['tag'];
    $favs = []; foreach ($db->query('SELECT v.path,f.status,f.ts FROM favs f JOIN videos v ON v.id=f.video_id') as $r) $favs[$r['path']] = ['s' => (string)$r['status'], 't' => (int)$r['ts']];
    $fo = is_file(FAVBK) ? (json_decode(file_get_contents(FAVBK), true) ?: []) : [];
    foreach ($db->query('SELECT path FROM videos') as $r) {
        $old[$r['path']] = $tags[$r['path']] ?? [];
        if (isset($favs[$r['path']])) $fo[$r['path']] = $favs[$r['path']]; else unset($fo[$r['path']]);
    }
    if ($old) backup_write(BK, json_encode($old, JSON_UNESCAPED_UNICODE));
    backup_write(FAVBK, json_encode($fo, JSON_UNESCAPED_UNICODE));
}
function purge($db, $ids) {   // files that no longer exist: remove them (and their cached thumbnails/conversions) from the library
    if (!$ids) return;
    $in = implode(',', array_map('intval', $ids)); $b = __DIR__.'/../../storage/';
    foreach ($db->query("SELECT path FROM videos WHERE id IN($in)")->fetchAll(PDO::FETCH_COLUMN) as $p) foreach (['thumbs/'.md5($p).'.jpg', 'thumbs/'.md5($p).'.sprite.jpg', 'thumbs/'.md5($p).'.sprite.json', 'web/'.md5($p).'.mp4'] as $f) @unlink($b.$f);
    foreach (['videos' => 'id', 'tags' => 'video_id', 'favs' => 'video_id', 'recent' => 'video_id'] as $t => $c) $db->exec("DELETE FROM $t WHERE $c IN($in)");
    bump($db);
}
function words($s) {   // "Naruto_Shippuden (2007)" -> naruto, shippuden, 2007
    return array_values(array_unique(array_filter(preg_split('/[^\p{L}\p{N}]+/u', mb_strtolower($s)), fn($w) => mb_strlen($w) >= 2)));
}
function slug($s) {   // tag name: lowercase words joined by "-"; the booru style  sara_(genshin_impact)  (what the name dictionary writes for characters) is kept exactly as it is
    $l = mb_strtolower((string)$s); if (mb_strlen($l) <= 90 && preg_match('/^[\p{L}\p{N}]+(?:_[\p{L}\p{N}]+)*_\([\p{L}\p{N}]+(?:_[\p{L}\p{N}]+)*\)$/u', $l)) return $l;
    return mb_substr(trim(preg_replace('/[^\p{L}\p{N}]+/u', '-', $l), '-'), 0, 40);
}
function retag($db) {   // swap old one-word folder tags for whole-folder tags, keep hand-made tags
    $db->beginTransaction();
    $del = $db->prepare('DELETE FROM tags WHERE video_id=? AND tag=?'); $ins = $db->prepare('INSERT OR IGNORE INTO tags(video_id,tag,lvl) VALUES(?,?,0)');
    foreach ($db->query('SELECT id,path FROM videos')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $parts = explode('/', $r['path']); array_pop($parts);
        foreach ($parts as $d) foreach (words($d) as $w) $del->execute([$r['id'], $w]);
        foreach ($parts as $d) if ($s = slug($d)) $ins->execute([$r['id'], $s]);
    }
    bump($db); $db->commit(); backup_soon($db);
}
function relevel($db) {
    $db->beginTransaction(); $up = $db->prepare('UPDATE tags SET lvl=? WHERE video_id=? AND tag=?');
    foreach ($db->query('SELECT id,path FROM videos')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $parts = explode('/', $r['path']); array_pop($parts);
        foreach (array_reverse($parts, true) as $i => $d) if ($s = slug($d)) $up->execute([$i + 1, $r['id'], $s]);
    }
    bump($db); $db->commit();
}
function sweep_cache($db) {   // thumbnails / converted copies / failure markers of videos that no longer exist (at most every 10 minutes)
    global $root; $b = __DIR__.'/../../storage/'; $f = $b.'.lastsweep';
    if (!$root || !is_dir($root) || @filemtime($f) > time() - 600) return 0;
    if ((int)$db->query('SELECT COUNT(*) FROM videos')->fetchColumn() < 1) return 0;   // never sweep an empty library (drive unplugged?)
    touch($f); $keep = []; $n = 0;
    foreach ($db->query('SELECT path FROM videos') as $r) $keep[md5($r['path'])] = 1;
    foreach (['thumbs', 'web'] as $dir) foreach (glob($b.$dir.'/*') ?: [] as $file) {
        if (!preg_match('/^([0-9a-f]{32})(?:\.sprite)?\.[a-z0-9]+(\.fail)?$/', basename($file), $m)) continue;   // md5.jpg  md5.jpg.fail  md5.mp4
        if (isset($keep[$m[1]]) || time() - @filemtime($file) < 120) continue;
        if (@unlink($file)) $n++;
    }
    return $n;
}
function autoscan($db) {   // at most once a minute, so new files show up by themselves
    $f = __DIR__.'/../../storage/.lastscan';
    if (@filemtime($f) > time() - 60) return;
    touch($f); $n = scan($db); sweep_cache($db);
    if ($n > 0) { require_once __DIR__.'/sprite.php'; spritebg_start(true); }   // new files: their seek-bar previews are made in the background
}
function scan_prog($a) {   // storage/scanprog.json: what the library scan is doing right now (the page shows it as a pill)
    $f = __DIR__ . '/../../storage/scanprog.json'; $t = $f . '.' . getmypid() . '.tmp';
    if (@file_put_contents($t, json_encode($a)) !== false) @rename($t, $f);
}
function scan($db) {   // = scan_run() + progress reporting
    scan_prog(['run' => 1, 'n' => 0, 'added' => 0, 't' => time()]); $GLOBALS['scan_last'] = [];
    try { return scan_run($db); } finally { scan_prog(['run' => 0, 't' => time()] + ($GLOBALS['scan_last'] ?? [])); }
}
function scan_run($db) {
    backup_flush();   // (a backup asked for earlier in this request is made before the scan reads the backup files)
    global $root; if (!$root) return 0;
    $n = $rm = $cnt = 0; $seen = [];
    $bk = is_file(BK) ? (json_decode(file_get_contents(BK), true) ?: []) : [];
    $ins = $db->prepare('INSERT OR IGNORE INTO videos(path,name,size,mtime,sk) VALUES(?,?,?,?,?)');
    $tg  = $db->prepare('INSERT OR IGNORE INTO tags(video_id,tag,lvl) VALUES(?,?,?)');
    $fv  = $db->prepare('INSERT OR IGNORE INTO favs VALUES(?,?,?)');
    $ch  = $db->prepare('UPDATE videos SET size=?,mtime=?,pr=NULL WHERE path=? AND (size!=? OR ABS(mtime-?)>2)');
    $fb  = is_file(FAVBK) ? (json_decode(file_get_contents(FAVBK), true) ?: []) : [];
    require_once __DIR__.'/jobs.php'; $vskip = variants_paths();
    $batch = []; $changed = [];
    $flush = function () use ($db, &$batch, &$changed, &$n, $ins, $tg, $fv, $ch, $bk, $fb) {   // short write transactions, not one held during the whole folder walk
        if (!$batch) return;
        $db->beginTransaction();
        try {
            foreach ($batch as [$rel, $name, $sz, $mt]) {
                $ins->execute([$rel, $name, $sz, $mt, sortkey($rel)]);
                if ($ins->rowCount()) {
                    $n++; video_meta($db->lastInsertId(), $rel, $bk, $fb, $tg, $fv);
                } else {   // already known: was the file replaced by a different one?
                    $ch->execute([$sz, $mt, $rel, $sz, $mt]);
                    if ($ch->rowCount()) $changed[] = [$rel, $mt];
                }
            }
            $db->commit();
        } catch (Throwable $e) { if ($db->inTransaction()) $db->rollBack(); throw $e; }
        $batch = [];
        $b = __DIR__.'/../../storage/';
        foreach ($changed as [$rel, $mt]) {
            $h = md5($rel);
            @unlink($b."thumbs/$h.jpg"); @unlink($b."thumbs/$h.jpg.fail");
            $w = $b."web/$h.mp4"; if (is_file($w) && filemtime($w) < $mt) @unlink($w);   // old conversion of the previous file
        }
        $changed = [];
    };
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS | FilesystemIterator::FOLLOW_SYMLINKS), RecursiveIteratorIterator::LEAVES_ONLY, RecursiveIteratorIterator::CATCH_GET_CHILD) as $f) {
        $rel = str_replace('\\', '/', substr($f->getPathname(), strlen($root) + 1));
        if (isset($vskip[$rel])) continue;   // a resized copy (4K, 720p ...) that lives next to its original: not a separate video
        if (strpos($rel, 'converted_cache/') === 0 || strpos($rel, 'for delete/') === 0 ||   /* old bin location, still ignored */ !in_array(strtolower($f->getExtension()), EXTS)) continue;
        $seen[$rel] = 1; if (++$cnt % 100 === 0) scan_prog(['run' => 1, 'n' => $cnt, 'added' => $n, 't' => time()]);
        $batch[] = [$rel, $f->getBasename(), $f->getSize(), $f->getMTime()];
        if (count($batch) >= 200) $flush();
    }
    $flush();
    $db->beginTransaction();
    try {
        $gone = [];
        foreach ($db->query('SELECT id,path FROM videos')->fetchAll(PDO::FETCH_KEY_PAIR) as $id => $p) if (!isset($seen[$p])) {
            $top = "$root/".explode('/', $p)[0];   // an added folder whose drive is not there: keep its videos
            if ((is_link($top) && !is_dir($top)) || (is_dir($top) && count(@scandir($top) ?: []) <= 2)) continue;
            $gone[] = $id;
        }
        if ($gone && !$seen) {   // nothing found at all: only drop what belonged to a folder you removed on the Library page
            require_once __DIR__.'/../../Shared/folders.php'; $removed = fd_removed(); $q = $db->prepare('SELECT path FROM videos WHERE id=?');
            $gone = array_values(array_filter($gone, function ($id) use ($q, $removed) { $q->execute([$id]); $p = (string)$q->fetchColumn(); $q->closeCursor(); return isset($removed['videos/'.explode('/', $p)[0]]); }));
        }
        if ($gone) { $rm = count($gone); purge($db, $gone); }   // (an empty scan means the drive is probably unplugged: never wipe everything)
        if ($n || $rm) bump($db);
        $db->commit();
    } catch (Throwable $e) { if ($db->inTransaction()) $db->rollBack(); throw $e; }
    if ($n) backup_soon($db);
    $GLOBALS['scan_last'] = ['n' => $cnt, 'added' => $n, 'removed' => $rm];
    return $n;
}
function video_meta($id, $rel, $bk, $fb, $tg, $fv) {   // tags + favorite of a file that just joined the library: the tags you saved (tags.json / favs.json)
    foreach ($bk[$rel] ?? [] as $w) $tg->execute([$id, $w, 0]);   // only the tags YOU saved: a folder name no longer makes a tag (the name dictionary does the finding)
    if (isset($fb[$rel])) $fv->execute([$id, $fb[$rel]['s'] ?? '', $fb[$rel]['t'] ?? time()]);
}
function scan_one($db, $rel) {   // one file that came back from the recycle bin: in the library right away, not after the next scan
    backup_flush();
    global $root;
    if (!$root || !is_file("$root/$rel") || !in_array(strtolower(pathinfo($rel, PATHINFO_EXTENSION)), EXTS, true)) return false;
    $bk = is_file(BK) ? (json_decode(file_get_contents(BK), true) ?: []) : [];
    $fb = is_file(FAVBK) ? (json_decode(file_get_contents(FAVBK), true) ?: []) : [];
    $db->beginTransaction();
    $ins = $db->prepare('INSERT OR IGNORE INTO videos(path,name,size,mtime,sk) VALUES(?,?,?,?,?)');
    $ins->execute([$rel, basename($rel), (int)filesize("$root/$rel"), (int)filemtime("$root/$rel"), sortkey($rel)]);
    $new = $ins->rowCount() > 0;
    if ($new) video_meta($db->lastInsertId(), $rel, $bk, $fb, $db->prepare('INSERT OR IGNORE INTO tags(video_id,tag,lvl) VALUES(?,?,?)'), $db->prepare('INSERT OR IGNORE INTO favs VALUES(?,?,?)'));
    bump($db); $db->commit();
    return $new;
}
// Artist per video, written by hand: storage/vartists.json {"folder/video.mp4": "name"}. Keyed by path like the tag backup, so it follows renames and survives a rebuilt library.db.
function vart_map($new = null) { static $m = null; if ($new !== null) $m = $new; if ($m === null) $m = is_file(VART) ? (json_decode((string)@file_get_contents(VART), true) ?: []) : []; return $m; }
function vart_set_many(array $paths, $artist) {   // one artist for many videos at once ("" = remove it)
    $m = vart_map(); $t = trim(mb_substr(preg_replace('/\s+/u', ' ', str_replace(',', ' &', (string)$artist)), 0, 120));   // (no commas: the filter list sent by the browser is comma separated)
    foreach ($paths as $pa) { if ($t !== '') $m[$pa] = $t; else unset($m[$pa]); }
    atomic_write(VART, json_encode($m ?: new stdClass, JSON_UNESCAPED_UNICODE)); vart_map($m); vart_all(true);
    if ($t === '' && function_exists('vdict_artist_forget')) vdict_artist_forget($paths);   // you took the artist off: the dictionary does not put it back
}
function vart_all($reset = false) {   // the artist of every video: the one you set by hand, else the one the name dictionary found
    static $a = null; if ($reset) $a = null; if ($a !== null) return $a;
    $a = vart_map(); global $db; if (!$db) return $a;
    try { foreach ($db->query('SELECT v.path, d.artist FROM dartist d JOIN videos v ON v.id=d.video_id') as $r) if (!isset($a[$r['path']])) $a[$r['path']] = $r['artist']; } catch (Throwable $e) {}
    return $a;
}
function vart_set($path, $artist) { vart_set_many([$path], $artist); }
function vart_counts($db) {   // artist => number of videos that really exist, most videos first
    $am = vart_all(); if (!$am) return [];
    $ex = $db->prepare('SELECT path FROM videos WHERE path IN(SELECT value FROM json_each(?))'); $ex->execute([json_encode(array_keys($am), JSON_UNESCAPED_UNICODE)]); $ac = [];
    foreach ($ex->fetchAll(PDO::FETCH_COLUMN) as $pa) { $n = $am[$pa] ?? ''; if ($n !== '') $ac[$n] = ($ac[$n] ?? 0) + 1; }
    arsort($ac); return $ac;
}
function art_paths($needle) {   // the paths whose artist contains the text (any case)
    $needle = mb_strtolower($needle); $o = []; if ($needle === '') return $o;
    foreach (vart_all() as $pa => $a) if (mb_strpos(mb_strtolower($a), $needle) !== false) $o[] = $pa;
    return $o;
}
function backup_edit($fn) {   // rewrite the keys of tags.json + favs.json (renamed or erased paths), so old entries never come back on a new file
    backup_flush();   // a backup that was asked for earlier in this request is made first (same order as before)
    foreach ([BK, FAVBK, VART, __DIR__.'/../../storage/uploaders.json'] as $f) {
        if (!is_file($f)) continue;
        $d = json_decode(file_get_contents($f), true); if (!is_array($d)) continue;
        $o = []; foreach ($d as $p => $v) { $np = $fn((string)$p); if ($np !== null) $o[$np] = $v; }
        if ($o !== $d) atomic_write($f, json_encode($o ?: new stdClass, JSON_UNESCAPED_UNICODE));
    }
}
function backup_defer() {   // a big sort: backup_move() only queues the renames until backup_move_flush(), which does them all in ONE pass over the backup files (it used to rewrite them for every single file)
    if (!isset($GLOBALS['__bk_defer'])) { $GLOBALS['__bk_defer'] = []; static $hook = false; if (!$hook) { $hook = true; register_shutdown_function('backup_move_flush'); } }
}
function backup_move_flush() {
    $pairs = $GLOBALS['__bk_defer'] ?? null; unset($GLOBALS['__bk_defer']); if (!$pairs) return;
    backup_edit(function ($p) use ($pairs) {
        if (isset($pairs[$p])) return $pairs[$p];
        $seg = explode('/', $p); for ($k = count($seg) - 1; $k >= 1; $k--) { $pre = implode('/', array_slice($seg, 0, $k)); if (isset($pairs[$pre])) return $pairs[$pre].substr($p, strlen($pre)); }
        return $p;
    });
}
function backup_move($old, $new) {   // a file or folder was renamed: its saved tags / favorite follow it
    if ($old === $new) return;
    if (isset($GLOBALS['__bk_defer'])) { $GLOBALS['__bk_defer'][$old] = $new; return; }
    backup_edit(fn($p) => ($p === $old || strncmp($p, "$old/", strlen($old) + 1) === 0) ? $new.substr($p, strlen($old)) : $p);
}
