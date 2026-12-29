<?php require_once __DIR__.'/../Shared/authlib.php'; au_gate_page(); ?>
<?php $v = max(@filemtime(__DIR__.'/../Shared/js/tagtypes.js'), bundle_mtime(__DIR__.'/app', 'js'), bundle_mtime(__DIR__.'/style', 'css'), bundle_mtime(__DIR__.'/../Shared/css/hub', 'css'), bundle_mtime(__DIR__.'/../Shared/js/hub', 'js')); ?>
<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="theme-color" content="#191919">
<title>Videos</title>
<?php au_head(); ?>
<script src="../Shared/js/hub.php?v=<?= $v ?>"></script><script src="../Shared/js/binpanel.js?v=<?= filemtime(__DIR__ . "/../Shared/js/binpanel.js") ?>"></script>
<script>var r=document.documentElement;r.classList.add('fx');try{r.dataset.theme=localStorage.vt||'dark';if(localStorage.hubfx==='0')r.classList.add('nofx')}catch(e){r.dataset.theme='dark'}</script>
<script src="../Shared/js/nozoom.js?v=<?= @filemtime(__DIR__.'/../Shared/js/nozoom.js') ?>"></script>
<script src="../Shared/js/tagtypes.js?v=<?= @filemtime(__DIR__."/../Shared/js/tagtypes.js") ?>"></script>
<link rel="stylesheet" href="../Shared/css/perf.css?v=<?= @filemtime(__DIR__."/../Shared/css/perf.css") ?>">
<script src="../Shared/js/cardcull.js?v=<?= @filemtime(__DIR__."/../Shared/js/cardcull.js") ?>"></script>
<link rel="stylesheet" href="../Shared/css/keysheet.css?v=<?= @filemtime(__DIR__."/../Shared/css/keysheet.css") ?>">
<script src="../Shared/js/keysheet.js?v=<?= @filemtime(__DIR__."/../Shared/js/keysheet.js") ?>"></script>
<script src="../Shared/js/jobs.js?v=<?= @filemtime(__DIR__."/../Shared/js/jobs.js") ?>"></script>
<link rel="stylesheet" href="../Shared/css/marksview.css?v=<?= @filemtime(__DIR__."/../Shared/css/marksview.css") ?>">
<script src="../Shared/js/marksview.js?v=<?= @filemtime(__DIR__."/../Shared/js/marksview.js") ?>"></script>
<link rel="stylesheet" href="../Shared/css/collections.css?v=<?= @filemtime(__DIR__."/../Shared/css/collections.css") ?>">
<script src="../Shared/js/collections.js?v=<?= @filemtime(__DIR__."/../Shared/js/collections.js") ?>"></script>
<script src="../Shared/js/sync.js?v=<?= @filemtime(__DIR__."/../Shared/js/sync.js") ?>"></script>
<link rel="stylesheet" href="style.php?v=<?= $v ?>">
<link rel="stylesheet" href="../Shared/css/hub.php?v=<?= $v ?>"><link rel="stylesheet" href="../Shared/css/hbg.css?v=<?= @filemtime(__DIR__.'/../Shared/css/hbg.css') ?>"><script src="../Shared/js/hbg.js?v=<?= @filemtime(__DIR__.'/../Shared/js/hbg.js') ?>" defer></script><link rel="stylesheet" href="../Shared/css/tagtypes.css?v=<?= @filemtime(__DIR__."/../Shared/css/tagtypes.css") ?>"><link rel="stylesheet" href="../Shared/css/tags.css?v=<?= @filemtime(__DIR__."/../Shared/css/tags.css") ?>">
<link rel="stylesheet" href="../Shared/css/fx.css?v=<?= @filemtime(__DIR__."/../Shared/css/fx.css") ?>"><script src="../Shared/js/fx.js?v=<?= @filemtime(__DIR__."/../Shared/js/fx.js") ?>" defer></script>
<link rel="stylesheet" href="../Shared/css/claude.css?v=<?= @filemtime(__DIR__."/../Shared/css/claude.css") ?>"><link rel="stylesheet" href="../Shared/css/motion.css?v=41<?= @filemtime(__DIR__.'/../Shared/css/motion.css') ?>"><script src="../Shared/js/motion.js?v=41<?= @filemtime(__DIR__.'/../Shared/js/motion.js') ?>" defer></script><link rel="stylesheet" href="../Shared/css/extras.css?v=<?= @filemtime(__DIR__.'/../Shared/css/extras.css') ?>"><script src="../Shared/js/extras.js?v=<?= @filemtime(__DIR__.'/../Shared/js/extras.js') ?>" defer></script>
<link rel="stylesheet" href="../Shared/css/smooth.css?v=<?= @filemtime(__DIR__."/../Shared/css/smooth.css") ?>"><script src="../Shared/js/smooth.js?v=<?= @filemtime(__DIR__."/../Shared/js/smooth.js") ?>"></script><script src="../Shared/js/dlguard.js?v=<?= @filemtime(__DIR__."/../Shared/js/dlguard.js") ?>" defer></script>
<link rel="stylesheet" href="../Shared/css/filterbar.css?v=<?= @filemtime(__DIR__."/../Shared/css/filterbar.css") ?>"><script src="../Shared/js/filterbar.js?v=<?= @filemtime(__DIR__."/../Shared/js/filterbar.js") ?>"></script>
<?php require_once __DIR__."/../Shared/uploaders.php"; ?><script>window.HUB_USERS=<?= json_encode(up_users(), JSON_HEX_TAG) ?></script>
</head><body>
<?php readfile(__DIR__.'/../Shared/icons.svg'); ?>
<header class="glass">
  <button id="home" aria-label="Video home" title="Video home: clears the search and filters"><svg class="ic"><use href="#i-house"/></svg></button>
  <div class="sw"><input id="q" type="search" placeholder="Search names or tags…  ( / )" title="Also try: tag:anime  size:>1gb  dur:>20m  res:1080  ext:mkv  fav:  -word  &quot;exact phrase&quot;   (press ? for the full list)" autocomplete="off" aria-label="Search videos"><div id="sug" class="glass" hidden></div></div>
  <span class="hright">
    <a href="../index.php?home=1" class="hubl" aria-label="Hub"><svg class="ic"><use href="#i-layout-grid"/></svg></a>
  </span>
</header>
<div id="stk">
<nav id="views" aria-label="Views"><button data-v="all" class="on">All</button><button data-v="fav"><svg class="ic"><use href="#i-heart"/></svg> Favorites</button><button data-v="resume"><svg class="ic"><use href="#i-play"/></svg> Continue</button><button data-v="recent"><svg class="ic"><use href="#i-history"/></svg> Recent</button><span class="vsep" aria-hidden="true"></span><button id="vbm" type="button" title="All your bookmarks with their notes"><svg class="ic"><use href="#i-bookmark"/></svg> Bookmarks</button><button id="vbin" data-binsection="videos" type="button" title="Deleted videos you can bring back (Alt+3)"><svg class="ic"><use href="#i-trash-2"/></svg> Recycle bin<i class="bcount"></i></button><span class="vgrow" aria-hidden="true"></span><?php if (acct_role() === 'owner'): ?><button id="upbtn" type="button" data-accept="video/*,.mkv,.ts"><svg class="ic"><use href="#i-upload"/></svg> <span>Upload</span></button><?php endif; ?><button id="selmode" type="button" aria-pressed="false" hidden title="Pick several videos or tags and act on them all at once (S)"><svg class="ic"><use href="#i-check"/></svg> <span>Select</span></button><button id="tagedit" type="button" aria-pressed="false" title="Edit mode: tap a video to edit it, tap a tag to rename or delete it. Select (appears next to Edit) picks several at once"><svg class="ic"><use href="#i-pencil"/></svg> <span>Edit</span></button><button id="vcant" type="button" class="vflt vbtn" aria-pressed="false" title="Show only the files this device cannot play" hidden>⚠ Can’t play here</button><label class="vflt"><select id="vlen" aria-label="Filter by length"><option value="0">Any length</option><option value="600">Over 10 min</option><option value="1800">Over 30 min</option><option value="3600">Over 1 hour</option></select></label><label class="vflt" hidden style="display:none"><select id="vres" aria-label="Filter by quality"><option value="0">Any quality</option><option value="720">HD 720p+</option><option value="1080">Full HD 1080p+</option><option value="2160">4K</option></select></label><label class="vsort" title="Sort"><svg class="ic"><use href="#i-sliders-horizontal"/></svg><select id="vsort" aria-label="Sort videos"><option value="">Favourites first</option><option value="folder">Folder order</option><option value="name">Name A–Z</option><option value="name-desc">Name Z–A</option><option value="new">Newest added</option><option value="old">Oldest added</option><option value="size">Largest first</option><option value="long">Longest first</option><option value="short">Shortest first</option><option value="res">Highest resolution</option></select></label></nav>
<nav id="fstat" hidden></nav>
<nav id="cols" hidden aria-label="Collections"></nav>
<nav id="tags"></nav>
<nav id="facets" hidden></nav>
</div>
<main id="grid" class="grid"></main>
<div id="sentinel"></div>

<section id="player" hidden><div class="pcol">
  <div id="stage">
    <div id="vw"><video id="v" playsinline webkit-playsinline preload="metadata"></video><img id="vposter" alt="" aria-hidden="true" draggable="false" hidden><div id="flash"></div></div>
    <div id="ui">
      <button id="close" class="glass" aria-label="Close"><svg class="ic"><use href="#i-x"/></svg></button><button id="backtop" class="glass" aria-label="Back to the previous page" title="Back (the previous page)"><svg class="ic"><use href="#i-arrow-left"/></svg></button>
      <div id="bar" class="glass">
        <div class="row"><span id="tc">0:00</span><div id="seekw"><input id="seek" type="range" min="0" max="1000" value="0"><i id="abmark"></i><div id="bmmarks"></div><div id="tip"><video id="tipv" muted playsinline preload="auto"></video><div id="tipimg"></div><span id="tipt">0:00</span></div></div><span id="td">0:00</span></div>
        <div class="row main">
          <div id="volg"><div id="vw2"><button id="mute" aria-label="Mute"><svg class="ic"><use href="#i-volume-2"/></svg></button><div id="vpop"><input id="vol" type="range" min="0" max="100" value="100"><span id="volp">100%</span></div></div></div>
          <div class="mid">
            <button id="prev" aria-label="Previous"><svg class="ic"><use href="#i-skip-back"/></svg></button>
            <button id="b5" aria-label="Back 5 seconds"><svg class="ic"><use href="#i-rotate-ccw"/></svg><small>5</small></button>
            <button id="pp" class="big" aria-label="Play/Pause"><svg class="ic"><use href="#i-play"/></svg></button>
            <button id="f5" aria-label="Forward 5 seconds"><svg class="ic"><use href="#i-rotate-cw"/></svg><small>5</small></button>
            <button id="next" aria-label="Next"><svg class="ic"><use href="#i-skip-forward"/></svg></button>
          </div>
          <div class="rt"><button id="lockb" type="button" aria-label="Lock the controls" aria-pressed="false" title="Lock the controls: nothing reacts to touch or keys until you hold the unlock button (Shift+L)"><svg class="ic"><use href="#i-lock"/></svg></button><button id="wide" aria-label="Large player" title="Large player (T)"><svg class="ic"><use href="#i-monitor"/></svg></button><button id="gear" aria-label="Player settings" aria-haspopup="dialog" aria-expanded="false" title="Settings"><svg class="ic"><use href="#i-settings"/></svg></button><button id="fs" aria-label="Fullscreen"><svg class="ic"><use href="#i-maximize"/></svg></button></div>
        </div>
      </div>
    </div>
    <div id="lockov" hidden aria-label="Controls are locked"><span class="lh">Hold to unlock · Shift+L</span><button id="unlockb" type="button" aria-label="Hold to unlock"><svg class="ring" viewBox="0 0 54 54"><circle cx="27" cy="27" r="25"/></svg><svg class="ic"><use href="#i-lock"/></svg></button></div>
    <div id="pset" role="dialog" aria-label="Player settings" hidden>
      <div class="psh"><b>Player settings</b><button id="psx" type="button" aria-label="Close">×</button></div>
      <div class="psr"><span>Speed</span><div class="pseg" id="spdseg"></div></div>
      <div class="psr"><span>Repeat</span><div class="pseg" id="repseg"><button data-r="0">Off</button><button data-r="1">All</button><button data-r="2">One</button></div></div>
      <div class="psr"><span>Shuffle</span><button id="shuf" class="pswt" role="switch" aria-checked="false"><i></i></button></div>
      <div class="psr"><span>Auto play next</span><button id="auto" class="pswt" role="switch" aria-checked="true"><i></i></button></div>
      <div class="psr" id="ccrow"><span>Subtitles</span><select id="ccsel" aria-label="Subtitles"></select><button type="button" id="ccadd" class="ccadd" title="Add a subtitle file (.srt .vtt .ass .ssa) from this device. You can also drop it on the video.">+ Add</button><button type="button" id="ccdel" class="ccadd ccdel" aria-label="Delete this subtitle" title="Delete this subtitle (only ones added here can be deleted)" hidden><svg class="ic"><use href="#i-trash-2"/></svg></button><input type="file" id="ccfile" accept=".srt,.vtt,.ass,.ssa,text/vtt,application/x-subrip" multiple hidden></div>
      <div class="psr" id="qrow"><span>Compression</span><div class="pseg" id="qseg"><button data-q="orig">Original</button><button data-q="lite">Light</button></div></div>
      <div class="psr" id="qinfo"><small id="qtxt"></small></div>
      <div class="psr" id="qbtns"><button id="qchk" type="button" class="pbtn" title="Measures how fast this device can read the video from the server and tells you why it may stutter">Check playback</button><button id="qmake" type="button" class="pbtn" hidden>Make a light copy</button></div>
    </div>
  </div>
  <div id="opts">
    <button id="favo" type="button" aria-pressed="false" title="Add to favourites"><svg class="ic"><use href="#i-heart"/></svg> <span id="favolab">Favourite</span></button><button id="bm" type="button" title="Bookmark this moment with a note (B)"><svg class="ic"><use href="#i-bookmark"/></svg> Bookmark <span id="bmn"></span></button><button id="rempos" type="button" role="switch" aria-checked="false" title="Continue where you stopped (also on your other devices)"><svg class="ic"><use href="#i-history"/></svg> Remember position</button>
    <button id="ab" type="button" title="Loop a section: click to set the start (A)"><svg class="ic"><use href="#i-repeat"/></svg> <span id="ablab">A–B loop</span></button>
    <button id="pip" hidden><svg class="ic"><use href="#i-picture-in-picture-2"/></svg> Picture in picture</button>
    <div id="bmp" hidden><div id="bmlist"></div></div>
  </div>
  <div id="vside"><aside id="eps" hidden><h3>Episodes <span id="epn"></span></h3><div id="epl"></div></aside><div id="vcomments" hidden></div></div>
  <div id="info">
    <div class="trow"><h2 id="title"></h2><div class="tact"><button id="favp" class="dl" aria-label="Favorite"><svg class="ic"><use href="#i-heart"/></svg></button><button id="ren" class="dl" aria-label="Edit"><svg class="ic"><use href="#i-pencil"/></svg></button><a id="dl" class="dl" aria-label="Download"><svg class="ic"><use href="#i-download"/></svg></a></div></div>
    <p id="vinfo"></p><p id="fst"></p><p id="warn"></p>
    <p id="vartist" hidden></p>
    <div class="vtagrow"><b class="vlab">Tags</b><div id="vtags"></div></div>
    <input id="newtag" list="taglist" placeholder="+ add tag, press Enter"><datalist id="taglist"></datalist><datalist id="artlist"></datalist>
    <h3>Related</h3><div id="rel" class="grid"></div>
  </div>
</div></section>
<div id="vimodal" class="hmodal" role="dialog" aria-modal="true" aria-labelledby="viT" hidden><div class="mbox glass">
    <h3 id="viT">Info</h3><p class="hint" id="visub"></p>
    <div id="vibody" class="ibody"></div>
    <div class="mrow"><button id="viclose" class="primary">Close</button></div>
</div></div>
<div id="rmodal" class="hmodal" role="dialog" aria-modal="true" aria-labelledby="rmT" hidden><div class="mbox glass">
  <h3 id="rmT">Edit video</h3>
  <label for="newname">Name</label>
  <input id="newname" type="text" autocomplete="off" spellcheck="false">
  <label for="eartist">Artist</label>
  <input id="eartist" type="text" autocomplete="off" spellcheck="false" maxlength="120" placeholder="Artist (optional, shown above the tags)">
  <label for="enewtag">Tags</label>
  <p class="hint">Tags with a folder icon come from the folder names or from an automatic type and are protected: rename the folder or change the type (Edit tags, ⚙ Types) to change them. Your own tags have an ×.</p>
  <div id="etags"></div>
  <input id="enewtag" list="taglist" placeholder="+ add a tag, press Enter" autocomplete="off">
  <label class="chk"><input type="checkbox" id="efav"> Favorite</label>
  <select id="estatus" aria-label="Favorite tag"></select>
  <details id="thsec"><summary>Change thumbnail</summary>
    <video id="thv" muted playsinline preload="auto"></video>
    <input id="thseek" type="range" min="0" max="1000" value="0" aria-label="Pick a frame">
    <div class="throw"><span id="thtime">0:00</span><button id="thuse" type="button">Use this frame</button></div>
    <p id="thmsg"></p>
  </details>
  <p id="renerr"></p>
  <div class="mrow"><button id="rendel" type="button" class="danger">Delete…</button><button id="rencancel">Cancel</button><button id="rensave" class="primary">Save</button></div>
</div></div>
<div id="smodal" class="hmodal" role="dialog" aria-modal="true" aria-labelledby="smT" hidden><div class="mbox glass">
  <h3 id="smT">Added to favorites ♥</h3><p class="hint" id="smsub">Add a label to it?</p>
  <div id="sopts"></div>
  <div class="mrow"><button id="scancel">Cancel</button></div>
</div></div>
<div id="dupmodal" class="hmodal" role="dialog" aria-modal="true" aria-labelledby="dupT" hidden><div class="mbox glass dupbox"><h3 id="dupT">Duplicate videos</h3><p id="dupsub" class="hint"></p><div id="duplist"></div><p id="duperr" class="kerr"></p><div class="mrow"><button id="dupclose" type="button" class="primary">Close</button></div></div></div>
<div id="dmodal" class="hmodal" role="alertdialog" aria-modal="true" aria-labelledby="dttl" hidden><div class="mbox glass">
  <h3 id="dttl">Delete this video?</h3>
  <p id="dname"></p>
  <p class="dnote">Nothing is erased. The file is <b>moved</b> to the Recycle bin and disappears from this site. Put it back from there and it returns to the same place with its tags and favourite.</p>
  <p id="derr"></p>
  <div class="mrow"><button id="dcancel">Cancel</button><button id="dyes" class="danger solid">Move to recycle bin</button></div>
</div></div>
<div id="tmodal" class="hmodal" role="dialog" aria-modal="true" aria-labelledby="tmT" hidden><div class="mbox glass">
  <h3 id="tmT">Edit tag</h3>
  <label for="tnm">New name</label>
  <input id="tnm" type="text" autocomplete="off" spellcheck="false">
  <label for="tkind">Type</label>
  <select id="tkind"><option id="tkauto" value="auto">Automatic</option></select>
  <p id="tinfo"></p>
  <label class="chk" id="tfolderrow"><input type="checkbox" id="tfolder" checked> Also rename the folder on disk</label>
  <p id="tpaths"></p>
  <p id="terr"></p>
  <div class="mrow"><button id="tdel" type="button" class="danger" title="Remove this tag from every video">Delete tag</button><button id="tcancel">Cancel</button><button id="tsave" class="primary">Rename</button></div>
</div></div>
<div id="qmodal" class="hmodal" role="alertdialog" aria-modal="true" aria-labelledby="qtitle" hidden><div class="mbox glass">
  <h3 id="qtitle"></h3>
  <p id="qname"></p>
  <p id="qtext" class="hint"></p>
  <label class="chk" id="qextra" hidden><input type="checkbox" id="qchk"> <span id="qchkt"></span></label>
  <div class="mrow"><button id="qno">Cancel</button><button id="qyes" class="primary"></button></div>
</div></div>

<div id="tagbar" role="toolbar" aria-label="Selected tags" hidden><span id="tagn" aria-live="polite">0 tags selected</span><button id="tagdel" type="button" class="danger">Delete tags</button><button id="tagclear" type="button">Clear</button></div>
<div id="selbar" role="toolbar" aria-label="Selected videos" hidden>
  <span id="seln" aria-live="polite">0 selected</span>
  <button id="selall" type="button" title="Every video that matches the search and filters (Ctrl+A)">Select all</button>
  <button id="selnone" type="button" title="Untick everything">Clear</button>
  <span class="grow"></span>
  <button id="buldl" type="button" title="Download everything selected"><svg class="ic"><use href="#i-download"/></svg> Download</button>
  <button id="bulfav" type="button"><svg class="ic"><use href="#i-heart"/></svg> Favourite</button>
  <button id="bulunfav" type="button"><svg class="ic"><use href="#i-heart"/></svg> Unfavourite</button>
  <button id="bultagadd" type="button"><svg class="ic"><use href="#i-pencil"/></svg> Tag</button>
  <button id="bultagdel" type="button"><svg class="ic"><use href="#i-eraser"/></svg> Untag</button>
  <button id="bulartist" type="button" title="Set one artist for all the selected videos"><svg class="ic"><use href="#i-palette"/></svg> Artist</button>
  <button id="bulrename" type="button"><svg class="ic"><use href="#i-copy"/></svg> Rename</button>
  <button id="buldel" type="button" class="danger"><svg class="ic"><use href="#i-trash-2"/></svg> Delete</button>
  <button id="selx" type="button" title="Done (Esc)" aria-label="Leave selection"><svg class="ic"><use href="#i-x"/></svg></button>
</div>

<div id="bulmodal" class="hmodal" role="dialog" aria-modal="true" aria-labelledby="bulttl" hidden><div class="mbox">
  <h3 id="bulttl">Add a tag</h3>
  <p id="bulsub" class="hint"></p>
  <input id="bulin" type="text" list="taglist" placeholder="tag name" autocomplete="off" spellcheck="false">
  <p id="bulerr" class="berr"></p>
  <div class="mrow"><button id="bulno">Cancel</button><button id="bulyes" class="primary">Add to all</button></div>
</div></div>

<div id="bulkmodal" class="hmodal" role="dialog" aria-modal="true" aria-labelledby="bulkT" hidden><div class="mbox">
  <h3 id="bulkT">Rename everything you picked</h3>
  <p class="hint">Every picked video gets this name. A video whose own name contains an episode number keeps its number, so <b>Kaede - 07</b> becomes <b>New Name 7</b>.</p>
  <input id="bulrn" type="text" placeholder="New name" autocomplete="off" spellcheck="false">
  <p class="hint">The folder stays the same.</p>
  <p id="bulrerr" class="berr"></p>
  <div class="mrow"><button id="bulrno">Cancel</button><button id="bulryes" class="primary">Rename all</button></div>
</div></div><div id="toast" hidden></div>
<link rel="stylesheet" href="../Shared/css/comments.css?v=<?= @filemtime(__DIR__."/../Shared/css/comments.css") ?>"><script src="../Shared/js/comments.js?v=<?= @filemtime(__DIR__."/../Shared/js/comments.js") ?>"></script>
<script src="app.php?v=<?= $v ?>"></script>
<link rel="stylesheet" href="pplus.css?v=<?= @filemtime(__DIR__.'/pplus.css') ?>"><script src="pplus.js?v=<?= @filemtime(__DIR__.'/pplus.js') ?>"></script><script src="swipe.js?v=<?= @filemtime(__DIR__.'/swipe.js') ?>"></script><script src="cardx.js?v=<?= @filemtime(__DIR__.'/cardx.js') ?>"></script>
<link rel="stylesheet" href="segments.css?v=<?= @filemtime(__DIR__.'/segments.css') ?>"><script src="segments.js?v=<?= @filemtime(__DIR__.'/segments.js') ?>"></script>
<script src="stamps.js?v=<?= @filemtime(__DIR__.'/stamps.js') ?>"></script>
<script src="menu.js?v=<?= @filemtime(__DIR__.'/menu.js') ?>"></script>
<script src="conv.js?v=<?= @filemtime(__DIR__.'/conv.js') ?>"></script><script src="../Shared/js/surprise.js?v=<?= @filemtime(__DIR__.'/../Shared/js/surprise.js') ?>"></script><script src="../Shared/js/stickytags.js?v=<?= @filemtime(__DIR__.'/../Shared/js/stickytags.js') ?>"></script>
<script src="../Shared/js/upload.js?v=<?= @filemtime(__DIR__."/../Shared/js/upload.js") ?>"></script>
</body></html>
