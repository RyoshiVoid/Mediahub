<?php
// Tags from the name dictionary (Shared/dict.php) for every video.  Stored in the tags table with lvl = -2 (the rules of "Types" use -1, folders > 0, your own 0)
// and the reason in dwhy.  A tag you remove from one video is remembered in dict.db (excl) as "never tag this here", keyed by the video's path.
require_once __DIR__.'/../../Shared/dict.php';
function dict_sync_video($db, $force = false) {
    global $sharedDb; if (!empty($sharedDb)) $db = $sharedDb;
    if (!is_file(dict_path())) return false;   // no dictionary yet: nothing to do, nothing is created
    dict_drop_auto(); $dd = dict_db(); $n = (int)$dd->query('SELECT COUNT(*) FROM entries')->fetchColumn();
    $m = $db->query("SELECT k,v FROM meta WHERE k IN ('dictsig','dictrev')")->fetchAll(PDO::FETCH_KEY_PAIR);
    if ($n === 0 && !isset($m['dictsig']) && !array_filter(dict_finders(), fn($r) => !empty($r['auto']))) return false;
    $sig = dict_rev(); $rv = rev($db);
    if (!$force && isset($m['dictsig']) && (int)$m['dictsig'] === $sig && (int)($m['dictrev'] ?? -1) === $rv) return false;   // the cheap exit of every request
    $db->exec('CREATE TABLE IF NOT EXISTS dictfp(video_id INTEGER PRIMARY KEY, fp INTEGER); CREATE TABLE IF NOT EXISTS dwhy(video_id INTEGER, tag TEXT, why TEXT, PRIMARY KEY(video_id,tag)); CREATE TABLE IF NOT EXISTS dartist(video_id INTEGER PRIMARY KEY, artist TEXT, why TEXT)');   // (belt and braces: never fail a request over a missing table)
    $all = $force || !isset($m['dictsig']) || (int)$m['dictsig'] !== $sig;
    $fp = $all ? [] : $db->query('SELECT video_id,fp FROM dictfp')->fetchAll(PDO::FETCH_KEY_PAIR);
    $todo = []; $seen = [];
    foreach ($db->query('SELECT id,path,size FROM videos') as $v) { $f = crc32($v['path']."\0".(int)$v['size']); $seen[$v['id']] = 1; if ($all || !isset($fp[$v['id']]) || (int)$fp[$v['id']] !== $f) $todo[$v['id']] = [$v['path'], $f]; }
    $gone = []; foreach ($fp as $id => $_) if (!isset($seen[$id])) $gone[] = (int)$id;
    $st = $db->prepare('INSERT INTO meta VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v');
    if (!$todo && !$gone && !$all) { $st->execute(['dictrev', $rv]); return false; }
    if (dict_finders_run('video', array_map(fn($t) => basename($t[0]), $todo))) { $sig = dict_rev(); $all = true; foreach ($db->query('SELECT id,path,size FROM videos') as $v) $todo[$v['id']] = [$v['path'], crc32($v['path']."\0".(int)$v['size'])]; }
    $idxE = dict_index('video'); $excl = dict_excl_map('v:'); $types = vtypes(); [$fid, $nt] = dict_make_type($types, 'Franchise', '#c49599', true); if ($nt) { vtypes_save($nt); $types = $nt; }
    [$cid2, $nt2] = dict_make_type($types, 'Category', '#b29a8b', true); if ($nt2) vtypes_save($nt2);   // (the tag type "Category")   // the tag type "Franchise" (yours to recolour); characters use the built-in Character kind
    $kind = ['franchise' => $fid ?: 'cat', 'category' => $cid2 ?: 'cat', 'character' => 'char', 'tag' => 'tag'];
    $db->beginTransaction(); $ch = 0;
    $old = $db->prepare('SELECT tag FROM tags WHERE video_id=? AND lvl=-2'); $del = $db->prepare('DELETE FROM tags WHERE video_id=? AND tag=? AND lvl=-2'); $dw = $db->prepare('DELETE FROM dwhy WHERE video_id=? AND tag=?');
    $ins = $db->prepare('INSERT OR IGNORE INTO tags(video_id,tag,lvl) VALUES(?,?,-2)'); $why = $db->prepare('INSERT OR REPLACE INTO dwhy(video_id,tag,why) VALUES(?,?,?)'); $kk = $db->prepare('INSERT OR IGNORE INTO tagkind(tag,kind) VALUES(?,?)'); $up2 = $db->prepare("UPDATE tagkind SET kind=? WHERE tag=? AND kind='cat'");
    foreach ($todo as $id => [$path, $f]) {
        $res = dict_match(dict_sources($path), $idxE); $new = []; $skip = $excl['v:'.$path] ?? [];
        $artist = null;
        foreach ($res['tags'] as $t) { if ($t['type'] === 'artist') { if ($artist === null && !isset($skip['artist'])) $artist = [$t['name'], implode(' · ', array_map(fn($w) => !empty($t['implied']) ? $w : 'matched '.$w, $t['why']))]; continue; }   // an artist is the video's ARTIST, not a tag
            $tag = slug($t['tag']); if ($tag === '' || isset($skip[$tag]) || isset($skip[$t['tag']])) continue; $new[$tag] = [$t['type'], implode(' · ', array_map(fn($w) => 'matched '.$w, $t['why']))]; }
        $db->prepare('DELETE FROM dartist WHERE video_id=?')->execute([$id]); if ($artist) $db->prepare('INSERT INTO dartist(video_id,artist,why) VALUES(?,?,?)')->execute([$id, $artist[0], $artist[1]]);
        $old->execute([$id]); $have = array_flip($old->fetchAll(PDO::FETCH_COLUMN));
        foreach ($have as $tag => $_) if (!isset($new[$tag])) { $del->execute([$id, $tag]); $dw->execute([$id, $tag]); $ch++; }
        foreach ($new as $tag => [$type, $w]) {
            if (isset($have[$tag])) { $why->execute([$id, $tag, $w]); continue; }
            $ins->execute([$id, $tag]); if ($ins->rowCount()) { $why->execute([$id, $tag, $w]); $kk->execute([$tag, $kind[$type] ?? 'tag']); $ch++; }
            if ($type === 'franchise' && $fid) $up2->execute([$fid, $tag]);
            if ($type === 'category' && $cid2) $up2->execute([$cid2, $tag]);   // (earlier versions filed franchises as plain categories)   // (a tag the video already has some other way is left alone)
        }
    }
    if ($all) $db->exec('DELETE FROM dictfp'); elseif ($gone) $db->exec('DELETE FROM dictfp WHERE video_id IN('.implode(',', $gone).')');
    if ($gone) { $db->exec('DELETE FROM dwhy WHERE video_id IN('.implode(',', $gone).')'); $db->exec('DELETE FROM dartist WHERE video_id IN('.implode(',', $gone).')'); }
    $up = $db->prepare('INSERT OR REPLACE INTO dictfp(video_id,fp) VALUES(?,?)'); foreach ($todo as $id => [$path, $f]) $up->execute([$id, $f]);
    if ($ch || $force) bump($db);
    $st->execute(['dictsig', $sig]); $st->execute(['dictrev', rev($db)]);
    $db->commit(); if ($ch) kinds_backup($db);
    return $ch > 0;
}

function vdict_path($db, $id) { $q = $db->prepare('SELECT path FROM videos WHERE id=?'); $q->execute([$id]); return (string)$q->fetchColumn(); }
function vdict_forget($db, $id, $tag) {   // remove a dictionary tag from ONE video and remember "never tag this here"
    $db->prepare('DELETE FROM tags WHERE video_id=? AND tag=? AND lvl=-2')->execute([$id, $tag]); $db->prepare('DELETE FROM dwhy WHERE video_id=? AND tag=?')->execute([$id, $tag]);
    if (($p = vdict_path($db, $id)) !== '') dict_excl_add('v:'.$p, $tag);
}
function vdict_adopt($db, array $ids, $tag) {   // you added a tag by hand: if the dictionary had made it, it is yours now (it stays when the dictionary changes) and the "never here" mark is lifted
    foreach ($ids as $id) { $db->prepare('UPDATE tags SET lvl=0 WHERE video_id=? AND tag=? AND lvl=-2')->execute([$id, $tag]); $db->prepare('DELETE FROM dwhy WHERE video_id=? AND tag=?')->execute([$id, $tag]); if (($p = vdict_path($db, (int)$id)) !== '') dict_excl_del('v:'.$p, $tag); }
}

function vdict_artist_forget(array $paths) {   // you took the artist off these videos: forget what the dictionary found and never put it back
    global $db; if (!$db) return;
    foreach ($paths as $p) { $q = $db->prepare('SELECT d.video_id FROM dartist d JOIN videos v ON v.id=d.video_id WHERE v.path=?'); $q->execute([$p]); if ($id = $q->fetchColumn()) { $db->prepare('DELETE FROM dartist WHERE video_id=?')->execute([$id]); dict_excl_add('v:'.$p, 'artist'); } }
    vart_all(true);
}
