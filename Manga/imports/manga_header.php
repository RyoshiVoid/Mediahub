<?php // manga/imports/manga_header.php
require_once __DIR__.'/../../Shared/bundle.php';
$mv = max(bundle_mtime(__DIR__.'/../script', 'js'), filemtime(__DIR__.'/../home.css'), filemtime(__DIR__.'/../style.css'), bundle_mtime(__DIR__.'/../../Shared/css/hub', 'css'), bundle_mtime(__DIR__.'/../../Shared/js/hub', 'js')); ?>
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
    <script src="../Shared/js/nozoom.js?v=<?= @filemtime(__DIR__.'/../../Shared/js/nozoom.js') ?>"></script>
    <script>try{if(localStorage.hubfx==='0')document.documentElement.classList.add('nofx')}catch(e){}</script>
    <title>Manga</title>
    <link rel="stylesheet" href="../Shared/css/reset.css?v=<?= @filemtime(__DIR__.'/../../Shared/css/reset.css') ?>">
    <link rel="stylesheet" href="../Shared/css/variables.css?v=<?= @filemtime(__DIR__.'/../../Shared/css/variables.css') ?>">
    <link rel="stylesheet" href="../Shared/css/common.css?v=<?= @filemtime(__DIR__.'/../../Shared/css/common.css') ?>">
    <link rel="stylesheet" href="style.css?v=<?= $mv ?>">
    <link rel="stylesheet" href="home.css?v=<?= $mv ?>">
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
    <link rel="stylesheet" href="../Shared/css/claude.css?v=<?= @filemtime(__DIR__.'/../../Shared/css/claude.css') ?>"><link rel="stylesheet" href="../Shared/css/motion.css?v=41<?= @filemtime(__DIR__.'/../../Shared/css/motion.css') ?>"><script src="../Shared/js/motion.js?v=41<?= @filemtime(__DIR__.'/../../Shared/js/motion.js') ?>" defer></script><link rel="stylesheet" href="../Shared/css/extras.css?v=<?= @filemtime(__DIR__.'/../../Shared/css/extras.css') ?>"><script src="../Shared/js/extras.js?v=<?= @filemtime(__DIR__.'/../../Shared/js/extras.js') ?>" defer></script>
    <script src="../Shared/js/tagtypes.js?v=<?= @filemtime(__DIR__.'/../../Shared/js/tagtypes.js') ?>"></script>
<link rel="stylesheet" href="../Shared/css/smooth.css?v=<?= @filemtime(__DIR__."/../../Shared/css/smooth.css") ?>"><script src="../Shared/js/smooth.js?v=<?= @filemtime(__DIR__."/../../Shared/js/smooth.js") ?>"></script><script src="../Shared/js/dlguard.js?v=<?= @filemtime(__DIR__."/../../Shared/js/dlguard.js") ?>" defer></script>
<?php require_once __DIR__."/../../Shared/uploaders.php"; ?><script>window.HUB_OWNER=<?= json_encode(up_owner(), JSON_HEX_TAG) ?>;window.HUB_USERS=<?= json_encode(up_users(), JSON_HEX_TAG) ?>;window.MUP=<?= json_encode((object)up_map("manga"), JSON_HEX_TAG) ?></script>
<link rel="stylesheet" href="../Shared/css/filterbar.css?v=<?= @filemtime(__DIR__."/../../Shared/css/filterbar.css") ?>"><script src="../Shared/js/filterbar.js?v=<?= @filemtime(__DIR__."/../../Shared/js/filterbar.js") ?>"></script>
</head>
