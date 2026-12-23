<?php
// Helpers of the sorter (moving files into the folders the name dictionary points to).  Log of every move: storage/sortlog.json  (so it can be undone).
function sort_log() { $f = dirname(__DIR__).'/storage/sortlog.json'; $d = is_file($f) ? json_decode((string)file_get_contents($f), true) : null; return is_array($d['batches'] ?? null) ? $d['batches'] : []; }
function sort_log_save(array $b) { $f = dirname(__DIR__).'/storage/sortlog.json'; $t = $f.'.'.getmypid().'.tmp'; if (file_put_contents($t, json_encode(['batches' => array_slice($b, -30)], JSON_UNESCAPED_UNICODE)) !== false) rename($t, $f); }
function sort_clean_path($p) {   // a folder path made of dictionary names: Windows safe, no "..", at most 3 levels
    $o = []; foreach (explode('/', str_replace('\\', '/', (string)$p)) as $s) { $s = trim(preg_replace('/[\\\\\/:*?"<>|\x00-\x1f]+/u', ' ', $s)); $s = rtrim(trim(preg_replace('/\s+/u', ' ', $s)), '. '); if ($s === '' || $s === '..') continue; $o[] = mb_substr($s, 0, 80); }
    return implode('/', array_slice($o, 0, 3));
}
function sort_dirs_of($dir) {   // lower-case name => real name of the sub-folders of $dir. Listed ONCE per request: looking at a folder with thousands of entries again for every file made planning take minutes
    static $c = []; if (isset($c[$dir])) return $c[$dir];
    $m = []; if (is_dir($dir)) { try { foreach (new DirectoryIterator($dir) as $f) { if ($f->isDot() || !$f->isDir()) continue; $n = $f->getFilename(); $k = mb_strtolower($n); if (!isset($m[$k]) || strcmp($n, $m[$k]) < 0) $m[$k] = $n; } } catch (Throwable $e) {} }
    return $c[$dir] = $m;
}
function sort_match_case($root, $rel) {   // "honkai star rail" next to an existing "Honkai Star Rail": use the folder that is already there
    $cur = $root; $o = [];
    foreach (explode('/', $rel) as $seg) {
        $hit = sort_dirs_of($cur)[mb_strtolower($seg)] ?? null;
        $seg = $hit ?? $seg; $o[] = $seg; $cur .= '/'.$seg;
    }
    return implode('/', $o);
}
function sort_batch_add($src, array $moves, array $made) { $b = sort_log(); $id = 'b'.date('ymdHis').substr(md5(uniqid('', true)), 0, 4); $b[] = ['id' => $id, 't' => time(), 'src' => $src, 'moves' => $moves, 'made' => $made, 'undone' => false]; sort_log_save($b); return $id; }
function sort_made_dirs($root, $newDirRel) {   // folders that do not exist yet and will be created for this move (so an undo can remove them again)
    $made = []; $cur = ''; foreach (explode('/', $newDirRel) as $seg) { if ($seg === '') continue; $cur .= ($cur === '' ? '' : '/').$seg; if (!is_dir("$root/$cur")) $made[] = $cur; } return $made;
}
