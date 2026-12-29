<?php
require __DIR__.'/lib.php';

$sb = t_sandbox();
require_once $sb.'/Shared/remotelib.php';

if (!function_exists('imagecreatefromstring') || !function_exists('imagejpeg')) {
    t_assert(true, 'GD is not installed in this PHP; image variant tests skipped');
    t_done('image variants');
}

/* a deterministic, slightly noisy picture so JPEG -> WebP really gets smaller */
function test_pic($w = 900, $h = 1200) {
    $im = imagecreatetruecolor($w, $h);
    for ($y = 0; $y < $h; $y += 20) for ($x = 0; $x < $w; $x += 20) {
        $c = imagecolorallocate($im, ($x * 7 + $y * 3) % 256, ($x * 5 + $y * 11) % 256, ($x * 13 + $y * 17) % 256);
        imagefilledrectangle($im, $x, $y, $x + 19, $y + 19, $c);
    }
    ob_start(); imagejpeg($im, null, 90); $d = ob_get_clean(); imagedestroy($im);
    return $d;
}

$data = test_pic();
$osz = strlen($data);
t_assert($osz > 10000, 'test picture has real bytes');

/* env override: invalid path or 0 turns the fast path off */
putenv('MEDIAHUB_CWEBP=/nonexistent/cwebp');
t_same(rm_cwebp_bin(), '', 'an invalid MEDIAHUB_CWEBP path disables cwebp');
putenv('MEDIAHUB_CWEBP=0');
t_same(rm_cwebp_bin(), '', 'MEDIAHUB_CWEBP=0 disables cwebp');

/* broken cwebp -> fall back to GD without failing the request */
$fake = $sb.'/fake-cwebp';
if (PHP_OS_FAMILY !== 'Windows') {
    file_put_contents($fake, "#!/bin/sh\nexit 1\n");
    chmod($fake, 0755);
    putenv('MEDIAHUB_CWEBP='.$fake);
    t_same(rm_cwebp_bin(), $fake, 'MEDIAHUB_CWEBP picks the given cwebp program');

    $calls = 0;
    $load = function () use ($data, &$calls) { $calls++; return $data; };
    $f = rm_variant('test|fallback', $load, ['w' => 600, 'q' => 60, 'min' => 0]);
    t_assert(is_string($f) && is_file($f), 'a failing cwebp falls back to GD and makes the variant');
    t_contains(basename((string)$f), '.webp', 'the fallback variant is WebP');
    $dim = $f ? @getimagesize($f) : null;
    t_same($dim[0] ?? 0, 600, 'fallback variant has the requested width');
    t_same($dim[1] ?? 0, 800, 'fallback variant keeps the aspect ratio');
    t_same($calls, 1, 'the original is loaded once');
    t_assert(is_file($f) && filesize($f) < $osz * 0.95, 'fallback variant is smaller than the original');
    t_same((int)(rm_stat_get()['n'] ?? 0) > 0, true, 'fallback conversion is recorded in the stats');

    $calls = 0;
    $f2 = rm_variant('test|fallback', function () use (&$calls) { $calls++; return 'x'; }, ['w' => 600, 'q' => 60, 'min' => 0]);
    t_same($f2, $f, 'a later request reuses the cached variant');
    t_same($calls, 0, 'the cached variant does not load the original again');

    /* an original already smaller than "min" is skipped and remembered */
    $fs = rm_variant('test|skip', fn() => $data, ['w' => 2000, 'q' => 60, 'min' => 999999999]);
    t_same($fs, null, 'a small original is left alone');
    t_assert(is_file(rm_dir().'/'.md5('test|skip|2000|60').'.skip'), 'the skip choice is cached');
}

/* real cwebp fast path when the host has it */
putenv('MEDIAHUB_CWEBP');
$cb = rm_cwebp_bin();
if ($cb !== '' && PHP_OS_FAMILY !== 'Windows') {
    $calls = 0;
    $fc = rm_variant('test|real', function () use ($data, &$calls) { $calls++; return $data; }, ['w' => 600, 'q' => 60, 'min' => 0]);
    t_assert(is_string($fc) && is_file($fc), 'cwebp makes the variant in one pass');
    $dimc = $fc ? @getimagesize($fc) : null;
    t_same($dimc[0] ?? 0, 600, 'cwebp variant has the requested width');
    t_assert(abs(($dimc[1] ?? 0) - 800) <= 1, 'cwebp variant keeps the aspect ratio');
    t_assert(is_file($fc) && filesize($fc) < $osz * 0.95, 'cwebp variant is smaller than the original');
    t_same($calls, 1, 'cwebp variant loads the original once');
    $srcLeft = glob(rm_dir().'/*.src') ?: [];
    t_same($srcLeft, [], 'the temporary cwebp input is removed');
} else {
    t_assert(true, 'cwebp is not installed; the GD path is already covered above');
}

t_done('image variants');
