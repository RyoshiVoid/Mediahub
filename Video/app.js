const $ = s => document.querySelector(s), v = $('#v'), stage = $('#stage'), grid = $('#grid'), root = document.documentElement;
/* ---------- touch lock (the lock button in the player, or Shift+L): nothing reacts to taps, swipes or keys until the unlock button is HELD for a second ---------- */
let locked = false;
addEventListener('keydown', e => {   // registered first and in the capture phase: no other key handler of the page ever sees the key while locked
  if (!locked) return;
  e.stopImmediatePropagation(); if (e.key === 'Tab') return;
  e.preventDefault(); if (e.shiftKey && e.key.toLowerCase() === 'l' && !e.repeat) setLock(false);
}, true);
addEventListener('popstate', e => { if (locked && !$('#player').hidden) { e.stopImmediatePropagation(); history.pushState({p: 1}, '', location.hash || ('#v' + (cur ? cur.id : ''))); showLockHint(); } }, true);   // the browser's Back button (or a swipe back) does not close the video
const S = {q: '', tags: new Set(), view: 'all', status: '', sort: (window.Hub && Hub.cfg.vsort) || '', minlen: 0, minh: 0, cant: false, page: 0, busy: false, done: false}, V = {}, order = [], TC = {};
let TAGS = [], EPS = [], REL = [];
const STATUS = ['Finished', "I'm watching", 'Watch for later', 'Dropped', 'Weekly drop', 'For a rewatch later'];
const SP = [1, 1.25, 1.5, 2, 0.5], BAD = ['mkv', 'ts', '265', 'hevc', 'h265'], PER = 24, ZL = .35, ZR = .65;
const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), touch = matchMedia('(pointer:coarse)').matches;
if (iOS) document.documentElement.classList.add('ios');
const get = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } };
const store = (k, val) => { try { localStorage.setItem(k, val); } catch (e) {} };
let cur = null, rem = get('vrem', '0') === '1', posId = 0, seenId = 0, pendSeek = 0, toastT, rep = +get('vrep', 0), shuf = get('vshuf', '0') === '1', si = +get('vspd', 0) % SP.length, auto = get('vauto', '1') === '1', wide = get('vwide', '0') === '1';
let lc = 0, dragging = false, hideT, lt = 0, ls = 0, tt, moved = 0, rev = null, pending = false, lastSave = 0, lastUI = 0, ctl = null, vt, flT, sugT, lpT, lpX = 0, lpY = 0, lpFired = false;

let fOn = {}; try { fOn = JSON.parse(get('vfon', '{}')) || {}; } catch (e) {}   // which tag rows (Categories / Characters) are switched on
let facets = {cat: [], char: []}, fTok = 0, tEdit = false;
const TSEL = new Set();   // tags ticked in edit mode, to delete several at once
const fon = k => fOn[k] !== false;   // every row is shown until you switch its toggle off (remembered)
const TK = Object.create(null), SK = ['top', 'cat', 'char', 'tag'], kc = t => 'k-' + (TK[t] || 'x');   // tag kind -> colour class
/* your own tag types (api.php?a=types): name + colour + optional automatic rule. A tag's type id doubles as its colour class (k-u1a2b3). */
let TT = {types: [], assign: {}}; try { const c = JSON.parse(localStorage.vtt); if (c && Array.isArray(c.types)) TT = c; } catch (e) {}
function setTT(r) {
  if (!r || !Array.isArray(r.types)) return r;
  for (const k in TT.assign) if (TK[k] === TT.assign[k]) delete TK[k];   // (tags that lost their own type fall back to the automatic colour)
  TT = {types: r.types, assign: r.assign && !Array.isArray(r.assign) ? r.assign : {}};
  for (const k in TT.assign) TK[k] = TT.assign[k];
  let st = document.getElementById('ttcss'); if (!st) { st = document.createElement('style'); st.id = 'ttcss'; document.head.appendChild(st); }
  st.textContent = TT.types.map(t => `.k-${t.id},.chips button.k-${t.id},#tags button.kt.k-${t.id}{--k:${/^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#f59e0b'}!important}`).join('\n');
  store('vtt', JSON.stringify(TT)); return r;
}
const tyName = id => (TT.types.find(t => t.id === id) || {}).name || id;
const kindName = k => ({top: 'Folder', cat: 'Category', char: 'Character', tag: 'Plain tag'})[k] || tyName(k);
setTT(TT);

const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const mb = n => n > 1e9 ? (n / 1e9).toFixed(1) + ' GB' : Math.round(n / 1e6) + ' MB';
const p2 = n => String(n).padStart(2, '0');
const fmt = t => { if (!isFinite(t)) return '0:00'; t |= 0; const h = t / 3600 | 0, m = t % 3600 / 60 | 0, s = t % 60; return h ? `${h}:${p2(m)}:${p2(s)}` : `${m}:${p2(s)}`; };
const icon = (el, name) => el.querySelector('use').setAttribute('href', '#i-' + name);
const resBadge = x => x.h >= 2160 ? '<u class="res r4">4K</u>' : x.h >= 1440 ? '<u class="res">1440p</u>' : x.h >= 1080 ? '<u class="res">1080p</u>' : x.h >= 720 ? '<u class="res">720p</u>' : '';
/* "Can't play on this device": this browser is asked (canPlayType) about the container + codecs of every file. 0 = no, 1 = maybe, 2 = yes.
   Not visible to it: H.264 profile / 10-bit / bitrate, so a "yes" can still fail, a "no" is reliable. A converted copy (x.web) always plays. */
const CT = document.createElement('video'), CMIME = {mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', ogv: 'video/ogg', avi: 'video/x-msvideo', wmv: 'video/x-ms-wmv', flv: 'video/x-flv', ts: 'video/mp2t', mpg: 'video/mpeg', mpeg: 'video/mpeg', '3gp': 'video/3gpp'};
const CV = {h264: ['avc1.640028', 'avc1.42E01E'], hevc: ['hvc1.1.6.L120.90', 'hev1.1.6.L120.90'], av1: ['av01.0.08M.08'], vp9: ['vp09.00.10.08', 'vp9'], vp8: ['vp8'], mpeg4: ['mp4v.20.9'], theora: ['theora'], prores: ['apch', 'ap4h']};
const CA = {aac: ['mp4a.40.2'], mp3: ['mp3', 'mp4a.6B', 'mp4a.40.34'], ac3: ['ac-3'], eac3: ['ec-3'], opus: ['opus'], flac: ['flac'], vorbis: ['vorbis'], alac: ['alac']};
const CC = {};
function canPlay(ext, vc, ac) {
  const key = ext + '|' + (vc || '') + '|' + (ac || ''); if (key in CC) return CC[key];
  const mimes = ext === 'mkv' ? ['video/x-matroska', 'video/webm'] : [CMIME[ext] || 'video/' + ext];   // (Chrome plays mkv through its webm path and answers only there)
  let r = 0;
  if (CT.canPlayType) {
    if (!mimes.some(m => CT.canPlayType(m))) r = 0;   // the container itself is not supported (avi, wmv, flv, ts, mkv on iPhone ...)
    else if (!vc) r = 1;   // not read by ffprobe yet: only the container is known
    else if (!CV[vc] || (ac && !CA[ac])) r = 0;   // a codec no browser plays (mpeg2, vc1, wmv3, dts, truehd ...)
    else for (const m of mimes) for (const v of CV[vc]) for (const a of ac ? CA[ac] : [null]) { const t = CT.canPlayType(m + '; codecs="' + (a ? v + ', ' + a : v) + '"'); if (t === 'probably') r = 2; else if (t && r < 1) r = 1; }
  } else r = 1;
  return CC[key] = r;
}
const cantPlay = x => !x.web && canPlay(x.ext, x.vc, x.ac) === 0;
const whyNot = x => { const m = x.ext.toUpperCase(), c = [x.vc, x.ac].filter(Boolean).map(s => s.toUpperCase()).join(' + '); return (CT.canPlayType && !(x.ext === 'mkv' ? CT.canPlayType('video/x-matroska') || CT.canPlayType('video/webm') : CT.canPlayType(CMIME[x.ext] || 'video/' + x.ext))) ? m + ' files are not supported by this browser' : c + ' in ' + m + ' is not supported by this browser'; };
let BADC = '';   // "ext|vc|ac,..." of the combinations this device cannot play (sent as the filter)
async function loadCompat() {
  try { const d = await (await fetch('api.php?a=combos')).json(); BADC = d.combos.filter(c => { const [e, v, a] = c.k.split('|'); return canPlay(e, v, a) === 0; }).map(c => c.k).join(','); } catch (e) {}
  const n = $('#vcant'); if (n) n.hidden = !BADC && !S.cant;   // nothing to filter: hide the filter when every file plays here
}
const vinfoText = x => [x.w && x.h ? x.w + '×' + x.h : '', (x.vc || '').toUpperCase(), (x.ac || '').toUpperCase(), x.dur > 0 ? fmt(x.dur) : ''].filter(Boolean).join(' · ');
const card = (x, badge, i = 0) => `<a class="card" href="#v${x.id}" data-id="${x.id}" draggable="false" style="--i:${i % 12}"><div class="th"><i class="csel" aria-hidden="true"></i><img loading="lazy" decoding="async" ${window.HubLoad ? HubLoad.src(x.thumb) : 'src="' + x.thumb + '"'} alt="" draggable="false"><b>${badge || (x.dur > 0 ? fmt(x.dur) : '')}</b>${resBadge(x)}${window.HubBadges ? HubBadges.html(x.tags) : ''}${cantPlay(x) ? `<u class="np" title="${esc(whyNot(x))}">⚠ Can’t play here</u>` : ''}${progHTML(x.id)}<button class="cmore" type="button" data-id="${x.id}" aria-label="More" aria-haspopup="menu"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg></button>${x.fav ? '<i class="fvi" aria-hidden="true"><svg class="ic"><use href="#i-heart"/></svg></i>' : ''}${x.fav && x.st ? `<span class="stb">${esc(x.st)}</span>` : ''}</div><p>${esc(x.name)}</p></a>`;
let lockHintT = 0, lockHoldT = 0;
function showLockHint() { const o = $('#lockov'); o.classList.add('hint'); clearTimeout(lockHintT); lockHintT = setTimeout(() => o.classList.remove('hint'), 2600); }
function setLock(on, quiet) {
  if (on === locked) return; locked = on; clearTimeout(lockHoldT); $('#unlockb').classList.remove('holding');
  $('#player').classList.toggle('locked', on); $('#lockov').hidden = !on; $('#lockb').setAttribute('aria-pressed', on ? 'true' : 'false'); $('#lockb').title = on ? 'Locked' : 'Lock the controls: nothing reacts to touch or keys until you hold the unlock button (Shift+L)';
  if (on) { psetOpen(false); if (typeof volg !== 'undefined') volg.classList.remove('open'); showLockHint(); toast('Locked: hold the lock button (top right) for a second to unlock'); }
  else { $('#lockov').classList.remove('hint'); if (!quiet) { toast('Unlocked'); poke(); } }
}
const toast = m => { if (window.VIsland) { VIsland.notify(m); return; } const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 4000); };

/* ---------- tags (selected ones jump to the front) ---------- */
function renderTags() {   // same layout as Manga: a row of toggles, then one labelled row per group (selected tags first)
  TAGS.forEach(t => { if (t.ar) TK[t.tag] = 'artist'; else if (t.kd != null) TK[t.tag] = SK[t.kd] || 'x'; else if (t.m != null) TK[t.tag] = t.m === 1 ? 'top' : 'tag'; });   // kd = the effective kind sent by the server
  const chip = (t, c) => `<button class="${S.tags.has(t) ? 'on ' : ''}${kc(t)}${TSEL.has(t) ? ' tsel' : ''}" data-t="${esc(t)}">${esc(t.replace(/^artist:/, ''))}${c != null ? `<i>${c}</i>` : ''}</button>`;
  const pill = (k, label) => `<button class="kt k-${k}${fon(k) ? ' on' : ''}" data-k="${k}">${esc(label)}</button>`;
  const row = (k, label, list) => list.length ? `<div class="chips frow" data-kind="${k}">${label ? `<b class="k-${k}">${esc(label)}</b>` : ''}${list.map(t => chip(t.tag, t.c)).join('')}</div>` : '';
  const rest = TAGS.filter(t => !S.tags.has(t.tag)), top = rest.filter(t => TK[t.tag] === 'top'), art = rest.filter(t => t.ar), plain = rest.filter(t => TK[t.tag] !== 'top' && !t.ar);
  $('#tags').innerHTML = `<div class="chips tools">${pill('top', 'Folder')}${pill('tag', 'Tags')}${TAGS.some(t => t.ar) ? pill('artist', 'Artists') : ''}${pill('cat', 'Categories')}${pill('char', 'Characters')}${TT.types.map(t => pill(t.id, t.name)).join('')}${tEdit ? '<button class="kt kmgr on" data-mode="types">⚙ Types</button>' : ''}</div>`
    + row('selected', '', [...S.tags].map(t => ({tag: t, c: TC[t]}))) + (fon('top') ? row('top', 'Folder', top) : '') + (fon('artist') ? row('artist', 'Artist', art) : '') + (fon('tag') ? row('tag', 'Tags', plain) : '');
  $('#taglist').innerHTML = TAGS.map(t => `<option value="${esc(t.tag)}">`).join('');
}
try { TAGS = JSON.parse(localStorage.tagCache2); TAGS.forEach(t => TC[t.tag] = t.c); renderTags(); } catch (e) { TAGS = []; }
const pickTag = t => tEdit ? openTagEdit(t) : toggleTag(t);   // in edit mode a tap renames instead of filtering
const listTop = () => {   // after the list changed (tag on / off): scroll up to where the cards start, never stay in the empty space below a shorter list
  const hh = (document.querySelector('header.glass')?.offsetHeight || 0) + ($('#stk')?.offsetHeight || 0), y = Math.max(0, grid.getBoundingClientRect().top + scrollY - hh - 8);
  if (scrollY > y) scrollTo(0, y);
};
const toggleTag = t => { S.tags.has(t) ? S.tags.delete(t) : S.tags.add(t); renderTags(); document.querySelectorAll('#tags .chips').forEach(c => c.scrollLeft = 0); listTop(); load(true).then(listTop); };

/* ---------- library ---------- */
async function load(reset, limit) {
  if (reset) { ctl?.abort(); S.busy = false; } else if (S.busy || S.done) return;
  S.busy = true; ctl = new AbortController(); const sig = ctl.signal;
  const keepY = reset && limit ? scrollY : -1;   // a refresh of the same list (rename, bulk edit): stay where you were
  if (keepY >= 0) { grid.style.minHeight = grid.offsetHeight + 'px'; setTimeout(() => { grid.style.minHeight = ''; }, 8000); }
  const p = listParams(); p.set('page', reset ? 0 : S.page); p.set('offset', reset ? 0 : order.length); p.set('slim', '1');   // the cards only need the small version of each video; the rest is asked when a video opens (see fullOf)
  if (reset && limit) p.set('limit', Math.min(300, Math.max(limit, PER)));
  if (reset && !order.length) grid.innerHTML = '<div class="gmsg"><span class="gspin"></span>Loading the library…</div>';
  let d; try { d = await (await fetch('api.php?' + p, {signal: sig})).json(); } catch (e) {
    if (sig.aborted) return; S.busy = false;
    if (reset) grid.innerHTML = '<div class="gmsg"><b>Could not reach the library</b>Check that the web server is running, then <button type="button" data-retry>try again</button>.</div>';
    return;
  }
  if (sig.aborted) return;
  if (!d || !Array.isArray(d.videos)) { S.busy = false; if (reset) grid.innerHTML = '<div class="gmsg"><b>The library answered with an error</b>' + esc(d?.error || 'See storage/error.log for details.') + ' <button type="button" data-retry>Try again</button></div>'; return; }   // a PHP error page must not freeze infinite scroll
  if (reset) {
    order.length = 0; grid.innerHTML = '';   // cleared only once new data is here, so the scroll position stays
    const keep = new Set(); d.videos.forEach(x => keep.add(x.id)); for (const k in V) if (!keep.has(+k) && (!cur || cur.id != k) && !SEL.has(+k)) delete V[k];   // don't let memory grow forever
  }
  d.videos.forEach(x => { V[x.id] = (cur && cur.id === x.id && !cur.slim) ? Object.assign(cur, x, {slim: 0}) : x; order.push(x.id); });   // (the video that is playing keeps its play / light / enhanced addresses)
  grid.insertAdjacentHTML('beforeend', d.videos.map((x, i) => card(x, '', i)).join(''));
  if (reset && !d.videos.length) grid.innerHTML = emptyHTML();
  if (d.types) setTT(d);
  if (d.tags) { TAGS = d.tags; TAGS.forEach(t => TC[t.tag] = t.c); renderTags(); rev = d.rev; store('tagCache2', JSON.stringify(TAGS)); }
  S.done = d.done ?? d.videos.length < d.per; S.page = Math.ceil(order.length / PER); S.busy = false; if (reset) { loadFacets(); probeLoop(); }
  paintSel();   // freshly drawn cards show whether they are ticked
  io.unobserve($('#sentinel')); io.observe($('#sentinel'));
  if (keepY >= 0) { scrollTo(0, keepY); requestAnimationFrame(() => { scrollTo(0, keepY); grid.style.minHeight = ''; }); }
}
/* ---------- small updates after probing: re-render only the cards whose shown data changed ---------- */
const CARD_FIELDS = ['name', 'dur', 'w', 'h', 'ext', 'vc', 'ac', 'web', 'thumb', 'fav', 'st', 'tags'];
const sameCard = (a, b) => CARD_FIELDS.every(k => k === 'tags' ? JSON.stringify(a.tags || []) === JSON.stringify(b.tags || []) : (a[k] ?? '') === (b[k] ?? ''));
function paintCards(rows) {
  const at = new Map(); order.forEach((id, i) => at.set(+id, i));
  let n = 0; const keepY = scrollY;
  for (const x of rows) {
    const id = +x.id, i = at.get(id);
    if (i == null || !V[id]) continue;
    const old = V[id], same = sameCard(old, x);
    if (cur && cur.id === id && !cur.slim) { Object.assign(cur, x, {slim: 0}); if (same) continue; }
    else { V[id] = x; if (same) continue; }
    const c = grid.querySelector(`.card[data-id="${id}"]`); if (!c) continue;
    if (typeof hv !== 'undefined' && hv && hv.el.closest('.card') === c) stopPrev();
    c.insertAdjacentHTML('afterend', card(V[id], '', i)); c.remove(); n++;
  }
  if (n) { paintSel(); if (scrollY !== keepY) scrollTo(0, keepY); }
  return n;
}
function probeListSensitive() {   // these list settings depend on length / resolution, which probing fills in
  if (S.minlen || S.minh || S.cant) return true;
  if (S.sort === 'long' || S.sort === 'short' || S.sort === 'res') return true;
  const RES = /^(?:4k|sd|(?:2160|1440|1080|720|480)p?)$/i, qs = S.q.trim().split(/\s+/).filter(Boolean);
  if (qs.some(w => RES.test(w.replace(/^-/, '')) || /^(?:res|dur|len|length):/i.test(w.replace(/^-/, '')))) return true;
  return [...S.tags].some(t => RES.test(t));
}
async function refreshProbeMeta() {   // probing can add the Resolution type and change its tag counts
  let got = false;
  try { const d = await (await fetch('api.php?a=types')).json(); if (d && Array.isArray(d.types)) { setTT(d); got = true; } } catch (e) {}
  if (got) renderTags();
  loadCompat(); loadFacets();
}
async function refreshProbeCards(ids) {
  const want = [...new Set(ids.map(Number))].filter(id => order.includes(id));
  if (!want.length) { refreshProbeMeta(); return; }
  if (probeListSensitive()) { load(true, order.length || PER); loadCompat(); return; }   // membership / order can change: keep the old full refresh
  let d; try { d = await (await fetch('api.php?a=cards&ids=' + want.slice(0, 200).join(','))).json(); } catch (e) {}
  if (!d || !Array.isArray(d.videos)) { load(true, order.length || PER); loadCompat(); return; }   // older server without a=cards
  paintCards(d.videos);
  refreshProbeMeta();
}
function listParams() {   // the current search + filters + sort, the same for the list, "Select all" and the tag rows
  const p = new URLSearchParams({q: S.q, tags: [...S.tags].join(','), view: S.view, status: S.status, sort: S.sort});
  if (S.view === 'resume') p.set('ids', resumeIds().join(','));
  if (S.minlen) p.set('minlen', S.minlen); if (S.minh) p.set('minh', S.minh); if (S.cant) p.set('bad', BADC || 'none|none|none');
  return p;
}
function emptyHTML() {   // what an empty list says depends on why it is empty
  const filt = S.q.trim() || S.tags.size || S.status;
  if (S.view === 'resume' && !filt) return '<div class="gmsg"><b>Nothing to continue yet</b>Turn on “Remember position” in a video’s options (or in Settings): videos you stop halfway show up here, on every device that uses this server.</div>';
  if (S.view === 'fav' && !filt) return '<div class="gmsg"><b>No favourites yet</b>Tap the heart on a video to keep it here.</div>';
  if (S.view === 'recent' && !filt) return '<div class="gmsg"><b>Nothing watched yet</b>The last videos you play show up here.</div>';
  if (filt) return '<div class="gmsg"><b>No video matches</b>' + (S.q.trim() ? 'Nothing is called “' + esc(S.q.trim()) + '”' + (S.tags.size ? ' with these tags' : '') + '. ' : 'No video has all of these tags. ') + '<button type="button" data-clear>Clear search and filters</button></div>';
  return '<div class="gmsg"><b>The library is empty</b>Put videos into <code>storage/videos</code>, then use Refresh in the menu.</div>';
}
grid.addEventListener('click', e => {
  if (e.target.closest('[data-retry]')) { e.preventDefault(); load(true); }
  else if (e.target.closest('[data-clear]')) { e.preventDefault(); goHome(); }
});
CardCull.attach(grid);   // far-away cards are not laid out or painted (Shared/js/cardcull.js)
const io = new IntersectionObserver(en => en[0].isIntersecting && load(), {rootMargin: '700px'});
$('#tags').onclick = e => {
  if (moved > 5) { moved = 0; return; } const tb = selOn && tEdit && e.target.closest('button[data-t]'); if (tb) { toggleTSel(tb.dataset.t); return; } const b = e.target.closest('button'); if (!b) return;   // (Select mode: a tap on a tag picks it, like it picks a video)
  if (b.dataset.mode === 'types') { TTUI.open(); return; }
  if (b.dataset.k) { fOn[b.dataset.k] = !fon(b.dataset.k); store('vfon', JSON.stringify(fOn)); renderTags(); loadFacets(); return; }   // show / hide the Categories / Characters rows
  if (b.dataset.t) pickTag(b.dataset.t);
};
let scanning = false, scanWas = false;
async function rescan() {   // the menu's Refresh: look for new / removed files, then redraw what is on screen
  if (scanning) return; scanning = true; scanWas = false; Jobs.set('scan', 'Scanning the library…', {sub: 'looking for new and removed videos'});
  try { const d = await (await fetch('api.php?a=scan')).json(); Jobs.clear('scan'); toast(d.added ? d.added + ' new video' + (d.added > 1 ? 's' : '') + ' found' : 'Library is up to date'); } catch (e) { Jobs.clear('scan'); toast('Rescan failed - is the server running?'); }
  scanning = false; load(true, order.length || PER);
}
async function scanWatch() {   // the library is also scanned by itself every minute (by the page's refresh check): show it while it runs, say what it found
  if (document.hidden || scanning) return;
  try {
    const d = await (await fetch('api.php?a=scanstat', {cache: 'no-store'})).json();
    if (d.run) { scanWas = true; Jobs.set('scan', 'Scanning the library…', {sub: (d.n || 0).toLocaleString() + ' files checked' + (d.added ? ' · ' + d.added + ' new' : '')}); }
    else if (scanWas) {
      scanWas = false; Jobs.clear('scan');
      if (d.added || d.removed) { Jobs.done('scan', (d.added ? d.added + ' new video' + (d.added > 1 ? 's' : '') : '') + (d.added && d.removed ? ' · ' : '') + (d.removed ? d.removed + ' removed' : '')); load(true, order.length || PER); }
    }
  } catch (e) {}
}
setInterval(scanWatch, 2500);
addEventListener('hub:refresh', e => { e.preventDefault(); rescan(); });
/* search + tag drop-down under it */
const sug = $('#sug');
async function suggest(val) {
  val = val.trim(); if (!val) { sug.hidden = true; return; }
  if (/[:"]/.test(val)) { const last = (val.match(/(?:^|\s)-?(?:tag:)?([^\s:"]*)$/i) || [])[1]; if (!last) { sug.hidden = true; return; } val = last; }   // with operators (size:>1gb ...) only the tag being typed is completed
  try {
    const d = await (await fetch('api.php?a=tags&q=' + encodeURIComponent(val))).json();
    d.tags.forEach(t => TC[t.tag] = t.c);
    sug.innerHTML = d.tags.length ? d.tags.map(t => { const ck = t.ar ? 'artist' : t.k === 4 ? TT.assign[t.tag] || 'x' : SK[t.k] || 'x'; return `<button class="${S.tags.has(t.tag) ? 'on ' : ''}k-${ck}" data-t="${esc(t.tag)}">${esc(t.tag.replace(/^artist:/, ''))}<i>${t.c} · ${t.ar ? 'artist' : t.k === 4 ? esc(tyName(ck)) : KIND[t.k] || 'tag'}</i></button>`; }).join('') : '<span class="none">No matching tags</span>';
    sug.hidden = false;
  } catch (e) {}
}
$('#q').oninput = e => { clearTimeout(sugT); const val = e.target.value; sugT = setTimeout(() => { S.q = val; load(true); suggest(val); }, 220); };
$('#q').onfocus = () => suggest($('#q').value);
sug.onclick = e => { const b = e.target.closest('button'); if (!b) return; pickTag(b.dataset.t); if (!tEdit) b.classList.toggle('on', S.tags.has(b.dataset.t)); };
document.addEventListener('pointerdown', e => { if (!e.target.closest('.sw')) sug.hidden = true; });

function paintViews() {
  document.querySelectorAll('#views button[data-v]').forEach(b => { b.classList.toggle('on', b.dataset.v === S.view); b.setAttribute('aria-pressed', String(b.dataset.v === S.view)); });
  $('#vsort').value = S.sort; $('#vsort').disabled = S.view === 'recent' || S.view === 'resume';   // those two keep "newest first"
  const f = $('#fstat'); f.hidden = S.view !== 'fav';
  if (!f.hidden) f.innerHTML = [['', 'All'], ...STATUS.map(s => [s, s]), ['_none', 'No tag']].map(([k, l]) => `<button class="${S.status === k ? 'on' : ''}" data-s="${esc(k)}">${esc(l)}</button>`).join('');
}
$('#views').onclick = e => { const b = e.target.closest('button[data-v]'); if (!b) return; if (b.dataset.v === 'resume') syncPos(); S.view = b.dataset.v; S.status = ''; paintViews(); scrollTo(0, 0); load(true); };
$('#fstat').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.status = b.dataset.s; paintViews(); load(true); };
$('#vcant').onclick = () => { S.cant = !S.cant; $('#vcant').classList.toggle('on', S.cant); $('#vcant').setAttribute('aria-pressed', S.cant); scrollTo(0, 0); load(true); };
$('#vlen').onchange = e => { S.minlen = +e.target.value; scrollTo(0, 0); load(true); };
$('#vres').onchange = e => { S.minh = +e.target.value; scrollTo(0, 0); load(true); };
$('#vsort').onchange = e => { S.sort = e.target.value; if (window.Hub) Hub.set({vsort: S.sort}); scrollTo(0, 0); load(true); };   // remembered (Settings > Video shows the same choice)
function goHome() {   // clears search + tags and returns to the top of the library
  if (!$('#player').hidden) { closePlayer(); history.replaceState(null, '', location.pathname + location.search); }
  S.q = ''; S.tags.clear(); S.view = 'all'; S.status = ''; S.cant = false; $('#vcant').classList.remove('on'); paintViews(); $('#q').value = ''; sug.hidden = true; renderTags(); load(true); scrollTo(0, 0);
}
$('#home').onclick = goHome;

/* ---------- auto refresh when the library changes ---------- */
async function poll() {
  if (document.hidden) return;
  try {
    const ids = [...document.querySelectorAll('#grid .card[data-id]')].map(c => +c.dataset.id).slice(0, 150);
    const d = await (await fetch('api.php?a=rev&ids=' + ids.join(','))).json();
    if (d.gone && d.gone.length) dropCards(d.gone);   // a removed video disappears from the page by itself
    if (rev !== null && d.rev !== rev) { if ($('#player').hidden) load(true, order.length || PER); else pending = true; }
    rev = d.rev;
  } catch (e) {}
}
setInterval(poll, 15000); setTimeout(poll, 2000);   // also checks soon after opening, so deleted files vanish quickly
document.addEventListener('visibilitychange', () => { if (document.hidden) stopPrev(); else poll(); });

/* ---------- opening videos (every click is a history step, so Back returns to the previous video) ---------- */
let openTok = 0, pushed = 0, vstack = [], ctx = 'list';   // vstack = the videos you watched before this one (the Back button, mouse button 4); ctx = where this video was opened from: 'list' (the search / folder list), 'rel' (Related), 'eps' (Episodes)
const stopNextCd = () => { if (window.VIsland && VIsland.cancelCountdown) VIsland.cancelCountdown(); };
v.addEventListener('playing', stopNextCd);   // pushed = history steps made by opening videos from the list
async function fullOf(id) {   // a card of the list is the slim version of a video; whoever needs the play address and the rest asks for the full one here
  const x = V[id]; if (x && !x.slim) return x;
  try { const d = await (await fetch('api.php?a=video&id=' + id)).json(); if (d?.video) V[id] = d.video; } catch (e) {}
  return V[id];
}
async function openPlayer(id, mode = 'push', autoplay = false, startAt = 0) {
  const tok = ++openTok; stopNextCd();
  stopPrev(); hideTip(true); sprReset(); savePos();
  if (!V[id] || V[id].slim) {   // not loaded yet, or only the small card version: the full one comes from the server
    let d = null, net = false; try { d = await (await fetch('api.php?a=video&id=' + id)).json(); } catch (e) { net = true; }
    if (tok !== openTok) return;   // a newer click took over while this one was loading
    if (!d?.video) { toast(net ? 'No connection. Try again.' : 'That video is not in the library any more.'); history.replaceState(history.state, '', cur ? '#v' + cur.id : location.pathname + location.search); return; }   // put the address bar back to what is really showing
    V[id] = d.video;
  }
  if (mode !== 'back' && cur && cur.id !== id) { vstack.push(cur.id); if (vstack.length > 60) vstack.shift(); }   // remember where we came from
  cur = V[id]; seenId = 0; posId = 0; pendSeek = startAt || 0; lastSave = 0; $('#player').hidden = false; document.body.classList.add('lock');
  v.pause(); v.src = srcOf(cur); v.defaultPlaybackRate = v.playbackRate = spd;
  resetUI();   // the previous video's time, seek position and play/pause icon must not survive the switch
  if (autoplay) v.play().catch(() => {});   // opening a video does not start it
  $('#title').textContent = cur.name; $('#vinfo').textContent = vinfoText(cur); $('#dl').href = cur.play; $('#dl').download = cur.file; $('#newtag').value = ''; stage.classList.remove('hide');
  $('#warn').textContent = cantPlay(cur) ? '⚠ ' + whyNot(cur) + '.' : '';
  if (window.convAfterOpen) convAfterOpen();   // Video/conv.js: offers to make a copy that plays here, and resumes a conversion that is already running
  clearTimeout(qPoll); qPoll = 0; paintQ(); $('#player').scrollTop = 0; drawTags(); paintHeart(); related(id); episodes(id); loadSubs(id); updateSession();
  window.HubComments && HubComments.mount($('#vcomments'), {scope: 'video', target: id, time: () => v.currentTime || 0, seek: t => { v.currentTime = t; v.play().catch(() => {}); $('#stage').scrollIntoView({behavior: 'smooth', block: 'center'}); }});   // comments (Shared/js/comments.js, needs accounts)
  if (mode === 'push') { history.pushState({p: 1}, '', '#v' + id); pushed++; } else if (mode === 'replace' || mode === 'back') history.replaceState(history.state || {p: 1}, '', '#v' + id);
}
function closePlayer() {
  openTok++; pushed = 0; vstack = []; ctx = 'list'; stopNextCd();   // cancel an open that is still loading
  clearTimeout(qPoll); qPoll = 0;
  savePos(); exitFS(); v.pause(); v.removeAttribute('src'); v.load(); hideTip(true); sprReset(); pendSeek = 0; resetUI(); clearTimeout(hideT); stage.classList.remove('hide');
  psetOpen(false); setLock(false, true); $('#player').hidden = true; document.body.classList.remove('lock');
  window.HubComments && HubComments.unmount($('#vcomments')); $('#rel').innerHTML = ''; $('#eps').hidden = true; $('#player').classList.remove('haseps'); EPS = []; REL = []; cur = null;   // free the related cards too
  if (MS) { MS.metadata = null; MS.playbackState = 'none'; }
  if (pending || S.view === 'resume') { pending = false; load(true, order.length || PER); }   // the Continue list changes when you stop a video
  subTok++; v.querySelectorAll('track').forEach(t => t.remove()); SUBS = []; subI = -1;
}
$('#lockb').onclick = () => setLock(true);
{ const ov = $('#lockov'), ub = $('#unlockb'), cancel = () => { clearTimeout(lockHoldT); ub.classList.remove('holding'); };
  ov.addEventListener('pointerdown', e => { if (!e.target.closest('#unlockb')) { e.preventDefault(); showLockHint(); } });   // a tap anywhere only shows where the unlock button is
  ['click', 'dblclick', 'contextmenu', 'wheel', 'touchmove', 'touchstart', 'mousedown'].forEach(t => ov.addEventListener(t, e => { if (e.target.closest('#unlockb') && t !== 'contextmenu' && t !== 'wheel' && t !== 'touchmove') return; e.preventDefault(); e.stopPropagation(); if (t === 'click') showLockHint(); }, {passive: false}));
  ub.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); ub.classList.add('holding'); clearTimeout(lockHoldT); lockHoldT = setTimeout(() => setLock(false), 900); });   // hold for about a second
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => ub.addEventListener(t, cancel)); }
$('#close').onclick = () => {   // closes the player for good, however many videos were opened on the way
  const n = pushed; pushed = 0;
  if (n > 0 && history.state?.p === 1) { history.go(-n); setTimeout(() => { if (!$('#player').hidden) { history.replaceState(null, '', location.pathname + location.search); closePlayer(); } }, 400); return; }   // (popstate closes it; this only runs if the browser did not)
  history.replaceState(null, '', location.pathname + location.search); closePlayer();
};
$('#backtop').onclick = () => {   // the video you watched before this one (opened from Related / Episodes / Next), like the mouse's Back button; with none left it returns to the list. The X next to it closes everything at once.
  const id = vstack.pop(); if (id != null) openPlayer(id, 'back', true); else $('#close').click();
};
$('#player').onclick = e => { if (e.target.id === 'player') $('#close').click(); };   // click the empty side space = go back
addEventListener('popstate', () => {
  const id = +location.hash.slice(2);
  if (!id && !$('#player').hidden && vstack.length) { const pid = vstack.pop(); history.pushState({p: 1}, '', '#v' + pid); openPlayer(pid, 'back', true); return; }   // mouse button 4 / swipe back = the previous video first, the list when there is none
  id ? openPlayer(id, 'none') : $('#player').hidden || closePlayer();
});

const openCard = e => {
  const mb = e.target.closest('.cmore');
  if (mb) { e.preventDefault(); e.stopPropagation(); openCardMenu(mb); return; }   // the ⋯ drawer (Video/cardx.js)
  if (lpFired) { lpFired = false; e.preventDefault(); return; }
  const c = e.target.closest('.card'); if (!c || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;   // ctrl/middle-click = new tab
  e.preventDefault(); ctx = $('#player').hidden ? 'list' : 'rel'; openPlayer(+c.dataset.id, $('#player').hidden ? 'push' : 'replace');   // a video opened from inside the player replaces the current one: Back / Close leave in ONE step
};
grid.onclick = $('#rel').onclick = openCard;

async function related(id) {
  $('#rel').innerHTML = '';
  let d; try { d = await (await fetch('api.php?a=related&id=' + id)).json(); } catch (e) { return; }
  if (!cur || cur.id !== id || !Array.isArray(d?.videos)) return;
  d.videos.forEach(x => V[x.id] = x); REL = d.videos.map(x => x.id);
  $('#rel').innerHTML = d.videos.map((x, i) => card(x, x.shared + ' shared tag' + (x.shared > 1 ? 's' : ''), i)).join('') || '<p style="opacity:.5">Nothing related yet</p>';
}

/* ---------- controls ---------- */
const pp = () => v.paused ? v.play().catch(() => {}) : v.pause();
const skip = s => { if (!(v.duration > 0)) return; v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + s)); if (window.VIsland && !$('#player').hidden) VIsland.skip(s, v.currentTime); };
let shufRecent = [];
function pickShuffle() {   // random, but never the same video again right away
  const pool = order.filter(x => x !== cur.id && !shufRecent.includes(x)), c = pool.length ? pool : order.filter(x => x !== cur.id);
  const j = c[Math.random() * c.length | 0]; if (j != null) { shufRecent.push(j); shufRecent = shufRecent.slice(-Math.min(8, order.length >> 1)); } return j;
}
/* Auto next: after a video ends the island shows "Up next: <title> in 5 s" with Cancel / Play now. 0 s (key vcd) = go on at once.
   It goes on at once when the page is in the background (a locked phone keeps playing) or the island is not available. */
const useEps = () => EPS.length > 1 && !(ctx === 'list' && cur && order.includes(cur.id));   // Next / Previous follow the list you opened the video from (your search, a tag, a folder); the episode list only when you came from the episodes
function peekNextId() {   // the id next() would open (null when it cannot know, e.g. shuffle)
  if (!cur || (shuf && EPS.length <= 1)) return null; const inEps = useEps(); let L = inEps ? EPS : order, i = L.indexOf(cur.id);
  if (!inEps && i < 0 && REL.length) { L = REL; i = -1; }
  let j = L[i + 1]; if (j == null && rep == 1) j = L[0]; return j == null ? null : j;
}
function countdownNext(go, title) {
  const secs = +get('vcd', 5) || 0, id = title == null ? peekNextId() : null, t = title != null ? title : (id != null && V[id] ? V[id].name : '');
  if (!secs || !window.VIsland || !VIsland.countdown || document.visibilityState !== 'visible' || $('#player').hidden) { go(); return; }
  VIsland.countdown({title: 'Up next', text: t, seconds: secs, go});
}
async function next() {   // inside a series "next" is the next episode; a video opened from Related continues through Related
  if (!cur) return;
  const id = cur.id, inEps = useEps(); let L = inEps ? EPS : order, i = L.indexOf(id);
  if (!inEps && i < 0 && REL.length) { L = REL; i = -1; }
  let j = shuf && !inEps ? pickShuffle() : L[i + 1];
  if (j == null && L === order && !S.done) { await load(); if (!cur || cur.id !== id) return; j = order[i + 1]; }   // keep going past the first page
  if (j == null && rep == 1) j = L[0];
  if (j != null) openPlayer(j, 'replace', true);
}
function prev() {   // like every media player: first press restarts, second press goes back
  if (!cur) return; if (v.currentTime > 3) { v.currentTime = 0; return; }
  const inEps = useEps(), L = inEps ? EPS : order, i = L.indexOf(cur.id); if (i < 0 && !inEps) { v.currentTime = 0; return; }
  openPlayer(L[i > 0 ? i - 1 : L.length - 1], 'replace', true);
}
$('#pp').onclick = pp; $('#next').onclick = next; $('#prev').onclick = prev; $('#b5').onclick = () => skip(-5); $('#f5').onclick = () => skip(5);
/* ---------- player settings (the gear): speed, repeat, shuffle, subtitles, auto play next, A-B loop. On a phone it is a sheet at the bottom, on a desktop a panel above the controls. ---------- */
const SPS = [...SP].sort((a, b) => a - b);
let spd = Math.max(.25, Math.min(4, +get('vspdr', 1) || 1));   // playback speed: any value from 0.25x to 4x (slider, - / + buttons, < > keys)
$('#spdseg').innerHTML = '<button type="button" id="spdm" aria-label="Slower">−</button><input id="spdr" class="vsl" type="range" min="0.25" max="4" step="0.05" aria-label="Playback speed"><button type="button" id="spdp" aria-label="Faster">+</button><em id="spdv"></em>';
const setSw = (b, on) => { b.setAttribute('aria-checked', on); b.classList.toggle('on', on); };
const paintOpts = () => {
  $('#repseg').querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.r === rep));
  $('#spdr').value = spd; $('#spdr').style.setProperty('--p', (spd - .25) / 3.75 * 100); $('#spdv').textContent = +spd.toFixed(2) + '×';
  setSw($('#shuf'), shuf); setSw($('#auto'), auto); $('#gear').dataset.s = +spd.toFixed(2);   // (the gear shows the speed while it is not 1x)
  setSw($('#rempos'), rem);
};
/* ---------- quality: the original file, or a lighter copy (720p, about 3 Mbit/s) that streams well over Wi-Fi ---------- */
function vqPref() { const o = get('vq', ''); return o || (window.HubLoad ? HubLoad.cfg().vq : 'orig'); }   // '' = follow Settings > Connection > Loading
function srcOf(c) { return (c.lite && vqPref() === 'lite') ? c.lite.url : c.play; }
let qPoll = 0;
const qMsg = (t, cls) => { const e = $('#qtxt'); e.textContent = t; e.className = cls || ''; };
function switchSrc(url) {   // change the file but keep the place and keep playing if it was playing
  if (!cur || v.getAttribute('src') === url) return; const t = v.currentTime, was = !v.paused;
  pendSeek = t > 1 ? t : 0; v.src = url; v.defaultPlaybackRate = v.playbackRate; if (was) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
}
function paintQ() {
  const pref = vqPref(), has = !!(cur && cur.lite); $('#qseg').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.q === pref));
  $('#qmake').hidden = !(cur && pref === 'lite' && !has) || !!qPoll; $('#qmake').textContent = 'Make a light copy'; if (!cur) return;
  if (has) qMsg('Light copy: ' + mb(cur.lite.size) + ' instead of ' + mb(cur.size) + (pref === 'lite' ? ' (playing it)' : ''), pref === 'lite' ? 'good' : '');
  else if (!qPoll) qMsg(pref === 'lite' ? 'This video has no light copy yet. Making one takes a few minutes and happens on the server.' : '');
  $('#qinfo').hidden = !$('#qtxt').textContent;
}
async function liteStep(retry) {
  if (!cur) return; const id = cur.id; let d; clearTimeout(qPoll); qPoll = 0;
  try { d = await (await fetch('api.php?a=lite&id=' + id + (retry === true ? '&retry=1' : ''), {cache: 'no-store'})).json(); } catch (e) { d = {error: 'Could not reach the server.'}; }
  if (!cur || cur.id !== id) return;   // another video was opened meanwhile (the job keeps running on the server)
  if (d.ready) { cur.lite = {url: d.url, size: d.size}; paintQ(); if (vqPref() === 'lite') switchSrc(d.url); toast('Light copy is ready'); return; }
  if (d.working) { qMsg('Making the light copy… ' + Math.round((d.pct || 0) * 100) + '%'); $('#qinfo').hidden = false; $('#qmake').hidden = true; qPoll = setTimeout(liteStep, 3000); return; }
  if (d.busy) { qMsg('Another light copy is being made. Waiting for it…'); $('#qinfo').hidden = false; $('#qmake').hidden = true; qPoll = setTimeout(liteStep, 8000); return; }
  qMsg(d.error || 'Could not make the light copy.', 'bad'); $('#qinfo').hidden = false; $('#qmake').hidden = false; $('#qmake').textContent = 'Try again';
}
$('#qseg').onclick = e => { const b = e.target.closest('button[data-q]'); if (!b) return; store('vq', b.dataset.q); if (cur) switchSrc(srcOf(cur)); paintQ(); if (window.VIsland) VIsland.notify('Quality: ' + b.textContent.trim()); };
$('#qmake').onclick = () => { qMsg('Starting…'); $('#qinfo').hidden = false; $('#qmake').hidden = true; liteStep($('#qmake').textContent === 'Try again'); };
$('#qchk').onclick = async () => {   // read a few MB from the server the way the player does and compare with what the video needs
  if (!cur) return; const btn = $('#qchk'), url = v.getAttribute('src') || srcOf(cur), isLite = !!(cur.lite && url === cur.lite.url), size = isLite ? cur.lite.size : cur.size, want = 6 * 1048576;
  btn.disabled = true; qMsg('Measuring the connection to the server…'); $('#qinfo').hidden = false; let got = 0, t0 = performance.now(), sec = 0;
  try {
    const from = size > want * 3 ? Math.floor(Math.random() * (size - want * 2)) : 0;   // somewhere in the middle: not in the browser's cache
    const r = await fetch(url, {headers: {Range: 'bytes=' + from + '-' + (from + want - 1)}, cache: 'no-store'}); t0 = performance.now();
    const rd = r.body.getReader(); for (;;) { const x = await rd.read(); if (x.done) break; got += x.value.length; if (got >= want) { rd.cancel(); break; } }
    sec = (performance.now() - t0) / 1000;
  } catch (e) { btn.disabled = false; return qMsg('The test failed: ' + (e.message || e) + '.', 'bad'); }
  btn.disabled = false; if (got < 400000 || sec <= 0) return qMsg('This file is too small to measure.');
  const link = got * 8 / 1e6 / sec, need = cur.dur > 0 ? size * 8 / 1e6 / cur.dur : 0, ratio = need ? link / need : 99, fx = n => n >= 10 ? Math.round(n) : n.toFixed(1);
  const via = /media\.php/.test(url) ? ' The file is sent through PHP because a PIN is set; that is a little slower than direct.' : '', hard = /hevc|h265|av1|vp9/i.test(cur.vc || '') ? ' ' + String(cur.vc).toUpperCase() + ' is heavy to decode: many phones and TVs cannot do it in hardware.' : '';
  if (!need) qMsg('This device reads ' + fx(link) + ' Mbit/s from the server.' + via);
  else if (ratio >= 3) qMsg('Connection is fine: ' + fx(link) + ' Mbit/s available, the video needs about ' + fx(need) + '. If it still stutters the network is not the cause.' + hard + via, 'good');
  else if (ratio >= 1.5) qMsg('Borderline: ' + fx(link) + ' Mbit/s available, the video needs about ' + fx(need) + ' on average and more in busy scenes. ' + (cur.lite ? 'The light copy is safer: choose Light.' : 'A light copy is safer.') + via);
  else qMsg('Too slow for this video: ' + fx(link) + ' Mbit/s available, it needs about ' + fx(need) + '. ' + (cur.lite ? 'Choose Light: this video already has a light copy.' : 'Choose Light and make a light copy (about 3 Mbit/s).') + via, 'bad');
  if (ratio < 3 && !cur.lite) { $('#qmake').hidden = false; }
};
$('#repseg').onclick = e => { const b = e.target.closest('button[data-r]'); if (!b) return; rep = +b.dataset.r; store('vrep', rep); paintOpts(); };
$('#shuf').onclick = () => { shuf = !shuf; store('vshuf', shuf ? 1 : 0); paintOpts(); };
$('#auto').onclick = () => { auto = !auto; store('vauto', auto ? 1 : 0); paintOpts(); };
const setSpeed = r => { spd = Math.round(Math.max(.25, Math.min(4, +r || 1)) * 20) / 20; v.playbackRate = v.defaultPlaybackRate = spd; store('vspdr', spd); paintOpts(); };
const stepSpeed = d => { setSpeed(Math.round(spd * 4) / 4 + d * .25); flash(1, +spd.toFixed(2) + 'x'); };
$('#spdr').oninput = e => setSpeed(+e.target.value);
$('#spdm').onclick = () => stepSpeed(-1); $('#spdp').onclick = () => stepSpeed(1);
const pset = $('#pset');
const psetOpen = on => { pset.hidden = !on; $('#gear').setAttribute('aria-expanded', on); $('#gear').classList.toggle('on', on); if (on) { stage.classList.remove('hide'); paintOpts(); } };
$('#gear').onclick = () => psetOpen(pset.hidden); $('#psx').onclick = () => psetOpen(false);
document.addEventListener('pointerdown', e => { if (!pset.hidden && !e.target.closest('#pset,#gear')) psetOpen(false); }, true);
const paintWide = () => { $('#player').classList.toggle('wide', wide); $('#wide').classList.toggle('on', wide); $('#wide').title = wide ? 'Normal size (T)' : 'Large player (T)'; };   // large player: the video uses the whole width (the episode list stays beside it)
$('#wide').onclick = () => { wide = !wide; store('vwide', wide ? 1 : 0); paintWide(); };
paintWide();
$('#rempos').onclick = () => { rem = !rem; store('vrem', rem ? 1 : 0); paintOpts(); if (rem) savePos(); };
paintOpts();
if (document.pictureInPictureEnabled) { $('#pip').hidden = false; $('#pip').onclick = () => document.pictureInPictureElement ? document.exitPictureInPicture() : v.requestPictureInPicture().catch(() => {}); }

const posKey = id => 'pos' + id, POSMAX = 200;
const resumeIds = () => { try { return JSON.parse(get('vposidx', '[]')).filter(id => { const o = readPos(id); return o && o.d > 0 && o.t > 10 && o.t < o.d - 20; }); } catch (e) { return []; } };   // stopped halfway, newest first
const readPos = id => { try { const o = JSON.parse(get(posKey(id), 'null')); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } };
function progHTML(id) { const o = readPos(id);   // shown whenever a position is saved (the Continue tab lists those too)
  return o && o.d > 0 && o.t > 10 && o.t < o.d - 20 ? `<i class="prog" style="width:${Math.min(100, o.t / o.d * 100).toFixed(1)}%"></i>` : ''; }
function paintProg(id) { document.querySelectorAll(`.card[data-id="${id}"] .th`).forEach(th => { th.querySelector('.prog')?.remove(); th.insertAdjacentHTML('beforeend', progHTML(id)); }); }
function indexPos(id, add) {   // newest 200 positions are kept, older ones are dropped so localStorage never fills up
  try { let L = JSON.parse(get('vposidx', '[]')).filter(x => x !== id); if (add) { L.unshift(id); L.slice(POSMAX).forEach(x => localStorage.removeItem(posKey(x))); L = L.slice(0, POSMAX); } store('vposidx', JSON.stringify(L)); } catch (e) {}
}
function savePos() {   // only the video that is really loaded, only when the option is On
  if (!rem || !cur || posId !== cur.id || !(v.currentTime > 1) || !v.getAttribute('src')) return;
  store(posKey(cur.id), JSON.stringify({t: v.currentTime, d: v.duration || 0, f: cur.file, u: Date.now()})); indexPos(cur.id, true); paintProg(cur.id); pushPos(v.paused);
}
function forgetPos(id) {
  try { localStorage.removeItem(posKey(id)); const d = posDel(); d[id] = Date.now(); store('vposdel', JSON.stringify(d)); } catch (e) {} indexPos(id, false); paintProg(id); pushPos(true);   // (the note that it was forgotten goes to the other devices too)
}

/* ---------- positions are shared through the server (storage/vstate.json): every device continues where another one stopped.
   localStorage stays as the cache, so everything still works while the server is unreachable; the next sync catches up. ---------- */
let posBusy = false, posAgain = false, posPushT = 0, lastPush = 0;
const posDel = () => { try { return JSON.parse(get('vposdel', '{}')) || {}; } catch (e) { return {}; } };
function posItems(last) {   // what changed on this device since the last successful sync (the first sync sends everything)
  const items = []; let L = []; try { L = JSON.parse(get('vposidx', '[]')); } catch (e) {}
  for (const id of L) { const o = readPos(id); if (o && o.t > 1) { if (!o.u) o.u = 1; if (o.u > last) items.push({id, t: o.t, d: o.d || 0, u: o.u}); } }
  const del = posDel(); for (const id in del) if (del[id] > last) items.push({id: +id, x: 1, u: del[id]});
  return items;
}
function pushPos(force) {   // while playing at most every 15 s; pause / close / forgetting send right away
  if (force || Date.now() - lastPush > 15000) { clearTimeout(posPushT); posPushT = 0; syncPos(); }
  else if (!posPushT) posPushT = setTimeout(() => { posPushT = 0; syncPos(); }, 15000 - (Date.now() - lastPush));
}
async function syncPos() {
  if (posBusy) { posAgain = true; return; } posBusy = true; lastPush = Date.now();
  try {
    const last = +get('vpossync', 0), t0 = Date.now(), del = posDel();
    const r = await fetch('api.php?a=possync', {method: 'POST', body: JSON.stringify({now: t0, items: posItems(last)}), headers: {'Content-Type': 'text/plain'}, keepalive: true}), d = await r.json();
    if (!d || !d.pos) throw 0;
    const t1 = Date.now(); let changed = false;
    for (const id in d.pos) {   // take over what another device saved later than ours (a = age in ms: converted to this clock)
      const e = d.pos[id], su = t1 - e.a, o = readPos(+id), lu = o ? (o.u || 1) : 0; if (su <= lu + 2000) continue;
      if (e.x) { if (o) { localStorage.removeItem(posKey(+id)); changed = true; } } else { store(posKey(+id), JSON.stringify({t: e.t, d: e.d, f: e.f, u: su})); changed = true; }
    }
    let L = []; try { L = JSON.parse(get('vposidx', '[]')); } catch (e) {}
    const ids = new Set(L); for (const id in d.pos) if (!d.pos[id].x) ids.add(+id);
    for (const id of [...ids]) { const o = readPos(id); if (!d.pos[id] && o && (o.u || 1) <= last) { localStorage.removeItem(posKey(id)); ids.delete(id); changed = true; } }   // the server no longer has it (video deleted): drop our copy
    const L2 = [...ids].filter(id => readPos(id)).sort((a, b) => (readPos(b).u || 0) - (readPos(a).u || 0)); L2.slice(POSMAX).forEach(x => localStorage.removeItem(posKey(x)));
    store('vposidx', JSON.stringify(L2.slice(0, POSMAX)));
    for (const id in del) if (del[id] <= t0) delete del[id]; store('vposdel', JSON.stringify(del)); store('vpossync', t0);
    if (changed) { document.querySelectorAll('.card[data-id]').forEach(c => paintProg(+c.dataset.id)); if (S.view === 'resume') load(true, order.length || PER); }
  } catch (e) {} finally { posBusy = false; if (posAgain) { posAgain = false; setTimeout(syncPos, 500); } }   // offline: nothing is lost, the next sync sends it
}
addEventListener('pagehide', () => { try { savePos(); if (navigator.sendBeacon) navigator.sendBeacon('api.php?a=possync', JSON.stringify({now: Date.now(), items: posItems(+get('vpossync', 0))})); } catch (e) {} });   // closing the tab / app: the last position still gets out

/* The control bar is always painted from the video element's REAL state, in one place.
   (Changing src / load() cancels the browser's queued "pause" event, which is why the icon and the
   timeline used to stay stuck on the previous video.) */
const ppIcon = () => icon($('#pp'), v.paused ? 'play' : 'pause');
function paintTime(force) {
  const d = v.duration, ok = isFinite(d) && d > 0;
  $('#td').textContent = ok ? fmt(d) : '0:00';
  if (dragging && !force) return;
  $('#tc').textContent = fmt(ok ? v.currentTime : 0); $('#seek').value = ok ? v.currentTime / d * 1000 : 0;
}
function paintBuf() {   // how far the video is downloaded (thin line under the seek bar)
  const b = v.buffered, d = v.duration, t = v.currentTime; let f = 0;
  if (b.length && d > 0) for (let i = 0; i < b.length; i++) if (b.start(i) <= t + .5 && b.end(i) >= t) f = b.end(i) / d;
  $('#seekw').style.setProperty('--buf', Math.min(1, f));
}
function resetUI() { abClear(false); dragging = false; lastUI = 0; paintTime(true); ppIcon();   // a new video never inherits the loop
  $('#seekw').style.setProperty('--buf', 0); $('#flash').className = ''; }

/* ---------- subtitles: "Name.srt" / "Name.en.vtt" next to the video (server converts SRT -> WebVTT) ---------- */
let SUBS = [], subI = -1, subTok = 0;
async function loadSubs(id, pick) {   // pick = the number of a subtitle to switch on (the one that was just added)
  const tok = ++subTok; v.querySelectorAll('track').forEach(t => t.remove()); SUBS = []; subI = -1;
  let d; try { d = await (await fetch('api.php?a=subs&id=' + id)).json(); } catch (e) { d = null; }
  if (tok !== subTok || !cur || cur.id !== id) return;
  SUBS = d?.subs || [];
  SUBS.forEach(x => { const t = document.createElement('track'); t.kind = 'subtitles'; t.label = x.label; t.src = 'api.php?a=sub&id=' + id + '&n=' + x.n; v.appendChild(t); t.track.mode = 'disabled'; });
  $('#ccsel').innerHTML = '<option value="-1">' + (SUBS.length ? 'Off' : 'None yet') + '</option>' + SUBS.map((x, k) => `<option value="${k}">${esc(x.label)}</option>`).join(''); $('#ccrow').hidden = false;
  if (pick != null && SUBS.length) setSub(Math.max(0, SUBS.findIndex(x => x.n === pick))); else if (SUBS.length && get('vcc', '0') === '1') setSub(0);   // once you switch them on they stay on for the next videos
}
async function addSubs(files) {   // from the + Add button or dropped on the video
  const id = cur && cur.id; if (!id) return; let last = null, bad = '';
  for (const f of files) {
    if (!/\.(srt|vtt|ass|ssa)$/i.test(f.name)) { bad = 'Only .srt, .vtt, .ass and .ssa files.'; continue; }
    const fd = new FormData(); fd.append('id', id); fd.append('file', f);
    try { const d = await (await fetch('api.php?a=subup', {method: 'POST', body: fd})).json(); if (d.ok) last = d.n; else bad = d.error || 'Could not add it.'; } catch (e) { bad = 'No connection.'; }
  }
  if (bad) toast(bad);
  if (last != null) { await loadSubs(id, last); toast('Subtitles added: ' + (SUBS[subI]?.label || '')); }
}
$('#ccadd').onclick = () => $('#ccfile').click();
$('#ccdel').onclick = async () => {   // delete the subtitle that is on (only one added from the player)
  const x = SUBS[subI], id = cur && cur.id; if (!x || !x.del || !id) return;
  if (!await ask({title: 'Delete this subtitle?', text: '“' + x.label + '” is removed from the disk. The video is not touched.', yes: 'Delete'})) return;
  const fd = new FormData(); fd.append('id', id); fd.append('n', x.n);
  try { const d = await (await fetch('api.php?a=subdel', {method: 'POST', body: fd})).json(); if (d.error) { toast(d.error); return; } } catch (e) { toast('No connection.'); return; }
  await loadSubs(id); toast('Subtitle deleted');
};
$('#ccfile').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) addSubs(fs); };
{ const st = $('#stage'), isF = e => [...(e.dataTransfer?.types || [])].includes('Files');
  st.addEventListener('dragover', e => { if (isF(e)) e.preventDefault(); });
  st.addEventListener('drop', e => { if (!isF(e)) return; e.preventDefault(); addSubs([...e.dataTransfer.files]); }); }
function setSub(i) {   // -1 = off
  subI = i; [...v.textTracks].forEach((t, k) => t.mode = k === i ? 'showing' : 'disabled');
  $('#ccsel').value = i; $('#ccdel').hidden = !(i >= 0 && SUBS[i] && SUBS[i].del); store('vcc', i >= 0 ? 1 : 0);
}
$('#ccsel').onchange = e => { setSub(+e.target.value); if (window.VIsland) VIsland.notify(subI >= 0 ? 'Subtitles: ' + SUBS[subI].label : 'Subtitles off'); };
const ccCycle = () => { if (!SUBS.length) { toast('No subtitles yet: use + Add in the player settings.'); return; } setSub(subI + 1 >= SUBS.length ? -1 : subI + 1); toast(subI >= 0 ? 'Subtitles: ' + SUBS[subI].label : 'Subtitles off'); };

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
  const tok = sprTok; let d; try { d = await (await fetch('sprite.php?id=' + id)).json(); } catch (e) { return; }
  if (tok !== sprTok || !cur || cur.id !== id || !d || !d.ok) return;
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
   TOUCH: tap = show / hide the controls in fullscreen (play / pause when not fullscreen), double tap on the sides = -10 s / +10 s (pplus.js), double tap in the middle = play / pause. */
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
/* ---------- tags + rename for the open video ---------- */
const slug = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
/* folder tags ("system" tags) come from the folder names: shown with a folder mark and no ×, exactly like the name tags in Manga */
const dictWhy = (x, t) => x.dict && x.dict[t] ? x.dict[t] : '';   // tags of the name dictionary: removable, with the reason
const tagChip = (x, t) => (x.sys || []).includes(t)
  ? `<span class="${kc(t)} sys${S.tags.has(t) ? ' on' : ''}" title="Read from the video itself (its resolution)"><svg class="ic"><use href="#i-info"/></svg><i class="tgt" data-f="${esc(t)}" role="button" tabindex="0" title="${S.tags.has(t) ? 'Filter on: click to turn it off' : 'Show only videos with this tag'}">${esc(t)}</i></span>`
  : `<span class="${kc(t)}${dictWhy(x, t) ? ' dct' : ''}${S.tags.has(t) ? ' on' : ''}">${dictWhy(x, t) ? '<svg class="ic"><use href="#i-book-open"/></svg>' : ''}<i class="tgt" data-f="${esc(t)}" role="button" tabindex="0" title="${dictWhy(x, t) ? esc('From the name dictionary: ' + dictWhy(x, t)) : S.tags.has(t) ? 'Filter on: click to turn it off' : 'Show only videos with this tag'}">${esc(t)}</i> <u data-t="${esc(t)}" role="button" aria-label="Remove tag ${esc(t)}" title="${dictWhy(x, t) ? 'Never tag this video with it again' : 'Remove this tag from the video'}">×</u></span>`;
const drawArtist = () => {   // [ ARTIST | name ] right above the tags: click the name = only this artist's videos
  const a = cur && cur.artist, el = $('#vartist'), on = a && S.tags.has('artist:' + a); el.hidden = !a;
  el.innerHTML = a ? `<button type="button" class="vart${on ? ' on' : ''}" data-f="${esc('artist:' + a)}" title="${on ? 'Filter on: click to turn it off' : 'Show only videos by ' + esc(a)}"><b>Artist</b><span>${esc(a)}</span></button>` : '';
};
const drawTags = () => { drawArtist(); $('#vtags').innerHTML = cur.tags.map(t => tagChip(cur, t)).join(''); $('#vtags').closest('.vtagrow').hidden = !cur.tags.length; };
function playerFilter(tag) {   // a tag or the artist clicked in the player: show only those videos, click again = off
  S.tags.has(tag) ? S.tags.delete(tag) : S.tags.add(tag); S.view = 'all'; S.status = ''; paintViews();
  $('#close').click(); renderTags(); load(true).then(listTop); scrollTo(0, 0);
}
$('#vartist').onclick = e => { const b = e.target.closest('[data-f]'); if (b) playerFilter(b.dataset.f); };
const tagReq = async (op, tag) => { try { return await (await fetch('api.php?a=tag', {method: 'POST', body: new URLSearchParams({id: cur.id, tag, op})})).json(); } catch (e) { return {error: 'Network error'}; } };
$('#vtags').onclick = async e => {
  const f = e.target.closest('[data-f]'); if (f) { playerFilter(f.dataset.f); return; }
  const t = e.target.dataset.t; if (!t || !cur) return;
  const d = await tagReq('del', t); if (d.error) { toast('⚠ ' + d.error); return; }
  cur.tags = cur.tags.filter(x => x !== t); drawTags(); related(cur.id); dropTagCache();
};
$('#newtag').onkeydown = async e => {
  if (e.key !== 'Enter' || e.isComposing || !cur) return; const t = slug(e.target.value); if (!t) { if (e.target.value.trim()) toast('A tag needs at least one letter or number'); return; }
  const d = await tagReq('add', t); if (d.error) { toast('⚠ ' + d.error); return; }
  if (!cur.tags.includes(t)) cur.tags.push(t); e.target.value = ''; drawTags(); related(cur.id); dropTagCache();
};
const dropTagCache = () => { try { localStorage.removeItem('tagCache2'); } catch (e) {} };
/* ---------- tag kinds: the top folder + hand-made tags live on the home page; categories (folders in between) and
   characters (the video's own folder) appear as extra rows once you pick a tag / search, or when you switch them on ---------- */
const KIND = ['folder', 'category', 'character', 'tag'];
function fillKinds(cur, autoNow) {   // the Type selector of the tag dialog: automatic, the 4 built-in kinds, your own types, "+ New type"
  $('#tkind').innerHTML = `<option id="tkauto" value="auto">Automatic (now: ${esc(autoNow)})</option><option value="top">Folder (home page row)</option><option value="cat">Category</option><option value="char">Character</option><option value="tag">Plain tag</option>` + TT.types.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('') + '<option value="__new">＋ New type…</option>';
  $('#tkind').value = cur; if ($('#tkind').value !== cur) $('#tkind').value = 'auto'; $('#tkind').dataset.prev = $('#tkind').value;
}
$('#tkind').onchange = e => { if (e.target.value === '__new') { e.target.value = e.target.dataset.prev || 'auto'; TTUI.open(true); } else e.target.dataset.prev = e.target.value; };
let ttDirty = false;
const TTUI = TagTypesUI.create({video: true, get: () => TT, ask: o => ask(o),
  builtins: [['top', 'Folder'], ['cat', 'Category'], ['char', 'Character'], ['tag', 'Plain tag']],
  preview: (v, id) => fetch('api.php?a=types', {method: 'POST', body: new URLSearchParams({op: 'preview', id, ...v})}).then(x => x.json()).catch(() => ({error: 'Network error'})),   // what would this rule find? (nothing is saved)
  post: async body => { const r = await fetch('api.php?a=types', {method: 'POST', body: new URLSearchParams(body)}).then(x => x.json()).catch(() => ({error: 'Network error'})); if (!r.error) { setTT(r); ttDirty = true; renderTags(); } return r; },
  onClose: () => { if (!ttDirty) return; ttDirty = false; dropTagCache(); renderTags(); load(true, order.length || PER); if (!tmodal.hidden) fillKinds($('#tkind').dataset.prev || 'auto', 'automatic'); }});   // (a type made from the tag dialog shows up in its selector)
const wantF = () => !!(S.tags.size || S.q.trim() || fon('cat') || fon('char') || TT.types.some(t => fon(t.id)));
async function loadFacets() {
  const tok = ++fTok;
  if (!wantF()) { facets = {cat: [], char: []}; renderFacets(); return; }
  const p = new URLSearchParams({a: 'facets', q: S.q, tags: [...S.tags].join(','), view: S.view, status: S.status, ids: S.view === 'resume' ? resumeIds().join(',') : ''});
  let d; try { d = await (await fetch('api.php?' + p)).json(); } catch (e) { return; }
  if (tok !== fTok || !d || !d.cat) return;
  facets = d; for (const k in d) (d[k] || []).forEach(t => { TC[t.tag] = t.c; TK[t.tag] = k; }); renderFacets();   // k = cat | char | a type id
}
function renderFacets() {
  const row = (k, label) => (facets[k] || []).length && fon(k) ? `<div class="frow"><b class="k-${k}">${label}</b>${facets[k].map(t => `<button class="${S.tags.has(t.tag) ? 'on ' : ''}k-${k}${TSEL.has(t.tag) ? ' tsel' : ''}" data-t="${esc(t.tag)}">${esc(t.tag)}<i>${t.c}</i></button>`).join('')}</div>` : '';
  const html = row('cat', 'Categories') + row('char', 'Characters') + TT.types.map(t => facets[t.id] ? row(t.id, esc(t.name)) : '').join(''), f = $('#facets'); f.innerHTML = html; f.hidden = !html;
}
$('#facets').onclick = e => { const t = e.target.closest('button')?.dataset.t; if (!t) return; if (selOn && tEdit) toggleTSel(t); else pickTag(t); };
/* EDIT MODE (one mode for everything): a tap on a video edits it, a tap on a tag renames / merges / deletes it, the tick box on a tag collects
   several tags to delete at once, and "Select" (only visible in here) picks many videos for a bulk action. Tap Edit again to go back to normal. */
function setTagEdit(on) {
  tEdit = on; document.body.classList.toggle('tedit', on); $('#tagedit').classList.toggle('on', on); $('#tagedit').setAttribute('aria-pressed', String(on));
  $('#selmode').hidden = !on; if (!on) { if (selOn) setSel(false); TSEL.clear(); }
  renderTags(); renderFacets(); paintTagBar();   // (the ⚙ Types button and the tick boxes only show while editing)
  if (on) toast('Edit mode: tap a video to edit it, tap a tag to rename or delete it. “Select” (next to Edit) picks several videos or tags at once.');
}
function toggleTSel(t) { TSEL.has(t) ? TSEL.delete(t) : TSEL.add(t); renderTags(); renderFacets(); paintTagBar(); }
function paintTagBar() { const n = TSEL.size; $('#tagbar').hidden = !(tEdit && selOn && n); $('#tagn').textContent = n + ' tag' + (n === 1 ? '' : 's') + ' selected'; }
$('#tagclear').onclick = () => { TSEL.clear(); renderTags(); renderFacets(); paintTagBar(); };
$('#tagdel').onclick = async () => {
  const tags = [...TSEL]; if (!tags.length) return; const isFolder = t => TK[t] === 'top' || Object.values(V).some(x => (x.sys || []).includes(t)), folderish = tags.filter(isFolder);   // (a tag that is a folder name on at least one video shown)
  const x = $('#qextra'); x.hidden = !folderish.length; $('#qchk').checked = true; $('#qchkt').textContent = 'Also move the videos out of the folders these tags come from (' + folderish.join(', ') + ')';
  const ok = await ask({title: 'Delete ' + tags.length + ' tag' + (tags.length === 1 ? '' : 's') + '?', name: tags.join(', '), text: 'They are removed from every video that has them. The videos and folders themselves stay as they are' + (folderish.length ? ', except for the folder tags if you leave the box ticked.' : '.'), yes: 'Delete tags', red: true});
  const lift = !x.hidden && $('#qchk').checked; x.hidden = true; if (!ok) return;
  const body = new URLSearchParams(); tags.forEach(t => body.append('tags[]', t)); body.set('folder', lift ? '1' : '0');
  let d; try { d = await (await fetch('api.php?a=tagdelete', {method: 'POST', body})).json(); } catch (e) { d = {error: 'Network error'}; }
  if (!d || d.error) { toast('⚠ ' + (d?.error || 'Something went wrong')); return; }
  tags.forEach(t => S.tags.delete(t)); TSEL.clear(); dropTagCache(); paintTagBar(); toast('Deleted ' + d.tags + ' tag' + (d.tags === 1 ? '' : 's') + (d.moved ? ' · ' + d.moved + ' video' + (d.moved === 1 ? '' : 's') + ' moved' : '') + (d.warn ? ' · ' + d.warn : ''));
  renderTags(); load(true, order.length || PER);
};
grid.addEventListener('click', e => {   // in edit mode a tap on a video opens its editor (never plays it); its own heart / pencil buttons keep working
  if (!tEdit || selOn) return; const c = e.target.closest('.card'); if (!c || e.target.closest('.cfav,.cpen,[data-retry],[data-clear]')) return;
  e.preventDefault(); e.stopPropagation(); openEdit(+c.dataset.id);
}, true);
$('#tagedit').onclick = () => setTagEdit(!tEdit);

/* rename a tag everywhere (all videos that have it) + optionally the folder on disk */
const tmodal = $('#tmodal'); let tOld = '';
let tKind0 = 'auto', tName0 = '';
async function openTagEdit(tag) {
  let d; try { d = await (await fetch('api.php?a=tagrename', {method: 'POST', body: new URLSearchParams({old: tag})})).json(); } catch (e) { toast('Network error'); return; }
  if (!d || d.error) { toast(d?.error || 'Could not read that tag'); return; }
  tOld = tag; $('#tnm').value = d.name; tName0 = d.name; tKind0 = d.kind || 'auto'; fillKinds(tKind0, d.eff === 4 ? tyName(TT.assign[tag]) : KIND[d.eff] || 'tag'); $('#tnm').disabled = !!d.auto; $('#tdel').hidden = !!d.auto; $('#terr').textContent = ''; $('#tmT').textContent = 'Edit tag: ' + tag;
  $('#tinfo').textContent = 'Applies to all ' + d.videos + ' video' + (d.videos > 1 ? 's' : '') + ' with this tag. ' + (d.auto ? 'It is made by an automatic type: change the rule in ⚙ Types (you can still give it another type here).' : 'Renaming it to an existing tag merges the two.');
  $('#tfolderrow').hidden = !d.folders.length; $('#tfolder').checked = d.folders.length > 0;
  $('#tpaths').textContent = d.folders.length ? (d.folders.length > 1 ? d.folders.length + ' folders: ' : 'Folder: ') + d.folders.join('  ·  ') : '';
  tmodal.hidden = false; setTimeout(() => { $('#tnm').focus(); $('#tnm').select(); }, 60);
}
const closeTagEdit = () => { document.activeElement?.blur?.(); tmodal.hidden = true; };
$('#tcancel').onclick = closeTagEdit; tmodal.onclick = e => { if (e.target === tmodal) closeTagEdit(); };
['keydown', 'keyup', 'keypress'].forEach(t => tmodal.addEventListener(t, e => { e.stopPropagation(); if (t !== 'keydown') return; if (e.key === 'Escape') closeTagEdit(); else if (e.key === 'Enter' && !e.isComposing && e.target.tagName !== 'BUTTON') $('#tsave').click(); }));
const tagPost = async body => { try { return await (await fetch('api.php?a=' + body.a, {method: 'POST', body: new URLSearchParams(body)})).json(); } catch (e) { return {error: 'Network error'}; } };
$('#tsave').onclick = async () => {
  const name = $('#tnm').value.trim(); if (!name) { $('#terr').textContent = 'Type the new name (or use Delete tag).'; return; }
  if (!slug(name)) { $('#terr').textContent = 'A tag needs at least one letter or number.'; return; }
  const kindNow = $('#tkind').value;
  if (name === tName0 || (slug(name) === tOld && name === tOld)) {   // the name stays (as pre-filled): maybe only the TYPE changed
    if (kindNow !== tKind0) {
      const r = await tagPost({a: 'tagkind', tag: tOld, kind: kindNow});
      if (!r || r.error) { $('#terr').textContent = '⚠ ' + (r?.error || 'Could not change the type'); return; }
      if (kindNow === 'auto') { delete TK[tOld]; delete TT.assign[tOld]; } else { TK[tOld] = kindNow; if (!SK.includes(kindNow)) TT.assign[tOld] = kindNow; else delete TT.assign[tOld]; }
      dropTagCache(); closeTagEdit(); toast('“' + tOld + '” is now ' + (kindNow === 'auto' ? 'automatic' : kindName(kindNow))); renderTags(); load(true, order.length || PER); return;
    }
    closeTagEdit(); return;
  }
  const b = $('#tsave'), body = {a: 'tagrename', old: tOld, name, folder: $('#tfolder').checked && !$('#tfolderrow').hidden ? 1 : 0};
  b.disabled = true; b.textContent = 'Renaming…'; $('#terr').textContent = '';
  let d = await tagPost(body);
  if (d && d.confirm === 'merge') {   // the new name is already a tag: merging is fine, but only on purpose
    b.disabled = false; b.textContent = 'Rename';
    if (!await ask({title: 'Merge into “' + d.tag + '”?', name: tOld + '  →  ' + d.tag, text: '“' + d.tag + '” already exists on ' + d.count + ' video(s). Both tags become one; this cannot be split again automatically.', yes: 'Merge tags'})) return;
    b.disabled = true; b.textContent = 'Renaming…'; d = await tagPost({...body, merge: 1});
  }
  b.disabled = false; b.textContent = 'Rename';
  if (!d || d.error) { $('#terr').textContent = '⚠ ' + (d?.error || 'Something went wrong'); return; }
  if (S.tags.delete(tOld)) S.tags.add(d.tag);   // keep the filter that was active
  if (kindNow !== tKind0) { const r = await tagPost({a: 'tagkind', tag: d.tag, kind: kindNow}); if (r && !r.error) { if (kindNow === 'auto') delete TK[d.tag]; else TK[d.tag] = kindNow; if (!SK.includes(kindNow)) TT.assign[d.tag] = kindNow; } }   // rename first (it carries the old type along), then apply the new type
  dropTagCache();
  closeTagEdit(); toast(d.warn ? 'Renamed, but: ' + d.warn : 'Renamed to “' + d.tag + '”');
  renderTags(); load(true, order.length || PER);
};
$('#tdel').onclick = async () => {
  const tag = tOld; if (!tag) return;
  if (!await ask({title: 'Delete this tag?', name: tag, text: 'It is removed from every video that has it. The videos and folders themselves stay as they are.', yes: 'Delete tag', red: true})) return;
  const d = await tagPost({a: 'tagdelete', tags: tag});
  if (!d || d.error) { $('#terr').textContent = '⚠ ' + (d?.error || 'Something went wrong'); return; }
  S.tags.delete(tag); dropTagCache(); closeTagEdit(); toast('Deleted the tag “' + tag + '”'); renderTags(); load(true, order.length || PER);
};

/* our own question dialog (the same one Manga uses): resolves true / false */
function ask({title, name, text, yes, red}) {
  return new Promise(res => {
    const m = $('#qmodal'), y = $('#qyes'), n = $('#qno'), back = document.activeElement;
    $('#qtitle').textContent = title; $('#qname').textContent = name || ''; $('#qtext').textContent = text || ''; y.textContent = yes; y.classList.toggle('red', !!red);
    const end = v => { m.hidden = true; y.onclick = n.onclick = m.onclick = null; m.removeEventListener('keydown', key, true); back?.focus?.(); res(v); };
    const key = e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); end(false); } };
    y.onclick = () => end(true); n.onclick = () => end(false); m.onclick = e => { if (e.target === m) end(false); };
    m.addEventListener('keydown', key, true); m.hidden = false; setTimeout(() => n.focus(), 30);
  });
}

/* ---------- select mode: pick many videos and act on all of them at once ----------
   The ticks are ids, not cards: they survive scrolling, searching and filtering ("3 not shown" says so), and
   "Select all" asks the server for every match, not only the cards loaded so far. After an action only the
   videos that FAILED stay ticked (non-destructive actions keep the whole selection, so you can chain them). */
const SEL = new Set(); let selOn = false, selLast = null, bulkOp = '', dMode = 'one', favBulk = false;
const BULK = ['buldl', 'buldel', 'bulrename', 'bultagadd', 'bultagdel', 'bulartist', 'bulfav', 'bulunfav'];
function paintSel() {
  const vis = new Set(order); let hid = 0; SEL.forEach(i => { if (!vis.has(i)) hid++; });
  $('#seln').textContent = SEL.size ? SEL.size + ' selected' + (hid ? ' · ' + hid + ' not shown' : '') : 'Tap videos to select them';
  document.querySelectorAll('#grid .card').forEach(c => {
    const on = selOn && SEL.has(+c.dataset.id); c.classList.toggle('pick', on);
    if (selOn) c.setAttribute('aria-pressed', String(on)); else c.removeAttribute('aria-pressed');
  });
  $('#selbar').hidden = !selOn;
  BULK.forEach(i => $('#' + i).disabled = !SEL.size);
}
function setSel(on) {
  selOn = on; if (!on) { SEL.clear(); selLast = null; }
  document.body.classList.toggle('selecting', on); $('#selmode').classList.toggle('on', on); $('#selmode').setAttribute('aria-pressed', String(on));
  $('#selmode span').textContent = on ? 'Selecting' : 'Select';
  if (on) { stopPrev(); sug.hidden = true; } else if (TSEL.size) TSEL.clear();
  paintSel(); renderTags(); renderFacets(); paintTagBar();   // (tags picked in Select mode are dropped when it ends)
}
async function selectAll() {
  const b = $('#selall'); b.disabled = true;
  let d = null; try { d = await (await fetch('api.php?a=ids&' + listParams())).json(); } catch (e) {}
  b.disabled = false;
  if (!d || !Array.isArray(d.ids)) { order.forEach(i => SEL.add(i)); toast('Selected the ' + order.length + ' videos loaded so far'); }
  else { d.ids.forEach(i => SEL.add(i)); if (d.ids.length >= 5000) toast('Selected the first 5000 matches'); }
  paintSel();
}
async function selPost(op, extra, btnId) {
  const b = $('#' + btnId), txt = b.innerHTML; b.disabled = true; b.textContent = 'Working…';
  const body = new URLSearchParams({op, ids: [...SEL].join(',')});
  for (const k in (extra || {})) body.set(k, extra[k]);
  let d; try { d = await (await fetch('api.php?a=bulk', {method: 'POST', body})).json(); } catch (e) { d = {error: 'Network error - is the server running?'}; }
  b.innerHTML = txt;
  if (!d || d.error) { toast('⚠ ' + ((d && d.error) || 'Something went wrong')); paintSel(); return null; }
  return d;
}
function report(d, what) {   // "Tagged 12 videos" / "... · 2 failed: reason" (the failed ones stay ticked)
  const f = Object.keys(d.failed || {}); toast(what + ' ' + d.done + ' video' + (d.done === 1 ? '' : 's') + (f.length ? ' · ' + f.length + ' failed: ' + d.failed[f[0]] : ''));
}
$('#selmode').onclick = () => setSel(!selOn);
$('#selx').onclick = () => setSel(false);
$('#selall').onclick = selectAll;
$('#selnone').onclick = () => { SEL.clear(); selLast = null; paintSel(); };
grid.addEventListener('click', e => {   // while selecting, a tap ticks the card (never opens it); Shift-click ticks a whole range
  if (!selOn) return;
  const c = e.target.closest('.card'); if (!c) return;
  e.preventDefault(); e.stopPropagation();
  const id = +c.dataset.id;
  if (e.shiftKey && selLast != null && order.includes(selLast) && selLast !== id) {
    const a = order.indexOf(selLast), z = order.indexOf(id); order.slice(Math.min(a, z), Math.max(a, z) + 1).forEach(i => SEL.add(i));
  } else SEL.has(id) ? SEL.delete(id) : SEL.add(id);
  selLast = id; paintSel();
}, true);

/* download the selection as one .zip (Video/zip.php streams it). A form submit, so the browser saves it straight to disk. */
$('#buldl').onclick = async () => {
  if (!SEL.size) return; const ids = [...SEL].join(',');
  let d = null; try { d = await (await fetch('zip.php', {method: 'POST', body: new URLSearchParams({ids, check: 1})})).json(); } catch (e) {}
  if (!d || !d.count) { toast('⚠ ' + ((d && d.error) || 'Nothing could be downloaded')); return; }
  toast('Downloading ' + d.count + ' video' + (d.count === 1 ? '' : 's') + ' · ' + (d.bytes >= 1e9 ? (d.bytes / 1073741824).toFixed(1) + ' GB' : Math.ceil(d.bytes / 1048576) + ' MB'));
  const f = document.createElement('form'); f.method = 'post'; f.action = 'zip.php'; f.hidden = true;
  const i = document.createElement('input'); i.name = 'ids'; i.value = ids; f.appendChild(i); document.body.appendChild(f); f.submit(); f.remove();
};
$('#bulfav').onclick = () => {   // pick one label for all of them, or keep the label each one already has
  if (!SEL.size) return; favBulk = true;
  $('#smT').textContent = 'Favourite ' + SEL.size + ' video' + (SEL.size === 1 ? '' : 's'); $('#smsub').textContent = 'Pick a label for all of them, or keep the label each one already has.';
  $('#sopts').innerHTML = '<button data-keep="1" class="plain">Keep their own labels</button>' + STATUS.map(s => `<button data-s="${esc(s)}">${esc(s)}</button>`).join('') + '<button data-s="" class="plain">No label</button>';
  smodal.hidden = false; setTimeout(() => $('#sopts button')?.focus(), 30);
};
async function bulkFav(on, status, setStatus) {
  const d = await selPost('fav', {on: on ? '1' : '0', status: status || '', setstatus: setStatus ? '1' : '0'}, on ? 'bulfav' : 'bulunfav'); if (!d) return;
  (d.okIds || []).forEach(i => { const x = V[i]; if (!x) return; if (!on) { x.fav = false; x.st = ''; } else { if (setStatus || !x.fav) x.st = status || ''; x.fav = true; } repaintFav(i); });
  report(d, on ? 'Favourited' : 'Removed from favourites:'); paintSel();
  if (S.view === 'fav') load(true, order.length || PER);
}
$('#bulunfav').onclick = async () => {
  if (!SEL.size) return;
  if (!await ask({title: 'Remove ' + SEL.size + ' from favourites?', text: 'Their favourite labels are removed too. The videos stay in the library.', yes: 'Remove from favourites'})) return;
  bulkFav(false);
};
$('#bultagadd').onclick = () => { if (SEL.size) openBulk('tagadd'); };
$('#bultagdel').onclick = () => { if (SEL.size) openBulk('tagdel'); };
$('#bulartist').onclick = () => { if (SEL.size) openBulk('artist'); };
$('#bulrename').onclick = () => { if (!SEL.size) return; $('#bulrn').value = ''; $('#bulrerr').textContent = ''; $('#bulkmodal').hidden = false; setTimeout(() => $('#bulrn').focus(), 60); };
$('#buldel').onclick = () => {
  if (!SEL.size) return; dMode = 'bulk';
  const names = [...SEL].map(i => V[i]?.name).filter(Boolean).slice(0, 5);
  $('#dttl').textContent = 'Delete ' + SEL.size + ' video' + (SEL.size === 1 ? '' : 's') + '?';
  $('#dname').textContent = names.join(', ') + (SEL.size > names.length ? (names.length ? ' and ' : '') + (SEL.size - names.length) + (names.length ? ' more' : ' videos') : '');
  $('#derr').textContent = ''; dmodal.hidden = false; setTimeout(() => $('#dcancel').focus(), 60);
};

/* the tag dialog, used for adding and for removing */
function openBulk(op) {
  const n = SEL.size, vs = ' video' + (n === 1 ? '' : 's'); bulkOp = op;
  $('#bulttl').textContent = op === 'artist' ? 'Set the artist of ' + n + vs : op === 'tagadd' ? 'Add a tag to ' + n + vs : 'Remove a tag from ' + n + vs;
  $('#bulsub').textContent = op === 'artist' ? 'The same artist for all of them (it replaces the old one). Leave it empty to remove the artist.' : op === 'tagadd' ? 'Videos that already have it simply keep it.' : 'Only this one tag is removed; the others stay. Folder tags are protected and stay.';
  $('#bulyes').textContent = op === 'artist' ? 'Set for all' : op === 'tagadd' ? 'Add to all' : 'Remove from all';
  $('#bulin').setAttribute('list', op === 'artist' ? 'artlist' : 'taglist'); $('#bulin').placeholder = op === 'artist' ? 'Artist name' : '';
  if (op === 'artist') $('#artlist').innerHTML = TAGS.filter(t => t.ar).map(t => `<option value="${esc(t.tag.slice(7))}">`).join('');
  $('#bulin').value = ''; $('#bulerr').textContent = '';
  $('#bulmodal').hidden = false; setTimeout(() => $('#bulin').focus(), 60);
}
const closeBulk = () => { $('#bulmodal').hidden = true; };
$('#bulno').onclick = closeBulk;
$('#bulmodal').onclick = e => { if (e.target === $('#bulmodal')) closeBulk(); };
$('#bulmodal').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') closeBulk(); if (e.key === 'Enter' && !e.isComposing && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('#bulyes').click(); } });
$('#bulyes').onclick = async () => {
  if (bulkOp === 'artist') {   // one artist for the whole selection (empty = remove)
    const name = $('#bulin').value.trim().replace(/,/g, ' &'), b = $('#bulyes'); if (b.disabled) return; b.disabled = true;
    const d = await selPost('artist', {artist: name}, 'bulartist'); b.disabled = false; if (!d) return;
    closeBulk(); (d.okIds || []).forEach(i => { if (V[i]) V[i].artist = name; });
    TAGS = []; Object.keys(TC).forEach(k => delete TC[k]); dropTagCache(); report(d, name ? 'Artist set on' : 'Artist removed from'); renderTags(); load(true, order.length || PER); return;
  }
  const tag = slug($('#bulin').value.trim()); if (!tag) { $('#bulerr').textContent = 'Type a tag name (letters or numbers) first.'; return; }
  const op = bulkOp, b = $('#bulyes'); if (b.disabled) return; b.disabled = true;
  const d = await selPost(op, {tag}, op === 'tagadd' ? 'bultagadd' : 'bultagdel'); b.disabled = false;
  if (!d) return;
  closeBulk();
  (d.okIds || []).forEach(i => { const x = V[i]; if (x) x.tags = op === 'tagadd' ? (x.tags.includes(tag) ? x.tags : [...x.tags, tag]) : x.tags.filter(t => t !== tag); });
  dropTagCache(); report(d, op === 'tagadd' ? 'Tagged “' + tag + '” on' : 'Removed “' + tag + '” from');
  TAGS = []; Object.keys(TC).forEach(k => delete TC[k]); renderTags(); load(true, order.length || PER);
};
const closeBulkRen = () => { $('#bulkmodal').hidden = true; };
$('#bulrno').onclick = closeBulkRen;
$('#bulkmodal').onclick = e => { if (e.target === $('#bulkmodal')) closeBulkRen(); };
$('#bulkmodal').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') closeBulkRen(); });
$('#bulrn').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('#bulryes').click(); } });
$('#bulryes').onclick = async () => {
  const name = $('#bulrn').value.trim(); if (!name) { $('#bulrerr').textContent = 'Type a new name first.'; return; }
  if (/[\\/:*?"<>|]/.test(name)) { $('#bulrerr').textContent = 'These characters are not allowed in file names: \\ / : * ? " < > |'; return; }
  const b = $('#bulryes'); if (b.disabled) return; b.disabled = true; b.textContent = 'Renaming…';
  if (cur && SEL.has(cur.id)) $('#close').click();   // Windows cannot rename a file that is playing
  const d = await selPost('rename', {name}, 'bulrename');
  b.disabled = false; b.textContent = 'Rename all';
  if (!d) return;
  closeBulkRen(); report(d, 'Renamed');
  TAGS = []; Object.keys(TC).forEach(k => delete TC[k]); paintSel(); load(true, order.length || PER);
};
paintSel();
/* ---------- delete = move the file to storage/recycle bin/videos (asks first; nothing is erased) ----------
   One dialog for both: dMode 'one' = the video in the edit dialog, 'bulk' = everything ticked. */
const dmodal = $('#dmodal'); let dId = 0;
function openDelete() { if (!ed) return; dMode = 'one'; dId = ed.id; $('#dttl').textContent = 'Delete this video?'; $('#dname').textContent = V[dId]?.name || ''; $('#derr').textContent = ''; dmodal.hidden = false; setTimeout(() => $('#dcancel').focus(), 60); }
const closeDelete = () => { document.activeElement?.blur?.(); dmodal.hidden = true; };
$('#rendel').onclick = openDelete; $('#dcancel').onclick = closeDelete; dmodal.onclick = e => { if (e.target === dmodal) closeDelete(); };
['keydown', 'keyup', 'keypress'].forEach(t => dmodal.addEventListener(t, e => { e.stopPropagation(); if (t === 'keydown' && e.key === 'Escape') closeDelete(); }));
const dropCards = ids => { ids.forEach(id => { forgetPos(id); delete V[id]; const i = order.indexOf(id); if (i >= 0) order.splice(i, 1); document.querySelectorAll(`.card[data-id="${id}"]`).forEach(c => c.remove()); }); };
$('#dyes').onclick = async () => {
  const b = $('#dyes'); if (b.disabled) return;
  if (dMode === 'bulk') {
    if (!SEL.size) { closeDelete(); return; }
    b.disabled = true; b.textContent = 'Moving…';
    if (cur && SEL.has(cur.id)) { savePos(); $('#close').click(); }   // Windows cannot move a file that is still open
    const d = await selPost('delete', {}, 'buldel');
    b.disabled = false; b.textContent = 'Move to recycle bin';
    if (!d) return;
    closeDelete(); const ok = d.okIds || []; ok.forEach(i => SEL.delete(i)); dropCards(ok); dropTagCache();
    report(d, 'Moved to the recycle bin:'); paintSel(); window.BinPanel?.refresh(); load(true, order.length || PER);
    return;
  }
  const id = dId, playing = cur && cur.id === id, pos = playing ? v.currentTime : 0;
  b.disabled = true; b.textContent = 'Moving…'; $('#derr').textContent = '';
  thv.removeAttribute('src'); thv.load(); if (playing) { savePos(); v.pause(); v.removeAttribute('src'); v.load(); }   // Windows cannot move a file that is still open
  let d; try { d = await (await fetch('api.php?a=delete', {method: 'POST', body: new URLSearchParams({id})})).json(); } catch (e) { d = {error: 'Network error'}; }
  b.disabled = false; b.textContent = 'Move to recycle bin';
  if (!d || d.error) { $('#derr').textContent = '⚠ ' + (d?.error || 'Something went wrong'); if (playing) openPlayer(id, 'replace', false, pos); return; }   // failed: put the video back in the player
  SEL.delete(id); dropCards([id]);
  closeDelete(); closeEdit(); if (playing) $('#close').click();
  dropTagCache(); window.BinPanel?.refresh();
  toast('Moved to the recycle bin'); load(true, order.length || PER);
};
/* something came back from the recycle bin: show it at once */
addEventListener('bin:changed', e => { if (e.detail?.section === 'videos') { dropTagCache(); load(true, order.length || PER); } });

/* ---------- favorites + edit dialog ---------- */
const rmodal = $('#rmodal'), nn = $('#newname'), smodal = $('#smodal'); let ed = null, favId = 0;
const thv = $('#thv'), thseek = $('#thseek');
const closeEdit = () => { document.activeElement?.blur?.(); rmodal.hidden = true; ed = null; $('#thsec').open = false; thv.removeAttribute('src'); thv.load(); };
$('#thsec').addEventListener('toggle', () => {   // the frame picker only loads the video when you open it
  if ($('#thsec').open && ed && V[ed.id]) { $('#thmsg').textContent = ''; const eid = ed.id; fullOf(eid).then(x => { if (ed && ed.id === eid && $('#thsec').open && x) thv.src = x.play; }); } else { thv.removeAttribute('src'); thv.load(); }
});
thv.onloadedmetadata = () => {   // start at the frame you are watching, otherwise ~10 % in
  const t = ed && cur && cur.id === ed.id && v.currentTime > 0 ? v.currentTime : Math.min(thv.duration * .1, 30);
  thv.currentTime = isFinite(t) ? t : 0; thseek.value = thv.duration > 0 ? thv.currentTime / thv.duration * 1000 : 0; $('#thtime').textContent = fmt(thv.currentTime);
};
thv.onerror = () => { if (thv.getAttribute('src')) $('#thmsg').textContent = 'This browser can’t show frames of this file.'; };
thseek.oninput = () => { if (thv.duration > 0) { thv.currentTime = thseek.value / 1000 * thv.duration; $('#thtime').textContent = fmt(thv.currentTime); } };
$('#thuse').onclick = async () => {
  if (!ed || !(thv.videoWidth > 0)) { $('#thmsg').textContent = 'Open the picker and wait for the frame to appear first.'; return; }
  const id = ed.id, c = document.createElement('canvas'), w = Math.min(640, thv.videoWidth); c.width = w; c.height = Math.round(w * thv.videoHeight / thv.videoWidth);
  c.getContext('2d').drawImage(thv, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .85)); if (!blob) { $('#thmsg').textContent = 'Could not capture that frame.'; return; }
  const fd = new FormData(); fd.append('id', id); fd.append('img', blob, 'thumb.jpg'); $('#thuse').disabled = true; $('#thmsg').textContent = 'Saving…';
  let d; try { d = await (await fetch('api.php?a=thumb', {method: 'POST', body: fd})).json(); } catch (e) { d = {error: 'Network error'}; }
  $('#thuse').disabled = false;
  if (!d || d.error) { $('#thmsg').textContent = '⚠ ' + (d?.error || 'Could not save'); return; }
  if (V[id]) V[id].thumb = d.thumb; document.querySelectorAll(`.card[data-id="${id}"] .th img`).forEach(i => i.src = d.thumb); $('#thmsg').textContent = '✓ Thumbnail updated';
};
const paintHeart = () => { if (!cur) return; $('#favp').classList.toggle('on', !!cur.fav); const fo = $('#favo'); if (fo) { fo.classList.toggle('on', !!cur.fav); fo.setAttribute('aria-pressed', cur.fav ? 'true' : 'false'); $('#favolab').textContent = cur.fav ? 'Favourite ♥' : 'Favourite'; } $('#fst').textContent = cur.fav ? '♥ ' + (cur.st || 'Favorite') : ''; };
function repaintFav(id) {
  const x = V[id]; document.querySelectorAll(`.card[data-id="${id}"]`).forEach(c => {
    c.querySelector('.fvi')?.remove(); c.querySelector('.stb')?.remove();
    if (x.fav) c.querySelector('.th').insertAdjacentHTML('beforeend', '<i class="fvi" aria-hidden="true"><svg class="ic"><use href="#i-heart"/></svg></i>');
    if (x.fav && x.st) c.querySelector('.th').insertAdjacentHTML('beforeend', `<span class="stb">${esc(x.st)}</span>`);
  });
  if (cur && cur.id === id) paintHeart();
}
async function setFav(id, on, status = '') {
  let d; try { d = await (await fetch('api.php?a=fav', {method: 'POST', body: new URLSearchParams({id, on: on ? 1 : 0, status})})).json(); } catch (e) { d = {error: 'Network error'}; }
  if (!d || d.error) { toast('⚠ Could not save the favourite: ' + (d?.error || 'unknown error')); return; }
  if (V[id]) { V[id].fav = on; V[id].st = on ? status : ''; repaintFav(id); }
  if (S.view === 'fav' && !on) load(true, order.length);
}
function toggleFav(id) {
  if (V[id]?.fav) { setFav(id, false); return; }
  favId = id; favBulk = false; $('#smT').textContent = 'Added to favorites ♥'; $('#smsub').textContent = 'Add a label to it?';
  $('#sopts').innerHTML = STATUS.map(s => `<button data-s="${esc(s)}">${esc(s)}</button>`).join('') + '<button data-s="" class="plain">No label</button>';
  smodal.hidden = false; setTimeout(() => $('#sopts button')?.focus(), 30);
}
$('#sopts').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; smodal.hidden = true;
  if (favBulk) { favBulk = false; bulkFav(true, b.dataset.s || '', !b.dataset.keep); } else setFav(favId, true, b.dataset.s);
};
const closeFavPick = () => { smodal.hidden = true; favBulk = false; };
$('#scancel').onclick = closeFavPick; smodal.onclick = e => { if (e.target === smodal) closeFavPick(); };
smodal.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') closeFavPick(); });
$('#favp').onclick = $('#favo').onclick = () => cur && toggleFav(cur.id);

const fillStatus = sel => { $('#estatus').innerHTML = '<option value="">(no tag)</option>' + STATUS.map(s => `<option value="${esc(s)}"${s === sel ? ' selected' : ''}>${esc(s)}</option>`).join(''); };
const drawE = () => $('#etags').innerHTML = ed.tags.map(t => tagChip(ed, t)).join('') || '<em>no tags yet</em>';
function openEdit(id) {
  const x = V[id]; if (!x) return; ed = {id, tags: [...x.tags], sys: [...(x.sys || [])], dict: x.dict || {}};
  nn.value = x.file.replace(/\.[^.]+$/, ''); $('#eartist').value = x.artist || ''; $('#efav').checked = !!x.fav; fillStatus(x.st); $('#estatus').disabled = !x.fav;
  drawE(); $('#renerr').textContent = ''; $('#enewtag').value = ''; rmodal.hidden = false; setTimeout(() => { nn.focus(); nn.select(); }, 60);
}
$('#ren').onclick = () => cur && openEdit(cur.id);
$('#efav').onchange = e => $('#estatus').disabled = !e.target.checked;
$('#etags').onclick = e => { const t = e.target.dataset.t; if (t && ed && !ed.sys.includes(t)) { ed.tags = ed.tags.filter(x => x !== t); drawE(); } };
['keydown', 'keyup', 'keypress'].forEach(t => rmodal.addEventListener(t, e => {   // typing here must never reach the player shortcuts
  e.stopPropagation(); if (t !== 'keydown') return;
  if (e.key === 'Escape') closeEdit();
  else if (e.key === 'Enter' && !e.isComposing) { if (e.target.id === 'enewtag') { const g = slug(e.target.value); if (g && ed && !ed.tags.includes(g)) ed.tags.push(g); e.target.value = ''; drawE(); } else if (e.target.tagName !== 'SELECT' && e.target.tagName !== 'BUTTON') $('#rensave').click(); }
}));
$('#rencancel').onclick = closeEdit; rmodal.onclick = e => { if (e.target === rmodal) closeEdit(); };
$('#rensave').onclick = async () => {
  if (!ed || $('#rensave').disabled || !V[ed.id]) return;   // (a double click used to send two renames)
  const id = ed.id, x = V[id], typed = nn.value, btn = $('#rensave'), changed = typed.trim() !== x.file.replace(/\.[^.]+$/, ''), playing = cur && cur.id === id, pos = playing ? v.currentTime : 0, wasPlaying = playing && !v.paused;
  const g = slug($('#enewtag').value); if (g && !ed.tags.includes(g)) ed.tags.push(g);
  btn.disabled = true; btn.textContent = 'Saving…'; $('#renerr').textContent = '';
  if (changed) { thv.removeAttribute('src'); thv.load(); }
  if (playing && changed) { savePos(); v.pause(); v.removeAttribute('src'); v.load(); hideTip(true); await new Promise(r => setTimeout(r, 700)); }   // let go of the file first (Windows can't rename open files)
  const fav = $('#efav').checked ? 1 : 0;
  let d; try { d = await (await fetch('api.php?a=edit', {method: 'POST', body: new URLSearchParams({id, name: typed, artist: $('#eartist').value, tags: JSON.stringify(ed.tags), fav, status: fav ? $('#estatus').value : ''})})).json(); } catch (e) { d = {error: 'Network error'}; }
  btn.disabled = false; btn.textContent = 'Save';
  let nv = {}; try { nv = await (await fetch('api.php?a=video&id=' + id)).json(); } catch (e) {}
  if (nv && nv.video) { V[id] = nv.video; if (rem && changed && !d.error && pos > 1) { store(posKey(id), JSON.stringify({t: pos, f: nv.video.file, u: Date.now()})); pushPos(true); } }
  if (playing) { if (changed) { EPS = []; await openPlayer(id, 'replace', wasPlaying, pos); } else { cur = V[id]; drawTags(); paintHeart(); updateSession(); } }
  load(true, order.length); dropTagCache();
  if (d.error) $('#renerr').textContent = '⚠ ' + d.error; else { closeEdit(); toast('Saved'); }   // stays open on errors so you can fix the name and retry
};

/* ---------- episodes: videos in the same folder whose names differ only by a number ---------- */
async function episodes(id) {
  if (EPS.length > 1 && EPS.includes(id) && $('#epl').children.length === EPS.length) {   // same series: just move the highlight
    $('#epl').querySelectorAll('.ep').forEach(b => b.classList.toggle('on', +b.dataset.id === id));
    const on = $('#epl .on'); if (on) $('#epl').scrollTop = on.offsetTop - $('#epl').clientHeight / 2 + on.offsetHeight / 2; return;
  }
  $('#eps').hidden = true; $('#player').classList.remove('haseps'); EPS = [];
  let d; try { d = await (await fetch('api.php?a=episodes&id=' + id)).json(); } catch (e) { return; }
  if (!cur || cur.id !== id || !d.list || d.list.length < 2) return;
  EPS = d.list.map(e => e.id); $('#epn').textContent = '(' + d.list.length + ')';
  $('#epl').innerHTML = d.list.map(e => `<button class="ep${e.id === id ? ' on' : ''}" data-id="${e.id}"><b>${e.ep}</b><span>${esc(e.name)}</span></button>`).join('');
  $('#eps').hidden = false; $('#player').classList.add('haseps');
  const on = $('#epl .on'); if (on) $('#epl').scrollTop = on.offsetTop - $('#epl').clientHeight / 2 + on.offsetHeight / 2;
}
$('#epl').onclick = e => { const b = e.target.closest('.ep'); if (b && cur && +b.dataset.id !== cur.id) { ctx = 'eps'; openPlayer(+b.dataset.id, 'replace', true); } };

/* ---------- the menu drawer (Shared/js/hub.js): theme + Refresh live there; these are Video's own actions ---------- */
/* ---------- duplicate finder: same video saved twice. Only the copies you did not choose go to the recycle bin, and only when you press the button of that group. ---------- */
const dupm = $('#dupmodal'); let dupGroups = [];
const dupBest = g => [...g].sort((a, b) => (b.fav - a.fav) || (b.tags - a.tags) || (a.dir.length - b.dir.length) || (a.id - b.id))[0].id;   // suggestion: favourite, then most tags of your own, then the shallower folder
function dupPaint(msg) {
  const sub = $('#dupsub'), n = dupGroups.length;
  sub.textContent = msg || (n ? n + ' group' + (n === 1 ? '' : 's') + ' of identical files (same size, same start and end). Choose the copy to keep: its tags and favourite get the other copies’ too, the others go to the recycle bin.' : 'No duplicates found.');
  $('#duplist').innerHTML = dupGroups.map((g, gi) => { const best = dupBest(g); return `<section class="dgrp" data-g="${gi}"><div class="dcards">${g.map(v => `<label class="dcard"><input type="radio" name="dg${gi}" value="${v.id}"${v.id === best ? ' checked' : ''}><span class="dkeep">Keep</span><img src="${v.thumb}" loading="lazy" alt=""><b>${esc(v.file)}</b><small>${mb(v.size)}${v.h ? ' · ' + v.w + '×' + v.h : ''}${v.dur ? ' · ' + fmt(v.dur) : ''}${v.vc ? ' · ' + esc(v.vc.toUpperCase()) : ''}</small><small>${v.dir ? '📁 ' + esc(v.dir) : '📁 (main folder)'}${v.fav ? ' · ♥' : ''}${v.tags ? ' · ' + v.tags + ' tag' + (v.tags === 1 ? '' : 's') : ''}</small></label>`).join('')}</div><button type="button" class="dgo primary">Keep the chosen copy, recycle the other ${g.length - 1}</button></section>`; }).join('');
}
async function openDupes() {
  dupm.hidden = false; $('#duperr').textContent = ''; $('#duplist').innerHTML = ''; $('#dupsub').textContent = 'Looking for identical files…';
  let d, tries = 0;
  do { try { d = await (await fetch('api.php?a=dupes')).json(); } catch (e) { $('#duperr').textContent = 'Network error - is the server running?'; return; } if (d.left > 0) $('#dupsub').textContent = 'Comparing files… ' + d.left + ' left'; } while (d.left > 0 && ++tries < 200);
  dupGroups = d.groups || []; dupPaint(dupGroups.length ? '' : '');
}
$('#duplist').addEventListener('click', async e => {
  const b = e.target.closest('.dgo'); if (!b || b.disabled) return; const gi = +b.closest('.dgrp').dataset.g, g = dupGroups[gi]; if (!g) return;
  const keep = +b.closest('.dgrp').querySelector('input:checked').value, drop = g.filter(v => v.id !== keep).map(v => v.id); b.disabled = true; $('#duperr').textContent = '';
  const post = (a, o) => fetch('api.php?a=' + a, {method: 'POST', body: new URLSearchParams(o)}).then(r => r.json()).catch(() => ({error: 'Network error'}));
  let r = await post('dupmerge', {keep, drop: drop.join(',')}); if (r.error) { $('#duperr').textContent = r.error; b.disabled = false; return; }
  for (const id of drop) { r = await post('delete', {id}); if (r.error) { $('#duperr').textContent = 'Could not move one copy: ' + r.error; b.disabled = false; return; } }
  dupGroups.splice(gi, 1); dupPaint(); toast('Kept “' + g.find(v => v.id === keep).file + '”, ' + drop.length + ' cop' + (drop.length === 1 ? 'y' : 'ies') + ' in the recycle bin'); dropTagCache(); load(true, order.length || PER);
});
const closeDupes = () => { dupm.hidden = true; };
$('#dupclose').onclick = closeDupes; dupm.onclick = e => { if (e.target === dupm) closeDupes(); };
dupm.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') closeDupes(); });

/* ---------- watch time for the hub dashboard: the seconds you really watched (not paused, not skipped) are sent in small packages ---------- */
let wAcc = 0, wLast = 0, wId = 0, wNew = 1;
function wFlush(beacon) {
  if (wAcc < 1 || !wId) return; const body = new URLSearchParams({id: wId, s: Math.min(600, Math.round(wAcc)), n: wNew}); wAcc = 0; wNew = 0;
  try { if (beacon && navigator.sendBeacon) navigator.sendBeacon('api.php?a=watch', body); else fetch('api.php?a=watch', {method: 'POST', body, keepalive: true}).catch(() => {}); } catch (e) {}
}
v.addEventListener('timeupdate', () => {
  if (!cur) return; const t = v.currentTime; if (wId !== cur.id) { wFlush(); wId = cur.id; wNew = 1; wAcc = 0; wLast = t; }
  const d = t - wLast; wLast = t; if (!v.paused && d > 0 && d < 3) { wAcc += d; if (wAcc >= 30) wFlush(); }   // (a seek is a big jump: it counts as nothing)
});
v.addEventListener('seeking', () => { wLast = v.currentTime; }); v.addEventListener('pause', () => wFlush()); v.addEventListener('ended', () => wFlush());
v.addEventListener('emptied', () => { wFlush(); wId = 0; });   // the player was closed or another video was loaded: the next one is a new play
addEventListener('pagehide', () => wFlush(true));

/* ---------- bookmarks overview: every bookmark of every video in one list (Shared/js/marksview.js) ---------- */
const BMV = MarksView.create({title: 'Bookmarks', empty: 'No bookmarks yet. Press B while a video plays (or the bookmark button) to keep a spot with a note.',
  load: () => fetch('api.php?a=allmarks').then(r => r.json()),
  shape: it => ({title: it.name, sub: it.dir, thumb: it.thumb, marks: it.marks.map(x => ({i: x.i, label: fmt(x.t), note: x.n}))}),
  open: (it, m) => { const x = it.marks.find(k => k.i === m.i); ctx = $('#player').hidden ? 'list' : 'rel'; openPlayer(it.id, $('#player').hidden ? 'push' : 'replace', true, x ? x.t : 0); },
  remove: async (it, m) => { const r = await tagPost({a: 'marks', op: 'delete', id: it.id, i: m.i}); if (r.error) toast('⚠ ' + r.error); return !r.error; }});
$('#vbm').onclick = () => BMV.open(); if (/[?&]bookmarks=1/.test(location.search)) setTimeout(() => BMV.open(), 300);

/* ---------- smart collections: saved searches as chips (Shared/js/collections.js) ---------- */
const COL = Collections.create({section: 'video', host: $('#cols'),
  state: () => ({q: S.q.trim(), tags: [...S.tags], view: S.view, status: S.status, sort: S.sort, minlen: S.minlen, minh: S.minh, cant: S.cant}),
  active: () => !!(S.q.trim() || S.tags.size || S.view !== 'all' || S.status || S.minlen || S.minh || S.cant),
  apply: st => {
    S.q = st.q || ''; S.tags = new Set(st.tags || []); S.view = st.view || 'all'; S.status = st.status || ''; if (st.sort != null) S.sort = st.sort; S.minlen = st.minlen || 0; S.minh = st.minh || 0; S.cant = !!st.cant;
    $('#q').value = S.q; $('#vlen').value = S.minlen; $('#vres').value = S.minh; $('#vcant').classList.toggle('on', S.cant); sug.hidden = true;
    paintViews(); renderTags(); scrollTo(0, 0); load(true);
  }});

window.Hub?.menu([
  {icon: 'bookmark', label: 'Bookmarks', hint: 'all your notes', run: () => BMV.open()},
  ...((window.HubAU && HubAU.acct && HubAU.acct.role && HubAU.acct.role !== 'owner') ? [] : [{icon: 'copy', label: 'Find duplicates', hint: 'same video saved twice', run: openDupes}]),   // merging deletes: owner only
  {icon: 'info', label: 'Video info check', hint: 'length + resolution reading', run: async () => {   // why some videos have no length / resolution
    try {
      const d = await (await fetch('api.php?a=probestat')).json();
      if (!d.ffprobe) { toast('ffprobe was not found: install ffmpeg (C:\\ffmpeg\\bin) or set the path in Video/config.php'); return; }
      let m = d.ok + ' read · ' + d.todo + ' waiting · ' + d.failed + ' could not be read.';
      if (d.failed) { m += ' Example: ' + d.sample.file + (d.sample.exists ? (d.sample.readable_now ? ' (readable now: trying again)' : ' - ffprobe says: ' + (d.sample.output || 'nothing')) : ' (file is missing)'); fetch('api.php?a=probestat&retry=1').catch(() => {}); probeLoop(); }
      else if (d.todo) probeLoop();
      toast(m);
    } catch (e) { toast('Could not ask the server.'); }
  }},
  {icon: 'check', label: 'Select videos', hint: 'S', run: () => setSel(true)},
  {icon: 'pencil', label: 'Edit mode', hint: 'videos · tags · folders', run: () => setTagEdit(true)},
  {icon: 'search', label: 'Search', hint: '/', run: () => { $('#q').focus(); }},
  {icon: 'keyboard', label: 'Keyboard shortcuts', hint: '?', run: () => KeySheet.open()}
]);

/* ---------- chip rows (tags, Categories, Characters, tabs): mouse wheel + drag scroll on desktop (touch scrolls natively) ---------- */
let dragRow = null, dragX = null, dsl = 0;
const rowOf = e => e.target.closest && e.target.closest('.chips,.frow,#views,#fstat');
['#tags', '#facets', '#views', '#fstat'].forEach(sel => {   // listeners sit on the fixed containers, because the rows inside are re-created on every render
  const el = $(sel);
  el.addEventListener('wheel', e => { const r = rowOf(e); if (r && r.scrollWidth > r.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { r.scrollLeft += e.deltaY; e.preventDefault(); } }, {passive: false});
  el.addEventListener('pointerdown', e => { const r = rowOf(e); moved = 0; if (r && e.pointerType === 'mouse' && e.button === 0) { dragRow = r; dragX = e.clientX; dsl = r.scrollLeft; } });
});
addEventListener('pointermove', e => { if (!dragRow) return; moved = Math.max(moved, Math.abs(e.clientX - dragX)); dragRow.scrollLeft = dsl - (e.clientX - dragX); });
['pointerup', 'pointercancel'].forEach(t => addEventListener(t, () => { dragRow = null; }));
document.addEventListener('click', e => { if (moved > 5 && rowOf(e)) { moved = 0; e.stopPropagation(); e.preventDefault(); } }, true);   // a drag is not a click on a chip

const noPrev = () => window.HubLoad && !HubLoad.cfg().vprev;   // Settings > Loading: the preview downloads the WHOLE video, off on slow lines
/* ---------- thumbnail preview: hover (desktop) or press-and-hold (phone) = a quick run through the SCENES of the video ----------
   It is the same picture the seek bar uses (sprite.php: one small frame every few seconds, made once by ffmpeg, then cached), so nothing of the video is
   downloaded. About a dozen scenes show one after the other; move the pointer across the thumbnail to jump to the scene under it. */
let hv = null, hvT, hvAt = 0, hot = null;
const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
const SCN = new Map();   // video id -> {st: 'loading' | 'ready' | 'none', d: sprite numbers, p: promise}
function sceneGet(id) {
  let o = SCN.get(id); if (o) return o.p;
  o = {st: 'loading'}; SCN.set(id, o); if (SCN.size > 80) SCN.delete(SCN.keys().next().value);
  o.p = fetch('sprite.php?id=' + id).then(r => r.json()).then(d => new Promise(res => {
    if (!d || !d.ok) { o.st = 'none'; return res(o); }
    const im = new Image(); im.onload = () => { o.st = 'ready'; o.d = d; res(o); }; im.onerror = () => { o.st = 'none'; res(o); }; im.src = d.url;
  })).catch(() => { o.st = 'none'; return o; });
  return o.p;
}
function stopPrev() {
  clearTimeout(hvT); if (!hv) return;
  clearInterval(hv.iv); hv.pane?.remove(); hv.bar?.remove(); hv.el.classList.remove('pv', 'scwait'); hv = null;
}
function startPrev(th) {
  const id = +th.parentElement.dataset.id; if (!V[id]) return;
  const h = hv = {el: th, id, iv: 0, idle: 0, pane: null, bar: null, move: null}; hvAt = Date.now(); th.classList.add('scwait');
  sceneGet(id).then(o => {
    if (hv !== h) return; th.classList.remove('scwait'); if (o.st !== 'ready') return;
    const d = o.d, n = Math.max(1, d.n), W = th.clientWidth, H = th.clientHeight; if (!W || !H) return;
    const s = Math.max(W / d.tw, H / d.th), fw = d.tw * s, fh = d.th * s, rows = Math.ceil(n / d.cols);   // the picture is scaled to COVER the thumbnail, like the still image
    const pane = document.createElement('div'), bar = document.createElement('div'); pane.className = 'scn'; bar.className = 'scbar'; bar.innerHTML = '<i></i>';
    pane.style.backgroundImage = `url("${d.url}")`; pane.style.backgroundSize = `${d.cols * fw}px ${rows * fh}px`;
    th.append(pane, bar); h.pane = pane; h.bar = bar; th.classList.add('pv');
    const show = i => { i = Math.max(0, Math.min(n - 1, i)); pane.style.backgroundPosition = `${-(i % d.cols) * fw - (fw - W) / 2}px ${-Math.floor(i / d.cols) * fh - (fh - H) / 2}px`; bar.firstChild.style.width = (n > 1 ? i / (n - 1) * 100 : 100) + '%'; };
    const k = Math.min(n, 12), picks = Array.from({length: k}, (_, j) => k > 1 ? Math.round(j * (n - 1) / (k - 1)) : 0); let j = 0; show(picks[0]);
    h.iv = setInterval(() => { if (Date.now() < h.idle) return; j = (j + 1) % k; show(picks[j]); }, 650);
    h.move = e => { const r = th.getBoundingClientRect(); h.idle = Date.now() + 1400; show(Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (n - 1))); };
  });
}
/* Scene warm-up: when you stop for a moment, the scene pictures of the first cards on screen are made in the background, one after the other, so the hover is instant
   (the server makes each one with ffmpeg, once, then keeps it). Not on phones (no hover there), not while a video is open or with "Preview on hover" off.
   localStorage key vwarm = 0 turns it off. */
let warmT = 0, warmBusy = false, warmStop = false;
function warmScenes() {
  clearTimeout(warmT); if (hasTouch || noPrev() || selOn || get('vwarm', '1') === '0') return;
  warmT = setTimeout(async () => {
    if (warmBusy || document.hidden || !$('#player').hidden) return; warmBusy = true; warmStop = false;
    try {
      const ids = [...grid.querySelectorAll('.card')].filter(c => { const r = c.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).slice(0, 12).map(c => +c.dataset.id);
      for (const id of ids) {
        if (SCN.has(id)) continue; if (warmStop || document.hidden || !$('#player').hidden) break;
        await sceneGet(id); await new Promise(r => setTimeout(r, 400));
      }
    } finally { warmBusy = false; }
  }, 2500);
}
addEventListener('scroll', () => { warmStop = true; warmScenes(); }, {passive: true});
new MutationObserver(warmScenes).observe(grid, {childList: true});
grid.addEventListener('pointermove', e => { if (hv?.move && e.pointerType === 'mouse' && hv.el.contains(e.target)) hv.move(e); });
if (!touch) {
  grid.addEventListener('mouseover', e => { const th = e.target.closest('.th'); if (!th || th === hot || selOn || noPrev() || e.target.closest('.cmore')) return; hot = th; stopPrev(); hvT = setTimeout(() => startPrev(th), 450); });
  grid.addEventListener('mouseout', e => { const th = e.target.closest('.th'); if (th && !th.contains(e.relatedTarget)) { hot = null; stopPrev(); } });
}
if (hasTouch) {   // hold a thumbnail for ~0.35 s
  grid.addEventListener('touchstart', e => {
    const th = e.target.closest('.th'); if (!th || selOn || noPrev() || e.target.closest('.cmore')) return;   // (no preview while ticking cards)
    lpX = e.touches[0].clientX; lpY = e.touches[0].clientY; clearTimeout(lpT);
    lpT = setTimeout(() => { lpFired = true; stopPrev(); startPrev(th); navigator.vibrate?.(15); }, 350);
  }, {passive: true});
  grid.addEventListener('touchmove', e => { if (Math.hypot(e.touches[0].clientX - lpX, e.touches[0].clientY - lpY) > 12) clearTimeout(lpT); }, {passive: true});
  ['touchend', 'touchcancel'].forEach(t => grid.addEventListener(t, () => { clearTimeout(lpT); setTimeout(() => lpFired = false, 500); }));   // (iOS sends no click after a long press)
  document.addEventListener('touchstart', e => { if (hv && !e.target.closest('.th')) stopPrev(); }, {passive: true});
  grid.addEventListener('contextmenu', e => { if (touch) e.preventDefault(); });
  addEventListener('scroll', () => hv && Date.now() - hvAt > 700 && stopPrev(), {passive: true});
}

/* ---------- remember search, scroll and the open video across refreshes ---------- */
const saveState = () => { try { sessionStorage.st = JSON.stringify({q: S.q, tags: [...S.tags], view: S.view, status: S.status, n: order.length, y: scrollY}); } catch (e) {} };
addEventListener('pagehide', saveState);
document.addEventListener('visibilitychange', () => document.hidden && saveState());
(async () => {
  let s = null; try { s = JSON.parse(sessionStorage.st || 'null'); } catch (e) {}
  if (s) { S.q = s.q; $('#q').value = s.q; S.tags = new Set(s.tags); S.view = s.view || 'all'; S.status = s.status || ''; renderTags(); }
  paintViews();
  loadCompat();   // (which formats this device cannot play: fills the filter)
  syncPos(); document.addEventListener('visibilitychange', () => { if (!document.hidden) syncPos(); });   // pick up what the other devices watched
  await load(true, s?.n);
  if (s) scrollTo(0, s.y);
  const id = +location.hash.slice(2);
  if (id) { history.replaceState({p: 0}, '', '#v' + id); openPlayer(id, 'none'); }
})();

/* ---------- bookmarks with notes: api.php?a=marks (storage/vmarks.json). The server is the truth, so every device shows the same list.
   B adds one at the current time, the Bookmark button adds one and opens its note. Markers on the seek bar; tap a time to jump there. ---------- */
let BM = [], bmId = 0, bmTok = 0;
const bmReq = async (o, post) => { try { return await (await fetch('api.php?a=marks' + (post ? '' : '&id=' + o.id), post ? {method: 'POST', body: new URLSearchParams(o)} : undefined)).json(); } catch (e) { return {error: 'Network error'}; } };
function bmPaint() {
  const d = v.duration > 0 ? v.duration : 0;
  $('#bmn').textContent = BM.length ? BM.length : ''; $('#bmp').hidden = !BM.length;
  $('#bmmarks').innerHTML = d ? BM.map(b => `<i style="left:${Math.min(100, b.t / d * 100)}%" title="${esc(fmt(b.t) + (b.n ? ' · ' + b.n : ''))}"></i>`).join('') : '';
  const foc = document.activeElement && document.activeElement.classList.contains('bmnote') ? document.activeElement : null;
  if (foc && foc.closest('#bmlist')) return;   // never rebuild the list under a note that is being typed
  $('#bmlist').innerHTML = BM.map(b => `<div class="bmrow" data-i="${esc(b.i)}" data-t="${b.t}"><button class="bmgo" type="button" title="Jump to ${fmt(b.t)}">${fmt(b.t)}</button><input class="bmnote" maxlength="200" placeholder="Add a note…" value="${esc(b.n)}" aria-label="Note for ${fmt(b.t)}" autocomplete="off"><button class="bmdel" type="button" aria-label="Delete bookmark" title="Delete">×</button></div>`).join('');
}
async function bmLoad(id) { const tok = ++bmTok, r = await bmReq({id}); if (tok !== bmTok || id !== bmId) return; BM = r.marks || []; bmPaint(); }
function bmSync() {   // the video changed (or the player closed): load its bookmarks. Fires on every v.src change, so openPlayer / closePlayer stay untouched.
  const id = cur ? cur.id : 0; if (id === bmId) return;
  bmId = id; bmTok++; BM = []; bmPaint(); if (id) bmLoad(id);
}
['loadstart', 'emptied'].forEach(t => v.addEventListener(t, bmSync));
['loadedmetadata', 'durationchange'].forEach(t => v.addEventListener(t, bmPaint));
function bmFocus(i) { const el = $('#bmlist').querySelector(`[data-i="${CSS.escape(i)}"] .bmnote`); if (el) { el.scrollIntoView({block: 'nearest'}); el.focus(); } }
async function bmAdd(focus) {
  if (!cur || !(v.duration > 0)) { toast('Start the video first'); return; }
  const t = Math.round(v.currentTime * 10) / 10, near = BM.find(b => Math.abs(b.t - t) < 1);
  if (near) { toast('Already bookmarked at ' + fmt(near.t)); if (focus) bmFocus(near.i); return; }
  const id = cur.id, r = await bmReq({op: 'add', id, t}, true);
  if (r.error) { toast('⚠ ' + r.error); return; }
  if (id !== bmId) return; BM = r.marks || []; bmPaint(); toast('Bookmarked ' + fmt(t)); if (focus && r.i) bmFocus(r.i);
}
$('#bm').onclick = () => bmAdd(true);
$('#bmlist').onclick = async e => {
  const row = e.target.closest('.bmrow'); if (!row) return;
  if (e.target.closest('.bmgo')) { v.currentTime = +row.dataset.t; return; }
  if (e.target.closest('.bmdel')) {
    const id = bmId, r = await bmReq({op: 'delete', id, i: row.dataset.i}, true); if (id !== bmId) return;
    if (r.error && !r.marks) { toast('⚠ ' + r.error); return; } BM = r.marks || []; bmPaint();
  }
};
$('#bmlist').addEventListener('change', async e => {
  const row = e.target.closest('.bmrow'); if (!row || !e.target.classList.contains('bmnote')) return;
  const id = bmId, r = await bmReq({op: 'edit', id, i: row.dataset.i, n: e.target.value}, true); if (id !== bmId) return;
  if (r.error) toast('⚠ ' + r.error); if (r.marks) { BM = r.marks; const keep = document.activeElement; bmPaint(); if (keep && keep.isConnected === false) { /* list was rebuilt */ } }
});
$('#bmlist').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing && e.target.classList.contains('bmnote')) { e.preventDefault(); e.target.blur(); } if (e.key === 'Escape') e.target.blur(); });
addEventListener('keydown', e => {   // B = bookmark here (no note: tap the Bookmark button to add one)
  if (e.key.toLowerCase() !== 'b' || keysOff() || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !cur) return;
  const el = document.activeElement; if (/INPUT|TEXTAREA|SELECT/.test(el.tagName) && el.type !== 'range') return;
  e.preventDefault(); bmAdd(false);
});
