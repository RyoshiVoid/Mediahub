<?php
// API of the name dictionary.  GET ?a=list | export | suggest&source=video|manga      POST a=add | update | delete | import | test | priority
// Changing the dictionary is for the owner; everybody may read it, and members may SUGGEST entries (a=propose; the owner decides: a=proposals, proposal_done).
error_reporting(0); ini_set('display_errors', '0'); ini_set('log_errors', '1'); ini_set('error_log', dirname(__DIR__, 2).'/storage/error.log'); set_time_limit(120);
require_once __DIR__.'/../authlib.php'; au_gate_json();
require_once __DIR__.'/../dict.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
function dict_out($d, $code = 200) { http_response_code($code); echo json_encode($d, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE); exit; }
$out = 'dict_out';
$a = $_GET['a'] ?? $_POST['a'] ?? 'list'; $post = $_SERVER['REQUEST_METHOD'] === 'POST';
if ($post && !sess_is_owner() && $a !== 'propose') $out(['error' => 'Only the owner can change the dictionary. You can suggest an entry instead.'], 403);
$dd = dict_db();
/* suggestions from members: a member proposes, the owner adds it to the dictionary (the form is filled in for him) or dismisses it */
$me = acct_current(); $isOwner = sess_is_owner(); $PROPSEL = 'SELECT id,uid,who,kind,name,aliases,parent,note,created,status FROM proposals';
$prop = fn($r) => ['id' => (int)$r['id'], 'who' => $r['who'], 'kind' => $r['kind'], 'name' => $r['name'], 'aliases' => $r['aliases'], 'parent' => $r['parent'], 'note' => $r['note'], 'created' => (int)$r['created'], 'status' => $r['status'], 'mine' => $me && (int)$r['uid'] === (int)$me['id'] && (int)$me['id'] > 0];
if ($a === 'proposals') {   // the owner: open ones.  anybody else: his own (so he sees what became of them)
    if ($isOwner) $q = $dd->query($PROPSEL." WHERE status='open' ORDER BY id"); else { $q = $dd->prepare($PROPSEL.' WHERE uid=? AND uid>0 ORDER BY id DESC LIMIT 30'); $q->execute([$me ? (int)$me['id'] : -1]); }
    $out(['proposals' => array_map($prop, $q->fetchAll(PDO::FETCH_ASSOC)), 'owner' => $isOwner]);
}
if ($a === 'propose') {
    if (!$me || (int)$me['id'] <= 0 || $me['role'] === 'guest') $out(['error' => 'Sign in with an account to suggest something'], 403);
    $kind = (string)($_POST['kind'] ?? ''); $name = trim(mb_substr((string)($_POST['name'] ?? ''), 0, 120));
    if (!in_array($kind, ['category', 'franchise', 'character', 'artist'], true)) $out(['error' => 'Pick category, franchise, character or artist'], 400);
    if ($name === '') $out(['error' => 'Write the name'], 400);
    $n = $dd->prepare('SELECT COUNT(*) FROM proposals WHERE uid=? AND created>?'); $n->execute([(int)$me['id'], time() - 3600]); if ((int)$n->fetchColumn() >= 10) $out(['error' => 'That is a lot of suggestions for one hour. Try again later.'], 429);
    $al = trim(mb_substr((string)($_POST['aliases'] ?? ''), 0, 400)); $par = trim(mb_substr((string)($_POST['parent'] ?? ''), 0, 120)); $note = trim(mb_substr((string)($_POST['note'] ?? ''), 0, 300));
    $dd->prepare('INSERT INTO proposals(uid,who,kind,name,aliases,parent,note,created) VALUES(?,?,?,?,?,?,?,?)')->execute([(int)$me['id'], $me['display'], $kind, $name, $al, $par, $note, time()]);
    $out(['ok' => 1]);
}
if ($a === 'proposal_done') {   // owner: accepted (after he added it) / dismissed
    $st = (string)($_POST['status'] ?? ''); if (!in_array($st, ['accepted', 'dismissed'], true)) $out(['error' => 'Bad status'], 400);
    $dd->prepare('UPDATE proposals SET status=? WHERE id=?')->execute([$st, (int)($_POST['id'] ?? 0)]); $out(['ok' => 1]);
}
$entry = function ($r) use ($dd) { $q = $dd->prepare('SELECT alias FROM aliases WHERE entry_id=? ORDER BY alias COLLATE NOCASE'); $q->execute([$r['id']]);
    $al = array_values(array_filter($q->fetchAll(PDO::FETCH_COLUMN), fn($x) => dict_norm($x) !== dict_norm($r['name'])));
    return ['id' => (int)$r['id'], 'type' => $r['type'], 'name' => $r['name'], 'parent_id' => $r['parent_id'] ? (int)$r['parent_id'] : null, 'aliases' => $al, 'tag' => $r['tag'], 'folder' => $r['folder'], 'needs_parent' => (bool)$r['needs_parent'], 'own_folder' => (bool)$r['own_folder'], 'learned' => (bool)($r['learned'] ?? 0), 'badge' => (bool)($r['badge'] ?? 0)]; };
$fields = function () { return ['aliases' => array_values(array_filter(array_map('trim', preg_split('/[,\n]+/u', (string)($_POST['aliases'] ?? ''))), 'strlen')), 'o' => ['tag' => (($t = trim((string)($_POST['tag'] ?? ''))) !== '' ? $t : null), 'folder' => (($t = trim((string)($_POST['folder'] ?? ''))) !== '' ? $t : null), 'needs_parent' => !empty($_POST['needs_parent']), 'badge' => !empty($_POST['badge']), 'own_folder' => !empty($_POST['own_folder'])]]; };

if ($a === 'list') {
    $l = array_map($entry, $dd->query('SELECT * FROM entries ORDER BY type, name COLLATE NOCASE')->fetchAll(PDO::FETCH_ASSOC));
    $out(['entries' => $l, 'priority' => dict_set('priority', ['character', 'franchise', 'artist']), 'owner' => sess_is_owner()]);
}
if ($a === 'export') { $out(['text' => dict_export()]); }
if ($a === 'badges') { $out(dict_badges()); }
if ($a === 'learn_ignore' && !$post) { $out(['names' => dict_learn_ignore()]); }
if ($a === 'test') {   // type a file name (or a path with folders) and see what it would get
    $p = (string)($_POST['path'] ?? $_GET['path'] ?? ''); $out(dict_match(dict_sources($p)));
}
if ($a === 'suggest') {   // what the library itself tells: folder structure, words that come back, artists / parodies of nhentai names
    $src = ($_GET['source'] ?? 'video') === 'manga' ? 'manga' : 'video'; $o = ['folders' => [], 'words' => [], 'known' => 0]; [$idx] = dict_index();
    $exists = function ($name) use ($idx) { $t = explode(' ', dict_norm($name)); foreach ($idx[$t[0]] ?? [] as [$tok]) if ($tok === $t) return true; return false; };
    $names = [];
    if ($src === 'video') {
        require_once __DIR__.'/../../Video/lib/db.php'; $names = []; $vdb = $GLOBALS['db']; $paths = $vdb->query('SELECT path FROM videos')->fetchAll(PDO::FETCH_COLUMN);
        $seen = []; foreach ($paths as $p) { $parts = explode('/', $p); array_pop($parts); $names[] = basename($p); if (count($parts) >= 1) { $f = $parts[0]; $seen[$f]['n'] = ($seen[$f]['n'] ?? 0) + 1; if (count($parts) >= 2) $seen[$f]['kids'][$parts[1]] = ($seen[$f]['kids'][$parts[1]] ?? 0) + 1; } }
        foreach ($seen as $f => $v) { if ($exists($f)) { $o['known']++; } $o['folders'][] = ['name' => $f, 'type' => 'franchise', 'files' => $v['n'], 'known' => $exists($f), 'children' => array_map(fn($c, $n) => ['name' => $c, 'type' => 'character', 'files' => $n, 'known' => $exists($c)], array_keys($v['kids'] ?? []), array_values($v['kids'] ?? []))]; }
    } else {
        require_once __DIR__.'/../../Manga/lib/mdb.php'; $m = mdb(); $par = []; $art = []; $circ = []; $titles = [];
        foreach ($m->query("SELECT path FROM nodes WHERE kind='chapter'")->fetchAll(PDO::FETCH_COLUMN) as $p) {
            $b = basename($p); $names[] = $b; if (!preg_match('/^\[\d{3,7}\]/', $b)) continue; $x = nh_parse($b); $pa = trim((string)$x['parody']);
            if (in_array(dict_norm($pa), ['original', 'various', 'originals'], true)) $pa = '';   // "Original" is not a franchise
            if ($pa !== '') $par[$pa] = ($par[$pa] ?? 0) + 1;
            if ($x['artist']) { $art[$x['artist']] = ($art[$x['artist']] ?? 0) + 1; if (!empty($x['circle']) && dict_norm($x['circle']) !== dict_norm($x['artist'])) $circ[$x['artist']][$x['circle']] = ($circ[$x['artist']][$x['circle']] ?? 0) + 1; }
            $titles[] = [dict_norm((string)$x['title']), $pa];
        }
        arsort($par); arsort($art);
        foreach (array_slice($par, 0, 80, true) as $n => $c) $o['folders'][] = ['name' => (string)$n, 'type' => 'franchise', 'files' => $c, 'known' => $exists($n), 'children' => [], 'from' => 'parody in the name'];
        foreach (array_slice($art, 0, 80, true) as $n => $c) { $cl = $circ[$n] ?? []; arsort($cl); $o['folders'][] = ['name' => (string)$n, 'type' => 'artist', 'files' => $c, 'known' => $exists($n), 'children' => [], 'from' => 'artist in the name', 'alias' => $cl && reset($cl) >= 2 ? (string)array_key_first($cl) : '']; }
        // characters: nhentai folder names have no character field, but titles often name them. A word that comes back in titles of (mostly) ONE parody is probably a character of it.
        $skip = []; foreach (array_merge(array_keys($par), array_keys($art)) as $n) foreach (explode(' ', dict_norm((string)$n)) as $w) $skip[$w] = 1;
        $wc = []; foreach ($titles as [$t, $pa]) foreach (array_unique(explode(' ', $t)) as $w) { if (mb_strlen($w) < 3 || ctype_digit($w) || isset($skip[$w]) || in_array($w, DICT_NOISE, true) || in_array($w, ['with', 'and', 'the', 'from', 'that', 'this', 'your', 'her', 'his', 'day', 'days', 'love', 'sex', 'book', 'vol', 'part', 'hon', 'na', 'to', 'no', 'wa', 'ni', 'ga', 'de', 'mo'], true)) continue; $wc[$w]['n'] = ($wc[$w]['n'] ?? 0) + 1; if ($pa !== '') $wc[$w]['p'][$pa] = ($wc[$w]['p'][$pa] ?? 0) + 1; }
        $guess = []; foreach ($wc as $w => $v) { if ($v['n'] < 3 || empty($v['p']) || $exists((string)$w)) continue; arsort($v['p']); $top = (string)array_key_first($v['p']); if (reset($v['p']) / $v['n'] < 0.75) continue; $guess[] = ['name' => mb_convert_case((string)$w, MB_CASE_TITLE), 'franchise' => $top, 'files' => reset($v['p']), 'of' => $v['n']]; }
        usort($guess, fn($x, $y) => $y['files'] <=> $x['files']); $o['characters'] = array_slice($guess, 0, 40);
    }
    $o['words'] = dict_unknown($names, 3); $out($o);
}
if (!$post) $out(['error' => 'Unknown action'], 400);
if ($a === 'add' || $a === 'update') {
    $type = (string)($_POST['type'] ?? ''); $name = trim((string)($_POST['name'] ?? '')); $pid = (int)($_POST['parent_id'] ?? 0) ?: null; $f = $fields();
    try {
        if ($a === 'update') { $id = (int)($_POST['id'] ?? 0); $q = $dd->prepare('SELECT * FROM entries WHERE id=?'); $q->execute([$id]); $r = $q->fetch(PDO::FETCH_ASSOC); if (!$r) $out(['error' => 'Not found'], 404);
            if ($r['type'] === 'category' && $pid) { for ($c = $pid, $i = 0; $c && $i < 8; $i++) { if ($c === $id) $out(['error' => 'A category cannot be inside itself'], 400); $q2 = $dd->prepare('SELECT parent_id FROM entries WHERE id=?'); $q2->execute([$c]); $c = (int)$q2->fetchColumn(); } }
            $dd->prepare('UPDATE entries SET name=?, parent_id=?, tag=?, folder=?, needs_parent=?, own_folder=?, badge=? WHERE id=?')->execute([$name ?: $r['name'], in_array($r['type'], ['character', 'franchise', 'category'], true) ? $pid : null, $f['o']['tag'], $f['o']['folder'], (int)$f['o']['needs_parent'], (int)$f['o']['own_folder'], (int)$f['o']['badge'], $id]);
            dict_aliases_set($id, $f['aliases'], $name ?: $r['name']); }
        else { if ($type === 'character' && $pid) { $q = $dd->prepare('SELECT type FROM entries WHERE id=?'); $q->execute([$pid]); if (!in_array($q->fetchColumn(), ['franchise', 'artist'], true)) $out(['error' => 'A character belongs to a franchise or an artist'], 400); }
            if ($type === 'category' && $pid) { $q = $dd->prepare('SELECT type FROM entries WHERE id=?'); $q->execute([$pid]); if ($q->fetchColumn() !== 'category') $out(['error' => 'A category can only be inside another category'], 400); }
            if ($type === 'franchise' && $pid) { $q = $dd->prepare('SELECT type FROM entries WHERE id=?'); $q->execute([$pid]); if ($q->fetchColumn() !== 'category') $out(['error' => 'A franchise belongs to a category'], 400); }
            $id = dict_add($type, $name, $f['aliases'], in_array($type, ['character', 'franchise', 'category'], true) ? $pid : null, $f['o']); }
    } catch (Throwable $e) { $out(['error' => $e instanceof InvalidArgumentException ? $e->getMessage() : 'Could not save (is there already an entry with this name?)'], 400); }
    dict_touch(); $q = $dd->prepare('SELECT * FROM entries WHERE id=?'); $q->execute([$id]); $row = $q->fetch(PDO::FETCH_ASSOC);
    $learned = in_array($row['type'], ['franchise', 'category'], true) ? dict_learn([(int)$id]) : [];   // a franchise (or category) was added / changed: its folders already tell the characters
    $out(['entry' => $entry($row), 'learned' => $learned, 'offers' => in_array($row['type'], ['franchise', 'category'], true) ? dict_learn_offers() : [], 'badges' => dict_badges()]);
}
if ($a === 'delete') {
    $q = $dd->prepare('SELECT * FROM entries WHERE id=?'); $q->execute([(int)($_POST['id'] ?? 0)]); $r = $q->fetch(PDO::FETCH_ASSOC);
    if ($r && $r['type'] === 'character' && !empty($r['learned']) && $r['parent_id']) dict_excl_add('learn:'.$r['parent_id'], dict_norm($r['name']));   // a character that was found in the folders and that you took out stays out
    $dd->prepare('UPDATE entries SET parent_id=NULL WHERE parent_id=? AND type=\'franchise\'')->execute([(int)($_POST['id'] ?? 0)]);   // deleting a category keeps its franchises
    $dd->prepare('DELETE FROM entries WHERE id=?')->execute([(int)($_POST['id'] ?? 0)]); dict_touch(); $out(['ok' => 1]);   // its characters go with it
}   // its characters go with it
if ($a === 'import') { $r = dict_import((string)($_POST['text'] ?? '')); $touched = $r['touched'] ?? []; unset($r['touched']); $r['learned'] = $touched ? dict_learn($touched) : []; $out($r); }
if ($a === 'quickadd') {   // several suggestions from "Find in my library" at once (owner): [{type: franchise|artist|character, name, alias?, franchise?}]
    $n = 0; foreach ((array)json_decode((string)($_POST['items'] ?? '[]'), true) as $it) {
        $type = (string)($it['type'] ?? ''); $name = trim((string)($it['name'] ?? '')); if ($name === '' || !in_array($type, ['franchise', 'artist', 'character'], true)) continue;
        try {
            if ($type === 'character') { $f = trim((string)($it['franchise'] ?? '')); if ($f === '') continue; $pe = dict_find('franchise', $f); dict_add('character', $name, [], $pe ? (int)$pe['id'] : dict_add('franchise', $f, [])); }
            else { $ex = dict_find($type, $name); dict_add($type, $name, array_filter([(string)($it['alias'] ?? '')], 'strlen'), $ex ? $ex['parent_id'] : null); }
            $n++;
        } catch (Throwable $e) {}
    }
    dict_touch(); $l = dict_learn(); $out(['ok' => 1, 'added' => $n, 'learned' => $l]);
}
if ($a === 'nhentai') {   // artist, parody and language out of nhentai style names in the manga library
    if (!sess_is_owner()) $out(['error' => 'Only the owner can do this'], 403);
    require_once __DIR__.'/../nameparse.php';
    $f = dirname(__DIR__, 2).'/storage/manga.db'; if (!is_file($f)) $out(['error' => 'Open the manga library first']);
    $m = new PDO('sqlite:'.$f); $n = 0; $seen = [];
    foreach ($m->query('SELECT path FROM nodes')->fetchAll(PDO::FETCH_COLUMN) as $path) {
        $p = nh_parse(preg_replace('/\.(cbz|zip)$/i', '', basename((string)$path)));
        if ($p['id'] === null && $p['event'] === null && !($p['artist'] && $p['lang'])) continue;   // nhentai style: [id], (event), or [artist] together with [language]
        $add = [['artist', $p['artist']], ['tag', $p['lang']]];
        foreach (explode(',', (string)$p['parody']) as $x) if (strcasecmp(trim($x), 'original') !== 0) $add[] = ['franchise', $x];
        foreach ($add as [$type, $name]) {
            $name = trim((string)$name); $k = $type.'|'.mb_strtolower($name); if ($name === '' || isset($seen[$k])) continue; $seen[$k] = 1;
            if (!dict_find($type, $name)) { dict_add($type, $name); $n++; }
        }
    }
    dict_touch(); $out(['ok' => 1, 'added' => $n]);
}
if ($a === 'learn') { $l = dict_learn(); $out(['learned' => $l, 'offers' => dict_learn_offers()]); }   // "Learn from my folders": all franchises
if ($a === 'learn_franchises') {   // the owner accepted what the category folders offered: each folder becomes a franchise (or a category of its own) inside that category
    $cid = (int)($_POST['category'] ?? 0); $q = $dd->prepare("SELECT * FROM entries WHERE id=? AND type='category'"); $q->execute([$cid]); if (!$q->fetch()) $out(['error' => 'No such category'], 404);
    $offer = []; foreach (dict_learn_offers() as $o) if ($o['category'] === $cid) foreach ($o['items'] as $it) $offer[$it['name']] = $it['as'];
    $want = (array)json_decode((string)($_POST['items'] ?? $_POST['names'] ?? '[]'), true); $dismiss = ($_POST['dismiss'] ?? '') === '1'; $made = [];
    foreach ($want as $w) {
        $name = is_array($w) ? (string)($w['name'] ?? '') : (string)$w; $as = is_array($w) && in_array($w['as'] ?? '', ['category', 'character'], true) ? $w['as'] : 'franchise';
        if (!isset($offer[$name])) continue;
        if ($dismiss) { dict_excl_add('learnf:'.$cid, dict_norm($name)); continue; }
        dict_add($as, $name, [], $as === 'character' ? null : $cid, ['learned' => 1]); $made[] = $name;
    }
    $l = dict_learn(); $out(['franchises' => $made, 'learned' => $l, 'offers' => dict_learn_offers(), 'badges' => dict_badges()]);
}
if ($a === 'learn_ignore') {   // folder names that are never characters. get: the list. set (owner): saves it and takes learned characters with such a name out again
    if (isset($_POST['names'])) {
        $l = array_values(array_unique(array_filter(array_map(fn($x) => trim($x), preg_split('/[,\n]+/u', (string)$_POST['names'])), 'strlen'))); dict_put('learn_ignore', $l); $n = 0;
        foreach ($dd->query("SELECT id,name FROM entries WHERE type='character' AND learned=1")->fetchAll(PDO::FETCH_ASSOC) as $c) if (in_array(dict_norm($c['name']), dict_learn_ignore(), true)) { $dd->prepare('DELETE FROM entries WHERE id=?')->execute([$c['id']]); $n++; }
        dict_touch(); $out(['ok' => 1, 'removed' => $n, 'names' => dict_learn_ignore()]);
    }
    $out(['names' => dict_learn_ignore()]);
}
if ($a === 'priority') {
    $p = array_values(array_intersect(array_unique(array_filter(explode(',', (string)($_POST['order'] ?? '')))), ['character', 'franchise', 'artist'])); if (count($p) !== 3) $out(['error' => 'Give all three: character, franchise, artist'], 400);
    dict_put('priority', $p); dict_touch(); $out(['priority' => $p]);
}
$out(['error' => 'Unknown action'], 400);
