<?php require_once __DIR__.'/Shared/authlib.php'; au_gate_page(); ?>
<?php // The hub's recycle bin: everything Video and Manga "deleted" is waiting here until you restore it or erase it. UI: Shared/js/binpanel.js, data: Shared/bin.php
$bv = max(bundle_mtime(__DIR__.'/Shared/css/hub', 'css'), bundle_mtime(__DIR__.'/Shared/js/hub', 'js'), @filemtime(__DIR__.'/Shared/js/binpanel.js')); ?>
<!DOCTYPE html>
<html lang="en" class="fx hubpage">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#191919">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<title>Recycle bin - Media Hub</title>
<?php au_head(); ?>
<script src="Shared/js/hub.php?v=<?= $bv ?>"></script>
<script src="Shared/js/binpanel.js?v=<?= $bv ?>"></script>
<script src="Shared/js/nozoom.js?v=<?= @filemtime(__DIR__.'/Shared/js/nozoom.js') ?>"></script>
<link rel="stylesheet" href="Shared/css/hub.php?v=<?= $bv ?>">
<link rel="stylesheet" href="Shared/css/claude.css?v=<?= @filemtime(__DIR__."/Shared/css/claude.css") ?>"><link rel="stylesheet" href="Shared/css/motion.css?v=41<?= @filemtime(__DIR__.'/Shared/css/motion.css') ?>"><script src="Shared/js/motion.js?v=41<?= @filemtime(__DIR__.'/Shared/js/motion.js') ?>" defer></script><link rel="stylesheet" href="Shared/css/extras.css?v=<?= @filemtime(__DIR__.'/Shared/css/extras.css') ?>"><script src="Shared/js/extras.js?v=<?= @filemtime(__DIR__.'/Shared/js/extras.js') ?>" defer></script>
</head>
<body class="hub binpage">
<?php readfile(__DIR__.'/Shared/icons.svg'); ?>

<header class="hubbar">
  <a class="ibtn back" id="back" href="index.php?home=1" aria-label="Back"><svg class="ic"><use href="#i-arrow-left"/></svg><span>Back</span></a>
  <a class="brand" href="index.php?home=1"><span class="logo"></span><span>Recycle bin</span></a>
  <span class="grow"></span>
  <a class="ibtn" href="index.php?home=1" title="Hub (Alt+0)" aria-label="Hub"><svg class="ic"><use href="#i-layout-grid"/></svg><span class="lblset">Hub</span></a>
</header>

<main class="binwrap">
  <div class="binhead">
    <h1>Recycle bin</h1>
    <p class="sub">Nothing you delete in Video or Manga is erased right away: it is moved here. Put an item back exactly where it came from, or erase it for good. Tick several items to act on all of them.</p>
  </div>
  <div id="binapp"></div>
</main>

<div class="toast" id="toast" hidden></div>

<script>
(function () {
  'use strict';
  var KEYS = ['videos', 'manga', 'trash'];
  function parse() {   // #section/path  (also ?section=, used by older links)
    var h = decodeURIComponent(location.hash.slice(1)), s = h.split('/')[0], m = /[?&]section=(\w+)/.exec(location.search);
    if (KEYS.indexOf(s) < 0) { s = m && KEYS.indexOf(m[1]) >= 0 ? m[1] : 'videos'; return [s, '']; }
    return [s, h.split('/').slice(1).join('/')];
  }
  var here = '', v = BinPanel.mount(document.getElementById('binapp'), {onload: function (st) {
    here = st.sec + (st.path ? '/' + st.path : '');
    if (decodeURIComponent(location.hash.slice(1)) !== here) history.replaceState(null, '', location.pathname + '#' + here);
  }});
  var p = parse(); v.go(p[0], p[1]);
  addEventListener('hashchange', function () { var q = parse(); if (q[0] + (q[1] ? '/' + q[1] : '') !== here) v.go(q[0], q[1]); });
  document.getElementById('back').onclick = function (e) { if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1 && !/bin\.php/.test(document.referrer)) { e.preventDefault(); history.back(); } };
})();
</script>
</body>
</html>
