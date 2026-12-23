<?php
// Where every deleted item came from: storage/binindex.json  {"videos": {"<path inside the bin>": {"o": "<original path>", "t": <deleted at>}}, "manga": {...}, "trash": {...}}
// Written by Video/api.php and Manga/api/delete.php when they move something into the recycle bin, read by Shared/bin.php.
// Items deleted before this file existed simply have no entry: the bin then assumes they go back to the same path they have inside it.
function bi_file() { return dirname(__DIR__).'/storage/binindex.json'; }
// One lock for the whole bin. Taking it again in the same request returns null (a second handle on Windows would wait for ourselves forever).
// Order when both are needed: Manga's mlock() first, then this one.
function bi_lock() {
    if (!empty($GLOBALS['bi_held'])) return null;
    $h = @fopen(dirname(__DIR__).'/storage/.binlock', 'c'); if ($h) flock($h, LOCK_EX);
    return $GLOBALS['bi_held'] = $h;
}
function bi_unlock($h) { if (!$h) return; flock($h, LOCK_UN); fclose($h); $GLOBALS['bi_held'] = null; }
function bi_load() {
    $f = bi_file(); $d = is_file($f) ? json_decode((string)file_get_contents($f), true) : null;
    $d = is_array($d) ? $d : [];
    foreach (['videos', 'manga', 'trash'] as $k) if (!isset($d[$k]) || !is_array($d[$k])) $d[$k] = [];
    return $d;
}
function bi_save($d) {   // temp file + rename: the index is never half-written
    $f = bi_file(); $t = $f.'.'.getmypid().'.tmp';
    if (file_put_contents($t, json_encode($d, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE)) === false) return false;
    if (@rename($t, $f)) return true;
    $ok = @copy($t, $f); @unlink($t); return $ok;
}
function bi_add($sec, $binRel, $orig, $meta = null) {   // $meta (videos): {"tags": [[tag, level], ...], "fav": [label, time] | null} - put back exactly as it was
    $lk = bi_lock(); $d = bi_load();
    $d[$sec][str_replace('\\', '/', $binRel)] = ['o' => str_replace('\\', '/', $orig), 't' => time()] + ($meta ? ['m' => $meta] : []);
    bi_save($d); bi_unlock($lk);
}
/* "a/b" covers "a/b" itself and everything below it */
function bi_under($key, $rel) { return $rel === '' || $key === $rel || strncmp($key, $rel.'/', strlen($rel) + 1) === 0; }
