/* ---------- controls ---------- */
const pp = () => (v.paused ? v.play().catch(() => {}) : v.pause());
const skip = (s) => {
    if (!(v.duration > 0)) return;
    v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + s));
    if (window.VIsland && !$('#player').hidden) VIsland.skip(s, v.currentTime);
};
let shufRecent = [];
function pickShuffle() {
    // random, but never the same video again right away
    const pool = order.filter((x) => x !== cur.id && !shufRecent.includes(x)),
        c = pool.length ? pool : order.filter((x) => x !== cur.id);
    const j = c[(Math.random() * c.length) | 0];
    if (j != null) {
        shufRecent.push(j);
        shufRecent = shufRecent.slice(-Math.min(8, order.length >> 1));
    }
    return j;
}
/* Auto next: after a video ends the island shows "Up next: <title> in 5 s" with Cancel / Play now. 0 s (key vcd) = go on at once.
   It goes on at once when the page is in the background (a locked phone keeps playing) or the island is not available. */
const useEps = () => EPS.length > 1 && !(ctx === 'list' && cur && order.includes(cur.id)); // Next / Previous follow the list you opened the video from (your search, a tag, a folder); the episode list only when you came from the episodes
function peekNextId() {
    // the id next() would open (null when it cannot know, e.g. shuffle)
    if (!cur || (shuf && EPS.length <= 1)) return null;
    const inEps = useEps();
    let L = inEps ? EPS : order,
        i = L.indexOf(cur.id);
    if (!inEps && i < 0 && REL.length) {
        L = REL;
        i = -1;
    }
    let j = L[i + 1];
    if (j == null && rep == 1) j = L[0];
    return j == null ? null : j;
}
function countdownNext(go, title) {
    const secs = +get('vcd', 5) || 0,
        id = title == null ? peekNextId() : null,
        t = title != null ? title : id != null && V[id] ? V[id].name : '';
    if (!secs || !window.VIsland || !VIsland.countdown || document.visibilityState !== 'visible' || $('#player').hidden) {
        go();
        return;
    }
    VIsland.countdown({ title: 'Up next', text: t, seconds: secs, go });
}
async function next() {
    // inside a series "next" is the next episode; a video opened from Related continues through Related
    if (!cur) return;
    const id = cur.id,
        inEps = useEps();
    let L = inEps ? EPS : order,
        i = L.indexOf(id);
    if (!inEps && i < 0 && REL.length) {
        L = REL;
        i = -1;
    }
    let j = shuf && !inEps ? pickShuffle() : L[i + 1];
    if (j == null && L === order && !S.done) {
        await load();
        if (!cur || cur.id !== id) return;
        j = order[i + 1];
    } // keep going past the first page
    if (j == null && rep == 1) j = L[0];
    if (j != null) openPlayer(j, 'replace', true);
}
function prev() {
    // like every media player: first press restarts, second press goes back
    if (!cur) return;
    if (v.currentTime > 3) {
        v.currentTime = 0;
        return;
    }
    const inEps = useEps(),
        L = inEps ? EPS : order,
        i = L.indexOf(cur.id);
    if (i < 0 && !inEps) {
        v.currentTime = 0;
        return;
    }
    openPlayer(L[i > 0 ? i - 1 : L.length - 1], 'replace', true);
}
$('#pp').onclick = pp;
$('#next').onclick = next;
$('#prev').onclick = prev;
$('#b5').onclick = () => skip(-5);
$('#f5').onclick = () => skip(5);
/* ---------- player settings (the gear): speed, repeat, shuffle, subtitles, auto play next, A-B loop. On a phone it is a sheet at the bottom, on a desktop a panel above the controls. ---------- */
const SPS = [...SP].sort((a, b) => a - b);
let spd = Math.max(0.25, Math.min(4, +get('vspdr', 1) || 1)); // playback speed: any value from 0.25x to 4x (slider, - / + buttons, < > keys)
$('#spdseg').innerHTML =
    '<button type="button" id="spdm" aria-label="Slower">−</button><input id="spdr" class="vsl" type="range" min="0.25" max="4" step="0.05" aria-label="Playback speed"><button type="button" id="spdp" aria-label="Faster">+</button><em id="spdv"></em>';
const setSw = (b, on) => {
    b.setAttribute('aria-checked', on);
    b.classList.toggle('on', on);
};
const paintOpts = () => {
    $('#repseg')
        .querySelectorAll('button')
        .forEach((b) => b.classList.toggle('on', +b.dataset.r === rep));
    $('#spdr').value = spd;
    $('#spdr').style.setProperty('--p', ((spd - 0.25) / 3.75) * 100);
    $('#spdv').textContent = +spd.toFixed(2) + '×';
    setSw($('#shuf'), shuf);
    setSw($('#auto'), auto);
    $('#gear').dataset.s = +spd.toFixed(2); // (the gear shows the speed while it is not 1x)
    setSw($('#rempos'), rem);
};
/* ---------- quality: the original file, or a lighter copy (720p, about 3 Mbit/s) that streams well over Wi-Fi ---------- */
function vqPref() {
    const o = get('vq', '');
    return o || (window.HubLoad ? HubLoad.cfg().vq : 'orig');
} // '' = follow Settings > Connection > Loading
function srcOf(c) {
    return c.lite && vqPref() === 'lite' ? c.lite.url : c.play;
}
let qPoll = 0;
const qMsg = (t, cls) => {
    const e = $('#qtxt');
    e.textContent = t;
    e.className = cls || '';
};
function switchSrc(url) {
    // change the file but keep the place and keep playing if it was playing
    if (!cur || v.getAttribute('src') === url) return;
    const t = v.currentTime,
        was = !v.paused;
    pendSeek = t > 1 ? t : 0;
    v.src = url;
    v.defaultPlaybackRate = v.playbackRate;
    if (was) {
        const p = v.play();
        if (p && p.catch) p.catch(() => {});
    }
}
function paintQ() {
    const pref = vqPref(),
        has = !!(cur && cur.lite);
    $('#qseg')
        .querySelectorAll('button')
        .forEach((b) => b.classList.toggle('on', b.dataset.q === pref));
    $('#qmake').hidden = !(cur && pref === 'lite' && !has) || !!qPoll;
    $('#qmake').textContent = 'Make a light copy';
    if (!cur) return;
    if (has)
        qMsg(
            'Light copy: ' + mb(cur.lite.size) + ' instead of ' + mb(cur.size) + (pref === 'lite' ? ' (playing it)' : ''),
            pref === 'lite' ? 'good' : '',
        );
    else if (!qPoll)
        qMsg(pref === 'lite' ? 'This video has no light copy yet. Making one takes a few minutes and happens on the server.' : '');
    $('#qinfo').hidden = !$('#qtxt').textContent;
}
async function liteStep(retry) {
    if (!cur) return;
    const id = cur.id;
    let d;
    clearTimeout(qPoll);
    qPoll = 0;
    try {
        d = await (await fetch('api.php?a=lite&id=' + id + (retry === true ? '&retry=1' : ''), { cache: 'no-store' })).json();
    } catch (e) {
        d = { error: 'Could not reach the server.' };
    }
    if (!cur || cur.id !== id) return; // another video was opened meanwhile (the job keeps running on the server)
    if (d.ready) {
        cur.lite = { url: d.url, size: d.size };
        paintQ();
        if (vqPref() === 'lite') switchSrc(d.url);
        toast('Light copy is ready');
        return;
    }
    if (d.working) {
        qMsg('Making the light copy… ' + Math.round((d.pct || 0) * 100) + '%');
        $('#qinfo').hidden = false;
        $('#qmake').hidden = true;
        qPoll = setTimeout(liteStep, 3000);
        return;
    }
    if (d.busy) {
        qMsg('Another light copy is being made. Waiting for it…');
        $('#qinfo').hidden = false;
        $('#qmake').hidden = true;
        qPoll = setTimeout(liteStep, 8000);
        return;
    }
    qMsg(d.error || 'Could not make the light copy.', 'bad');
    $('#qinfo').hidden = false;
    $('#qmake').hidden = false;
    $('#qmake').textContent = 'Try again';
}
$('#qseg').onclick = (e) => {
    const b = e.target.closest('button[data-q]');
    if (!b) return;
    store('vq', b.dataset.q);
    if (cur) switchSrc(srcOf(cur));
    paintQ();
    if (window.VIsland) VIsland.notify('Quality: ' + b.textContent.trim());
};
$('#qmake').onclick = () => {
    qMsg('Starting…');
    $('#qinfo').hidden = false;
    $('#qmake').hidden = true;
    liteStep($('#qmake').textContent === 'Try again');
};
$('#qchk').onclick = async () => {
    // read a few MB from the server the way the player does and compare with what the video needs
    if (!cur) return;
    const btn = $('#qchk'),
        url = v.getAttribute('src') || srcOf(cur),
        isLite = !!(cur.lite && url === cur.lite.url),
        size = isLite ? cur.lite.size : cur.size,
        want = 6 * 1048576;
    btn.disabled = true;
    qMsg('Measuring the connection to the server…');
    $('#qinfo').hidden = false;
    let got = 0,
        t0 = performance.now(),
        sec = 0;
    try {
        const from = size > want * 3 ? Math.floor(Math.random() * (size - want * 2)) : 0; // somewhere in the middle: not in the browser's cache
        const r = await fetch(url, { headers: { Range: 'bytes=' + from + '-' + (from + want - 1) }, cache: 'no-store' });
        t0 = performance.now();
        const rd = r.body.getReader();
        for (;;) {
            const x = await rd.read();
            if (x.done) break;
            got += x.value.length;
            if (got >= want) {
                rd.cancel();
                break;
            }
        }
        sec = (performance.now() - t0) / 1000;
    } catch (e) {
        btn.disabled = false;
        return qMsg('The test failed: ' + (e.message || e) + '.', 'bad');
    }
    btn.disabled = false;
    if (got < 400000 || sec <= 0) return qMsg('This file is too small to measure.');
    const link = (got * 8) / 1e6 / sec,
        need = cur.dur > 0 ? (size * 8) / 1e6 / cur.dur : 0,
        ratio = need ? link / need : 99,
        fx = (n) => (n >= 10 ? Math.round(n) : n.toFixed(1));
    const via = /media\.php/.test(url) ? ' The file is sent through PHP because a PIN is set; that is a little slower than direct.' : '',
        hard = /hevc|h265|av1|vp9/i.test(cur.vc || '')
            ? ' ' + String(cur.vc).toUpperCase() + ' is heavy to decode: many phones and TVs cannot do it in hardware.'
            : '';
    if (!need) qMsg('This device reads ' + fx(link) + ' Mbit/s from the server.' + via);
    else if (ratio >= 3)
        qMsg(
            'Connection is fine: ' +
                fx(link) +
                ' Mbit/s available, the video needs about ' +
                fx(need) +
                '. If it still stutters the network is not the cause.' +
                hard +
                via,
            'good',
        );
    else if (ratio >= 1.5)
        qMsg(
            'Borderline: ' +
                fx(link) +
                ' Mbit/s available, the video needs about ' +
                fx(need) +
                ' on average and more in busy scenes. ' +
                (cur.lite ? 'The light copy is safer: choose Light.' : 'A light copy is safer.') +
                via,
        );
    else
        qMsg(
            'Too slow for this video: ' +
                fx(link) +
                ' Mbit/s available, it needs about ' +
                fx(need) +
                '. ' +
                (cur.lite ? 'Choose Light: this video already has a light copy.' : 'Choose Light and make a light copy (about 3 Mbit/s).') +
                via,
            'bad',
        );
    if (ratio < 3 && !cur.lite) {
        $('#qmake').hidden = false;
    }
};
$('#repseg').onclick = (e) => {
    const b = e.target.closest('button[data-r]');
    if (!b) return;
    rep = +b.dataset.r;
    store('vrep', rep);
    paintOpts();
};
$('#shuf').onclick = () => {
    shuf = !shuf;
    store('vshuf', shuf ? 1 : 0);
    paintOpts();
};
$('#auto').onclick = () => {
    auto = !auto;
    store('vauto', auto ? 1 : 0);
    paintOpts();
};
const setSpeed = (r) => {
    spd = Math.round(Math.max(0.25, Math.min(4, +r || 1)) * 20) / 20;
    v.playbackRate = v.defaultPlaybackRate = spd;
    store('vspdr', spd);
    paintOpts();
};
const stepSpeed = (d) => {
    setSpeed(Math.round(spd * 4) / 4 + d * 0.25);
    flash(1, +spd.toFixed(2) + 'x');
};
$('#spdr').oninput = (e) => setSpeed(+e.target.value);
$('#spdm').onclick = () => stepSpeed(-1);
$('#spdp').onclick = () => stepSpeed(1);
const pset = $('#pset');
const psetOpen = (on) => {
    pset.hidden = !on;
    $('#gear').setAttribute('aria-expanded', on);
    $('#gear').classList.toggle('on', on);
    if (on) {
        stage.classList.remove('hide');
        paintOpts();
    }
};
$('#gear').onclick = () => psetOpen(pset.hidden);
$('#psx').onclick = () => psetOpen(false);
document.addEventListener(
    'pointerdown',
    (e) => {
        if (!pset.hidden && !e.target.closest('#pset,#gear')) psetOpen(false);
    },
    true,
);
const paintWide = () => {
    $('#player').classList.toggle('wide', wide);
    $('#wide').classList.toggle('on', wide);
    $('#wide').title = wide ? 'Normal size (T)' : 'Large player (T)';
}; // large player: the video uses the whole width (the episode list stays beside it)
$('#wide').onclick = () => {
    const st = $('#stage'),
        a = st.getBoundingClientRect();
    wide = !wide;
    store('vwide', wide ? 1 : 0);
    paintWide();
    const b = st.getBoundingClientRect(),
        R = document.documentElement.classList;
    if (b.width && !R.contains('nofx') && !R.contains('m-still'))
        st.animate(
            [
                {
                    transformOrigin: '0 0',
                    transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width},${a.height / b.height})`,
                },
                { transformOrigin: '0 0', transform: 'none' },
            ],
            { duration: 380, easing: 'cubic-bezier(.22,1,.36,1)' },
        );
};
paintWide();
$('#rempos').onclick = () => {
    rem = !rem;
    store('vrem', rem ? 1 : 0);
    paintOpts();
    if (rem) savePos();
};
paintOpts();
if (document.pictureInPictureEnabled) {
    $('#pip').hidden = false;
    $('#pip').onclick = () =>
        document.pictureInPictureElement ? document.exitPictureInPicture() : v.requestPictureInPicture().catch(() => {});
}

const posKey = (id) => 'pos' + id,
    POSMAX = 200;
const resumeIds = () => {
    try {
        return JSON.parse(get('vposidx', '[]')).filter((id) => {
            const o = readPos(id);
            return o && o.d > 0 && o.t > 10 && o.t < o.d - 20;
        });
    } catch (e) {
        return [];
    }
}; // stopped halfway, newest first
const readPos = (id) => {
    try {
        const o = JSON.parse(get(posKey(id), 'null'));
        return o && typeof o === 'object' ? o : null;
    } catch (e) {
        return null;
    }
};
function progHTML(id) {
    const o = readPos(id); // shown whenever a position is saved (the Continue tab lists those too)
    return o && o.d > 0 && o.t > 10 && o.t < o.d - 20
        ? `<i class="prog" style="width:${Math.min(100, (o.t / o.d) * 100).toFixed(1)}%"></i>`
        : '';
}
function paintProg(id) {
    document.querySelectorAll(`.card[data-id="${id}"] .th`).forEach((th) => {
        th.querySelector('.prog')?.remove();
        th.insertAdjacentHTML('beforeend', progHTML(id));
    });
}
function indexPos(id, add) {
    // newest 200 positions are kept, older ones are dropped so localStorage never fills up
    try {
        let L = JSON.parse(get('vposidx', '[]')).filter((x) => x !== id);
        if (add) {
            L.unshift(id);
            L.slice(POSMAX).forEach((x) => localStorage.removeItem(posKey(x)));
            L = L.slice(0, POSMAX);
        }
        store('vposidx', JSON.stringify(L));
    } catch (e) {}
}
function savePos() {
    // only the video that is really loaded, only when the option is On
    if (!rem || !cur || posId !== cur.id || !(v.currentTime > 1) || !v.getAttribute('src')) return;
    store(posKey(cur.id), JSON.stringify({ t: v.currentTime, d: v.duration || 0, f: cur.file, u: Date.now() }));
    indexPos(cur.id, true);
    paintProg(cur.id);
    pushPos(v.paused);
}
function forgetPos(id) {
    try {
        localStorage.removeItem(posKey(id));
        const d = posDel();
        d[id] = Date.now();
        store('vposdel', JSON.stringify(d));
    } catch (e) {}
    indexPos(id, false);
    paintProg(id);
    pushPos(true); // (the note that it was forgotten goes to the other devices too)
}
