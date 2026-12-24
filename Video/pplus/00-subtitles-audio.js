/* Player extras (loaded after app.js, uses its globals: v, cur, order, V, openPlayer, toast, flash, $, SUBS).  See CHANGES_PLAYER_PLUS.md.
   subtitle delay / size / colour · audio track picker · picture-in-picture key · frame step · brightness / contrast / volume boost (to 200 %) · panel opacity
   touch gestures · play queue (reorderable, "play next" from any card) · surprise me */
(function () {
  'use strict';
  if (typeof v === 'undefined' || !document.getElementById('pset')) return;
  var D = document, pset = D.getElementById('pset'), player = D.getElementById('player');
  var ls = function (k, d) { try { var x = localStorage.getItem(k); return x === null ? d : x; } catch (e) { return d; } };
  var lw = function (k, x) { try { localStorage.setItem(k, x); } catch (e) {} };
  var el = function (t, c, h) { var e = D.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
  var esc2 = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]; }); };
  var clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
  var ic = function (d) { return '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };

  /* ---------- the extra rows in the gear panel ---------- */
  var box = el('div', 'ppx'); pset.appendChild(box);
  function row(label, ctl, cls) { var r = el('div', 'psr ' + (cls || '')); r.appendChild(el('span', '', label)); r.appendChild(ctl); box.appendChild(r); return r; }
  function seg(opts, get, set) {
    var s = el('div', 'pseg'); opts.forEach(function (o) { var b = el('button', '', o[1]); b.type = 'button'; b.onclick = function () { set(o[0]); paint(); }; b._v = o[0]; s.appendChild(b); });
    function paint() { [].forEach.call(s.children, function (b) { b.classList.toggle('on', String(b._v) === String(get())); }); } s._paint = paint; paint(); return s;
  }
  function slider(min, max, step, val, fn, fmt) {
    var w = el('div', 'ppr'), i = el('input', 'vsl'), t = el('em'); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = val;
    var up = function () { t.textContent = fmt(+i.value); i.style.setProperty('--p', (i.value - min) / (max - min) * 100); }; i.oninput = function () { fn(+i.value); up(); }; w.appendChild(i); w.appendChild(t); up(); w._set = function (x) { i.value = x; up(); }; return w;
  }
  var btn = function (h, fn, title) { var b = el('button', 'ppb', h); b.type = 'button'; if (title) b.title = title; b.onclick = fn; return b; };

  /* ---------- subtitles: delay, size, colour ---------- */
  var delay = 0, base = new WeakMap(), subSize = +ls('vp_ssz', 100), subCol = ls('vp_scol', '#ffffff'), subBg = +ls('vp_sbg', .6);
  var cue = el('style'); cue.id = 'ppcue'; D.head.appendChild(cue);
  function paintCue() { cue.textContent = '#v::cue{font-size:' + subSize + '%;color:' + subCol + ';background-color:rgba(0,0,0,' + subBg + ')}'; }
  function applyDelay() {
    [].forEach.call(v.textTracks, function (t) {
      var cs = t.cues; if (!cs) return;
      [].forEach.call(cs, function (c) { var b = base.get(c); if (!b) { b = [c.startTime, c.endTime]; base.set(c, b); } try { c.startTime = Math.max(0, b[0] + delay); c.endTime = Math.max(.02, b[1] + delay); } catch (e) {} });
    });
  }
  var dLab = el('em', 'ppl', '0.0 s');
  function setDelay(x) { delay = Math.round(clamp(x, -30, 30) * 10) / 10; dLab.textContent = (delay > 0 ? '+' : '') + delay.toFixed(1) + ' s'; applyDelay(); }
  var dCtl = el('div', 'ppr2'); dCtl.appendChild(btn('−', function () { setDelay(delay - .1); }, 'Subtitles earlier (G)')); dCtl.appendChild(dLab); dCtl.appendChild(btn('+', function () { setDelay(delay + .1); }, 'Subtitles later (H)')); dCtl.appendChild(btn('0', function () { setDelay(0); }, 'Reset'));
  var subRows = [row('Subtitle delay', dCtl, 'ppsub'),
    row('Subtitle size', seg([[75, 'S'], [100, 'M'], [140, 'L'], [190, 'XL']], function () { return subSize; }, function (x) { subSize = x; lw('vp_ssz', x); paintCue(); }), 'ppsub'),
    row('Subtitle colour', seg([['#ffffff', 'White'], ['#ffe14d', 'Yellow'], ['#7ee8ff', 'Cyan'], ['#8dff8d', 'Green']], function () { return subCol; }, function (x) { subCol = x; lw('vp_scol', x); paintCue(); }), 'ppsub'),
    row('Subtitle background', seg([[0, 'None'], [.6, 'Shade'], [1, 'Black']], function () { return subBg; }, function (x) { subBg = x; lw('vp_sbg', x); paintCue(); }), 'ppsub')];
  paintCue();
  var cc = D.getElementById('ccrow'), showSub = function () { subRows.forEach(function (r) { r.hidden = cc.hidden; }); }; showSub();
  new MutationObserver(function () { showSub(); setTimeout(applyDelay, 300); }).observe(cc, {attributes: true, attributeFilter: ['hidden']});
  v.textTracks.addEventListener && v.textTracks.addEventListener('change', function () { setTimeout(applyDelay, 80); });
  v.addEventListener('loadstart', function () { setDelay(0); });
  D.addEventListener('load', function (e) { if (e.target && e.target.tagName === 'TRACK') setTimeout(applyDelay, 30); }, true);

  /* ---------- audio tracks ---------- */
  var aSel = el('select'); aSel.setAttribute('aria-label', 'Audio track'); var aRow = row('Audio track', aSel, 'ppaud'); aRow.hidden = true;
  var aTok = 0, aOrig = '', aPoll = 0;
  function aName(t, i) { return (t.title || (t.lang ? t.lang.toUpperCase() : 'Track ' + (i + 1))) + (t.ch ? ' · ' + (t.ch > 2 ? t.ch - 1 + '.1' : t.ch === 2 ? 'stereo' : 'mono') : '') + (t.codec ? ' · ' + t.codec : ''); }
  function loadAudio() {
    var tok = ++aTok; aRow.hidden = true; aSel.innerHTML = ''; clearTimeout(aPoll); aOrig = '';
    if (!cur) return; var id = cur.id;
    var at = v.audioTracks;   // Safari / iPhone can switch tracks natively
    if (at && at.length > 1) { for (var i = 0; i < at.length; i++) aSel.add(new Option(at[i].label || at[i].language || 'Track ' + (i + 1), 'n' + i, false, at[i].enabled)); aSel.onchange = function () { for (var k = 0; k < at.length; k++) at[k].enabled = ('n' + k) === aSel.value; }; aRow.hidden = false; return; }
    fetch('api.php?a=audios&id=' + id).then(function (r) { return r.json(); }).then(function (d) {
      if (tok !== aTok || !cur || cur.id !== id || !d.tracks || d.tracks.length < 2) return;
      aOrig = v.currentSrc || cur.play; d.tracks.forEach(function (t, i) { aSel.add(new Option(aName(t, i), String(i))); }); aSel.value = '0'; aRow.hidden = false;
      aSel.onchange = function () { switchAudio(id, +aSel.value, tok); };
    }).catch(function () {});
  }
  function switchAudio(id, n, tok) {
    if (n === 0) return swap(aOrig || cur.play);
    toast('Making a copy with that audio track… (a large file can take a minute)');
    (function ask() {
      fetch('api.php?a=audiosw&id=' + id + '&n=' + n).then(function (r) { return r.json(); }).then(function (d) {
        if (tok !== aTok || !cur || cur.id !== id) return;
        if (d.ready) { toast('Audio track changed'); swap(d.url); } else if (d.working) aPoll = setTimeout(ask, 2500); else toast('⚠ ' + (d.error || 'Could not switch the audio track'));
      }).catch(function () { toast('⚠ Network error'); });
    })();
  }
  function swap(url) { var t = v.currentTime, was = !v.paused, rate = v.playbackRate; v.src = url; v.addEventListener('loadedmetadata', function f() { v.removeEventListener('loadedmetadata', f); v.currentTime = t; v.playbackRate = rate; if (was) v.play().catch(function () {}); }); }
  v.addEventListener('loadedmetadata', function () { if (cur && aSel._id !== cur.id) { aSel._id = cur.id; loadAudio(); } });

