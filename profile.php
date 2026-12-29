<?php require_once __DIR__.'/Shared/authlib.php'; au_gate_page(); ?>
<?php // Profiles: picture, name, about me, numbers, people. API: Shared/api/profile.php, page logic: Shared/js/profile.js
$pv = max(bundle_mtime(__DIR__.'/Shared/css/hub', 'css'), bundle_mtime(__DIR__.'/Shared/js/hub', 'js'), @filemtime(__DIR__.'/Shared/js/profile.js'), @filemtime(__DIR__.'/Shared/css/profile.css')); ?>
<?php if (empty($_GET['u']) && empty($_GET['embed'])) { header('Location: settings.php#profile'); exit; } ?>
<!DOCTYPE html>
<html lang="en" class="fx hubpage">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#191919">
<title>Profile - Media Hub</title>
<?php au_head(); ?>
<script src="Shared/js/hub.php?v=<?= $pv ?>"></script>
<script src="Shared/js/nozoom.js?v=<?= @filemtime(__DIR__.'/Shared/js/nozoom.js') ?>"></script>
<link rel="stylesheet" href="Shared/css/hub.php?v=<?= $pv ?>">
<link rel="stylesheet" href="Shared/css/profile.css?v=<?= $pv ?>">
<link rel="stylesheet" href="Shared/css/claude.css?v=<?= @filemtime(__DIR__."/Shared/css/claude.css") ?>"><link rel="stylesheet" href="Shared/css/motion.css?v=41<?= @filemtime(__DIR__.'/Shared/css/motion.css') ?>"><script src="Shared/js/motion.js?v=41<?= @filemtime(__DIR__.'/Shared/js/motion.js') ?>" defer></script><link rel="stylesheet" href="Shared/css/extras.css?v=<?= @filemtime(__DIR__.'/Shared/css/extras.css') ?>"><script src="Shared/js/extras.js?v=<?= @filemtime(__DIR__.'/Shared/js/extras.js') ?>" defer></script>
</head>
<body class="hub profilepage">
<?php readfile(__DIR__.'/Shared/icons.svg'); ?>
<header class="hubbar">
  <a class="ibtn back" id="back" href="index.php?home=1" aria-label="Back"><svg class="ic"><use href="#i-arrow-left"/></svg><span>Back</span></a>
  <a class="brand" href="index.php?home=1"><span class="logo"></span><span>Profile</span></a>
  <span class="grow"></span>
  <a class="ibtn" href="index.php?home=1" title="Hub" aria-label="Hub"><svg class="ic"><use href="#i-layout-grid"/></svg><span class="lblset">Hub</span></a>
</header>
<main class="pfwrap"><div id="pf">Loading…</div></main>
<script src="Shared/js/profile.js?v=<?= $pv ?>"></script>
</body>
</html>
