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
    ['/Shared/css/theme.php', 'Shared/css/theme', 'css', 'text/css'],
    ['/Shared/css/motion.php', 'Shared/css/motion', 'css', 'text/css'],
    ['/Shared/js/motion.php', 'Shared/js/motion', 'js', 'text/javascript'],
    ['/Shared/js/tagtypes.php', 'Shared/js/tagtypes', 'js', 'text/javascript'],
    ['/Video/app.php', 'Video/app', 'js', 'text/javascript'],
    ['/Video/style.php', 'Video/style', 'css', 'text/css'],
    ['/Video/pplus.php', 'Video/pplus', 'js', 'text/javascript'],
    ['/Manga/script.php', 'Manga/script', 'js', 'text/javascript'],
    ['/Manga/home.php', 'Manga/home', 'css', 'text/css'],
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

// The tag-chip look and the question dialog live once in Shared/, and both sections link them.
foreach (['Manga/imports/manga_header.php' => 'Manga', 'Video/index.php' => 'Video'] as $page => $label) {
    $html = (string)file_get_contents($sb.'/'.$page);
    t_contains($html, 'Shared/css/tags-base.css', $label.' loads the shared tag rules');
    t_contains($html, 'Shared/css/info.css', $label.' loads the shared info rows');
    t_contains($html, 'Shared/js/ask.js', $label.' loads the shared question dialog');
}
$sharedTags = (string)file_get_contents($sb.'/Shared/css/tags-base.css');
t_contains($sharedTags, ':where(#mtags) .chips button[data-t]', 'shared tag rules cover Manga chips');
t_contains($sharedTags, '#tags button.on::after', 'shared tag rules cover Video chips');
$sharedInfo = (string)file_get_contents($sb.'/Shared/css/info.css');
t_contains($sharedInfo, '.ibody{display:flex;flex-direction:column;max-height:60vh;overflow-y:auto}', 'shared info styles carry the dialog row layout');
$mangaTags = (string)file_get_contents($sb.'/Manga/home/10-progress-tags.css');
t_assert(strpos($mangaTags, '.chips button[data-t]{--k:var(--accent);display:inline-flex;align-items:center;gap:7px') === false, 'Manga CSS no longer carries the shared tag-chip rules');
t_assert(strpos($mangaTags, '.ibody{display:flex') === false, 'Manga CSS no longer carries the shared info-row rules');
$videoFeatures = (string)file_get_contents($sb.'/Video/style/20-features.css');
t_assert(strpos($videoFeatures, '#tags button.on::after') === false, 'Video CSS no longer carries the shared tag-chip rules');
$videoPplus = (string)file_get_contents($sb.'/Video/pplus.css');
t_assert(strpos($videoPplus, '.ibody{display:flex') === false, 'Video CSS no longer carries the shared info-row rules');
$sharedAsk = (string)file_get_contents($sb.'/Shared/js/ask.js');
t_contains($sharedAsk, 'window.HubAsk', 'the shared question dialog is exported');
foreach (['Manga/script/70-edit.js', 'Video/app/70-tags.js'] as $srcFile) {
    $js = (string)file_get_contents($sb.'/'.$srcFile);
    t_contains($js, 'const ask = HubAsk', $srcFile.' uses the shared question dialog');
    t_assert(strpos($js, 'function ask(') === false, $srcFile.' no longer defines its own question dialog');
}
t_contains((string)file_get_contents($sb.'/Manga/script/00-core.js'), 'Hub.toast(m, 3200)', 'Manga uses the shared hub toast');
t_contains((string)file_get_contents($sb.'/Video/app/00-core.js'), 'Hub.toast(m, 4000)', 'Video uses the shared hub toast');

t_done('asset part loaders');
