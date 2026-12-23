/* Media Hub - shared layer. Loaded by the hub, the settings page, Video and Manga (put it FIRST in <head>).
   - applies your settings everywhere: theme, accent colour, background, animations, card size / spacing / titles,
     glass blur + transparency, tag colours and tag look
   - puts the  [Hub | Video | Manga]  switcher into the header and the menu drawer (theme, refresh, section actions) next to it
   - remembers where you were in each section
   - shortcuts: Alt+1 Video - Alt+2 Manga - Alt+3 Recycle bin - Alt+0 Hub - Alt+, Settings
   window.Hub = {cfg, set(patch), reset(), target(section), section(), base, DEF, KEY, ACCENTS, TAGK, theme(), menu(items), openMenu(), toast(msg)} */
(function () {
  'use strict';
  var D = document, H = D.documentElement, SCR = D.currentScript, KEY = 'hub:v1';
  var DEF = {theme: 'dark', accent: '#3b82f6', bg: 'plain', bgq: 'smooth', mq: 'normal', stickyTags: true, anBg: true, anRing: true, anCardHl: true, anMq: true, anPage: true, anZoom: true, anSkel: true, anUi: true, anCards: true, bgc1: '#6a11cb', bgc2: '#2575fc', motion: true, density: 'normal', switcher: true, keys: true, start: 'hub', restore: true,
             gap: 'normal', titles: 2, blur: 16, glass: 72, tagLook: 'glass', tagCounts: true, tagColors: {}, vsort: '', msort: ''};
  var ACCENTS = ['#00adb5', '#3b82f6', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#ef4444'];
  /* tag kinds and their default colours (Video: folder / category / character / own; Manga: language / category / { } tag / [ ] other / character / own) */
  var TAGK = [['folder', 'Folder', 'Video: the top folder', '#38bdf8'], ['lang', 'Language', 'Manga: [English], [Japanese]…', '#38bdf8'], ['cat', 'Category', 'Video: folders in between · Manga: ( )', '#a78bfa'],
              ['char', 'Character', 'Video: the video’s own folder · Manga: the title', '#f472b6'], ['mtag', 'Tag { }', 'Manga: { } in the folder name', '#34d399'],
              ['other', 'Other [ ]', 'Manga: artist, circle, digital…', '#fbbf24'], ['own', 'My tags', 'Tags you added yourself', '#facc15']];

  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  function pathOf(u) { try { return new URL(u, location.href).pathname; } catch (e) { return u; } }
  var BP = pathOf(((SCR && SCR.src) || location.href).replace(/Shared\/js\/hub\.js.*$/i, ''));   // folder that holds index.php, e.g. "/media/"

  var stored = null; try { stored = JSON.parse(ls(KEY) || 'null'); } catch (e) {}
  if (stored && typeof stored !== 'object') stored = null;
  var cfg = Object.assign({}, DEF, stored || {});
  if (!cfg.tagColors || typeof cfg.tagColors !== 'object') cfg.tagColors = {};
  function norm() {
    if (!cfg.tagColors || typeof cfg.tagColors !== 'object') cfg.tagColors = {};
    if (cfg.bg !== 'gradient' && cfg.bg !== 'plain') cfg.bg = 'gradient';   // the animated backgrounds (Galaxy, Sparkles, Fireflies, Beams, Aurora) are gone: they become the still Gradient
    if (['slow', 'normal', 'fast'].indexOf(cfg.mq) < 0) cfg.mq = 'normal';
    if (['full', 'smooth', 'eco'].indexOf(cfg.bgq) < 0) cfg.bgq = 'smooth';
    ['stickyTags', 'anBg', 'anRing', 'anCardHl', 'anMq', 'anPage', 'anZoom', 'anSkel', 'anUi', 'anCards'].forEach(function (k) { cfg[k] = cfg[k] !== false && cfg[k] !== 0 && cfg[k] !== '0'; });   // every animation is on unless switched off (Settings > Animations)
    ['bgc1', 'bgc2'].forEach(function (k) { if (!/^#[0-9a-f]{6}$/i.test(cfg[k] || '')) cfg[k] = DEF[k]; });
  }
  norm();
  var num = function (v, a, b, d) { v = +v; return isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };   // a bad value saved by hand must not break the page
  if (!stored) {   // first run: adopt what Video / Manga / the old hub already remembered
    if ((ls('vt') || ls('manga_theme')) === 'light') cfg.theme = 'light';
    if (ls('hubfx') === '0') cfg.motion = false;
  }
  function save() { ls(KEY, JSON.stringify(cfg)); ls('hubfx', cfg.motion ? '1' : '0'); }

  /* ---------- section helpers ---------- */
  var SECT = {video: {name: 'Video', icon: 'film', dir: 'Video/', key: 1}, manga: {name: 'Manga', icon: 'book-open', dir: 'Manga/', key: 2}};
  function section(at) {
    var p = (at || location.pathname).toLowerCase(), b = BP.toLowerCase();
    if (p.indexOf(b + 'video/') === 0) return 'video';
    if (p.indexOf(b + 'manga/') === 0) return 'manga';
    if (p.indexOf(b + 'bin.php') === 0) return 'bin';
    return /settings\.php$/.test(p) ? 'settings' : 'hub';
  }
  var sec = section();
  function target(s) {
    if (s === 'hub') return BP + 'index.php?home=1';
    if (s === 'settings') return BP + 'settings.php';
    if (s === 'bin') return BP + 'bin.php';
    var root = BP + SECT[s].dir, last = cfg.restore ? ls('hub_last_' + s) : null;
    return last && last.toLowerCase().indexOf(root.toLowerCase()) === 0 ? last : root;
  }
  function remember() {   // where you are in Video / Manga, so switching back puts you right there
    if (sec !== 'video' && sec !== 'manga') return;
    ls('hub_last_' + sec, location.pathname + location.search + location.hash); ls('hub_lastsec', sec);
  }

  /* ---------- theme ---------- */
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : {matches: false};
  function theme() { return cfg.theme === 'auto' ? (mq.matches ? 'light' : 'dark') : cfg.theme; }
  function applyTheme() {
    var t = theme(); if (H.dataset.theme !== t) H.dataset.theme = t;
    ls('vt', t); ls('manga_theme', t);                       // the keys Video and Manga read
    if (D.body) D.body.classList.toggle('light-mode', t === 'light');
    var m = D.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'light' ? '#eef1f8' : '#04050d';
  }

  /* ---------- accent, card size ---------- */
  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255; var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0, d = mx - mn;
    if (d) { s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
    return {h: h, s: s, l: l};
  }
  function hsl2hex(h, s, l) {
    function f(p, q, t) { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }
    var q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q, c = [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)];
    return '#' + c.map(function (x) { var n = Math.round(x * 255).toString(16); return n.length < 2 ? '0' + n : n; }).join('');
  }
  function accent(shift) {   // dark colours are lightened: the sections print black text on the accent
    var m = /^#?([0-9a-f]{6})$/i.exec(cfg.accent || ''), n = parseInt((m ? m[1] : DEF.accent.slice(1)), 16), o = rgb2hsl(n >> 16 & 255, n >> 8 & 255, n & 255);
    if (o.l < .3) o.l = .42; return hsl2hex(o.h, o.s, Math.max(0, Math.min(1, o.l + (shift || 0))));
  }
  var DENS = {video: {compact: ['120px', '200px'], large: ['190px', '340px']}, manga: {compact: ['105px', '160px'], large: ['175px', '270px']}};
  var GAPS = {tight: '8px', normal: '14px', airy: '22px'};
  var style = D.createElement('style'); style.id = 'hub-style'; (D.head || H).appendChild(style);
  function applyStyle() {
    var a = accent(), css = ':root,html body,html body.light-mode{--acc:' + a + '!important;--accent:' + a + '!important;--accent-hover:' + accent(-.08) + '!important;--hub-acc:' + a + '!important}';
    var d = DENS[sec] && DENS[sec][cfg.density];
    if (d) css += 'html{--min:' + d[0] + '!important}@media(min-width:700px){html{--min:' + d[1] + '!important}}';
    var v = ['--hub-gap:' + (GAPS[cfg.gap] || GAPS.normal), '--hub-clamp:' + num(cfg.titles, 0, 3, 2), '--hub-blur:' + num(cfg.blur, 0, 40, 16) + 'px', '--hub-glass:' + num(cfg.glass, 30, 100, 72) + '%', '--hub-bgc1:' + cfg.bgc1, '--hub-bgc2:' + cfg.bgc2];
    TAGK.forEach(function (k) { var c = cfg.tagColors[k[0]]; v.push('--k-' + k[0] + ':' + (/^#[0-9a-f]{6}$/i.test(c || '') ? c : k[3])); });
    style.textContent = css + 'html:root{' + v.join(';') + '}';   // html:root outranks the plain :root defaults of the stylesheets that load after this tag
  }
  function applyClasses() {
    H.classList.toggle('nofx', !cfg.motion);
    ['gradient', 'plain'].forEach(function (b) { H.classList.toggle('bg-' + b, cfg.bg === b); });
    ['glass', 'solid', 'outline'].forEach(function (t) { H.classList.toggle('tag-' + t, (cfg.tagLook || 'glass') === t); });
    H.classList.toggle('notitles', +cfg.titles === 0);
    H.classList.toggle('nocounts', !cfg.tagCounts);
    H.classList.toggle('noblur', +cfg.blur === 0);
    [['anBg', 'bg'], ['anRing', 'ring'], ['anCardHl', 'cardhl'], ['anMq', 'mq'], ['anPage', 'page'], ['anZoom', 'zoom'], ['anSkel', 'skel'], ['anUi', 'ui'], ['anCards', 'cards']].forEach(function (p) { H.classList.toggle('an-' + p[1] + '-off', !cfg[p[0]]); });
    H.classList.toggle('sticky-tags-off', !cfg.stickyTags);
    H.classList.remove('bg-moving');   // nothing moves behind the page any more
    ['full', 'smooth', 'eco'].forEach(function (q) { H.classList.toggle('bgq-' + q, cfg.bgq === q); });
  }
  function apply() { applyTheme(); applyStyle(); applyClasses(); }
  function fire() { try { dispatchEvent(new CustomEvent('hub:change', {detail: cfg})); } catch (e) {} }
  function set(patch) { Object.assign(cfg, patch); save(); apply(); fire(); }
  function reset() { cfg = Object.assign({}, DEF, {tagColors: {}}); window.Hub.cfg = cfg; ls(KEY, null); ls('hubfx', null); apply(); fire(); }

  H.classList.add('hubjs'); apply();
  /* Back / Forward: the browser may hand back the OLD page (bfcache) with the old look - and another tab may change the look: re-read what is saved */
  function reread() {
    var s = null; try { s = JSON.parse(ls(KEY) || 'null'); } catch (e) {}
    if (!s || typeof s !== 'object') return;
    cfg = Object.assign({}, DEF, s); norm(); window.Hub.cfg = cfg; apply(); fire();
  }
  addEventListener('pageshow', function (e) { if (e.persisted) reread(); });
  addEventListener('storage', function (e) { if (e.key === KEY) reread(); });
  if (!D.querySelector('link[rel~=icon]')) { var fi = D.createElement('link'); fi.rel = 'icon'; fi.href = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%2300adb5'/%3E%3Cstop offset='.55' stop-color='%238b5cf6'/%3E%3Cstop offset='1' stop-color='%23ec4899'/%3E%3C/linearGradient%3E%3C/defs%3E%3Ccircle cx='16' cy='16' r='11' fill='none' stroke='url(%23g)' stroke-width='6'/%3E%3C/svg%3E"; (D.head || H).appendChild(fi); }
  if (mq.addEventListener) mq.addEventListener('change', function () { if (cfg.theme === 'auto') applyTheme(); });

  /* a theme button inside Video / Manga becomes the new global theme */
  function fromSection(t) { if (t && t !== theme()) { cfg.theme = t; save(); applyTheme(); fire(); } }
  new MutationObserver(function () { fromSection(H.dataset.theme); }).observe(H, {attributes: true, attributeFilter: ['data-theme']});

  /* ---------- switcher in the header ---------- */
  function ico(n) { return '<svg class="ic"><use href="#i-' + n + '"/></svg>'; }
  function buildSwitcher() {
    var old = D.querySelector('.hubl'); if (!old || !cfg.switcher || D.querySelector('.hubsw')) return;
    var w = D.createElement('div'); w.className = 'hubsw'; w.setAttribute('role', 'navigation'); w.setAttribute('aria-label', 'Sections');
    w.innerHTML = '<a class="hubsw-home" href="' + target('hub') + '" title="Hub (Alt+0)" aria-label="Hub">' + ico('layout-grid') + '</a>' +
      ['video', 'manga'].map(function (s) {
        var on = sec === s;
        return '<a href="' + (on ? BP + SECT[s].dir : target(s)) + '" data-s="' + s + '" class="' + (on ? 'on' : '') + '" title="' + SECT[s].name + ' (Alt+' + SECT[s].key + ')"' + (on ? ' aria-current="page"' : '') + '>' + ico(SECT[s].icon) + '<span>' + SECT[s].name + '</span></a>';
      }).join('');
    old.replaceWith(w);
  }

  /* ---------- the menu drawer: navigation, theme, refresh and the section's own actions, in one place ----------
     It is a side sheet on <body> (not inside the header: the header's backdrop-filter would trap a fixed child).
     Sections add their actions with Hub.menu([{icon, label, hint, run}]). "Refresh" fires a cancelable
     'hub:refresh' event: a section that can refresh in place (Video rescans, Manga re-reads the folder) calls preventDefault. */
  var menuItems = [], menu = null, menuBtn = null, menuBack = null;
  function toast(m) {
    if (window.VIsland) { VIsland.notify(m); return; }
    var t = D.getElementById('toast'); if (!t) { t = D.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); D.body.appendChild(t); }
    t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 2600);
  }
  function paintMenu() {
    if (!menu) return;
    var box = menu.querySelector('.hd-own'), lbl = menu.querySelector('.hd-ownlbl');
    box.innerHTML = ''; lbl.hidden = box.hidden = !menuItems.length;
    menuItems.forEach(function (it, i) {
      var b = D.createElement('button'); b.type = 'button'; b.className = 'hm-act' + (it.on && it.on() ? ' on' : ''); b.dataset.i = i;
      b.innerHTML = ico(it.icon || 'sparkle') + '<span></span>' + (it.hint ? '<em></em>' : '');
      b.querySelector('span').textContent = it.label; if (it.hint) b.querySelector('em').textContent = it.hint;
      box.appendChild(b);
    });
    var t = theme();
    menu.querySelectorAll('.hd-theme button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === cfg.theme); b.setAttribute('aria-pressed', String(b.dataset.t === cfg.theme)); });
    var fx = menu.querySelector('.hd-fx'); fx.classList.toggle('on', !!cfg.motion); fx.setAttribute('aria-checked', String(!!cfg.motion));
    menu.querySelector('.hd-theme').title = 'Showing: ' + t;
  }
  function closeMenu(keepFocus) {
    if (!menu || menu.hidden) return;
    menu.hidden = true; H.classList.remove('hm-on'); menuBtn && menuBtn.setAttribute('aria-expanded', 'false');
    if (!keepFocus && menuBack && menuBack.focus) menuBack.focus();
  }
  function openMenu() {
    if (!menu) return;
    menuBack = D.activeElement; paintMenu(); menu.hidden = false; H.classList.add('hm-on'); menuBtn && menuBtn.setAttribute('aria-expanded', 'true');
    setTimeout(function () { var f = menu.querySelector('.hm-go.on') || menu.querySelector('.hm-go'); f && f.focus(); }, 40);
  }
  function buildDrawer() {
    var head = D.querySelector('header.glass, .mhead, .hubbar'); if (!head || D.getElementById('hubmenu')) return;
    var right = head.querySelector('.hright') || head;
    menuBtn = D.createElement('button');
    menuBtn.id = 'hubmenuBtn'; menuBtn.type = 'button'; menuBtn.className = 'hubmenu-btn'; menuBtn.title = 'Menu';
    menuBtn.setAttribute('aria-label', 'Menu'); menuBtn.setAttribute('aria-haspopup', 'dialog'); menuBtn.setAttribute('aria-expanded', 'false'); menuBtn.setAttribute('aria-controls', 'hubmenu');
    menuBtn.innerHTML = ico('menu');
    right.appendChild(menuBtn);

    var here = sec === 'video' || sec === 'manga' ? SECT[sec] : {name: sec === 'settings' ? 'Settings' : sec === 'bin' ? 'Recycle bin' : 'Media Hub', icon: sec === 'settings' ? 'settings' : sec === 'bin' ? 'trash-2' : 'layout-grid'};
    var go = function (href, icon, label, key, on) { return '<a class="hm-go' + (on ? ' on' : '') + '" href="' + href + '"' + (on ? ' aria-current="page"' : '') + '>' + ico(icon) + '<span>' + label + '</span>' + (key ? '<em>' + key + '</em>' : '') + '</a>'; };
    var binSec = sec === 'manga' ? 'manga' : 'videos';
    menu = D.createElement('div');
    menu.id = 'hubmenu'; menu.className = 'hubmenu'; menu.hidden = true;
    menu.innerHTML = '<div class="hm-scrim"></div>' +
      '<aside class="hdrawer" role="dialog" aria-modal="true" aria-label="Menu">' +
      '<div class="hd-head"><span class="hd-ic">' + ico(here.icon) + '</span><span class="hd-t"><b>' + here.name + '</b><small>Media Hub</small></span><button type="button" class="hd-x" aria-label="Close menu">' + ico('x') + '</button></div>' +
      '<div class="hd-body">' +
      '<p class="hd-lbl">Go to</p><nav class="hd-list" aria-label="Sections">' +
      go(target('hub'), 'layout-grid', 'Hub', 'Alt 0', sec === 'hub') +
      ['video', 'manga'].map(function (s) { return go(sec === s ? BP + SECT[s].dir : target(s), SECT[s].icon, SECT[s].name, 'Alt ' + SECT[s].key, sec === s); }).join('') +
      (sec === 'video' || sec === 'manga' ? '<button type="button" class="hm-go hm-bin" data-bin="' + binSec + '">' + ico('trash-2') + '<span>Recycle bin</span><em>Alt 3</em></button>' : go(target('bin'), 'trash-2', 'Recycle bin', 'Alt 3', sec === 'bin')) +
      go(target('settings'), 'settings', 'Settings', 'Alt ,', sec === 'settings') +
      '</nav>' +
      '<p class="hd-lbl hd-ownlbl" hidden>' + (sec === 'video' || sec === 'manga' ? 'In ' + here.name : 'This page') + '</p><div class="hd-list hd-own" hidden></div>' +
      '<p class="hd-lbl">Look</p>' +
      '<div class="hd-row"><span>' + ico('sun-moon') + 'Theme</span><span class="hd-seg hd-theme" role="group" aria-label="Theme"><button type="button" data-t="dark">Dark</button><button type="button" data-t="light">Light</button><button type="button" data-t="auto">Auto</button></span></div>' +
      '<div class="hd-row"><span>' + ico('sparkles') + 'Animations</span><button type="button" class="tog hd-fx" role="switch" aria-label="Animations"></button></div>' +
      '<div class="hd-list"><button type="button" class="hm-act hm-reload">' + ico('refresh-cw') + '<span>Refresh</span><em>' + (sec === 'video' ? 'looks for new videos' : sec === 'manga' ? 'reads the folder again' : 'reloads the page') + '</em></button></div>' +
      '</div></aside>';
    D.body.appendChild(menu);

    menuBtn.onclick = function () { menu.hidden ? openMenu() : closeMenu(); };
    menu.querySelector('.hm-scrim').onclick = function () { closeMenu(); };
    menu.querySelector('.hd-x').onclick = function () { closeMenu(); };
    menu.addEventListener('click', function (e) {
      var t = e.target.closest('button,a'); if (!t) return;
      if (t.dataset.t) { set({theme: t.dataset.t}); paintMenu(); return; }
      if (t.classList.contains('hd-fx')) { set({motion: !cfg.motion}); paintMenu(); return; }
      if (t.classList.contains('hm-reload')) {
        closeMenu(true); var ev; try { ev = new CustomEvent('hub:refresh', {cancelable: true}); } catch (x) { ev = null; }
        if (!ev || dispatchEvent(ev)) location.reload();   // nobody refreshed in place: reload the page
        return;
      }
      if (t.classList.contains('hm-bin')) { closeMenu(true); if (window.BinPanel) { e.preventDefault(); window.BinPanel.open(t.dataset.bin); } else location.href = target('bin'); return; }
      if (t.dataset.i != null) { var it = menuItems[+t.dataset.i]; closeMenu(true); if (it && it.run) it.run(); return; }
      if (t.classList.contains('hm-go')) closeMenu(true);
    });
    menu.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); return; }
      var it = [].slice.call(menu.querySelectorAll('.hdrawer a,.hdrawer button')).filter(function (x) { return x.offsetParent !== null; });
      if (e.key === 'Tab' && it.length) {   // keep the keyboard inside the open drawer
        var i0 = it.indexOf(D.activeElement);
        if (e.shiftKey && i0 <= 0) { it[it.length - 1].focus(); e.preventDefault(); } else if (!e.shiftKey && i0 === it.length - 1) { it[0].focus(); e.preventDefault(); }
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      var i = it.indexOf(D.activeElement), n = i < 0 ? 0 : e.key === 'ArrowDown' ? (i + 1) % it.length : (i - 1 + it.length) % it.length;
      it[n] && it[n].focus(); e.preventDefault();
    });
    addEventListener('hub:change', paintMenu);
    paintMenu();
  }
  function addMenu(items) { menuItems = menuItems.concat(items || []); paintMenu(); }

  D.addEventListener('DOMContentLoaded', function () {
    applyTheme(); buildSwitcher(); buildDrawer();
    if (D.body) new MutationObserver(function () { fromSection(D.body.classList.contains('light-mode') ? 'light' : 'dark'); }).observe(D.body, {attributes: true, attributeFilter: ['class']});
  });
  /* ---------- switching sections: a short directional cross-fade of the page content ----------
     No full-screen cover and nothing hidden on <html>, so the new page is readable and clickable from the
     first frame, and nothing can survive into the back/forward cache to cover it later. */
  var NKEY = 'hub:navdir';
  var NAVORDER = {hub: 0, bin: 1, settings: 1, video: 2, manga: 3};   // which way "further along" is
  function navMark(v) { try { sessionStorage.setItem(NKEY, v); } catch (e) {} }
  function navRead() { try { return sessionStorage.getItem(NKEY); } catch (e) { return null; } }
  function navDrop() { try { sessionStorage.removeItem(NKEY); } catch (e) {} }
  function navShift(f, t) {   // the direction the new page slides in from: forward = from the right
    var d = (NAVORDER[t] || 0) - (NAVORDER[f] || 0);
    return d > 0 ? '16px,0px' : d < 0 ? '-16px,0px' : '0px,10px';   // sideways inside a section: just a small rise
  }
  function navSet(v) { var q = v.split(','); H.style.setProperty('--navx', q[0]); H.style.setProperty('--navy', q[1]); }
  function navClean() {
    H.classList.remove('nav-out', 'nav-in');
    H.style.removeProperty('--navx'); H.style.removeProperty('--navy');
  }
  function navRoot() { return D.querySelector('main, .setwrap'); }   // the scrolling content of any page of the hub

  var NAVSEL = '.hubsw a, .hubl, .brand, .wmain[data-go], [data-nav]';   // not .ibtn.back: that one does history.back() itself
  D.addEventListener('click', function (e) {
    if (!cfg.motion || !cfg.anPage || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest ? e.target.closest(NAVSEL) : null;
    if (!a || !a.href) return;
    var u; try { u = new URL(a.href, location.href); } catch (err) { return; }
    if (u.origin !== location.origin || u.pathname === location.pathname) return;
    e.preventDefault();
    navMark(sec + '>' + section(u.pathname));
    if (!navRoot()) { location.href = a.href; return; }
    navSet('0px,0px'); H.classList.add('nav-out');     // the content fades where it stands; the header stays, so you see where you are going
    setTimeout(function () { location.href = a.href; }, 140);
  }, true);

  var navPending = cfg.motion && cfg.anPage ? navRead() : null;
  if (navPending) navDrop();          // consumed exactly once, below - it can never replay on an unrelated page
  if (navPending) D.addEventListener('DOMContentLoaded', function () {
    var root = navRoot(); if (!root) return navClean();
    navSet(navShift.apply(null, navPending.split('>')));
    H.classList.add('nav-in');
    var done = function () { navClean(); };
    root.addEventListener('animationend', done, {once: true});
    setTimeout(done, 700);           // if the animation never fires the page is still left in a good state
  }); else navDrop();
  addEventListener('pagehide', function () { navClean(); if (navPending) { navPending = null; navDrop(); } });
  addEventListener('pageshow', function (e) { if (e.persisted) navClean(); });
  /* ---------- focus-cards privacy lock toggle ---------- */
  function initFocusLock() {
    D.querySelectorAll('.focus-grid').forEach(function (grid) {
      var btn = D.createElement('button');
      btn.className = 'focus-lock-btn';
      btn.innerHTML = '<svg class="ic"><use href="#i-lock"/></svg><span>Privacy</span>';
      btn.onclick = function () {
        grid.classList.toggle('privacy-locked');
        var locked = grid.classList.contains('privacy-locked');
        btn.classList.toggle('on', locked);
        btn.querySelector('span').textContent = locked ? 'Public' : 'Privacy';
        btn.querySelector('use').setAttribute('href', locked ? '#i-unlock' : '#i-lock');
      };
      grid.prepend(btn);
    });
  }
  D.addEventListener('DOMContentLoaded', initFocusLock);
  /* ---------- remember place + shortcuts ---------- */
  remember(); addEventListener('hashchange', remember); addEventListener('pagehide', remember);
  D.addEventListener('visibilitychange', function () { if (D.hidden) remember(); });
  addEventListener('keydown', function (e) {
    if (!cfg.keys || !e.altKey || e.ctrlKey || e.metaKey) return;
    var t = e.target; if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    var go = {Digit1: 'video', Numpad1: 'video', Digit2: 'manga', Numpad2: 'manga', Digit0: 'hub', Numpad0: 'hub', Comma: 'settings', Digit3: 'bin', Numpad3: 'bin'}[e.code];
    if (!go) return;
    e.preventDefault(); e.stopImmediatePropagation();      // Alt+1 must not also "jump to 10 %" in the player
    if (go === 'bin' && (sec === 'video' || sec === 'manga') && window.BinPanel) { closeMenu(true); window.BinPanel.open(sec === 'manga' ? 'manga' : 'videos'); return; }   // the bin opens over the page
    if (go !== sec) { remember(); location.href = target(go); }
  }, true);

  window.Hub = {cfg: cfg, set: set, reset: reset, target: target, section: section, base: BP, DEF: DEF, KEY: KEY, ACCENTS: ACCENTS, TAGK: TAGK, theme: theme, accent: accent, SECT: SECT,
    menu: addMenu, openMenu: function () { openMenu(); }, closeMenu: function () { closeMenu(); }, toast: toast};

  /* the island (notifications, volume, brightness, speed): Shared/js/island.js + island.css, loaded on every page that has the hub script */
  (function () {
    var v = (((SCR && SCR.src) || '').match(/[?&]v=([^&]+)/) || [])[1] || '', q = v ? '?v=' + v : '';
    var l = D.createElement('link'); l.rel = 'stylesheet'; l.href = BP + 'Shared/css/island.css' + q; D.head.appendChild(l);
    var j = D.createElement('script'); j.src = BP + 'Shared/js/island.js' + q; j.async = false; D.head.appendChild(j);
  })();

  /* which way the page slides (the CSS is at the end of hub.css): Hub = 0, Video = 1, Manga = 2; any other page (settings, bin) just switches */
  (function () {
    var base = BP.toLowerCase();
    function idx(u) {
      var p; try { p = new URL(u, location.href).pathname.toLowerCase(); } catch (e) { return -1; }
      if (p.indexOf(base + 'video/') === 0 || p === base + 'video') return 1;
      if (p.indexOf(base + 'manga/') === 0 || p === base + 'manga') return 2;
      if (p === base || p === base + 'index.php') return 0;
      return -1;
    }
    function dir(from, to) {
      var f = from && idx(from.url), t = to && idx(to.url);
      return (f === null || t === null || f < 0 || t < 0 || f === t) ? '' : (t > f ? 'hub-right' : 'hub-left');
    }
    function tag(e, a) {
      var vt = e.viewTransition; if (!vt) return;
      var d = a && dir(a.from, a.entry);
      if (!d || !vt.types || !vt.types.add) { try { vt.skipTransition(); } catch (x) {} return; }
      vt.types.add(d);
    }
    addEventListener('pageswap', function (e) { tag(e, e.activation); });
    addEventListener('pagereveal', function (e) { tag(e, window.navigation && navigation.activation); });
  })();
})();
