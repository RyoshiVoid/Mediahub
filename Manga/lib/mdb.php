<?php
// The manga library as a database: every category / series / chapter / gallery has an id that survives renames and moves.
//   storage/manga/<category>/<...>/<folder with pictures>
//   category   = every folder at the top (never grouped across categories)
//   chapter    = a folder with pictures (or a .cbz / .zip) - the walk goes down until it finds one
//   series     = a folder whose sub-folders are chapters (its own loose pictures are ignored: they can be its icon: cover.jpg / folder.jpg / poster.jpg)
//   gallery    = a chapter that sits directly in its category (the nhentai case)
//   vseries    = chapters that sit loose in a category but belong together ("Title 1", "Title ch2"): grouped on screen only, nothing moves on disk
require_once __DIR__.'/fs.php';
require_once __DIR__.'/../../Shared/nameparse.php';
require_once __DIR__.'/../../Shared/dict.php';
const MDB_V = 1;
function mdb() {
    static $db = null; if ($db) return $db;
    $db = new PDO('sqlite:'.sroot().'/manga.db'); $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $db->exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL');
    $db->exec("CREATE TABLE IF NOT EXISTS nodes(id INTEGER PRIMARY KEY, path TEXT UNIQUE, kind TEXT, cat TEXT, parent INTEGER, title TEXT, num REAL, pages INTEGER DEFAULT 0, mtime INTEGER DEFAULT 0, fp TEXT, virt INTEGER DEFAULT 0, seen INTEGER DEFAULT 0);
              CREATE INDEX IF NOT EXISTS n_parent ON nodes(parent); CREATE INDEX IF NOT EXISTS n_cat ON nodes(cat);
              CREATE TABLE IF NOT EXISTS cats(name TEXT PRIMARY KEY, mode TEXT);
              CREATE TABLE IF NOT EXISTS gov(id INTEGER PRIMARY KEY, grp TEXT);                                  -- one loose chapter: forced into the group with this key, or '-' = never grouped
              CREATE TABLE IF NOT EXISTS gal(cat TEXT, from_key TEXT, to_key TEXT, PRIMARY KEY(cat, from_key));   -- merged groups: everything that would be group from_key is group to_key
              CREATE TABLE IF NOT EXISTS gtitle(cat TEXT, key TEXT, title TEXT, PRIMARY KEY(cat, key));          -- a group's name chosen by hand");
    return $db;
}
function m_leafpics($dir) { $n = 0; $first = ''; $last = ''; $sz = 0; foreach (natList($dir) as $f) if (is_file("$dir/$f") && in_array(strtolower(pathinfo($f, PATHINFO_EXTENSION)), array_merge(IMG, ['pdf']), true)) { $n++; $sz += (int)@filesize("$dir/$f"); if ($first === '') $first = $f; $last = $f; } return [$n, $first.'|'.$last.'|'.$sz]; }   // (the sizes tell two chapters with the same file names apart)
function m_realpics($dir) {   // pictures right inside a folder that are real pages (cover.jpg / folder.jpg / poster.jpg / thumb.jpg are only icons)
    $n = 0; foreach (natList($dir) as $f) if (is_file("$dir/$f") && in_array(strtolower(pathinfo($f, PATHINFO_EXTENSION)), array_merge(IMG, ['pdf']), true) && !preg_match('/^(cover|folder|poster|thumb|icon)\.[a-z0-9]+$/i', $f)) $n++;
    return $n;
}
function m_kids($dir) {   // [dirs, archives]
    $d = []; $a = [];
    foreach (natList($dir) as $n) { $f = "$dir/$n"; if (is_dir($f)) $d[] = $n; elseif (isArc($n)) $a[] = $n; }
    return [$d, $a];
}
function m_hasleaf($dir, $depth = 6) {   // is there a picture folder (or archive) somewhere below?
    [$d, $a] = m_kids($dir); if ($a) return true;
    foreach ($d as $n) { if (m_leafpics("$dir/$n")[0] > 0 || ($depth > 0 && m_hasleaf("$dir/$n", $depth - 1))) return true; }
    return false;
}
function mdb_catmode($c) {
    $q = mdb()->prepare('SELECT mode FROM cats WHERE name=?'); $q->execute([$c]); $m = $q->fetchColumn();
    return $m ?: (preg_match('/nhentai|doujin|hentai|gallery|galleries/i', $c) ? 'gallery' : 'series');   // default guess; change it per category (setmode)
}
function mdb_fresh($rel) {   // does the index know exactly the picture folders / archives that are directly inside $rel? (false = something was added, moved or removed since the last scan)
    $db = mdb(); $dir = $rel === '' ? mroot() : safeDir($rel); if (!$dir || !is_dir($dir)) return true;
    if (time() - (int)@filemtime(sroot().'/manga.db') < 3) return true;   // just scanned: do not scan again and again
    $pre = $rel === '' ? '' : $rel.'/'; $q = $db->prepare("SELECT path FROM nodes WHERE path LIKE ? ESCAPE '!' AND path NOT LIKE '@v/%'"); $q->execute([str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $pre).'%']); $known = [];
    foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $p) { $rest = substr($p, strlen($pre)); if ($rest !== '') $known[explode('/', $rest, 2)[0]] = 1; }
    [$kd, $ka] = m_kids($dir); $disk = array_flip(array_merge($kd, $ka));
    foreach ($disk as $n => $_) if (!isset($known[$n]) && (isArc($n) || m_leafpics("$dir/$n")[0] > 0 || m_hasleaf("$dir/$n"))) return false;   // a new gallery / series
    foreach ($known as $n => $_) if (!isset($disk[$n])) return false;   // something the index still lists is gone
    return true;
}
function mdb_dict_names() {   // normalised names of the dictionary's franchises / characters (and their folder names): folders called like that group galleries, they are not a series
    static $s = null; if ($s !== null) return $s; $s = [];
    try { if (is_file(dirname(__DIR__, 2).'/database/dict.db') || is_file(dirname(__DIR__, 2).'/storage/database/dict.db') || is_file(dirname(__DIR__, 2).'/storage/dict.db')) { require_once __DIR__.'/../../Shared/dict.php'; foreach (dict_db()->query("SELECT name,folder FROM entries WHERE type IN ('franchise','character')") as $r) { foreach ([$r['name'], $r['folder']] as $n) if ($n) $s[dict_norm($n)] = 1; } } } catch (Throwable $e) {}
    return $s;
}
function mdb_franchise_names() {   // only the franchises (their sub folders are characters)
    static $s = null; if ($s !== null) return $s; $s = [];
    try { if (is_file(dirname(__DIR__, 2).'/database/dict.db') || is_file(dirname(__DIR__, 2).'/storage/database/dict.db') || is_file(dirname(__DIR__, 2).'/storage/dict.db')) { require_once __DIR__.'/../../Shared/dict.php'; foreach (dict_db()->query("SELECT name,folder FROM entries WHERE type='franchise'") as $r) foreach ([$r['name'], $r['folder']] as $n) if ($n) $s[dict_norm($n)] = 1; } } catch (Throwable $e) {}
    return $s;
}
function mdb_leaf_row($old, $rel, $dir, $cat, $parentPath, $isArc) {
    $m = (int)@filemtime($dir); $o = $old[$rel] ?? null;
    if ($o && (int)$o['mtime'] === $m && $o['fp'] !== null) { $pages = (int)$o['pages']; $fp = $o['fp']; }
    elseif ($isArc) { $z = zipImages($dir); $pages = count($z); $fp = md5($pages.'|'.(int)@filesize($dir).'|'.($z[0] ?? '')); }
    else { [$pages, $fl] = m_leafpics($dir); $fp = md5($pages.'|'.$fl); }
    return ['kind' => 'chapter', 'cat' => $cat, 'parentPath' => $parentPath, 'title' => preg_replace('/\.(cbz|zip)$/i', '', basename($rel)), 'pages' => $pages, 'mtime' => $m, 'fp' => $fp];
}
function mdb_walk_rows(&$new, $old, $rel, $dir, $cat, $seriesPath, $inColl = false) {   // $dir = a folder below the category
    if (m_realpics($dir) >= 3) { $new[$rel] = mdb_leaf_row($old, $rel, $dir, $cat, $seriesPath, false); return; }   // it has its own pages (plus maybe an "extra" folder): a chapter, not a series
    [$kd, $ka] = m_kids($dir); $chapDirs = array_filter($kd, fn($n) => m_leafpics("$dir/$n")[0] > 0 || m_hasleaf("$dir/$n"));
    if ($chapDirs || $ka) {   // a series (or a volume inside one): the folders / archives below are its chapters
        if ($seriesPath === null && ($inColl || isset(mdb_dict_names()[dict_norm(basename($rel))]))) {   // "Honkai Star Rail" / "Robin": a collection. Its galleries stay standalone, sub-folders are looked at on their own
            foreach ($ka as $n) $new["$rel/$n"] = mdb_leaf_row($old, "$rel/$n", "$dir/$n", $cat, null, true);
            foreach ($chapDirs as $n) { if (m_realpics("$dir/$n") >= 3 || (m_leafpics("$dir/$n")[0] > 0 && !m_hasleaf("$dir/$n", 0))) $new["$rel/$n"] = mdb_leaf_row($old, "$rel/$n", "$dir/$n", $cat, null, false); else mdb_walk_rows($new, $old, "$rel/$n", "$dir/$n", $cat, null, isset(mdb_franchise_names()[dict_norm(basename($rel))])); }   // (a folder right inside a franchise folder is a character: a collection too)
            return;
        }
        if ($seriesPath === null) { $seriesPath = $rel; $new[$rel] = ['kind' => 'series', 'cat' => $cat, 'parentPath' => null, 'title' => basename($rel), 'pages' => 0, 'mtime' => (int)@filemtime($dir), 'fp' => null]; }
        foreach ($ka as $n) $new["$rel/$n"] = mdb_leaf_row($old, "$rel/$n", "$dir/$n", $cat, $seriesPath, true);
        foreach ($chapDirs as $n) mdb_walk_rows($new, $old, "$rel/$n", "$dir/$n", $cat, $seriesPath);
        return;
    }
    $new[$rel] = mdb_leaf_row($old, $rel, $dir, $cat, $seriesPath, false);   // pictures (or nothing) here: a chapter
}
function mdb_top_child_rows(&$new, $old, $rel, $dir) {
    if (isArc(basename($rel)) && is_file($dir)) { $new[$rel] = mdb_leaf_row($old, $rel, $dir, '', null, true); return; }   // a .cbz / .zip right in the library: a chapter that is in no category
    if (!is_dir($dir)) return;
    if (m_leafpics($dir)[0] > 0 && !m_hasleaf($dir)) { $new[$rel] = mdb_leaf_row($old, $rel, $dir, '', null, false); return; }   // a folder of pictures right in the library (no sub-folder with pictures): a chapter, not a category
    $new[$rel] = ['kind' => 'category', 'cat' => $rel, 'parentPath' => null, 'title' => basename($rel), 'pages' => 0, 'mtime' => (int)@filemtime($dir), 'fp' => null];
    [$kd, $ka] = m_kids($dir);
    foreach ($ka as $n) $new["$rel/$n"] = mdb_leaf_row($old, "$rel/$n", "$dir/$n", $rel, null, true);
    foreach ($kd as $n) mdb_cat_child_rows($new, $old, $rel, "$rel/$n", "$dir/$n");
}
function mdb_cat_child_rows(&$new, $old, $cat, $rel, $dir) {
    if (isArc(basename($rel))) { $new[$rel] = mdb_leaf_row($old, $rel, $dir, $cat, null, true); return; }
    if (!is_dir($dir)) return;
    if (m_realpics($dir) >= 3 || (m_leafpics($dir)[0] > 0 && !m_hasleaf($dir, 0))) { $new[$rel] = mdb_leaf_row($old, $rel, $dir, $cat, null, false); return; }
    if (m_hasleaf($dir) || m_leafpics($dir)[0] > 0) mdb_walk_rows($new, $old, $rel, $dir, $cat, null);
}
function mdb_series_child_rows(&$new, $old, $cat, $seriesPath, $rel, $dir) {
    if (isArc(basename($rel))) { $new[$rel] = mdb_leaf_row($old, $rel, $dir, $cat, $seriesPath, true); return; }
    if (is_dir($dir) && (m_leafpics($dir)[0] > 0 || m_hasleaf($dir))) mdb_walk_rows($new, $old, $rel, $dir, $cat, $seriesPath);
}
function mdb_collection_child_rows(&$new, $old, $cat, $rel, $dir, $inColl) {
    if (isArc(basename($rel))) { $new[$rel] = mdb_leaf_row($old, $rel, $dir, $cat, null, true); return; }
    if (!is_dir($dir)) return;
    if (m_realpics($dir) >= 3 || (m_leafpics($dir)[0] > 0 && !m_hasleaf($dir, 0))) { $new[$rel] = mdb_leaf_row($old, $rel, $dir, $cat, null, false); return; }
    if (m_leafpics($dir)[0] > 0 || m_hasleaf($dir)) mdb_walk_rows($new, $old, $rel, $dir, $cat, null, $inColl);
}
function mdb_scan() {
    $db = mdb(); $root = mroot(); if (!$root || !mlive()) return ['error' => 'The manga folder is empty or not reachable'];
    $t = time(); $stat = ['added' => 0, 'moved' => 0, 'gone' => 0, 'chapters' => 0];
    $old = []; foreach ($db->query('SELECT id,path,kind,mtime,pages,fp FROM nodes WHERE path NOT LIKE "@v/%"') as $r) $old[$r['path']] = $r;
    $new = [];   // path => row to write
    foreach (natList($root) as $c) mdb_top_child_rows($new, $old, $c, "$root/$c");
    // ids: a path that is already known keeps its id; a folder that vanished and one that appeared with the same pictures = a move (the id travels along)
    $gone = array_diff_key($old, $new); $fresh = array_diff_key($new, $old); $byfp = [];
    foreach ($gone as $p => $r) if ($r['kind'] === 'chapter' && $r['fp']) $byfp[$r['fp']][] = $p;
    $db->beginTransaction();
    $ins = $db->prepare('INSERT INTO nodes(path,kind,cat,title,pages,mtime,fp,seen) VALUES(?,?,?,?,?,?,?,?)');
    $upd = $db->prepare('UPDATE nodes SET path=?,kind=?,cat=?,title=?,pages=?,mtime=?,fp=?,seen=?,virt=0 WHERE id=?');
    foreach ($new as $p => $r) {
        if (isset($old[$p])) { $id = (int)$old[$p]['id']; }
        elseif ($r['kind'] === 'chapter' && $r['fp'] && count($byfp[$r['fp']] ?? []) === 1 && ($op = $byfp[$r['fp']][0]) && isset($gone[$op])) { $id = (int)$gone[$op]['id']; unset($gone[$op]); $byfp[$r['fp']] = []; $stat['moved']++; }
        else $id = 0;
        if ($id) $upd->execute([$p, $r['kind'], $r['cat'], $r['title'], $r['pages'], $r['mtime'], $r['fp'], $t, $id]);
        else { $ins->execute([$p, $r['kind'], $r['cat'], $r['title'], $r['pages'], $r['mtime'], $r['fp'], $t]); $stat['added']++; }
    }
    foreach ($gone as $r) { $db->prepare('DELETE FROM nodes WHERE id=?')->execute([$r['id']]); $stat['gone']++; }
    $ids = []; foreach ($db->query('SELECT id,path FROM nodes WHERE path NOT LIKE "@v/%"') as $r) $ids[$r['path']] = (int)$r['id'];
    $setp = $db->prepare('UPDATE nodes SET parent=?, num=?, virt=0 WHERE id=?');
    foreach ($new as $p => $r) { $pid = $r['parentPath'] !== null ? ($ids[$r['parentPath']] ?? null) : null; $k = $r['kind'] === 'chapter' ? ch_key($r['title']) : null; $setp->execute([$pid, $k['num'] ?? null, $ids[$p]]); }
    mdb_group($db);
    $db->commit(); $stat['chapters'] = (int)$db->query("SELECT COUNT(*) FROM nodes WHERE kind='chapter'")->fetchColumn();
    return $stat;
}
function mdb_scan_changed($rel) {   // only one directory changed: scan its added / removed direct children, not the whole library
    $rel = trim(str_replace('\\', '/', (string)$rel), '/'); $db = mdb();
    $dir = $rel === '' ? mroot() : safeDir($rel); $stat = ['added' => 0, 'moved' => 0, 'gone' => 0, 'chapters' => 0];
    if (!$dir || !is_dir($dir)) return $stat;
    $esc = fn($s) => str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $s);
    $pre = $rel === '' ? '' : $rel.'/';
    $q = $db->prepare("SELECT path FROM nodes WHERE path LIKE ? ESCAPE '!' AND path NOT LIKE '@v/%'"); $q->execute([$esc($pre).'%']); $known = [];
    foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $p) { $rest = substr($p, strlen($pre)); if ($rest !== '') $known[explode('/', $rest, 2)[0]] = 1; }
    [$kd, $ka] = m_kids($dir); $disk = array_flip(array_merge($kd, $ka));
    $added = array_keys(array_diff_key($disk, $known)); $removed = array_keys(array_diff_key($known, $disk));
    if (!$added && !$removed) return $stat;

    $cat = $rel === '' ? '' : explode('/', $rel)[0]; $ctx = 'full'; $seriesPath = null; $inColl = false;
    if ($rel === '') $ctx = 'top';
    else {
        $q = $db->prepare('SELECT kind,path FROM nodes WHERE path=?'); $q->execute([$rel]); $row = $q->fetch(PDO::FETCH_ASSOC);
        if ($row) {
            if ($row['kind'] === 'category') {
                if (strpos($rel, '/') === false && !(m_leafpics($dir)[0] > 0 && !m_hasleaf($dir))) $ctx = 'category';
            } elseif ($row['kind'] === 'series') {
                if (substr_count($rel, '/') === 1 && !isset(mdb_dict_names()[dict_norm(basename($rel))]) && !(m_realpics($dir) >= 3) && !(m_leafpics($dir)[0] > 0 && !m_hasleaf($dir, 0)) && (m_hasleaf($dir) || m_leafpics($dir)[0] > 0)) { $ctx = 'series'; $seriesPath = $rel; }
            } elseif ($row['kind'] === 'chapter') {
                if (m_realpics($dir) >= 3) $ctx = 'none';   // a chapter with its own pages stays a chapter, whatever folders sit beside them
            }
        } else {
            $segs = explode('/', $rel); $anc = null;
            for ($i = count($segs) - 1; $i >= 1; $i--) {
                $q->execute([implode('/', array_slice($segs, 0, $i))]); $r = $q->fetch(PDO::FETCH_ASSOC);
                if ($r) { $anc = $r; break; }
            }
            if ($anc) {
                if ($anc['kind'] === 'category') {
                    $leafy = m_realpics($dir) >= 3 || (m_leafpics($dir)[0] > 0 && !m_hasleaf($dir, 0));
                    if (count($segs) === 2) $ctx = (!$leafy && isset(mdb_dict_names()[dict_norm(basename($rel))]) && (m_hasleaf($dir) || m_leafpics($dir)[0] > 0)) ? 'collection' : 'category_child';
                    elseif (count($segs) === 3) {
                        $basePath = $cat.'/'.$segs[1]; $baseDir = safeDir($basePath);
                        $baseColl = $baseDir && isset(mdb_dict_names()[dict_norm(basename($basePath))]) && !(m_realpics($baseDir) >= 3) && !(m_leafpics($baseDir)[0] > 0 && !m_hasleaf($baseDir, 0)) && (m_hasleaf($baseDir) || m_leafpics($baseDir)[0] > 0);
                        if ($baseColl && !$leafy && (m_hasleaf($dir) || m_leafpics($dir)[0] > 0) && (isset(mdb_franchise_names()[dict_norm(basename($basePath))]) || isset(mdb_dict_names()[dict_norm(basename($rel))]))) $ctx = 'collection';
                    }
                } elseif ($anc['kind'] === 'series') {
                    if (!(m_realpics($dir) >= 3)) { $ctx = 'series'; $seriesPath = $anc['path']; }
                } elseif ($anc['kind'] === 'chapter') $ctx = 'none';
            }
        }
    }
    if ($ctx === 'full') return mdb_scan();
    if ($ctx === 'none') {
        if (m_realpics($dir) >= 3) { $q = $db->prepare('UPDATE nodes SET mtime=?, seen=? WHERE path=?'); $q->execute([(int)@filemtime($dir), time(), $rel]); }
        $stat['chapters'] = (int)$db->query("SELECT COUNT(*) FROM nodes WHERE kind='chapter'")->fetchColumn();
        return $stat;
    }

    $oldRows = []; $new = [];
    if ($ctx === 'category_child') {   // an unknown folder right inside a category: scan this folder (not the library) so it becomes a series / gallery / collection
        $q = $db->prepare("SELECT id,path,kind,mtime,pages,fp,cat FROM nodes WHERE path=? OR path LIKE ? ESCAPE '!'");
        $q->execute([$rel, $esc($rel).'/%']);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $oldRows[$r['path']] = $r;
        mdb_cat_child_rows($new, $oldRows, $cat, $rel, $dir);
    } else {
        if ($removed) {
            foreach ($removed as $n) {
                $rp = $pre.$n; $q = $db->prepare("SELECT id,path,kind,mtime,pages,fp,cat FROM nodes WHERE path=? OR path LIKE ? ESCAPE '!'");
                $q->execute([$rp, $esc($rp).'/%']);
                foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $oldRows[$r['path']] = $r;
            }
        }
        foreach ($added as $n) {
            $cp = $rel === '' ? $n : "$rel/$n"; $dp = "$dir/$n";
            if ($ctx === 'top') mdb_top_child_rows($new, [], $cp, $dp);
            elseif ($ctx === 'category') mdb_cat_child_rows($new, [], $cat, $cp, $dp);
            elseif ($ctx === 'series') mdb_series_child_rows($new, [], $cat, $seriesPath, $cp, $dp);
            elseif ($ctx === 'collection') { $inColl = isset(mdb_franchise_names()[dict_norm(basename($rel))]); mdb_collection_child_rows($new, [], $cat, $cp, $dp, $inColl); }
        }
    }

    $oldNew = array_intersect_key($oldRows, $new); $gone = array_diff_key($oldRows, $new); $byfp = [];
    foreach ($gone as $p => $r) if ($r['kind'] === 'chapter' && $r['fp']) $byfp[$r['fp']][] = $p;
    $t = time(); $db->beginTransaction();
    $ins = $db->prepare('INSERT INTO nodes(path,kind,cat,title,pages,mtime,fp,seen) VALUES(?,?,?,?,?,?,?,?)');
    $upd = $db->prepare('UPDATE nodes SET path=?,kind=?,cat=?,title=?,pages=?,mtime=?,fp=?,seen=?,virt=0 WHERE id=?');
    $newIds = [];
    foreach ($new as $p => $r) {
        if (isset($oldNew[$p])) $id = (int)$oldNew[$p]['id'];
        elseif ($r['kind'] === 'chapter' && $r['fp'] && count($byfp[$r['fp']] ?? []) === 1 && ($op = $byfp[$r['fp']][0]) && isset($gone[$op])) { $id = (int)$gone[$op]['id']; unset($gone[$op]); $byfp[$r['fp']] = []; $stat['moved']++; }
        else $id = 0;
        if ($id) $upd->execute([$p, $r['kind'], $r['cat'], $r['title'], $r['pages'], $r['mtime'], $r['fp'], $t, $id]);
        else { $ins->execute([$p, $r['kind'], $r['cat'], $r['title'], $r['pages'], $r['mtime'], $r['fp'], $t]); $id = (int)$db->lastInsertId(); $stat['added']++; }
        $newIds[$p] = $id;
    }
    $del = $db->prepare('DELETE FROM nodes WHERE id=?');
    foreach ($gone as $r) { $del->execute([$r['id']]); $stat['gone']++; }
    $setp = $db->prepare('UPDATE nodes SET parent=?, num=?, virt=0 WHERE id=?'); $getid = $db->prepare('SELECT id FROM nodes WHERE path=?'); $pidCache = $newIds;
    foreach ($new as $p => $r) {
        $pid = null;
        if ($r['parentPath'] !== null) {
            $pp = $r['parentPath'];
            if (array_key_exists($pp, $pidCache)) $pid = $pidCache[$pp];
            else { $getid->execute([$pp]); $v = $getid->fetchColumn(); $pidCache[$pp] = $v === false ? null : (int)$v; $pid = $pidCache[$pp]; }
        }
        $k = $r['kind'] === 'chapter' ? ch_key($r['title']) : null;
        $setp->execute([$pid, $k['num'] ?? null, $newIds[$p]]);
    }
    $touch = [];
    if ($ctx === 'category' || $ctx === 'series') $touch[$rel] = $dir;
    if ($ctx === 'category_child' || $ctx === 'collection') { $cdir = mroot().'/'.$cat; if (is_dir($cdir)) $touch[$cat] = $cdir; }
    if ($ctx === 'series' && $seriesPath !== null && $seriesPath !== $rel) { $sdir = safeDir($seriesPath); if ($sdir) $touch[$seriesPath] = $sdir; }
    $updm = $db->prepare("UPDATE nodes SET mtime=? WHERE path=? AND kind IN ('category','series')");
    foreach ($touch as $tp => $td) $updm->execute([(int)@filemtime($td), $tp]);
    mdb_group($db);
    $db->commit(); $stat['chapters'] = (int)$db->query("SELECT COUNT(*) FROM nodes WHERE kind='chapter'")->fetchColumn();
    return $stat;
}
function mdb_vkey($t) { return mb_strtolower(preg_replace('/[^\p{L}\p{N}]+/u', '', (string)$t)); }
function mdb_vfind($rel) {   // "Category/Group title" (how a grouped series is named in favourites, tags and the editor) -> its node row, or null
    $rel = trim(str_replace('\\', '/', (string)$rel), '/'); if (substr_count($rel, '/') !== 1) return null;
    [$c, $t] = explode('/', $rel, 2);
    $q = mdb()->prepare("SELECT * FROM nodes WHERE kind='vseries' AND cat=? AND title=?"); $q->execute([$c, $t]); return $q->fetch(PDO::FETCH_ASSOC) ?: null;
}
function mdb_group($db) {   // loose chapters of one category that belong together become a (virtual) series. Recomputed from scratch each time; by-hand choices (gov / gal / gtitle) win over the names.
    $db->exec("UPDATE nodes SET parent=NULL, virt=0 WHERE kind='chapter' AND virt=1");
    $ov = []; foreach ($db->query('SELECT id,grp FROM gov') as $r) $ov[(int)$r['id']] = (string)$r['grp'];
    $al = []; foreach ($db->query('SELECT cat,from_key,to_key FROM gal') as $r) $al[$r['cat']][$r['from_key']] = $r['to_key'];
    $gt = []; foreach ($db->query('SELECT cat,key,title FROM gtitle') as $r) $gt[$r['cat']][$r['key']] = $r['title'];
    $dead = array_diff(array_keys($ov), array_map('intval', $db->query("SELECT id FROM nodes WHERE kind='chapter'")->fetchAll(PDO::FETCH_COLUMN)));
    foreach ($dead as $id) $db->prepare('DELETE FROM gov WHERE id=?')->execute([$id]);   // the chapter is gone for good
    $cats = $db->query("SELECT DISTINCT cat FROM nodes WHERE kind='chapter' AND parent IS NULL")->fetchAll(PDO::FETCH_COLUMN);
    foreach ($cats as $c) {
        if ($c === '' || mdb_catmode($c) !== 'series') continue;   // chapters that sit right in the library are never grouped
        $res = function ($k) use ($al, $c) { for ($h = 0; $h < 6 && isset($al[$c][$k]); $h++) $k = $al[$c][$k]; return $k; };
        $real = []; $q = $db->prepare("SELECT id,title FROM nodes WHERE kind='series' AND cat=?"); $q->execute([$c]);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) { $k = ch_key($r['title'].' 0'); $real[$k['key'] ?? ''] = (int)$r['id']; }
        $groups = []; $forced = []; $q = $db->prepare("SELECT id,title,path FROM nodes WHERE kind='chapter' AND parent IS NULL AND cat=?"); $q->execute([$c]);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $id = (int)$r['id']; $k = ch_key(basename($r['path']));
            if (isset($ov[$id])) { if ($ov[$id] === '-') continue; $key = $res($ov[$id]); $forced[$key] = 1; $groups[$key][] = [$id, $gt[$c][$key] ?? ($k['base'] ?? $key), $k['num'] ?? 0.0]; continue; }
            if ($k) { $key = $res($k['key']); if ($key !== $k['key']) $forced[$key] = 1; $groups[$key][] = [$id, $k['base'], $k['num']]; }
        }
        $setp = $db->prepare('UPDATE nodes SET parent=?, num=?, virt=1 WHERE id=?');
        foreach ($groups as $key => $mem) {
            if ($key === '') continue;
            if (isset($real[$key])) $sid = $real[$key];   // "Title 5" next to a folder called "Title": it belongs to that series
            elseif (count($mem) >= 2 || isset($forced[$key]) || isset($gt[$c][$key])) {   // the same grouped series keeps its id (and its name) from scan to scan
                $vp = '@v/'.$c.'/'.$key; $e = $db->prepare('SELECT id,title FROM nodes WHERE path=?'); $e->execute([$vp]); $ex = $e->fetch(PDO::FETCH_ASSOC);
                $base = array_count_values(array_column($mem, 1)); arsort($base); $title = $gt[$c][$key] ?? ($ex ? $ex['title'] : array_key_first($base));   // the name never flips by itself once it exists
                if ($ex) { $sid = (int)$ex['id']; $db->prepare('UPDATE nodes SET title=?,seen=? WHERE id=?')->execute([$title, time(), $sid]); }
                else { $db->prepare("INSERT INTO nodes(path,kind,cat,title,virt,seen) VALUES(?,?,?,?,1,?)")->execute([$vp, 'vseries', $c, $title, time()]); $sid = (int)$db->lastInsertId(); }
            } else continue;
            foreach ($mem as [$id, , $num]) $setp->execute([$sid, $num, $id]);
        }
    }
    $db->exec("DELETE FROM nodes WHERE kind='vseries' AND id NOT IN (SELECT parent FROM nodes WHERE parent IS NOT NULL)");
}
