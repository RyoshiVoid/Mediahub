<?php require_once __DIR__.'/Shared/authlib.php'; au_gate_page(); ?>
<?php // The name dictionary: franchises, characters, artists and their aliases. Engine: Shared/dict.php, API: Shared/api/dict.php, page logic: Shared/js/dictpage.php
$dv = max(bundle_mtime(__DIR__.'/Shared/css/hub', 'css'), bundle_mtime(__DIR__.'/Shared/js/hub', 'js'), bundle_mtime(__DIR__.'/Shared/js/dictpage', 'js'), @filemtime(__DIR__.'/Shared/css/dictpage.css')); ?>
<?php if (empty($_GET['embed'])) { header('Location: settings.php#dictionary'); exit; } ?>
<!DOCTYPE html>
<html lang="en" class="fx hubpage">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#191919">
<title>Dictionary - Media Hub</title>
<?php au_head(); ?>
<script src="Shared/js/hub.php?v=<?= $dv ?>"></script>
<script src="Shared/js/nozoom.js?v=<?= @filemtime(__DIR__.'/Shared/js/nozoom.js') ?>"></script>
<link rel="stylesheet" href="Shared/css/hub.php?v=<?= $dv ?>">
<link rel="stylesheet" href="Shared/css/dictpage.css?v=<?= $dv ?>">
<link rel="stylesheet" href="Shared/css/claude.css?v=<?= @filemtime(__DIR__."/Shared/css/claude.css") ?>"><link rel="stylesheet" href="Shared/css/motion.css?v=41<?= @filemtime(__DIR__.'/Shared/css/motion.css') ?>"><script src="Shared/js/motion.js?v=41<?= @filemtime(__DIR__.'/Shared/js/motion.js') ?>" defer></script><link rel="stylesheet" href="Shared/css/extras.css?v=<?= @filemtime(__DIR__.'/Shared/css/extras.css') ?>"><script src="Shared/js/extras.js?v=<?= @filemtime(__DIR__.'/Shared/js/extras.js') ?>" defer></script>
</head>
<body class="hub dictpage">
<?php readfile(__DIR__.'/Shared/icons.svg'); ?>

<header class="hubbar">
  <a class="ibtn back" id="back" href="index.php?home=1" aria-label="Back"><svg class="ic"><use href="#i-arrow-left"/></svg><span>Back</span></a>
  <a class="brand" href="index.php?home=1"><span class="logo"></span><span>Dictionary</span></a>
  <span class="grow"></span>
  <a class="ibtn" href="index.php?home=1" title="Hub" aria-label="Hub"><svg class="ic"><use href="#i-layout-grid"/></svg><span class="lblset">Hub</span></a>
</header>

<main class="dpwrap">
  <section class="dphero">
    <div class="dpheroTxt">
      <h1>Name dictionary</h1>
      <p class="sub">Teach the hub the categories, franchises, characters and artists you know. It tags matching videos and manga and sorts them into folders. If your folders already follow <b>category / franchise / character</b>, it learns those names by itself. A character like <b>Robin</b> can count only when its franchise is found too.</p>
      <p class="sub dproleNote" id="dproleNote"></p>
    </div>
    <div class="dpstats" id="dpstats" aria-live="polite"><div><b id="dstK">0</b><span>categories</span></div><div><b id="dstF">0</b><span>franchises</span></div><div><b id="dstC">0</b><span>characters</span></div><div><b id="dstA">0</b><span>artists</span></div><div><b id="dstT">0</b><span>tags</span></div></div>
  </section>

  <nav class="dptabs" id="dptabs" role="tablist" aria-label="Dictionary sections">
    <button type="button" role="tab" data-tab="names" class="on">Names</button>
    <button type="button" role="tab" data-tab="try">Try it</button>
    <button type="button" role="tab" data-tab="suggest">Suggestions<span class="dpbadge" id="dpsbadge" hidden></span></button>
    <button type="button" role="tab" data-tab="sort" class="ownonly">Sorting</button>
    <button type="button" role="tab" data-tab="find" class="ownonly">Find</button>
    <i class="ink" aria-hidden="true"></i>
  </nav>

  <div class="dppanels">
    <section class="dppanel on" id="p-names" role="tabpanel">
      <div class="dpbar" id="dpbar">
        <input id="dpq" type="search" placeholder="Search names and aliases…" autocomplete="off">
        <span class="owneronly"><button type="button" id="dpsel">Select</button><button type="button" id="dpunused">Unused</button><button type="button" id="dpmerge" hidden>Merge selected</button><button type="button" id="dpauto" hidden>Select auto-added</button><button type="button" id="dpdel" hidden>Delete selected</button><button type="button" id="dpaddk">+ Category</button><button type="button" id="dpaddf">+ Franchise</button><button type="button" id="dpadda">+ Artist</button><button type="button" id="dpaddt">+ Tag</button><button type="button" id="dpbulk">Paste / export</button></span>
      </div>
      <div class="dpbox dpoffers" id="dpoffers" hidden></div>
      <div id="dplist" aria-live="polite"></div>
    </section>

    <section class="dppanel" id="p-try" role="tabpanel" hidden>
      <div class="dpbox" id="dptest">
        <h2>Try it</h2>
        <p class="sub">Type a file name, or a path with folders, and see what the dictionary would do with it.</p>
        <div class="dprow"><input id="dptin" type="text" placeholder="Honkai Star Rail/Robin/clip 1080p.mp4  or  citlali-full-scenes-pastapaprika_1080p" autocomplete="off" spellcheck="false"><button type="button" id="dptgo" class="pri">Test</button></div>
        <div id="dptout" aria-live="polite"></div>
      </div>
    </section>

    <section class="dppanel" id="p-suggest" role="tabpanel" hidden>
      <div class="dpbox" id="dpsug"></div>
    </section>

    <section class="dppanel" id="p-find" role="tabpanel" hidden>
      <div class="dpbox"><h2>Find names</h2><p class="sub">Search your library for entries to add. Nothing is added until you choose it.</p>
        <div class="dprow"><button type="button" id="dpfind">Find in my library</button><button type="button" id="dpnames">Find between marks</button></div></div>
    </section>

    <section class="dppanel" id="p-sort" role="tabpanel" hidden>
      <div class="dpbox" id="dpprio">
        <h2>Where a file gets sorted</h2>
        <p class="sub">When a file matches several things, the folder comes from the first one in this list. If a category is known (r34, anime …) it is the top folder: Category / Franchise / Character. The artist is only a tag unless nothing else was found (or you tick “keep this artist together” on the artist).</p>
        <div id="dpprol"></div>
      </div>
      <div class="dpbox ownbox" id="dpsort">
        <h2>Sort files into folders</h2>
        <p class="sub">Moves videos or manga into the folder the dictionary points to (Category / Franchise / Character, or the artist; a manga without a dictionary category stays inside its own category). You see every move first, and nothing happens until you press Move. Each sort can be undone.</p>
        <div class="dpf"><label for="dssrc">Sort</label><select id="dssrc"><option value="video">Videos</option><option value="manga">Manga</option></select></div>
        <div class="dpf"><label for="dsin" id="dsinl">Sort the videos that are in this folder</label><div class="dprow"><input id="dsin" type="text" placeholder="empty = files lying loose at the top of the video library" autocomplete="off" spellcheck="false"><button type="button" id="dsset">Save</button></div></div>
        <div class="dprow"><button type="button" id="dsprev" class="pri">Preview</button></div>
        <div id="dsplan" aria-live="polite"></div>
        <h3 style="margin:18px 0 6px">Earlier sorts</h3><div id="dslog"></div>
      </div>
    </section>
  </div>
</main>

<div class="dpmask" id="dpmask" hidden><div class="dpmod" role="dialog" aria-modal="true" id="dpmod"></div></div>
<div class="toast" id="toast" hidden></div>
<script src="Shared/js/dictpage.php?v=<?= $dv ?>"></script>
</body>
</html>
