/* ---------- A-B loop: press once for the start (A), again for the end (B) -> that part repeats; a third press stops it ---------- */
const ab = {a: null, b: null}; let abTimer = 0;
function paintAB() {
  const d = v.duration, m = $('#abmark'), btn = $('#ab'), on = d > 0 && ab.a != null;
  m.style.opacity = on ? 1 : 0;
  if (on) { m.style.left = ab.a / d * 100 + '%'; m.style.width = ab.b != null ? Math.max(.4, (ab.b - ab.a) / d * 100) + '%' : '3px'; }
  $('#ablab').textContent = ab.b != null ? 'Looping · tap to stop' : ab.a != null ? 'A set · tap for B' : 'A–B loop'; btn.classList.toggle('on', ab.a != null);
  btn.title = ab.b != null ? 'Looping ' + fmt(ab.a) + ' – ' + fmt(ab.b) + ' (click to stop)' : ab.a != null ? 'Click to set the end (B)' : 'Loop a section: click to set the start (A)';
}
function abClear(say) { ab.a = ab.b = null; clearInterval(abTimer); abTimer = 0; paintAB(); if (say) toast('Loop off'); }
function abStep() {
  if (!(v.duration > 0)) return;
  if (ab.a == null) { ab.a = v.currentTime; toast('A set at ' + fmt(ab.a) + ' - press again for B'); }
  else if (ab.b == null) {
    if (v.currentTime < ab.a + .5) { toast('B has to come after A'); return; }
    ab.b = v.currentTime; toast('Looping ' + fmt(ab.a) + ' – ' + fmt(ab.b));
    abTimer = setInterval(() => { if (ab.b != null && !v.paused && !v.seeking && v.currentTime >= ab.b) v.currentTime = ab.a; }, 60);   // 60 ms: tight enough to feel seamless
  } else { abClear(true); return; }
  paintAB();
}
$('#ab').onclick = abStep;

/* ---------- length + resolution are read in the background (ffprobe, a few files per request, the cards on screen first) ---------- */
let probing = false;
async function probeLoop() {
  if (probing) return; probing = true; let bad = 0, total = 0, did = 0;
  const pending = new Set(), flush = async () => { if (!pending.size) return; const ids = [...pending]; pending.clear(); await refreshProbeCards(ids); };
  try {
    for (let round = 1; round <= 400; round++) {
      let d; try { d = await (await fetch('api.php?a=probe&ids=' + order.slice(0, 40).join(','))).json(); } catch (e) { if (++bad > 6) break; await new Promise(r => setTimeout(r, 1500)); continue; }   // one failed answer (a file that hung PHP) must not end the whole job: the server skips that file next time
      if (!d || d.left == null) break;                                  // an old server without probing
      did += d.did || 0; total = Math.max(total, d.left + (d.did || 0)); if (d.left > 0 && d.did) Jobs.set('probe', 'Reading video info…', {sub: d.left.toLocaleString() + ' videos left (length, resolution)', pct: total ? (1 - d.left / total) * 100 : 0});
      if (Array.isArray(d.ids)) d.ids.forEach(id => pending.add(+id));   // new servers say which cards they updated
      if (d.did > 0 && (round % 6 === 0 || d.left === 0 || pending.size >= 96)) {
        if (!Array.isArray(d.ids)) { load(true, order.length || PER); loadCompat(); }   // older server: keep the old full reload
        else await flush();   // show the new badges every few batches without rebuilding the list
      }
      if (d.left === 0 || !d.did) break;                                // all read, or no progress (ffprobe missing)
      await new Promise(r => setTimeout(r, 300));
    }
  } finally {
    if (pending.size) await flush();
    probing = false; if (did > 0) Jobs.done('probe', 'Video info read for ' + did.toLocaleString() + ' video' + (did === 1 ? '' : 's')); else Jobs.clear('probe');
  }
}

/* lock-screen / headphone / keyboard media keys */
const MS = 'mediaSession' in navigator ? navigator.mediaSession : null;
function updateSession() {
  if (!MS || !cur) return;
  try {
    if (MS.metadata?.title !== cur.name) MS.metadata = new MediaMetadata({title: cur.name, artist: 'Videos', artwork: [{src: new URL(cur.thumb, location.href).href, sizes: '400x225'}]});
    MS.playbackState = v.paused ? 'paused' : 'playing';
    if (isFinite(v.duration) && v.duration > 0) MS.setPositionState({duration: v.duration, playbackRate: v.playbackRate || 1, position: Math.min(v.currentTime, v.duration)});
  } catch (e) {}
}
if (MS) {
  const h = (a, f) => { try { MS.setActionHandler(a, f); } catch (e) {} };
  h('play', () => v.play().catch(() => {})); h('pause', () => v.pause()); h('previoustrack', prev); h('nexttrack', next);
  h('seekbackward', d => skip(-(d.seekOffset || 10))); h('seekforward', d => skip(d.seekOffset || 10));
  h('seekto', d => { if (d.seekTime != null) v.currentTime = d.seekTime; });
}

if (window.HubLoad) HubLoad.vload(v, $('#vw'));   // loading / buffering panel + optional pre-buffer (Settings > Connection > Loading)
v.onplay = v.onpause = () => { ppIcon(); poke(); if (v.paused) savePos(); updateSession(); };
v.onemptied = resetUI;
v.ondurationchange = () => paintTime();
v.onseeked = () => { paintTime(); paintBuf(); updateSession(); };
v.onprogress = paintBuf;
v.onratechange = updateSession;
v.onplaying = () => { if (cur && seenId !== cur.id) { seenId = cur.id; fetch('api.php?a=seen', {method: 'POST', body: new URLSearchParams({id: cur.id})}).catch(() => {}); } };
v.onloadedmetadata = () => {
  if (cur && cantPlay(cur) && canPlay(cur.ext, cur.vc, '') === 0 && v.videoWidth > 0) { CC[cur.ext + '|' + (cur.vc || '') + '|' + (cur.ac || '')] = 2; $('#warn').textContent = ''; loadCompat(); load(true, order.length || PER); }   // the picture decodes after all (container / video guess was wrong for this browser): remember that. An unsupported AUDIO codec is not corrected: the picture would play silent
  paintTime(); updateSession(); if (!cur) return; posId = cur.id;
  if (pendSeek) { v.currentTime = pendSeek; return; }   // an explicit start time (e.g. after renaming the file while playing)
  if (!rem) return;
  const o = readPos(cur.id);
  if (o && o.f === cur.file && o.t > 10 && o.t < v.duration - 20) { pendSeek = o.t; v.currentTime = o.t; toast('Resumed at ' + fmt(o.t)); }
};
v.oncanplay = () => { if (pendSeek && Math.abs(v.currentTime - pendSeek) > 2) v.currentTime = pendSeek; pendSeek = 0; paintBuf(); };   // some phones ignore the first seek
v.ontimeupdate = () => {
  const n = Date.now(); if (!cur || dragging || n - lastUI < 250) return; lastUI = n;
  paintTime(); paintBuf();
  if (n - lastSave > 5000) { lastSave = n; savePos(); }
};
v.onended = () => { if (!cur) return; forgetPos(cur.id); if (rep == 2) { v.currentTime = 0; v.play().catch(() => {}); } else if (auto || rep == 1) countdownNext(next); };   // auto play next off: it simply stops at the end
v.onerror = async () => {   // can't play: the file was deleted/moved, or this browser can't decode it
  if (!cur || !v.getAttribute('src')) return;
  const code = v.error?.code, id = cur.id;
  try {
    const d = await (await fetch('api.php?a=verify&id=' + id)).json();
    if (!cur || cur.id !== id) return;
    if (!d.ok) { toast('That file no longer exists, so it was removed from the library.'); $('#close').click(); load(true, order.length); }
    else toast(code === 4 ? 'This browser can’t play this format. Run tools/convert.php to make a compatible copy.' : code === 3 ? 'The video file looks damaged and could not be decoded.' : 'Could not load the video (network problem?).');
  } catch (e) {}
};
$('#seek').oninput = e => { dragging = true; if (v.duration > 0) $('#tc').textContent = fmt(e.target.value / 1000 * v.duration); };
$('#seek').onchange = e => { if (v.duration > 0) v.currentTime = e.target.value / 1000 * v.duration; dragging = false; };
$('#bar').onclick = () => document.activeElement.blur();

/* seek-bar preview: time + the frame at that spot (second hidden video, only while you hover/drag) */
const tip = $('#tip'), tipv = $('#tipv'), tipimg = $('#tipimg'), seek = $('#seek'); let tipSrc = '', tipT = 0, tipBusy = false;
let SPR = null, sprTok = 0, sprAsked = false;
function sprReset() { sprTok++; SPR = null; sprAsked = false; tip.classList.remove('spr'); }
async function loadSprite(id) {   // sprite.php makes ONE picture (a frame every few seconds) with one ffmpeg run, then it is cached; until it is ready the old preview keeps working
  const tok = sprTok; let d = null, wasBusy = false;
  for (let t = 0; t < 20; t++) {
    try { d = await (await fetch('sprite.php?id=' + id)).json(); } catch (e) { return; }
    if (tok !== sprTok || !cur || cur.id !== id) return;
    if (d && d.busy) { wasBusy = true; await new Promise(r => setTimeout(r, Math.min(3000, 500 + t * 200))); if (tok !== sprTok || !cur || cur.id !== id) return; continue; }
    break;
  }
  if (!d || !d.ok) { if (wasBusy && tok === sprTok) sprAsked = false; return; }
  const im = new Image(); im.onload = () => {
    if (tok !== sprTok || !cur || cur.id !== id) return;
    tipimg.style.backgroundImage = `url("${d.url}")`; tipimg.style.backgroundSize = d.cols * 100 + '% auto'; tipimg.style.aspectRatio = d.tw + ' / ' + d.th;
    SPR = d; tip.classList.add('spr'); tipSrc = ''; tipv.removeAttribute('src'); tipv.load();   // from now on no second video is needed
  }; im.src = d.url;
}
function showTip(x) {
  if (!cur || !v.duration) return;
  const r = seek.getBoundingClientRect(), f = Math.max(0, Math.min(1, (x - r.left) / r.width)); tipT = f * v.duration;
  const hw = (tip.offsetWidth || 240) / 2; tip.style.left = (r.width < hw * 2 ? r.width / 2 : Math.max(hw, Math.min(r.width - hw, f * r.width))) + 'px'; tip.classList.add('show'); $('#tipt').textContent = fmt(tipT);
  const tonly = window.HubLoad && HubLoad.cfg().vseek === 'time'; tip.classList.toggle('tonly', !!tonly);   // Settings > Loading: time only = no sprite picture, no second video
  if (tonly) return;
  if (!sprAsked) { sprAsked = true; loadSprite(cur.id); }   // first hover of this video: ask for the sprite (made once by ffmpeg, then cached)
  if (SPR) {   // a frame from the sprite: no second copy of the video, works on an iPhone too
    const i = Math.min(SPR.n - 1, Math.floor(tipT / SPR.step)), rows = Math.ceil(SPR.n / SPR.cols), c = i % SPR.cols, rw = Math.floor(i / SPR.cols);
    tipimg.style.backgroundPosition = (SPR.cols > 1 ? c / (SPR.cols - 1) * 100 : 0) + '% ' + (rows > 1 ? rw / (rows - 1) * 100 : 0) + '%'; return;
  }
  if (iOS) return;   // the frame preview is a SECOND copy of the video: on an iPhone it competes with the one you watch, so only the time is shown there
  if (tipSrc !== srcOf(cur)) { tipSrc = srcOf(cur); tipv.src = tipSrc; }   // the second (hidden) video for the seek-bar pictures follows the quality too
  if (!tipBusy) { tipBusy = true; setTimeout(() => { tipBusy = false; try { tipv.currentTime = tipT; } catch (e) {} }, 90); }
}
function hideTip(free) { tip.classList.remove('show'); if (free) { tipSrc = ''; tipv.removeAttribute('src'); tipv.load(); } }
seek.addEventListener('pointermove', e => showTip(e.clientX));
['pointerleave', 'pointercancel', 'change'].forEach(t => seek.addEventListener(t, () => hideTip()));

