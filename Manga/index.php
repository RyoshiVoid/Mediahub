<?php require_once __DIR__.'/../Shared/authlib.php'; au_gate_page(); ?>
<!DOCTYPE html>
<html lang="en" class="fx">
<?php include __DIR__ . '/imports/manga_header.php'; ?>
<body>
<?php readfile(__DIR__.'/../Shared/icons.svg'); ?>
<header class="mhead glass">
    <button id="homeBtn" aria-label="Manga home" title="Manga home: back to the top of the library"><svg class="ic"><use href="#i-house"/></svg></button>
    <div class="sw"><input id="msearch" type="search" placeholder="Search folders or tags…  ( / )" autocomplete="off" aria-label="Search manga"><div id="msug" class="glass" hidden></div></div>
    <span class="hright">
      <?php if (acct_role() === 'owner'): ?><button id="upbtn" type="button" data-accept=".cbz,.zip" title="Upload a .cbz or .zip"><svg class="ic"><use href="#i-upload"/></svg> <span>Upload</span></button><?php endif; ?><a href="../index.php?home=1" class="hubl" aria-label="Hub"><svg class="ic"><use href="#i-layout-grid"/></svg></a>
    </span>
</header>
<div id="stk">
<nav id="mviews" aria-label="Views"><button data-v="lib" class="on">Library</button><button data-v="fav"><svg class="ic"><use href="#i-heart"/></svg> Favorites</button><button data-v="recent"><svg class="ic"><use href="#i-history"/></svg> Recent</button><span class="vsep" aria-hidden="true"></span><button id="mbm" type="button" title="All your bookmarks with their notes"><svg class="ic"><use href="#i-bookmark"/></svg> Bookmarks</button><button id="mbin" data-binsection="manga" type="button" title="Deleted manga you can bring back (Alt+3)"><svg class="ic"><use href="#i-trash-2"/></svg> Recycle bin<i class="bcount"></i></button><span class="vgrow" aria-hidden="true"></span><button id="msel" type="button" aria-pressed="false" hidden title="Pick several folders or tags and act on them all at once (S)"><svg class="ic"><use href="#i-check"/></svg> <span>Select</span></button><button id="mtagedit" type="button" aria-pressed="false" title="Edit mode: tap a folder to edit it, tap a tag to rename or delete it. Select (appears next to Edit) picks several at once"><svg class="ic"><use href="#i-pencil"/></svg> <span>Edit</span></button><label class="vsort" title="Sort"><svg class="ic"><use href="#i-sliders-horizontal"/></svg><select id="msort" aria-label="Sort folders"><option value="">Name A–Z</option><option value="name-desc">Name Z–A</option><option value="fav">Favourites first</option><option value="read">Recently read first</option><option value="unread">Unread first</option></select></label></nav>
<nav id="mfstat" hidden></nav>
<nav id="crumbs" aria-label="Folder path"></nav>
<nav id="cols" hidden aria-label="Collections"></nav>
<div id="mtags"></div>
</div>
<div id="mlay"><section id="sinfo" hidden aria-live="polite"></section>
<div id="mprev" class="grid" aria-label="Pages"></div>
<button id="cmore" type="button" hidden></button>
<div id="mside"><section id="sch" hidden></section><div id="mcom"><div id="mc1" hidden></div><div id="mc2" hidden></div></div></div></div>
<main id="mgrid" class="grid" aria-live="polite"></main>


<section id="reader" hidden aria-label="Reader">
    <div class="webtoon-container" id="mangaCanvas"></div>
</section>
<button id="rclose" class="glass roundbtn" aria-label="Close the reader" title="Close (Esc)" hidden><svg class="ic"><use href="#i-x"/></svg></button>
<button id="rinfo" class="glass roundbtn" aria-label="Chapter info" title="Info about this chapter"><svg class="ic"><use href="#i-info"/></svg></button>
<button id="rmark" class="glass roundbtn" aria-label="Bookmarks of this chapter" title="Bookmarks (B adds one at this page)"><svg class="ic"><use href="#i-bookmark"/></svg><span id="rmarkn"></span></button>

<div class="drawer-backdrop" id="drawerBackdrop"></div>
<aside class="chapter-drawer hdrawer" id="chapterDrawer" aria-label="Folders and chapters" aria-hidden="true">
    <div class="hd-head">
        <span class="hd-ic"><svg class="ic"><use href="#i-layers"/></svg></span>
        <span class="hd-t"><b>Folders</b><small id="scanCount">Loading…</small></span>
        <a id="zipBtn" class="hd-btn disabled" href="#" download title="Download this chapter as a .zip" aria-label="Download this chapter as a .zip"><svg class="ic"><use href="#i-download"/></svg></a>
        <button id="dclose" type="button" class="hd-x" aria-label="Close"><svg class="ic"><use href="#i-x"/></svg></button>
    </div>
    <div class="hd-body">
        <nav id="dcrumbs" aria-label="Folder path"></nav>
        <label class="hd-search"><svg class="ic"><use href="#i-search"/></svg><input type="search" id="chapterSearch" placeholder="Search this folder…" autocomplete="off" aria-label="Search this folder"></label>
        <div id="folderGrid"></div>
    </div>
</aside>

<div id="modal" class="hmodal" role="dialog" aria-modal="true" aria-labelledby="mT" hidden><div class="mbox glass">
    <h3 id="mT">Edit folder</h3>
    <label for="mname">Name</label>
    <input id="mname" autocomplete="off" spellcheck="false">
    <div id="msugs"></div>
<details id="covsec"><summary>Change cover</summary>
        <div id="covnow"><img alt="Current cover"><span class="hint">Pick one of the folder's own pages, or upload a picture.</span></div>
        <div id="covpages" class="covstrip"></div>
        <label class="covup"><input type="file" id="covfile" accept="image/*">Upload a picture…</label>
        <p id="coverr" class="berr"></p>
    </details>
    <label for="martist">Artist</label>
    <input id="martist" autocomplete="off" spellcheck="false" maxlength="120" placeholder="Artist (optional, shown in the info)">
    <label for="mnewtag">Tags</label>
    <p id="mauto" class="hint">Tags with a dashed outline come from the name and are protected (change the name to change them): ( ) category, General if there is none · [ ] language, otherwise other · { } normal tags · the rest of the name = character. Your own tags have an ×.</p>
    <div id="mtagl"></div>
    <input id="mnewtag" placeholder="+ add your own tag, press Enter" autocomplete="off">
    <label class="chk"><input type="checkbox" id="mfav"> Favorite</label>
    <select id="mstatus" aria-label="Favorite label"></select>
    <p id="merr"></p>
    <div class="mrow"><button id="mdel" type="button" class="danger" title="Moves the folder into the Recycle bin">Delete…</button><button id="mcancel">Cancel</button><button id="msave" class="primary">Save</button></div>
</div></div>

<div id="qmodal" class="hmodal" role="alertdialog" aria-modal="true" aria-labelledby="qtitle" hidden><div class="mbox glass">
    <h3 id="qtitle"></h3>
    <p id="qname"></p>
    <p id="qtext" class="hint"></p>
    <div class="mrow"><button id="qno">Cancel</button><button id="qyes" class="primary"></button></div>
</div></div>

<div id="tmodal" class="hmodal" role="dialog" aria-modal="true" aria-labelledby="thead" hidden><div class="mbox glass">
    <h3 id="thead">Edit tag</h3>
    <p id="tinfo" class="hint"></p>
    <label for="tname">New name</label>
    <input id="tname" autocomplete="off" spellcheck="false" placeholder="New name (empty = delete the tag)">
    <label for="ttype">Type</label>
    <select id="ttype"></select>
    <p class="hint">Renames the tag in every folder here that has it. Empty = removes it from every folder here.</p>
    <p id="tplan" class="hint"></p>
    <p id="terr"></p>
    <div class="mrow"><button id="tcancel">Cancel</button><button id="tsave" class="primary">Save</button></div>
</div></div>

<div id="bmmodal" class="hmodal" role="dialog" aria-modal="true" aria-labelledby="bmT" hidden><div class="mbox glass">
    <h3 id="bmT">Bookmarks</h3><p class="hint" id="bmsub"></p>
    <div id="bmlist" class="ibody"></div>
    <div class="mrow"><button id="bmclose" type="button">Close</button><button id="bmadd" class="primary" type="button">Bookmark this page</button></div>
</div></div>
<div id="imodal" class="hmodal" role="dialog" aria-modal="true" aria-labelledby="iT" hidden><div class="mbox glass">
    <h3 id="iT">Info</h3><p class="hint" id="isub"></p>
    <div id="ibody" class="ibody"></div>
    <div class="mrow"><a id="idl" class="dlbtn" href="#" download hidden>Download .zip</a><button id="iclose" class="primary">Close</button></div>
</div></div>
<div id="smodal" class="hmodal" role="dialog" aria-modal="true" aria-labelledby="smT" hidden><div class="mbox glass">
    <h3 id="smT">Added to favorites ♥</h3><p class="hint" id="smsub">Add a label to it?</p>
    <div id="sopts"></div>
    <div class="mrow"><button id="scancel">Cancel</button></div>
</div></div>
<div id="rsettings" class="glass" hidden>
    <div class="srow"><label>Page width</label><button id="zoomOutBtn" aria-label="Narrower" title="Narrower, -5 (key: -)">−</button><button id="zoomInBtn" aria-label="Wider" title="Wider, +5 (key: +)">+</button><input id="scaleNum" type="number" min="20" max="100" step="5"><span>%</span></div>
    <input id="imageScaler" type="range" min="20" max="100" value="60">
    <div class="srow"><label>Scroll size</label><button id="sUp" aria-label="Bigger scroll size" title="+5"><svg class="ic"><use href="#i-arrow-up"/></svg></button><button id="sDown" aria-label="Smaller scroll size" title="-5"><svg class="ic"><use href="#i-arrow-down"/></svg></button><input id="sizeNum" type="number" min="0" max="100" step="1"><span>%</span></div>
    <input id="sizeRange" type="range" min="0" max="100" step="1">
    <p class="hint">It changes the scroll size of auto-scroll and of your arrow navigation keys <kbd class="key"><svg class="ic"><use href="#i-arrow-up"/></svg></kbd> <kbd class="key"><svg class="ic"><use href="#i-arrow-down"/></svg></kbd></p>
    <div class="srow"><label>Auto-scroll</label><button id="autoTog" class="tog" aria-label="Auto-scroll on/off" aria-pressed="false"></button><button id="spdDown" aria-label="Slower" title="Slower, -0.5 (Ctrl + arrow down: -1)">−</button><button id="spdUp" aria-label="Faster" title="Faster, +0.5 (Ctrl + arrow up: +1)">+</button><input id="spdNum" type="number" min="1" max="10" step="0.5"><span>x / sec</span></div>
    <input id="spdRange" type="range" min="1" max="10" step="0.5">
    <p class="hint">Each step moves by the scroll size. Ctrl + ↑ / ↓ changes the speed.</p>
    <div class="srow"><label>Next chapter automatically</label><button id="nextTog" class="tog" aria-label="Next chapter automatically on/off" aria-pressed="true"></button><input id="nextNum" type="number" min="0" max="10" step="1"><span>scrolls at the end</span></div>
    <p class="hint">0 = open the next chapter as soon as you reach the end.</p>
</div>

<div id="tagbar" role="toolbar" aria-label="Selected tags" hidden><span id="tagn" aria-live="polite">0 tags selected</span><button id="tagdel" type="button" class="danger">Delete tags</button><button id="tagclear" type="button">Clear</button></div>
<div id="selbar" role="toolbar" aria-label="Selected folders" hidden>
  <span id="seln" aria-live="polite">0 selected</span>
  <button id="selall" type="button" title="Everything in this list (Ctrl+A)">Select all</button>
  <button id="selnone" type="button" title="Untick everything">Clear</button>
  <span class="grow"></span>
  <button id="buldl" type="button" title="Download everything selected"><svg class="ic"><use href="#i-download"/></svg> Download</button>
  <button id="bulfav" type="button"><svg class="ic"><use href="#i-heart"/></svg> Favourite</button>
  <button id="bulunfav" type="button"><svg class="ic"><use href="#i-heart"/></svg> Unfavourite</button>
  <button id="bultagadd" type="button"><svg class="ic"><use href="#i-pencil"/></svg> Tag</button>
  <button id="bultagdel" type="button"><svg class="ic"><use href="#i-eraser"/></svg> Untag</button>
  <button id="bulgroup" type="button" class="ownonly" title="Put the ticked loose chapters / groups together as one series"><svg class="ic"><use href="#i-layers"/></svg> Group</button>
  <button id="bulsplit" type="button" class="ownonly" title="Take the ticked chapters out of their group"><svg class="ic"><use href="#i-eraser"/></svg> Take out</button>
  <button id="bulauto" type="button" class="ownonly" title="Forget your grouping choices for the ticked items"><svg class="ic"><use href="#i-refresh-cw"/></svg> Automatic</button>
  <button id="bulrename" type="button"><svg class="ic"><use href="#i-copy"/></svg> Rename</button>
  <button id="buldel" type="button" class="danger"><svg class="ic"><use href="#i-trash-2"/></svg> Delete</button>
  <button id="selx" type="button" title="Done (Esc)" aria-label="Leave selection"><svg class="ic"><use href="#i-x"/></svg></button>
</div>

<div id="bulmodal" class="hmodal" role="dialog" aria-modal="true" aria-labelledby="bulttl" hidden><div class="mbox">
  <h3 id="bulttl">Add a tag</h3>
  <p id="bulsub" class="hint"></p>
  <input id="bulin" type="text" list="mtaglist" placeholder="tag name" autocomplete="off" spellcheck="false"><datalist id="mtaglist"></datalist>
  <p class="hint" id="bulhint"></p>
  <label id="bulnmrow" class="bulopt" hidden><input type="checkbox" id="bulnm"> Also write it into the folder names, as <select id="bulnb"><option value="[">[ ]</option><option value="(">( )</option><option value="{">{ }</option></select></label>
  <p id="bulerr" class="berr"></p>
  <div class="mrow"><button id="bulno">Cancel</button><button id="bulyes" class="primary">Add to all</button></div>
</div></div>

<div id="bulkmodal" class="hmodal" role="dialog" aria-modal="true" aria-labelledby="bulkT" hidden><div class="mbox">
  <h3 id="bulkT">Rename everything you picked</h3>
  <p class="hint">The part in <b>( )</b>, <b>[ ]</b> and <b>{ }</b> is kept, and so is a trailing chapter number, so <b>Series (General) - Ch 3</b> becomes <b>New Name (General) - Ch 3</b>.</p>
  <input id="bulrn" type="text" placeholder="New name (empty = keep the names)" autocomplete="off" spellcheck="false">
  <div class="bulparts"><label>( ) part <input id="bulrp" type="text" placeholder="empty = keep · - = remove · or type it" autocomplete="off" spellcheck="false"></label><label>[ ] part <input id="bulrb" type="text" placeholder="empty = keep · - = remove · or type it" autocomplete="off" spellcheck="false"></label></div>
  <p class="hint">Fill a ( ) or [ ] part to <b>replace</b> it on every picked folder (all ( ) groups, or all [ ] groups except a [number]); type <b>-</b> to remove them. Leave it empty to keep what is there.</p>
  <p id="bulrerr" class="berr"></p>
  <div class="mrow"><button id="bulrno">Cancel</button><button id="bulryes" class="primary">Rename all</button></div>
</div></div>
<div id="toast" role="status" aria-live="polite" hidden></div>
<?php include __DIR__ . '/imports/manga_nav.php'; ?>
<button id="scrollTopBtn" aria-label="Back to the first page" title="Back to the top"><svg class="ic"><use href="#i-arrow-up"/></svg></button>
<link rel="stylesheet" href="../Shared/css/comments.css?v=<?= @filemtime(__DIR__."/../Shared/css/comments.css") ?>"><script src="../Shared/js/comments.js?v=<?= @filemtime(__DIR__."/../Shared/js/comments.js") ?>"></script>
<script src="script.php?v=<?= $mv ?>"></script>
<link rel="stylesheet" href="rplus.css?v=<?= @filemtime(__DIR__.'/rplus.css') ?>"><script src="rplus.js?v=<?= @filemtime(__DIR__.'/rplus.js') ?>"></script><script src="../Shared/js/surprise.js?v=<?= @filemtime(__DIR__.'/../Shared/js/surprise.js') ?>"></script><script src="../Shared/js/stickytags.js?v=<?= @filemtime(__DIR__.'/../Shared/js/stickytags.js') ?>"></script>
<link rel="stylesheet" href="mplayer.css?v=<?= @filemtime(__DIR__.'/mplayer.css') ?>"><script src="mplayer.js?v=<?= @filemtime(__DIR__.'/mplayer.js') ?>"></script>
<script src="../Shared/js/upload.js?v=<?= @filemtime(__DIR__."/../Shared/js/upload.js") ?>"></script>
</body>
</html>
