<?php
// Native image helpers. cwebp (from the WebP tools, libwebp) does decode + crop/resize + lossy WebP encode
// in one C pass, about twice as fast as GD in PHP. Set MEDIAHUB_CWEBP to a path to choose one, or to "0" /
// an invalid path to turn it off (PHP GD is then used as a fallback when installed).
function img_cwebp_bin() {
    $env = getenv('MEDIAHUB_CWEBP');
    $win = DIRECTORY_SEPARATOR === '\\';
    if ($env !== false) { $env = trim($env); return ($env !== '' && $env !== '0' && is_file($env) && ($win || is_executable($env))) ? $env : ''; }
    $names = $win ? ['cwebp.exe', 'cwebp.bat', 'cwebp.cmd'] : ['cwebp'];
    $dirs = array_merge([dirname(__DIR__).'/bin'], explode(PATH_SEPARATOR, (string)getenv('PATH')), $win ? [] : ['/usr/bin', '/usr/local/bin', '/opt/homebrew/bin', '/opt/local/bin']);
    foreach (array_filter($dirs) as $d) foreach ($names as $n) { $f = rtrim($d, '/\\').DIRECTORY_SEPARATOR.$n; if (is_file($f) && ($win || is_executable($f))) return $f; }
    return '';
}
function img_cwebp_type($type) { return in_array($type, [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true); }   // formats cwebp can read
function img_cwebp_run($src, $out, $q, $crop = null, $resize = null) {   // crop [x,y,w,h], resize [w,h] (h=0 keeps the ratio); true = wrote a non-empty file
    $cb = img_cwebp_bin();
    if ($cb === '' || !function_exists('exec')) return false;
    $cmd = escapeshellarg($cb).' -quiet -mt -q '.(int)$q.' -m 4';
    if ($crop !== null) $cmd .= ' -crop '.(int)$crop[0].' '.(int)$crop[1].' '.(int)$crop[2].' '.(int)$crop[3];
    if ($resize !== null) $cmd .= ' -resize '.(int)$resize[0].' '.(int)$resize[1];
    $cmd .= ' '.escapeshellarg($src).' -o '.escapeshellarg($out).(DIRECTORY_SEPARATOR === '\\' ? ' 2>NUL' : ' 2>/dev/null');
    $lines = []; $rc = 1; @exec($cmd, $lines, $rc);
    return $rc === 0 && is_file($out) && filesize($out) > 0;
}
