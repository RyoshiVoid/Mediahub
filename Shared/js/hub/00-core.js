/* Media Hub - shared layer. Loaded by the hub, the settings page, Video and Manga (put it FIRST in <head>).
   - applies your settings everywhere: theme, accent colour, card size / spacing / titles, tag colours
   - puts the  [Hub | Video | Manga]  switcher into the header and the menu drawer (theme, refresh, section actions) next to it
   - remembers where you were in each section
   - shortcuts: Alt+1 Video - Alt+2 Manga - Alt+3 Recycle bin - Alt+0 Hub - Alt+, Settings
   window.Hub = {cfg, set(patch), reset(), target(section), section(), base, DEF, KEY, ACCENTS, TAGK, theme(), menu(items), openMenu(), toast(msg)} */
(function () {
  'use strict';
  var D = document, H = D.documentElement, SCR = D.currentScript, KEY = 'hub:v1';
  var THEMES = [["black","Black","dark","#050505","#0c0c0d","#111113","#141416","#1e1e21","#1a1a1d","#242428","#6f9bf5"],["charcoal","Charcoal","dark","#191919","#1f1f1f","#232323","#2a2a2a","#383838","#2e2e2e","#343434","#6f9bf5"],["midnight","Midnight","dark","#070b16","#0c1222","#101729","#121a2f","#1b2540","#18213a","#222d4a","#7aa2ff"],["ocean","Ocean","dark","#04100f","#081917","#0b1f1d","#0e2523","#16332f","#122c29","#1d3d39","#4fc4c0"],["forest","Forest","dark","#070e09","#0c160f","#101c13","#132117","#1d2f21","#18281c","#263a2b","#7cc48a"],["plum","Plum","dark","#0d0812","#150e1c","#1a1223","#1e1529","#2c1f3a","#251a31","#372848","#b794f4"],["crimson","Crimson","dark","#100608","#190b0e","#1f0f13","#241216","#341b21","#2c171c","#40232a","#f2707f"],["mocha","Mocha","dark","#0f0b09","#17110e","#1d1612","#221a15","#31261f","#2a201a","#3b2e26","#d9a679"],["nord","Nord","dark","#232831","#2a303b","#2e3440","#353c4a","#434c5e","#3b4252","#465063","#88c0d0"],["neon","Neon","dark","#07060d","#0e0c18","#13101f","#171327","#231d39","#1e1930","#2f2750","#ff6ac1"],["light","Light","light","#ffffff","#fafafa","#ffffff","#f4f4f5","#e9e9ec","#eeeef0","#e2e2e6","#3f6fe0"],["sepia","Sepia","light","#f4ecdc","#efe5d1","#faf4e7","#ece2cc","#e0d3b8","#e8dcc4","#d9cbae","#94632f"],["rose","Rose","light","#fdf3f5","#faeaee","#fffafb","#f8e6ea","#f0d6dd","#f5dfe4","#ebcdd5","#c2456a"]];
  var FONTS = [["inter","Inter","'Claude Inter',system-ui,sans-serif"],["system","System","system-ui,-apple-system,Roboto,sans-serif"],["nunito","Nunito","'Nunito','Claude Inter',sans-serif"],["poppins","Poppins","'Poppins','Claude Inter',sans-serif"],["lexend","Lexend","'Lexend','Claude Inter',sans-serif"],["atkinson","Atkinson","'Atkinson','Claude Inter',sans-serif"],["serif","Serif","'Claude Serif',Georgia,serif"],["mono","Mono","'Claude Mono',monospace"]];
  var DEF = {aMode: 'always', aCards: 'rise', aTabs: 'glide', aCaret: 'glide', aComment: 'fly', aTitle: 'type', aOpen: 'zoom', aPress: 'sink', aDialog: 'auto', aMenu: 'slide', aSpeed: 'normal', aPop: 'pop', aCount: 'on', palette: 'black', font: 'inter', fsize: 100, theme: 'dark', accent: '#6f9bf5', bg: 'plain', bgq: 'smooth', mq: 'normal', stickyTags: true, anBg: true, anRing: true, anCardHl: true, anMq: true, anPage: true, anZoom: true, anSkel: true, anUi: true, anCards: true, bgc1: '#6f9bf5', bgc2: '#313131', motion: true, density: 'normal', switcher: true, keys: true, start: 'hub', restore: true,
             gap: 'normal', titles: 2, blur: 0, glass: 100, tagLook: 'solid', tagCounts: true, tagColors: {}, vsort: '', msort: ''};
  var ACCENTS = ['#6f9bf5', '#5fb8c9', '#7f9c8b', '#8f86b1', '#c393a1'];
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
    if (/^#d97757$/i.test(cfg.accent)) cfg.accent = DEF.accent;   // the old default, saved on this device
    if (!THEMES.some(function (p) { return p[0] === cfg.palette; })) cfg.palette = DEF.palette;
    if (!FONTS.some(function (f) { return f[0] === cfg.font; })) cfg.font = DEF.font;
    if ([90, 100, 112, 125].indexOf(+cfg.fsize) < 0) cfg.fsize = 100;
    cfg.bgc1 = DEF.bgc1; cfg.bgc2 = DEF.bgc2;
    cfg.blur = 0; cfg.glass = 100; cfg.tagLook = 'solid';
    if (['slow', 'normal', 'fast'].indexOf(cfg.mq) < 0) cfg.mq = 'normal';
    if (['full', 'smooth', 'eco'].indexOf(cfg.bgq) < 0) cfg.bgq = 'smooth';
    ['stickyTags', 'anBg', 'anRing', 'anCardHl', 'anMq', 'anPage', 'anZoom', 'anSkel', 'anUi', 'anCards'].forEach(function (k) { cfg[k] = cfg[k] !== false && cfg[k] !== 0 && cfg[k] !== '0'; });   // every animation is on unless switched off (Settings > Animations)
  }
  norm();
  // once: movement was following the device's "reduce motion" switch, which silently turned it off on phones (Settings > Animations changes it back)
  if (!ls('hub_motion_on')) { if (cfg.aMode === 'system') { cfg.aMode = 'always'; if (stored) ls(KEY, JSON.stringify(cfg)); } ls('hub_motion_on', '1'); }
  var num = function (v, a, b, d) { v = +v; return isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };   // a bad value saved by hand must not break the page
  if (!stored) {   // first run: adopt what Video / Manga / the old hub already remembered
    if ((ls('vt') || ls('manga_theme')) === 'light') cfg.theme = 'light';
    if (ls('hubfx') === '0') cfg.motion = false;
  }
  function save() { ls(KEY, JSON.stringify(cfg)); ls('hubfx', cfg.motion ? '1' : '0'); }
