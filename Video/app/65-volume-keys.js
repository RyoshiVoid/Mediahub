/* volume: button + pop-up slider (hover on desktop, tap on phones; iPhone only gets mute) */
const volg = $('#vw2'), vol = $('#vol');
if (iOS) $('#vpop').hidden = true;
const setVol = () => { icon($('#mute'), v.muted || v.volume === 0 ? 'volume-x' : 'volume-2'); const val = v.muted ? 0 : Math.round(v.volume * 100); vol.value = val; vol.style.setProperty('--f', val / 100); $('#volp').textContent = val + '%'; };
let volDrag = false;   // the slider stays open while you hover it, drag it, and for a moment after you leave
const openVol = () => { clearTimeout(vt); volg.classList.add('open'); };
let dragAt = 0;
const closeVol = ms => { clearTimeout(vt); vt = setTimeout(() => { if (!volDrag || Date.now() - dragAt > 15000) { volDrag = false; volg.classList.remove('open'); } }, ms); };
volg.addEventListener('mouseenter', openVol); volg.addEventListener('mouseleave', () => closeVol(900));
const endDrag = () => { if (!volDrag) return; volDrag = false; vol.blur(); closeVol(1500); };   // touch drags end with pointercancel/touchend, not always pointerup
vol.addEventListener('pointerdown', () => { volDrag = true; dragAt = Date.now(); openVol(); });
['pointerup', 'pointercancel', 'mouseup', 'touchend', 'touchcancel'].forEach(t => addEventListener(t, endDrag, true));
document.addEventListener('pointerdown', e => { if (!e.target.closest('#vw2')) volg.classList.remove('open'); });
try { v.volume = get('vvol', 100) / 100; } catch (e) {}
vol.oninput = () => { v.volume = vol.value / 100; v.muted = +vol.value === 0; store('vvol', vol.value); setVol(); openVol(); if (touch) closeVol(3500); };
$('#mute').onclick = () => { v.muted = !v.muted; if (!v.muted && v.volume === 0) v.volume = .5; if (!iOS) { openVol(); closeVol(touch ? 3500 : 2500); } };
v.onvolumechange = setVol; setVol();

/* clicks like other sites. MOUSE: click = play / pause, double click = fullscreen (the 2nd click undoes the 1st pause / play).
   TOUCH: tap = show / hide the controls in fullscreen (play / pause when not fullscreen), double tap on the sides = -10 s / +10 s (the pplus bundle), double tap in the middle = play / pause. */
const uiBusy = () => !pset.hidden || !!stage.querySelector('.qpanel:not([hidden]),.ppanel:not([hidden]),#segp:not([hidden])');
function poke(ms = 2000) {   // show the controls; while the video plays (fullscreen) they go away again after $ms, unless a panel is open or a finger is on them
  stage.classList.remove('hide'); clearTimeout(hideT); const b = $('#bar'); if (b) stage.style.setProperty('--barh', (b.offsetHeight + 24) + 'px');   // (the subtitles are lifted by this much while the controls are up)
  hideT = setTimeout(() => !v.paused && stage.classList.contains('fs') && !volg.classList.contains('open') && !uiBusy() && stage.classList.add('hide'), ms);
}
stage.addEventListener('pointermove', e => e.pointerType !== 'touch' && stage.classList.contains('fs') && poke());   // (a finger always moves a little during a tap: that must not bring the controls back)
const UI_TOUCH = 'button,input,select,textarea,a,label,#seekw,#tip,#pset,.ppanel,.qpanel,.hmodal,.sw,#segp,#segskip';
['pointerdown', 'input', 'touchend'].forEach(t => $('#ui').addEventListener(t, () => stage.classList.contains('fs') && !stage.classList.contains('hide') && poke(3500)));   // using a control keeps the controls up
$('#ui').addEventListener('touchstart', () => { ptT = Date.now(); }, {capture: true, passive: true});
$('#ui').addEventListener('click', e => {   // a tap on the EMPTY part of the control panel hides it like a tap anywhere else on the screen
  if (!stage.classList.contains('fs') || e.target.closest(UI_TOUCH) || (pty !== 'touch' && Date.now() - ptT > 900)) return;
  if (!stage.classList.contains('hide')) { clearTimeout(hideT); stage.classList.add('hide'); }
});
const flash = (side, t) => { const f = $('#flash'); f.className = ''; f.textContent = t; void f.offsetWidth; f.className = 'show ' + (side < 0 ? 'l' : 'r'); clearTimeout(flT); flT = setTimeout(() => f.className = '', 600); };   // (restarted from nothing: the previous label can never flash for a frame)
let pty = 'mouse', ptT = 0, fsTap = null;  v.addEventListener('pointerdown', e => { pty = e.pointerType || 'mouse'; }, true); v.addEventListener('touchstart', () => { ptT = Date.now(); }, {capture: true, passive: true});
v.onclick = e => {
  if (Date.now() - (window.vSwipeAt || 0) < 450) return;   // (the end of a swipe is not a tap)
  const rc = v.getBoundingClientRect(), x = (e.clientX - rc.left) / (rc.width || 1), side = x < ZL ? -1 : x > ZR ? 1 : 0, n = Date.now();   // (offsetX is unreliable on touch screens: a tap could count as the wrong side)
  if (pty !== 'touch' && n - ptT > 900) {   // mouse / pen (a click right after a touch event counts as a tap, whatever the browser calls the pointer)
    clearTimeout(tt); if (n - lc < 300) { lc = 0; pp(); toggleFS(); return; } lc = n; pp(); return;
  }
  if (n - lt < 300) {   // second tap: sides = -10 s / +10 s, the middle = play / pause
    lt = 0; clearTimeout(tt);
    if (fsTap !== null) { if (fsTap) stage.classList.add('hide'); else poke(3500); fsTap = null; }   // the controls go back to how they were before the first tap
    if (side === 0) pp(); else { skip(side * 10); flash(side, side < 0 ? '−10s' : '+10s'); } return;
  }
  lt = n; ls = side; clearTimeout(tt); fsTap = null;
  if (stage.classList.contains('fs')) {   // fullscreen: the first tap shows / hides the controls AT ONCE (a quick second tap undoes that and seeks / pauses instead)
    fsTap = stage.classList.contains('hide'); if (fsTap) poke(3500); else { clearTimeout(hideT); stage.classList.add('hide'); }
  } else tt = setTimeout(pp, 300);
};

/* ---------- fullscreen: Chrome/Android/desktop/iPad use the real Fullscreen API; iPhone has none for a page, so it gets the in-page full screen (YOUR player with its own controls, never the system player) ---------- */
const rfs = stage.requestFullscreen || stage.webkitRequestFullscreen, fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
function enterFS() {
  stage.classList.add('fs'); document.documentElement.classList.add('fsb'); icon($('#fs'), 'minimize');   // fsb = the page behind stops scrolling
  try { rfs?.call(stage)?.catch?.(() => {}); } catch (e) {}
}
function exitFS() {
  stage.classList.remove('fs'); document.documentElement.classList.remove('fsb'); icon($('#fs'), 'maximize');
  if (fsEl()) try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) {}
}
const toggleFS = () => stage.classList.contains('fs') ? exitFS() : enterFS();
$('#fs').onclick = toggleFS;
['fullscreenchange', 'webkitfullscreenchange'].forEach(t => document.addEventListener(t, () => { if (!fsEl()) exitFS(); }));
KeySheet.install({title: 'Video shortcuts', sections: () => [
  {h: 'Player', rows: [['Space / K', 'Play / pause'], ['←  /  →', 'Back / forward 5 s'], ['J / L', 'Back / forward 10 s'], ['↑ / ↓', 'Volume'], ['M', 'Mute'], ['F', 'Fullscreen'], ['T', 'Large player'], ['N / P', 'Next / previous video'], ['C', 'Subtitles on / off'], ['A', 'A–B loop: set A, set B, stop'], ['B', 'Bookmark this moment'], ['0 – 9', 'Jump to 0 % … 90 %'], ['< / >', 'Slower / faster'], ['Esc', 'Close the player']]},
  {h: 'Search (type these in the search box)', rows: [['tag:anime', 'Has this tag (-tag:x = does not)'], ['size:>1gb', 'Bigger / smaller: size:<500mb  size:1gb..4gb'], ['dur:>20m', 'Longer / shorter: dur:<1h30m  dur:10m..45m'], ['res:1080', 'Resolution: res:4k  res:>=720  res:sd'], ['ext:mkv', 'File type; codec:hevc  audio:aac'], ['fav:', 'Favourites only (fav:no = the others)'], ['in:folder', 'A word of the folder / path'], ['"two words"', 'Exact phrase;  -word  leaves a word out']]},
  {h: 'Library', rows: [['/', 'Search'], ['?', 'This list'], ['S', 'Select several (inside Edit mode)'], ['Esc', 'Leave Edit / Select, close a dialog']]},
  {h: 'Anywhere in the hub', rows: [['Alt+1', 'Video'], ['Alt+2', 'Manga'], ['Alt+3', 'Recycle bin'], ['Alt+0', 'Hub home'], ['Alt+,', 'Settings']]}
]});
const KEYS = 'Space/K play · ←/→ 5s · J/L 10s · ↑/↓ volume · M mute · F fullscreen · N/P next/prev · C subtitles · A loop · B bookmark · T large player · 0-9 jump · < > speed';
const modalOpen = () => !!document.querySelector('.hmodal:not([hidden]), .bp:not([hidden]), .hubmenu:not([hidden])');
const keysOff = () => $('#player').hidden || modalOpen();
addEventListener('keydown', e => {   // the library (player closed): / search · S select · Esc leaves select mode · Ctrl+A ticks everything
  if (!$('#player').hidden || modalOpen() || e.altKey || e.isComposing) return;
  const el = document.activeElement, typing = /INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable;
  if (e.key === 'Escape' && selOn && !typing) { e.preventDefault(); setSel(false); return; }
  if (typing) { if (e.key === 'Escape' && el.id === 'q') { el.blur(); sug.hidden = true; } return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && selOn) { e.preventDefault(); selectAll(); return; }
  if (e.ctrlKey || e.metaKey) return;
  if (e.key === '/') { e.preventDefault(); $('#q').focus(); $('#q').select(); }
  else if (e.key.toLowerCase() === 's') { e.preventDefault(); if (tEdit) setSel(!selOn); }   // (Select only exists inside edit mode)
});
addEventListener('keydown', e => {
  if (keysOff() || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;   // Ctrl+F / Ctrl+P / Ctrl+N belong to the browser
  const el = document.activeElement; if (/INPUT|TEXTAREA|SELECT/.test(el.tagName) && el.type !== 'range') return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (e.shiftKey && k === 'l') { e.preventDefault(); setLock(true); return; }   // Shift+L = lock the controls
  if (k === ' ' || k === 'k') { e.preventDefault(); pp(); }
  else if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); skip(k === 'ArrowLeft' ? -5 : 5); }   // preventDefault: a focused slider must not ALSO move on its own
  else if (k === 'j' || k === 'l') { skip(k === 'j' ? -10 : 10); flash(k === 'j' ? -1 : 1, k === 'j' ? '−10s' : '+10s'); }
  else if (k === 'f') toggleFS(); else if (k === 'n') next(); else if (k === 'p') prev(); else if (k === 'm') v.muted = !v.muted;
  else if (k === 'Home') v.currentTime = 0;
  else if (/^[0-9]$/.test(k) && v.duration > 0) v.currentTime = v.duration * k / 10;
  else if (k === '>' || k === '<') stepSpeed(k === '>' ? 1 : -1);
  else if (k === 'c' && SUBS.length) ccCycle();
  else if (k === 't' && $('#wide').offsetParent) $('#wide').click();
  else if (k === 'a') abStep();
  else if (k === '?') KeySheet.open();
  else if (k === 'ArrowUp' || k === 'ArrowDown') { e.preventDefault(); v.volume = Math.max(0, Math.min(1, v.volume + (k === 'ArrowUp' ? .05 : -.05))); if (k === 'ArrowUp') v.muted = false; store('vvol', Math.round(v.volume * 100)); }
  else if (k === 'Escape' && !pset.hidden) psetOpen(false);
  else if (k === 'Escape' && !fsEl()) stage.classList.contains('fs') ? exitFS() : $('#close').click();
});
addEventListener('keyup', e => { if (e.key === ' ' && !keysOff() && document.activeElement.tagName === 'BUTTON') e.preventDefault(); });   // Space on a focused button must not click it a second time
