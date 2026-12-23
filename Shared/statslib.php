<?php
// Watch / reading statistics (storage/stats.json). Used by Video/api.php?a=watch, Manga/api/state.php (a=seen) and Shared/api/stats.php (the hub dashboard).
// {"days": {"2026-10-18": {"vs": seconds watched, "vn": videos started, "mc": chapters opened}}, "vid": {"<video id>": {"s": seconds, "n": plays, "t": last time}}, "man": {"<series folder>": {"n": opens, "t": last time}}}
require_once __DIR__ . '/sessions.php';
function stats_file() { return sess_file('stats.json'); }   // per session
function stats_load() { $d = is_file(stats_file()) ? json_decode((string)file_get_contents(stats_file()), true) : null; $d = is_array($d) ? $d : []; foreach (['days', 'vid', 'man'] as $k) if (!is_array($d[$k] ?? null)) $d[$k] = []; return $d; }
function stats_update(callable $fn) {   // read - change - write under a lock; a failure never breaks the page that called it
    try {
        $dir = dirname(stats_file()); if (!is_dir($dir)) return false;
        $lk = @fopen($dir . '/.statlock', 'c'); if ($lk) flock($lk, LOCK_EX);
        $d = stats_load(); $fn($d);
        krsort($d['days']); $d['days'] = array_slice($d['days'], 0, 800, true);                 // ~2 years of days
        uasort($d['vid'], fn($a, $b) => ($b['t'] ?? 0) <=> ($a['t'] ?? 0)); $d['vid'] = array_slice($d['vid'], 0, 3000, true);
        uasort($d['man'], fn($a, $b) => ($b['t'] ?? 0) <=> ($a['t'] ?? 0)); $d['man'] = array_slice($d['man'], 0, 1500, true);
        $t = stats_file() . '.' . getmypid() . '.tmp';
        if (@file_put_contents($t, json_encode($d, JSON_UNESCAPED_UNICODE)) !== false) @rename($t, stats_file()); else @file_put_contents(stats_file(), json_encode($d, JSON_UNESCAPED_UNICODE), LOCK_EX);
        if ($lk) { flock($lk, LOCK_UN); fclose($lk); }
        return true;
    } catch (Throwable $e) { return false; }
}
