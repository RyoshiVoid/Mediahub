<?php
// Facts about a video file for "will it start fast on an iPhone?". Read-only: reads a few bytes (container) or runs ffprobe.
function mp4_layout($file) {   // where is the index (moov)? at the front = streams at once ("faststart"), at the end = Safari must fetch it first (slow start)
    $none = ['moov' => null, 'mdat' => null, 'faststart' => null];   // null = not an mp4 / mov / m4v file, or unreadable
    $h = @fopen($file, 'rb'); if (!$h) return $none;
    $size = (int)filesize($file); $pos = 0; $moov = $mdat = null;
    for ($i = 0; $i < 64 && $pos + 8 <= $size; $i++) {
        fseek($h, $pos); $b = (string)fread($h, 16); if (strlen($b) < 8) break;
        $len = unpack('N', substr($b, 0, 4))[1]; $type = substr($b, 4, 4);
        if ($i === 0 && $type !== 'ftyp') { fclose($h); return $none; }
        if ($len === 1 && strlen($b) >= 16) $len = unpack('J', substr($b, 8, 8))[1];   // 64-bit box size
        if ($type === 'moov' && $moov === null) $moov = $pos;
        if ($type === 'mdat' && $mdat === null) $mdat = $pos;
        if ($moov !== null && $mdat !== null) break;
        if ($len < 8) break;
        $pos += $len;
    }
    fclose($h);
    return ['moov' => $moov, 'mdat' => $mdat, 'faststart' => $moov !== null && ($mdat === null || $moov < $mdat)];
}
function probe_video($file, $ffprobe) {   // codec facts via ffprobe; [] when ffprobe is not available
    $o = @shell_exec(sprintf('"%s" -v error -show_streams -show_format -of json %s 2>&1', $ffprobe, escapeshellarg($file)));
    $j = is_string($o) ? json_decode($o, true) : null; if (!is_array($j) || empty($j['streams'])) return [];
    $v = $a = null; foreach ($j['streams'] as $s) { if (($s['codec_type'] ?? '') === 'video' && !$v) $v = $s; if (($s['codec_type'] ?? '') === 'audio' && !$a) $a = $s; }
    $fr = explode('/', (string)($v['avg_frame_rate'] ?? '0/1')); $fps = (float)($fr[1] ?? 0) > 0 ? round((float)$fr[0] / (float)$fr[1], 1) : 0;
    return ['vcodec' => $v['codec_name'] ?? '', 'profile' => $v['profile'] ?? '', 'pix' => $v['pix_fmt'] ?? '', 'w' => (int)($v['width'] ?? 0), 'h' => (int)($v['height'] ?? 0), 'fps' => $fps,
            'acodec' => $a['codec_name'] ?? '', 'dur' => (float)($j['format']['duration'] ?? 0), 'mbps' => round((float)($j['format']['bit_rate'] ?? 0) / 1e6, 1)];
}
function iphone_problems($rel, $lay, $pr = []) {   // list of reasons why this file is slow / impossible on an iPhone (empty = fine)
    $ext = strtolower(pathinfo($rel, PATHINFO_EXTENSION)); $p = [];
    if (!in_array($ext, ['mp4', 'm4v', 'mov'], true)) $p[] = "'.$ext' is not a format iPhone can play (needs a converted copy)";
    elseif ($lay['faststart'] === false) $p[] = 'the index (moov) is at the END of the file: the phone must fetch it before anything plays = slow start';
    if ($pr) {
        if (!in_array($pr['vcodec'], ['h264', 'hevc'], true)) $p[] = 'video codec '.$pr['vcodec'].' is not supported';
        if ($pr['vcodec'] === 'h264' && $pr['pix'] !== '' && $pr['pix'] !== 'yuv420p') $p[] = 'H.264 with pixel format '.$pr['pix'].' (10-bit / 4:2:2) cannot use the iPhone hardware decoder';
        if ($pr['vcodec'] === 'hevc') $p[] = 'HEVC: plays only on newer iPhones and stutters easily over Wi-Fi';
        if ($pr['acodec'] !== '' && !in_array($pr['acodec'], ['aac', 'mp3', 'ac3', 'eac3', 'alac'], true)) $p[] = 'audio codec '.$pr['acodec'].' is not supported (silent or fails)';
        if ($pr['mbps'] > 25) $p[] = 'very high bitrate ('.$pr['mbps'].' Mbit/s): Wi-Fi to the phone may not keep up';
        if ($pr['w'] > 1920 || $pr['h'] > 1088) $p[] = 'resolution '.$pr['w'].'x'.$pr['h'].' is more than a phone screen needs';
    }
    return $p;
}
