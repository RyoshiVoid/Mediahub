<?php
// MediaHub conversion helper (a faithful PHP port of the old Go "mediatool").
// Needs only PHP 8.0+ and ffmpeg/ffprobe; nothing to build or install.
//
//   php Video/tools/mediatool.php run <job.json>     do one job; progress goes to <job>.progress.json; <job>.cancel stops it
//   php Video/tools/mediatool.php probe <file>       what is in a video (JSON)
//   php Video/tools/mediatool.php plan <job.json>    show the ffmpeg command and the size estimate, do nothing
//   php Video/tools/mediatool.php hw                 which graphics-card encoder works here (nvenc, vaapi, qsv, amf or none)
//   php Video/tools/mediatool.php scan --root <videos> [--json]   list videos that are starved of bitrate for their size
//   php Video/tools/mediatool.php batch --kind enhance|convert ... do all of them one after another into the web folder
// The web side (Video/lib/jobs.php) writes the same JSON job files as before, so the contracts are unchanged.

const MT_VERSION = '1.0.0';
const MT_TONEMAP = 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p';

function mt_or_def($s, $d) { return ($s === '' || $s === null) ? $d : $s; }
function mt_atoi($s, $d) { $s = (string)$s; return preg_match('/^[+-]?\d+$/', $s) ? (int)$s : $d; }
function mt_atof($s, $d) { $s = trim((string)$s); return ($s !== '' && is_numeric($s)) ? (float)$s : $d; }
function mt_abs($n) { return $n < 0 ? -$n : $n; }

// flags: --name value, --name=value, or --name for a switch
function mt_parse_flags(array $args) {
    $flags = []; $rest = [];
    for ($i = 0; $i < count($args); $i++) {
        if (strncmp($args[$i], '--', 2) === 0) {
            $k = substr($args[$i], 2);
            $eq = strpos($k, '=');
            if ($eq !== false) { $flags[substr($k, 0, $eq)] = substr($k, $eq + 1); }
            elseif (isset($args[$i + 1]) && strncmp($args[$i + 1], '--', 2) !== 0) { $flags[$k] = $args[++$i]; }
            else { $flags[$k] = '1'; }
        } else { $rest[] = $args[$i]; }
    }
    return [$flags, $rest];
}

/* ---------------- names / plan ---------------- */

function mt_res_label($h) {
    $h = (int)$h;
    if ($h >= 2160) return '4K';
    if ($h >= 1440) return '2K';
    return $h.'p';
}

function mt_norm_level($s) { return in_array($s, ['high', 'max'], true) ? $s : 'balanced'; }
function mt_norm_strength($s) { return in_array($s, ['light', 'strong'], true) ? $s : 'medium'; }

// "Show 1080p x265" -> "Show 720p x265", "Movie" -> "Movie [720p]" (only the first label changes)
function mt_variant_name($base, $h) {
    $label = mt_res_label($h);
    $re = '/(^|[^A-Za-z0-9])(2160p|1440p|1080p|1080i|720p|576p|540p|480p|360p|4k|2k|uhd)([^A-Za-z0-9]|$)/i';
    if (preg_match($re, $base)) {
        $done = false;
        return preg_replace_callback($re, function ($m) use ($label, &$done) {
            if ($done) return $m[0];
            $done = true;
            return $m[1].$label.$m[3];
        }, $base, 1);
    }
    return $base.' ['.$label.']';
}

// real-name path of a converted copy inside storage/web: the same folders and name as the original, as .mp4
function mt_web_rel($rel, $suffix = '') {
    $rel = str_replace('\\', '/', (string)$rel);
    $base = preg_replace('/\.[^.\/\\\\]*$/', '', $rel);
    return $base.$suffix.'.mp4';
}

function mt_strength_for($s) {
    switch (mt_norm_strength((string)$s)) {
        case 'light': return ['hq' => 'hqdn3d=0.8:0.8:2.5:2.5', 'deblock' => '', 'cas' => 0.20, 'deband' => 0.02];
        case 'strong': return ['hq' => 'hqdn3d=2.4:2:7:6', 'deblock' => 'deblock=filter=strong:block=8', 'cas' => 0.45, 'deband' => 0.045];
    }
    return ['hq' => 'hqdn3d=1.4:1.2:4:3.5', 'deblock' => 'deblock=filter=weak:block=8', 'cas' => 0.30, 'deband' => 0.03];
}

function mt_even($n) { return $n & ~1; }

function mt_snap_aspect($a) {
    foreach ([4.0 / 3, 1.5, 1.6, 16.0 / 9, 1.85, 2.0, 2.2, 21.0 / 9, 2.35, 2.39, 2.4] as $s) {
        if (abs($a - $s) / $s < 0.008) return $s;
    }
    return $a;
}

function mt_out_size(array $j, array $in) {
    $kind = (string)($j['kind'] ?? '');
    $ih = (int)($in['h'] ?? 0); $iw = (int)($in['w'] ?? 0);
    if ($kind !== 'resize' || (int)($j['height'] ?? 0) <= 0) return [mt_even($iw), mt_even($ih)];
    $h = mt_even((int)$j['height']);
    $aspect = $ih > 0 ? $iw / $ih : 0.0;
    $w = mt_even((int)round(mt_snap_aspect($aspect) * $h));
    return [$w, $h];
}

function mt_is_up(array $j, array $in) {
    return ($j['kind'] ?? '') === 'resize' && (int)($j['height'] ?? 0) > (int)($in['h'] ?? 0) + 8;
}

// video filter chain (list of filters) and whether the video can simply be copied
function mt_plan(array $j, array $in) {
    $st = mt_strength_for((string)($j['strength'] ?? ''));
    $nbpp = (float)($in['nbpp'] ?? 0);
    $lowBits = $nbpp > 0 && $nbpp < 0.09;
    $veryLow = $nbpp > 0 && $nbpp < 0.07;
    $hdr = !empty($in['hdr']);
    $kind = (string)($j['kind'] ?? '');
    $vf = []; $copyVideo = false;
    if ($hdr) $vf[] = MT_TONEMAP;
    if ($kind === 'convert') {
        $profile = (string)($in['profile'] ?? '');
        $copyVideo = ($in['vcodec'] ?? '') === 'h264' && ($in['pix_fmt'] ?? '') === 'yuv420p' && !$hdr
            && (int)($in['h'] ?? 0) <= 2160 && strpos($profile, '10') === false && strpos($profile, '4:') === false;
        if (!$copyVideo && !$hdr && ($in['pix_fmt'] ?? '') !== 'yuv420p') $vf[] = 'format=yuv420p';
    } elseif ($kind === 'resize') {
        [$w, $h] = mt_out_size($j, $in);
        $scale = sprintf('scale=%d:%d:flags=lanczos+accurate_rnd+full_chroma_int', $w, $h);
        if (mt_is_up($j, $in)) {
            if ($lowBits) $vf[] = $st['hq'];
            $vf[] = $scale;
            if ($veryLow) $vf[] = sprintf('deband=1thr=%.3f:2thr=%.3f:3thr=%.3f:range=12:blur=1', $st['deband'], $st['deband'], $st['deband']);
            $cas = $st['cas'];
            if (!$lowBits) $cas = min($cas, 0.25);
            $vf[] = sprintf('cas=strength=%.2f', $cas);
        } else {
            $vf[] = $scale;
        }
        if (!$hdr) $vf[] = 'format=yuv420p';
    } elseif ($kind === 'enhance') {
        if ($st['deblock'] !== '') $vf[] = $st['deblock'];
        $vf[] = $st['hq'];
        $vf[] = sprintf('deband=1thr=%.3f:2thr=%.3f:3thr=%.3f:range=12:blur=1', $st['deband'], $st['deband'], $st['deband']);
        $vf[] = sprintf('cas=strength=%.2f', $st['cas']);
        if (!$hdr) $vf[] = 'format=yuv420p';
    }
    return [$vf, $copyVideo];
}

function mt_encoder_for(array $j, $up) {
    $lv = mt_norm_level((string)($j['level'] ?? ''));
    $kind = (string)($j['kind'] ?? '');
    if ($kind === 'convert') $m = ['balanced' => ['fast', 20], 'high' => ['medium', 18], 'max' => ['slow', 16]];
    elseif ($up || $kind === 'enhance') $m = ['balanced' => ['medium', 19], 'high' => ['slow', 17], 'max' => ['slower', 15]];
    else $m = ['balanced' => ['medium', 20], 'high' => ['medium', 18], 'max' => ['slow', 16]];
    [$preset, $crf] = $m[$lv];
    return ['preset' => $preset, 'crf' => $crf];
}

function mt_audio_args(array $in) {
    if (($in['acodec'] ?? '') === 'aac' && (int)($in['achannels'] ?? 0) <= 2) return ['-c:a', 'copy'];
    $a = ['-c:a', 'aac', '-b:a', '192k'];
    if ((int)($in['achannels'] ?? 0) > 2) { $a[] = '-ac'; $a[] = '2'; }
    return $a;
}

function mt_video_enc($hw, array $e, $lvl, $detail) {
    $q = (string)($e['crf'] + 3);
    switch ($hw) {
        case 'nvenc':
            return ['-c:v', 'h264_nvenc', '-preset', 'p5', '-tune', 'hq', '-rc', 'vbr', '-cq', $q, '-b:v', '0', '-profile:v', 'high', '-level:v', $lvl, '-pix_fmt', 'yuv420p'];
        case 'vaapi':
            return ['-c:v', 'h264_vaapi', '-rc_mode', 'CQP', '-qp', $q, '-profile:v', 'high', '-level:v', str_replace('.', '', $lvl)];
        case 'amf':
            return ['-c:v', 'h264_amf', '-quality', 'quality', '-rc', 'cqp', '-qp_i', $q, '-qp_p', (string)($e['crf'] + 4), '-profile:v', 'high', '-level:v', $lvl, '-pix_fmt', 'yuv420p'];
        case 'qsv':
            return ['-c:v', 'h264_qsv', '-preset', 'slow', '-global_quality', $q, '-profile:v', 'high', '-level:v', $lvl, '-pix_fmt', 'nv12'];
    }
    $a = ['-c:v', 'libx264', '-preset', $e['preset'], '-crf', (string)$e['crf'], '-profile:v', 'high', '-level:v', $lvl, '-pix_fmt', 'yuv420p'];
    if ($detail) { $a[] = '-x264-params'; $a[] = 'aq-mode=3:deblock=-1,-1'; }
    return $a;
}

function mt_vaapi_full(array $j, array $in) {
    if (!empty($in['hdr'])) return false;
    switch ($j['kind'] ?? '') {
        case 'convert': return true;
        case 'resize': return !mt_is_up($j, $in);
    }
    return false;
}

// everything after the ffmpeg program name; throws RuntimeException on an impossible request
function mt_build_args(array $j, array $in, $part) {
    $kind = (string)($j['kind'] ?? '');
    if ($kind === 'resize') {
        if ((int)($j['height'] ?? 0) <= 0) throw new RuntimeException('no target height');
        if (mt_abs((int)$j['height'] - (int)($in['h'] ?? 0)) <= 8) throw new RuntimeException('the video already is '.mt_res_label((int)($in['h'] ?? 0)));
    }
    [$vf, $copyV] = mt_plan($j, $in);
    $a = ['-hide_banner', '-v', 'error', '-nostdin', '-y'];
    $threads = (int)($j['threads'] ?? 0);
    if ($threads > 0) { $a[] = '-threads'; $a[] = (string)$threads; }
    $gpuFull = false;
    $hwUse = (string)($j['_hwUse'] ?? '');
    $vaDev = (string)($j['_vaDev'] ?? '');
    if ($hwUse === 'vaapi' && $vaDev !== '' && !($copyV && $kind === 'convert')) {
        array_push($a, '-vaapi_device', $vaDev, '-hwaccel', 'vaapi', '-hwaccel_device', $vaDev);
        $gpuFull = mt_vaapi_full($j, $in);
        if ($gpuFull) { $a[] = '-hwaccel_output_format'; $a[] = 'vaapi'; }
    }
    array_push($a, '-i', (string)$j['src'], '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-dn');
    if ($copyV && $kind === 'convert') {
        array_push($a, '-c:v', 'copy');
    } else {
        $e = mt_encoder_for($j, mt_is_up($j, $in));
        [, $oh] = mt_out_size($j, $in);
        $lvl = '4.1';
        if ($oh > 1440) $lvl = '5.1'; elseif ($oh > 1080) $lvl = '5.0';
        if ($gpuFull) {
            [$w, $h] = mt_out_size($j, $in);
            if ($kind === 'resize') $vf = [sprintf('scale_vaapi=w=%d:h=%d:mode=hq:format=nv12', $w, $h)];
            else $vf = ['scale_vaapi=format=nv12'];
        } elseif ($hwUse === 'vaapi') {
            $vf[] = 'format=nv12'; $vf[] = 'hwupload';
        }
        if ($vf) { $a[] = '-vf'; $a[] = implode(',', $vf); }
        $a = array_merge($a, mt_video_enc($hwUse, $e, $lvl, mt_is_up($j, $in) || $kind === 'enhance'));
    }
    $a = array_merge($a, mt_audio_args($in));
    array_push($a, '-movflags', '+faststart', '-progress', 'pipe:1', '-nostats', '-f', 'mp4', (string)$part);
    return $a;
}

// rough size range of the result in bytes
function mt_estimate(array $j, array $in) {
    [$w, $h] = mt_out_size($j, $in);
    $fps = (float)($in['fps'] ?? 0); if ($fps <= 0) $fps = 24.0;
    $dur = (float)($in['duration'] ?? 0);
    $audio = 192000.0 * $dur / 8;
    [, $copyV] = mt_plan($j, $in);
    if (($j['kind'] ?? '') === 'convert' && $copyV) return [(int)((float)($in['size'] ?? 0) * 0.98), (int)((float)($in['size'] ?? 0) * 1.02)];
    $bpp = ['balanced' => 0.05, 'high' => 0.07, 'max' => 0.10][mt_norm_level((string)($j['level'] ?? ''))];
    if (mt_is_up($j, $in) || ($j['kind'] ?? '') === 'enhance') $bpp *= 1.15;
    $typical = $w * $h * $fps * $bpp * $dur / 8;
    $hiV = $typical * 1.35; $loV = $typical * 0.55;
    if ((float)($in['vbitrate'] ?? 0) > 0) {
        $capV = (float)$in['vbitrate'] * $dur / 8 * 4;
        $hiV = min($hiV, max($capV, $loV * 1.2));
    }
    return [(int)($loV + $audio), (int)($hiV + $audio)];
}

/* ---------------- probe ---------------- */

function mt_codec_efficiency($c) {
    switch ($c) {
        case 'hevc': case 'h265': return 1.6;
        case 'vp9': return 1.4;
        case 'av1': return 2.0;
        case 'mpeg4': case 'msmpeg4v3': case 'mpeg2video': case 'mpeg1video': case 'wmv3': case 'vc1': return 0.7;
    }
    return 1.0;
}

function mt_parse_rate($s) {
    $p = explode('/', (string)$s, 2);
    $n = (float)$p[0];
    if (count($p) === 2) { $d = (float)$p[1]; return $d > 0 ? $n / $d : 0.0; }
    return $n;
}

function mt_first_line($s, $def) {
    $s = trim((string)$s);
    if ($s === '') return $def;
    $i = strpos($s, "\n");
    if ($i !== false && $i > 0) $s = substr($s, 0, $i);
    return $s;
}

function mt_parse_probe($raw, $path) {
    $p = is_array($raw) ? $raw : json_decode((string)$raw, true);
    if (!is_array($p)) throw new RuntimeException('ffprobe returned invalid JSON');
    $fmt = is_array($p['format'] ?? null) ? $p['format'] : [];
    $in = [
        'path' => (string)$path, 'container' => (string)($fmt['format_name'] ?? ''),
        'duration' => (float)($fmt['duration'] ?? 0), 'size' => (int)($fmt['size'] ?? 0), 'bitrate' => (int)($fmt['bit_rate'] ?? 0),
        'vcodec' => '', 'profile' => '', 'pix_fmt' => '', 'w' => 0, 'h' => 0, 'fps' => 0.0, 'vbitrate' => 0,
        'transfer' => '', 'acodec' => '', 'achannels' => 0, 'hdr' => false, 'faststart' => false, 'bpp' => 0.0, 'nbpp' => 0.0,
    ];
    $haveV = false; $haveA = false;
    $streams = is_array($p['streams'] ?? null) ? $p['streams'] : [];
    foreach ($streams as $s) {
        if (!is_array($s)) continue;
        $ct = (string)($s['codec_type'] ?? '');
        if ($ct === 'video' && !$haveV && (int)($s['disposition']['attached_pic'] ?? 0) === 0) {
            $haveV = true;
            $in['vcodec'] = (string)($s['codec_name'] ?? '');
            $in['profile'] = (string)($s['profile'] ?? '');
            $in['pix_fmt'] = (string)($s['pix_fmt'] ?? '');
            $in['w'] = (int)($s['width'] ?? 0);
            $in['h'] = (int)($s['height'] ?? 0);
            $in['transfer'] = (string)($s['color_transfer'] ?? '');
            $in['fps'] = mt_parse_rate((string)($s['avg_frame_rate'] ?? ''));
            if ($in['fps'] <= 0 || $in['fps'] > 240) $in['fps'] = mt_parse_rate((string)($s['r_frame_rate'] ?? ''));
            $in['vbitrate'] = (int)($s['bit_rate'] ?? 0);
        } elseif ($ct === 'audio' && !$haveA) {
            $haveA = true;
            $in['acodec'] = (string)($s['codec_name'] ?? '');
            $in['achannels'] = (int)($s['channels'] ?? 0);
        }
    }
    if (!$haveV) throw new RuntimeException('no video stream');
    $in['hdr'] = $in['transfer'] === 'smpte2084' || $in['transfer'] === 'arib-std-b67';
    if ($in['vbitrate'] <= 0 && $in['bitrate'] > 0) {
        $in['vbitrate'] = $in['bitrate'];
        if ($haveA) {
            $in['vbitrate'] = $in['bitrate'] - 160000;
            if ($in['vbitrate'] < (int)($in['bitrate'] / 2)) $in['vbitrate'] = (int)($in['bitrate'] / 2);
        }
    }
    if ($in['w'] > 0 && $in['h'] > 0 && $in['fps'] > 0 && $in['vbitrate'] > 0) {
        $in['bpp'] = $in['vbitrate'] / ($in['w'] * $in['h'] * $in['fps']);
        $in['nbpp'] = $in['bpp'] * mt_codec_efficiency($in['vcodec']);
    }
    return $in;
}

function mt_short_line($s) {
    $s = trim((string)$s);
    $i = strcspn($s, "\r\n");
    if ($i < strlen($s)) $s = substr($s, 0, $i);
    if (strlen($s) > 200) $s = substr($s, 0, 200);
    return $s;
}

function mt_kill_proc($proc, $pid = 0) {
    if (DIRECTORY_SEPARATOR === '\\') {
        if (!$pid) { $st = @proc_get_status($proc); $pid = (int)($st['pid'] ?? 0); }
        if ($pid > 0) @exec('taskkill /T /F /PID '.$pid.' >NUL 2>&1');
    }
    @proc_terminate($proc, 9);
}

// run a command without a shell, capturing stdout/stderr; optional timeout in seconds (0 = none)
function mt_run_quiet(array $cmd, $timeout = 0) {
    static $nullDev = null;
    if ($nullDev === null) $nullDev = DIRECTORY_SEPARATOR === '\\' ? 'NUL' : '/dev/null';
    $outF = tempnam(sys_get_temp_dir(), 'mtout'); $errF = tempnam(sys_get_temp_dir(), 'mterr');
    $desc = [0 => ['file', $nullDev, 'r'], 1 => ['file', $outF, 'w'], 2 => ['file', $errF, 'w']];
    $proc = @proc_open($cmd, $desc, $pipes, null, null, ['bypass_shell' => true]);
    if (!is_resource($proc)) {
        @unlink($outF); @unlink($errF);
        return [127, '', 'could not start '.basename((string)$cmd[0])];
    }
    $started = microtime(true); $timedOut = false; $exit = null;
    while (true) {
        $st = proc_get_status($proc);
        if (!$st) break;
        if (empty($st['running'])) { $exit = (int)($st['exitcode'] ?? -1); break; }
        if ($timeout > 0 && microtime(true) - $started > $timeout) { $timedOut = true; mt_kill_proc($proc, (int)($st['pid'] ?? 0)); break; }
        usleep(10000);
    }
    $rc = proc_close($proc);
    if ($timedOut) $rc = 124;
    elseif ($exit !== null && $exit !== -1) $rc = $exit;
    $out = (string)@file_get_contents($outF); $err = (string)@file_get_contents($errF);
    @unlink($outF); @unlink($errF);
    return [$rc, $out, $err];
}

function mt_probe($ffprobe, $path) {
    [$rc, $out, $err] = mt_run_quiet([(string)$ffprobe, '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', (string)$path]);
    if ($rc !== 0) throw new RuntimeException('ffprobe could not read the file: '.mt_first_line($err, 'exit status '.$rc));
    return mt_parse_probe($out, $path);
}

function mt_is_faststart($path) {
    $f = @fopen((string)$path, 'rb'); if (!$f) return false;
    $pos = 0;
    for ($i = 0; $i < 12; $i++) {
        if (fseek($f, $pos) !== 0) { fclose($f); return false; }
        $h = fread($f, 8); if ($h === false || strlen($h) < 8) { fclose($f); return false; }
        $u = unpack('Nsize', substr($h, 0, 4)); $size = (int)$u['size'];
        $typ = substr($h, 4, 4); $hdr = 8;
        if ($size === 1) {
            if (fseek($f, $pos + 8) !== 0) { fclose($f); return false; }
            $h2 = fread($f, 8); if ($h2 === false || strlen($h2) < 8) { fclose($f); return false; }
            $u2 = unpack('Jsize', $h2); $size = (int)$u2['size']; $hdr = 16;
        }
        if ($typ === 'moov') { fclose($f); return true; }
        if ($typ === 'mdat') { fclose($f); return false; }
        if ($size < $hdr) { fclose($f); return false; }
        $pos += $size;
    }
    fclose($f); return false;
}

/* ---------------- hardware detection ---------------- */

function mt_vaapi_why($set = null) {
    static $why = '';
    if ($set !== null) $why = (string)$set;
    return $why;
}

function mt_vaapi_candidates() {
    $env = trim((string)getenv('MEDIATOOL_VAAPI_DEVICE'));
    if ($env !== '') return [$env];
    $nodes = glob('/dev/dri/renderD*') ?: [];
    sort($nodes, SORT_STRING);
    $amd = []; $rest = [];
    foreach ($nodes as $n) {
        $v = @file_get_contents('/sys/class/drm/'.basename($n).'/device/vendor');
        if (trim((string)$v) === '0x1002') $amd[] = $n; else $rest[] = $n;
    }
    return array_merge($amd, $rest);
}

function mt_pick_vaapi($ffmpeg) {
    $cands = mt_vaapi_candidates();
    if (!$cands) { mt_vaapi_why('no /dev/dri/renderD* device (graphics driver not loaded?)'); return ''; }
    foreach ($cands as $dev) {
        if (!file_exists($dev)) { mt_vaapi_why($dev.' does not exist'); continue; }
        error_clear_last();
        $f = @fopen($dev, 'r+');
        if (!$f) {
            $em = error_get_last()['message'] ?? 'permission denied';
            mt_vaapi_why('no permission to open '.$dev.' - add the user that runs the web server to the group "render" ('.mt_short_line($em).')');
            continue;
        }
        fclose($f);
        [$rc, , $err] = mt_run_quiet([(string)$ffmpeg, '-v', 'error', '-vaapi_device', $dev, '-f', 'lavfi', '-i', 'color=c=black:s=256x256:d=0.2', '-vf', 'format=nv12,hwupload', '-frames:v', '2', '-c:v', 'h264_vaapi', '-f', 'null', '-'], 8);
        if ($rc === 0) return $dev;
        mt_vaapi_why($dev.': '.($rc === 124 ? 'timed out' : mt_short_line($err)));
    }
    return '';
}

// tries to encode one tiny frame with each card encoder: NVIDIA, VAAPI (AMD/Intel Linux), Intel QSV, AMF
function mt_detect_hw($ffmpeg) {
    foreach ([['nvenc', 'h264_nvenc'], ['vaapi', ''], ['qsv', 'h264_qsv'], ['amf', 'h264_amf']] as $c) {
        if ($c[0] === 'vaapi') { if (mt_pick_vaapi($ffmpeg) !== '') return 'vaapi'; continue; }
        [$rc] = mt_run_quiet([(string)$ffmpeg, '-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=256x256:d=0.2', '-frames:v', '2', '-c:v', $c[1], '-f', 'null', '-'], 6);
        if ($rc === 0) return $c[0];
    }
    return '';
}

function mt_resolve_hw(array &$j) {
    $hw = (string)($j['hw'] ?? '');
    switch ($hw) {
        case 'nvenc': case 'amf': case 'qsv':
            return $hw;
        case 'vaapi':
            if (($d = mt_pick_vaapi((string)($j['ffmpeg'] ?? 'ffmpeg'))) !== '') { $j['_vaDev'] = $d; return 'vaapi'; }
            return '';
        case 'auto':
            $h = mt_detect_hw((string)($j['ffmpeg'] ?? 'ffmpeg'));
            if ($h === 'vaapi') $j['_vaDev'] = mt_pick_vaapi((string)($j['ffmpeg'] ?? 'ffmpeg'));
            return $h;
    }
    return '';
}

/* ---------------- job runner ---------------- */

class MTProgress {
    public $path; public $p = []; public $last = 0.0; public $onWrite = null;
    function __construct($path, array $initial = []) { $this->path = $path; $this->p = $initial; }
    function set(array $changes, $force = false) {
        foreach ($changes as $k => $v) $this->p[$k] = $v;
        $this->write($force);
    }
    function write($force = false) {
        $now = microtime(true);
        if (!$force && $now - $this->last < 0.5) return;
        $this->last = $now;
        $this->p['updated'] = time();
        $o = ['state' => (string)($this->p['state'] ?? 'starting'), 'pct' => (float)($this->p['pct'] ?? 0)];
        if (!empty($this->p['fps'])) $o['fps'] = (float)$this->p['fps'];
        if (isset($this->p['speed']) && $this->p['speed'] !== '') $o['speed'] = (string)$this->p['speed'];
        if (!empty($this->p['eta'])) $o['eta'] = (int)$this->p['eta'];
        if (isset($this->p['message']) && $this->p['message'] !== '') $o['message'] = (string)$this->p['message'];
        if (!empty($this->p['kind'])) $o['kind'] = (string)$this->p['kind'];
        if (!empty($this->p['out'])) $o['out'] = (string)$this->p['out'];
        if (!empty($this->p['bytes'])) $o['bytes'] = (int)$this->p['bytes'];
        $o['updated'] = $this->p['updated'];
        $json = json_encode($o, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        $tmp = $this->path.'.tmp';
        if (@file_put_contents($tmp, $json) !== false) {
            if (!@rename($tmp, $this->path)) { @file_put_contents($this->path, $json); @unlink($tmp); }
        }
        if (is_callable($this->onWrite)) { $f = $this->onWrite; $f($o); }
    }
}

function mt_load_job($path) {
    if (!is_file($path)) throw new RuntimeException('job file not found: '.$path);
    $raw = @file_get_contents($path);
    if ($raw === false) throw new RuntimeException('cannot read job file: '.$path);
    $j = json_decode($raw, true);
    if (!is_array($j)) throw new RuntimeException('bad job file: '.json_last_error_msg());
    if (empty($j['ffmpeg'])) $j['ffmpeg'] = 'ffmpeg';
    if (empty($j['ffprobe'])) $j['ffprobe'] = 'ffprobe';
    if (empty($j['progress'])) $j['progress'] = (substr($path, -5) === '.json' ? substr($path, 0, -5) : $path).'.progress.json';
    return $j;
}

function mt_cancel_path($jobPath) { return (substr($jobPath, -5) === '.json' ? substr($jobPath, 0, -5) : $jobPath).'.cancel'; }

function mt_fail(array $j, $pw, $msg) {
    if (!empty($j['registry'])) @unlink($j['registry']);
    $pw->set(['state' => 'error', 'message' => $msg], true);
    fwrite(STDERR, $msg."\n");
    return 1;
}

function mt_progress_line($line, array $in, $pw, $started) {
    $line = rtrim((string)$line, "\r\n");
    $eq = strpos($line, '=');
    if ($eq === false) return;
    $k = substr($line, 0, $eq); $v = substr($line, $eq + 1);
    if ($k === 'out_time_us' || $k === 'out_time_ms') {
        $us = (float)$v;
        $dur = (float)($in['duration'] ?? 0);
        if ($dur > 0) {
            $pct = $us / 1e6 / $dur;
            if ($pct > 0.995) $pct = 0.995;
            if ($pct < 0) $pct = 0.0;
            $ch = ['pct' => $pct];
            if ($pct > 0.02) $ch['eta'] = (int)((microtime(true) - $started) / $pct * (1 - $pct));
            $pw->set($ch, false);
        }
    } elseif ($k === 'fps') {
        $pw->set(['fps' => (float)$v], false);
    } elseif ($k === 'speed') {
        $pw->set(['speed' => trim($v)], false);
    }
}

function mt_attempt_job(array &$j, array $in, $pw, $cancelPath, $part) {
    @unlink($part);
    try { $args = mt_build_args($j, $in, $part); }
    catch (Throwable $e) { return [mt_fail($j, $pw, $e->getMessage()), false]; }
    $low = !array_key_exists('lowpriority', $j) || $j['lowpriority'] === null ? true : (bool)$j['lowpriority'];
    static $niced = false;
    if ($low && !$niced && DIRECTORY_SEPARATOR !== '\\' && function_exists('proc_nice')) { @proc_nice(10); $niced = true; }
    $cmd = array_merge([(string)($j['ffmpeg'] ?? 'ffmpeg')], $args);
    $desc = [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']];
    $proc = @proc_open($cmd, $desc, $pipes, null, null, ['bypass_shell' => true]);
    if (!is_resource($proc)) {
        $em = error_get_last()['message'] ?? 'could not start it';
        return [mt_fail($j, $pw, 'could not start ffmpeg ('.$j['ffmpeg'].'): '.$em), false];
    }
    @fclose($pipes[0]);
    stream_set_blocking($pipes[1], false); stream_set_blocking($pipes[2], false);
    $pw->set(['state' => 'running'], true);
    $started = microtime(true);
    $bufOut = ''; $errTail = ''; $nextCancel = 0.0; $cancelled = false; $exit = null;
    $st0 = proc_get_status($proc); $pid = (int)($st0['pid'] ?? 0);
    while (true) {
        $st = proc_get_status($proc);
        $running = $st && !empty($st['running']);
        $read = [$pipes[1], $pipes[2]]; $w = null; $e = null;
        $n = @stream_select($read, $w, $e, 0, $running ? 200000 : 0);
        if ($n) {
            foreach ($read as $r) {
                $chunk = @fread($r, 65536);
                if ($chunk === false || $chunk === '') continue;
                if ($r === $pipes[1]) {
                    $bufOut .= $chunk;
                    while (($nl = strpos($bufOut, "\n")) !== false) {
                        $line = substr($bufOut, 0, $nl); $bufOut = substr($bufOut, $nl + 1);
                        mt_progress_line($line, $in, $pw, $started);
                    }
                } else {
                    $errTail .= $chunk;
                    if (strlen($errTail) > 8192) $errTail = substr($errTail, -4096);
                }
            }
        }
        if (!$running) {
            stream_set_blocking($pipes[1], true); stream_set_blocking($pipes[2], true);
            $o = @stream_get_contents($pipes[1]); if (is_string($o) && $o !== '') $bufOut .= $o;
            $er = @stream_get_contents($pipes[2]); if (is_string($er) && $er !== '') { $errTail .= $er; if (strlen($errTail) > 8192) $errTail = substr($errTail, -4096); }
            while (($nl = strpos($bufOut, "\n")) !== false) {
                $line = substr($bufOut, 0, $nl); $bufOut = substr($bufOut, $nl + 1);
                mt_progress_line($line, $in, $pw, $started);
            }
            if (trim($bufOut) !== '') mt_progress_line($bufOut, $in, $pw, $started);
            $exit = ($st && isset($st['exitcode']) && $st['exitcode'] !== -1) ? (int)$st['exitcode'] : null;
            break;
        }
        if (!$cancelled && microtime(true) >= $nextCancel) {
            $nextCancel = microtime(true) + 0.4;
            if (is_file($cancelPath)) { $cancelled = true; mt_kill_proc($proc, $pid); }
        }
    }
    @fclose($pipes[1]); @fclose($pipes[2]);
    $rcClose = proc_close($proc);
    if ($exit === null) $exit = $rcClose >= 0 ? $rcClose : 1;
    if ($cancelled) {
        @unlink($part); @unlink($cancelPath);
        if (!empty($j['registry'])) @unlink($j['registry']);
        $pw->set(['state' => 'cancelled', 'message' => 'stopped'], true);
        return [3, false];
    }
    if ($exit !== 0) {
        @unlink($part);
        $msg = trim($errTail);
        if ($msg === '') $msg = 'ffmpeg exited with code '.$exit;
        if (!empty($j['_hwUse'])) { $j['_hwErr'] = mt_short_line($msg); return [1, true]; }
        return [mt_fail($j, $pw, 'ffmpeg could not make it: '.$msg), false];
    }
    clearstatcache(true, $part);
    if (!is_file($part) || filesize($part) <= 0) { @unlink($part); return [mt_fail($j, $pw, 'ffmpeg finished but wrote nothing'), false]; }
    $sz = (int)filesize($part);
    @unlink($j['out']);
    if (!@rename($part, $j['out'])) {
        if (@copy($part, $j['out'])) @unlink($part);
        else return [mt_fail($j, $pw, 'could not put the finished file in place: cannot move '.$part.' to '.$j['out']), false];
    }
    $pw->set(['state' => 'done', 'pct' => 1.0, 'eta' => 0, 'out' => $j['out'], 'bytes' => $sz, 'message' => ''], true);
    return [0, false];
}

function mt_execute(array $j, $pw, $cancelPath) {
    $kind = (string)($j['kind'] ?? '');
    if (!in_array($kind, ['convert', 'resize', 'enhance'], true)) return mt_fail($j, $pw, 'unknown job kind: '.$kind);
    if (empty($j['src']) || empty($j['out'])) return mt_fail($j, $pw, 'the job needs a source and an output');
    if (!is_file($j['src'])) return mt_fail($j, $pw, 'the original file is not there: '.$j['src']);
    try { $in = mt_probe((string)$j['ffprobe'], (string)$j['src']); }
    catch (Throwable $e) { return mt_fail($j, $pw, $e->getMessage()); }
    clearstatcache(true, $j['out']);
    if (is_file($j['out']) && filesize($j['out']) > 0) {
        $pw->set(['state' => 'done', 'pct' => 1.0, 'out' => $j['out'], 'bytes' => (int)filesize($j['out'])], true);
        return 0;
    }
    $part = $j['out'].'.part';
    $dir = dirname($j['out']);
    if (!is_dir($dir) && !@mkdir($dir, 0755, true) && !is_dir($dir)) return mt_fail($j, $pw, 'cannot create the folder: '.$dir);
    $hw = mt_resolve_hw($j);
    if ($hw === '' && !empty($j['hw']) && $j['hw'] !== 'off') {
        $why = 'no graphics-card encoder works here, using the CPU';
        $vw = mt_vaapi_why(); if ($vw !== '') $why .= ' ('.$vw.')';
        $pw->set(['message' => $why], true);
    }
    for ($attempt = 0; ; $attempt++) {
        $j['_hwUse'] = $hw;
        [$rc, $retry] = mt_attempt_job($j, $in, $pw, $cancelPath, $part);
        if (!$retry || $hw === '' || $attempt > 0) return $rc;
        $hw = '';
        $why = 'graphics-card encoder failed, using the CPU';
        if (!empty($j['_hwErr'])) $why .= ' ('.$j['_hwErr'].')';
        $pw->set(['pct' => 0.0, 'message' => $why], true);
    }
}

function mt_run_job($jobPath) {
    try { $j = mt_load_job($jobPath); }
    catch (Throwable $e) { fwrite(STDERR, $e->getMessage()."\n"); return 1; }
    $pw = new MTProgress($j['progress'], ['state' => 'starting', 'kind' => (string)($j['kind'] ?? '')]);
    $pw->write(true);
    return mt_execute($j, $pw, mt_cancel_path($jobPath));
}

/* ---------------- scan / batch ---------------- */

function mt_video_exts() {
    $m = []; foreach (['.mp4', '.mkv', '.ts', '.265', '.hevc', '.h265', '.webm', '.ogg', '.mov', '.m4v'] as $e) $m[$e] = true; return $m;
}

function mt_load_skip($dir) {
    $set = [];
    if ((string)$dir === '' || !is_dir($dir)) return $set;
    foreach ((array)@scandir($dir) as $n) {
        if ($n === '.' || $n === '..' || substr((string)$n, -5) !== '.json') continue;
        $f = rtrim((string)$dir, '/\\').'/'.$n; if (!is_file($f)) continue;
        $m = json_decode((string)@file_get_contents($f), true);
        if (is_array($m) && !empty($m['path'])) $set[str_replace('\\', '/', (string)$m['path'])] = true;
    }
    return $set;
}

function mt_walk_videos($root, array $skip) {
    $out = [];
    if (!is_dir($root)) return $out;
    $root = rtrim(str_replace('\\', '/', (string)$root), '/');
    $exts = mt_video_exts();
    $stack = [''];
    while ($stack) {
        $relDir = array_pop($stack);
        $dir = $relDir === '' ? $root : $root.'/'.$relDir;
        $ents = @scandir($dir); if (!$ents) continue;
        foreach ($ents as $n) {
            if ($n === '.' || $n === '..') continue;
            $full = $dir.'/'.$n; $rel = $relDir === '' ? $n : $relDir.'/'.$n;
            if (is_dir($full)) { if (!is_link($full)) $stack[] = $rel; continue; }
            if (!is_file($full)) continue;
            $dot = strrpos($n, '.');
            if ($dot === false) continue;
            if (!isset($exts[strtolower(substr($n, $dot))])) continue;
            if (isset($skip[$rel])) continue;
            $out[] = $rel;
        }
    }
    sort($out, SORT_STRING);
    return $out;
}

// probe many files at once (parallel ffprobe processes, bounded by $workers) with a cache file
function mt_probe_all($root, $ffprobe, array $rels, $cachePath, $workers) {
    $cache = [];
    if ((string)$cachePath !== '' && is_file($cachePath)) {
        $d = json_decode((string)@file_get_contents($cachePath), true);
        if (is_array($d)) $cache = $d;
    }
    if ($workers < 1) $workers = 2;
    $res = [];
    $queue = array_values($rels); $qi = 0; $n = count($queue);
    $root = rtrim(str_replace('\\', '/', (string)$root), '/');
    $nullDev = DIRECTORY_SEPARATOR === '\\' ? 'NUL' : '/dev/null';
    $active = [];
    $startMore = function () use (&$active, &$qi, $n, $queue, $root, $ffprobe, $workers, &$cache, &$res, $nullDev) {
        while (count($active) < $workers && $qi < $n) {
            $rel = $queue[$qi++];
            $full = $root.'/'.str_replace('\\', '/', $rel);
            clearstatcache(true, $full);
            if (!is_file($full)) continue;
            $size = (int)filesize($full); $mtime = (int)filemtime($full);
            $c = $cache[$rel] ?? null;
            if (is_array($c) && isset($c['info']) && is_array($c['info']) && (int)($c['size'] ?? -1) === $size && (int)($c['mtime'] ?? -1) === $mtime) {
                $res[$rel] = $c['info']; continue;
            }
            $outF = tempnam(sys_get_temp_dir(), 'mtpo'); $errF = tempnam(sys_get_temp_dir(), 'mtpe');
            $desc = [0 => ['file', $nullDev, 'r'], 1 => ['file', $outF, 'w'], 2 => ['file', $errF, 'w']];
            $proc = @proc_open([(string)$ffprobe, '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', $full], $desc, $pipes, null, null, ['bypass_shell' => true]);
            if (!is_resource($proc)) { @unlink($outF); @unlink($errF); continue; }
            $active[] = ['proc' => $proc, 'rel' => $rel, 'out' => $outF, 'err' => $errF, 'started' => microtime(true)];
        }
    };
    while ($qi < $n || $active) {
        $startMore();
        if (!$active) continue;
        usleep(15000);
        foreach ($active as $k => $ent) {
            $st = proc_get_status($ent['proc']);
            $running = $st && !empty($st['running']);
            if ($running) {
                if (microtime(true) - $ent['started'] > 60) { mt_kill_proc($ent['proc'], (int)($st['pid'] ?? 0)); }
                continue;
            }
            $ex = (int)($st['exitcode'] ?? -1);
            $cr = proc_close($ent['proc']);
            if ($ex === -1 && $cr >= 0) $ex = $cr;
            $raw = (string)@file_get_contents($ent['out']);
            @unlink($ent['out']); @unlink($ent['err']);
            unset($active[$k]);
            if ($ex !== 0) continue;
            try {
                $info = mt_parse_probe($raw, $root.'/'.$ent['rel']);
                $info['faststart'] = mt_is_faststart($root.'/'.str_replace('\\', '/', $ent['rel']));
            } catch (Throwable $e) { continue; }
            $res[$ent['rel']] = $info;
            $cache[$ent['rel']] = ['size' => (int)@filesize($root.'/'.str_replace('\\', '/', $ent['rel'])), 'mtime' => (int)@filemtime($root.'/'.str_replace('\\', '/', $ent['rel'])), 'info' => $info];
        }
    }
    if ((string)$cachePath !== '') @file_put_contents($cachePath, json_encode($cache, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    return $res;
}

function mt_low_bitrate(array $in, $minNBPP) {
    return (float)($in['nbpp'] ?? 0) > 0 && (float)$in['nbpp'] < $minNBPP && (int)($in['h'] ?? 0) >= 360 && (float)($in['duration'] ?? 0) > 20;
}

function mt_trunc($s, $n) {
    $s = (string)$s;
    if (strlen($s) <= $n) return $s;
    return "\u{2026}".substr($s, -($n - 1));
}

function mt_quote(array $args) {
    $o = [];
    foreach ($args as $a) {
        $a = (string)$a;
        if (strpbrk($a, " \t\"'&|;()") !== false) $a = "'".str_replace("'", "'\\''", $a)."'";
        $o[] = $a;
    }
    return trim(implode(' ', $o));
}

function mt_cmd_scan(array $flags) {
    $root = (string)($flags['root'] ?? '');
    if ($root === '') {
        fwrite(STDERR, "usage: mediatool scan --root <videos folder> [--min-nbpp 0.06] [--json] [--cache file] [--variants dir]\n");
        return 2;
    }
    $min = mt_atof($flags['min-nbpp'] ?? '', 0.06);
    $rels = mt_walk_videos($root, mt_load_skip($flags['variants'] ?? ''));
    $infos = mt_probe_all($root, mt_or_def((string)($flags['ffprobe'] ?? ''), 'ffprobe'), $rels, (string)($flags['cache'] ?? ''), mt_atoi($flags['workers'] ?? '', 4));
    $cs = [];
    foreach ($infos as $rel => $in) {
        if (mt_low_bitrate($in, $min)) {
            $cs[] = ['rel' => (string)$rel, 'w' => (int)$in['w'], 'h' => (int)$in['h'], 'vcodec' => (string)$in['vcodec'],
                'kbit' => (int)($in['vbitrate'] / 1000), 'nbpp' => (float)$in['nbpp'], 'size' => (int)$in['size']];
        }
    }
    usort($cs, function ($a, $b) { return $a['nbpp'] <=> $b['nbpp']; });
    if (isset($flags['json']) && $flags['json'] !== '') {
        echo json_encode(['scanned' => count($infos), 'files' => count($rels), 'threshold' => $min, 'lowbitrate' => $cs ?: null], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)."\n";
        return 0;
    }
    printf("%d videos checked, %d look starved of bitrate (below %.3f bits per pixel):\n", count($infos), count($cs), $min);
    foreach ($cs as $c) {
        printf("  %-60s %dx%d %-5s %5d kbit/s  quality %.3f\n", mt_trunc($c['rel'], 60), $c['w'], $c['h'], $c['vcodec'], $c['kbit'], $c['nbpp']);
    }
    return 0;
}

function mt_cmd_batch(array $a) {
    $root = (string)($a['root'] ?? ''); $web = (string)($a['web'] ?? ''); $kind = mt_or_def((string)($a['kind'] ?? ''), 'enhance');
    if ($root === '' || $web === '' || ($kind !== 'enhance' && $kind !== 'convert')) {
        fwrite(STDERR, "usage: mediatool batch --kind enhance|convert --root <videos folder> --web <storage/web folder> [--level balanced|high|max] [--strength light|medium|strong] [--hw auto|vaapi|nvenc|amf|qsv] [--limit N] [--min-nbpp 0.06] [--variants dir] [--dry-run]\n");
        return 2;
    }
    $suffix = $kind === 'enhance' ? ' [enhanced]' : '';
    $ff = mt_or_def((string)($a['ffmpeg'] ?? ''), 'ffmpeg'); $fp = mt_or_def((string)($a['ffprobe'] ?? ''), 'ffprobe');
    $rels = mt_walk_videos($root, mt_load_skip($a['variants'] ?? ''));
    $infos = mt_probe_all($root, $fp, $rels, (string)($a['cache'] ?? ''), mt_atoi($a['workers'] ?? '', 4));
    $min = mt_atof($a['min-nbpp'] ?? '', 0.06);
    $todo = [];
    $web = rtrim($web, '/\\');
    foreach ($rels as $rel) {
        $in = $infos[$rel] ?? null;
        if (!is_array($in)) continue;
        $out = $web.'/'.mt_web_rel($rel, $suffix);
        clearstatcache(true, $out);
        if (is_file($out) && filesize($out) > 0) continue;
        if ($kind === 'enhance' && !mt_low_bitrate($in, $min)) continue;
        if ($kind === 'convert') {
            $dot = strrpos($rel, '.');
            $ext = $dot === false ? '' : strtolower(substr($rel, $dot));
            $fine = ($in['vcodec'] ?? '') === 'h264' && ($in['pix_fmt'] ?? '') === 'yuv420p' && empty($in['hdr'])
                && (($in['acodec'] ?? '') === '' || ($in['acodec'] ?? '') === 'aac')
                && in_array($ext, ['.mp4', '.m4v', '.mov'], true) && !empty($in['faststart']);
            if ($fine) { echo $rel." [already fine: plays directly, no copy needed]\n"; continue; }
        }
        $todo[] = $rel;
    }
    $lim = mt_atoi($a['limit'] ?? '', 0);
    if ($lim > 0 && count($todo) > $lim) $todo = array_slice($todo, 0, $lim);
    printf("%d to do (%s)\n", count($todo), $kind);
    if (isset($a['dry-run']) && $a['dry-run'] !== '') {
        foreach ($todo as $r) echo '   '.$r."\n";
        return 0;
    }
    $code = 0;
    $tmp = rtrim(sys_get_temp_dir(), '/\\');
    foreach ($todo as $i => $rel) {
        $j = ['id' => (string)$i, 'kind' => $kind, 'src' => $root.'/'.str_replace('\\', '/', $rel), 'out' => $web.'/'.mt_web_rel($rel, $suffix),
            'level' => (string)($a['level'] ?? ''), 'strength' => (string)($a['strength'] ?? ''), 'ffmpeg' => $ff, 'ffprobe' => $fp,
            'threads' => mt_atoi($a['threads'] ?? '', 0), 'hw' => (string)($a['hw'] ?? '')];
        $pw = new MTProgress($tmp.'/mediatool-batch.progress.json', ['state' => 'starting', 'kind' => $kind]);
        $lastPrint = 0.0;
        $pw->onWrite = function ($o) use (&$lastPrint) {
            if (($o['state'] ?? '') !== 'running') return;
            $now = microtime(true);
            if ($now - $lastPrint >= 1.0) {
                $lastPrint = $now;
                printf("\r        %3.0f%%  %s  ", ((float)$o['pct']) * 100, (string)($o['speed'] ?? ''));
                @flush();
            }
        };
        printf("[%d/%d] %s\n", $i + 1, count($todo), $rel);
        $rc = mt_execute($j, $pw, $tmp.'/mediatool-batch.cancel');
        if ($rc === 0) printf("\r        done: %s\n", $j['out']);
        else { echo "\r        FAILED (see the message above)\n"; $code = 1; }
    }
    return $code;
}

/* ---------------- CLI ---------------- */

function mt_main(array $argv) {
    if (count($argv) < 2) {
        fwrite(STDERR, "mediatool ".MT_VERSION.": run | probe | plan | hw | scan | batch | version (see the top of mtlib.php)\n");
        return 2;
    }
    $cmd = (string)$argv[1];
    $args = array_slice($argv, 2);
    [$flags, $rest] = mt_parse_flags($args);
    switch ($cmd) {
        case 'version':
            echo MT_VERSION."\n";
            return 0;
        case 'run':
            if (count($rest) < 1) { fwrite(STDERR, "usage: mediatool run <job.json>\n"); return 2; }
            return mt_run_job((string)$rest[0]);
        case 'probe':
            if (count($rest) < 1) { fwrite(STDERR, "usage: mediatool probe <file> [--ffprobe path]\n"); return 2; }
            try {
                $in = mt_probe(mt_or_def((string)($flags['ffprobe'] ?? ''), 'ffprobe'), (string)$rest[0]);
                $in['faststart'] = mt_is_faststart((string)$rest[0]);
                echo json_encode($in, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)."\n";
                return 0;
            } catch (Throwable $e) {
                fwrite(STDERR, $e->getMessage()."\n"); return 1;
            }
        case 'plan':
            if (count($rest) < 1) { fwrite(STDERR, "usage: mediatool plan <job.json>\n"); return 2; }
            try {
                $j = mt_load_job((string)$rest[0]);
                $in = mt_probe((string)$j['ffprobe'], (string)$j['src']);
                $args2 = mt_build_args($j, $in, $j['out'].'.part');
                [$lo, $hi] = mt_estimate($j, $in);
                echo json_encode(['command' => $j['ffmpeg'].' '.mt_quote($args2), 'estimate_low' => $lo, 'estimate_high' => $hi, 'source_bytes' => (int)($in['size'] ?? 0), 'nbpp' => (float)($in['nbpp'] ?? 0)], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)."\n";
                return 0;
            } catch (Throwable $e) {
                fwrite(STDERR, $e->getMessage()."\n"); return 1;
            }
        case 'hw':
            echo mt_or_def(mt_detect_hw(mt_or_def((string)($flags['ffmpeg'] ?? ''), 'ffmpeg')), 'none')."\n";
            return 0;
        case 'scan':
            return mt_cmd_scan($flags);
        case 'batch':
            return mt_cmd_batch($flags);
    }
    fwrite(STDERR, "unknown command: ".$cmd."\n");
    return 2;
}
