<?php
// Graphics-card decoding for ffmpeg (video thumbnails and seek-bar previews).
// PHP has no GPU API; ffmpeg does the decoding on the card and hands the one frame we need back to memory.
// Here we only find out which hardware decoder this computer has and build the -hwaccel options for it.
// Callers try these options first and always keep a CPU run as the fallback.

function gpu_ffmpeg_path() {
    static $ff = null; if ($ff !== null) return $ff;
    $cfg = @include __DIR__.'/../config.php';
    return $ff = is_array($cfg) && !empty($cfg['ffmpeg']) ? (string)$cfg['ffmpeg'] : 'ffmpeg';
}

function gpu_probe($ffmpeg) {   // which -hwaccel names this ffmpeg was built with (one cheap call, cached in storage/ffgpu.json)
    static $mem = [];
    if (isset($mem[$ffmpeg])) return $mem[$ffmpeg];
    $cache = dirname(__DIR__, 2).'/storage/ffgpu.json';
    $devs = [];
    foreach (['/dev/dri/renderD128', '/dev/dri/renderD129', '/dev/nvidia0', '/dev/nvidiactl', '/dev/kfd'] as $p) if (file_exists($p)) $devs[] = $p;
    $sig = md5($ffmpeg.'|'.(is_file($ffmpeg) ? @filemtime($ffmpeg).'|'.@filesize($ffmpeg) : '').'|'.PHP_OS_FAMILY.'|'.implode(',', $devs));
    $c = is_file($cache) ? json_decode((string)@file_get_contents($cache), true) : null;
    if (is_array($c) && ($c['sig'] ?? '') === $sig && isset($c['methods']) && is_array($c['methods'])) return $mem[$ffmpeg] = $c;
    $o = []; @exec(sprintf('"%s" -hide_banner -hwaccels 2>&1', $ffmpeg), $o);
    $methods = [];
    foreach ($o as $line) { $line = strtolower(trim((string)$line)); if ($line !== '' && preg_match('/^[a-z0-9_]+$/', $line)) $methods[] = $line; }
    $c = ['sig' => $sig, 'methods' => array_values(array_unique($methods))];
    @mkdir(dirname($cache), 0777, true);
    @file_put_contents($cache, json_encode($c), LOCK_EX);
    return $mem[$ffmpeg] = $c;
}

function gpu_backend($ffmpeg = null) {   // [name, option string] of the best decoder, or ['', ''] when this computer has none
    $ffmpeg = $ffmpeg ?: gpu_ffmpeg_path();
    $methods = gpu_probe($ffmpeg)['methods']; $has = function ($m) use ($methods) { return in_array($m, $methods, true); };
    $family = PHP_OS_FAMILY;
    if ($family === 'Darwin') {   // Apple chips and Intel Macs
        return $has('videotoolbox') ? ['videotoolbox', '-hwaccel videotoolbox'] : ['', ''];
    }
    if ($family === 'Windows') {   // ffmpeg's "auto" picks D3D11VA / QSV / CUDA / AMF by itself
        return $methods ? ['auto', '-hwaccel auto'] : ['', ''];
    }
    // Linux: NVIDIA first, then AMD / Intel through VAAPI (QSV if VAAPI is not in this ffmpeg).
    if ((is_file('/dev/nvidia0') || is_file('/dev/nvidiactl') || is_file('/proc/driver/nvidia/version')) && $has('cuda')) return ['cuda', '-hwaccel cuda'];
    $dev = '';
    foreach (glob('/dev/dri/renderD*') ?: [] as $f) if (@is_readable($f)) { $dev = $f; break; }
    if ($dev !== '') {
        if ($has('vaapi')) return ['vaapi', '-hwaccel vaapi -hwaccel_device '.escapeshellarg($dev)];
        if ($has('qsv')) return ['qsv', '-hwaccel qsv -qsv_device '.escapeshellarg($dev)];
        if ($methods) return ['auto', '-hwaccel auto'];
    }
    return ['', ''];
}

function gpu_available($ffmpeg = null) { $b = gpu_backend($ffmpeg); return $b[0] !== ''; }

function gpu_candidates($ffmpeg, $enabled) {   // ffmpeg option strings to try in order; '' = the CPU run, always the last one
    if (!$enabled) return [''];
    $b = gpu_backend($ffmpeg); $out = [];
    if ($b[0] !== '') $out[] = $b[1];
    if ($b[0] !== '' && $b[0] !== 'auto') $out[] = '-hwaccel auto';   // the chosen decoder failed: let ffmpeg try any other card
    $out[] = '';
    return $out;
}
