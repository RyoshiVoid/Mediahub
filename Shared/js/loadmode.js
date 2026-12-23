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

  /* ---------------- card pictures (covers, video thumbnails) ---------------- */
  var PH = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  var canHover = !!(window.matchMedia && matchMedia('(hover:hover)').matches);
  function tmode() { var m = cfg().thumbs; return (m === 'hover' && !canHover) ? 'view' : m; }
  function src(url) {
    if (cfg().thumbs === 'normal') return 'src="' + url + '"';
    return 'src="' + PH + '" data-hsrc="' + String(url).replace(/"/g, '%22') + '"';
  }
  var T = {q: new Set(), act: 0, io: null};
  function begin(img) {   // really start loading this one
    if (!img.isConnected || img._hs) return;
    var u = img.getAttribute('data-hsrc'); if (!u) return;
    img._hs = 1; T.act++; img.classList.add('hbusy');
    function done(ok) {
      if (img._hd) return; img._hd = 1; T.act--; img.classList.remove('hbusy'); img.classList.add(ok ? 'hok' : 'hfail'); if (!ok) img.classList.add('x');
      pump();
    }
    img.onload = function () { if (/^data:/.test(img.currentSrc || img.src)) return; done(true); };
    img.onerror = function () { if (/^data:/.test(img.currentSrc || img.src)) return; done(false); };
    img.loading = 'eager'; img.decoding = 'async'; img.src = u;
  }
  function pump() {
    var par = cfg().thumbPar || 2;
    while (T.act < par) {
      var best = null, bt = 1e9, bl = 1e9;
      T.q.forEach(function (im) {
        if (!im.isConnected || im._hs) { T.q.delete(im); return; }
        if (!im._vis) return;
        var r = im.getBoundingClientRect(), t = Math.round(r.top / 8);   // rows from top to bottom, inside a row from left to right
        if (t < bt || (t === bt && r.left < bl)) { best = im; bt = t; bl = r.left; }
      });
      if (!best) break; T.q.delete(best); begin(best);
    }
  }
  function reg(img) {
    if (img._hr) return; img._hr = 1;
    var m = tmode(); if (m === 'off' || m === 'hover') return;   // hover: started by the mouse (below)
    if (!T.io) T.io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { var im = e.target; im._vis = e.isIntersecting; if (e.isIntersecting && !im._hs) T.q.add(im); });
      pump();
    }, {rootMargin: '120px'});
    T.io.observe(img);
  }
  function scan(n) {
    if (n.matches && n.matches('img[data-hsrc]')) reg(n);
    if (n.querySelectorAll) { var l = n.querySelectorAll('img[data-hsrc]'); for (var i = 0; i < l.length; i++) reg(l[i]); }
  }
  if (cfg().thumbs !== 'normal' && window.IntersectionObserver && window.MutationObserver) {
    new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) if (ms[i].addedNodes[j].nodeType === 1) scan(ms[i].addedNodes[j]); })
      .observe(document.documentElement, {childList: true, subtree: true});
    document.addEventListener('mouseover', function (e) {
      if (tmode() !== 'hover') return;
      var c = e.target.closest && e.target.closest('.card'); var im = c && c.querySelector('img[data-hsrc]'); if (im && !im._hs) begin(im);
    }, true);
  }

  /* ---------------- chapter pages, one after another ----------------
     Pages are downloaded in order (from the page you are on to the end, then the ones above) by `par` downloads at a time and kept as compressed blobs.
     A page near the screen jumps the queue. The reader's own observer still decides which pages are decoded (memory), exactly as before.
     Every page that is not there yet keeps its own place in the chapter and shows what it is doing: waiting / contacting the server / "43%" / failed (tap to retry).
     Optional loading screen when the chapter opens ("Loading  0 / 24 pages  [Skip loading]"), and a small pill at the bottom while pages are still coming. */
  function seqOK() { return cfg().pages === 'seq' && !!(window.fetch && window.Blob && window.URL && URL.createObjectURL && window.AbortController); }
  function kb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function badge(i, kind, s) {   // the small drawing inside a page that is not loaded yet
    s = s || {}; var P = 'Page ' + (i + 1), g, l1, l2 = '', col = '#999', bg = '#4aa3ff';
    var spin = '<circle cx="150" cy="30" r="13" fill="none" stroke="#999" stroke-width="3" stroke-dasharray="22 60"><animateTransform attributeName="transform" type="rotate" from="0 150 30" to="360 150 30" dur="1s" repeatCount="indefinite"/></circle>';
    if (kind === 'fail') { col = '#ff6b6b'; g = '<path d="M138 18l24 24m0-24l-24 24" stroke="#ff6b6b" stroke-width="4" stroke-linecap="round"/>'; l1 = P + ' could not load'; l2 = (s.err ? s.err + ' · ' : '') + 'tap to retry'; }
    else if (kind === 'wait') { g = '<circle cx="150" cy="30" r="5" fill="#999" opacity=".6"/>'; l1 = P; l2 = 'waiting…'; }
    else if (!s.hdr) { g = spin; l1 = P; l2 = 'contacting the server…'; }
    else if (s.total) { var w = Math.round(200 * s.pct); g = '<rect x="50" y="26" width="200" height="8" rx="4" fill="#777" opacity=".35"/><rect x="50" y="26" width="' + w + '" height="8" rx="4" fill="' + bg + '"/>'; l1 = P + ' · ' + Math.round(s.pct * 100) + '%'; l2 = kb(s.got) + ' of ' + kb(s.total); }
    else { g = spin; l1 = P; l2 = kb(s.got) + ' loaded'; }
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="110">' + g + '<text x="150" y="72" font-family="sans-serif" font-size="18" font-weight="700" fill="' + col + '" text-anchor="middle">' + l1 + '</text>' +
      '<text x="150" y="94" font-family="sans-serif" font-size="13" fill="' + col + '" text-anchor="middle">' + l2 + '</text></svg>';
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
  }
  function seq(imgs, o) {
    if (!seqOK()) return null;
    o = o || {};
    var par = Math.max(1, Math.min(5, +o.par || 3)), n = imgs.length, S = [], inflight = 0, cur = Math.max(0, +o.start || 0), near = {}, stopped = false, waiters = {}, hudT = 0, gate = null, i;
    for (i = 0; i < n; i++) { S.push({st: 'wait', tries: 0, pct: 0, hold: 0, blob: null, hdr: false, got: 0, total: 0, mk: -1, err: ''}); imgs[i]._pi = i; imgs[i].addEventListener('click', clickFail); }
    var hud = document.createElement('div'); hud.className = 'hub-seqhud'; hud.hidden = true;
    hud.innerHTML = '<span class="t"></span><span class="bar"><i></i></span><button type="button" hidden>Retry failed</button>';
    document.body.appendChild(hud);
    hud.querySelector('button').onclick = function () { retryAll(); };
    function clickFail(e) { var i = e.currentTarget._pi; if (S[i] && S[i].st === 'fail') { e.preventDefault(); retry(i); } }
    function dropBtn(s) { if (s.btn) { if (s.btn.parentNode) s.btn.parentNode.removeChild(s.btn); s.btn = null; } }
    function mark(i) {
      var im = imgs[i], s = S[i]; im.classList.remove('pg-wait', 'pg-load', 'pg-fail');
      if (s.st === 'ok') { im.style.backgroundImage = ''; dropBtn(s); return; }
      var k = s.st === 'load' ? 'load' : s.st === 'fail' ? 'fail' : 'wait'; im.classList.add('pg-' + k);
      if (k === 'fail') { if (!s.btn && im.parentNode) { var w = document.createElement('div'); w.className = 'pg-rwrap'; w.innerHTML = '<button type="button" class="pg-retry">Retry page ' + (i + 1) + '</button>'; w.firstChild.onclick = function (e) { e.preventDefault(); e.stopPropagation(); retry(i); }; im.parentNode.insertBefore(w, im.nextSibling); s.btn = w; } }
      else dropBtn(s);
      if (!im.getAttribute('src')) im.style.backgroundImage = badge(i, k, s);
    }
    function counts() { var c = {ok: 0, ld: 0, wt: 0, bad: 0, part: 0}; for (var i = 0; i < n; i++) { var st = S[i].st; if (st === 'ok') c.ok++; else if (st === 'load') { c.ld++; c.part += S[i].pct; } else if (st === 'fail') c.bad++; else c.wt++; } return c; }
    function paintHud() {
      hudT = 0; var c = counts(), t = hud.querySelector('.t'), btn = hud.querySelector('button');
      hud.classList.toggle('bad', c.bad > 0); btn.hidden = c.bad === 0;
      if (c.ok === n) hud.hidden = true;
      else { hud.hidden = false; hud.querySelector('.bar i').style.width = Math.round((c.ok + c.part) / n * 100) + '%';
        t.textContent = c.bad && !c.ld && !c.wt ? c.bad + ' of ' + n + ' pages failed' : 'Pages ' + c.ok + ' / ' + n + (c.ld ? ' · loading ' + c.ld : '') + (c.bad ? ' · ' + c.bad + ' failed' : ''); }
      if (gate) gate.paint(c);
    }
    function hudSoon() { if (!hudT) hudT = setTimeout(paintHud, 120); }
    function apply(i) { var im = imgs[i], s = S[i]; if (s.blob && near[i] && !im.getAttribute('src')) im.src = s.blob; }
    function settle(i) { var w = waiters[i]; if (w) { delete waiters[i]; w.forEach(function (f) { f(); }); } }
    function pick() {
      var now = Date.now(), b = -1, i, k;
      for (k in near) { i = +k; if (S[i] && S[i].st === 'wait' && (b < 0 || i < b)) b = i; }
      if (b >= 0) return b;
      for (i = cur; i < n; i++) if (S[i].st === 'wait' && S[i].hold <= now) return i;
      for (i = 0; i < cur; i++) if (S[i].st === 'wait' && S[i].hold <= now) return i;   // the pages above the start page: the FIRST page of the chapter first
      return -1;
    }
    function pump() {
      if (stopped) return;
      var g = 0; while (inflight < par && g++ < 50) { var i = pick(); if (i < 0) break; start(i); }
      hudSoon();
    }
    function fail(i, why) {
      var s = S[i]; s.tries++; s.pct = 0; s.err = why || '';
      if (s.tries <= 2) { s.st = 'wait'; s.hold = Date.now() + 2500 * s.tries; setTimeout(pump, 2600 * s.tries); }   // two quiet retries, then the page is marked as failed
      else s.st = 'fail';
      mark(i); settle(i);
    }
    function start(i) {
      var s = S[i], ac = new AbortController(), tm = 0; s.st = 'load'; s.pct = 0; s.hdr = false; s.got = 0; s.total = 0; s.mk = -1; s.ac = ac; inflight++; mark(i);
      function arm() { clearTimeout(tm); tm = setTimeout(function () { s.stalled = true; ac.abort(); }, 30000); }   // 30 s without a single byte = failed
      arm();
      fetch(imgs[i].dataset.src, {credentials: 'same-origin', signal: ac.signal}).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        var type = r.headers.get('content-type') || '', total = +r.headers.get('content-length') || 0;
        s.hdr = true; s.total = total; mark(i); hudSoon();
        if (!r.body || !r.body.getReader) return r.blob();
        var rd = r.body.getReader(), chunks = [], got = 0;
        return (function step() { arm(); return rd.read().then(function (x) {
          if (x.done) return new Blob(chunks, {type: type});
          chunks.push(x.value); got += x.value.length; s.got = got;
          if (total) s.pct = Math.min(.99, got / total);
          var mk = total ? Math.floor(s.pct * 50) : Math.floor(got / 51200);   // redraw every 2 % (or every 50 KB when the size is not known)
          if (mk !== s.mk) { s.mk = mk; mark(i); }
          hudSoon(); return step(); }); })();
      }).then(function (b) {
        if (!b || !b.size) throw new Error('empty answer');
        s.blob = URL.createObjectURL(b); s.st = 'ok'; s.pct = 1; s.tries = 0; mark(i); apply(i); settle(i);
      }).catch(function (e) {
        if (stopped) return;
        if (e && e.name === 'AbortError' && !s.stalled) { s.st = 'wait'; s.pct = 0; mark(i); return; }   // we cancelled it ourselves (a nearer page needed the line)
        var why = s.stalled ? 'no data for 30 s' : (e && /^HTTP/.test(e.message) ? e.message : e && e.message === 'empty answer' ? 'empty answer' : 'network error'); s.stalled = false; fail(i, why);
      }).then(function () { clearTimeout(tm); s.ac = null; inflight--; pump(); });
    }
    function retry(i) { var s = S[i]; if (!s || s.st === 'ok' || s.st === 'load') return; s.st = 'wait'; s.tries = 0; s.hold = 0; mark(i); pump(); }
    function retryAll() { for (var i = 0; i < n; i++) if (S[i].st === 'fail') retry(i); }
    function prio(i) {   // a page on / next to the screen must not wait behind far-away pages
      if (S[i].st !== 'wait') return;
      S[i].hold = 0;
      if (inflight >= par && Math.abs(i - cur) <= 2) {
        var far = -1, fd = 2;
        for (var k = 0; k < n; k++) if (S[k].st === 'load' && !near[k] && Math.abs(k - cur) > fd) { far = k; fd = Math.abs(k - cur); }
        if (far >= 0 && S[far].ac) S[far].ac.abort();
      }
      pump();
    }
    /* the loading screen shown while a chapter opens */
    function makeGate(go) {
      var el = document.createElement('div'); el.className = 'hub-gate'; el.hidden = true; el.setAttribute('role', 'status');
      el.innerHTML = '<div class="gs"></div><div class="gt">Loading</div><div class="gc"></div><div class="gb"><i></i></div><div class="gx"></div>' +
        '<button type="button" class="gk">Skip loading</button><button type="button" class="gr" hidden>Retry failed</button>' + (go.onBack ? '<button type="button" class="gback">Back</button>' : '');
      document.body.appendChild(el);
      var shown = false, closed = false, delay = setTimeout(function () { if (!closed) { el.hidden = false; shown = true; var k = el.querySelector('.gk'); if (k && k.focus) try { k.focus({preventScroll: true}); } catch (e) {} } }, go.delay == null ? 250 : go.delay);   // a chapter that is already cached never flashes the screen
      function close() { closed = true; clearTimeout(delay); if (el.parentNode) el.parentNode.removeChild(el); gate = null; }
      el.querySelector('.gk').onclick = close; el.querySelector('.gr').onclick = function () { retryAll(); };
      if (go.onBack) el.querySelector('.gback').onclick = function () { close(); go.onBack(); };
      return {close: close, isOpen: function () { return !closed; },
        paint: function (c) {
          if (closed) return; if (c.ok === n) return close();
          el.querySelector('.gc').textContent = c.ok + ' / ' + n + ' pages'; el.querySelector('.gb i').style.width = Math.round((c.ok + c.part) / n * 100) + '%';
          var waiting = c.ld + c.wt; el.querySelector('.gx').textContent = c.bad ? c.bad + (c.bad === 1 ? ' page' : ' pages') + ' could not load' + (waiting ? ', the rest keeps loading' : '') : '';
          el.querySelector('.gr').hidden = c.bad === 0;
        }};
    }
    for (i = 0; i < n; i++) mark(i);   // every page starts as "waiting"
    var api = {
      show: function (im) { var i = im._pi; if (i == null) return; near[i] = 1; if (S[i].st === 'ok') apply(i); else prio(i); },
      hide: function (im) { if (im._pi != null) delete near[im._pi]; },
      at: function (i) { if (i !== cur) { cur = Math.max(0, Math.min(n - 1, i)); pump(); } },
      when: function (i) { return new Promise(function (res) { if (!S[i] || S[i].st === 'ok' || S[i].st === 'fail') return res(); (waiters[i] = waiters[i] || []).push(res); }); },
      gate: function (go) { if (gate || stopped) return; gate = makeGate(go || {}); gate.paint(counts()); },
      gateOpen: function () { return !!(gate && gate.isOpen()); },
      retryAll: retryAll,
      state: function () { return S.map(function (s) { return s.st; }); },
      stop: function () {
        stopped = true; clearTimeout(hudT); if (gate) gate.close();
        S.forEach(function (s) { dropBtn(s); if (s.ac) { try { s.ac.abort(); } catch (e) {} } if (s.blob) { try { URL.revokeObjectURL(s.blob); } catch (e) {} s.blob = null; } });
        for (var i = 0; i < n; i++) { imgs[i].removeEventListener('click', clickFail); settle(i); }
        if (hud.parentNode) hud.parentNode.removeChild(hud);
      }
    };
    pump();
    return api;
  }

  /* ---------------- video: loading / buffering panel + "wait until N seconds are buffered" ----------------
     vload(video, host): a panel over the video that says "Loading" (first data) or "Buffering" (playback ran dry) with the seconds that are buffered.
     With a pre-buffer set (Settings > Loading) pressing play, or a stall, pauses until that many seconds are buffered; "Play now" skips the wait. */
  function vload(v, host) {
    if (!v || !host) return null;
    var el = document.createElement('div'); el.className = 'hub-vload'; el.hidden = true;
    el.innerHTML = '<span class="sp"></span><div class="vt">Loading</div><div class="vl"></div><div class="vb"><i></i></div><button type="button" class="vk" hidden>Play now</button>';
    host.appendChild(el);
    var T = el.querySelector('.vt'), Ln = el.querySelector('.vl'), B = el.querySelector('.vb i'), K = el.querySelector('.vk');
    var hold = false, skip = false, started = false, needT = 0, ignore = 0;
    function conf() { var c = cfg(); return {on: +c.vload !== 0, buf: +c.vbuf || 0}; }
    function endOfRange() { var t = v.currentTime || 0, b = v.buffered; for (var i = 0; b && i < b.length; i++) if (b.start(i) <= t + .35 && b.end(i) >= t - .05) return b.end(i); return t; }
    function ahead() { return Math.max(0, endOfRange() - (v.currentTime || 0)); }
    function frac() { var d = v.duration; return d > 0 && isFinite(d) ? Math.min(1, endOfRange() / d) : 0; }
    function target() { var d = v.duration, rest = d > 0 && isFinite(d) ? d - (v.currentTime || 0) - .5 : 1e9; return Math.max(1, Math.min(conf().buf, rest)); }
    function ourPause() { if (!v.paused) { ignore++; v.pause(); } }
    function show(on) { el.hidden = !on; el.classList.toggle('hold', hold && on); }
    function paint() {
      var a = ahead(), f = frac(); T.textContent = started ? 'Buffering' : 'Loading'; K.hidden = !hold;
      if (hold) { var tg = target(); Ln.textContent = 'Buffered ' + Math.min(Math.ceil(tg), Math.floor(a)) + ' / ' + Math.ceil(tg) + ' s'; B.style.width = Math.min(100, a / tg * 100) + '%'; }
      else { Ln.textContent = (a >= 1 ? Math.floor(a) + ' s buffered' : 'Waiting for data') + (f ? ' · ' + Math.round(f * 100) + '% of the video downloaded' : ''); B.style.width = Math.round(f * 100) + '%'; }
    }
    function need() {
      if (hold) return true;
      if (!conf().on || v.error || !(v.currentSrc || v.getAttribute('src')) || v.ended) return false;
      if (!v.paused && v.readyState < 3) return true;               // playing, but the next picture is not here yet
      if (v.readyState < 2 && v.networkState === 2) return true;    // first data of a new video, or after a jump
      return false;
    }
    function release(manual) { hold = false; if (manual) skip = true; needT = 0; show(false); var p = v.play(); if (p && p.catch) p.catch(function () {}); }
    function startHold() { hold = true; try { v.preload = 'auto'; } catch (e) {} ourPause(); paint(); show(true); }
    function tick() {
      if (hold && (ahead() >= target() || v.ended)) release(false);
      var n = need(), now = Date.now();
      if (n) { if (!needT) needT = now; if (hold || now - needT >= 400) { paint(); show(true); } } else { needT = 0; show(false); }
    }
    v.addEventListener('play', function () {
      if (hold) return release(true);   // the viewer presses play again while we wait = "Play now"
      if (!conf().buf || skip || v.ended) return; if (ahead() >= target()) return; startHold();
    });
    v.addEventListener('waiting', function () { if (conf().buf && !hold && !v.ended) { skip = false; startHold(); } tick(); });
    v.addEventListener('pause', function () { if (ignore > 0) { ignore--; return; } if (hold) { hold = false; show(false); } });   // the viewer paused by hand: stop waiting
    v.addEventListener('playing', function () { started = true; if (!hold) show(false); });
    function reset() { hold = false; skip = false; started = false; ignore = 0; needT = 0; show(false); if (conf().buf) { try { v.preload = 'auto'; } catch (e) {} } }
    v.addEventListener('loadstart', reset); v.addEventListener('emptied', reset);   // another video, or the player was closed
    ['progress', 'timeupdate', 'canplay', 'loadedmetadata', 'durationchange', 'seeking', 'seeked', 'stalled', 'error', 'ended'].forEach(function (t) { v.addEventListener(t, tick); });
    K.onclick = function () { release(true); };
    var iv = setInterval(tick, 300); if (conf().buf) { try { v.preload = 'auto'; } catch (e) {} }
    return {tick: tick, state: function () { return {hold: hold, skip: skip, started: started, shown: !el.hidden}; }, destroy: function () { clearInterval(iv); if (el.parentNode) el.parentNode.removeChild(el); }};
  }

  /* ---------------- preview: see the loading screens on any device, however fast the connection ---------------- */
  function preview(kind) {
    var box = document.createElement('div'); box.className = 'hub-gate'; document.body.appendChild(box); var iv = 0, t0 = Date.now();
    function close() { clearInterval(iv); if (box.parentNode) box.parentNode.removeChild(box); }
    if (kind === 'video') {
      var goal = Math.max(10, +cfg().vbuf || 15);
      box.innerHTML = '<div class="gt">Video loading (preview)</div><div class="demo-video"><div class="hub-vload hold"><span class="sp"></span><div class="vt">Buffering</div><div class="vl"></div><div class="vb"><i></i></div><button type="button" class="vk">Play now</button></div></div><div class="gx" style="color:#aaa">This is what the player shows when playback runs out of data, or while it waits for the buffer you chose.</div><button type="button" class="gk">Close preview</button>';
      var vl = box.querySelector('.vl'), bar = box.querySelector('.vb i');
      iv = setInterval(function () { var p = Math.min(1, (Date.now() - t0) / 7000); vl.textContent = 'Buffered ' + Math.round(p * goal) + ' / ' + goal + ' s'; bar.style.width = Math.round(p * 100) + '%'; if (p >= 1) t0 = Date.now() + 600; }, 150);
      box.querySelector('.vk').onclick = box.querySelector('.gk').onclick = close;
    } else {
      box.innerHTML = '<div class="gs"></div><div class="gt">Loading</div><div class="gc"></div><div class="gb"><i></i></div><div class="demo-page"></div><div class="gx" style="color:#aaa">This is how a chapter looks while it opens, and how a page that is still coming shows its own progress.</div><button type="button" class="gk">Skip loading</button>';
      var gc = box.querySelector('.gc'), gi = box.querySelector('.gb i'), dp = box.querySelector('.demo-page'), N = 12;
      iv = setInterval(function () { var p = Math.min(1, (Date.now() - t0) / 8000), n = Math.floor(p * N), part = (p * N) % 1; gc.textContent = n + ' / ' + N + ' pages'; gi.style.width = Math.round(p * 100) + '%';
        dp.style.backgroundImage = badge(Math.min(n, N - 1), 'load', {hdr: true, total: 880000, got: Math.round(part * 880000), pct: part}); if (p >= 1) { t0 = Date.now() + 500; } }, 150);
      box.querySelector('.gk').onclick = close;
    }
    return close;
  }

  window.HubLoad = {preview: preview, PRESETS: PRESETS, cfg: cfg, state: function () { var s = read(); return {preset: s.preset || 'auto', custom: s.custom || null, effective: cfg(), hint: hint()}; },
    save: save, src: src, seq: seq, seqOK: seqOK, vload: vload, hint: hint, _badge: badge};
})();
