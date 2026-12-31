const $ = (s) => document.querySelector(s),
    v = $('#v'),
    stage = $('#stage'),
    grid = $('#grid'),
    root = document.documentElement;
/* ---------- touch lock (the lock button in the player, or Shift+L): nothing reacts to taps, swipes or keys until the unlock button is HELD for a second ---------- */
let locked = false;
addEventListener(
    'keydown',
    (e) => {
        // registered first and in the capture phase: no other key handler of the page ever sees the key while locked
        if (!locked) return;
        e.stopImmediatePropagation();
        if (e.key === 'Tab') return;
        e.preventDefault();
        if (e.shiftKey && e.key.toLowerCase() === 'l' && !e.repeat) setLock(false);
    },
    true,
);
addEventListener(
    'popstate',
    (e) => {
        if (locked && !$('#player').hidden) {
            e.stopImmediatePropagation();
            history.pushState({ p: 1 }, '', location.hash || '#v' + (cur ? cur.id : ''));
            showLockHint();
        }
    },
    true,
); // the browser's Back button (or a swipe back) does not close the video
const S = {
        q: '',
        tags: new Set(),
        view: 'all',
        status: '',
        sort: (window.Hub && Hub.cfg.vsort) || '',
        minlen: 0,
        minh: 0,
        cant: false,
        f: {},
        page: 0,
        busy: false,
        done: false,
    },
    V = {},
    order = [],
    TC = {};
let TAGS = [],
    EPS = [],
    REL = [];
const STATUS = ['Finished', "I'm watching", 'Watch for later', 'Dropped', 'Weekly drop', 'For a rewatch later'];
const SP = [1, 1.25, 1.5, 2, 0.5],
    BAD = ['mkv', 'ts', '265', 'hevc', 'h265'],
    PER = 24,
    ZL = 0.35,
    ZR = 0.65;
const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
    touch = matchMedia('(pointer:coarse)').matches;
if (iOS) document.documentElement.classList.add('ios');
const get = (k, d) => {
    try {
        return localStorage.getItem(k) ?? d;
    } catch (e) {
        return d;
    }
};
const store = (k, val) => {
    try {
        localStorage.setItem(k, val);
    } catch (e) {}
};
let cur = null,
    rem = get('vrem', '0') === '1',
    posId = 0,
    seenId = 0,
    pendSeek = 0,
    toastT,
    rep = +get('vrep', 0),
    shuf = get('vshuf', '0') === '1',
    si = +get('vspd', 0) % SP.length,
    auto = get('vauto', '1') === '1',
    wide = get('vwide', '0') === '1';
let lc = 0,
    dragging = false,
    hideT,
    lt = 0,
    ls = 0,
    tt,
    moved = 0,
    rev = null,
    pending = false,
    lastSave = 0,
    lastUI = 0,
    ctl = null,
    vt,
    flT,
    sugT,
    lpT,
    lpX = 0,
    lpY = 0,
    lpFired = false;

let fOn = {};
try {
    fOn = JSON.parse(get('vfon', '{}')) || {};
} catch (e) {} // which tag rows (Categories / Characters) are switched on
let facets = { cat: [], char: [] },
    fTok = 0,
    tEdit = false;
const TSEL = new Set(); // tags ticked in edit mode, to delete several at once
const fon = (k) => fOn[k] !== false; // every row is shown until you switch its toggle off (remembered)
const TK = Object.create(null),
    SK = ['top', 'cat', 'char', 'tag'],
    kc = (t) => 'k-' + (TK[t] || 'x'); // tag kind -> colour class
/* your own tag types (api.php?a=types): name + colour + optional automatic rule. A tag's type id doubles as its colour class (k-u1a2b3). */
let TT = { types: [], assign: {} };
try {
    const c = JSON.parse(localStorage.vtt);
    if (c && Array.isArray(c.types)) TT = c;
} catch (e) {}
function setTT(r) {
    if (!r || !Array.isArray(r.types)) return r;
    for (const k in TT.assign) if (TK[k] === TT.assign[k]) delete TK[k]; // (tags that lost their own type fall back to the automatic colour)
    TT = { types: r.types, assign: r.assign && !Array.isArray(r.assign) ? r.assign : {} };
    for (const k in TT.assign) TK[k] = TT.assign[k];
    let st = document.getElementById('ttcss');
    if (!st) {
        st = document.createElement('style');
        st.id = 'ttcss';
        document.head.appendChild(st);
    }
    st.textContent = TT.types
        .map(
            (t) =>
                `.k-${t.id},.chips button.k-${t.id},#tags button.kt.k-${t.id}{--k:${/^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#f59e0b'}!important}`,
        )
        .join('\n');
    store('vtt', JSON.stringify(TT));
    return r;
}
const tyName = (id) => (TT.types.find((t) => t.id === id) || {}).name || id;
const kindName = (k) => ({ top: 'Folder', cat: 'Category', char: 'Character', tag: 'Plain tag' })[k] || tyName(k);
setTT(TT);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const mb = (n) => (n > 1e9 ? (n / 1e9).toFixed(1) + ' GB' : Math.round(n / 1e6) + ' MB');
const p2 = (n) => String(n).padStart(2, '0');
const fmt = (t) => {
    if (!isFinite(t)) return '0:00';
    t |= 0;
    const h = (t / 3600) | 0,
        m = ((t % 3600) / 60) | 0,
        s = t % 60;
    return h ? `${h}:${p2(m)}:${p2(s)}` : `${m}:${p2(s)}`;
};
const icon = (el, name) => el.querySelector('use').setAttribute('href', '#i-' + name);
const resBadge = (x) =>
    x.h >= 2160
        ? '<u class="res r4">4K</u>'
        : x.h >= 1440
          ? '<u class="res">1440p</u>'
          : x.h >= 1080
            ? '<u class="res">1080p</u>'
            : x.h >= 720
              ? '<u class="res">720p</u>'
              : '';
/* "Can't play on this device": this browser is asked (canPlayType) about the container + codecs of every file. 0 = no, 1 = maybe, 2 = yes.
   Not visible to it: H.264 profile / 10-bit / bitrate, so a "yes" can still fail, a "no" is reliable. A converted copy (x.web) always plays. */
const CT = document.createElement('video'),
    CMIME = {
        mp4: 'video/mp4',
        m4v: 'video/mp4',
        mov: 'video/quicktime',
        webm: 'video/webm',
        mkv: 'video/x-matroska',
        ogv: 'video/ogg',
        avi: 'video/x-msvideo',
        wmv: 'video/x-ms-wmv',
        flv: 'video/x-flv',
        ts: 'video/mp2t',
        mpg: 'video/mpeg',
        mpeg: 'video/mpeg',
        '3gp': 'video/3gpp',
    };
const CV = {
    h264: ['avc1.640028', 'avc1.42E01E'],
    hevc: ['hvc1.1.6.L120.90', 'hev1.1.6.L120.90'],
    av1: ['av01.0.08M.08'],
    vp9: ['vp09.00.10.08', 'vp9'],
    vp8: ['vp8'],
    mpeg4: ['mp4v.20.9'],
    theora: ['theora'],
    prores: ['apch', 'ap4h'],
};
const CA = {
    aac: ['mp4a.40.2'],
    mp3: ['mp3', 'mp4a.6B', 'mp4a.40.34'],
    ac3: ['ac-3'],
    eac3: ['ec-3'],
    opus: ['opus'],
    flac: ['flac'],
    vorbis: ['vorbis'],
    alac: ['alac'],
};
const CC = {};
function canPlay(ext, vc, ac) {
    const key = ext + '|' + (vc || '') + '|' + (ac || '');
    if (key in CC) return CC[key];
    const mimes = ext === 'mkv' ? ['video/x-matroska', 'video/webm'] : [CMIME[ext] || 'video/' + ext]; // (Chrome plays mkv through its webm path and answers only there)
    let r = 0;
    if (CT.canPlayType) {
        const knows = (list, as) => !list || list.some((x) => CT.canPlayType(as + '; codecs="' + x + '"'));
        // mkv (not on iPhone): browsers give unreliable answers about the container, so only the codecs are judged. A real failure is still caught when playing.
        if (ext === 'mkv' && !iOS)
            r = !vc || (CV[vc] && (!ac || CA[ac]) && (knows(CV[vc], 'video/mp4') || knows(CV[vc], 'video/webm'))) ? 1 : 0;
        else if (!mimes.some((m) => CT.canPlayType(m)))
            r = 0; // the container itself is not supported (avi, wmv, flv, ts, mkv on iPhone ...)
        else if (!vc)
            r = 1; // not read by ffprobe yet: only the container is known
        else if (!CV[vc] || (ac && !CA[ac]))
            r = 0; // a codec no browser plays (mpeg2, vc1, wmv3, dts, truehd ...)
        else
            for (const m of mimes)
                for (const v of CV[vc])
                    for (const a of ac ? CA[ac] : [null]) {
                        const t = CT.canPlayType(m + '; codecs="' + (a ? v + ', ' + a : v) + '"');
                        if (t === 'probably') r = 2;
                        else if (t && r < 1) r = 1;
                    }
    } else r = 1;
    return (CC[key] = r);
}
const cantPlay = (x) => !x.web && canPlay(x.ext, x.vc, x.ac) === 0;
const whyNot = (x) => {
    const m = x.ext.toUpperCase(),
        c = [x.vc, x.ac]
            .filter(Boolean)
            .map((s) => s.toUpperCase())
            .join(' + ');
    return CT.canPlayType &&
        !(x.ext === 'mkv'
            ? CT.canPlayType('video/x-matroska') || CT.canPlayType('video/webm')
            : CT.canPlayType(CMIME[x.ext] || 'video/' + x.ext))
        ? m + ' files are not supported by this browser'
        : c + ' in ' + m + ' is not supported by this browser';
};
let BADC = ''; // "ext|vc|ac,..." of the combinations this device cannot play (sent as the filter)
async function loadCompat() {
    try {
        const d = await (await fetch('api.php?a=combos')).json();
        BADC = d.combos
            .filter((c) => {
                const [e, v, a] = c.k.split('|');
                return canPlay(e, v, a) === 0;
            })
            .map((c) => c.k)
            .join(',');
    } catch (e) {}
    const n = $('#vcant');
    if (n) n.hidden = !BADC && !S.cant; // nothing to filter: hide the filter when every file plays here
}
const vinfoText = (x) =>
    [x.w && x.h ? x.w + '×' + x.h : '', (x.vc || '').toUpperCase(), (x.ac || '').toUpperCase(), x.dur > 0 ? fmt(x.dur) : '']
        .filter(Boolean)
        .join(' · ');
const card = (x, badge, i = 0) =>
    `<a class="card" href="#v${x.id}" data-id="${x.id}" draggable="false" style="--i:${i % 12}"><div class="th"><i class="csel" aria-hidden="true"></i><img loading="lazy" decoding="async" ${window.HubLoad ? HubLoad.src(x.thumb) : 'src="' + x.thumb + '"'} alt="" draggable="false"><b>${badge || (x.dur > 0 ? fmt(x.dur) : '')}</b>${resBadge(x)}${window.HubBadges ? HubBadges.html(x.tags) : ''}${cantPlay(x) ? `<u class="np" title="${esc(whyNot(x))}">⚠ Can’t play here</u>` : ''}${progHTML(x.id)}<button class="cmore" type="button" data-id="${x.id}" aria-label="More" aria-haspopup="menu"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg></button>${x.fav ? '<i class="fvi" aria-hidden="true"><svg class="ic"><use href="#i-heart"/></svg></i>' : ''}${x.fav && x.st ? `<span class="stb">${esc(x.st)}</span>` : ''}</div><p>${esc(x.name)}</p></a>`;
let lockHintT = 0,
    lockHoldT = 0;
function showLockHint() {
    const o = $('#lockov');
    o.classList.add('hint');
    clearTimeout(lockHintT);
    lockHintT = setTimeout(() => o.classList.remove('hint'), 2600);
}
function setLock(on, quiet) {
    if (on === locked) return;
    locked = on;
    clearTimeout(lockHoldT);
    $('#unlockb').classList.remove('holding');
    $('#player').classList.toggle('locked', on);
    $('#lockov').hidden = !on;
    $('#lockb').setAttribute('aria-pressed', on ? 'true' : 'false');
    $('#lockb').title = on ? 'Locked' : 'Lock the controls: nothing reacts to touch or keys until you hold the unlock button (Shift+L)';
    if (on) {
        psetOpen(false);
        if (typeof volg !== 'undefined') volg.classList.remove('open');
        showLockHint();
        toast('Locked: hold the lock button (top right) for a second to unlock');
    } else {
        $('#lockov').classList.remove('hint');
        if (!quiet) {
            toast('Unlocked');
            poke();
        }
    }
}
const toast = (m) => {
    if (window.VIsland) {
        VIsland.notify(m);
        return;
    }
    const t = $('#toast');
    t.textContent = m;
    t.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => (t.hidden = true), 4000);
};

{
    /* Every ffmpeg slot busy: thumb.php answers at once with a 4x4 dark placeholder (no PHP worker waits). Ask again with backoff until a slot is free. */
    const tsrc = (im) => {
        const s = im.currentSrc || im.src || '';
        return /\/thumb\.php\?/.test(s) ? s : '';
    };
    document.addEventListener(
        'load',
        (e) => {
            const im = e.target;
            if (!im || im.tagName !== 'IMG') return;
            const src = tsrc(im);
            if (!src) return;
            if (im.naturalWidth !== 4 || im.naturalHeight !== 4) {
                im._tbusy = 0;
                return;
            }
            const n = (im._tbusy = (im._tbusy || 0) + 1);
            if (n > 40) return;
            setTimeout(
                () => {
                    if (!im.isConnected || tsrc(im) !== src) return;
                    const u = new URL(src, location.href);
                    u.searchParams.set('_r', n + '-' + Date.now());
                    im.src = u.href;
                },
                Math.min(4000, 350 * Math.pow(1.28, n)),
            );
        },
        true,
    );
}
