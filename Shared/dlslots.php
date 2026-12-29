<?php
// At most DL_SITE downloads at once on the whole site and DL_PERSON per person. A slot is a locked file,
// so it frees itself when the download ends, is cancelled or PHP dies.
const DL_SITE = 10; const DL_PERSON = 3;
function dl_lock($name, $n) {
    $dir = dirname(__DIR__).'/storage/dlslots'; @mkdir($dir, 0777, true);
    for ($i = 0; $i < $n; $i++) { $h = @fopen("$dir/$name-$i.lock", 'c'); if ($h && flock($h, LOCK_EX | LOCK_NB)) return $h; if ($h) fclose($h); }
    return null;
}
function dl_person() { require_once __DIR__.'/sessions.php'; $id = sess_id(); return 'p'.md5($id === 'main' ? 'main' : $id); }
function dl_busy() {   // '' = a slot is free, otherwise what to tell the person
    $p = dl_lock(dl_person(), DL_PERSON); if (!$p) return 'You already have '.DL_PERSON.' downloads running. Wait for one to finish.';
    flock($p, LOCK_UN); $s = dl_lock('site', DL_SITE); if (!$s) return 'All '.DL_SITE.' download slots are in use. Try again in a few minutes.';
    flock($s, LOCK_UN); return '';
}
function dl_take() {   // keeps a slot until the script ends, or answers 429
    static $held = [];
    $p = dl_lock(dl_person(), DL_PERSON); $s = $p ? dl_lock('site', DL_SITE) : null;
    if (!$s) { http_response_code(429); header('Retry-After: 60'); header('Content-Type: text/plain; charset=utf-8'); exit(dl_busy() ?: 'Downloads are busy. Try again soon.'); }
    $held = [$p, $s];
}
