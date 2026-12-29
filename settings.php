<?php require_once __DIR__.'/Shared/authlib.php'; au_gate_page(); ?>
<?php // Settings for the whole hub. Stored in this browser (localStorage); the look and the player / reader settings are also kept the same on your other devices (Shared/js/sync.js -> Shared/api/sync.php, switch: Sync).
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
<title>Settings - Media Hub</title>
<?php au_head(); ?>
<script src="Shared/js/hub.php?v=<?= $hv ?>"></script>
<script src="Shared/js/nozoom.js?v=<?= @filemtime(__DIR__.'/Shared/js/nozoom.js') ?>"></script>
<script src="Shared/js/settings_sec.php?v=<?= bundle_mtime(__DIR__.'/Shared/js/settings_sec', 'js') ?>"></script>
<script src="Shared/js/sync.js?v=<?= @filemtime(__DIR__."/Shared/js/sync.js") ?>"></script>
<link rel="stylesheet" href="Shared/css/hub.php?v=<?= $hv ?>">
<link rel="stylesheet" href="Shared/css/fx.css?v=<?= @filemtime(__DIR__."/Shared/css/fx.css") ?>"><script src="Shared/js/fx.js?v=<?= @filemtime(__DIR__."/Shared/js/fx.js") ?>" defer></script>
<link rel="stylesheet" href="Shared/css/claude.css?v=<?= @filemtime(__DIR__."/Shared/css/claude.css") ?>"><link rel="stylesheet" href="Shared/css/motion.css?v=41<?= @filemtime(__DIR__.'/Shared/css/motion.css') ?>"><script src="Shared/js/motion.js?v=41<?= @filemtime(__DIR__.'/Shared/js/motion.js') ?>" defer></script><link rel="stylesheet" href="Shared/css/extras.css?v=<?= @filemtime(__DIR__.'/Shared/css/extras.css') ?>"><script src="Shared/js/extras.js?v=<?= @filemtime(__DIR__.'/Shared/js/extras.js') ?>" defer></script>
</head>
<body class="hub settings">
<?php readfile(__DIR__.'/Shared/icons.svg'); ?>
<header class="hubbar">
  <a class="ibtn back" id="back" href="index.php?home=1" aria-label="Back"><svg class="ic"><use href="#i-arrow-left"/></svg><span>Back</span></a>
  <a class="brand" href="index.php?home=1"><span class="logo"></span><span>Settings</span></a>
  <span class="grow"></span>
  <a class="ibtn" href="index.php?home=1" title="Hub (Alt+0)"><svg class="ic"><use href="#i-layout-grid"/></svg><span class="lblset">Hub</span></a>
</header>
<div class="setwrap">
  <nav class="settabs" id="tabs" aria-label="Settings sections"></nav>
  <main id="panes"></main>
</div>
<div class="toast" id="toast" hidden></div>

<link rel="stylesheet" href="Shared/css/profile.css?v=<?= @filemtime(__DIR__.'/Shared/css/profile.css') ?>"><script src="Shared/js/profile.js?v=<?= @filemtime(__DIR__.'/Shared/js/profile.js') ?>"></script>
<script src="Shared/js/settings_page.php?v=<?= bundle_mtime(__DIR__.'/Shared/js/settings_page', 'js') ?>"></script>
</body>
</html>
