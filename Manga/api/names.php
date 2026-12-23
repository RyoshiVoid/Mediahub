<?php
// Every (...) and [...] value found in folder names (used for the rename suggestions). Cached for 2 minutes.
error_reporting(0); ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
require __DIR__.'/../lib/fs.php';
$f = sroot().'/mnames.json';
if (is_file($f) && filemtime($f) > time() - 120) { readfile($f); exit; }
$names = []; $top = ($l = listing('')) ? $l['dirs'] : [];
foreach ($top as $c) { $names[] = $c; if ($l = listing($c)) foreach ($l['dirs'] as $n) $names[] = $n; if (count($names) > 40000) break; }
$p = []; $b = []; $q = [];
foreach ($names as $n) {
    preg_match_all('/\(([^()]*)\)/u', $n, $m1); preg_match_all('/\[([^\[\]]*)\]/u', $n, $m2); preg_match_all('/\{([^{}]*)\}/u', $n, $m3);
    foreach ($m1[1] as $x) { $x = trim($x); if ($x !== '' && preg_match('/\p{L}/u', $x)) $p[$x] = ($p[$x] ?? 0) + 1; }
    foreach ($m3[1] as $x) { $x = trim($x); if ($x !== '' && preg_match('/\p{L}/u', $x)) $q[$x] = ($q[$x] ?? 0) + 1; }
    foreach ($m2[1] as $x) { $x = trim($x); if ($x !== '' && preg_match('/\p{L}/u', $x) && !preg_match('/^(?:(?:nhentai|nh)[\s#:_-]*)?#?\d+$/iu', $x)) $b[$x] = ($b[$x] ?? 0) + 1; }
}
arsort($p); arsort($b); arsort($q);
$out = json_encode(['paren' => array_map('strval', array_slice(array_keys($p), 0, 500)), 'bracket' => array_map('strval', array_slice(array_keys($b), 0, 500)), 'brace' => array_map('strval', array_slice(array_keys($q), 0, 500))], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
matomic($f, $out); echo $out;
