<?php
require __DIR__.'/lib.php';

$sb = t_sandbox();
@mkdir($sb.'/storage/mthumbs', 0777, true);
@mkdir($sb.'/fixtures', 0777, true);

if (!function_exists('imagecreatetruecolor') || !function_exists('imagejpeg')) {
    t_assert(true, 'GD is not installed in this PHP; image tool tests skipped');
    t_done('image tools');
}

function it_pic($path, $w, $h, $type) {
    $im = imagecreatetruecolor($w, $h);
    for ($y = 0; $y < $h; $y += 20) for ($x = 0; $x < $w; $x += 20) {
        $c = imagecolorallocate($im, ($x * 7 + $y * 3) % 256, ($x * 5 + $y * 11) % 256, ($x * 13 + $y * 17) % 256);
        imagefilledrectangle($im, $x, $y, $x + 19, $y + 19, $c);
    }
    if ($type === 'jpg') imagejpeg($im, $path, 90);
    elseif ($type === 'png') imagepng($im, $path, 6);
    elseif ($type === 'webp') imagewebp($im, $path, 80);
    elseif ($type === 'gif') imagegif($im, $path);
    imagedestroy($im);
}
function it_dim($f) {
    $i = $f && is_file($f) ? @getimagesize($f) : null;
    return $i ? [$i[0], $i[1], $i[2], $i['mime'] ?? ''] : null;
}

putenv('MEDIAHUB_CWEBP');
define('AU_NOGATE', 1);
require_once $sb.'/Manga/lib/fs.php';
require_once $sb.'/Shared/sociallib.php';

$cb = img_cwebp_bin();
$gd = function_exists('imagecreatetruecolor') && function_exists('imagejpeg');
if ($cb === '' && !$gd) {
    t_assert(true, 'Neither cwebp nor GD is installed; image tool tests skipped');
    t_done('image tools');
}
if ($cb !== '' && PHP_OS_FAMILY !== 'Windows') {
    @mkdir($sb.'/bin', 0777, true);
    $binCw = $sb.'/bin/cwebp';
    if (@symlink($cb, $binCw) || @copy($cb, $binCw)) {
        @chmod($binCw, 0755);
        t_same(img_cwebp_bin(), $binCw, 'cwebp in the hub bin/ folder is found before PATH');
    }
}

it_pic($sb.'/fixtures/wide.jpg', 1200, 900, 'jpg');
it_pic($sb.'/fixtures/tall.png', 600, 1200, 'png');
it_pic($sb.'/fixtures/pic.webp', 1200, 900, 'webp');
it_pic($sb.'/fixtures/pic.gif', 600, 800, 'gif');
copy($sb.'/fixtures/wide.jpg', $sb.'/fixtures/upload-no-ext');   // like PHP's uploaded temp file

/* thumbnails: cwebp first when available, then the GD fallback */
$out = $sb.'/storage/mthumbs/cover.jpg';
it_pic($out, 50, 50, 'jpg');   // older JPEG cache must be replaced
$f = makeThumb($sb.'/fixtures/wide.jpg', $out, 320);
t_assert(is_string($f) && is_file($f), 'makeThumb writes a cover');
if ($cb !== '') {
    t_assert(str_ends_with((string)$f, '.webp'), 'cover is WebP when cwebp is available');
    t_same(it_dim($f), [320, 427, IMAGETYPE_WEBP, 'image/webp'], 'cwebp cover is 320x427 WebP');
    t_assert(!is_file($out), 'old JPEG cover cache is removed after making WebP');
    t_same(mthumb_mime((string)$f), 'image/webp', 'mthumb_mime reports WebP');
    $fp = makeThumb($sb.'/fixtures/upload-no-ext', $sb.'/storage/mthumbs/upload.jpg', 320);
    t_same(it_dim($fp), [320, 427, IMAGETYPE_WEBP, 'image/webp'], 'extensionless uploads work with cwebp');
} else {
    t_assert(str_ends_with((string)$f, '.jpg'), 'cover is JPEG when only GD is available');
    t_same(it_dim($f), [320, 427, IMAGETYPE_JPEG, 'image/jpeg'], 'GD cover is 320x427 JPEG');
}
t_same(mthumb_find($out), $f, 'mthumb_find returns the cached cover');

$png = makeThumb($sb.'/fixtures/tall.png', $sb.'/storage/mthumbs/png.jpg', 200);
$pngType = $cb !== '' ? IMAGETYPE_WEBP : IMAGETYPE_JPEG;
t_same(it_dim($png)[0] ?? 0, 200, 'PNG cover respects the requested width');
t_same(it_dim($png)[2] ?? 0, $pngType, 'PNG cover uses the preferred encoder');
$webp = makeThumb($sb.'/fixtures/pic.webp', $sb.'/storage/mthumbs/from-webp.jpg', 320);
t_assert(is_string($webp) && is_file($webp), 'WebP sources can be thumbnailed');

/* older JPEG cache files remain readable */
$legacy = $sb.'/storage/mthumbs/legacy.jpg';
it_pic($legacy, 50, 67, 'jpg');
t_same(mthumb_find($legacy), $legacy, 'legacy JPEG cache is still found');
t_same(mthumb_mime($legacy), 'image/jpeg', 'legacy JPEG cache keeps image/jpeg');

if ($gd && $cb !== '') {
    /* cwebp disabled -> GD JPEG fallback; extensionless upload still works */
    putenv('MEDIAHUB_CWEBP=0');
    $stale = $sb.'/storage/mthumbs/fallback.webp';
    it_pic($stale, 50, 67, 'webp');
    $fj = makeThumb($sb.'/fixtures/upload-no-ext', $sb.'/storage/mthumbs/fallback.jpg', 320);
    t_assert(is_string($fj) && str_ends_with($fj, '.jpg'), 'GD fallback writes JPEG when cwebp is disabled');
    t_same(it_dim($fj), [320, 427, IMAGETYPE_JPEG, 'image/jpeg'], 'GD fallback cover is 320x427 JPEG');
    t_assert(!is_file($stale), 'GD fallback removes stale WebP cache');
    putenv('MEDIAHUB_CWEBP');

    /* GIF is not read by cwebp: falls back to GD */
    $fg = makeThumb($sb.'/fixtures/pic.gif', $sb.'/storage/mthumbs/gif.jpg', 320);
    t_same(it_dim($fg)[2] ?? 0, IMAGETYPE_JPEG, 'GIF cover falls back to GD JPEG');
}

if (class_exists('ZipArchive') && ($cb !== '' || $gd)) {
    $zip = $sb.'/fixtures/pages.cbz';
    $z = new ZipArchive; $z->open($zip, ZipArchive::CREATE | ZipArchive::OVERWRITE);
    $z->addFromString('001.jpg', (string)file_get_contents($sb.'/fixtures/wide.jpg')); $z->close();
    $fz = makeThumb('ZIP|'.$zip.'|001.jpg', $sb.'/storage/mthumbs/zip.jpg', 320);
    t_same(it_dim($fz)[0] ?? 0, 320, 'pictures inside ZIP archives can be thumbnailed');
    t_same(glob($sb.'/storage/mthumbs/*.src') ?: [], [], 'temporary ZIP image input is removed');
}

/* avatars: WebP via cwebp, JPEG via GD; old cache files keep working */
if (soc_can_avatar()) {
    $uid = 7; $base = soc_avatar_base($uid);
    it_pic($sb.'/fixtures/face.jpg', 400, 300, 'jpg');
    it_pic($base.'.jpg', 50, 50, 'jpg');
    $e = soc_save_avatar($sb.'/fixtures/face.jpg', $uid);
    t_same($e, '', 'soc_save_avatar succeeds');
    if ($cb !== '') {
        t_assert(is_file($base.'.webp') && !is_file($base.'.jpg'), 'cwebp avatar is WebP and old JPEG is removed');
        t_same(it_dim($base.'.webp'), [192, 192, IMAGETYPE_WEBP, 'image/webp'], 'cwebp avatar is 192x192 WebP');
        t_same(soc_avatar_file($uid), $base.'.webp', 'soc_avatar_file finds the WebP avatar');
        t_same(soc_avatar_mime($base.'.webp'), 'image/webp', 'soc_avatar_mime reports WebP');
    } else {
        t_assert(is_file($base.'.jpg'), 'GD avatar is JPEG');
        t_same(it_dim($base.'.jpg'), [192, 192, IMAGETYPE_JPEG, 'image/jpeg'], 'GD avatar is 192x192 JPEG');
    }
    $uid2 = 8; $base2 = soc_avatar_base($uid2);
    it_pic($base2.'.jpg', 192, 192, 'jpg');
    t_same(soc_avatar_file($uid2), $base2.'.jpg', 'legacy JPEG avatar is still found');
    t_same(soc_avatar_mime($base2.'.jpg'), 'image/jpeg', 'legacy JPEG avatar keeps image/jpeg');
    if ($gd && $cb !== '') {
        putenv('MEDIAHUB_CWEBP=0');
        $e2 = soc_save_avatar($sb.'/fixtures/face.jpg', $uid);
        putenv('MEDIAHUB_CWEBP');
        t_same($e2, '', 'avatar uses GD when cwebp is disabled');
        t_assert(is_file($base.'.jpg') && !is_file($base.'.webp'), 'GD avatar is JPEG and stale WebP is removed');
    }
}

putenv('MEDIAHUB_CWEBP');
t_done('image tools');
