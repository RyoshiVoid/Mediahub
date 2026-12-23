<?php
define('INFO_AS_LIB', 1); require __DIR__.'/info.php';
header('Content-Type: application/json; charset=utf-8');
// Page counts for the cards on screen: ?p[]=series/chapter&p[]=... (max 40). Uses the same per-folder cache as the Info dialog; stops after ~4 s and lists the rest in "todo" so the page asks again.
$t0 = microtime(true); $out = []; $todo = [];
foreach (array_slice(array_values(array_filter((array)($_GET['p'] ?? []), 'is_string')), 0, 40) as $p) {
    $rel = (string)crel(trim(str_replace('\\', '/', $p), '/'));
    if ($rel === '') { $out[$p] = null; continue; }
    if (microtime(true) - $t0 > 4) { $todo[] = $p; continue; }
    $i = info_get($rel);
    $out[$p] = isset($i['error']) ? null : ['pages' => (int)($i['pages'] ?? 0), 'chapters' => isset($i['chapters']) ? (int)$i['chapters'] : null, 'partial' => !empty($i['partial'])];
}
echo json_encode(['counts' => $out ?: new stdClass, 'todo' => $todo], JSON_INVALID_UTF8_SUBSTITUTE | JSON_UNESCAPED_UNICODE);
