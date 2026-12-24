// Settings in a window over any page, swipe to close, cover zoom, favourite pop, counting numbers.
(function () {
  var H = window.Hub, R = document.documentElement;
  if (!H) return;
  function still() { return R.classList.contains('nofx') || R.classList.contains('m-still') || !Element.prototype.animate; }
  function ms(n) { return n * ({fast: .7, relaxed: 1.5}[R.dataset.mspeed] || 1); }
  var EASE = 'cubic-bezier(.22,1,.36,1)';

  /* ---------- settings window ---------- */
  var box = null, pushed = false;
  var inside = R.classList.contains('embed'), onPage = /settings\.php$/.test(location.pathname);
  function open(hash) {
    if (box) return;
    if (H.closeMenu) H.closeMenu();
    box = document.createElement('div'); box.id = 'm-set';
    box.innerHTML = '<div class="m-sheet" role="dialog" aria-modal="true" aria-label="Settings"><div class="m-shead"><i class="m-grab"></i><b>Settings</b><button type="button" aria-label="Close settings">&#10005;</button></div><iframe title="Settings"></iframe></div>';
    box.querySelector('iframe').src = H.base + 'settings.php?embed=1' + (hash || '');
    box.addEventListener('click', function (e) { if (e.target === box || e.target.closest('.m-shead button')) close(); });
    swipe(box.querySelector('.m-shead'), box.querySelector('.m-sheet'), 'y', true, close);
    document.body.appendChild(box); R.classList.add('m-setting');
    if (!still()) { box.animate([{opacity: 0}, {opacity: 1}], {duration: 280, easing: 'ease-out'}); box.querySelector('.m-sheet').animate([{scale: .94, translate: '0 14px'}, {scale: 1, translate: '0 0'}], {duration: 320, easing: 'cubic-bezier(.22,1,.36,1)'}); }
    history.pushState(Object.assign({}, history.state, {mset: 1}), ''); pushed = true;
  }
  function close(fromHistory) {
    if (!box) return;
    var b = box; box = null; R.classList.remove('m-setting');
    if (pushed && fromHistory !== true) { pushed = 'leaving'; history.back(); } else pushed = false;
    if (still()) return b.remove();
    b.querySelector('.m-sheet').animate([{scale: 1}, {scale: .94}], {duration: 280, easing: 'ease-in', fill: 'forwards'});
    b.animate([{opacity: 1}, {opacity: 0}], {duration: 280, easing: 'ease-out', fill: 'forwards'}).onfinish = function () { b.remove(); };
  }
  if (!inside && !onPage) {
    window.HubSettings = {open: open, close: close};
    addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button || !/settings\.php$/.test(a.pathname)) return;
      e.preventDefault(); e.stopPropagation(); open(a.hash);
    }, true);
    addEventListener('popstate', function (e) {
      if (pushed === 'leaving') { pushed = false; e.stopImmediatePropagation(); }
      else if (box) { e.stopImmediatePropagation(); close(true); }
    }, true);
    addEventListener('keydown', function (e) { if (box && e.key === 'Escape') close(); }, true);
  }
  if (inside) {   // links to other pages leave the window
    addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (a && !/settings\.php$/.test(a.pathname) && a.origin === location.origin) { e.preventDefault(); e.stopPropagation(); parent.location.href = a.href; }
    }, true);
    addEventListener('keydown', function (e) { if (e.key === 'Escape' && parent.HubSettings) parent.HubSettings.close(); });
  }

  /* ---------- swipe to close ---------- */
  // handle: where the finger starts; el: what moves; axis 'x' or 'y'; both: either direction counts
  function swipe(handle, el, axis, both, done) {
    var from = null, d = 0;
    handle.addEventListener('touchstart', function (e) { from = e.touches[0]; d = 0; }, {passive: true});
    handle.addEventListener('touchmove', function (e) {
      if (!from) return;
      var t = e.touches[0], dx = t.clientX - from.clientX, dy = t.clientY - from.clientY;
      d = axis === 'x' ? dx : dy;
      if (Math.abs(axis === 'x' ? dy : dx) > Math.abs(d)) d = 0;
      if (!both && d < 0) d = 0;
      el.style.translate = axis === 'x' ? d + 'px 0' : '0 ' + d + 'px';
    }, {passive: true});
    function end() {
      if (!from) return; from = null;
      var go = Math.abs(d) > 90;
      if (!still()) el.animate([{translate: el.style.translate || '0 0'}, {translate: go ? (axis === 'x' ? '100% 0' : '0 ' + (d < 0 ? '-' : '') + '100%') : '0 0'}], {duration: ms(180), easing: EASE});
      if (go) setTimeout(function () { el.style.translate = ''; done(); }, still() ? 0 : ms(150));
      else el.style.translate = '';
    }
    handle.addEventListener('touchend', end); handle.addEventListener('touchcancel', end);
  }
  // the menu goes out to the right, dialogs go down (only when they are not scrolled)
  var wired = new WeakSet();
  addEventListener('touchstart', function (e) {
    if (!e.target.closest) return;
    var dr = e.target.closest('.hdrawer'), mb = e.target.closest('.mbox');
    if (dr && !wired.has(dr)) { wired.add(dr); swipe(dr, dr, 'x', false, function () { H.closeMenu(); }); dr.dispatchEvent(new TouchEvent('touchstart', {touches: e.touches})); }
    if (mb && !wired.has(mb) && mb.scrollTop <= 0 && !e.target.closest('input,textarea,select,[type=range]')) {
      wired.add(mb);
      swipe(mb.firstElementChild || mb, mb, 'y', false, function () {
        var x = mb.querySelector('[data-close],.mclose,.x,.hd-x') || Array.prototype.filter.call(mb.querySelectorAll('button'), function (b) { return /^(cancel|close|done|✕|×)$/i.test(b.textContent.trim()); })[0];
        if (x) x.click(); else if (mb.parentNode) mb.parentNode.click();
      });
    }
  }, {passive: true, capture: true});

  /* ---------- the cover grows into what it opens, and shrinks back ---------- */
  var trail = [];
  function key(c) { return c.getAttribute('href') || c.getAttribute('data-id') || c.getAttribute('data-p') || c.textContent; }
  function shown(el) { if (!el) return null; var r = el.getBoundingClientRect(); return r.width > 40 && r.height > 40 ? r : null; }
  function target() {
    var list = ['#player:not([hidden]) #stage', '#player:not([hidden]) video', '#reader:not([hidden])', '#sinfo:not([hidden]) img'];
    for (var i = 0; i < list.length; i++) { var r = shown(document.querySelector(list[i])); if (r) return r; }
    var w = Math.min(innerWidth * .7, 420), h = w * 1.3;
    return {left: (innerWidth - w) / 2, top: (innerHeight - h) / 2, width: w, height: h};
  }
  function fly(src, a, b, back) {
    var g = document.createElement('div'); g.className = 'm-ghost'; g.style.backgroundImage = 'url("' + src + '")';
    document.body.appendChild(g);
    var at = function (r, o) { return {left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', opacity: o}; };
    g.animate(back ? [at(a, .2), at(b, 1)] : [at(a, 1), Object.assign(at(b, .9), {offset: .75}), at(b, 0)], {duration: ms(420), easing: EASE, fill: 'forwards'}).onfinish = function () { g.remove(); };
  }
  addEventListener('click', function (e) {
    if (still() || R.dataset.mopen !== 'zoom' || !e.target.closest) return;
    var c = e.target.closest('.card'); if (!c || e.target.closest('button,input,.cmore,.cact,.pen,.inf')) return;
    var img = c.querySelector('.th img, .fth img, img'), th = c.querySelector('.th, .fth') || c;
    if (!img || !(img.currentSrc || img.src)) return;
    var src = img.currentSrc || img.src, from = th.getBoundingClientRect(), item = {key: key(c), src: src, hash: location.hash};
    var t0 = Date.now();
    setTimeout(function () {
      if (document.querySelector('.hmodal:not([hidden]),.bmodal:not([hidden])') || location.hash === item.hash && !document.querySelector('#player:not([hidden]),#reader:not([hidden])')) return;
      item.to = target(); trail.push(item); fly(src, from, item.to);
    }, 90);
  }, true);
  var queued = false;
  function returned() {
    if (queued || !trail.length) return; queued = true;
    setTimeout(function () {
      queued = false;
      var it = trail[trail.length - 1];
      if (!it || location.hash !== it.hash || document.querySelector('#player:not([hidden]),#reader:not([hidden])')) return;
      var c = Array.prototype.filter.call(document.querySelectorAll('.card'), function (n) { return n.offsetWidth && key(n) === it.key; })[0];
      if (!c) return;
      trail.pop();
      var r = (c.querySelector('.th, .fth') || c).getBoundingClientRect();
      if (!still() && r.bottom > 0 && r.top < innerHeight) fly(it.src, it.to, r, true);
    }, 120);
  }
  addEventListener('hashchange', returned); addEventListener('popstate', returned);
  new MutationObserver(function (list) { if (list.some(function (m) { return /^(player|reader)$/.test(m.target.id); })) returned(); })
    .observe(document.body, {subtree: true, attributes: true, attributeFilter: ['hidden']});

  /* ---------- favourite / bookmark pop ---------- */
  addEventListener('click', function (e) {
    if (still() || R.dataset.mpop === 'off' || !e.target.closest) return;
    var b = e.target.closest('.cfav,#favo,#favp,#mfav,#rmark,#efav,#abmark'); if (!b) return;
    var big = R.dataset.mpop === 'burst';
    b.animate([{scale: 1}, {scale: big ? 1.6 : 1.3, offset: .4}, {scale: .92, offset: .7}, {scale: 1}], {duration: ms(380), easing: 'ease-out'});
    if (big) b.animate([{boxShadow: '0 0 0 0 var(--claude-accent)'}, {boxShadow: '0 0 0 16px transparent'}], {duration: ms(450), easing: 'ease-out'});
  }, true);

  /* ---------- hub numbers count up, chart bars rise ---------- */
  var seen = new WeakSet();
  function count() {
    if (still() || R.dataset.mcount === 'off') return;
    document.querySelectorAll('.dstat b').forEach(function (b) {
      if (seen.has(b)) return; seen.add(b);
      var m = /^(\D{0,2})([\d,]+(?:\.\d+)?)(.*)$/.exec(b.textContent); if (!m) return;
      var end = parseFloat(m[2].replace(/,/g, '')), dec = (m[2].split('.')[1] || '').length, final = b.textContent, t0 = null;
      requestAnimationFrame(function step(t) {
        if (t0 === null) t0 = t;
        var p = Math.min(1, (t - t0) / ms(800)), v = end * (1 - Math.pow(1 - p, 3));
        b.textContent = p < 1 ? m[1] + v.toLocaleString(undefined, {minimumFractionDigits: dec, maximumFractionDigits: dec}) + m[3] : final;
        if (p < 1) requestAnimationFrame(step);
      });
    });
    document.querySelectorAll('.dbar,.dsplit i').forEach(function (b, i) {
      if (seen.has(b)) return; seen.add(b);
      var wide = b.tagName === 'I';
      b.style.transformOrigin = wide ? 'left' : 'bottom';
      b.animate([{transform: wide ? 'scaleX(0)' : 'scaleY(0)'}, {transform: 'none'}], {duration: ms(600), delay: (i % 16) * 30, easing: EASE, fill: 'backwards'});
    });
  }
  var main = document.querySelector('.hubmain');
  if (main) { new MutationObserver(count).observe(main, {childList: true, subtree: true}); count(); }
})();

// A page shown inside a Settings section is as tall as its content, so its dialogs would sit far down the list.
// While a dialog is open the frame covers the Settings window instead, with only the dialog in it.
(function () {
  var f = window.frameElement;
  if (!f || !f.classList.contains('m-dict')) return;
  var open = false, host = null;
  new MutationObserver(function () {
    var now = !!document.querySelector('.dpmask:not([hidden]), .hmodal:not([hidden])');
    if (now === open) return; open = now;
    if (now) { host = f.parentNode; host.style.minHeight = f.offsetHeight + 'px'; }   // the list keeps its place
    f.classList.toggle('m-dict-over', now); document.documentElement.classList.toggle('dp-over', now);
    if (!now && host) host.style.minHeight = '';
  }).observe(document.body, {subtree: true, childList: true, attributes: true, attributeFilter: ['hidden']});
})();
