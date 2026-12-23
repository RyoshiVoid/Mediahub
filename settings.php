<?php require_once __DIR__.'/Shared/authlib.php'; au_gate_page(); ?>
<?php // Settings for the whole hub. Stored in this browser (localStorage); the look and the player / reader settings are also kept the same on your other devices (Shared/js/sync.js -> Shared/api/sync.php, switch: Sync).
$hv = max(bundle_mtime(__DIR__.'/Shared/css/hub', 'css'), bundle_mtime(__DIR__.'/Shared/js/hub', 'js')); ?>
<!DOCTYPE html>
<html lang="en" class="fx hubpage">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#04050d">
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

<script>
(function () {
  'use strict';
  var H = window.Hub, $ = function (id) { return document.getElementById(id); };
  var SP = [1, 1.25, 1.5, 2, 0.5];                                   // Video: the order its "vspd" index uses

  /* ---------- tiny helpers ---------- */
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    for (var k in (attrs || {})) { if (k === 'class') e.className = attrs[k]; else if (k === 'html') e.innerHTML = attrs[k]; else if (k.slice(0, 2) === 'on') e[k] = attrs[k]; else e.setAttribute(k, attrs[k]); }
    [].concat(kids || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  var ico = function (n) { return '<svg class="ic"><use href="#i-' + n + '"/></svg>'; };
  function ls(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var tt; function say(m) { if (window.VIsland) { VIsland.notify(m); return; } var t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(function () { t.hidden = true; }, 1800); }
  var refreshers = []; function refreshAll() { refreshers.forEach(function (f) { f(); }); }

  /* ---------- controls ---------- */
  function seg(opts, get, set) {
    var w = el('div', {class: 'seg'}), bs = opts.map(function (o) { return el('button', {type: 'button', onclick: function () { set(o[0]); refreshAll(); say('Saved'); }}, o[1]); });
    bs.forEach(function (b) { w.appendChild(b); });
    refreshers.push(function () { var v = String(get()); bs.forEach(function (b, i) { b.classList.toggle('on', String(opts[i][0]) === v); }); });
    return w;
  }
  function toggle(get, set) {
    var b = el('button', {type: 'button', class: 'tog', role: 'switch', onclick: function () { set(!get()); refreshAll(); say('Saved'); }});
    refreshers.push(function () { var on = !!get(); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    return b;
  }
  function range(min, max, step, get, set, fmt, typeable) {
    var r = el('input', {type: 'range', min: min, max: max, step: step}), out = typeable ? el('input', {type: 'number', min: min, max: max, step: step}) : el('span', {class: 'val'});
    var clamp = function (x) { x = parseFloat(x); return isNaN(x) ? get() : Math.min(max, Math.max(min, x)); };
    r.oninput = function () { set(clamp(r.value)); refreshers.forEach(function (f) { if (f !== me) f(); }); me(); };
    r.onchange = function () { say('Saved'); };
    if (typeable) out.onchange = function () { set(clamp(out.value)); refreshAll(); say('Saved'); };
    function me() { var v = get(); r.value = v; if (typeable) { if (document.activeElement !== out) out.value = v; } else out.textContent = fmt ? fmt(v) : v; }
    refreshers.push(me); return [r, out];
  }
  function row(label, desc, ctl) { return el('div', {class: 'setrow'}, [el('div', {class: 'lab'}, [el('strong', {}, label), desc ? el('small', {}, desc) : null]), el('div', {class: 'ctl'}, ctl)]); }
  function select(opts, get, set) {
    var s = el('select', {class: 'setsel'}); opts.forEach(function (o) { s.appendChild(el('option', {value: o[0]}, o[1])); });
    s.onchange = function () { set(s.value); refreshAll(); say('Saved'); };
    refreshers.push(function () { s.value = String(get()); }); return s;
  }
  var grp = function (t) { return el('h3', {class: 'setgrp'}, t); };

  /* adapters: hub settings, and the values Video / Manga already keep in this browser */
  function hubKey(k) { return {get: function () { return H.cfg[k]; }, set: function (v) { var p = {}; p[k] = v; H.set(p); }}; }
  function lsBool(k, d) { return {get: function () { return ls(k, d ? '1' : '0') === '1'; }, set: function (v) { lsSet(k, v ? '1' : '0'); }}; }
  function lsNum(k, d) { return {get: function () { var n = parseFloat(ls(k, d)); return isNaN(n) ? d : n; }, set: function (v) { lsSet(k, v); }}; }

  /* ---------- panes ---------- */
  var T = hubKey('theme'), A = hubKey('accent'), BG = hubKey('bg'), MO = hubKey('motion'), DE = hubKey('density');
  var panes = [];

  var animShared = {};
  panes.push({id: 'appearance', icon: 'palette', title: 'Appearance', sub: 'Looks the same in Video and Manga. Changes apply instantly.', build: function () {
    var swatch = el('div', {class: 'swatches'}), custom = el('input', {type: 'color', title: 'Custom colour', value: '#3b82f6'});
    var sw = H.ACCENTS.map(function (c) { var b = el('button', {type: 'button', title: c, style: '--c:' + c, onclick: function () { A.set(c); refreshAll(); say('Saved'); }}); swatch.appendChild(b); return [b, c]; });
    custom.oninput = function () { A.set(custom.value); refreshAll(); };
    custom.onchange = function () { say('Saved'); }; swatch.appendChild(custom);
    var hexa = el('input', {type: 'text', class: 'hexin', maxlength: 7, spellcheck: 'false', placeholder: '#rrggbb', 'aria-label': 'Accent colour as hex'});
    hexa.oninput = function () { var v = hexa.value.trim(); if (v && v[0] !== '#') v = '#' + v; var good = /^#[0-9a-f]{6}$/i.test(v); hexa.classList.toggle('bad', !good); if (good) { A.set(v.toLowerCase()); refreshAll(); } };
    hexa.onchange = function () { if (!hexa.classList.contains('bad')) say('Saved'); }; swatch.appendChild(hexa);
    refreshers.push(function () { var cur = (A.get() || '').toLowerCase(); sw.forEach(function (p) { p[0].classList.toggle('on', p[1] === cur); }); if (/^#[0-9a-f]{6}$/i.test(cur)) { custom.value = cur; if (document.activeElement !== hexa) { hexa.value = cur; hexa.classList.remove('bad'); } } });
    var tiles = el('div', {class: 'bgtiles'}), bgs = [['gradient', 'Gradient', 'gr'], ['plain', 'Plain', 'p']].map(function (o) {
      var b = el('button', {type: 'button', class: o[2], onclick: function () { BG.set(o[0]); refreshAll(); say('Saved'); }}, [el('i'), o[1]]); tiles.appendChild(b); return [b, o[0]];
    });
    /* Gradient: pick your two colours (hex or picker) */
    var gcols = el('div', {class: 'gcols'}), gk = [['bgc1', 'Colour 1'], ['bgc2', 'Colour 2']].map(function (o) {
      var pk = el('input', {type: 'color', 'aria-label': o[1]}), hx = el('input', {type: 'text', class: 'hexin', maxlength: 7, spellcheck: 'false', placeholder: '#rrggbb', 'aria-label': o[1] + ' hex'});
      var put = function (v) { var p = {}; p[o[0]] = v; H.set(p); refreshAll(); };
      pk.oninput = function () { put(pk.value); }; pk.onchange = function () { say('Saved'); };
      hx.oninput = function () { var v = hx.value.trim(); if (v && v[0] !== '#') v = '#' + v; var good = /^#[0-9a-f]{6}$/i.test(v); hx.classList.toggle('bad', !good); if (good) { var p = {}; p[o[0]] = v.toLowerCase(); H.set(p); pk.value = v; } };
      hx.onchange = function () { if (!hx.classList.contains('bad')) say('Saved'); };
      gcols.appendChild(el('label', {}, [o[1], pk, hx])); return [o[0], pk, hx];
    });
    refreshers.push(function () { bgs.forEach(function (p) { p[0].classList.toggle('on', p[1] === BG.get()); }); (gcols.closest('.setrow') || gcols).style.display = BG.get() === 'gradient' ? '' : 'none'; gk.forEach(function (g) { var v = H.cfg[g[0]]; g[1].value = v; if (document.activeElement !== g[2]) { g[2].value = v; g[2].classList.remove('bad'); } }); });
    var BL = hubKey('blur'), GL = hubKey('glass'), GA = hubKey('gap'), TI = hubKey('titles'), TL = hubKey('tagLook'), TCn = hubKey('tagCounts'), MQ = hubKey('mq'), BQ = hubKey('bgq');

    /* tag colours: one picker per kind, with a live preview of how the pills look */
    var prev = el('div', {class: 'tagprev', 'aria-hidden': 'true'}), cols = el('div', {class: 'tagcols'});
    H.TAGK.forEach(function (k) {
      prev.appendChild(el('span', {class: 'tp k-' + k[0]}, [k[1], el('i', {}, String(k[0].length + 3))]));
      var inp = el('input', {type: 'color', 'aria-label': k[1] + ' colour'});
      var cur = function () { var c = (H.cfg.tagColors || {})[k[0]]; return /^#[0-9a-f]{6}$/i.test(c || '') ? c : k[3]; };
      inp.oninput = function () { var o = Object.assign({}, H.cfg.tagColors); o[k[0]] = inp.value; H.set({tagColors: o}); };
      inp.onchange = function () { say('Saved'); };
      refreshers.push(function () { inp.value = cur(); });
      cols.appendChild(el('label', {class: 'tagcol', title: k[2]}, [inp, el('span', {}, [el('b', {}, k[1]), el('small', {}, k[2])])]));
    });
    var resetCols = el('button', {type: 'button', class: 'btn small', onclick: function () { H.set({tagColors: {}}); refreshAll(); say('Tag colours reset'); }}, 'Reset colours');

    /* your own tag types (made with "Tags > Types" in Video and Manga): listed here with a colour picker each. They live on the server, so a colour changed here
       changes everywhere (same call as the types dialog; every other field of the type is sent back unchanged) */
    var ctypes = el('div', {class: 'tagcols'});
    var TSRC = [['Video', 'Video/api.php?a=types', 'Video/api.php?a=types'], ['Manga', 'Manga/api/tagtypes.php', 'Manga/api/tagtypes.php']];
    var ruleText = function (t) { var r = t.rule || ''; return !r ? 'manual' : r === 'sign' ? 'automatic: between ' + t.open + ' ' + t.close : r === 'rest' ? 'automatic: everything except signs and numbers' : 'automatic: ' + r; };
    function loadTypes() {
      ctypes.textContent = 'Loading…';
      Promise.all(TSRC.map(function (s) {
        return fetch(s[1], {cache: 'no-store'}).then(function (r) { return r.json(); }).then(function (d) { return {sec: s[0], url: s[2], types: Array.isArray(d.types) ? d.types : []}; }).catch(function () { return {sec: s[0], types: null}; });
      })).then(function (all) {
        ctypes.textContent = ''; var any = false;
        Array.prototype.slice.call(prev.querySelectorAll('.tp.own')).forEach(function (n) { n.remove(); });
        all.forEach(function (s) {
          if (s.types === null) { ctypes.appendChild(el('p', {class: 'hint'}, s.sec + ': not reachable right now.')); return; }
          s.types.forEach(function (t) {
            any = true;
            prev.appendChild(el('span', {class: 'tp own', style: '--k:' + t.color}, [t.name, el('i', {}, String(s.sec[0]))]));
            var inp = el('input', {type: 'color', value: t.color, 'aria-label': t.name + ' colour'});
            inp.onchange = function () {
              var body = new URLSearchParams({op: 'edit', id: t.id}); Object.keys(t).forEach(function (k) { if (k !== 'id') body.set(k, k === 'color' ? inp.value : t[k]); });
              fetch(s.url, {method: 'POST', body: body}).then(function (r) { return r.json(); }).then(function (d) { if (d.error) { say(d.error); inp.value = t.color; } else { t.color = inp.value; say('Saved: ' + t.name + ' (' + s.sec + ')'); loadTypes(); } }).catch(function () { say('Could not save (server not reachable)'); inp.value = t.color; });
            };
            ctypes.appendChild(el('label', {class: 'tagcol', title: s.sec + ' type, ' + ruleText(t)}, [inp, el('span', {}, [el('b', {}, t.name), el('small', {}, s.sec + ' · ' + ruleText(t))])]));
          });
        });
        if (!any) ctypes.appendChild(el('p', {class: 'hint'}, 'No own types yet. Make one with Edit tags > ⚙ Types in Video or Manga: it shows up here by itself.'));
      });
    }
    loadTypes();
    animShared.tiles = tiles; animShared.gcols = gcols;   // (these two live in the Animations section now)
    return [
      grp('Colours'),
      row('Theme', 'Auto follows your phone / computer. Also in the menu (☰) of every page.', seg([['auto', 'Auto'], ['dark', 'Dark'], ['light', 'Light']], T.get, T.set)),
      row('Accent colour', 'Buttons, highlights, progress bars. Very dark colours are lightened so text stays readable.', swatch),
      grp('Glass'),
      row('Blur', 'How much the header, menu, drawers and dialogs blur what is behind them. 0 = off (fastest).', range(0, 40, 1, BL.get, BL.set, function (v) { return v + ' px'; })),
      row('Panel opacity', 'Lower = more see-through. It applies to every panel, including the player settings and the play queue. Text always stays on a tinted panel, so it stays readable.', range(30, 100, 1, GL.get, GL.set, function (v) { return v + '%'; })),
      grp('Cards'),
      row('Card size', 'How big the thumbnails and covers are in the lists.', seg([['compact', 'Compact'], ['normal', 'Normal'], ['large', 'Large']], DE.get, DE.set)),
      row('Toolbar follows you', 'In Video and Manga the whole toolbar (views, Edit, Select, sorting, filters, collections and the tags) hides while you scroll down and comes back as soon as you scroll up a little, so everything is at hand in a long list.', toggle(hubKey('stickyTags').get, hubKey('stickyTags').set)),
      row('Spacing', 'The gap between cards.', seg([['tight', 'Tight'], ['normal', 'Normal'], ['airy', 'Airy']], GA.get, GA.set)),
      row('Titles under cards', 'How many lines of the name show under a card.', seg([[0, 'Hidden'], [1, '1 line'], [2, '2 lines'], [3, '3 lines']], TI.get, function (v) { TI.set(+v); })),
      grp('Tags'),
      row('Tag look', 'How the tag pills are drawn in Video and Manga.', seg([['glass', 'Glass'], ['solid', 'Solid'], ['outline', 'Outline']], TL.get, TL.set)),
      row('Show counts', 'The little number on each tag (how many items have it).', toggle(TCn.get, TCn.set)),
      row('Tag colours', 'One colour per kind of tag. The same kinds look the same in both sections.', [prev]),
      el('div', {class: 'setrow wide'}, [cols, el('div', {class: 'ctl'}, resetCols)]),
      grp('Your own tag types'),
      row('Colours of your own types', 'Types you made with ⚙ Types (Video and Manga) are listed here automatically, with their rule. A colour changed here changes everywhere, on every device, exactly like in the types dialog.', []),
      el('div', {class: 'setrow wide'}, [ctypes])
    ];
  }});

  /* ---------- Animations: every moving thing in one place, each with its own switch ---------- */
  panes.push({id: 'animations', icon: 'zap', title: 'Animations', sub: 'Everything that moves, in one place. Each effect has its own switch; the first one stops them all.', build: function () {
    var MQ = hubKey('mq'), BQ = hubKey('bgq'), rows = [], gated = [];   // (own copies: the ones in Appearance are local to its build)
    var sw = function (label, desc, key) { var K = hubKey(key), r = row(label, desc, toggle(K.get, K.set)); gated.push(r); return r; };
    var add = function (r, g) { rows.push(r); if (g !== false) gated.push(r); return r; };
    add(row('All animations', 'The master switch. Off = nothing moves anywhere (Hub, Video, Manga) and the switches below are ignored. Best for slow phones and old PCs. Also in the ☰ menu of every page.', toggle(MO.get, MO.set)), false);
    rows.push(grp('Background'));
    add((function (r) { r.classList.add('stack'); return r; })(row('Background', 'Gradient (you choose the two colours) or Plain. Both are still pictures: nothing moves in the background.', animShared.tiles)));
    add(row('Gradient colours', 'The two colours of the Gradient background.', animShared.gcols));
    rows.push(grp('Highlights'));
    rows.push(sw('Rings on buttons and tags', 'The accent border round the active tag / category / section and round a button you point at. (Only the two big Video / Manga cards on the Hub home page also have a light running round their border.) Off = not drawn at all.', 'anRing'));
    rows.push(sw('Card hover highlight', 'The glass panel with an accent border that glides from card to card in the lists.', 'anCardHl'));
    rows.push(grp('Hub'));
    rows.push(grp('Moving around'));
    rows.push(sw('Slide between Hub, Video and Manga', 'The page slides in the direction you travel.', 'anPage'));
    rows.push(sw('Card to player zoom', 'The picture of a card flies up into the player or the reader and back.', 'anZoom'));
    rows.push(sw('Loading placeholders', 'Grey shimmering cards while a list loads.', 'anSkel'));
    rows.push(sw('Cards appearing and lifting', 'Cards fade in one after another and lift when you point at them.', 'anCards'));
    rows.push(sw('Menus, buttons and small motion', 'Dialogs, drawers, toasts and button presses appear without any transition.', 'anUi'));
    refreshers.push(function () { var on = !!MO.get(); gated.forEach(function (r) { r.classList.toggle('dim', !on); }); });
    return rows;
  }});

  panes.push({id: 'navigation', icon: 'compass', title: 'Navigation', sub: 'Moving between Hub, Video, Manga and the recycle bin.', build: function () {
    var SW = hubKey('switcher'), KE = hubKey('keys'), RE = hubKey('restore'), ST = hubKey('start');
    return [
      row('Section switcher in the headers', 'The Hub | Video | Manga pill at the top of Video and Manga. Takes effect the next time a page opens.', toggle(SW.get, SW.set)),
      row('Keyboard shortcuts', 'Alt + 1 Video, Alt + 2 Manga, Alt + 3 Recycle bin, Alt + 0 Hub, Alt + , Settings - from any page.', toggle(KE.get, KE.set)),
      row('Remember where I was', 'Switching back to a section returns to the video / chapter you had open.', toggle(RE.get, RE.set)),
      row('Recycle bin', 'Everything Video and Manga deleted is moved there. You can put it back or erase it for good.', el('a', {class: 'btn small', href: 'bin.php', 'data-nav': ''}, 'Open')),
      row('Open on startup', 'What opens when you visit the site address. The Hub button in a section always shows the Hub.', seg([['hub', 'Hub'], ['video', 'Video'], ['manga', 'Manga'], ['last', 'Last used']], ST.get, ST.set))
    ];
  }});

  panes.push({id: 'video', icon: 'film', title: 'Video', sub: 'Defaults for the player. They are the same switches you find inside Video.', build: function () {
    var rem = lsBool('vrem', false), vol = lsNum('vvol', 100), rep = lsNum('vrep', 0), shuf = lsBool('vshuf', false);
    var spd = {get: function () { return SP[(+ls('vspd', 0)) % SP.length]; }, set: function (v) { lsSet('vspd', SP.indexOf(+v)); }};
    return [
      row('Remember playback position', 'Resume a video where you stopped (a little bar shows on the card).', toggle(rem.get, rem.set)),
      row('Playback speed', 'The speed videos start with.', seg([[0.5, '0.5x'], [1, '1x'], [1.25, '1.25x'], [1.5, '1.5x'], [2, '2x']], spd.get, spd.set)),
      row('Volume', 'iPhone ignores this: use its side buttons.', range(0, 100, 1, vol.get, vol.set, function (v) { return v + '%'; })),
      row('Repeat', 'What happens when a video ends.', seg([[0, 'Off'], [1, 'All'], [2, 'One']], rep.get, rep.set)),
      row('Shuffle', 'Play random videos after the current one.', toggle(shuf.get, shuf.set)),
      row('Sort the library by', 'The order of All and Favorites. The sort button in Video changes the same setting.', select([['', 'Favourites first'], ['folder', 'Folder order'], ['name', 'Name A–Z'], ['name-desc', 'Name Z–A'], ['new', 'Newest added'], ['old', 'Oldest added'], ['size', 'Largest first']], hubKey('vsort').get, hubKey('vsort').set))
    ];
  }});

  panes.push({id: 'manga', icon: 'book-open', title: 'Manga', sub: 'Reader defaults. They are the same values you set in the reader (the gear button).', build: function () {
    var size = lsNum('ms_size', 25), spd = lsNum('ms_spd', 1), nx = lsBool('ms_next', true), nn = lsNum('ms_nextn', 3);
    var sc = {get: function () { var n = parseFloat(ls('ms_scale', 0)); return n >= 20 && n <= 100 ? n : (innerWidth <= 600 ? 100 : 60); }, set: function (v) { lsSet('ms_scale', Math.round(v)); }};
    return [
      row('Page width', 'How wide the pictures are, in % of the screen.', range(20, 100, 1, sc.get, sc.set, null, true).concat(el('span', {}, '%'))),
      row('Scroll size', 'How far arrow keys and auto-scroll move each step, in % of the screen (0 - 100).', range(0, 100, 1, size.get, size.set, null, true).concat(el('span', {}, '%'))),
      row('Auto-scroll speed', 'Steps per second (1 - 10). Auto-scroll itself always starts off.', range(1, 10, 0.5, spd.get, spd.set, function (v) { return v + 'x'; })),
      row('Next chapter automatically', 'Open the next chapter when you reach the end.', toggle(nx.get, nx.set)),
      row('Scrolls at the end', 'How many times you scroll past the last page first (0 = immediately).', range(0, 10, 1, nn.get, nn.set, null, true)),
      row('Sort folders by', 'The order of the library. The sort button in Manga changes the same setting.', select([['', 'Name A–Z'], ['name-desc', 'Name Z–A'], ['fav', 'Favourites first'], ['read', 'Recently read first'], ['unread', 'Unread first']], hubKey('msort').get, hubKey('msort').set))
    ];
  }});

  /* this device */
  function keysWhere(f) { var o = []; try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (f(k)) o.push(k); } } catch (e) {} return o; }
  var isVidPos = function (k) { return /^pos\d+$/.test(k) || k === 'vposidx'; }, isMangaPos = function (k) { return /^mp:/.test(k) || k === 'mp_idx'; }, isCache = function (k) { return /^tagCache/.test(k) || k === 'vfon'; };
  var isPlace = function (k) { return /^hub_last/.test(k) || k === 'mlast'; }, isPrefs = function (k) { return /^(vrem|vspd|vvol|vrep|vshuf|ms_size|ms_spd|ms_next|ms_nextn|ms_scale)$/.test(k); };
  panes.push({id: 'device', icon: 'smartphone', title: 'This device', sub: 'Everything here is saved in this browser. Your videos, tags and favourites on the server are never touched. (Look and player settings are also shared with your other devices: see Sync.)', build: function () {
    function act(label, desc, f, btn, danger) {
      var b = el('button', {type: 'button', class: 'btn small' + (danger ? ' danger' : ''), onclick: function () { if (!confirm(label + '?\n\n' + desc)) return; var n = keysWhere(f).length; keysWhere(f).forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} }); say(n + ' item(s) cleared'); refreshAll(); }}, btn);
      var small = el('small'); refreshers.push(function () { small.textContent = desc + ' (' + keysWhere(f).length + ' saved)'; });
      return el('div', {class: 'setrow'}, [el('div', {class: 'lab'}, [el('strong', {}, label), small]), el('div', {class: 'ctl'}, b)]);
    }
    var ex = el('button', {type: 'button', class: 'btn small', onclick: function () {
      var data = {hub: H.cfg, local: {}}; keysWhere(isPrefs).forEach(function (k) { data.local[k] = ls(k, ''); });
      var txt = JSON.stringify(data); (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(txt).then(function () { say('Copied to clipboard'); }, function () { prompt('Copy this:', txt); }) : prompt('Copy this:', txt));
    }}, 'Copy'), im = el('button', {type: 'button', class: 'btn small', onclick: function () {
      var t = prompt('Paste settings you copied from another device:'); if (!t) return;
      try {
        var d = JSON.parse(t); if (!d || typeof d !== 'object') throw 0;
        if (d.hub && typeof d.hub === 'object') { var p = {}; for (var hk in d.hub) if (hk in H.DEF) p[hk] = d.hub[hk]; H.set(p); }   // only keys this version knows
        for (var k in (d.local || {})) if (isPrefs(k)) lsSet(k, String(d.local[k]));
        refreshAll(); say('Imported');
      } catch (e) { alert('That is not valid settings text.'); }
    }}, 'Paste');
    /* FULL backup: one file with settings, tags, favourites, tag types, collections, bookmarks, positions, stats (Shared/api/backup.php) */
    var fdl = el('a', {class: 'btn small', href: 'Shared/api/backup.php?a=export', download: ''}, 'Download'),
        fpick = el('input', {type: 'file', accept: '.json,application/json', style: 'display:none'}),
        frs = el('button', {type: 'button', class: 'btn small', onclick: function () { fpick.value = ''; fpick.click(); }}, 'Restore…');
    function sendRestore(text) {
      var fd = new FormData(); fd.append('data', text);
      return fetch('Shared/api/backup.php?a=import', {method: 'POST', body: fd}).then(function (r) { return r.json().catch(function () { return {error: 'The server did not answer'}; }); }).then(function (d) {
        return d;
      });
    }
    fpick.addEventListener('change', function () {
      var f = fpick.files && fpick.files[0]; if (!f) return;
      f.text().then(function (text) {
        var info; try { var j = JSON.parse(text); if (j.app !== 'media-hub-backup') throw 0; info = 'made ' + (j.created ? new Date(j.created).toLocaleString() : '?') + ', ' + Object.keys(j.files || {}).length + ' parts'; } catch (e) { alert('That is not a backup file made by this app.'); return null; }
        if (!confirm('Restore this backup (' + info + ')?\n\nSettings, collections, tag types and bookmarks of the backup replace the current ones; tags, favourites and positions are ADDED back (newer positions win). A safety copy of the current state is kept in storage/backups.')) return null;
        return sendRestore(text, '');
      }).then(function (d) {
        if (!d) return; if (d.error) { alert('Restore failed: ' + d.error); return; }
        alert('Restored ' + (d.restored || []).length + ' parts' + (d.videos_touched ? ', tags and favourites of ' + d.videos_touched + ' videos' : '') + (d.skipped && d.skipped.length ? '\nNot restored: ' + d.skipped.join(', ') : '') + '\nSafety copy: storage/backups/' + d.safety_copy); location.reload();
      });
    });
    return [
      act('Forget video resume positions', 'Videos start from the beginning again.', isVidPos, 'Clear'),
      act('Forget manga reading positions', 'Chapters open on their first page again.', isMangaPos, 'Clear'),
      act('Forget last places', 'Where Video, Manga and the switcher take you back to.', isPlace, 'Clear'),
      act('Clear cached tag lists', 'They are downloaded again on the next visit.', isCache, 'Clear'),
      act('Reset Video + Manga preferences', 'Speed, volume, scroll size, page width and similar.', isPrefs, 'Reset', true),
      ownOnly(row('Full backup', 'ONE file with your settings, tags, favourites, tag types, collections, bookmarks, watch positions and stats (not the videos or manga themselves, not the accounts). Restore it after a re-install or on another computer.', [fdl, frs, fpick])),
      row('Settings backup', 'Copy your settings to another phone or computer, and paste them there.', [ex, im]),
      row('Reset the look and navigation', 'Theme, accent, background, animations, cards, glass, tag colours, sorting, switcher.', el('button', {type: 'button', class: 'btn small danger', onclick: function () { if (confirm('Reset all hub settings?')) { H.reset(); refreshAll(); say('Reset'); } }}, 'Reset'))
    ];
  }});

  /* sync between devices */
  panes.push({id: 'sync', icon: 'refresh-cw', title: 'Sync', sub: 'Keep your settings the same on every phone and computer that uses this server.', build: function () {
    var SY = window.__settingsSync, st = el('small');
    function paint() { var t = SY ? SY.last() : 0; st.textContent = !SY ? 'Not available on this page.' : SY.off() ? 'This device does not sync.' : t ? 'Last sync: ' + new Date(t).toLocaleString() : 'Not synced yet.'; }
    refreshers.push(paint); paint();
    return [
      row('Sync my settings between devices', 'Look, theme, player options (speed, repeat, shuffle, subtitles, auto play, remember position, large player) and reader options. The newest change on any device wins. Volume and watch positions are not part of this (positions have their own sync).', toggle(function () { return ls('sync_off', '0') !== '1'; }, function (v) { lsSet('sync_off', v ? '0' : '1'); if (v && SY) SY.sync(); paint(); })),
      el('div', {class: 'setrow'}, [el('div', {class: 'lab'}, [el('strong', {}, 'Sync now'), st]), el('div', {class: 'ctl'}, el('button', {type: 'button', class: 'btn small', onclick: function () { if (!SY) return; SY.sync(); setTimeout(paint, 900); }}, 'Sync now'))])
    ];
  }});

  /* system (asks the server) */
  var gb = function (b) { return b == null ? '-' : b >= 1e12 ? (b / 1e12).toFixed(2) + ' TB' : b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : Math.round(b / 1e3) + ' KB'; };
  var sysBox = el('div', {class: 'panel'});
  function loadSystem() {
    sysBox.innerHTML = '<div class="setrow"><div class="lab"><strong>Checking…</strong><small>Measuring the cache folders can take a few seconds on big libraries.</small></div></div>';
    fetch('Shared/status.php?full=1', {cache: 'no-store'}).then(function (r) { return r.json(); }).then(function (s) {
      var yes = function (v, y, n, u) { return v === true ? '<span class="ok">' + (y || 'Yes') + '</span>' : v === false ? '<span class="no">' + (n || 'No') + '</span>' : '<span class="unk">' + (u || 'Not checked') + '</span>'; };
      var sz = function (k) { var o = (s.sizes || {})[k]; return o ? gb(o.bytes) + ' - ' + o.files.toLocaleString() + ' files' + (o.approx ? ' (at least)' : '') : '-'; };
      var when = function (t) { return t ? new Date(t * 1000).toLocaleString() : '-'; };
      var rows = [
        ['PHP', s.php + ' - ' + s.os], ['SQLite (video library)', yes(s.ext.sqlite, 'Ready', 'Missing: enable pdo_sqlite')],
        ['ffmpeg (video thumbnails)', yes(s.ffmpeg, 'Works', 'Not found: set the path in Video/config.php', 'Unknown')],
        ['PHP code cache (OPcache)', yes((s.perf || {}).opcache, 'On', 'Off: PHP re-reads and re-compiles every file on every request. In php.ini set zend_extension=opcache and opcache.enable=1, then restart Apache (makes every page and API call noticeably faster)')],
        ['Compression + caching (Apache)', (s.perf || {}).deflate == null ? '<span class="unk">Not known (PHP is not running as an Apache module)</span>' : ((s.perf.deflate && s.perf.expires) ? '<span class="ok">mod_deflate and mod_expires are on</span>' : '<span class="no">' + (s.perf.deflate ? '' : 'mod_deflate is off ') + (s.perf.expires ? '' : 'mod_expires is off ') + ': enable them in httpd.conf (LoadModule), the .htaccess files then make pages about 4 times smaller</span>')],
        ['GD (manga covers)', yes(s.ext.gd, 'Ready', 'Missing: covers use full pictures')], ['ZipArchive', yes(s.ext.zip, 'Ready', 'Missing')],
        ['Videos in the library', s.video.count == null ? '-' : s.video.count.toLocaleString() + ' (' + gb(s.video.bytes) + ')'], ['Video favourites', s.video.favs == null ? '-' : s.video.favs],
        ['Last video scan', when(s.video.lastScan)], ['Manga categories', s.manga.folders == null ? '-' : s.manga.folders], ['Manga favourites', s.manga.favs == null ? '-' : s.manga.favs],
        ['Disk free', s.disk.free ? gb(s.disk.free) + ' of ' + gb(s.disk.total) : '-'],
        ['Video thumbnails', sz('thumbs')], ['Converted videos', sz('web')], ['Light copies', sz('lite')], ['Manga covers', sz('mthumbs')], ['Manga folder cache', sz('mcache')], ['storage/videos', sz('videos')], ['storage/manga', sz('manga')],
        ['Failed thumbnail / cover markers', String(s.markers)]
      ];
      var kv = el('div', {class: 'kv'}); rows.forEach(function (r) { kv.appendChild(el('div', {}, r[0])); kv.appendChild(el('div', {html: r[1]})); });
      sysBox.innerHTML = ''; sysBox.appendChild(kv);
    }).catch(function () { sysBox.innerHTML = '<div class="setrow"><div class="lab"><strong>Could not read the server status</strong><small>Open this page through the web server (http://localhost/…), not as a file.</small></div></div>'; });
  }
  panes.push({id: 'system', icon: 'server', title: 'System', sub: 'Read-only check of the server, and a few safe maintenance buttons.', onopen: loadSystem, build: function () {
    return [sysBox, el('div', {class: 'panel', style: 'margin-top:16px'}, [
      row('Look for new videos now', 'Normally this happens by itself about once a minute while Video is open.', el('button', {type: 'button', class: 'btn small', onclick: function () { fetch('Video/api.php?a=scan').then(function (r) { return r.json(); }).then(function (d) { say((d.added || 0) + ' new video(s)'); loadSystem(); }, function () { say('Could not reach Video'); }); }}, 'Rescan')),
      row('Try failed thumbnails again', 'Deletes only the small "failed" marker files, so covers that failed once (for example before ffmpeg was set up) are made again.', el('button', {type: 'button', class: 'btn small', onclick: function () { fetch('Shared/status.php', {method: 'POST', body: new URLSearchParams({a: 'markers'})}).then(function (r) { return r.json(); }).then(function (d) { say((d.removed || 0) + ' marker(s) removed'); loadSystem(); }, function () { say('Failed'); }); }}, 'Retry'))
    ])];
  }});

  panes.push({id: 'about', icon: 'info', title: 'About', sub: 'Media Hub 2.0 - a private Video + Manga library that runs on your own PC.', build: function () {
    var k = function (t) { return el('span', {class: 'kbd'}, t); };
    var sc = el('div', {class: 'shortcuts'}); [['Alt + 1', 'Video'], ['Alt + 2', 'Manga'], ['Alt + 3', 'Recycle bin (opens over Video / Manga)'], ['Alt + 0', 'Hub'], ['Alt + ,', 'Settings'], ['/', 'Search (Video, Manga)'], ['S', 'Select mode on / off'], ['Ctrl + A', 'Select everything (in select mode)'], ['Shift + click', 'Select a whole range'], ['Esc', 'Close a dialog / leave select mode'], ['C', 'Chapter drawer (manga reader)']].forEach(function (p) { sc.appendChild(k(p[0])); sc.appendChild(el('span', {}, p[1])); });
    return [el('div', {class: 'panel'}, [sc]), el('p', {class: 'note', html: 'Inside Video press <span class="kbd">?</span> for its shortcuts. In the manga reader the arrow keys scroll, <span class="kbd">Ctrl</span> + <span class="kbd">↑ ↓</span> change the auto-scroll speed.'})];
  }});

  /* accounts / privacy / speed / data saver (Shared/js/settings_sec.php) */
  if (window.HubSecPanes) panes = panes.concat(HubSecPanes({el: el, row: row, grp: grp, say: say, seg: seg, ls: ls, lsSet: lsSet}));

  /* ---------- 14 small panes -> 6 tabs. Every old pane becomes a section inside its tab (old links like #system still work) ---------- */
  var byId = {}, ALIAS = {};
  panes.forEach(function (p) { byId[p.id] = p; });
  var GROUPS = [
    {id: 'appearance', icon: 'palette', title: 'Appearance', sub: 'How the hub looks and moves, and how hard it works your PC. Changes apply instantly.',
      parts: [['appearance', 'Look'], ['animations', 'Animations'], ['speed', 'Speed'], ['panels', 'Toolbar']]},
    {id: 'browsing', icon: 'film', title: 'Video & Manga', sub: 'Moving around the hub, and the defaults of the video player and the manga reader.',
      parts: [['navigation', 'Moving around'], ['video', 'Video player'], ['conv', 'Conversion & copies'], ['manga', 'Manga reader']]},
    {id: 'slow', icon: 'upload', title: 'Connection', sub: 'Help for a slow line: the server sends you smaller files, and this device decides when and in what order to fetch them.',
      parts: [['remote', 'Data saver'], ['loading', 'Loading (this device)']]},
    {id: 'protect', icon: 'shield-check', title: 'Security & Privacy', sub: 'Your account (and, for the owner, everybody else\'s), and a blur for when other people can see your screen.',
      parts: [['accounts', 'Accounts'], ['privacy', 'Privacy mode']]},
    {id: 'devices', icon: 'smartphone', title: 'This device & Sync', sub: 'What is saved in this browser, backups and resets, and keeping several devices the same.',
      parts: [['device', 'This device'], ['sync', 'Sync between devices']]},
    {id: 'about', icon: 'info', title: 'About & System', sub: 'Server check and maintenance, keyboard shortcuts, version.',
      parts: [['system', 'System'], ['about', 'About']]}
  ];
  function ownOnly(e) { if (e && e.classList) e.classList.add('ownonly'); return e; }   // roles.css hides it from members and guests (the server refuses them too)
  var ROLE = (window.HubAU && HubAU.acct && HubAU.acct.role) || 'owner', OWNER_ONLY = {conv: 1, system: 1};   // panes about storage and how the server works: only the owner sees them (the data saver, loading and look settings are everybody's own)
  GROUPS.forEach(function (g) { g.parts = g.parts.filter(function (pt) { return byId[pt[0]] && (ROLE === 'owner' || !OWNER_ONLY[pt[0]]); }); g.parts.forEach(function (pt) { ALIAS[pt[0]] = [g.id, 'sec-' + pt[0]]; }); });
  GROUPS = GROUPS.filter(function (g) { return g.parts.length; });
  GROUPS.forEach(function (g) {
    g.raw = true;
    g.onopen = function () { g.parts.forEach(function (pt) { if (byId[pt[0]].onopen) byId[pt[0]].onopen(); }); };
    g.build = function () {
      var out = [];
      if (g.parts.length > 1) out.push(el('div', {class: 'setjump'}, g.parts.map(function (pt) {
        return el('button', {type: 'button', onclick: function () { var t = document.getElementById('sec-' + pt[0]); if (t) t.scrollIntoView({behavior: 'smooth', block: 'start'}); }}, pt[1]);
      })));
      g.parts.forEach(function (pt) {
        var p = byId[pt[0]], items = p.build(), plain = items.length && items[0].className === 'panel';
        out.push(el('h3', {class: 'setsec', id: 'sec-' + p.id}, pt[1]), el('p', {class: 'setsecsub'}, p.sub));
        if (plain) items.forEach(function (n) { out.push(n); });
        else { var w = el('div', {class: 'panel'}); items.forEach(function (n) { w.appendChild(n); }); out.push(w); }
      });
      return out;
    };
  });
  panes = GROUPS;

  /* ---------- render ---------- */
  var tabs = $('tabs'), host = $('panes'), tabBtn = {}, paneEl = {};
  panes.forEach(function (p) {
    var b = el('button', {type: 'button', html: ico(p.icon) + '<span>' + p.title + '</span>', onclick: function () { open(p.id); }}); tabs.appendChild(b); tabBtn[p.id] = b;
    var sec = el('section', {class: 'pane', id: 'pane-' + p.id}, [el('h2', {}, p.title), el('p', {class: 'sub'}, p.sub)]);
    var items = p.build(); var wrap = p.raw || (items.length && items[0].className === 'panel') ? null : el('div', {class: 'panel'});
    if (wrap) { items.forEach(function (i) { wrap.appendChild(i); }); sec.appendChild(wrap); } else items.forEach(function (i) { sec.appendChild(i); });
    host.appendChild(sec); paneEl[p.id] = sec;
  });
  function open(id) {
    var secId = null;
    if (!paneEl[id] && ALIAS[id]) { secId = ALIAS[id][1]; id = ALIAS[id][0]; }   // an old address such as #system or #animations: open its tab and jump to its section
    if (!paneEl[id]) id = 'appearance';
    panes.forEach(function (p) { paneEl[p.id].classList.toggle('on', p.id === id); tabBtn[p.id].classList.toggle('on', p.id === id); });
    history.replaceState(null, '', '#' + id); var p = panes.filter(function (x) { return x.id === id; })[0]; if (p.onopen) p.onopen();
    var t = secId && document.getElementById(secId); if (t) t.scrollIntoView(); else scrollTo(0, 0);
  }
  refreshAll(); open(location.hash.slice(1));
  addEventListener('hashchange', function () { open(location.hash.slice(1)); });
  /* the Back button returns to the page you came from (a section keeps its place), otherwise to the Hub */
  $('back').onclick = function (e) { if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1 && !/settings\.php/.test(document.referrer)) { e.preventDefault(); history.back(); } };
})();
</script>
</body>
</html>
