  /* ---------- frame step (the speed control is the Speed row of the gear panel, app.js) ---------- */
  var fps = 0, ft = 0;
  function sniff() {   // frame rate of the playing video, measured from two frames in a row
    if (!v.requestVideoFrameCallback || fps) return; var prev = null, n = 0;
    v.requestVideoFrameCallback(function cb(now, m) { if (prev !== null) { var d = m.mediaTime - prev; if (d > .004 && d < .2) { fps = Math.round(1 / d * 100) / 100; return; } } prev = m.mediaTime; if (++n < 30) v.requestVideoFrameCallback(cb); });
  }
  v.addEventListener('loadstart', function () { fps = 0; });
  v.addEventListener('playing', sniff);
  function step(dir) { if (!cur) return; v.pause(); v.currentTime = clamp(v.currentTime + dir / (fps || 24), 0, v.duration || 1e9); flash(dir, dir > 0 ? 'Next frame' : 'Previous frame'); }
  var stp = el('div', 'ppr2'); stp.appendChild(btn(ic('<path d="M15 18l-6-6 6-6"/>') + ' Frame', function () { step(-1); }, 'Previous frame ( , )')); stp.appendChild(btn('Frame ' + ic('<path d="M9 18l6-6-6-6"/>'), function () { step(1); }, 'Next frame ( . )')); row('Frame step', stp);

  /* ---------- picture: brightness / contrast, volume boost ---------- */
  var br = +ls('vp_br', 100), co = +ls('vp_co', 100), vb = Math.min(200, +ls('vp_vb', 100));
  function paintPic() { v.style.setProperty('--vpf', br === 100 && co === 100 ? 'none' : 'brightness(' + br / 100 + ') contrast(' + co / 100 + ')'); }
  var brCtl = slider(40, 180, 5, br, function (x) { br = x; lw('vp_br', x); paintPic(); if (window.VIsland) VIsland.show('bri', x); }, function (x) { return x + '%'; }), coCtl = slider(40, 180, 5, co, function (x) { co = x; lw('vp_co', x); paintPic(); }, function (x) { return x + '%'; });
  row('Brightness', brCtl); row('Contrast', coCtl); paintPic();
  var gB = btn('', function () { lw('vp_gest', gestOn() ? '0' : '1'); gestCss(); gB.textContent = gestOn() ? 'On: up / down = brightness (left) and volume (right), sideways = skip' : 'Off'; }, 'Slide one finger up / down on the picture: right side = volume, left side = brightness');
  gB.textContent = gestOn() ? 'On: left = brightness, right = volume' : 'Off'; row('Swipe on the picture', gB);
  var isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);   // there the page can never set video.volume
  var ac = null, gain = null, noVol = isIOS || ls('vp_novol', '0') === '1', lvl = Math.max(0, Math.min(1, +ls('vp_ivol', 1)));   // noVol: iPhone / iPad - the page may not set video.volume there, so the level is made with the audio gain (the same Web Audio route as the boost); lvl = that level 0..1
  function ensureGain() {
    if (ac) return true;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); var sn = ac.createMediaElementSource(v); gain = ac.createGain(); sn.connect(gain); gain.connect(ac.destination); return true; } catch (e) { ac = null; gain = null; return false; }
  }
  function startGain() {   // for the swipe: the video is connected to the audio route only once that route RUNS. A route that stays suspended (iOS may refuse to start it after a swipe) would make the video silent.
    if (gain) return Promise.resolve(true);
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; return Promise.resolve(false); }
    function connect() { try { var sn = ac.createMediaElementSource(v); gain = ac.createGain(); sn.connect(gain); gain.connect(ac.destination); return true; } catch (e) { gain = null; return false; } }
    if (ac.state === 'running') return Promise.resolve(connect());
    return new Promise(function (res) {
      var done = false, t = setTimeout(function () { if (!done) { done = true; res(false); } }, 500);
      function fin(ok) { if (!done) { done = true; clearTimeout(t); res(ok); } }
      try { ac.resume().then(function () { fin(ac.state === 'running' ? connect() : false); }, function () { fin(false); }); } catch (e) { fin(false); }
    });
  }
  function applyGain() { if (gain) { gain.gain.value = (noVol ? lvl : 1) * vb / 100; if (ac.state === 'suspended') ac.resume(); } }
  function boost(p) {
    vb = p; lw('vp_vb', p);
    if (p <= 100 && !ac) return;
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); var sn = ac.createMediaElementSource(v); gain = ac.createGain(); sn.connect(gain); gain.connect(ac.destination); } catch (e) { ac = null; toast('Volume boost is not available in this browser'); return; } }
    applyGain();
  }
  var vbCtl = slider(100, 200, 10, 100, boost, function (x) { return x + '%'; }); row('Volume boost', vbCtl);
  v.addEventListener('play', function () { if (ac && ac.state === 'suspended') ac.resume(); });
  if (vb > 100) v.addEventListener('play', function f() { v.removeEventListener('play', f); boost(vb); vbCtl._set(vb); });
  // (panel opacity moved to Settings > Appearance > Panels: it applies to every panel, not only this one)
  var rst = btn('Reset picture + sound', function () { br = co = 100; lw('vp_br', 100); lw('vp_co', 100); paintPic(); brCtl._set(100); coCtl._set(100); if (window.VIsland) VIsland.show('bri', 100); boost(100); vbCtl._set(100); }); row('', rst);

  /* ---------- picture-in-picture (the button is the original #pip in the options row, key I) + the play queue button right after it ---------- */
  function pip() {
    try {
      if (D.pictureInPictureElement) return D.exitPictureInPicture();
      if (v.requestPictureInPicture) return v.requestPictureInPicture().catch(function () { toast('Picture-in-picture is not available for this video'); });
      if (v.webkitSetPresentationMode) v.webkitSetPresentationMode(v.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture');
    } catch (e) { toast('Picture-in-picture is not available here'); }
  }
  var qB = el('button', '', ic('<path d="M11 12H3M16 6H3M16 18H3M18 9v6M21 12h-6"/>') + ' Play queue <small id="qn" hidden>0</small>'); qB.id = 'qbtn'; qB.type = 'button'; qB.title = 'Play queue (Q)'; qB.setAttribute('aria-label', 'Play queue');
  var pipOrig = D.getElementById('pip'); if (pipOrig) pipOrig.insertAdjacentElement('afterend', qB); else (D.getElementById('opts') || player).appendChild(qB);

  /* ---------- touch gestures on the picture ----------
     Slide ONE finger up / down on the picture: right side = volume, left side = brightness (the island shows the value; a swipe over the whole picture is 100 % volume or 140 % brightness).
     It stays out of the way: the middle fifth does nothing, the swipe must be clearly vertical (a scroll or a sideways swipe is left alone), it never starts on a button / the seek bar /
     a panel or in the 36 px at the very top and bottom of the screen (the phone's own gestures live there). Switch: Picture and sound > "Swipe on the picture" (key vp_gest, 0 = off). */
  var vw = D.getElementById('vw');
  var g = null, lastTap = {t: 0, x: 0}, volNoted = false;
  function gestOn() { return ls('vp_gest', '1') !== '0'; }
  function gestCss() { D.documentElement.classList.toggle('vp-gest', gestOn()); }   // html.vp-gest #vw {touch-action:none}: without it the browser starts scrolling the page and the swipe is cancelled (Android)
  gestCss();
  vw.addEventListener('touchstart', function (e) {
    g = null; if (e.touches.length !== 1 || !gestOn() || e.target.closest('button,input,select,textarea,a,#ui,#bar,#pset,.ppanel,.hmodal')) return;
    var t = e.touches[0], r = vw.getBoundingClientRect(), fx = (t.clientX - r.left) / (r.width || 1);
    if (Math.min(t.clientY, innerHeight - t.clientY) < 36 || (fx > .4 && fx < .6)) return;
    g = {x: t.clientX, y: t.clientY, h: r.height, side: fx < .5 ? 'bri' : 'vol', mode: '', b: br, vol: noVol ? lvl : v.volume, moved: false};
  }, {passive: true});
  vw.addEventListener('touchmove', function (e) {
    if (!g) return; var t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
    if (!g.mode) {
      if (Math.abs(dx) > 26 && Math.abs(dx) > Math.abs(dy) * 1.3) { g = null; return; }   // clearly sideways: not ours
      if (Math.abs(dy) > 16 && Math.abs(dy) > Math.abs(dx) * 1.3) g.mode = g.side; else return;   // mostly up / down: ours (a thumb drifts a little sideways)
    }
    e.preventDefault(); g.moved = true; var k = -dy / Math.max(220, g.h);
    if (g.mode === 'vol') {
      var x = clamp(g.vol + k * 1.0, 0, 1);
      if (!noVol) {
        v.muted = false; v.volume = x;
        if (Math.abs(v.volume - x) > .03) { noVol = true; lw('vp_novol', '1'); lvl = g.vol; }   // the phone ignored it: from now on the gain does it
        else if (window.VIsland) VIsland.show('vol', x);
      }
      if (noVol) {
        v.muted = false; lvl = x; lw('vp_ivol', x); g.needGain = true;
        if (ac) applyGain();   // the audio route may only be STARTED when the finger lifts (iOS rule, see touchend); once it runs the level follows the finger
        if (window.VIsland) VIsland.show('vol', x);
      }
    } else if (g.mode === 'bri') {
      var y = clamp(Math.round((g.b + k * 140) / 5) * 5, 40, 180);
      if (y !== br) { br = y; lw('vp_br', y); paintPic(); brCtl._set(y); }
      if (window.VIsland) VIsland.show('bri', br);
    }
  }, {passive: false});
  vw.addEventListener('touchend', function (e) {
    var had = g; g = null; if (!had) return;
    if (had.needGain) startGain().then(function (ok) { if (ok) applyGain(); else if (!volNoted) { volNoted = true; toast('Tap the picture once to switch the volume on: this phone only allows it after a tap'); } });   // a finger lifting counts as a tap: iOS lets the audio route start now
    if (had.moved) { e.preventDefault(); return; }   // a swipe is not a tap
    // (taps and double taps are handled in ONE place: v.onclick in app.js)
  });

  // A level chosen earlier on an iPhone / iPad: the audio route is started by the first tap (a real tap is the only moment iOS allows it, 'play' is not), and a stopped route is woken by any tap.
  document.addEventListener('touchend', function () { if (!noVol || (gain && ac.state === 'running')) return; if (!gain) { if (lvl < 1 || vb > 100) startGain().then(function (ok) { if (ok) applyGain(); }); } else ac.resume(); }, {passive: true, capture: true});   // a plain tap always counts for the audio route: it is started / woken up here
  window.VPic = {get vol() { return noVol ? lvl : v.volume; }, get viaGain() { return noVol; }};   // (read-only, for checking)

