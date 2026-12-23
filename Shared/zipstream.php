<?php
// Streams a .zip (files stored as-is: videos / pictures are already compressed) without a temp file and with ZIP64, so there is
// no 4 GB / 65535 file limit. The exact size is known before the first byte, so the browser shows real progress.
// An entry is  ['name' => 'a/b.mp4', 'path' => '/real/file', 'size' => n, 'mtime' => t]
// or           ['name' => 'Title.zip', 'zip' => [entries...], 'mtime' => t]   (a zip inside the zip, built on the fly)
const ZS_MAX32 = 0xFFFFFFFF;

function zs_time($ts) { $d = getdate($ts); return $d['year'] < 1980 ? [0, 0x21] : [($d['hours'] << 11) | ($d['minutes'] << 5) | ($d['seconds'] >> 1), (($d['year'] - 1980) << 9) | ($d['mon'] << 5) | $d['mday']]; }

function zs_size(array $entries) { $n = 0; zs_write($entries, function ($s, $len) use (&$n) { $n += $len; }, true); return $n; }

// $sink(?string $bytes, int $length). With $dry = true no file is read: only the lengths are counted.
function zs_write(array $entries, callable $sink, $dry = false) {
    $off = 0; $cd = ''; $count = 0;
    $out = function ($s) use (&$off, $sink) { $sink($s, strlen($s)); $off += strlen($s); };
    foreach ($entries as $e) {
        $nested = isset($e['zip']); $name = $e['name']; $sz = $nested ? zs_size($e['zip']) : $e['size'];
        $big = $sz >= ZS_MAX32; $start = $off; $fl = 0x0808; $ver = $big ? 45 : 20;   // data descriptor + UTF-8 names
        [$t, $d] = zs_time($e['mtime']);
        $x = $big ? pack('vvPP', 1, 16, 0, 0) : '';
        $out(pack('VvvvvvVVVvv', 0x04034b50, $ver, $fl, 0, $t, $d, 0, $big ? ZS_MAX32 : 0, $big ? ZS_MAX32 : 0, strlen($name), strlen($x)).$name.$x);
        $crc = 0;
        if ($dry) { $sink(null, $sz); $off += $sz; }
        else {
            $ctx = hash_init('crc32b');
            if ($nested) zs_write($e['zip'], function ($s) use ($ctx, $out) { hash_update($ctx, $s); $out($s); });
            else {
                $fh = @fopen($e['path'], 'rb'); $sent = 0;
                while ($fh && $sent < $sz) { $b = fread($fh, (int)min(1 << 20, $sz - $sent)); if ($b === false || $b === '') break; $sent += strlen($b); hash_update($ctx, $b); $out($b); flush(); if (connection_aborted()) exit; }
                if ($fh) fclose($fh);
                while ($sent < $sz) { $pad = str_repeat("\0", (int)min(1 << 20, $sz - $sent)); $sent += strlen($pad); hash_update($ctx, $pad); $out($pad); }   // file vanished / shrank while zipping: the archive stays valid
            }
            $crc = hexdec(hash_final($ctx));
        }
        $out($big ? pack('VVPP', 0x08074b50, $crc, $sz, $sz) : pack('VVVV', 0x08074b50, $crc, $sz, $sz));
        $x = ($big ? pack('PP', $sz, $sz) : '').($start >= ZS_MAX32 ? pack('P', $start) : '');
        if ($x !== '') { $x = pack('vv', 1, strlen($x)).$x; $ver = 45; }
        $cd .= pack('VvvvvvvVVVvvvvvVV', 0x02014b50, $ver, $ver, $fl, 0, $t, $d, $crc, $big ? ZS_MAX32 : $sz, $big ? ZS_MAX32 : $sz,
                    strlen($name), strlen($x), 0, 0, 0, 0, min($start, ZS_MAX32)).$name.$x;
        $count++;
    }
    $cs = $off; $cl = strlen($cd); $out($cd);
    if ($count >= 0xFFFF || $cs >= ZS_MAX32 || $cl >= ZS_MAX32) {
        $at = $off;
        $out(pack('VPvvVVPPPP', 0x06064b50, 44, 45, 45, 0, 0, $count, $count, $cl, $cs));
        $out(pack('VVPV', 0x07064b50, 0, $at, 1));
    }
    $out(pack('VvvvvVVv', 0x06054b50, 0, 0, min($count, 0xFFFF), min($count, 0xFFFF), min($cl, ZS_MAX32), min($cs, ZS_MAX32), 0));
}

function zs_unique($name, array &$used) {   // two videos called "01.mp4" in different folders must not overwrite each other
    $dot = strrpos($name, '.'); [$base, $ext] = $dot ? [substr($name, 0, $dot), substr($name, $dot)] : [$name, ''];
    for ($i = 2, $n = $name; isset($used[mb_strtolower($n)]); $i++) $n = "$base ($i)$ext";
    $used[mb_strtolower($n)] = true; return $n;
}

function zs_headers($type, $file, $length) {
    while (ob_get_level()) ob_end_clean();
    header('Content-Type: '.$type);
    header('Content-Disposition: attachment; filename="'.preg_replace('/[^\w.\- ]/', '_', $file)."\"; filename*=UTF-8''".rawurlencode($file));
    header('Content-Length: '.$length); header('Cache-Control: no-store');
}

function zs_send($file, array $entries) {
    zs_headers('application/zip', $file, zs_size($entries));
    zs_write($entries, function ($s) { echo $s; });
}
