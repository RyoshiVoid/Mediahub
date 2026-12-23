<?php
// "Light copy": one video re-encoded so it streams well over Wi-Fi: at most 720p, about 3 Mbit/s, H.264 + stereo AAC, the index at the start of the file.
// Made by ffmpeg in the background into storage/lite/<md5 of the path>.mp4 (same naming as the web copies in storage/web).
const LITE_H = 720;
function lite_args($src, $out, $prog, $h) {   // everything after the ffmpeg program name, paths already quoted for the shell
    $vf = ((int)$h > LITE_H || (int)$h === 0) ? ' -vf scale=-2:'.LITE_H : '';   // taller than 720p (or height unknown): scale down, never up
    return '-hide_banner -v error -nostdin -y -i '.escapeshellarg($src).' -map 0:v:0 -map 0:a:0?'.$vf
        .' -c:v libx264 -preset veryfast -crf 25 -maxrate 3500k -bufsize 7000k -profile:v high -level 4.1 -pix_fmt yuv420p'
        .' -c:a aac -b:a 128k -ac 2 -movflags +faststart -progress '.escapeshellarg($prog).' -f mp4 '.escapeshellarg($out);
}
function lite_vaapi_dev() {   // Linux: the render node of the graphics card for h264_vaapi (an AMD card first), '' = none this user may open
    if (DIRECTORY_SEPARATOR === '\\') return '';
    $n = (array)@glob('/dev/dri/renderD*'); sort($n); $amd = []; $rest = [];
    foreach ($n as $d) { $v = trim((string)@file_get_contents('/sys/class/drm/'.basename($d).'/device/vendor')); if ($v === '0x1002') $amd[] = $d; else $rest[] = $d; }
    foreach (array_merge($amd, $rest) as $d) if (@is_readable($d) && @is_writable($d)) return $d;
    return '';
}
function lite_args_vaapi($src, $out, $prog, $h, $dev) {   // the same light copy, encoded on the graphics card (about 3 Mbit/s, VBR); the scaling still runs on the CPU, only the encoding moves
    $vf = ((int)$h > LITE_H || (int)$h === 0) ? 'scale=-2:'.LITE_H.',' : '';
    return '-hide_banner -v error -nostdin -y -vaapi_device '.escapeshellarg($dev).' -i '.escapeshellarg($src).' -map 0:v:0 -map 0:a:0? -vf '.$vf.'format=nv12,hwupload'
        .' -c:v h264_vaapi -rc_mode VBR -b:v 2800k -maxrate 3500k -profile:v high -level 41'
        .' -c:a aac -b:a 128k -ac 2 -movflags +faststart -progress '.escapeshellarg($prog).' -f mp4 '.escapeshellarg($out);
}
function lite_pct($prog, $dur) {   // 0..1 from the progress file ffmpeg keeps writing (out_time_us=..., newest value last)
    if ($dur <= 0 || !is_file($prog)) return 0.0;
    $h = @fopen($prog, 'rb'); if (!$h) return 0.0; $sz = (int)filesize($prog); fseek($h, max(0, $sz - 4096)); $t = (string)stream_get_contents($h); fclose($h);
    if (!preg_match_all('/out_time_(?:us|ms)=(\d+)/', $t, $m) || !$m[1]) return 0.0;
    return max(0.0, min(0.99, (float)end($m[1]) / 1e6 / $dur));   // (out_time_ms is microseconds too, an old ffmpeg quirk)
}
function lite_busy($dir, $except = '') {   // another light copy is being made right now (a .part file that is still growing)
    foreach ((array)@scandir($dir) as $n) if (is_string($n) && substr($n, -9) === '.part.mp4' && $n !== $except && time() - (int)@filemtime("$dir/$n") < 180) return true;
    return false;
}
function lite_shell($ff, $args, $part, $out, $prog, $err, $windows, $fallback = '') {   // $fallback = the CPU arguments, tried when the graphics-card ones ($args) fail   // the command line that runs ffmpeg in the background: the .part file becomes the real copy only when ffmpeg succeeded; errors are kept in $err
    $q = 'escapeshellarg';
    if ($fallback !== '' && !$windows) return '(( nice -n 10 "'.$ff.'" '.$args.' 2>'.$q($err).' || nice -n 10 "'.$ff.'" '.$fallback.' 2>'.$q($err).' ) && mv '.$q($part).' '.$q($out).' && rm -f '.$q($err).' '.$q($prog).') >/dev/null 2>&1 &';
    if ($windows) return 'start /B /LOW "" cmd /c ""'.$ff.'" '.$args.' 2>'.$q($err).' && move /Y '.$q($part).' '.$q($out).' && del '.$q($err).' '.$q($prog).'"';   // /LOW = the PC stays usable while it works
    return '(nice -n 10 "'.$ff.'" '.$args.' 2>'.$q($err).' && mv '.$q($part).' '.$q($out).' && rm -f '.$q($err).' '.$q($prog).') >/dev/null 2>&1 &';
}
