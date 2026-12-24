<?php
// Reads file / folder names. No dependencies, no disk access.
//   nh_parse($name)   nhentai style:  [id] (event) [circle (artist)] Title (Parody) [language] {group} [Digital]
//   ch_key($name)     "Title ch2" -> ['key' => 'title', 'base' => 'Title', 'num' => 2.0]   (null when the name has no chapter number)
function nh_parse($raw) {
    $s = trim((string)$raw);
    $o = ['id' => null, 'event' => null, 'circle' => null, 'artist' => null, 'title' => '', 'parody' => null, 'lang' => null, 'group' => null, 'flags' => [], 'extra' => []];
    if (preg_match('/^(?:\[(\d{3,7})\]|(\d{5,7})(?=\s*-?\s*[\[(]))\s*-?\s*/', $s, $m)) { $o['id'] = (int)($m[1] !== '' ? $m[1] : $m[2]); $s = substr($s, strlen($m[0])); }
    if (preg_match('/^\(([^)]*)\)\s*/u', $s, $m)) { $o['event'] = $m[1]; $s = substr($s, strlen($m[0])); }
    if (preg_match('/^\[([^\]]*)\]\s*/u', $s, $m)) {   // [circle (artist)]  or  [artist]
        $b = $m[1]; $s = substr($s, strlen($m[0]));
        if (preg_match('/^(.*?)\s*\(([^()]*)\)$/u', $b, $x)) { $o['circle'] = trim($x[1]); $o['artist'] = trim($x[2]); } else $o['artist'] = trim($b);
    }
    if (preg_match('/^(patreon|fanbox|pixiv|twitter|fantia)$/i', (string)$o['artist']) && preg_match('/^\(([^)]*)\)\s*/u', $s, $m)) { $o['artist'] = trim($m[1]); $s = substr($s, strlen($m[0])); }   // [Patreon] (Name)
    $s = preg_replace('/\s*\(\d+\)$/', '', $s);   // trailing "(1)" = a second copy of the same gallery
    while (preg_match('/\s*[\[{]([^\]}]*)[\]}]\s*$/u', $s, $m) || ($o['parody'] === null && preg_match('/\s*\(([^()]+)\)\s*$/u', $s, $m))) {
        if (substr(rtrim($m[0]), -1) === ')') { $o['parody'] = str_replace('_', '/', trim($m[1])); $s = substr($s, 0, -strlen($m[0])); continue; }   // (series) may stand before or after [English]   // trailing [English] {group} [Digital] [Pixiv 123]
        $t = trim($m[1]); $s = substr($s, 0, -strlen($m[0]));
        if (preg_match('/^(english|japanese|chinese|korean|spanish|french|german|russian|thai|vietnamese|italian|portuguese|indonesian)$/i', $t)) $o['lang'] = $t;
        elseif (preg_match('/^(digital|decensored|uncensored|colorized|full color|textless|ongoing|complete)$/i', $t)) $o['flags'][] = strtolower($t);
        elseif (preg_match('/^(pixiv|fanbox|patreon|twitter)\b/i', $t)) $o['extra'][] = $t;
        else $o['group'] = $t;
    }
    $t = preg_replace('/(?<!\w)_([^_]+)_(?!\w)/u', '"$1"', $s);   // _word_ = quotation marks, any other _ = "/" (that is how nhentai writes both)
    $o['title'] = trim(str_replace('_', '/', $t));
    return $o;
}
function nh_category($path) { return stripos(explode('/', (string)$path)[0], 'nhentai') !== false; }   // only this manga category is read as nhentai
// (COMIC Anthurium 2018-05) in a name is a magazine, not a series
function nh_read($name) {   // what to tag from one gallery name, or null. The ONE rule used by tagging and both dictionary buttons
    $n = preg_replace('/\.(cbz|zip)$/i', '', (string)$name);
    if (!preg_match('/^(?:\[?\d{3,7}\]?\s*-?\s*)?(?:\([^)]*\)\s*)?\[/u', $n)) return null;
    $x = nh_parse($n);
    $list = fn($v) => array_values(array_filter(array_map('trim', explode(',', (string)$v)), fn($t) => $t !== '' && !in_array(mb_strtolower($t), ['various', 'original', 'originals', 'unknown', 'anonymous'], true)));
    $artists = $list($x['artist']); $circle = $list($x['circle'])[0] ?? null;
    if (!$artists && $circle) { $artists = [$circle]; $circle = null; }   // [Circle (Various)]
    return ['artists' => $artists, 'circle' => $circle, 'parodies' => array_values(array_filter($list($x['parody']), fn($v) => !preg_match('/^comic\s|\d{4}-\d{2}/iu', $v))), 'lang' => $x['lang'] ? ucfirst(strtolower($x['lang'])) : null, 'title' => $x['title']];
}
function ch_key($name) {   // "Berserk ch3", "Berserk - Chapter 15 - The Title", "Berserk Vol 3 Ch 12 (Digital)", "Berserk 16 END"  ->  ['key' => 'berserk', 'base' => 'Berserk', 'num' => 15.0]  (null = not a numbered chapter)
    $n = preg_replace('/\.(cbz|zip|cbr|rar|7z)$/i', '', (string)$name);
    if (preg_match('/^\[\d{3,7}\]/', $n)) $n = nh_parse($n)['title'];
    $n = trim(preg_replace('/\s+/u', ' ', preg_replace('/\[[^\]]*\]|\([^()]*\)/u', ' ', $n)));   // [Group] and (2019) / (Digital), wherever they stand
    // a volume next to a chapter number: the chapter number is the one that counts ("Vol 3 Ch 12", "Ch 12 Vol 3")
    if (preg_match('/(?:^|[\s._-])(?:chapter|ch|episode|ep|#)\.?\s*\d/iu', $n)) $n = trim(preg_replace('/(?:^|[\s._-])(?:volume|vol|v)\.?\s*\d+(?:\.\d+)?/iu', ' ', $n));
    $n = trim(preg_replace('/(?<=\d)(?:[\s._-]+(?:end|final|fin|complete|completed|uncensored|decensored|digital|raw|colou?r(?:ed)?|eng(?:lish)?))+\s*$/iu', '', $n));   // "16 END", "3 final"
    $mk = '(?:chapter|ch|episode|ep|volume|vol|v|part|pt)';
    // base, then (marker or just a separator), the number, an optional revision (v2) and an optional chapter title after " - " / ": "
    if (!preg_match('/^(.+?)(?:[\s._-]+'.$mk.'\.?[\s._-]*|[\s._-]+|\s*#\s*)(\d+(?:\.\d+)?)(?:\s*v\d+)?(?:\s*[-:\x{2013}\x{2014}]+\s*(?!\d)\S.*)?$/iu', $n, $m)) return null;
    $base = trim($m[1], " \t._-:"); if ($base === '') return null;
    return ['key' => mb_strtolower(preg_replace('/[^\p{L}\p{N}]+/u', '', $base)), 'base' => $base, 'num' => (float)$m[2]];
}
