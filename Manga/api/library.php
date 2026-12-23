<?php
// The id based view of the library.   ?a=scan | cats | cat&name= | series&id=      POST a=setmode (cat, mode = series|gallery)
require __DIR__.'/../lib/mdb.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
$a = $_GET['a'] ?? 'cats'; $db = mdb(); $out = fn($d) => print(json_encode($d, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE));
$cover = function ($n, $first = false) use ($db) {   // series: its own icon (cover.jpg ...) or the first chapter's first page; $first = preloaded chapter path for a grouped series
    $p = $n['path']; if (strncmp($p, '@v/', 3) === 0) {
        if ($first === false) { $q = $db->prepare("SELECT path FROM nodes WHERE parent=? ORDER BY num,title LIMIT 1"); $q->execute([$n['id']]); $first = (string)$q->fetchColumn(); }
        $p = $first;
    }
    return $p === '' ? null : 'Manga/api/cover.php?path='.rawurlencode($p);
};
$card = function ($n, $pre = null) use ($db, $cover) {   // $pre = chapter info preloaded by a=cat (null = look it up per card)
    $c = ['id' => (int)$n['id'], 'kind' => $n['kind'], 'title' => $n['title'], 'cover' => $cover($n, $pre['first'] ?? false)];
    if ($n['kind'] === 'chapter') { $c += ['path' => $n['path'], 'pages' => (int)$n['pages'], 'meta' => preg_match('/^\[\d{3,7}\]/', basename($n['path'])) ? nh_parse(basename($n['path'])) : null]; if ($c['meta']) $c['title'] = $c['meta']['title'] ?: $n['title']; }
    else {
        if ($pre !== null) { $c['chapters'] = (int)$pre['count']; $kids = $pre['kids'] ?? []; }
        else { $q = $db->prepare("SELECT path FROM nodes WHERE parent=? AND kind='chapter'"); $q->execute([$n['id']]); $kids = $q->fetchAll(PDO::FETCH_COLUMN); $c['chapters'] = count($kids); }
        if ($n['kind'] === 'vseries') { $c['members'] = array_map('basename', $kids); $c['path'] = $n['cat'].'/'.$n['title']; $c['vkey'] = substr($n['path'], strlen('@v/'.$n['cat'].'/')); } else $c['path'] = $n['path'];   // path of a grouped series = "Category/Title" (how favourites, tags and the editor know it)
    }
    return $c;
};
if ($a === 'scan') { $out(mdb_scan()); exit; }
if (!(int)$db->query('SELECT COUNT(*) FROM nodes')->fetchColumn()) mdb_scan();   // first visit
if ($a === 'setmode' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $m = ($_POST['mode'] ?? '') === 'gallery' ? 'gallery' : 'series'; $cn = (string)($_POST['cat'] ?? '');
    if ($cn === '' || strpbrk($cn, '/\\') !== false || !is_dir(mroot().'/'.$cn)) { $out(['error' => 'Unknown category']); exit; }
    $db->prepare('INSERT OR REPLACE INTO cats(name,mode) VALUES(?,?)')->execute([$cn, $m]); $out(mdb_scan()); exit;
}
if ($a === 'cats') {
    $l = []; foreach ($db->query("SELECT name FROM cats UNION SELECT title FROM nodes WHERE kind='category' ORDER BY 1") as $r) { $c = $r[0]; $q = $db->prepare("SELECT COUNT(*) FROM nodes WHERE cat=? AND kind IN ('series','vseries') OR (cat=? AND kind='chapter' AND parent IS NULL)"); $q->execute([$c, $c]); $l[] = ['name' => $c, 'mode' => mdb_catmode($c), 'items' => (int)$q->fetchColumn()]; }
    $out(['cats' => $l]); exit;
}
if ($a === 'cat') {   // what the category shows: series and loose galleries, nothing else
    $name = (string)($_GET['name'] ?? ''); if ($name !== '' && is_dir(mroot().'/'.$name) && !mdb_fresh($name)) mdb_scan_changed($name);   // something was added / renamed / removed in this category since the last scan
    $q = $db->prepare("SELECT * FROM nodes WHERE cat=? AND ((kind IN ('series','vseries')) OR (kind='chapter' AND parent IS NULL)) ORDER BY title COLLATE NOCASE"); $q->execute([$name]);
    $rows = $q->fetchAll(PDO::FETCH_ASSOC); usort($rows, fn($x, $y) => strnatcasecmp(codeless($x['title']), codeless($y['title'])));
    $pre = []; $hasSeries = false; $hasV = false;
    foreach ($rows as $n) { if ($n['kind'] === 'series') $hasSeries = true; elseif ($n['kind'] === 'vseries') $hasV = true; }
    if ($hasSeries) {   // one grouped count for every series instead of one query per card
        $q = $db->prepare("SELECT parent, COUNT(*) FROM nodes WHERE kind='chapter' AND parent IN (SELECT id FROM nodes WHERE kind='series' AND cat=?) GROUP BY parent"); $q->execute([$name]);
        $counts = []; foreach ($q->fetchAll(PDO::FETCH_NUM) as $r) $counts[(int)$r[0]] = (int)$r[1];
        foreach ($rows as $n) if ($n['kind'] === 'series') $pre[(int)$n['id']] = ['count' => $counts[(int)$n['id']] ?? 0];
    }
    if ($hasV) {   // grouped series: chapter lists, members and first-chapter cover all come from one query
        $q = $db->prepare("SELECT parent,path,num,title FROM nodes WHERE kind='chapter' AND parent IN (SELECT id FROM nodes WHERE kind='vseries' AND cat=?) ORDER BY parent,id"); $q->execute([$name]);
        $kids = []; $first = []; $less = function ($a, $b) { if ($a['num'] === null || $b['num'] === null) return $a['num'] === null && $b['num'] !== null; if ((float)$a['num'] != (float)$b['num']) return (float)$a['num'] < (float)$b['num']; return strcmp((string)$a['title'], (string)$b['title']) < 0; };
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $pid = (int)$r['parent']; $kids[$pid][] = $r['path'];
            if (!isset($first[$pid]) || $less($r, $first[$pid])) $first[$pid] = $r;
        }
        foreach ($rows as $n) if ($n['kind'] === 'vseries') { $id = (int)$n['id']; $pre[$id] = ['count' => count($kids[$id] ?? []), 'kids' => $kids[$id] ?? [], 'first' => $first[$id]['path'] ?? '']; }
    }
    $items = []; foreach ($rows as $n) $items[] = $card($n, $pre[(int)$n['id']] ?? null);
    $out(['items' => $items]); exit;
}
if ($a === 'nodeid') {   // the id of one folder (comments hang on ids): ?a=nodeid&path=Cat/Series
    $q = $db->prepare('SELECT id,kind FROM nodes WHERE path=?'); $q->execute([trim(str_replace('\\', '/', (string)($_GET['path'] ?? '')), '/')]); $r = $q->fetch(PDO::FETCH_ASSOC);
    $out($r ? ['id' => (int)$r['id'], 'kind' => $r['kind']] : ['id' => 0]); exit;
}
if ($a === 'vinfo') {   // grouped series by their "Category/Title" path (favourites / recent lists show them as cards): ?a=vinfo&p[]=Cat/Title
    $o = []; foreach ((array)($_GET['p'] ?? []) as $p) { $n = mdb_vfind((string)$p); if ($n) $o[(string)$p] = $card($n); }
    $out(['v' => (object)$o]); exit;
}
if ($a === 'regroup' && $_SERVER['REQUEST_METHOD'] === 'POST') {   // merge / split / group by hand (owner only, see acct_need): everything is remembered, the names only decide what you did not
    $op = (string)($_POST['op'] ?? ''); $ids = array_values(array_unique(array_map('intval', (array)json_decode((string)($_POST['ids'] ?? '[]'), true)))); $title = trim(mb_substr((string)($_POST['title'] ?? ''), 0, 120));
    if (!$ids && !empty($_POST['paths'])) {   // the screen knows paths, not ids: a chapter's path, or "Category/Title" of a grouped series
        foreach ((array)json_decode((string)$_POST['paths'], true) as $pp) { $pp = trim(str_replace('\\', '/', (string)$pp), '/'); $q = $db->prepare('SELECT id FROM nodes WHERE path=?'); $q->execute([$pp]); $i = $q->fetchColumn(); if (!$i && ($vn = mdb_vfind($pp))) $i = $vn['id']; if ($i) $ids[] = (int)$i; }
        $ids = array_values(array_unique($ids));
    }
    $rows = []; foreach ($ids as $id) { $q = $db->prepare('SELECT * FROM nodes WHERE id=?'); $q->execute([$id]); if ($r = $q->fetch(PDO::FETCH_ASSOC)) $rows[] = $r; }
    if (!$rows) { $out(['error' => 'Nothing selected']); exit; }
    $cats = array_unique(array_column($rows, 'cat')); if (count($cats) !== 1) { $out(['error' => 'Everything has to be in the same category']); exit; } $c = $cats[0];
    $vs = array_values(array_filter($rows, fn($r) => $r['kind'] === 'vseries')); $ch = array_values(array_filter($rows, fn($r) => $r['kind'] === 'chapter'));
    foreach ($ch as $r) if ($r['parent'] !== null && !(int)$r['virt']) { $out(['error' => '“'.$r['title'].'” belongs to a series folder on disk: that cannot be regrouped here']); exit; }
    if (count($vs) + count($ch) !== count($rows)) { $out(['error' => 'Only loose chapters and grouped series can be regrouped']); exit; }
    $vk = fn($r) => substr($r['path'], strlen('@v/'.$r['cat'].'/'));
    $setov = $db->prepare('INSERT OR REPLACE INTO gov(id,grp) VALUES(?,?)'); $setal = $db->prepare('INSERT OR REPLACE INTO gal(cat,from_key,to_key) VALUES(?,?,?)'); $sett = $db->prepare('INSERT OR REPLACE INTO gtitle(cat,key,title) VALUES(?,?,?)');
    $db->beginTransaction();
    try {
        if ($op === 'split') { foreach ($ch as $r) $setov->execute([(int)$r['id'], '-']); if (!$ch) throw new Exception('Pick chapters to take out of their group'); }
        elseif ($op === 'merge' || $op === 'group') {
            if ($op === 'merge' && !$title) $title = $vs ? $vs[0]['title'] : '';
            $key = mdb_vkey($title); if ($key === '') throw new Exception('Give the group a name');
            if (count($vs) + count($ch) < 2) throw new Exception('Pick at least two things to put together');
            foreach ($vs as $r) { if ($vk($r) !== $key) $setal->execute([$c, $vk($r), $key]); }
            foreach ($ch as $r) $setov->execute([(int)$r['id'], $key]);
            $sett->execute([$c, $key, $title]);
        }
        elseif ($op === 'rename') {
            if (count($vs) !== 1 || $ch) throw new Exception('Pick one group'); if ($title === '') throw new Exception('Give the group a name');
            if (mdb_vkey($title) !== $vk($vs[0])) throw new Exception('Keep the same letters and digits (only spacing, capitals and punctuation may change); to join groups use Merge');
            if (mdb_vfind($c.'/'.$title) && $title !== $vs[0]['title']) throw new Exception('A group with that name exists already');
            $old = $c.'/'.$vs[0]['title']; $sett->execute([$c, $vk($vs[0]), $title]); $db->commit(); $db->beginTransaction();
            require_once __DIR__.'/../lib/msort.php'; msort_remap($old, $c.'/'.$title);   // favourites, tags, artist follow the new name
        }
        elseif ($op === 'reset') {
            foreach ($ch as $r) $db->prepare('DELETE FROM gov WHERE id=?')->execute([(int)$r['id']]);
            foreach ($vs as $r) { $k = $vk($r); $db->prepare('DELETE FROM gal WHERE cat=? AND (from_key=? OR to_key=?)')->execute([$c, $k, $k]); $db->prepare('DELETE FROM gtitle WHERE cat=? AND key=?')->execute([$c, $k]); foreach ($db->query("SELECT id FROM nodes WHERE parent=".(int)$r['id']) as $m) $db->prepare('DELETE FROM gov WHERE id=?')->execute([(int)$m['id']]); }
        }
        else throw new Exception('Unknown action');
        mdb_group($db); $db->commit();
    } catch (Throwable $e) { if ($db->inTransaction()) $db->rollBack(); $out(['error' => $e->getMessage()]); exit; }
    $out(['ok' => 1]); exit;
}
if ($a === 'why') {   // what the scan made of one folder (for when a folder is not shown the way you expect): ?a=why&path=nhentai/(blue archive)
    $p = trim(str_replace('\\', '/', (string)($_GET['path'] ?? '')), '/'); $q = $db->prepare('SELECT * FROM nodes WHERE path=?'); $q->execute([$p]); $n = $q->fetch(PDO::FETCH_ASSOC);
    $dir = safeDir($p); $info = ['path' => $p, 'on_disk' => $dir ? (is_file($dir) ? 'archive' : 'folder') : 'not found', 'node' => $n ?: null];
    if ($dir && is_dir($dir)) { [$kd, $ka] = m_kids($dir); $info += ['own_pictures' => m_leafpics($dir)[0], 'real_pages' => m_realpics($dir), 'sub_folders' => array_slice($kd, 0, 15), 'archives' => array_slice($ka, 0, 15)]; }
    if ($n) { $q = $db->prepare('SELECT id,path,kind FROM nodes WHERE parent=? LIMIT 15'); $q->execute([$n['id']]); $info['children'] = $q->fetchAll(PDO::FETCH_ASSOC); $info['parent'] = $n['parent']; }
    $out($info); exit;
}
if ($a === 'kids') {   // the chapters (picture folders / archives) that sit directly inside a folder: name => id. These cards open the chapter page.
    $p = trim(str_replace('\\', '/', (string)($_GET['path'] ?? '')), '/'); if (!mdb_fresh($p)) mdb_scan_changed($p);   // a gallery you added a minute ago must get its chapter page too
    $q = $db->prepare("SELECT id,path FROM nodes WHERE kind='chapter' AND path LIKE ? ESCAPE '!'"); $q->execute([$p === '' ? '%' : str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $p).'/%']); $o = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) if ($p === '' ? strpos($r['path'], '/') === false : dirname($r['path']) === $p) $o[basename($r['path'])] = (int)$r['id'];
    $coll = false; if ($p !== '') { require_once __DIR__.'/../../Shared/dict.php'; $coll = isset(mdb_dict_names()[dict_norm(basename($p))]) || (strpos($p, '/') !== false && isset(mdb_franchise_names()[dict_norm(basename(dirname($p)))])); }   // a franchise / character folder, or a folder right inside a franchise folder
    $out(['kids' => (object)$o, 'collection' => $coll]); exit;
}
if ($a === 'chapter') {   // one chapter / gallery with the series it belongs to (and its neighbours)
    $p = trim(str_replace('\\', '/', (string)($_GET['path'] ?? '')), '/'); $q = $db->prepare("SELECT * FROM nodes WHERE kind='chapter' AND path=?"); $q->execute([$p]); $n = $q->fetch(PDO::FETCH_ASSOC);
    if (!$n) { $out(['error' => 'Not found']); exit; }
    $d = ['kind' => 'gallery'] + $card($n); $d['series'] = null;
    if ($n['parent']) {
        $q = $db->prepare('SELECT * FROM nodes WHERE id=?'); $q->execute([$n['parent']]); $s = $q->fetch(PDO::FETCH_ASSOC);
        $q = $db->prepare("SELECT id,title,path,num FROM nodes WHERE parent=? AND kind='chapter'"); $q->execute([$s['id']]); $all = $q->fetchAll(PDO::FETCH_ASSOC);
        usort($all, fn($x, $y) => ($x['num'] !== null && $y['num'] !== null ? $x['num'] <=> $y['num'] : 0) ?: strnatcasecmp($x['path'], $y['path']));
        $i = array_search($n['id'], array_column($all, 'id')); $pick = fn($r) => $r ? ['path' => $r['path'], 'title' => $r['title']] : null;
        $lq = $db->prepare('SELECT path,title,pages,num FROM nodes WHERE parent=? AND kind=\'chapter\''); $lq->execute([$s['id']]); $lst = $lq->fetchAll(PDO::FETCH_ASSOC);
        usort($lst, fn($x, $y) => ($x['num'] !== null && $y['num'] !== null ? $x['num'] <=> $y['num'] : 0) ?: strnatcasecmp($x['path'], $y['path']));
        $d['series'] = ['id' => (int)$s['id'], 'title' => $s['title'], 'grouped' => $s['kind'] === 'vseries', 'path' => $s['kind'] === 'series' ? $s['path'] : null, 'cat' => $s['cat'], 'index' => $i === false ? null : $i + 1, 'total' => count($all),
                        'prev' => $i ? $pick($all[$i - 1]) : null, 'next' => ($i !== false && isset($all[$i + 1])) ? $pick($all[$i + 1]) : null,
                        'list' => array_map(fn($r) => ['path' => $r['path'], 'title' => $r['title'], 'pages' => (int)$r['pages']], array_slice($lst, 0, 500))];
    }
    if (!$n['parent'] && !empty($d['meta']['artist'])) {   // a single gallery: "more by the same artist" from its category
        $q = $db->prepare("SELECT path,title,pages FROM nodes WHERE kind='chapter' AND cat=? AND parent IS NULL AND id<>?"); $q->execute([$n['cat'], $n['id']]); $rel = [];
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) { $m = preg_match('/^\[\d{3,7}\]/', basename($r['path'])) ? nh_parse(basename($r['path'])) : null; if ($m && mb_strtolower((string)$m['artist']) === mb_strtolower($d['meta']['artist'])) $rel[] = ['path' => $r['path'], 'title' => $m['title'] ?: $r['title'], 'pages' => (int)$r['pages']]; }
        if ($rel) { usort($rel, fn($x, $y) => strnatcasecmp($x['title'], $y['title'])); $d['related'] = ['label' => 'More by '.$d['meta']['artist'], 'list' => array_slice($rel, 0, 60)]; }
    }
    $out($d); exit;
}
if ($a === 'series') {
    $q = $db->prepare('SELECT * FROM nodes WHERE id=?'); $q->execute([(int)($_GET['id'] ?? 0)]); $n = $q->fetch(PDO::FETCH_ASSOC);
    if (!$n || !in_array($n['kind'], ['series', 'vseries', 'chapter'], true)) { $out(['error' => 'Not found']); exit; }
    if ($n['kind'] === 'chapter') { $out(['kind' => 'gallery'] + $card($n)); exit; }   // a single chapter: its page shows the pictures
    $q = $db->prepare("SELECT * FROM nodes WHERE parent=? AND kind='chapter'"); $q->execute([$n['id']]); $ch = $q->fetchAll(PDO::FETCH_ASSOC);
    usort($ch, fn($x, $y) => ($x['num'] !== null && $y['num'] !== null ? $x['num'] <=> $y['num'] : 0) ?: strnatcasecmp($x['title'], $y['title']));
    $out(['kind' => 'series', 'id' => (int)$n['id'], 'title' => $n['title'], 'cat' => $n['cat'], 'grouped' => $n['kind'] === 'vseries', 'cover' => $cover($n), 'chapters' => count($ch), 'pages' => array_sum(array_column($ch, 'pages')),
          'list' => array_map(fn($c) => ['id' => (int)$c['id'], 'title' => $c['title'], 'num' => $c['num'] === null ? null : (float)$c['num'], 'pages' => (int)$c['pages'], 'path' => $c['path'], 'cover' => 'Manga/api/cover.php?path='.rawurlencode($c['path'])], $ch)]); exit;
}
$out(['error' => 'Unknown action']);
