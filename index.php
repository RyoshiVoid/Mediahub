<?php require_once __DIR__.'/Shared/authlib.php'; au_gate_page(); ?>
<?php // Media Hub (home). Settings: settings.php - shared look + logic: Shared/css/hub.php, Shared/js/hub.php
$hv = max(bundle_mtime(__DIR__.'/Shared/css/hub', 'css'), bundle_mtime(__DIR__.'/Shared/js/hub', 'js')); ?>
<!DOCTYPE html>
<html lang="en" class="fx hubpage">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#191919">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<title>Media Hub</title>
<?php au_head(); ?>
<script src="Shared/js/hub.php?v=<?= $hv ?>"></script>
<script>/* "Open on startup" (Settings > Navigation): jump straight into a section. Coming from a section's hub button (?home) always shows this page. */
(function(){var H=window.Hub;if(!H||/[?&]home\b/.test(location.search)||H.cfg.start==='hub')return;var s=H.cfg.start==='last'?localStorage.getItem('hub_lastsec'):H.cfg.start;if(s==='video'||s==='manga')location.replace(H.target(s));})();</script>
<script src="Shared/js/nozoom.js?v=<?= @filemtime(__DIR__.'/Shared/js/nozoom.js') ?>"></script>
<script src="Shared/js/sync.js?v=<?= @filemtime(__DIR__."/Shared/js/sync.js") ?>"></script>
<link rel="stylesheet" href="Shared/css/hub.php?v=<?= $hv ?>">
<link rel="stylesheet" href="Shared/css/hbg.css?v=<?= @filemtime(__DIR__.'/Shared/css/hbg.css') ?>"><script src="Shared/js/hbg.js?v=<?= @filemtime(__DIR__.'/Shared/js/hbg.js') ?>" defer></script>
<link rel="stylesheet" href="Shared/css/fx.css?v=<?= @filemtime(__DIR__."/Shared/css/fx.css") ?>"><script src="Shared/js/fx.js?v=<?= @filemtime(__DIR__."/Shared/js/fx.js") ?>" defer></script>
<link rel="stylesheet" href="Shared/css/dash.css?v=<?= @filemtime(__DIR__."/Shared/css/dash.css") ?>">
<link rel="stylesheet" href="Shared/css/claude.css?v=<?= @filemtime(__DIR__."/Shared/css/claude.css") ?>"><link rel="stylesheet" href="Shared/css/motion.css?v=41<?= @filemtime(__DIR__.'/Shared/css/motion.css') ?>"><script src="Shared/js/motion.js?v=41<?= @filemtime(__DIR__.'/Shared/js/motion.js') ?>" defer></script><link rel="stylesheet" href="Shared/css/extras.css?v=<?= @filemtime(__DIR__.'/Shared/css/extras.css') ?>"><script src="Shared/js/extras.js?v=<?= @filemtime(__DIR__.'/Shared/js/extras.js') ?>" defer></script>
</head>
<body class="hub">
<?php readfile(__DIR__.'/Shared/icons.svg'); ?>

<header class="hubbar">
  <a class="brand" href="index.php?home=1"><span class="logo"></span><span>Media Hub</span></a>
  <a class="ibtn sidenav here" href="index.php?home=1" aria-current="page"><svg class="ic"><use href="#i-layout-grid"/></svg><span class="lblset">Hub</span></a>
  <a class="ibtn sidenav" href="Video/" title="Video library" aria-label="Video" data-nav><svg class="ic"><use href="#i-film"/></svg><span class="lblset">Video</span></a>
  <a class="ibtn sidenav" href="Manga/" title="Manga library" aria-label="Manga" data-nav><svg class="ic"><use href="#i-book-open"/></svg><span class="lblset">Manga</span></a>
  <span class="navsep sidenav" aria-hidden="true"></span>
  <span class="grow"></span>
  <a class="ibtn" href="settings.php#dictionary" title="Name dictionary" aria-label="Dictionary"><svg class="ic"><use href="#i-book-open"/></svg><span class="lblset">Dictionary</span></a>
  <a class="ibtn ownonly" href="bin.php" data-nav title="Recycle bin (Alt+3)" aria-label="Recycle bin"><svg class="ic"><use href="#i-trash-2"/></svg><span class="lblset">Recycle bin</span></a>
  <a class="ibtn" id="acctMe" href="settings.php#profile" title="Your profile" aria-label="Profile"><svg class="ic"><use href="#i-user"/></svg><span class="lblset">Profile</span></a>
  <a class="ibtn" href="settings.php" title="Settings (Alt+,)" aria-label="Settings"><svg class="ic"><use href="#i-settings"/></svg><span class="lblset">Settings</span></a>
</header>

<main class="hubmain">
  <section class="hero">
    <div class="hero-text">
      <p class="eyebrow" id="greet">Welcome back</p>
      <h1>What’s up next?</h1>
      <p class="lead">Pick up where you left off, or open one of your libraries. Switch sections from any page with <b>Hub · Video · Manga</b><span class="keyhint">, or press <span class="kbd">Alt</span> + <span class="kbd">1</span> / <span class="kbd">2</span></span>.</p>
    </div>
  </section>

  <section class="worlds">
    <article class="world video" id="wVideo">
      <a class="wmain" href="Video/" data-go="video">
        <span class="wicon"><svg class="ic"><use href="#i-film"/></svg></span>
        <span class="wtitle">Video<small id="vStat">Your videos, favourites &amp; episodes</small></span>
        <span class="warrow"><svg class="ic"><use href="#i-chevron-right"/></svg></span>
      </a>
      <p class="wdesc">Preview episodes, resume where you stopped, and keep tags in step with your folders.</p>
      <div class="wcards"><div class="dcard" id="dWatch"></div><div class="dcard" id="dLib"></div></div>
    </article>
    <article class="world manga" id="wManga">
      <a class="wmain" href="Manga/" data-go="manga">
        <span class="wicon"><svg class="ic"><use href="#i-book-open"/></svg></span>
        <span class="wtitle">Manga<small id="mStat">Your series, favourites &amp; chapters</small></span>
        <span class="warrow"><svg class="ic"><use href="#i-chevron-right"/></svg></span>
      </a>
      <p class="wdesc">Covers for every folder, auto-scroll and auto-next, with tags from folder names.</p>
      <div class="wcards"><div class="dcard" id="dRead"></div><div class="dcard" id="dManga"></div></div>
    </article>
  </section>

  <section class="statrow" id="chips"></section>
</main>

<script>
(function () {
  var $ = function (id) { return document.getElementById(id); }, H = window.Hub;
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]; }); };
  var num = function (n) { return Number(n).toLocaleString(); };

  /* greeting */
  var hr = new Date().getHours();
  $('greet').textContent = (hr < 5 ? 'Still up?' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening') + ' · ' + new Date().toLocaleDateString(undefined, {weekday: 'long', day: 'numeric', month: 'long'});

  /* where the two big cards lead: the last place you were in that section */
  document.querySelectorAll('[data-go]').forEach(function (a) { a.href = H.target(a.dataset.go); });

  /* live info (every call is optional: if one fails, that part simply stays hidden) */
  function get(u) { return fetch(u, {cache: 'no-store'}).then(function (r) { return r.json(); }); }
  function later(fn) { return new Promise(function (res) { setTimeout(function () { res(fn()); }, 150); }); }   // the numbers are asked for a moment after the page is drawn
  var chips = [], mBase = '', mTot = '';   // the status chips (free space, bin, ffmpeg, GD, ZIP): a normal still row, nothing scrolls here
  function paintM() { $('mStat').textContent = [mBase, mTot].filter(Boolean).join(' · '); }
  function sz(b) { return b >= 1e12 ? (b / 1e12).toFixed(2) + ' TB' : b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.round(b / 1e6) + ' MB'; }
  var totTry = 0;
  function loadTotals() { get('Manga/api/totals.php').then(function (t) {
    if (t && t.pending && totTry++ < 4) return setTimeout(loadTotals, 8000);   // first count of a big library runs in the background: ask again in a moment
    if (!t || t.chapters == null) return; mTot = (t.approx ? '≥ ' : '') + num(t.chapters) + ' chapters · ' + sz(t.bytes); paintM(); if (window.__paintLib) window.__paintLib(t); }).catch(function () {}); }
  setTimeout(loadTotals, 700);
  later(function () { return get('Shared/status.php'); }).then(function (s) {
    if (s.video && s.video.count != null) $('vStat').textContent = num(s.video.count) + ' videos' + (s.video.favs ? ' · ' + num(s.video.favs) + ' favourites' : '');
    if (s.manga && s.manga.folders != null) { mBase = num(s.manga.folders) + ' categories' + (s.manga.favs ? ' · ' + num(s.manga.favs) + ' favourites' : ''); paintM(); }
    var gb = function (b) { return b >= 1e12 ? (b / 1e12).toFixed(1) + ' TB' : Math.round(b / 1e9) + ' GB'; };
    if (s.disk && s.disk.free) chips.push('<span class="chip">Free space <b>' + gb(s.disk.free) + '</b></span>');
    if (s.bin) { var bn = (s.bin.videos || 0) + (s.bin.manga || 0) + (s.bin.trash || 0); if (bn) chips.push('<a class="chip" href="bin.php" data-nav>Recycle bin <b>' + num(bn) + '</b></a>'); }
    var dot = function (v) { return '<i class="' + (v === true ? 'ok' : v === false ? 'no' : 'unk') + '"></i>'; };
    if (s.ffmpeg !== undefined) chips.push('<span class="chip">' + dot(s.ffmpeg) + 'ffmpeg</span>');
    if (s.ext) chips.push('<span class="chip">' + dot(s.ext.cwebp || s.ext.gd) + (s.ext.cwebp ? 'Covers (cwebp)' : s.ext.gd ? 'Covers (GD)' : 'Covers') + '</span><span class="chip">' + dot(s.ext.zip) + 'ZIP</span>');
    $('chips').innerHTML = chips.join('');   // (nothing scrolls on this page any more)
  }).catch(function () {});
  /* dashboard: watch time, most watched, what the library is made of, manga activity */
  var dur = function (s) { s = Math.round(s); if (s < 60) return s + ' s'; var h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? h + ' h ' + (m < 10 ? '0' : '') + m + ' m' : m + ' min'; };
  var big = function (s) { return s >= 3600 * 100 ? Math.round(s / 3600) + ' h' : dur(s); };
  var bytes = function (b) { return b >= 1e12 ? (b / 1e12).toFixed(2) + ' TB' : b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.round(b / 1e6) + ' MB'; };
  var stat = function (n, l) { return '<div class="dstat"><b>' + n + '</b><span>' + l + '</span></div>'; };
  var bars = function (rows, key, fmt, label, floor) {   // the little bar chart of the last 14 days (the same look for watching and reading)
    var mx = Math.max.apply(null, rows.map(function (c) { return c[key] || 0; }).concat([floor]));
    return '<div class="dchart" role="img" aria-label="' + label + '">' + rows.map(function (c) { var v = c[key] || 0, h = v ? Math.max(6, Math.round(v / mx * 100)) : 2; return '<span class="dbar' + (v ? '' : ' z') + '" title="' + esc(c.d + ': ' + (v ? fmt(v) : 'nothing')) + '"><i style="height:' + h + '%"></i><em>' + esc(c.w.charAt(0)) + '</em></span>'; }).join('') + '</div>';
  };
  var days = function (n) { return n + (n === 1 ? ' day' : ' days'); }, chs = function (n) { return n + (n === 1 ? ' chapter' : ' chapters'); };
  var lib = {};   // manga library numbers: the folder counts come with the stats, the chapter count + size from totals.php (they arrive later)
  function paintLib() {
    if (lib.folders == null) return;
    $('dManga').innerHTML = '<h3>Manga library</h3><div class="dstats">' + stat(num(lib.folders), 'categories') + stat(lib.chapters != null ? (lib.approx ? '≥ ' : '') + num(lib.chapters) : '-', 'chapters') + stat(lib.bytes != null ? bytes(lib.bytes) : '-', 'on disk') + stat(num(lib.favs || 0), 'favourites') + '</div>';
  }
  window.__paintLib = function (t) { lib.chapters = t.chapters; lib.bytes = t.bytes; lib.approx = !!t.approx; paintLib(); };
  later(function () { return get('Shared/api/stats.php'); }).then(function (s) {
    var w = s.watch || {}, v = s.video || {}, m = s.manga || {};
    if (w.chart) {   /* Video: watching chart + library */
      $('dWatch').innerHTML = '<h3>Watching</h3><div class="dstats">' + stat(dur(w.today), 'today') + stat(dur(w.week), 'this week') + stat(dur(w.month), 'last 30 days') + stat(days(w.streak), 'streak') + '</div>'
        + bars(w.chart, 'vs', dur, 'Watch time of the last 14 days', 600)
        + '<p class="dnote">' + (w.all ? 'Total since ' + esc(w.since) + ': <b>' + big(w.all) + '</b>' + (w.best && w.best.s ? ' · best day <b>' + dur(w.best.s) + '</b> (' + esc(w.best.d) + ')' : '') : 'Watch time is counted from now on: play a video and it shows up here.') + '</p>';
    }
    if (v.count != null) {
      var rs = v.res || {}, seg = [['4K', '#6f9bf5'], ['1080p', '#7d93c4'], ['720p', '#858d9c'], ['SD', '#646a75'], ['unread', 'rgba(255,255,255,.16)']];
      $('dLib').innerHTML = '<h3>Video library</h3><div class="dstats">' + stat(num(v.count), 'videos') + stat(v.dur ? big(v.dur) : '-', 'of video') + stat(bytes(v.bytes || 0), 'on disk') + stat(v.to_continue != null ? num(v.to_continue) : '-', 'to continue') + '</div>'
        + '<div class="dsplit" title="Resolution">' + seg.map(function (g) { return (rs[g[0]] ? '<i style="flex:' + rs[g[0]] + ';background:' + g[1] + '" title="' + g[0] + ': ' + rs[g[0]] + '"></i>' : ''); }).join('') + '</div>'
        + '<p class="dnote">' + seg.filter(function (g) { return rs[g[0]]; }).map(function (g) { return '<span class="dl"><i style="background:' + g[1] + '"></i>' + (g[0] === 'unread' ? 'not read yet' : g[0]) + ' ' + num(rs[g[0]]) + '</span>'; }).join('') + '</p>'
        + '<p class="dnote">' + Object.keys(v.ext || {}).map(function (e) { return '<span class="dl">.' + esc(e) + ' ' + num(v.ext[e]) + '</span>'; }).join('') + (v.favs ? '<span class="dl">♥ ' + num(v.favs) + ' favourites</span>' : '') + '</p>';
    }
    if (w.chart && m.folders != null) {   /* Manga: reading chart + library */
      $('dRead').innerHTML = '<h3>Reading</h3><div class="dstats">' + stat(num(m.chapters_today || 0), 'chapters today') + stat(num(m.chapters_week || 0), 'this week') + stat(num(m.chapters_month || 0), 'last 30 days') + stat(days(m.streak || 0), 'streak') + '</div>'
        + bars(w.chart, 'mc', chs, 'Chapters read in the last 14 days', 3)
        + '<p class="dnote">' + (m.chapters_all ? 'Total: <b>' + num(m.chapters_all) + ' chapters</b>' + (m.best && m.best.n ? ' · best day <b>' + chs(m.best.n) + '</b> (' + esc(m.best.d) + ')' : '') : 'Reading is counted from now on: open a chapter and it shows up here.') + '</p>';
    }
    if (m.folders != null) { lib.folders = m.folders; lib.favs = m.favs; paintLib(); }
  }).catch(function () {});
})();
</script>
</body>
</html>
