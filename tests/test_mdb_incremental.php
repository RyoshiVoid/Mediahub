<?php
require __DIR__.'/lib.php';

$sb = t_sandbox();
@mkdir($sb.'/storage/manga', 0777, true);

function put_pages($sb, $rel, $pages = 1) {
    $dir = $sb.'/storage/manga/'.$rel;
    if (!is_dir($dir) && !@mkdir($dir, 0777, true)) throw new RuntimeException("Cannot create $dir");
    for ($i = 1; $i <= $pages; $i++) {
        // Same names and sizes keep a renamed folder's fingerprint stable, like a real moved chapter.
        file_put_contents($dir.'/'.sprintf('%03d.jpg', $i), str_repeat(chr(64 + (($i - 1) % 26 + 1)), 100 * $pages + $i));
    }
}

function mdb_snapshot($sb, $label) {
    return t_php_json($sb, <<<'PHP'
define('AU_NOGATE', 1); require 'Manga/lib/mdb.php';
$rows = mdb()->query("SELECT n.path,n.kind,n.cat,COALESCE(p.path,'') AS parent,n.title,n.num,n.pages,n.mtime,n.fp,n.virt
  FROM nodes n LEFT JOIN nodes p ON p.id=n.parent ORDER BY n.path")->fetchAll(PDO::FETCH_ASSOC);
echo json_encode($rows, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
PHP, 'snapshot '.$label);
}

function mdb_scalar($sb, $sql, $label) {
    return t_php_json($sb, "define('AU_NOGATE', 1); require 'Manga/lib/mdb.php'; echo json_encode(mdb()->query(".var_export($sql, true).")->fetchAll(PDO::FETCH_COLUMN));", $label);
}

function mdb_node_id($sb, $path, $label) {
    $r = mdb_scalar($sb, 'SELECT id FROM nodes WHERE path='.var_export($path, true), $label);
    return isset($r[0]) ? (int)$r[0] : 0;
}

function expire_scan($sb) {
    if (is_file($sb.'/storage/manga.db')) touch($sb.'/storage/manga.db', time() - 10);
}

function incremental_get($sb, $srv, $url, $label) {
    expire_scan($sb);
    $r = t_request($srv, $url, 'GET', null, 'localhost');
    t_same($r['status'], 200, $label.' request succeeds');
    return $r;
}

function matches_full_scan($sb, $srv, $incremental, $label) {
    $r = t_request($srv, '/Manga/api/library.php?a=scan', 'GET', null, 'localhost');
    t_same($r['status'], 200, $label.' explicit full scan request succeeds');
    $full = mdb_snapshot($sb, $label.' full scan');
    t_same(count($full), count($incremental), $label.' row count matches full scan');
    $i = json_encode($incremental, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $f = json_encode($full, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($i !== $f) echo "INCREMENTAL: $i\nFULL SCAN: $f\n";
    t_assert($i === $f, $label.' indexed rows match a full scan');
}

// Small dictionary fixture: a franchise folder and a character folder form a collection.
t_cli_ok($sb, <<<'PHP'
require 'Shared/dict.php';
$d = dict_db();
$ins = $d->prepare('INSERT INTO entries(type,name,parent_id) VALUES(?,?,?)');
$ins->execute(['franchise', 'Franchise', null]);
$ins->execute(['character', 'Character A', (int)$d->lastInsertId()]);
PHP, 'seed the test dictionary');

put_pages($sb, 'CatA/Series One/Chapter 01', 2);
put_pages($sb, 'CatA/Series One/Chapter 02', 1);
put_pages($sb, 'CatA/Loose Gallery', 2);
put_pages($sb, 'CatA/Reclass Folder', 1);
put_pages($sb, 'CatB/Franchise/Character A/Gallery X', 1);
put_pages($sb, 'CatB/Franchise/Character A/Gallery Y', 1);
put_pages($sb, 'CatB/Franchise/Gallery Z', 1);
put_pages($sb, 'CatB/Plain Series/Vol 1/Chapter 01', 1);
put_pages($sb, 'CatB/Plain Series/Vol 1/Chapter 02', 1);
put_pages($sb, 'CatC/Top Pics', 1);
put_pages($sb, 'CatG/Loose Title 1', 1);
put_pages($sb, 'CatG/Loose Title 2', 1);

$srv = t_server($sb);
$r = t_request($srv, '/Manga/api/library.php?a=scan', 'GET', null, 'localhost');
t_same($r['status'], 200, 'initial library scan succeeds');
$initial = mdb_snapshot($sb, 'initial');
t_assert(count($initial) >= 18, 'initial scan indexes categories, series, collections and chapters');

// 1. A gallery added to a category is picked up by a category request alone, without touching other rows.
t_cli_ok($sb, "define('AU_NOGATE', 1); require 'Manga/lib/mdb.php'; mdb()->exec(\"UPDATE nodes SET seen=100 WHERE path='CatB/Plain Series/Vol 1/Chapter 01'\");", 'mark an unrelated chapter as seen long ago');
put_pages($sb, 'CatA/Added Gallery', 2);
$r = incremental_get($sb, $srv, '/Manga/api/library.php?a=cat&name=CatA', 'add category gallery');
t_contains($r['body'], 'Added Gallery', 'category response includes the new gallery');
$seen = mdb_scalar($sb, "SELECT seen FROM nodes WHERE path='CatB/Plain Series/Vol 1/Chapter 01'", 'read unrelated seen stamp');
t_same((int)($seen[0] ?? 0), 100, 'incremental category scan leaves unrelated rows untouched');
$newSeen = mdb_scalar($sb, "SELECT seen FROM nodes WHERE path='CatA/Added Gallery'", 'read new gallery seen stamp');
t_assert((int)($newSeen[0] ?? 0) > 100, 'incremental scan stamps the newly indexed gallery');
$inc = mdb_snapshot($sb, 'add category gallery');
matches_full_scan($sb, $srv, $inc, 'add category gallery');

// 2. Renaming a gallery inside a category keeps its database id.
$oldId = mdb_node_id($sb, 'CatA/Added Gallery', 'read gallery id before rename');
rename($sb.'/storage/manga/CatA/Added Gallery', $sb.'/storage/manga/CatA/Renamed Gallery');
$r = incremental_get($sb, $srv, '/Manga/api/library.php?a=cat&name=CatA', 'rename category gallery');
$newId = mdb_node_id($sb, 'CatA/Renamed Gallery', 'read renamed gallery id');
t_assert($oldId > 0 && $oldId === $newId, 'renamed gallery keeps its node id');
$inc = mdb_snapshot($sb, 'rename category gallery');
matches_full_scan($sb, $srv, $inc, 'rename category gallery');

// 3. Series -> chapter add and removal, plus fallback when an emptied series changes kind.
put_pages($sb, 'CatA/New Series/Chapter 01', 1);
incremental_get($sb, $srv, '/Manga/api/library.php?a=kids&path=CatA', 'add series to category');
$inc = mdb_snapshot($sb, 'add series');
matches_full_scan($sb, $srv, $inc, 'add series');

t_rmdir($sb.'/storage/manga/CatA/New Series/Chapter 01');
incremental_get($sb, $srv, '/Manga/api/library.php?a=kids&path='.rawurlencode('CatA/New Series'), 'empty series fallback');
$inc = mdb_snapshot($sb, 'empty series');
matches_full_scan($sb, $srv, $inc, 'empty series');

put_pages($sb, 'CatA/Reclass Folder/Extra', 1);
incremental_get($sb, $srv, '/Manga/api/library.php?a=kids&path='.rawurlencode('CatA/Reclass Folder'), 'chapter reclassified as series');
$inc = mdb_snapshot($sb, 'chapter to series');
matches_full_scan($sb, $srv, $inc, 'chapter to series');

// 4. A chapter added inside an existing series is indexed by that series' request.
put_pages($sb, 'CatB/Plain Series/Vol 1/Chapter 03', 1);
incremental_get($sb, $srv, '/Manga/api/library.php?a=kids&path='.rawurlencode('CatB/Plain Series/Vol 1'), 'add chapter inside series');
$inc = mdb_snapshot($sb, 'add series chapter');
matches_full_scan($sb, $srv, $inc, 'add series chapter');

// 5. Collections: added character, added gallery, and the leaf/series classification edge cases.
put_pages($sb, 'CatB/Franchise/Character B/Gallery B', 1);
incremental_get($sb, $srv, '/Manga/api/library.php?a=kids&path='.rawurlencode('CatB/Franchise'), 'add character under franchise');
$inc = mdb_snapshot($sb, 'add character');
matches_full_scan($sb, $srv, $inc, 'add character');

put_pages($sb, 'CatB/Franchise/Character A/Added Character Gallery', 1);
incremental_get($sb, $srv, '/Manga/api/library.php?a=kids&path='.rawurlencode('CatB/Franchise/Character A'), 'add gallery under character');
$inc = mdb_snapshot($sb, 'add character gallery');
matches_full_scan($sb, $srv, $inc, 'add character gallery');

put_pages($sb, 'CatB/Franchise/Character A/Edge Leaf', 1);
put_pages($sb, 'CatB/Franchise/Character A/Edge Leaf/Sub/Deep', 1);
incremental_get($sb, $srv, '/Manga/api/library.php?a=kids&path='.rawurlencode('CatB/Franchise/Character A'), 'collection deep-nested leaf edge');
$inc = mdb_snapshot($sb, 'collection deep leaf');
matches_full_scan($sb, $srv, $inc, 'collection deep leaf edge');

put_pages($sb, 'CatB/Franchise/Character A/Edge Series', 1);
put_pages($sb, 'CatB/Franchise/Character A/Edge Series/Extra', 1);
incremental_get($sb, $srv, '/Manga/api/library.php?a=kids&path='.rawurlencode('CatB/Franchise/Character A'), 'collection own pages plus subfolder');
$inc = mdb_snapshot($sb, 'collection series child');
matches_full_scan($sb, $srv, $inc, 'collection series child');

t_rmdir($sb.'/storage/manga/CatB/Franchise/Character B');
incremental_get($sb, $srv, '/Manga/api/library.php?a=kids&path='.rawurlencode('CatB/Franchise'), 'remove character collection subtree');
$inc = mdb_snapshot($sb, 'remove collection subtree');
matches_full_scan($sb, $srv, $inc, 'remove collection subtree');

// 6. A new category folder added at the top is scanned with its whole subtree by the root request.
put_pages($sb, 'Top New Category/Series/Chapter 01', 1);
incremental_get($sb, $srv, '/Manga/api/library.php?a=kids&path=', 'add new top-level category');
$inc = mdb_snapshot($sb, 'add top category');
matches_full_scan($sb, $srv, $inc, 'add top category');

put_pages($sb, 'Top Gallery', 1);
incremental_get($sb, $srv, '/Manga/api/library.php?a=kids&path=', 'add top-level gallery');
$inc = mdb_snapshot($sb, 'add top gallery');
matches_full_scan($sb, $srv, $inc, 'add top gallery');

// 7. Grouping loose chapters in a series category keeps working on the incremental path.
put_pages($sb, 'CatG/Loose Title 3', 1);
incremental_get($sb, $srv, '/Manga/api/library.php?a=cat&name=CatG', 'group a third loose chapter');
$inc = mdb_snapshot($sb, 'group loose chapters');
matches_full_scan($sb, $srv, $inc, 'group loose chapters');

// 8. A new direct category child with three own pages plus a subfolder is still a leaf chapter.
put_pages($sb, 'CatA/Leafy Folder', 3);
put_pages($sb, 'CatA/Leafy Folder/Extra', 1);
incremental_get($sb, $srv, '/Manga/api/library.php?a=kids&path='.rawurlencode('CatA/Leafy Folder'), 'leafy category child direct browse');
$inc = mdb_snapshot($sb, 'leafy category child');
matches_full_scan($sb, $srv, $inc, 'leafy category child');

// 9. browse.php uses mdict_prepare(), which must also take the incremental path.
put_pages($sb, 'CatA/Browse Series/Chapter 01', 1);
expire_scan($sb);
$r = t_request($srv, '/Manga/api/browse.php?path=CatA', 'GET', null, 'localhost');
t_same($r['status'], 200, 'browse request after adding a series succeeds');
$inc = mdb_snapshot($sb, 'browse caller');
t_assert(strpos(json_encode($inc, JSON_UNESCAPED_SLASHES), 'CatA/Browse Series') !== false, 'browse request indexed the added series');
matches_full_scan($sb, $srv, $inc, 'browse caller');

t_done('mdb incremental scan');
