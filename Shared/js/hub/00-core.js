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
  var BP = pathOf(((SCR && SCR.src) || location.href).replace(/Shared\/js\/hub\.php.*$/i, ''));   // folder that holds index.php, e.g. "/media/"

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
