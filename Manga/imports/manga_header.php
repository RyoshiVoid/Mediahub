<?php // manga/imports/manga_header.php
require_once __DIR__.'/../../Shared/bundle.php';
$mv = max(bundle_mtime(__DIR__.'/../script', 'js'), bundle_mtime(__DIR__.'/../home', 'css'), filemtime(__DIR__.'/../style.css'), bundle_mtime(__DIR__.'/../../Shared/css/hub', 'css'), bundle_mtime(__DIR__.'/../../Shared/js/hub', 'js')); ?>
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <meta name="theme-color" content="#191919">
    <?php au_head(); ?>
    <script src="../Shared/js/hub.php?v=<?= $mv ?>"></script>
    <script src="../Shared/js/binpanel.js?v=<?= @filemtime(__DIR__.'/../../Shared/js/binpanel.js') ?>"></script>
    <script src="../Shared/js/ask.js?v=<?= @filemtime(__DIR__.'/../../Shared/js/ask.js') ?>"></script>
    <script src="../Shared/js/nozoom.js?v=<?= @filemtime(__DIR__.'/../../Shared/js/nozoom.js') ?>"></script>
    <script>try{if(localStorage.hubfx==='0')document.documentElement.classList.add('nofx')}catch(e){}</script>
    <title>Manga</title>
    <link rel="stylesheet" href="../Shared/css/reset.css?v=<?= @filemtime(__DIR__.'/../../Shared/css/reset.css') ?>">
    <link rel="stylesheet" href="../Shared/css/variables.css?v=<?= @filemtime(__DIR__.'/../../Shared/css/variables.css') ?>">
    <link rel="stylesheet" href="../Shared/css/common.css?v=<?= @filemtime(__DIR__.'/../../Shared/css/common.css') ?>">
    <link rel="stylesheet" href="style.css?v=<?= $mv ?>">
    <link rel="stylesheet" href="home.php?v=<?= $mv ?>">
    <link rel="stylesheet" href="../Shared/css/tags-base.css?v=<?= @filemtime(__DIR__.'/../../Shared/css/tags-base.css') ?>">
    <link rel="stylesheet" href="../Shared/css/info.css?v=<?= @filemtime(__DIR__.'/../../Shared/css/info.css') ?>">
    <link rel="stylesheet" href="../Shared/css/hub.php?v=<?= $mv ?>">
    <link rel="stylesheet" href="../Shared/css/hbg.css?v=<?= @filemtime(__DIR__.'/../../Shared/css/hbg.css') ?>"><script src="../Shared/js/hbg.js?v=<?= @filemtime(__DIR__.'/../../Shared/js/hbg.js') ?>" defer></script>
<link rel="stylesheet" href="../Shared/css/fx.css?v=<?= @filemtime(__DIR__."/../../Shared/css/fx.css") ?>"><script src="../Shared/js/fx.js?v=<?= @filemtime(__DIR__."/../../Shared/js/fx.js") ?>" defer></script>
    <link rel="stylesheet" href="../Shared/css/tagtypes.css?v=<?= @filemtime(__DIR__.'/../../Shared/css/tagtypes.css') ?>">
    <link rel="stylesheet" href="../Shared/css/perf.css?v=<?= @filemtime(__DIR__.'/../../Shared/css/perf.css') ?>">
    <script src="../Shared/js/cardcull.js?v=<?= @filemtime(__DIR__.'/../../Shared/js/cardcull.js') ?>"></script>
    <link rel="stylesheet" href="../Shared/css/keysheet.css?v=<?= @filemtime(__DIR__.'/../../Shared/css/keysheet.css') ?>">
    <script src="../Shared/js/keysheet.js?v=<?= @filemtime(__DIR__.'/../../Shared/js/keysheet.js') ?>"></script>
    <script src="../Shared/js/jobs.js?v=<?= @filemtime(__DIR__.'/../../Shared/js/jobs.js') ?>"></script>
    <link rel="stylesheet" href="../Shared/css/marksview.css?v=<?= @filemtime(__DIR__.'/../../Shared/css/marksview.css') ?>">
    <script src="../Shared/js/marksview.js?v=<?= @filemtime(__DIR__.'/../../Shared/js/marksview.js') ?>"></script>
    <link rel="stylesheet" href="../Shared/css/collections.css?v=<?= @filemtime(__DIR__.'/../../Shared/css/collections.css') ?>">
    <script src="../Shared/js/collections.js?v=<?= @filemtime(__DIR__.'/../../Shared/js/collections.js') ?>"></script>
    <script src="../Shared/js/sync.js?v=<?= @filemtime(__DIR__.'/../../Shared/js/sync.js') ?>"></script>
    <link rel="stylesheet" href="../Shared/css/tags.css?v=<?= @filemtime(__DIR__.'/../../Shared/css/tags.css') ?>">
    <link rel="stylesheet" href="../Shared/css/theme.php?v=<?= bundle_mtime(__DIR__.'/../../Shared/css/theme', 'css') ?>"><link rel="stylesheet" href="../Shared/css/motion.php?v=<?= bundle_mtime(__DIR__.'/../../Shared/css/motion', 'css') ?>"><script src="../Shared/js/motion.php?v=<?= bundle_mtime(__DIR__.'/../../Shared/js/motion', 'js') ?>" defer></script><link rel="stylesheet" href="../Shared/css/extras.css?v=30"><script src="../Shared/js/extras.js?v=30" defer></script>
    <script src="../Shared/js/tagtypes.php?v=<?= bundle_mtime(__DIR__.'/../../Shared/js/tagtypes', 'js') ?>"></script>
</head>
