/* Media Hub - shared layer. Loaded by the hub, the settings page, Video and Manga (put it FIRST in <head>).
   - applies your settings everywhere: theme, accent colour, card size / spacing / titles, tag colours
   - puts the  [Hub | Video | Manga]  switcher into the header and the menu drawer (theme, refresh, section actions) next to it
   - remembers where you were in each section
   - shortcuts: Alt+1 Video - Alt+2 Manga - Alt+3 Recycle bin - Alt+0 Hub - Alt+, Settings
   window.Hub = {cfg, set(patch), reset(), target(section), section(), base, DEF, KEY, ACCENTS, TAGK, theme(), menu(items), openMenu(), toast(msg)} */
(function () {
  'use strict';
  var D = document, H = D.documentElement, SCR = D.currentScript, KEY = 'hub:v1';
  var DEF = {theme: 'dark', accent: '#d97757', bg: 'plain', bgq: 'smooth', mq: 'normal', stickyTags: true, anBg: true, anRing: true, anCardHl: true, anMq: true, anPage: true, anZoom: true, anSkel: true, anUi: true, anCards: true, bgc1: '#d97757', bgc2: '#313131', motion: true, density: 'normal', switcher: true, keys: true, start: 'hub', restore: true,
             gap: 'normal', titles: 2, blur: 0, glass: 100, tagLook: 'solid', tagCounts: true, tagColors: {}, vsort: '', msort: ''};
  var ACCENTS = ['#d97757', '#c96442', '#dd9a6d', '#b78362', '#7f9c8b', '#8f86b1', '#c393a1'];
  /* tag kinds and their default colours (Video: folder / category / character / own; Manga: language / category / { } tag / [ ] other / character / own) */
  var TAGK = [['folder', 'Folder', 'Video: the top folder', '#8fa8b8'], ['lang', 'Language', 'Manga: [English], [Japanese]…', '#9aa4ae'], ['cat', 'Category', 'Video: folders in between · Manga: ( )', '#b29a8b'],
              ['char', 'Character', 'Video: the video’s own folder · Manga: the title', '#c49599'], ['mtag', 'Tag { }', 'Manga: { } in the folder name', '#8fab99'],
              ['other', 'Other [ ]', 'Manga: artist, circle, digital…', '#c1a574'], ['own', 'My tags', 'Tags you added yourself', '#ca8e6d']];

  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  function pathOf(u) { try { return new URL(u, location.href).pathname; } catch (e) { return u; } }
  var BP = pathOf(((SCR && SCR.src) || location.href).replace(/Shared\/js\/hub\.php.*$/i, ''));   // folder that holds index.php, e.g. "/media/"

  var stored = null; try { stored = JSON.parse(ls(KEY) || 'null'); } catch (e) {}
  if (stored && typeof stored !== 'object') stored = null;
  var cfg = Object.assign({}, DEF, stored || {});
  if (!cfg.tagColors || typeof cfg.tagColors !== 'object') cfg.tagColors = {};
  function norm() {
    if (!cfg.tagColors || typeof cfg.tagColors !== 'object') cfg.tagColors = {};
    if (!/^#[0-9a-f]{6}$/i.test(cfg.accent || '') || /^#3b82f6$/i.test(cfg.accent || '')) cfg.accent = DEF.accent;   // migrate the old blue default to the warm one
    cfg.bg = 'plain';   // the interface has one flat canvas now
    cfg.bgc1 = DEF.bgc1; cfg.bgc2 = DEF.bgc2;
    cfg.blur = 0; cfg.glass = 100; cfg.tagLook = 'solid';
    if (['slow', 'normal', 'fast'].indexOf(cfg.mq) < 0) cfg.mq = 'normal';
    if (['full', 'smooth', 'eco'].indexOf(cfg.bgq) < 0) cfg.bgq = 'smooth';
    ['stickyTags', 'anBg', 'anRing', 'anCardHl', 'anMq', 'anPage', 'anZoom', 'anSkel', 'anUi', 'anCards'].forEach(function (k) { cfg[k] = cfg[k] !== false && cfg[k] !== 0 && cfg[k] !== '0'; });   // every animation is on unless switched off (Settings > Animations)
  }
  norm();
  var num = function (v, a, b, d) { v = +v; return isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };   // a bad value saved by hand must not break the page
  if (!stored) {   // first run: adopt what Video / Manga / the old hub already remembered
    if ((ls('vt') || ls('manga_theme')) === 'light') cfg.theme = 'light';
    if (ls('hubfx') === '0') cfg.motion = false;
  }
  function save() { ls(KEY, JSON.stringify(cfg)); ls('hubfx', cfg.motion ? '1' : '0'); }
