<?php
// "Your own tag types", shared by Manga (api/tagtypes.php) and Video (api.php?a=types).
// A type = {id, name, color, rule, open, close, words, pat, opt, src}. rule '' = manual only, anything else = AUTOMATIC: the type fills itself.
//   sign    tags written between two signs, e.g. ( ) [ ] { } ~ ~                       (open, close)
//   rest    the title: the name without signs, brackets and trailing numbers
//   words   the name contains one of your words. "1080p, 4k=2160p|uhd" -> tag 1080p / tag 4k (also found as 2160p or uhd)   (words)
//   year    a year (1998, 2024) in the name; opt 'decade' gives 1990s / 2020s instead                                       (opt)
//   initial the first letter of the title (a-z, 0-9): an A-Z index
//   regex   your own pattern; capture group 1 (or the whole match) becomes the tag                                            (pat)
//   ext     (Video) the file type: mp4, mkv ...
//   size    (Video) the file size in buckets you set (sizes): default small / medium / large / huge
// Video also has src: which text the rule reads: 'name' (file name), 'folder' (its folder) or 'path' (whole path).
// RETIRED: the automatic rules are gone (the name dictionary replaced them). A type is a name + a colour that YOU give tags to by hand.
// The code below that evaluates rules is kept only so an old settings file can still be read; tt_retire() switches every rule off when types are loaded,
// and tt_clean() accepts no rule from a client any more.
const TT_RULES_COMMON = [''];
const TT_RULES_VIDEO = [''];
function tt_retire(array $types) {   // every type becomes manual: rule '' and the rule's fields dropped
    // The old default colours were rainbows on a dark blue theme.  A type that still has one of those
    // exact defaults moves with the new palette; a colour you picked yourself is left alone.
    $legacy = [
        'resolution' => ['#22d3ee' => '#c1a574'],
        'franchise' => ['#a78bfa' => '#c49599'],
        'category' => ['#38bdf8' => '#b29a8b'], 'categories' => ['#38bdf8' => '#b29a8b'],
        'characters' => ['#f472b6' => '#c49599'],
        'tags' => ['#fbbf24' => '#c1a574'],
    ];
    return array_map(function ($t) use ($legacy) {
        if (!is_array($t)) return $t;
        foreach (['open', 'close', 'words', 'pat', 'opt', 'sizes', 'src'] as $k) unset($t[$k]);
        $t['rule'] = '';
        $name = mb_strtolower(trim((string)($t['name'] ?? ''))); $col = mb_strtolower(trim((string)($t['color'] ?? '')));
        if (isset($legacy[$name][$col])) $t['color'] = $legacy[$name][$col];
        return $t;
    }, $types);
}
function tt_backup_once() {   // the first time after the rules were removed: copy the three settings files (a way back, nobody has to ask for it)
    $d = dirname(__DIR__).'/storage'; $mark = "$d/backup-rules/.retired"; if (is_file($mark)) return;
    $dir = "$d/backup-rules/".date('Ymd-His').'-before-rules-were-removed'; @mkdir($dir, 0777, true);
    foreach (['vtagtypes.json', 'mtagtypes.json', 'tagkinds.json'] as $f) if (is_file("$d/$f")) @copy("$d/$f", "$dir/$f");
    @file_put_contents($mark, date('c'));
}

const TT_SIZES_DEFAULT = 'small<300MB, medium<1.5GB, large<6GB, huge';
// Size buckets of the Video "size" rule: "small<300MB, medium<1.5GB, large<6GB, huge" -> [[slug, limit in bytes | null (= the rest)], ...] or an error text. KB MB GB TB are decimal (1 GB = 1e9), as before.
function tt_sizes($s) {
    $s = trim((string)$s); if ($s === '') $s = TT_SIZES_DEFAULT;
    $items = array_values(array_filter(array_map('trim', explode(',', $s)), fn($x) => $x !== ''));
    if (count($items) < 2 || count($items) > 8) return 'Use 2 to 8 buckets, for example: small<300MB, medium<1.5GB, large';
    $o = []; $prev = 0; $seen = []; $mult = ['kb' => 1e3, 'mb' => 1e6, 'gb' => 1e9, 'tb' => 1e12];
    foreach ($items as $i => $it) {
        if ($i === count($items) - 1) {
            if (strpos($it, '<') !== false) return 'The last bucket has no limit: write just its name, for example: …, huge';
            $name = $it; $lim = null;
        } else {
            if (!preg_match('/^(.+?)\s*<\s*([0-9]+(?:[.,][0-9]+)?)\s*(kb|mb|gb|tb)?$/iu', $it, $m)) return 'Write each bucket like  small<300MB  (name, <, limit, then KB / MB / GB / TB)';
            $name = trim($m[1]); $lim = (float)str_replace(',', '.', $m[2]) * $mult[strtolower($m[3] ?? 'mb')];
            if ($lim <= $prev) return 'The limits must grow: every bucket is bigger than the one before';
            $prev = $lim;
        }
        $sl = tt_slug($name); if ($sl === '') return 'Every bucket needs a name (letters or digits)';
        if (in_array($sl, $seen, true)) return 'Two buckets have the same name';
        $seen[] = $sl; $o[] = [$sl, $lim];
    }
    return $o;
}
function tt_reorder(array $types, array $ids) {   // the types in the order of $ids; unknown ids are ignored, types not named keep their place at the end
    $by = []; foreach ($types as $t) $by[(string)$t['id']] = $t; $o = [];
    foreach ($ids as $i) { $i = (string)$i; if (isset($by[$i])) { $o[] = $by[$i]; unset($by[$i]); } }
    foreach ($by as $t) $o[] = $t;
    return $o;
}
function tt_slug($s) { return mb_substr(trim(preg_replace('/[^\p{L}\p{N}]+/u', '-', mb_strtolower((string)$s)), '-'), 0, 40); }
function tt_re($pat) { return '~' . str_replace('~', '\~', $pat) . '~iu'; }

// Cleans the fields a client sent. Returns [type|null, error]. $types = the existing ones (for the duplicate-name check).
function tt_clean(array $in, array $types, $op, $id, $video) {
    $name = trim(preg_replace('/\s+/u', ' ', (string)($in['name'] ?? ''))); $col = (string)($in['color'] ?? '');
    if ($name === '' || mb_strlen($name) > 24) return [null, 'Give the type a name (1-24 characters)'];
    if (!preg_match('/^#[0-9a-fA-F]{6}$/', $col)) $col = '#f59e0b';
    foreach ($types as $t) if (mb_strtolower((string)$t['name']) === mb_strtolower($name) && ($op === 'add' || $t['id'] !== $id)) return [null, 'A type with that name already exists'];
    $rule = (string)($in['rule'] ?? ''); if (!in_array($rule, $video ? TT_RULES_VIDEO : TT_RULES_COMMON, true)) $rule = '';
    $so = (string)($in['open'] ?? ''); $sc = (string)($in['close'] ?? ''); $words = ''; $pat = ''; $opt = ''; $src = 'name';
    if ($rule === 'sign') {
        $okc = '/^[^\p{L}\p{N}\s\\\\\/:*?"<>|]{1,3}$/u';
        if (!preg_match($okc, $so) || !preg_match($okc, $sc)) return [null, 'A sign is 1-3 characters: no letters, digits, spaces or \\ / : * ? " < > | (Windows does not allow those in folder names)'];
    } else $so = $sc = '';
    if ($rule === 'words') {
        $items = [];
        foreach (preg_split('/[,\n]+/u', (string)($in['words'] ?? '')) as $w) { $w = trim(preg_replace('/\s+/u', ' ', $w)); if ($w !== '' && mb_strlen($w) <= 60 && tt_slug(explode('=', $w)[0]) !== '') $items[] = $w; }
        $items = array_slice(array_values(array_unique($items)), 0, 80);
        if (!$items) return [null, 'Write at least one word (separate them with commas)'];
        $words = implode(', ', $items);
    }
    if ($rule === 'regex') {
        $pat = trim((string)($in['pat'] ?? ''));
        if ($pat === '' || mb_strlen($pat) > 120) return [null, 'Write a pattern (up to 120 characters)'];
        if (@preg_match(tt_re($pat), '') === false) return [null, 'That pattern is not valid'];
    }
    $sizes = '';
    if ($rule === 'size' && $video) { $raw = trim((string)($in['sizes'] ?? '')); if (mb_strlen($raw) > 200) return [null, 'The size buckets are too long']; if ($raw !== '') { $r = tt_sizes($raw); if (!is_array($r)) return [null, $r]; $sizes = $raw; } }
    if ($rule === 'year') $opt = ((string)($in['opt'] ?? '')) === 'decade' ? 'decade' : '';
    if ($video) { $src = (string)($in['src'] ?? 'name'); if (!in_array($src, ['name', 'folder', 'path'], true)) $src = 'name'; }
    return [['name' => $name, 'color' => $col, 'rule' => $rule, 'open' => $so, 'close' => $sc, 'words' => $words, 'pat' => $pat, 'opt' => $opt, 'src' => $src, 'sizes' => $sizes], ''];
}

function tt_split($t) { return array_values(array_filter(array_map('trim', preg_split('/\s*[,;\/|]\s*/u', (string)$t)), fn($x) => $x !== '')); }
function tt_words($s) {   // "1080p, 4k=2160p|uhd" -> [[canon, [aliases...]], ...]
    $o = [];
    foreach (preg_split('/[,\n]+/u', (string)$s) as $w) {
        $w = trim($w); if ($w === '') continue;
        $p = explode('=', $w, 2); $canon = trim($p[0]); $al = [$canon];
        if (isset($p[1])) foreach (explode('|', $p[1]) as $a) if (trim($a) !== '') $al[] = trim($a);
        $o[] = [$canon, $al];
    }
    return $o;
}
function tt_wordre($alias) {   // "web dl" also matches web-dl / web.dl / webdl; never inside a longer word
    $parts = array_filter(preg_split('/[\s._-]+/u', mb_strtolower($alias)), fn($x) => $x !== '');
    return '/(?<![\p{L}\p{N}])' . implode('[\s._-]*', array_map(fn($x) => preg_quote($x, '/'), $parts)) . '(?![\p{L}\p{N}])/iu';
}
function tt_title($name, array $types, $video = false) {   // the title part of a name: no signs, brackets, chapter / episode / season numbers
    foreach ($types as $ty) if (($ty['rule'] ?? '') === 'sign' && ($ty['open'] ?? '') !== '') $name = preg_replace('/' . preg_quote($ty['open'], '/') . '(.*?)' . preg_quote($ty['close'], '/') . '/u', ' ', $name);
    $name = preg_replace('/\([^()]*\)|\[[^\[\]]*\]|\{[^{}]*\}/u', ' ', $name);
    $name = trim(preg_replace('/\s+/u', ' ', $name));
    if ($video) $name = preg_replace('/[\s._#-]*s\d{1,2}[\s._-]*e\d{1,4}.*$/iu', '', $name);
    $name = preg_replace('/[\s._#-]+(?:chapter|chap|ch|episode|ep|volume|vol|v|c)\.?[\s._#-]*\d+(?:\.\d+)?(?:\s*[-~]\s*\d+(?:\.\d+)?)?\s*$/iu', '', $name);
    $name = preg_replace('/[\s._#-]*\d+(?:\.\d+)?(?:\s*[-~]\s*\d+(?:\.\d+)?)?\s*$/u', '', $name);
    return trim($name);
}
// Every tag one type finds in one text. $ctx = ['ext' => 'mkv', 'size' => bytes] (Video only). Same results as the page's own copy of these rules (Manga/script.php).
function tt_eval(array $ty, $text, array $all, $ctx = [], $video = false) {
    $out = []; $rule = $ty['rule'] ?? '';
    if ($rule === 'sign') {
        if (preg_match_all('/' . preg_quote($ty['open'], '/') . '(.*?)' . preg_quote($ty['close'], '/') . '/u', $text, $m)) foreach ($m[1] as $g) foreach (tt_split($g) as $t) if (preg_match('/\p{L}/u', $t)) $out[] = tt_slug($t);
    } elseif ($rule === 'rest') {
        $r = tt_title($text, $all, $video); if (preg_match('/\p{L}/u', $r)) $out[] = tt_slug($r);
    } elseif ($rule === 'words') {
        foreach (tt_words($ty['words'] ?? '') as [$canon, $al]) foreach ($al as $a) if (preg_match(tt_wordre($a), $text)) { $out[] = tt_slug($canon); break; }
    } elseif ($rule === 'year') {
        if (preg_match_all('/(?<![0-9])(?:19|20)[0-9]{2}(?![0-9])/', $text, $m)) foreach (array_slice(array_unique($m[0]), 0, 2) as $y) $out[] = ($ty['opt'] ?? '') === 'decade' ? substr($y, 0, 3) . '0s' : $y;
    } elseif ($rule === 'initial') {
        $r = tt_title($text, $all, $video); if ($r === '') $r = $text;
        if (preg_match('/[\p{L}\p{N}]/u', $r, $m)) $out[] = preg_match('/\p{N}/u', $m[0]) ? '0-9' : mb_strtolower($m[0]);
    } elseif ($rule === 'regex') {
        if (@preg_match_all(tt_re($ty['pat'] ?? ''), $text, $m) && $m[0]) { $g = count($m) > 1 ? $m[1] : $m[0]; foreach (array_slice($g, 0, 5) as $x) if ($s = tt_slug($x)) $out[] = $s; }
    } elseif ($rule === 'ext' && $video) {
        if (($ctx['ext'] ?? '') !== '') $out[] = tt_slug($ctx['ext']);
    } elseif ($rule === 'size' && $video) {
        $b = (float)($ctx['size'] ?? 0); $L = tt_sizes($ty['sizes'] ?? ''); if (!is_array($L)) $L = tt_sizes('');   // your own buckets (type field 'sizes'), the old fixed ones when empty
        foreach ($L as [$bn, $lim]) if ($lim === null || $b < $lim) { $out[] = $bn; break; }
    }
    return array_values(array_unique(array_filter($out, fn($x) => $x !== '')));
}
