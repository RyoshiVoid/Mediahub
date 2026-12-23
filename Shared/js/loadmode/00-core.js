/* Loading modes for slow connections. Loaded on every page by au_head(); the choices live in Settings > Loading and are saved in THIS browser only.
   HubLoad.cfg()            the settings that are in force now
   HubLoad.src(url)         attribute text for a card picture:  <img ${HubLoad.src(url)}>   (normal mode = plain src="url")
   HubLoad.seq(imgs, opts)  controller that fetches chapter pages one after another (see below), or null when the mode is not "one after another"
   Thumbnails:  normal = the browser decides | view = only what is on screen, a few at a time, top to bottom | hover = when the mouse is over the card (touch screens: like view) | off = never */
(function () {
  'use strict';
  var KEY = 'hub_load';
  var PRESETS = {
    normal:   {thumbs: 'view',   thumbPar: 4, pages: 'seq',    pagePar: 2, gate: 1, vprev: 1, vseek: 'frames', vload: 1, vbuf: 0, vq: 'orig'},
    slow:     {thumbs: 'view',   thumbPar: 2, pages: 'seq',    pagePar: 3, gate: 1, vprev: 0, vseek: 'time',   vload: 1, vbuf: 15, vq: 'lite'},
    veryslow: {thumbs: 'hover',  thumbPar: 1, pages: 'seq',    pagePar: 1, gate: 1, vprev: 0, vseek: 'time',   vload: 1, vbuf: 30, vq: 'lite'}
  };
  function read() { try { var o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function write(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
  function hint() {   // why "Automatic" would pick the slow profile ('' = it would not)
    var AU = window.HubAU || {}, c = navigator.connection || {};
    if (AU.ds) return 'the server says this device should use the data saver';
    if (c.saveData) return 'your browser has Data Saver turned on';
    if (/^(slow-2g|2g)$/.test(c.effectiveType || '')) return 'your browser reports a very slow connection';
    return '';
  }
  var memo = null;
  function cfg() {
    if (memo) return memo;
    var s = read(), p = s.preset || 'auto', base;
    if (p === 'custom') base = Object.assign({}, PRESETS.normal, s.custom || {});
    else if (p === 'auto') base = PRESETS[hint() ? 'slow' : 'normal'];
    else base = PRESETS[p] || PRESETS.normal;
    return memo = Object.assign({}, base, {preset: p});
  }
  function save(preset, custom) { var o = {preset: preset}; if (custom) o.custom = custom; write(o); memo = null; }

