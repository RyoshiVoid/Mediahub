<?php // <hub>/database/<name>: kept outside storage/, so clearing storage keeps it. Older places are moved there once; if a move fails the old place stays in use.
function db_path($name, $root = null) {
    $root = $root ?: dirname(__DIR__).'/storage'; $dir = dirname($root).'/database'; $new = "$dir/$name";
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    if (!is_file("$dir/.htaccess")) @file_put_contents("$dir/.htaccess", "Require all denied\n");
    if (file_exists($new)) return $new;
    $lk = @fopen("$dir/.move.lock", 'c'); if ($lk) flock($lk, LOCK_EX); clearstatcache(); $use = $new;
    foreach (["$root/database/$name", "$root/$name"] as $old) {
        if (file_exists($new) || !file_exists($old)) continue;
        $done = [];
        foreach (['-wal', '-shm', '-journal', ''] as $x) { if (!file_exists($old.$x)) continue; if (!@rename($old.$x, $new.$x)) { foreach ($done as $d) @rename($new.$d, $old.$d); $use = $old; break; } $done[] = $x; }
        break;
    }
    if ($lk) fclose($lk);
    return $use;
}
