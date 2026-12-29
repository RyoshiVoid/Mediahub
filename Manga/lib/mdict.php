<?php
// Tags + artist of the name dictionary (Shared/dict.php) for every series / chapter / gallery of the manga library (ids: lib/mdb.php).
//   dtags(node_id, tag, why)   tags: category -> type "Categories", franchise -> type "Franchise", character -> type "Characters"   (both can be recoloured / renamed like your own types)
//   dartist(node_id, artist)   the ARTIST of the folder (an artist is never a tag). What you set by hand (martists.json) always wins.
// "Never tag this here" (a tag or the artist you took off) is kept in dict.db as target "m:<node id>".
require_once __DIR__.'/mdb.php';
require_once __DIR__.'/../../Shared/dict.php';
require_once __DIR__.'/../../Shared/nameparse.php';
function mdict_db() {
    $db = mdb(); static $ok = false;
    if (!$ok) { $db->exec("CREATE TABLE IF NOT EXISTS dtags(node_id INTEGER, tag TEXT, why TEXT, PRIMARY KEY(node_id,tag)); CREATE TABLE IF NOT EXISTS dartist(node_id INTEGER PRIMARY KEY, artist TEXT, why TEXT);
                CREATE TABLE IF NOT EXISTS dfp(node_id INTEGER PRIMARY KEY, fp INTEGER); CREATE TABLE IF NOT EXISTS dmeta(k TEXT PRIMARY KEY, v TEXT);"); $ok = true; }
    return $db;
}
function mdict_sources($path) {   // folder names above + the chapter's own name; nhentai names also give parody / artist / circle
    $parts = explode('/', $path); $name = array_pop($parts); $s = [];
    foreach ($parts as $p) $s[] = ['text' => $p, 'label' => 'folder “'.$p.'”', 'role' => 'folder'];
    if (preg_match('/^\[\d{3,7}\]/', $name)) { $x = nh_parse($name); foreach ([['parody', 'parody in the name'], ['artist', 'artist in the name'], ['circle', 'circle in the name']] as [$k, $l]) if (!empty($x[$k])) $s[] = ['text' => $x[$k], 'label' => $l]; $s[] = ['text' => $x['title'], 'label' => 'title']; }
    else $s[] = ['text' => preg_replace('/\.(cbz|zip)$/i', '', $name), 'label' => 'folder name'];
    return $s;
}
function mdict_prepare($rel = '') {   // make sure the ids exist for what is on disk, then bring the dictionary tags up to date
    $db = mdb(); if (!(int)$db->query('SELECT COUNT(*) FROM nodes')->fetchColumn()) mdb_scan(); elseif ($rel !== '' && !mdb_fresh($rel)) mdb_scan_changed($rel);
    return mdict_sync();
}
function mdict_sync($force = false) {
    $db = mdict_db(); $dd = dict_db(); $n = (int)$dd->query('SELECT COUNT(*) FROM entries')->fetchColumn();
    $m = $db->query("SELECT k,v FROM dmeta")->fetchAll(PDO::FETCH_KEY_PAIR);
    $cnt = $db->query("SELECT COUNT(*), IFNULL(MAX(seen),0) FROM nodes WHERE kind IN ('series','chapter')")->fetch(PDO::FETCH_NUM); $sig = 'nh6|'.dict_rev().'|'.$cnt[0].'|'.$cnt[1];
    if (!$force && ($m['sig'] ?? '') === $sig) return false;
    $all = $force || ($m['rev'] ?? '') !== dict_rev().'|nh3'; $fp = $all ? [] : $db->query('SELECT node_id,fp FROM dfp')->fetchAll(PDO::FETCH_KEY_PAIR);
    $todo = []; $ids = [];
    foreach ($db->query("SELECT id,path FROM nodes WHERE kind IN ('series','chapter')") as $r) { $ids[(int)$r['id']] = 1; $f = crc32($r['path']); if ($all || !isset($fp[$r['id']]) || (int)$fp[$r['id']] !== $f) $todo[(int)$r['id']] = [$r['path'], $f]; }
    $idxE = dict_index('manga'); $excl = dict_excl_map('m:'); $assign = []; $db->beginTransaction();
    $old = $db->prepare('SELECT tag FROM dtags WHERE node_id=?'); $del = $db->prepare('DELETE FROM dtags WHERE node_id=? AND tag=?'); $ins = $db->prepare('INSERT OR REPLACE INTO dtags(node_id,tag,why) VALUES(?,?,?)');
    $da = $db->prepare('DELETE FROM dartist WHERE node_id=?'); $ia = $db->prepare('INSERT INTO dartist(node_id,artist,why) VALUES(?,?,?)'); $fpw = $db->prepare('INSERT OR REPLACE INTO dfp(node_id,fp) VALUES(?,?)');
    foreach ($todo as $id => [$path, $f]) {
        $res = dict_match(mdict_sources($path), $idxE); $skip = $excl['m:'.$id] ?? []; $new = []; $artist = null;
        foreach ($res['tags'] as $t) {
            $why = implode(' · ', array_map(fn($w) => !empty($t['implied']) ? $w : 'matched '.$w, $t['why']));
            if ($t['type'] === 'artist') { if ($artist === null && !isset($skip['artist'])) $artist = [$t['name'], $why]; continue; }
            $tag = mslug($t['tag']); if ($tag === '' || isset($skip[$tag])) continue; $new[$tag] = $why; $assign[$tag] = $t['type'];
        }
        $x = nh_category($path) ? nh_read(basename($path)) : null;   // the language is a fact in the name: no dictionary entry needed
        if ($x && $x['lang'] && ($tag = mslug($x['lang'])) !== '' && !isset($skip[$tag])) { $new[$tag] = 'language in the name'; $assign[$tag] = 'language'; }
        $old->execute([$id]); foreach ($old->fetchAll(PDO::FETCH_COLUMN) as $tag) if (!isset($new[$tag])) $del->execute([$id, $tag]);
        foreach ($new as $tag => $why) $ins->execute([$id, $tag, $why]);
        $da->execute([$id]); if ($artist) $ia->execute([$id, $artist[0], $artist[1]]); $fpw->execute([$id, $f]);
    }
    $db->exec('DELETE FROM dtags WHERE node_id NOT IN (SELECT id FROM nodes)'); $db->exec('DELETE FROM dartist WHERE node_id NOT IN (SELECT id FROM nodes)'); $db->exec('DELETE FROM dfp WHERE node_id NOT IN (SELECT id FROM nodes)');
    $st = $db->prepare('INSERT OR REPLACE INTO dmeta(k,v) VALUES(?,?)'); $st->execute(['sig', $sig]); $st->execute(['rev', dict_rev().'|nh3']); $db->commit();
    if ($assign) mdict_assign($assign);
    return true;
}
function mdict_assign(array $tagType) {   // give the new tags their type (storage/mtagtypes.json: types + assign); a tag you already gave a type keeps it
    $f = sroot().'/mtagtypes.json'; $lk = mlock(); $d = is_file($f) ? json_decode((string)file_get_contents($f), true) : null; if (!is_array($d)) $d = [];
    $d['types'] = array_values(array_filter((array)($d['types'] ?? []), 'is_array')); $d['assign'] = is_array($d['assign'] ?? null) ? $d['assign'] : []; $before = json_encode($d);
    [$fid, $t1] = dict_make_type($d['types'], 'Franchise', '#c49599', false); if ($t1) $d['types'] = $t1;
    [$cid, $t2] = dict_make_type($d['types'], 'Characters', '#c49599', false); if ($t2) $d['types'] = $t2;
    [$gid, $t3] = dict_make_type($d['types'], 'Categories', '#b29a8b', false); if ($t3) $d['types'] = $t3;
    [$xid, $t4] = dict_make_type($d['types'], 'Tags', '#c1a574', false); if ($t4) $d['types'] = $t4;
    [$lid, $t5] = dict_make_type($d['types'], 'Language', '#8fa9c4', false); if ($t5) $d['types'] = $t5;
    foreach ($tagType as $tag => $type) if ($type === 'language' && $lid && (!isset($d['assign'][$tag]) || $d['assign'][$tag] === $xid)) $d['assign'][$tag] = $lid;
    foreach ($tagType as $tag => $type) if (!isset($d['assign'][$tag])) { $k = $type === 'franchise' ? $fid : ($type === 'category' ? $gid : ($type === 'tag' ? $xid : $cid)); if ($k) $d['assign'][$tag] = $k; }
    if (json_encode($d) !== $before) matomic($f, json_encode(['types' => $d['types'], 'assign' => $d['assign'] ?: new stdClass], JSON_UNESCAPED_UNICODE));
}
function mdict_node_id($path) { $q = mdb()->prepare('SELECT id FROM nodes WHERE path=?'); $q->execute([$path]); return (int)$q->fetchColumn(); }
function mdict_children($rel) {   // [folder name => ['tags' => [tag => why], 'artist' => [name, why]|null]]  for the folders directly inside $rel
    $o = []; if ($rel === '') return $o; $db = mdict_db(); $like = str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $rel).'/%';
    $q = $db->prepare("SELECT n.path, t.tag, t.why FROM dtags t JOIN nodes n ON n.id=t.node_id WHERE n.path LIKE ? ESCAPE '!'"); $q->execute([$like]);
    foreach ($q->fetchAll(PDO::FETCH_NUM) as [$p, $tag, $why]) if (dirname($p) === $rel) $o[basename($p)]['tags'][$tag] = $why;
    $q = $db->prepare("SELECT n.path, a.artist, a.why FROM dartist a JOIN nodes n ON n.id=a.node_id WHERE n.path LIKE ? ESCAPE '!'"); $q->execute([$like]);
    foreach ($q->fetchAll(PDO::FETCH_NUM) as [$p, $a, $why]) if (dirname($p) === $rel) $o[basename($p)]['artist'] = [$a, $why];
    return $o;
}
function mdict_one($path) {   // the same for one folder
    $id = mdict_node_id($path); $db = mdict_db(); $o = ['id' => $id, 'tags' => [], 'artist' => null]; if (!$id) return $o;
    $q = $db->prepare('SELECT tag,why FROM dtags WHERE node_id=?'); $q->execute([$id]); $o['tags'] = $q->fetchAll(PDO::FETCH_KEY_PAIR);
    $q = $db->prepare('SELECT artist,why FROM dartist WHERE node_id=?'); $q->execute([$id]); $r = $q->fetch(PDO::FETCH_NUM); if ($r) $o['artist'] = $r; return $o;
}
function mdict_forget($id, $tag) { mdict_db()->prepare('DELETE FROM dtags WHERE node_id=? AND tag=?')->execute([$id, $tag]); dict_excl_add('m:'.$id, $tag); }   // "never tag this here"
function mdict_forget_artist($id) { mdict_db()->prepare('DELETE FROM dartist WHERE node_id=?')->execute([$id]); dict_excl_add('m:'.$id, 'artist'); }
function mdict_adopt($id, $tag) { mdict_db()->prepare('DELETE FROM dtags WHERE node_id=? AND tag=?')->execute([$id, $tag]); dict_excl_del('m:'.$id, $tag); }   // you added it by hand: it is yours now
function mdict_artist_all() { $o = []; foreach (mdb()->query('SELECT n.path, a.artist FROM dartist a JOIN nodes n ON n.id=a.node_id') as $r) $o[$r['path']] = $r['artist']; return $o; }

function mdict_editor($oldPath, array $posted) {   // the tag list of the editor: dictionary tags stay the dictionary's (never saved as your own); one you took out is remembered as "never here"
    $o = mdict_one($oldPath); if (!$o['id'] || !$o['tags']) return $posted;
    foreach ($o['tags'] as $tag => $why) if (!in_array($tag, $posted, true)) mdict_forget($o['id'], $tag);
    return array_values(array_filter($posted, fn($t) => !isset($o['tags'][$t])));
}
function mdict_artist_edit($oldPath, $typed, $hasManual) {   // true = store $typed as the artist you set by hand
    $o = mdict_one($oldPath); $der = $o['artist'];
    if ($typed === '') { if ($der && $o['id']) mdict_forget_artist($o['id']); return false; }
    if (!$hasManual && $der && $typed === $der[0]) return false;   // it is just the dictionary's artist shown in the box
    return true;
}
function mdict_bulk_forget(array $tags, $only, $parent) {   // "remove these tags" on many folders: the dictionary ones are forgotten (and never put back)
    $db = mdict_db(); $in = implode(',', array_fill(0, count($tags), '?')); $q = $db->prepare("SELECT n.id, n.path, t.tag FROM dtags t JOIN nodes n ON n.id=t.node_id WHERE t.tag IN ($in)"); $q->execute($tags);
    foreach ($q->fetchAll(PDO::FETCH_NUM) as [$id, $p, $tag]) { if ($only !== null ? in_array($p, $only, true) : (($i = strrpos($p, '/')) === false ? '' : substr($p, 0, $i)) === $parent) mdict_forget((int)$id, $tag); }
}
