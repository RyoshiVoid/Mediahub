<?php
// THE NAME DICTIONARY  (shared by Video and Manga)  -  storage/dict.db
//   franchise   Honkai Star Rail          aliases: honkai star rail, honkai star, honkai, hsr
//   character   Robin  (of a franchise)   aliases: robin
//   artist      rdreamer                  aliases: r dreamer          (an artist can own original characters: parent = the artist)
// dict_match() reads folder names + a file name and says which entries it found, WHY, and where the file would be sorted to.
const DICT_NOISE = ['4k', '8k', 'hd', 'uhd', 'full', 'scenes', 'scene', 'sex', 'nsfw', 'uncensored', 'decensored', 'animation', 'animated', 'compilation', 'episode', 'ep', 'english', 'digital', 'mp4', 'mkv', 'webm', 'the', 'and', 'of', 'a', 'x', 'x', 'vs', 'with', 'part', 'final', 'new', 'v2', 'v3'];

function dict_path() { require_once __DIR__.'/dbdir.php'; return db_path('dict.db'); }
function dict_db() {
    static $db = null; if ($db) return $db;
    $db = new PDO('sqlite:'.dict_path()); $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION); $db->exec('PRAGMA busy_timeout=15000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON');
    $db->exec("CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY, type TEXT NOT NULL, name TEXT NOT NULL, parent_id INTEGER REFERENCES entries(id) ON DELETE CASCADE, tag TEXT, folder TEXT, needs_parent INTEGER DEFAULT 0, own_folder INTEGER DEFAULT 0);
               CREATE UNIQUE INDEX IF NOT EXISTS e_uni ON entries(type, lower(name), IFNULL(parent_id, 0));
               CREATE TABLE IF NOT EXISTS aliases(entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE, norm TEXT NOT NULL, alias TEXT NOT NULL, PRIMARY KEY(entry_id, norm));
               CREATE INDEX IF NOT EXISTS a_norm ON aliases(norm);
               CREATE TABLE IF NOT EXISTS excl(target TEXT NOT NULL, tag TEXT NOT NULL, PRIMARY KEY(target, tag));
               CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);
               CREATE TABLE IF NOT EXISTS proposals(id INTEGER PRIMARY KEY, uid INTEGER, who TEXT, kind TEXT, name TEXT, aliases TEXT, parent TEXT, note TEXT, created INTEGER, status TEXT DEFAULT 'open');");   // proposals = what members suggest for the dictionary; the owner accepts or dismisses
    try { $db->exec('ALTER TABLE entries ADD COLUMN learned INTEGER DEFAULT 0'); } catch (Throwable $e) {}
    try { $db->exec('ALTER TABLE entries ADD COLUMN badge INTEGER DEFAULT 0'); } catch (Throwable $e) {}
    try { $db->exec("ALTER TABLE entries ADD COLUMN scope TEXT DEFAULT ''"); } catch (Throwable $e) {}   // '' = video and manga, or only one of them   // 1 = shown as a badge on the thumbnails (video and manga cards)   // 1 = found by looking at the folders (see dict_learn), not typed in
    return $db;
}
function dict_scope($s) { return $s === 'video' || $s === 'manga' ? $s : ''; }
function dict_norm($s) {   // "Robin_(Honkai:_Star_Rail)" -> "robin honkai star rail"
    $s = mb_strtolower((string)$s); $s = str_replace(["'", '’', '`'], '', $s);
    return trim(preg_replace('/[^\p{L}\p{N}]+/u', ' ', $s));
}
function dict_snake($s) { return trim(preg_replace('/[^\p{L}\p{N}]+/u', '_', mb_strtolower((string)$s)), '_'); }
function dict_tag($e, $parent = null) {   // the tag an entry gives to a file:  robin_(honkai_star_rail)  /  honkai_star_rail  /  rdreamer     (override per entry with its "tag" field)
    if (!empty($e['tag'])) return $e['tag'];
    if (in_array($e['type'], ['franchise', 'category', 'tag'], true)) return trim(preg_replace('/[^\p{L}\p{N}]+/u', '-', mb_strtolower($e['name'])), '-');   // genshin-impact: the same as the tag its folder gets, so the two merge
    $t = dict_snake($e['name']); if ($e['type'] === 'character' && $parent && $parent['type'] === 'franchise') $t .= '_('.dict_snake($parent['name']).')';   // sara_(genshin_impact)
    return $t;
}
function dict_rev() { return (int)dict_set('rev', 0); }
function dict_touch() { dict_put('rev', dict_rev() + 1); }   // every change of the dictionary: automatic tags are worked out again
function dict_excl_add($target, $tag) { dict_db()->prepare('INSERT OR IGNORE INTO excl(target,tag) VALUES(?,?)')->execute([$target, $tag]); }   // "never tag this here"
function dict_excl_del($target, $tag) { dict_db()->prepare('DELETE FROM excl WHERE target=? AND tag=?')->execute([$target, $tag]); }
function dict_excl_map($prefix) { $o = []; $q = dict_db()->prepare('SELECT target,tag FROM excl WHERE target LIKE ?'); $q->execute([$prefix.'%']); foreach ($q->fetchAll(PDO::FETCH_NUM) as [$t, $g]) $o[$t][$g] = 1; return $o; }
function dict_set($k, $default = null) { $q = dict_db()->prepare('SELECT v FROM settings WHERE k=?'); $q->execute([$k]); $v = $q->fetchColumn(); return $v === false ? $default : json_decode($v, true); }
function dict_put($k, $v) { dict_db()->prepare('INSERT OR REPLACE INTO settings(k,v) VALUES(?,?)')->execute([$k, json_encode($v)]); }

/* ---------------- editing ---------------- */
function dict_aliases_set($id, array $aliases, $name) {
    $db = dict_db(); $db->prepare('DELETE FROM aliases WHERE entry_id=?')->execute([$id]); $ins = $db->prepare('INSERT OR IGNORE INTO aliases(entry_id,norm,alias) VALUES(?,?,?)');
    foreach (array_merge([$name], $aliases) as $a) { $a = trim((string)$a); if ($a === '') continue; $n = dict_norm($a); if ($n !== '' && mb_strlen($n) >= 2) $ins->execute([$id, $n, $a]); }   // the name itself always matches too
}
function dict_add($type, $name, array $aliases = [], $parent = null, array $o = []) {   // -> id (an existing entry with the same name / parent is updated, so importing twice is harmless)
    if (!in_array($type, ['category', 'franchise', 'character', 'artist', 'tag'], true)) throw new InvalidArgumentException('bad type');
    $name = trim((string)$name); if ($name === '') throw new InvalidArgumentException('empty name');
    $db = dict_db(); $q = $db->prepare('SELECT id FROM entries WHERE type=? AND lower(name)=lower(?) AND IFNULL(parent_id,0)=CAST(? AS INTEGER)'); $q->execute([$type, $name, (int)$parent]); $id = (int)$q->fetchColumn();
    if ($id) $db->prepare('UPDATE entries SET tag=COALESCE(?,tag), folder=COALESCE(?,folder), needs_parent=?, own_folder=? WHERE id=?')->execute([$o['tag'] ?? null, $o['folder'] ?? null, (int)($o['needs_parent'] ?? 0), (int)($o['own_folder'] ?? 0), $id]);
    else { $db->prepare('INSERT INTO entries(type,name,parent_id,tag,folder,needs_parent,own_folder,learned,badge,scope) VALUES(?,?,?,?,?,?,?,?,?,?)')->execute([$type, $name, $parent ?: null, $o['tag'] ?? null, $o['folder'] ?? null, (int)($o['needs_parent'] ?? 0), (int)($o['own_folder'] ?? 0), (int)($o['learned'] ?? 0), (int)($o['badge'] ?? 0), dict_scope($o['scope'] ?? '')]); $id = (int)$db->lastInsertId(); }
    $old = []; if ($id) { $q = $db->prepare('SELECT alias FROM aliases WHERE entry_id=?'); $q->execute([$id]); $old = $q->fetchAll(PDO::FETCH_COLUMN); }
    dict_aliases_set($id, array_unique(array_merge($old, $aliases)), $name); dict_touch(); return $id;
}
function dict_find($type, $name) {   // an existing entry by type + name (whoever its parent is), or null
    $q = dict_db()->prepare('SELECT * FROM entries WHERE type=? AND lower(name)=lower(?) ORDER BY id LIMIT 1'); $q->execute([$type, trim((string)$name)]); return $q->fetch(PDO::FETCH_ASSOC) ?: null;
}
function dict_import($text) {   // one line per category / franchise / artist:
    //   %r34 = rule34 | Genshin Impact ; Honkai Star Rail                       (a category and the franchises that belong to it)
    //   %Anime < r34 = animes                                                    (a category INSIDE another one)
    //   ~big boobs = busty, oppai                                                (a plain tag: any word you want turned into a tag)
    //   Honkai Star Rail = honkai, hsr | Robin? ; Firefly = fire fly, sam ; Kafka
    //   @rdreamer = r dreamer | Some Original Character
    //   "?" after a character = "only when its franchise is found too" (for names like Robin, May, Ruby).  A line without "=" is just a name.
    $r = ['tags' => 0, 'categories' => 0, 'franchises' => 0, 'characters' => 0, 'artists' => 0, 'errors' => []]; $touched = [];
    foreach (preg_split('/\R/u', (string)$text) as $n => $line) {
        $line = trim($line); if ($line === '' || $line[0] === '#') continue;
        [$head, $kids] = array_pad(explode('|', $line, 2), 2, ''); [$name, $al] = array_pad(explode('=', $head, 2), 2, ''); $name = trim($name);
        $scope = ''; foreach (['name', 'al'] as $v) if (preg_match('/\s*\[(video|manga)\]\s*$/i', $$v, $sm)) { $scope = strtolower($sm[1]); $$v = trim(substr($$v, 0, -strlen($sm[0]))); }
        $artist = ($name !== '' && $name[0] === '@'); if ($artist) $name = trim(substr($name, 1));
        $cat = ($name !== '' && $name[0] === '%'); if ($cat) $name = trim(substr($name, 1));
        $tg = ($name !== '' && $name[0] === '~'); if ($tg) $name = trim(substr($name, 1));
        $inside = null; if ($cat && strpos($name, '<') !== false) { [$name, $inside] = array_map('trim', explode('<', $name, 2)); }   // %Anime < r34  = the category Anime inside r34
        if ($name === '') { $r['errors'][] = 'Line '.($n + 1).': no name'; continue; }
        try {
            $aliases = array_filter(array_map('trim', explode(',', $al)), 'strlen');
            if ($tg) { dict_add('tag', $name, $aliases, null, ['scope' => $scope]); $r['tags'] = ($r['tags'] ?? 0) + 1; dict_touch(); continue; }
            if ($cat) {
                $par = null; if ($inside !== null && $inside !== '') { $pe = dict_find('category', $inside); $par = $pe ? (int)$pe['id'] : dict_add('category', $inside, []); }
                $pid = dict_add('category', $name, $aliases, $par); $r['categories']++; $touched[] = $pid;
                foreach (explode(';', $kids) as $f) {   // the franchises of this category: an existing franchise is moved into it, a new one is made
                    $f = trim($f); if ($f === '') continue; $ex = dict_find('franchise', $f);
                    if ($ex) dict_db()->prepare('UPDATE entries SET parent_id=? WHERE id=?')->execute([$pid, $ex['id']]); else { $touched[] = dict_add('franchise', $f, [], $pid); $r['franchises']++; }
                }
                dict_touch(); continue;
            }
            $keep = $artist ? null : dict_find('franchise', $name);   // a franchise written on its own line keeps the category it already has
            $pid = dict_add($artist ? 'artist' : 'franchise', $name, $aliases, $keep ? $keep['parent_id'] : null, ['scope' => $scope]);
            if ($scope !== '') dict_db()->prepare('UPDATE entries SET scope=? WHERE id=?')->execute([$scope, $pid]); $r[$artist ? 'artists' : 'franchises']++; if (!$artist) $touched[] = $pid;
            foreach (explode(';', $kids) as $c) {
                $c = trim($c); if ($c === '') continue; [$cn, $ca] = array_pad(explode('=', $c, 2), 2, ''); $cn = trim($cn); $needs = substr($cn, -1) === '?'; if ($needs) $cn = trim(substr($cn, 0, -1));
                if ($cn === '') continue; dict_add('character', $cn, array_filter(array_map('trim', explode(',', $ca)), 'strlen'), $pid, ['needs_parent' => $needs]); $r['characters']++;
            }
        } catch (Throwable $e) { $r['errors'][] = 'Line '.($n + 1).': '.$e->getMessage(); }
    }
    return $r + ['touched' => $touched];
}
function dict_export() {   // the same text format, so the dictionary can be edited as text and pasted back
    $db = dict_db(); $out = [];
    $al = function ($id, $name) use ($db) { $q = $db->prepare('SELECT alias FROM aliases WHERE entry_id=? ORDER BY alias'); $q->execute([$id]); return array_values(array_filter($q->fetchAll(PDO::FETCH_COLUMN), fn($a) => dict_norm($a) !== dict_norm($name))); };
    foreach ($db->query("SELECT * FROM entries WHERE type='category' ORDER BY name COLLATE NOCASE")->fetchAll(PDO::FETCH_ASSOC) as $e) {
        $pc = $e['parent_id'] ? $db->query('SELECT name FROM entries WHERE id='.(int)$e['parent_id'])->fetchColumn() : '';
        $q = $db->prepare("SELECT name FROM entries WHERE parent_id=? AND type='franchise' ORDER BY name COLLATE NOCASE"); $q->execute([$e['id']]); $f = $q->fetchAll(PDO::FETCH_COLUMN); $a = $al($e['id'], $e['name']);
        $out[] = '%'.$e['name'].($pc ? ' < '.$pc : '').($a ? ' = '.implode(', ', $a) : '').($f ? ' | '.implode(' ; ', $f) : '');
    }
    foreach ($db->query("SELECT * FROM entries WHERE type IN ('franchise','artist') ORDER BY type DESC, name COLLATE NOCASE")->fetchAll(PDO::FETCH_ASSOC) as $e) {
        $kids = []; $q = $db->prepare("SELECT * FROM entries WHERE parent_id=? AND type='character' ORDER BY name COLLATE NOCASE"); $q->execute([$e['id']]);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $c) { $a = $al($c['id'], $c['name']); $kids[] = $c['name'].($c['needs_parent'] ? '?' : '').($a ? ' = '.implode(', ', $a) : ''); }
        $a = $al($e['id'], $e['name']); $out[] = ($e['type'] === 'artist' ? '@' : '').$e['name'].($a ? ' = '.implode(', ', $a) : '').($e['scope'] ? ' ['.$e['scope'].']' : '').($kids ? ' | '.implode(' ; ', $kids) : '');
    }
    foreach ($db->query("SELECT * FROM entries WHERE type='tag' ORDER BY name COLLATE NOCASE")->fetchAll(PDO::FETCH_ASSOC) as $e) { $a = $al($e['id'], $e['name']); $out[] = '~'.$e['name'].($a ? ' = '.implode(', ', $a) : '').($e['scope'] ? ' ['.$e['scope'].']' : ''); }
    return implode("\n", $out);
}

/* ---------------- matching ---------------- */
function dict_index($section = '') {   // [first token => [ [tokens, [entry ids], alias], ... longest first ]]  and  id => entry
    $db = dict_db(); $E = []; foreach ($db->query('SELECT * FROM entries') as $r) $E[(int)$r['id']] = $r;
    $by = []; foreach ($db->query('SELECT entry_id,norm,alias FROM aliases') as $r) { $sc = $E[(int)$r['entry_id']]['scope'] ?? ''; if ($section !== '' && $sc !== '' && $sc !== $section) continue; $by[$r['norm']]['ids'][] = (int)$r['entry_id']; $by[$r['norm']]['alias'] = $r['alias']; }
    $idx = []; foreach ($by as $norm => $v) { $t = explode(' ', $norm); $idx[$t[0]][] = [$t, $v['ids'], $v['alias']]; }
    foreach ($idx as &$l) usort($l, fn($a, $b) => count($b[0]) <=> count($a[0])); return [$idx, $E];
}
function dict_match(array $sources, $idxE = null) {   // $sources = [['text' => 'Honkai Star Rail', 'label' => 'folder “Honkai Star Rail”'], ['text' => 'robin dance.mp4', 'label' => 'file name']]
    [$idx, $E] = $idxE ?: dict_index(); $hits = [];
    foreach ($sources as $si => $s) {
        $t = array_values(array_filter(explode(' ', dict_norm($s['text'])), 'strlen')); $n = count($t);
        for ($i = 0; $i < $n;) {
            $took = 0;
            foreach ($idx[$t[$i]] ?? [] as [$tok, $ids, $alias]) { $l = count($tok); if ($i + $l <= $n && array_slice($t, $i, $l) === $tok) { $hits[] = ['ids' => $ids, 'alias' => implode(' ', $tok), 'label' => $s['label'], 'si' => $si, 'full' => $l === $n]; $took = $l; break; } }
            $i += $took ?: 1;
        }
    }
    $acc = []; $why = []; $amb = []; $done = [];   // accepted entry ids, reasons
    $accept = function ($id, $h) use (&$acc, &$why, $E) {
        if (!isset($acc[$id])) $acc[$id] = true; $why[$id][] = '“'.$h['alias'].'” in '.$h['label'];
        $c = $id; for ($up = 0; $up < 6; $up++) {   // a franchise brings its category, a category brings the category it sits in
            $pid = (int)($E[$c]['parent_id'] ?? 0); if (!$pid || ($E[$pid]['type'] ?? '') !== 'category' || !in_array($E[$c]['type'], ['franchise', 'category'], true)) break;
            if (!isset($acc[$pid])) { $acc[$pid] = true; $why[$pid][] = 'the category of “'.$E[$c]['name'].'”'; } $c = $pid;
        }
    };
    for ($pass = 0; $pass < 6; $pass++) {
        $changed = false;
        foreach ($hits as $k => $h) {
            if (isset($done[$k])) continue;
            $ids = $h['ids']; $ta = array_filter($ids, fn($i) => $E[$i]['type'] === 'tag'); $ca = array_filter($ids, fn($i) => $E[$i]['type'] === 'category'); $fr = array_filter($ids, fn($i) => $E[$i]['type'] === 'franchise'); $ar = array_filter($ids, fn($i) => $E[$i]['type'] === 'artist'); $ch = array_filter($ids, fn($i) => $E[$i]['type'] === 'character');
            if (count($ta) === 1 && !$ca && !$fr && !$ch && !$ar) { $accept(reset($ta), $h); $done[$k] = 1; $changed = true; continue; }   // a plain tag: only when the word means nothing else
            if (count($ca) === 1 && !$fr && !$ch && !$ar && !$ta) { $accept(reset($ca), $h); $done[$k] = 1; $changed = true; continue; }
            if (count($fr) === 1 && !$ch && !$ar && !$ca && !$ta) { $accept(reset($fr), $h); $done[$k] = 1; $changed = true; continue; }
            if (count($ar) === 1 && !$ch && !$fr) { $accept(reset($ar), $h); $done[$k] = 1; $changed = true; continue; }
            if ($ch || $fr || $ar) {
                // a name that could be a character AND a franchise etc.: characters are judged by their parent
                $ok = [];
                foreach ($ch as $c) { $p = (int)$E[$c]['parent_id']; if ($p && isset($acc[$p])) $ok[] = $c; elseif (!$p || !$E[$c]['needs_parent']) $ok[] = $c; }
                $withParent = array_filter($ok, fn($c) => $E[$c]['parent_id'] && isset($acc[(int)$E[$c]['parent_id']]));
                if ($withParent) $ok = array_values($withParent);   // franchise evidence beats a bare name
                if (count($ok) === 1 && count($ch) >= 1) { $c = $ok[0]; $accept($c, $h); if ($E[$c]['parent_id']) $accept((int)$E[$c]['parent_id'], ['alias' => $E[$c]['name'], 'label' => 'its character “'.$E[$c]['name'].'”']); $done[$k] = 1; $changed = true; }
            }
        }
        if (!$changed) break;
    }
    foreach ($hits as $k => $h) if (!isset($done[$k]) && count($h['ids']) > 1 && !array_filter($h['ids'], fn($i) => isset($acc[$i]))) {   // "robin" = two different characters and nothing tells which
        $opts = array_filter($h['ids'], fn($i) => !($E[$i]['needs_parent'] && !$E[$i]['parent_id'])); if (count($opts) > 1) $amb[] = ['alias' => $h['alias'], 'label' => $h['label'], 'options' => array_map(fn($i) => ['id' => $i, 'name' => $E[$i]['name'], 'type' => $E[$i]['type'], 'parent' => $E[$i]['parent_id'] ? $E[(int)$E[$i]['parent_id']]['name'] : null], array_values($opts))];
    }
    // (Characters nobody typed in are NOT guessed from folder or file names any more: dict_learn() reads the folders of your franchises and PUTS the characters into the dictionary, where you see them.)
    $tags = []; $order = array_keys($acc);
    foreach ($order as $id) { $e = $E[$id]; $p = $e['parent_id'] ? $E[(int)$e['parent_id']] : null; $tags[] = ['id' => $id, 'type' => $e['type'], 'name' => $e['name'], 'tag' => dict_tag($e, $p), 'parent' => $p ? $p['name'] : null, 'why' => array_values(array_unique($why[$id])), 'implied' => !empty($e['implied'])]; }
    $fo = dict_folder($tags, $E); if ($fo['path'] === null && $amb && $fo['reason'] === 'nothing found') $fo['reason'] = 'needs a decision: “'.$amb[0]['alias'].'” could be '.count($amb[0]['options']).' different things';
    return ['tags' => $tags, 'ambiguous' => $amb, 'folder' => $fo];
}
function dict_folder(array $tags, array $E) {   // where the file would be sorted to: [Category/] + the first thing that was found, in the order set in "priority" (default character, franchise, artist)
    $prio = dict_set('priority', null); if (!is_array($prio) || count(array_unique($prio)) !== 3 || array_diff($prio, ['character', 'franchise', 'artist'])) $prio = ['character', 'franchise', 'artist']; $by = ['character' => [], 'franchise' => [], 'artist' => [], 'category' => [], 'tag' => []];
    foreach ($tags as $t) $by[$t['type']][] = $t;
    foreach ($by['artist'] as $t) if ($E[$t['id']]['own_folder']) { $prio = array_merge(['artist'], array_diff($prio, ['artist'])); break; }   // "always keep this artist together"
    $name = fn($t) => $E[$t['id']]['folder'] ?: $E[$t['id']]['name'];
    $cat = null;   // Category (/ Sub-category ...): the accepted categories must lie on ONE line (each one inside the one before), the deepest ends it
    if ($by['category']) {
        $chain = function ($id) use ($E) { $o = []; for ($i = 0; $id && $i < 6; $i++) { array_unshift($o, $id); $p = (int)($E[$id]['parent_id'] ?? 0); $id = ($p && ($E[$p]['type'] ?? '') === 'category') ? $p : 0; } return $o; };
        $best = []; foreach ($by['category'] as $t) { $c = $chain($t['id']); if (count($c) > count($best)) $best = $c; }
        foreach ($by['category'] as $t) if (!in_array($t['id'], $best, true)) return ['path' => null, 'cat' => null, 'reason' => 'several categories: '.implode(' / ', array_map(fn($x) => $x['name'], $by['category']))];
        $cat = implode('/', array_map(fn($i) => $E[$i]['folder'] ?: $E[$i]['name'], $best));
    }
    $pre = $cat !== null ? $cat.'/' : '';
    foreach ($prio as $type) {
        $l = $by[$type]; if (!$l) continue;
        if ($type === 'character') {
            $fr = array_unique(array_map(fn($t) => $t['parent'] ?? '', $l)); if (count($fr) > 1) return ['path' => null, 'cat' => $cat, 'reason' => 'characters of different franchises: '.implode(' / ', array_filter($fr))];
            $c = $l[0]; $pe = $E[$c['id']]['parent_id'] ? $E[(int)$E[$c['id']]['parent_id']] : null;
            $pf = $pe ? ($pe['folder'] ?: $pe['name']) : null; return ['path' => $pre.($pf ? $pf.'/' : '').$name($c), 'cat' => $cat, 'reason' => 'character “'.$c['name'].'”'.(count($l) > 1 ? ' (first of '.count($l).')' : '')];
        }
        if (count($l) > 1 && $type === 'franchise') return ['path' => null, 'cat' => $cat, 'reason' => 'several franchises: '.implode(' / ', array_column($l, 'name'))];
        return ['path' => $pre.$name($l[0]), 'cat' => $cat, 'reason' => $type.' “'.$l[0]['name'].'”'];
    }
    return $cat !== null ? ['path' => null, 'cat' => $cat, 'reason' => 'only the category “'.$cat.'” was found'] : ['path' => null, 'cat' => null, 'reason' => 'nothing found'];
}
function dict_sources($relpath) {   // "Honkai Star Rail/Robin/clip_720p.mp4" -> folder names + the file name
    $parts = explode('/', trim(str_replace('\\', '/', (string)$relpath), '/')); $file = array_pop($parts); $s = [];
    foreach ($parts as $p) $s[] = ['text' => $p, 'label' => 'folder “'.$p.'”', 'role' => 'folder'];
    $s[] = ['text' => preg_replace('/\.[A-Za-z0-9]{2,4}$/', '', (string)$file), 'label' => 'file name', 'role' => 'file']; return $s;
}
function dict_unknown(array $names, $min = 3) {   // words that come back in many names but are in no entry: probably an artist or a franchise to add
    [$idx] = dict_index(); $known = []; foreach ($idx as $l) foreach ($l as [$tok]) foreach ($tok as $w) $known[$w] = 1; $cnt = [];
    foreach ($names as $n) { $seen = []; foreach (explode(' ', dict_norm(preg_replace('/\b\d{3,4}p\b/i', ' ', $n))) as $w) if (mb_strlen($w) >= 4 && !ctype_digit($w) && !isset($known[$w]) && !in_array($w, DICT_NOISE, true) && !isset($seen[$w])) { $seen[$w] = 1; $cnt[$w] = ($cnt[$w] ?? 0) + 1; } }
    arsort($cnt); $o = []; foreach ($cnt as $w => $c) if ($c >= $min) $o[] = ['word' => $w, 'files' => $c]; return array_slice($o, 0, 60);
}

function dict_make_type(array $types, $name, $color, $video) {   // the id of the tag type called $name (made when it does not exist yet): [id, new types list or null]
    foreach ($types as $t) if (mb_strtolower((string)($t['name'] ?? '')) === mb_strtolower($name)) return [$t['id'], null];
    require_once __DIR__.'/tagrules.php'; [$c] = tt_clean(['name' => $name, 'color' => $color], $types, 'add', '', $video); if (!$c) return [null, null];
    $id = 'u'.substr(md5($name.microtime(true)), 0, 6); $types[] = ['id' => $id] + $c; return [$id, $types];
}

/* ---------------- learning from folders you already sorted ---------------- */
// category / franchise / character   (r34 / Genshin Impact / Raiden Shogun).  When a franchise or a category is in the dictionary and a folder of that name exists in your
// video or manga library (directly in the library folder, or one level down), then:
//   * every folder INSIDE a franchise folder is a character of it  -> added to the dictionary by itself ("learned", shown with a mark; delete one and it stays away)
//   * every folder INSIDE a category folder that is not known yet is probably a franchise -> only OFFERED (dict_learn_offers), you decide
function dict_libroots() { $b = dirname(__DIR__).'/storage'; return array_values(array_filter([@realpath("$b/videos"), @realpath("$b/manga")])); }
function dict_subdirs($dir) {   // the real sub-folders of $dir (no hidden ones, nothing the hub itself keeps there)
    static $c = []; if (isset($c[$dir])) return $c[$dir]; $o = [];
    try { foreach (new DirectoryIterator($dir) as $f) { if ($f->isDot() || !$f->isDir()) continue; $n = $f->getFilename(); if ($n === '' || $n[0] === '.' || in_array(strtolower($n), ['converted_cache', 'for delete', 'recycle bin', '@eadir', '$recycle.bin', 'system volume information'], true)) continue; $o[] = $n; } } catch (Throwable $e) {}
    natcasesort($o); return $c[$dir] = array_values($o);
}
function dict_clean_name($n) { return trim(preg_replace('/\s+/u', ' ', str_replace('_', ' ', (string)$n))); }
function dict_learn_scan($only = null) {   // -> [ ['entry' => row, 'dir' => absolute folder], ... ] folders that carry the name of a franchise (or category): in the library folder, one level down, and inside a category folder (categories can sit in categories)
    $db = dict_db(); $by = [];   // norm of a name or alias => entry rows
    $E = []; foreach ($db->query("SELECT * FROM entries WHERE type IN ('franchise','category')")->fetchAll(PDO::FETCH_ASSOC) as $r) { if ($only !== null && !in_array((int)$r['id'], $only, true)) continue; $E[(int)$r['id']] = $r; }
    if (!$E) return [];
    foreach ($db->query('SELECT entry_id,norm FROM aliases')->fetchAll(PDO::FETCH_NUM) as [$id, $norm]) if (isset($E[(int)$id])) $by[$norm][] = $E[(int)$id];
    $hit = []; $seen = []; $add = function ($e, $dir) use (&$hit, &$seen) { $k = $e['id'].'|'.$dir; if (isset($seen[$k])) return false; $seen[$k] = 1; $hit[] = ['entry' => $e, 'dir' => $dir]; return true; };
    foreach (dict_libroots() as $root) foreach (dict_subdirs($root) as $d1) {
        foreach ($by[dict_norm($d1)] ?? [] as $e) $add($e, "$root/$d1");
        foreach (dict_subdirs("$root/$d1") as $d2) foreach ($by[dict_norm($d2)] ?? [] as $e) $add($e, "$root/$d1/$d2");
    }
    for ($round = 0; $round < 4; $round++) {   // inside the folder of a category: more categories / franchises
        $new = 0; foreach ($hit as $h) { if ($h['entry']['type'] !== 'category') continue; foreach (dict_subdirs($h['dir']) as $d) foreach ($by[dict_norm($d)] ?? [] as $e) if ($add($e, $h['dir'].'/'.$d)) $new++; }
        if (!$new) break;
    }
    return $hit;
}
function dict_known_norms() { $o = []; foreach (dict_db()->query("SELECT a.norm FROM aliases a JOIN entries e ON e.id=a.entry_id WHERE e.type IN ('franchise','category','artist')")->fetchAll(PDO::FETCH_COLUMN) as $n) $o[$n] = 1; return $o; }
const DICT_NOT_A_NAME = ['misc', 'other', 'others', 'extra', 'extras', 'unsorted', 'new', 'inbox', 'temp', 'tmp', 'unknown', 'various', 'mixed', 'old', 'sfw', 'nsfw', 'trash', 'delete', 'backup', 'backups', 'all', 'featured', 'favorites', 'favourites', 'artwork', 'artworks', 'comics', 'comic', 'sets', 'collections', 'videos', 'images', 'pictures'];
function dict_learn_ignore() {   // folder names that are never characters (editable on the dictionary page)
    $l = dict_set('learn_ignore', null); if (!is_array($l)) $l = DICT_NOT_A_NAME; return array_values(array_unique(array_filter(array_map('dict_norm', $l), 'strlen')));
}
function dict_learn($only = null) {   // characters from the folders of the franchises (all of them, or just the entry ids in $only) -> [['franchise' => , 'name' => ], ...] the new ones
    $db = dict_db(); $added = []; $known = dict_known_norms(); $seen = []; $ign = array_flip(dict_learn_ignore());
    foreach (dict_learn_scan($only) as $h) {
        $e = $h['entry']; if ($e['type'] !== 'franchise') continue; $fid = (int)$e['id'];
        $have = []; $q = $db->prepare("SELECT a.norm FROM aliases a JOIN entries c ON c.id=a.entry_id WHERE c.parent_id=? AND c.type='character'"); $q->execute([$fid]); foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $n) $have[$n] = 1;
        $ex = []; $q = $db->prepare('SELECT tag FROM excl WHERE target=?'); $q->execute(['learn:'.$fid]); foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $n) $ex[$n] = 1;
        foreach (dict_subdirs($h['dir']) as $sub) {
            $name = dict_clean_name($sub); $norm = dict_norm($name);
            if (mb_strlen($norm) < 2 || ctype_digit(str_replace(' ', '', $norm)) || isset($ign[$norm]) || isset($known[$norm]) || isset($have[$norm]) || isset($ex[$norm]) || isset($seen[$fid.'|'.$norm])) continue;
            $seen[$fid.'|'.$norm] = 1; dict_add('character', $name, [], $fid, ['learned' => 1]); $added[] = ['franchise' => $e['name'], 'name' => $name];
        }
    }
    return $added;
}
function dict_learn_offers() {   // folders inside a category folder that no entry knows: [['category' => id, 'catname' => , 'items' => [['name' =>, 'as' => 'franchise'|'category'], ..]], ...] (offered, never added by themselves)
    $db = dict_db(); $known = dict_known_norms(); $ign = array_flip(dict_learn_ignore()); $o = [];
    foreach (dict_learn_scan() as $h) {
        $e = $h['entry']; if ($e['type'] !== 'category') continue; $ex = []; $q = $db->prepare('SELECT tag FROM excl WHERE target=?'); $q->execute(['learnf:'.$e['id']]); foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $n) $ex[$n] = 1;
        foreach (dict_subdirs($h['dir']) as $sub) {
            $name = dict_clean_name($sub); $norm = dict_norm($name); if (mb_strlen($norm) < 2 || isset($known[$norm]) || isset($ex[$norm]) || isset($ign[$norm])) continue;
            $inner = 0; foreach (dict_subdirs($h['dir'].'/'.$sub) as $x) if (isset($known[dict_norm($x)])) $inner++;   // it holds folders the dictionary knows (franchises / categories): it is probably a category of its own
            $o[$e['id']]['category'] = (int)$e['id']; $o[$e['id']]['catname'] = $e['name']; $o[$e['id']]['items'][$norm] = ['name' => $name, 'as' => $inner ? 'category' : 'franchise'];
        }
    }
    return array_values(array_map(fn($x) => ['category' => $x['category'], 'catname' => $x['catname'], 'items' => array_values($x['items'])], $o));
}

/* ---------------- badges on thumbnails ---------------- */
// Entries with the "show on thumbnails" tick: tag => label, for the video and manga cards (the tag of an entry is dict_tag()). (Video cards show the resolution by themselves.)
function dict_badges() {
    static $c = null; if ($c !== null) return $c;
    $f = dict_path(); $map = [];
    if (is_file($f)) {
        try {
            $E = []; foreach (dict_db()->query('SELECT * FROM entries')->fetchAll(PDO::FETCH_ASSOC) as $r) $E[(int)$r['id']] = $r;
            foreach ($E as $e) if (!empty($e['badge'])) { $p = $e['parent_id'] ? ($E[(int)$e['parent_id']] ?? null) : null; $map[dict_tag($e, $p)] = $e['name']; }
        } catch (Throwable $e) {}
    }
    return $c = ['tags' => (object)$map];
}

/* ---------------- your own name finders ----------------
   "what stands between START and END in a file name is an ARTIST" (or franchise / character / tag).  Languages and resolutions are never taken for names. */
const DICT_NOT_FOUND = '/^(english|japanese|chinese|korean|spanish|french|german|russian|thai|vietnamese|italian|portuguese|indonesian|digital|decensored|uncensored|colorized|full colou?r|textless|ongoing|complete|various|original|unknown|anonymous|\d{3,4}[pi]|[248]k|uhd|hd|sd|\d+\s*x\s*\d+|#?\d+)$/iu';
function dict_finders() { $l = dict_set('finders', []); return is_array($l) ? array_values($l) : []; }
function dict_finder_clean($r) {   // one rule from the page, or null
    $start = mb_substr((string)($r['start'] ?? ''), 0, 20); $end = mb_substr((string)($r['end'] ?? ''), 0, 20); $type = (string)($r['type'] ?? '');
    if (($start === '' && $end === '') || !in_array($type, ['artist', 'franchise', 'character', 'tag'], true)) return null;
    return ['start' => $start, 'end' => $end, 'type' => $type, 'scope' => dict_scope($r['scope'] ?? ''), 'auto' => !empty($r['auto']) ? 1 : 0];
}
function dict_finder_read($name, array $rule) {   // the names one rule reads out of one file / folder name
    $n = preg_replace('/\.(cbz|zip|cbr|rar|7z|mp4|mkv|webm|avi|mov|m4v)$/i', '', (string)$name);
    $s = preg_quote($rule['start'], '/'); $e = preg_quote($rule['end'], '/');
    if ($s === '') $re = '/^(.+?)'.$e.'/iu'; elseif ($e === '') $re = '/'.$s.'((?:(?!'.$s.').)+)$/iu'; else $re = '/'.$s.'((?:(?!'.$s.').)+?)'.$e.'/iu';
    if (!preg_match_all($re, $n, $m)) return [];
    $o = [];
    foreach ($m[1] as $found) foreach (explode(',', $found) as $x) { $x = trim($x, " \t_-."); if (mb_strlen($x) >= 2 && mb_strlen($x) <= 80 && !preg_match(DICT_NOT_FOUND, $x)) $o[dict_norm($x)] = $x; }
    unset($o['']); return array_values($o);
}
function dict_known($type, $name) {   // some entry of this type already answers to that name
    $q = dict_db()->prepare('SELECT 1 FROM aliases a JOIN entries e ON e.id=a.entry_id WHERE a.norm=? AND e.type=?'); $q->execute([dict_norm($name), $type]); return (bool)$q->fetchColumn();
}
function dict_finders_run($section, array $names) {   // the rules marked "add by itself": -> how many entries were added
    $rules = array_filter(dict_finders(), fn($r) => !empty($r['auto']) && ($r['scope'] === '' || $r['scope'] === $section));
    if (!$rules || !$names) return 0;
    $done = array_flip((array)dict_set('finder_done', [])); $n = 0; $new = false;   // added once: what you delete stays deleted
    foreach ($rules as $rule) foreach ($names as $name) foreach (dict_finder_read($name, $rule) as $x) {
        $k = $rule['type'].'|'.dict_norm($x); if (isset($done[$k])) continue; $done[$k] = 1; $new = true;
        if (!dict_known($rule['type'], $x)) { try { dict_add($rule['type'], $x, [], null, ['scope' => $rule['scope']]); $n++; } catch (Throwable $e) {} }
    }
    if ($new) dict_put('finder_done', array_keys($done));
    return $n;
}
function dict_drop_auto() {   // once: take out what the old nhentai reading had added by itself (a copy of dict.db is kept first)
    $auto = dict_set('nh_auto', null); if (!is_array($auto)) return;
    $db = dict_db(); $bak = dict_path().'.before-cleanup';
    if (!is_file($bak)) { try { $db->exec('VACUUM INTO '.$db->quote($bak)); } catch (Throwable $e) { return; } }
    try {
        $db->exec('BEGIN IMMEDIATE');   // take the write lock first: several requests arrive together, and only one may do this
        try {
            $auto = dict_set('nh_auto', null);   // another request may just have finished it
            if (is_array($auto)) {
                $auto = array_flip($auto); $del = $db->prepare('DELETE FROM entries WHERE id=?'); $kid = $db->prepare('SELECT COUNT(*) FROM entries WHERE parent_id=?');
                foreach ($db->query("SELECT * FROM entries WHERE type IN ('artist','franchise')")->fetchAll(PDO::FETCH_ASSOC) as $e) {
                    if (!isset($auto[$e['type'].'|'.dict_norm($e['name'])]) || $e['parent_id'] || $e['tag'] || $e['folder'] || $e['badge'] || $e['own_folder']) continue;   // you changed it: it is yours
                    $kid->execute([$e['id']]); $n = $kid->fetchColumn(); $kid->closeCursor(); if (!$n) $del->execute([$e['id']]);
                }
                $db->exec("DELETE FROM settings WHERE k='nh_auto'"); dict_touch();
            }
            $db->exec('COMMIT');
        } catch (Throwable $e) { $db->exec('ROLLBACK'); throw $e; }
    } catch (Throwable $e) { error_log('dictionary cleanup, tried again later: '.$e->getMessage()); }
}
