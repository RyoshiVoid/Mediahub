<?php
error_reporting(0); ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
require __DIR__.'/../lib/fs.php';
$rel = trim(str_replace('\\', '/', $_GET['path'] ?? ''), '/');
$d = listing($rel);
if ($d) {   // add hand-made tags of the folders shown here
    $man = [];
    foreach (mtags_load() as $p => $t) { $i = strrpos($p, '/'); if (($i === false ? '' : substr($p, 0, $i)) === $rel) $man[$i === false ? $p : substr($p, $i + 1)] = $t; }
    try { require_once __DIR__.'/../lib/mdict.php'; mdict_prepare($rel); $dc = mdict_children($rel); $dw = [];   // + the tags the name dictionary found (with the reason)
        foreach ($dc as $n => $v) { foreach ($v['tags'] ?? [] as $tag => $why) { $man[$n] = array_values(array_unique(array_merge($man[$n] ?? [], [$tag]))); $dw[$n][$tag] = $why; } }
        $d['dict'] = (object)$dw;
    } catch (Throwable $e) {}
    $d['manual'] = (object)$man;
}
echo json_encode($d ?: ['error' => 'Folder not found'], JSON_INVALID_UTF8_SUBSTITUTE | JSON_UNESCAPED_UNICODE);
