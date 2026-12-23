/* Motion polish, see Shared/css/fx.css. Pure DOM observers: the apps' own code is not touched.
   1 skeleton cards   2 card -> player / reader zoom   5 card hover highlight that slides
   between cards   6 Manga double-tap zoom   (3, the page slide, is Shared/js/hub.php + fx.css). Debug: localStorage.fxdebug='1' logs why a zoom was skipped. */
(function () {
  'use strict';
  var H = document.documentElement;
  var calm = function () { return H.classList.contains('nofx'); };
  var off = function (k) { return calm() || H.classList.contains('an-' + k + '-off'); };   // Settings > Animations: one switch per effect   // Settings > Speed "Lite" / motion off. (The OS "reduce motion" flag is no longer read here: it silently switched everything off.)
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- 1. skeleton cards while a grid is empty / shows "Loading the library..." ---------- */
  function watchGrid(grid, manga) {
    if (!grid) return;
    var timer = 0, fail = 0;
    var real = function () { return grid.querySelector('.card:not(.sk)'); };
    var loading = function () {   // nothing but our own skeleton cards in it, or the app's "Loading the library..." box
      for (var n = grid.firstElementChild; n; n = n.nextElementSibling) if (!n.classList.contains('sk') && !n.querySelector('.gspin')) return false;
      return true;
    };
    function remove() {
      clearTimeout(timer); timer = 0; clearTimeout(fail); fail = 0;
      grid.querySelectorAll('.sk').forEach(function (n) { n.remove(); });
      grid.querySelectorAll('.fxhid').forEach(function (n) { n.classList.remove('fxhid'); });
    }
    function add() {
      var cols = (getComputedStyle(grid).gridTemplateColumns || '').split(' ').length || 2, n = Math.max(6, Math.min(24, cols * 2)), h = '';
      for (var i = 0; i < n; i++) h += '<div class="card ' + (manga ? 'mcard ' : '') + 'sk" aria-hidden="true" style="--i:' + (i % 12) + '"><div class="th"></div><div class="skl"></div><div class="skl s"></div></div>';
      var sp = grid.querySelector('.gspin'); if (sp && sp.closest('.gmsg')) sp.closest('.gmsg').classList.add('fxhid');
      grid.insertAdjacentHTML('beforeend', h);
      fail = setTimeout(remove, 12000);   // never leave placeholders behind (an empty library, a lost answer)
    }
    function check() {
      if (off('skel')) { if (grid.querySelector('.sk')) remove(); return; }
      if (real() || !loading()) { if (grid.querySelector('.sk') || grid.querySelector('.fxhid')) remove(); return; }
      if (grid.querySelector('.sk') || timer) return;
      var tries = 0;
      (function arm() {   // quick answers never flash a skeleton; a grid that is not on screen yet is asked again a few times
        timer = setTimeout(function () {
          timer = 0; if (!loading() || real() || grid.querySelector('.sk')) return;
          if (grid.offsetParent) add(); else if (++tries < 20) arm();
        }, tries ? 250 : 140);
      })();
    }
    new MutationObserver(check).observe(grid, {childList: true});
    check();
  }

  /* ---------- the card you clicked: where it was, its picture, its colour ---------- */
  var last = null, zoomed = false, vwRect = null;
  document.addEventListener('click', function (e) {
    var c = e.target.closest && e.target.closest('.card'); if (!c || c.classList.contains('sk')) return;
    var th = c.querySelector('.th'); if (!th) return; var im = th.querySelector('img');
    var bg = ''; if (!im) { var m = /url\(["']?([^"')]+)/.exec(getComputedStyle(th).backgroundImage || ''); bg = m ? m[1] : ''; }
    last = {el: c, th: th, src: im ? (im.currentSrc || im.src) : bg, rect: th.getBoundingClientRect(), radius: getComputedStyle(th).borderRadius, t: Date.now()};
  }, true);

  /* ---------- 2. zoom: a ghost of the card's picture flies to the player / reader (and back) ---------- */
  function cap(from, to, fromAspect) {   // the ghost never grows past 1.4 x the card (a small thumbnail blown up to the full screen was a big, blurry flash)
    var w = Math.min(to.width, from.width * 1.4), h = fromAspect ? w * from.height / from.width : w * to.height / to.width;
    if (h > to.height) { h = to.height; if (fromAspect) w = h * from.width / from.height; }
    return {left: to.left + (to.width - w) / 2, top: to.top + (to.height - h) / 2, width: w, height: h};
  }
  function ghost(from, to, src, r0, r1, closing) {
    var g = document.createElement('div'); g.className = 'fxghost'; g.style.backgroundImage = src ? 'url("' + src.replace(/"/g, '%22') + '")' : 'linear-gradient(135deg,rgba(0,173,181,.55),rgba(80,40,160,.55))';   // no picture: a coloured card still flies
    var box = function (b, r) { return {left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px', borderRadius: r}; };
    document.body.appendChild(g);
    var d = closing ? 380 : 420, done = 0, fin = function () { if (!done) { done = 1; g.remove(); } };
    g.animate([box(from, r0), box(to, r1)], {duration: d, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards'});
    // opening: visible at the start (it IS the card), gone before it is big. closing: invisible while big, appears as it shrinks onto the card
    var o = g.animate(closing ? [{opacity: 0, offset: 0}, {opacity: 0, offset: .4}, {opacity: 1, offset: .75}, {opacity: 0, offset: 1}] : [{opacity: 1, offset: 0}, {opacity: 1, offset: .1}, {opacity: 0, offset: .5}, {opacity: 0, offset: 1}], {duration: d, easing: 'linear', fill: 'forwards'});
    o.onfinish = o.oncancel = fin; setTimeout(fin, d + 300);
  }
  var dbg = function (m) { try { if (localStorage.fxdebug) console.log('[fx] ' + m); } catch (e) {} };
  var viewport = function () { return {left: 0, top: 0, width: innerWidth, height: innerHeight}; };
  function overlay(el, isVideo) {
    if (!el) return;
    var shown = !el.hidden;
    new MutationObserver(function () {
      var now = !el.hidden; if (now === shown) return; shown = now;
      if (now) {   // opened
        var vw = isVideo ? $('vw') : null, to = vw ? vw.getBoundingClientRect() : viewport(); if (!to.width) to = viewport();
        vwRect = isVideo ? to : null;
        var why = off('zoom') ? 'Lite / reduce motion / switched off in Settings > Animations' : !last ? 'no card was clicked' : Date.now() - last.t > 8000 ? 'the card click is older than 8 s' : '';
        if (why) { dbg('zoom skipped: ' + why); zoomed = false; return; }
        zoomed = true; ghost(last.rect, cap(last.rect, to, !isVideo), last.src, last.radius, '0px', false);
      } else {   // closed
        if (!zoomed) return; zoomed = false;
        if (off('zoom') || !last || !last.th.isConnected) return;
        var now2 = last.th.getBoundingClientRect(), from = (isVideo && vwRect) ? vwRect : viewport();
        var big = cap(now2.width ? now2 : last.rect, from, !isVideo);
        if (now2.bottom < 0 || now2.top > innerHeight || !now2.width) { var m = {left: innerWidth * .35, top: innerHeight * .35, width: innerWidth * .3, height: innerHeight * .3}; ghost(big, m, last.src, '0px', last.radius, true); return; }
        ghost(big, now2, last.src, '0px', last.radius, true);
      }
    }).observe(el, {attributes: true, attributeFilter: ['hidden']});
  }

  /* ---------- 5. card hover highlight that slides from card to card (Aceternity "Card Hover Effect") ---------- */
  function hoverCards(grid) {
    if (!grid || !grid.parentElement) return;
    if (!(window.matchMedia && matchMedia('(any-hover:hover)').matches)) { dbg('card hover highlight: this device has no hover (touch only)'); return; }
    var hl = null, hideT = 0, on = false;
    function make() {
      hl = document.createElement('fx-hl'); hl.setAttribute('aria-hidden', 'true'); hl.innerHTML = '<fx-ring><fx-base></fx-base><fx-spin></fx-spin></fx-ring>'; grid.parentElement.insertBefore(hl, grid);   // the moving ring lives on the highlight
      if (getComputedStyle(grid).position === 'static') grid.style.position = 'relative';
      if (getComputedStyle(grid).zIndex === 'auto') grid.style.zIndex = '1';   // the cards stay above the highlight
    }
    function show(card) {
      if (off('cardhl')) { if (hl) hl.classList.remove('on'); return; }
      if (card.classList.contains('sk')) return;
      if (!hl || !hl.isConnected) { make(); on = false; dbg('card hover highlight: created for #' + grid.id); }
      clearTimeout(hideT);
      var r = card.getBoundingClientRect(), op = hl.offsetParent || document.documentElement, o = op.getBoundingClientRect(), pad = 11;
      var x = r.left - o.left - (op.clientLeft || 0) - pad, y = r.top - o.top - (op.clientTop || 0) - pad;
      if (op !== document.body && op !== document.documentElement) { x += op.scrollLeft; y += op.scrollTop; }
      var rad = (parseFloat(getComputedStyle(card.querySelector('.th,.fth') || card).borderTopLeftRadius) || 12) + pad;
      hl.style.cssText = 'width:' + (r.width + pad * 2) + 'px;height:' + (r.height + pad * 2) + 'px;border-radius:' + rad + 'px;transform:translate(' + x + 'px,' + y + 'px)';
      if (!on) { hl.classList.add('fxnoanim'); void hl.offsetWidth; hl.classList.remove('fxnoanim'); on = true; }   // the first card: no flight from nowhere
      hl.classList.add('on');
    }
    function hide() { hideT = setTimeout(function () { if (hl) hl.classList.remove('on'); on = false; }, 90); }
    grid.addEventListener('pointerover', function (e) { if (e.pointerType && e.pointerType !== 'mouse') return; var c = e.target.closest && e.target.closest('.card'); if (c && grid.contains(c)) show(c); });
    grid.addEventListener('pointerleave', hide);
    grid.addEventListener('pointerdown', function () { if (hl) hl.classList.remove('on'); });
  }

  /* ---------- 6. Manga reader: double-tap / double-click zooms the page column around the tapped point ---------- */
  function mangaZoom() {
    var rd = $('reader'), cv2 = $('mangaCanvas'); if (!rd || !cv2) return;
    var z = 1, ZOOM = 2.4, lastTap = 0, lx = 0, ly = 0, downX = 0, downY = 0, moved = false, stamp = 0;
    function set(nz, px, py) {
      var rect = rd.getBoundingClientRect(), ox = px - rect.left + rd.scrollLeft, oy = py - rect.top + rd.scrollTop, k = nz / z;
      z = nz; cv2.style.width = z > 1 ? (z * 100) + '%' : ''; rd.classList.toggle('fxz', z > 1);
      rd.scrollLeft = ox * k - (px - rect.left); rd.scrollTop = oy * k - (py - rect.top);
      if (!off('zoom') && rd.animate) rd.animate([{opacity: .72}, {opacity: 1}], {duration: 200, easing: 'ease-out'});
    }
    var toggle = function (x, y, touch) { if (rd.hidden) return; if (touch) stamp = Date.now(); set(z > 1 ? 1 : ZOOM, x, y); };
    rd.addEventListener('pointerdown', function (e) { downX = e.clientX; downY = e.clientY; moved = false; }, {passive: true});
    rd.addEventListener('pointermove', function (e) { if (Math.abs(e.clientX - downX) > 12 || Math.abs(e.clientY - downY) > 12) moved = true; }, {passive: true});
    rd.addEventListener('pointerup', function (e) {
      if (e.pointerType === 'mouse' || moved || e.target.closest('button,a,input')) return;
      var now = Date.now();
      if (now - lastTap < 320 && Math.abs(e.clientX - lx) < 36 && Math.abs(e.clientY - ly) < 36) { lastTap = 0; toggle(e.clientX, e.clientY, true); } else { lastTap = now; lx = e.clientX; ly = e.clientY; }
    }, {passive: true});
    rd.addEventListener('dblclick', function (e) { if (Date.now() - stamp < 500 || e.target.closest('button,a,input')) return; e.preventDefault(); toggle(e.clientX, e.clientY); });
    document.addEventListener('keydown', function (e) {   // Esc leaves the zoom first (the next Esc closes the reader); Z toggles it
      if (rd.hidden) return;
      if (e.key === 'Escape' && z > 1 && !document.querySelector('.hmodal:not([hidden])')) { e.stopImmediatePropagation(); e.preventDefault(); set(1, innerWidth / 2, innerHeight / 2); }
      else if ((e.key === 'z' || e.key === 'Z') && !($('pgv') && !$('pgv').hidden) && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) { e.preventDefault(); toggle(innerWidth / 2, innerHeight / 2); }
    }, true);
    new MutationObserver(function () { if (rd.hidden && z > 1) { z = 1; cv2.style.width = ''; rd.classList.remove('fxz'); } }).observe(rd, {attributes: true, attributeFilter: ['hidden']});
  }

  function start() {
    watchGrid($('grid'), false); watchGrid($('mgrid'), true); overlay($('player'), true); overlay($('reader'), false);
    mangaZoom(); hoverCards($('grid')); hoverCards($('mgrid')); hoverCards($('folderGrid'));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
