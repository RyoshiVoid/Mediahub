<?php
// Intro / recap / ending / preview times of a video.  storage/vsegments.json = {"s":{"<video id>":[{"i":id,"k":kind,"a":start s,"b":end s,"src":"manual|chapter|audio"}]}}
// Shared by every session (a time step belongs to the video, not to the person). Needs lib/db.php ($db, $root, $cfg).
// Automatic sources:  1) chapter names stored inside the file   2) "the same audio in several episodes of one folder" (what Plex / Jellyfin do)
const SEG_KINDS = ['intro', 'recap', 'ending', 'preview'];
const FP_RATE = 8000, FP_WIN = 4096, FP_HOP = 1024;   // one fingerprint number every 0.128 s

function seg_file() { return dirname(__DIR__, 2).'/storage/vsegments.json'; }
function seg_load() { $d = is_file(seg_file()) ? json_decode((string)file_get_contents(seg_file()), true) : null; return is_array($d['s'] ?? null) ? $d['s'] : []; }
function seg_change(callable $fn) {   // locked read-modify-write; returns what $fn returns
    $lk = fopen(dirname(seg_file()).'/.seglock', 'c'); flock($lk, LOCK_EX);
    $s = seg_load(); $r = $fn($s); $t = seg_file().'.'.getmypid().'.tmp';
    if (file_put_contents($t, json_encode(['s' => $s ?: new stdClass])) !== false) rename($t, seg_file());
    flock($lk, LOCK_UN); return $r;
}
function seg_new($k, $a, $b, $src) { return ['i' => bin2hex(random_bytes(4)), 'k' => $k, 'a' => round($a, 1), 'b' => round($b, 1), 'src' => $src]; }
function seg_sort(array $l) { usort($l, fn($p, $q) => $p['a'] <=> $q['a']); return array_values($l); }

function seg_run(array $cmd) {   // stdout of ffmpeg / ffprobe (no shell, so any file name is safe)
    $nul = DIRECTORY_SEPARATOR === '\\' ? 'NUL' : '/dev/null';
    $p = proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['file', $nul, 'w']], $pipes); if (!is_resource($p)) return '';
    $o = stream_get_contents($pipes[1]); fclose($pipes[1]); proc_close($p); return (string)$o;
}
function seg_chapters($file) {
    global $cfg;
    $j = json_decode(seg_run([$cfg['ffprobe'], '-v', 'error', '-show_chapters', '-of', 'json', $file]), true); $out = [];
    foreach ($j['chapters'] ?? [] as $c) {
        $t = mb_strtolower(trim((string)($c['tags']['title'] ?? ''))); $a = (float)($c['start_time'] ?? 0); $b = (float)($c['end_time'] ?? 0);
        $k = preg_match('~\b(intro|opening)\b|^op\s*\d*$~u', $t) ? 'intro' : (preg_match('~\brecap\b|previously~u', $t) ? 'recap'
           : (preg_match('~\b(ending|outro|credits)\b|^ed\s*\d*$~u', $t) ? 'ending' : (preg_match('~\bpreview\b|next episode~u', $t) ? 'preview' : '')));
        if ($k && $b - $a >= 3 && $b - $a <= 600) $out[] = seg_new($k, $a, $b, 'chapter');
    }
    return $out;
}

/* ---------------- audio fingerprint: 32 bits per frame = "did the energy step between two neighbouring bands grow since the last frame" ---------------- */
function fp_fft(array &$re, array &$im, array &$cos, array &$sin) {   // in place, length = power of two
    $n = count($re);
    for ($i = 1, $j = 0; $i < $n; $i++) { for ($bit = $n >> 1; $j & $bit; $bit >>= 1) $j ^= $bit; $j |= $bit;
        if ($i < $j) { $t = $re[$i]; $re[$i] = $re[$j]; $re[$j] = $t; $t = $im[$i]; $im[$i] = $im[$j]; $im[$j] = $t; } }
    for ($len = 2; $len <= $n; $len <<= 1) { $h = $len >> 1; $step = intdiv($n, $len);
        for ($k = 0; $k < $h; $k++) { $wr = $cos[$k * $step]; $wi = $sin[$k * $step];
            for ($a = $k; $a < $n; $a += $len) { $b = $a + $h; $xr = $re[$b] * $wr - $im[$b] * $wi; $xi = $re[$b] * $wi + $im[$b] * $wr;
                $re[$b] = $re[$a] - $xr; $im[$b] = $im[$a] - $xi; $re[$a] += $xr; $im[$a] += $xi; } } }
}
function fp_compute($file, $from, $len) {   // -> list of ints, -1 = silence
    global $cfg;
    $pcm = seg_run([$cfg['ffmpeg'], '-v', 'error', '-ss', (string)$from, '-t', (string)$len, '-i', $file, '-vn', '-sn', '-ac', '1', '-ar', (string)FP_RATE, '-f', 's16le', '-']);
    $total = strlen($pcm) >> 1; $N = FP_WIN >> 1; if ($total < FP_WIN * 2) return [];
    $han = []; for ($i = 0; $i < FP_WIN; $i++) $han[] = 0.5 - 0.5 * cos(2 * M_PI * $i / (FP_WIN - 1));
    $cos = []; $sin = []; for ($i = 0; $i < $N >> 1; $i++) { $cos[] = cos(-2 * M_PI * $i / $N); $sin[] = sin(-2 * M_PI * $i / $N); }
    $edge = []; for ($b = 0; $b <= 33; $b++) $edge[] = (int)round(200 * pow(3500 / 200, $b / 33) * FP_WIN / FP_RATE);   // 33 bands, 200 - 3500 Hz
    $tc = []; $ts = []; for ($k = 0; $k < $edge[33]; $k++) { $tc[] = cos(-2 * M_PI * $k / FP_WIN); $ts[] = sin(-2 * M_PI * $k / FP_WIN); }
    $out = []; $prev = null;
    for ($p = 0; $p + FP_WIN <= $total; $p += FP_HOP) {
        $x = array_values(unpack('v*', substr($pcm, $p * 2, FP_WIN * 2))); $re = []; $im = []; $pow = 0;
        for ($i = 0; $i < FP_WIN; $i += 2) {
            $u = $x[$i] > 32767 ? $x[$i] - 65536 : $x[$i]; $w = $x[$i + 1] > 32767 ? $x[$i + 1] - 65536 : $x[$i + 1];
            $pow += $u * $u; $re[] = $u * $han[$i]; $im[] = $w * $han[$i + 1];
        }
        fp_fft($re, $im, $cos, $sin);
        $E = [];
        for ($b = 0; $b < 33; $b++) {
            $e = 0.0;
            for ($k = $edge[$b]; $k < $edge[$b + 1]; $k++) {   // split the half-length transform back into the real spectrum
                $m = $N - $k; $er = ($re[$k] + $re[$m]) / 2; $ei = ($im[$k] - $im[$m]) / 2; $or = ($im[$k] + $im[$m]) / 2; $oi = ($re[$m] - $re[$k]) / 2;
                $r = $er + $or * $tc[$k] - $oi * $ts[$k]; $i2 = $ei + $or * $ts[$k] + $oi * $tc[$k]; $e += $r * $r + $i2 * $i2;
            }
            $E[] = $e;
        }
        if ($prev !== null) {
            $h = 0; for ($b = 0; $b < 32; $b++) if (($E[$b] - $E[$b + 1]) - ($prev[$b] - $prev[$b + 1]) > 0) $h |= 1 << $b;
            $out[] = sqrt($pow / ($N)) < 40 ? -1 : $h;
        }
        $prev = $E;
    }
    return $out;
}
function fp_window($dur, $part) { $len = min($part === 'head' ? 600 : 360, $dur * 0.5); return [$part === 'head' ? 0 : max(0, $dur - $len), $len]; }
function fp_get($file, $dur) {   // fingerprint of the start and the end of one video, kept in storage/segfp
    $dir = dirname(__DIR__, 2).'/storage/segfp'; if (!is_dir($dir)) mkdir($dir, 0777, true);
    $c = $dir.'/'.md5($file.'|'.filemtime($file).'|'.filesize($file)).'.json';
    if (is_file($c) && ($d = json_decode((string)file_get_contents($c), true))) return $d;
    $d = []; foreach (['head', 'tail'] as $part) { [$from, $len] = fp_window($dur, $part); $d[$part] = fp_compute($file, $from, $len); }
    if ($d['head'] || $d['tail']) file_put_contents($c, json_encode($d));
    return $d;
}
function fp_match(array $A, array $B, $minSec = 12) {   // longest stretch of A that also sounds in B: [start, end] seconds inside A, or null
    static $pc = null; if ($pc === null) { $pc = [0]; for ($i = 1; $i < 65536; $i++) $pc[$i] = $pc[$i >> 1] + ($i & 1); }
    // noisy fingerprints rarely match in all 32 bits, so every byte of the number votes for a time shift on its own (a real match shows up as one big peak)
    $idx = []; foreach ($B as $j => $h) if ($h >= 0) for ($c = 0; $c < 4; $c++) $idx[($c << 8) | (($h >> ($c * 8)) & 255)][] = $j;
    $votes = [];
    foreach ($A as $i => $h) {
        if ($h < 0) continue;
        for ($c = 0; $c < 4; $c++) foreach ($idx[($c << 8) | (($h >> ($c * 8)) & 255)] ?? [] as $j) $votes[$i - $j] = ($votes[$i - $j] ?? 0) + 1;
    }
    arsort($votes); $best = null; $bestLen = 0; $W = 24; $need = (int)ceil($minSec * FP_RATE / FP_HOP); $na = count($A); $nb = count($B);
    $cand = []; foreach (array_slice(array_keys($votes), 0, 8) as $o) foreach ([$o - 1, $o, $o + 1] as $c) $cand[$c] = 1;   // the real shift is rarely a whole number of frames
    foreach (array_keys($cand) as $o) {
        $d = [];
        for ($i = 0; $i < $na; $i++) { $j = $i - $o; if ($j < 0 || $j >= $nb || $A[$i] < 0 || $B[$j] < 0) { $d[] = 16; continue; } $x = $A[$i] ^ $B[$j]; $d[] = $pc[$x & 0xFFFF] + $pc[($x >> 16) & 0xFFFF]; }
        $sum = 0; $from = -1; $to = -1;
        for ($i = 0; $i <= $na; $i++) {
            if ($i < $na) $sum += $d[$i]; if ($i >= $W) $sum -= $d[$i - $W];
            $good = $i < $na && $i >= $W - 1 && $sum / $W <= 11.6;
            if ($good) { if ($from < 0) $from = $i - ($W >> 1); $to = $i - ($W >> 1); }
            elseif ($from >= 0) { if ($to - $from >= $need && $to - $from > $bestLen) { $bestLen = $to - $from; $best = [$from, $to]; $bd = $d; } $from = -1; }
        }
    }
    if ($best) {   // the strict test cuts the edges short: walk outwards while the next 8 frames (1 s) still sound alike
        $ok = function ($i, $dir) use ($bd, $na) { $s = 0; for ($k = 0; $k < 8; $k++) { $x = $i + $dir * $k; if ($x < 0 || $x >= $na) return false; $s += $bd[$x]; } return $s / 8 <= 13; };
        while ($best[0] > 0 && $ok($best[0] - 1, -1)) $best[0]--;
        while ($best[1] < $na - 1 && $ok($best[1] + 1, 1)) $best[1]++;
    }
    $t = fn($n) => $n * FP_HOP / FP_RATE;
    return $best ? [$t($best[0]), $t($best[1]) + FP_WIN / FP_RATE / 2] : null;
}
function seg_episodes($db, $id) {   // the videos of the same folder (up to 40, the ones around this one), in natural order
    $st = $db->prepare('SELECT path FROM videos WHERE id=?'); $st->execute([$id]); $path = $st->fetchColumn(); $st->closeCursor(); if ($path === false) return [];
    $dir = dirname($path); $all = [];
    foreach ($db->query('SELECT id,path,dur FROM videos')->fetchAll(PDO::FETCH_ASSOC) as $r) if (dirname($r['path']) === $dir) $all[] = $r;
    usort($all, fn($p, $q) => strnatcasecmp($p['path'], $q['path']));
    $at = array_search($id, array_map(fn($r) => (int)$r['id'], $all), true);
    return array_slice($all, max(0, min((int)$at - 20, count($all) - 40)), 40);
}
function seg_pick(array $cands, $max) {   // several neighbours gave an answer: prefer one that another neighbour confirms, then the longest
    $cands = array_values(array_filter($cands, fn($c) => $c && $c[1] - $c[0] <= $max)); if (!$cands) return null;
    $score = function ($c) use ($cands) { $n = 0; foreach ($cands as $o) if (abs($o[0] - $c[0]) < 4) $n++; return [$n, $c[1] - $c[0]]; };
    usort($cands, fn($p, $q) => $score($q) <=> $score($p)); return $cands[0];
}
function seg_detect(array $eps, array $files) {   // $eps = rows of seg_episodes(), $files = id => path. Returns how many videos got a time step.
    $fp = []; foreach ($eps as $r) $fp[(int)$r['id']] = fp_get($files[(int)$r['id']], (float)$r['dur']);
    $found = [];
    foreach (array_keys($eps) as $i) {
        $id = (int)$eps[$i]['id']; $dur = (float)$eps[$i]['dur'];
        $near = array_keys($eps); usort($near, fn($p, $q) => abs($p - $i) <=> abs($q - $i)); $near = array_slice($near, 1, 3);
        foreach (['intro' => ['head', 200], 'ending' => ['tail', 300]] as $kind => [$part, $max]) {
            $c = []; foreach ($near as $n) $c[] = fp_match($fp[$id][$part] ?? [], $fp[(int)$eps[$n]['id']][$part] ?? []);
            if (!($m = seg_pick($c, $max))) continue;
            $from = fp_window($dur, $part)[0]; $a = $from + $m[0]; $b = min($dur, $from + $m[1]);
            if ($a < 2) $a = 0; if ($dur - $b < 8) $b = $dur;
            $found[$id][$kind] = seg_new($kind, $a, $b, 'audio');
        }
    }
    seg_change(function (&$s) use ($found) {
        foreach ($found as $id => $kinds) foreach ($kinds as $k => $new) {
            $list = $s[$id] ?? [];
            if (array_filter($list, fn($x) => $x['k'] === $k && $x['src'] !== 'audio')) continue;   // your own times (and the file's chapters) are never overwritten
            $list = array_filter($list, fn($x) => $x['k'] !== $k); $list[] = $new; $s[$id] = seg_sort($list);
        }
    });
    return count($found);
}
