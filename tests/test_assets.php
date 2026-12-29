<?php
require __DIR__.'/lib.php';

$sb = t_sandbox();
$srv = t_server($sb);

// Each loader serves the numbered source parts in natural filename order as one response.
$loaders = [
    ['/Shared/js/hub.php', 'Shared/js/hub', 'js', 'text/javascript'],
    ['/Shared/css/hub.php', 'Shared/css/hub', 'css', 'text/css'],
    ['/Shared/js/settings_page.php', 'Shared/js/settings_page', 'js', 'text/javascript'],
    ['/Shared/js/settings_sec.php', 'Shared/js/settings_sec', 'js', 'text/javascript'],
    ['/Shared/js/dictpage.php', 'Shared/js/dictpage', 'js', 'text/javascript'],
    ['/Shared/js/loadmode.php', 'Shared/js/loadmode', 'js', 'text/javascript'],
    ['/Video/app.php', 'Video/app', 'js', 'text/javascript'],
    ['/Video/style.php', 'Video/style', 'css', 'text/css'],
    ['/Manga/script.php', 'Manga/script', 'js', 'text/javascript'],
];

foreach ($loaders as [$url, $dir, $ext, $type]) {
    $parts = glob($sb.'/'.$dir.'/*.'.$ext) ?: [];
    sort($parts, SORT_NATURAL);
    t_assert(count($parts) > 0, $url.' has readable source parts');
    $expected = '';
    foreach ($parts as $part) {
        $expected .= '/* === '.basename($part).' === */'."\n".file_get_contents($part)."\n";
    }
    $r = t_request($srv, $url, 'GET', null, 'localhost');
    t_same($r['status'], 200, $url.' answers 200');
    t_contains(t_header($r, 'content-type'), $type, $url.' serves the right content type');
    t_same($r['body'], $expected, $url.' concatenates every part in natural order');
    $etag = t_header($r, 'etag');
    t_assert($etag !== '', $url.' supplies an ETag');
    t_same(t_header($r, 'cache-control'), 'no-cache', $url.' defaults to revalidation');
    t_assert(t_header($r, 'last-modified') !== '', $url.' supplies Last-Modified');

    $r2 = t_request($srv, $url, 'GET', null, 'localhost', ['If-None-Match: '.$etag]);
    t_same($r2['status'], 304, $url.' reuses the ETag with 304');
    t_same($r2['body'], '', $url.' 304 has no body');

    $r3 = t_request($srv, $url, 'GET', null, 'localhost', ['If-None-Match: "stale"']);
    t_same($r3['status'], 200, $url.' re-sends the body for a different ETag');

    $rv = t_request($srv, $url.'?v=test', 'GET', null, 'localhost');
    t_same($rv['status'], 200, $url.' versioned URL answers 200');
    t_contains(t_header($rv, 'cache-control'), 'immutable', $url.' versioned URL is immutable');
    t_same($rv['body'], $expected, $url.' versioned URL returns the same bundle');

    $rh = t_request($srv, $url, 'HEAD', null, 'localhost');
    t_same($rh['status'], 200, $url.' HEAD answers 200');
    t_same($rh['body'], '', $url.' HEAD has no body');
    t_same(t_header($rh, 'etag'), $etag, $url.' HEAD reports the same ETag');
}

// A loader whose part folder is missing answers 404 instead of an empty script.
$emptyDir = $sb.'/Shared/js/__empty_parts_test';
@mkdir($emptyDir, 0777, true);
file_put_contents($sb.'/Shared/js/__empty_loader_test.php', "<?php require __DIR__.'/../bundle.php'; bundle_send(__DIR__.'/__empty_parts_test', 'js', 'text/javascript; charset=utf-8');");
$r = t_request($srv, '/Shared/js/__empty_loader_test.php', 'GET', null, 'localhost');
t_same($r['status'], 404, 'loader with no parts answers 404');
t_contains($r['body'], 'No bundle parts', 'empty loader explains the missing parts');

t_done('asset part loaders');
