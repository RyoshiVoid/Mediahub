/* ---------- A-B loop: press once for the start (A), again for the end (B) -> that part repeats; a third press stops it ---------- */
const ab = { a: null, b: null };
let abTimer = 0;
function paintAB() {
    const d = v.duration,
        m = $('#abmark'),
        btn = $('#ab'),
        on = d > 0 && ab.a != null;
    m.style.opacity = on ? 1 : 0;
    if (on) {
        m.style.left = (ab.a / d) * 100 + '%';
        m.style.width = ab.b != null ? Math.max(0.4, ((ab.b - ab.a) / d) * 100) + '%' : '3px';
    }
    $('#ablab').textContent = ab.b != null ? 'Looping · tap to stop' : ab.a != null ? 'A set · tap for B' : 'A–B loop';
    btn.classList.toggle('on', ab.a != null);
    btn.title =
        ab.b != null
            ? 'Looping ' + fmt(ab.a) + ' – ' + fmt(ab.b) + ' (click to stop)'
            : ab.a != null
              ? 'Click to set the end (B)'
              : 'Loop a section: click to set the start (A)';
}
function abClear(say) {
    ab.a = ab.b = null;
    clearInterval(abTimer);
    abTimer = 0;
    paintAB();
    if (say) toast('Loop off');
}
function abStep() {
    if (!(v.duration > 0)) return;
    if (ab.a == null) {
        ab.a = v.currentTime;
        toast('A set at ' + fmt(ab.a) + ' - press again for B');
    } else if (ab.b == null) {
        if (v.currentTime < ab.a + 0.5) {
            toast('B has to come after A');
            return;
        }
        ab.b = v.currentTime;
        toast('Looping ' + fmt(ab.a) + ' – ' + fmt(ab.b));
        abTimer = setInterval(() => {
            if (ab.b != null && !v.paused && !v.seeking && v.currentTime >= ab.b) v.currentTime = ab.a;
        }, 60); // 60 ms: tight enough to feel seamless
    } else {
        abClear(true);
        return;
    }
    paintAB();
}
$('#ab').onclick = abStep;

/* ---------- length + resolution are read in the background (ffprobe, a few files per request, the cards on screen first) ---------- */
let probing = false;
async function probeLoop() {
    if (probing) return;
    probing = true;
    let bad = 0,
        total = 0,
        did = 0;
    const pending = new Set(),
        flush = async () => {
            if (!pending.size) return;
            const ids = [...pending];
            pending.clear();
            await refreshProbeCards(ids);
        };
    try {
        for (let round = 1; round <= 400; round++) {
            let d;
            try {
                d = await (await fetch('api.php?a=probe&ids=' + order.slice(0, 40).join(','))).json();
            } catch (e) {
                if (++bad > 6) break;
                await new Promise((r) => setTimeout(r, 1500));
                continue;
            } // one failed answer (a file that hung PHP) must not end the whole job: the server skips that file next time
            if (!d || d.left == null) break; // an old server without probing
            did += d.did || 0;
            total = Math.max(total, d.left + (d.did || 0));
            if (d.left > 0 && d.did)
                Jobs.set('probe', 'Reading video info…', {
                    sub: d.left.toLocaleString() + ' videos left (length, resolution)',
                    pct: total ? (1 - d.left / total) * 100 : 0,
                });
            if (Array.isArray(d.ids)) d.ids.forEach((id) => pending.add(+id)); // new servers say which cards they updated
            if (d.did > 0 && (round % 6 === 0 || d.left === 0 || pending.size >= 96)) {
                if (!Array.isArray(d.ids)) {
                    load(true, order.length || PER);
                    loadCompat();
                } // older server: keep the old full reload
                else await flush(); // show the new badges every few batches without rebuilding the list
            }
            if (d.left === 0 || !d.did) break; // all read, or no progress (ffprobe missing)
            await new Promise((r) => setTimeout(r, 30));
        }
    } finally {
        if (pending.size) await flush();
        probing = false;
        if (did > 0) Jobs.done('probe', 'Video info read for ' + did.toLocaleString() + ' video' + (did === 1 ? '' : 's'));
        else Jobs.clear('probe');
    }
}

/* lock-screen / headphone / keyboard media keys */
const MS = 'mediaSession' in navigator ? navigator.mediaSession : null;
function updateSession() {
    if (!MS || !cur) return;
    try {
        if (MS.metadata?.title !== cur.name)
            MS.metadata = new MediaMetadata({
                title: cur.name,
                artist: 'Videos',
                artwork: [{ src: new URL(cur.thumb, location.href).href, sizes: '400x225' }],
            });
        MS.playbackState = v.paused ? 'paused' : 'playing';
        if (isFinite(v.duration) && v.duration > 0)
            MS.setPositionState({ duration: v.duration, playbackRate: v.playbackRate || 1, position: Math.min(v.currentTime, v.duration) });
    } catch (e) {}
}
if (MS) {
    const h = (a, f) => {
        try {
            MS.setActionHandler(a, f);
        } catch (e) {}
    };
    h('play', () => v.play().catch(() => {}));
    h('pause', () => v.pause());
    h('previoustrack', prev);
    h('nexttrack', next);
    h('seekbackward', (d) => skip(-(d.seekOffset || 10)));
    h('seekforward', (d) => skip(d.seekOffset || 10));
    h('seekto', (d) => {
        if (d.seekTime != null) v.currentTime = d.seekTime;
    });
}

if (window.HubLoad) HubLoad.vload(v, $('#vw')); // loading / buffering panel + optional pre-buffer (Settings > Connection > Loading)
v.onplay = v.onpause = () => {
    ppIcon();
    poke();
    if (v.paused) savePos();
    updateSession();
};
v.onemptied = resetUI;
v.ondurationchange = () => paintTime();
v.onseeked = () => {
    paintTime();
    paintBuf();
    updateSession();
};
v.onprogress = paintBuf;
v.onratechange = updateSession;
v.onplaying = () => {
    if (cur && seenId !== cur.id) {
        seenId = cur.id;
        fetch('api.php?a=seen', { method: 'POST', body: new URLSearchParams({ id: cur.id }) }).catch(() => {});
    }
};
v.onloadedmetadata = () => {
    if (cur && cantPlay(cur) && canPlay(cur.ext, cur.vc, '') === 0 && v.videoWidth > 0) {
        CC[cur.ext + '|' + (cur.vc || '') + '|' + (cur.ac || '')] = 2;
        $('#warn').textContent = '';
        loadCompat();
        load(true, order.length || PER);
    }
    if (cur && cantPlay(cur)) {
        if (v.videoWidth > 0) $('#warn').textContent = 'If there is no sound or picture: ' + whyNot(cur) + '.';
        else $('#warn').textContent = '⚠ ' + whyNot(cur) + '.';
    } // the picture decodes after all (container / video guess was wrong for this browser): remember that. An unsupported AUDIO codec is not corrected: the picture would play silent
    paintTime();
    updateSession();
    if (!cur) return;
    posId = cur.id;
    if (pendSeek) {
        v.currentTime = pendSeek;
        return;
    } // an explicit start time (e.g. after renaming the file while playing)
    if (!rem) return;
    const o = readPos(cur.id);
    if (o && o.f === cur.file && o.t > 10 && o.t < v.duration - 20) {
        pendSeek = o.t;
        v.currentTime = o.t;
        toast('Resumed at ' + fmt(o.t));
    }
};
v.oncanplay = () => {
    if (pendSeek && Math.abs(v.currentTime - pendSeek) > 2) v.currentTime = pendSeek;
    pendSeek = 0;
    paintBuf();
}; // some phones ignore the first seek
v.ontimeupdate = () => {
    const n = Date.now();
    if (!cur || dragging || n - lastUI < 250) return;
    lastUI = n;
    paintTime();
    paintBuf();
    if (n - lastSave > 5000) {
        lastSave = n;
        savePos();
    }
};
v.onended = () => {
    if (!cur) return;
    forgetPos(cur.id);
    if (rep == 2) {
        v.currentTime = 0;
        v.play().catch(() => {});
    } else if (auto || rep == 1) countdownNext(next);
}; // auto play next off: it simply stops at the end
v.onerror = async () => {
    // can't play: the file was deleted/moved, or this browser can't decode it
    if (!cur || !v.getAttribute('src')) return;
    const code = v.error?.code,
        id = cur.id;
    try {
        const d = await (await fetch('api.php?a=verify&id=' + id)).json();
        if (!cur || cur.id !== id) return;
        if (d.ok && code === 4 && cantPlay(cur)) $('#warn').textContent = '⚠ ' + whyNot(cur) + '.';
        if (!d.ok) {
            toast('That file no longer exists, so it was removed from the library.');
            $('#close').click();
            load(true, order.length);
        } else if (code === 4 && !(await fetch(v.getAttribute('src'), { method: 'HEAD' })).ok)
            toast('The server could not send this file. Check its folder under Library folders and its read permission.');
        else
            toast(
                code === 4
                    ? 'This browser can’t play this format. Run tools/convert.php to make a compatible copy.'
                    : code === 3
                      ? 'The video file looks damaged and could not be decoded.'
                      : 'Could not load the video (network problem?).',
            );
    } catch (e) {}
};
$('#seek').oninput = (e) => {
    dragging = true;
    if (v.duration > 0) $('#tc').textContent = fmt((e.target.value / 1000) * v.duration);
};
$('#seek').onchange = (e) => {
    if (v.duration > 0) v.currentTime = (e.target.value / 1000) * v.duration;
    dragging = false;
};
$('#bar').onclick = () => document.activeElement.blur();

/* seek-bar preview: time + the frame at that spot (second hidden video, only while you hover/drag) */
const tip = $('#tip'),
    tipv = $('#tipv'),
    tipimg = $('#tipimg'),
    seek = $('#seek');
let tipSrc = '',
    tipT = 0,
    tipBusy = false;
let SPR = null,
    sprTok = 0,
    sprAsked = false;
function sprReset() {
    sprTok++;
    SPR = null;
    sprAsked = false;
    tip.classList.remove('spr');
}
async function loadSprite(id) {
    // sprite.php makes ONE picture (a frame every few seconds) with one ffmpeg run, then it is cached; until it is ready the old preview keeps working
    const tok = sprTok;
    let d = null,
        wasBusy = false;
    for (let t = 0; t < 20; t++) {
        try {
            d = await (await fetch('sprite.php?id=' + id)).json();
        } catch (e) {
            return;
        }
        if (tok !== sprTok || !cur || cur.id !== id) return;
        if (d && d.busy) {
            wasBusy = true;
            await new Promise((r) => setTimeout(r, Math.min(3000, 500 + t * 200)));
            if (tok !== sprTok || !cur || cur.id !== id) return;
            continue;
        }
        break;
    }
    if (!d || !d.ok) {
        if (wasBusy && tok === sprTok) sprAsked = false;
        return;
    }
    const im = new Image();
    im.onload = () => {
        if (tok !== sprTok || !cur || cur.id !== id) return;
        tipimg.style.backgroundImage = `url("${d.url}")`;
        tipimg.style.backgroundSize = d.cols * 100 + '% auto';
        tipimg.style.aspectRatio = d.tw + ' / ' + d.th;
        SPR = d;
        tip.classList.add('spr');
        tipSrc = '';
        tipv.removeAttribute('src');
        tipv.load(); // from now on no second video is needed
    };
    im.src = d.url;
}
function showTip(x) {
    if (!cur || !v.duration) return;
    const r = seek.getBoundingClientRect(),
        f = Math.max(0, Math.min(1, (x - r.left) / r.width));
    tipT = f * v.duration;
    const hw = (tip.offsetWidth || 240) / 2;
    tip.style.left = (r.width < hw * 2 ? r.width / 2 : Math.max(hw, Math.min(r.width - hw, f * r.width))) + 'px';
    tip.classList.add('show');
    $('#tipt').textContent = fmt(tipT);
    const tonly = window.HubLoad && HubLoad.cfg().vseek === 'time';
    tip.classList.toggle('tonly', !!tonly); // Settings > Loading: time only = no sprite picture, no second video
    if (tonly) return;
    if (!sprAsked) {
        sprAsked = true;
        loadSprite(cur.id);
    } // first hover of this video: ask for the sprite (made once by ffmpeg, then cached)
    if (SPR) {
        // a frame from the sprite: no second copy of the video, works on an iPhone too
        const i = Math.min(SPR.n - 1, Math.floor(tipT / SPR.step)),
            rows = Math.ceil(SPR.n / SPR.cols),
            c = i % SPR.cols,
            rw = Math.floor(i / SPR.cols);
        tipimg.style.backgroundPosition =
            (SPR.cols > 1 ? (c / (SPR.cols - 1)) * 100 : 0) + '% ' + (rows > 1 ? (rw / (rows - 1)) * 100 : 0) + '%';
        return;
    }
    if (iOS) return; // the frame preview is a SECOND copy of the video: on an iPhone it competes with the one you watch, so only the time is shown there
    if (tipSrc !== srcOf(cur)) {
        tipSrc = srcOf(cur);
        tipv.src = tipSrc;
    } // the second (hidden) video for the seek-bar pictures follows the quality too
    if (!tipBusy) {
        tipBusy = true;
        setTimeout(() => {
            tipBusy = false;
            try {
                tipv.currentTime = tipT;
            } catch (e) {}
        }, 90);
    }
}
function hideTip(free) {
    tip.classList.remove('show');
    if (free) {
        tipSrc = '';
        tipv.removeAttribute('src');
        tipv.load();
    }
}
seek.addEventListener('pointermove', (e) => showTip(e.clientX));
['pointerleave', 'pointercancel', 'change'].forEach((t) => seek.addEventListener(t, () => hideTip()));

/* volume: button + pop-up slider (hover on desktop, tap on phones; iPhone only gets mute) */
const volg = $('#vw2'),
    vol = $('#vol');
if (iOS) $('#vpop').hidden = true;
const setVol = () => {
    icon($('#mute'), v.muted || v.volume === 0 ? 'volume-x' : 'volume-2');
    const val = v.muted ? 0 : Math.round(v.volume * 100);
    vol.value = val;
    vol.style.setProperty('--f', val / 100);
    $('#volp').textContent = val + '%';
};
let volDrag = false; // the slider stays open while you hover it, drag it, and for a moment after you leave
const openVol = () => {
    clearTimeout(vt);
    volg.classList.add('open');
};
let dragAt = 0;
const closeVol = (ms) => {
    clearTimeout(vt);
    vt = setTimeout(() => {
        if (!volDrag || Date.now() - dragAt > 15000) {
            volDrag = false;
            volg.classList.remove('open');
        }
    }, ms);
};
volg.addEventListener('mouseenter', openVol);
volg.addEventListener('mouseleave', () => closeVol(900));
const endDrag = () => {
    if (!volDrag) return;
    volDrag = false;
    vol.blur();
    closeVol(1500);
}; // touch drags end with pointercancel/touchend, not always pointerup
vol.addEventListener('pointerdown', () => {
    volDrag = true;
    dragAt = Date.now();
    openVol();
});
['pointerup', 'pointercancel', 'mouseup', 'touchend', 'touchcancel'].forEach((t) => addEventListener(t, endDrag, true));
document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#vw2')) volg.classList.remove('open');
});
try {
    v.volume = get('vvol', 100) / 100;
} catch (e) {}
vol.oninput = () => {
    v.volume = vol.value / 100;
    v.muted = +vol.value === 0;
    store('vvol', vol.value);
    setVol();
    openVol();
    if (touch) closeVol(3500);
};
$('#mute').onclick = () => {
    v.muted = !v.muted;
    if (!v.muted && v.volume === 0) v.volume = 0.5;
    if (!iOS) {
        openVol();
        closeVol(touch ? 3500 : 2500);
    }
};
v.onvolumechange = setVol;
setVol();

/* clicks like other sites. MOUSE: click = play / pause, double click = fullscreen (the 2nd click undoes the 1st pause / play).
   TOUCH: tap = show / hide the controls in fullscreen (play / pause when not fullscreen), double tap on the sides = -10 s / +10 s (pplus.js), double tap in the middle = play / pause. */
const uiBusy = () => !pset.hidden || !!stage.querySelector('.qpanel:not([hidden]),.ppanel:not([hidden]),#segp:not([hidden])');
function poke(ms = 2000) {
    // show the controls; while the video plays (fullscreen) they go away again after $ms, unless a panel is open or a finger is on them
    stage.classList.remove('hide');
    clearTimeout(hideT);
    const b = $('#bar');
    if (b) stage.style.setProperty('--barh', b.offsetHeight + 24 + 'px'); // (the subtitles are lifted by this much while the controls are up)
    hideT = setTimeout(
        () => !v.paused && stage.classList.contains('fs') && !volg.classList.contains('open') && !uiBusy() && stage.classList.add('hide'),
        ms,
    );
}
stage.addEventListener('pointermove', (e) => e.pointerType !== 'touch' && stage.classList.contains('fs') && poke()); // (a finger always moves a little during a tap: that must not bring the controls back)
const UI_TOUCH = 'button,input,select,textarea,a,label,#seekw,#tip,#pset,.ppanel,.qpanel,.hmodal,.sw,#segp,#segskip';
['pointerdown', 'input', 'touchend'].forEach((t) =>
    $('#ui').addEventListener(t, () => stage.classList.contains('fs') && !stage.classList.contains('hide') && poke(3500)),
); // using a control keeps the controls up
$('#ui').addEventListener(
    'touchstart',
    () => {
        ptT = Date.now();
    },
    { capture: true, passive: true },
);
$('#ui').addEventListener('click', (e) => {
    // a tap on the EMPTY part of the control panel hides it like a tap anywhere else on the screen
    if (!stage.classList.contains('fs') || e.target.closest(UI_TOUCH) || (pty !== 'touch' && Date.now() - ptT > 900)) return;
    if (!stage.classList.contains('hide')) {
        clearTimeout(hideT);
        stage.classList.add('hide');
    }
});
const flash = (side, t) => {
    const f = $('#flash');
    f.className = '';
    f.textContent = t;
    void f.offsetWidth;
    f.className = 'show ' + (side < 0 ? 'l' : 'r');
    clearTimeout(flT);
    flT = setTimeout(() => (f.className = ''), 600);
}; // (restarted from nothing: the previous label can never flash for a frame)
let pty = 'mouse',
    ptT = 0,
    fsTap = null;
v.addEventListener(
    'pointerdown',
    (e) => {
        pty = e.pointerType || 'mouse';
    },
    true,
);
v.addEventListener(
    'touchstart',
    () => {
        ptT = Date.now();
    },
    { capture: true, passive: true },
);
v.onclick = (e) => {
    if (Date.now() - (window.vSwipeAt || 0) < 450) return; // (the end of a swipe is not a tap)
    const rc = v.getBoundingClientRect(),
        x = (e.clientX - rc.left) / (rc.width || 1),
        side = x < ZL ? -1 : x > ZR ? 1 : 0,
        n = Date.now(); // (offsetX is unreliable on touch screens: a tap could count as the wrong side)
    if (pty !== 'touch' && n - ptT > 900) {
        // mouse / pen (a click right after a touch event counts as a tap, whatever the browser calls the pointer)
        clearTimeout(tt);
        if (n - lc < 300) {
            lc = 0;
            pp();
            toggleFS();
            return;
        }
        lc = n;
        pp();
        return;
    }
    if (n - lt < 300) {
        // second tap: sides = -10 s / +10 s, the middle = play / pause
        lt = 0;
        clearTimeout(tt);
        if (fsTap !== null) {
            if (fsTap) stage.classList.add('hide');
            else poke(3500);
            fsTap = null;
        } // the controls go back to how they were before the first tap
        if (side === 0) pp();
        else {
            skip(side * 10);
            flash(side, side < 0 ? '−10s' : '+10s');
        }
        return;
    }
    lt = n;
    ls = side;
    clearTimeout(tt);
    fsTap = null;
    if (stage.classList.contains('fs')) {
        // fullscreen: the first tap shows / hides the controls AT ONCE (a quick second tap undoes that and seeks / pauses instead)
        fsTap = stage.classList.contains('hide');
        if (fsTap) poke(3500);
        else {
            clearTimeout(hideT);
            stage.classList.add('hide');
        }
    } else tt = setTimeout(pp, 300);
};

/* ---------- fullscreen: Chrome/Android/desktop/iPad use the real Fullscreen API; iPhone has none for a page, so it gets the in-page full screen (YOUR player with its own controls, never the system player) ---------- */
const rfs = stage.requestFullscreen || stage.webkitRequestFullscreen,
    fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
function enterFS() {
    stage.classList.add('fs');
    document.documentElement.classList.add('fsb');
    icon($('#fs'), 'minimize'); // fsb = the page behind stops scrolling
    try {
        rfs?.call(stage)?.catch?.(() => {});
    } catch (e) {}
}
function exitFS() {
    stage.classList.remove('fs');
    document.documentElement.classList.remove('fsb');
    icon($('#fs'), 'maximize');
    if (fsEl())
        try {
            (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        } catch (e) {}
}
const toggleFS = () => (stage.classList.contains('fs') ? exitFS() : enterFS());
$('#fs').onclick = toggleFS;
['fullscreenchange', 'webkitfullscreenchange'].forEach((t) =>
    document.addEventListener(t, () => {
        if (!fsEl()) exitFS();
    }),
);
KeySheet.install({
    title: 'Video shortcuts',
    sections: () => [
        {
            h: 'Player',
            rows: [
                ['Space / K', 'Play / pause'],
                ['←  /  →', 'Back / forward 5 s'],
                ['J / L', 'Back / forward 10 s'],
                ['↑ / ↓', 'Volume'],
                ['M', 'Mute'],
                ['F', 'Fullscreen'],
                ['T', 'Large player'],
                ['N / P', 'Next / previous video'],
                ['C', 'Subtitles on / off'],
                ['A', 'A–B loop: set A, set B, stop'],
                ['B', 'Bookmark this moment'],
                ['0 – 9', 'Jump to 0 % … 90 %'],
                ['< / >', 'Slower / faster'],
                ['Esc', 'Close the player'],
            ],
        },
        {
            h: 'Search (type these in the search box)',
            rows: [
                ['tag:anime', 'Has this tag (-tag:x = does not)'],
                ['size:>1gb', 'Bigger / smaller: size:<500mb  size:1gb..4gb'],
                ['dur:>20m', 'Longer / shorter: dur:<1h30m  dur:10m..45m'],
                ['res:1080', 'Resolution: res:4k  res:>=720  res:sd'],
                ['ext:mkv', 'File type; codec:hevc  audio:aac'],
                ['fav:', 'Favourites only (fav:no = the others)'],
                ['in:folder', 'A word of the folder / path'],
                ['"two words"', 'Exact phrase;  -word  leaves a word out'],
            ],
        },
        {
            h: 'Library',
            rows: [
                ['/', 'Search'],
                ['?', 'This list'],
                ['S', 'Select several (inside Edit mode)'],
                ['Esc', 'Leave Edit / Select, close a dialog'],
            ],
        },
        {
            h: 'Anywhere in the hub',
            rows: [
                ['Alt+1', 'Video'],
                ['Alt+2', 'Manga'],
                ['Alt+3', 'Recycle bin'],
                ['Alt+0', 'Hub home'],
                ['Alt+,', 'Settings'],
            ],
        },
    ],
});
const KEYS =
    'Space/K play · ←/→ 5s · J/L 10s · ↑/↓ volume · M mute · F fullscreen · N/P next/prev · C subtitles · A loop · B bookmark · T large player · 0-9 jump · < > speed';
const modalOpen = () => !!document.querySelector('.hmodal:not([hidden]), .bp:not([hidden]), .hubmenu:not([hidden])');
const keysOff = () => $('#player').hidden || modalOpen();
addEventListener('keydown', (e) => {
    // the library (player closed): / search · S select · Esc leaves select mode · Ctrl+A ticks everything
    if (!$('#player').hidden || modalOpen() || e.altKey || e.isComposing) return;
    const el = document.activeElement,
        typing = /INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable;
    if (e.key === 'Escape' && selOn && !typing) {
        e.preventDefault();
        setSel(false);
        return;
    }
    if (typing) {
        if (e.key === 'Escape' && el.id === 'q') {
            el.blur();
            sug.hidden = true;
        }
        return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && selOn) {
        e.preventDefault();
        selectAll();
        return;
    }
    if (e.ctrlKey || e.metaKey) return;
    if (e.key === '/') {
        e.preventDefault();
        $('#q').focus();
        $('#q').select();
    } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (tEdit) setSel(!selOn);
    } // (Select only exists inside edit mode)
});
addEventListener('keydown', (e) => {
    if (keysOff() || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return; // Ctrl+F / Ctrl+P / Ctrl+N belong to the browser
    const el = document.activeElement;
    if (/INPUT|TEXTAREA|SELECT/.test(el.tagName) && el.type !== 'range') return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.shiftKey && k === 'l') {
        e.preventDefault();
        setLock(true);
        return;
    } // Shift+L = lock the controls
    if (k === ' ' || k === 'k') {
        e.preventDefault();
        pp();
    } else if (k === 'ArrowLeft' || k === 'ArrowRight') {
        e.preventDefault();
        skip(k === 'ArrowLeft' ? -5 : 5);
    } // preventDefault: a focused slider must not ALSO move on its own
    else if (k === 'j' || k === 'l') {
        skip(k === 'j' ? -10 : 10);
        flash(k === 'j' ? -1 : 1, k === 'j' ? '−10s' : '+10s');
    } else if (k === 'f') toggleFS();
    else if (k === 'n') next();
    else if (k === 'p') prev();
    else if (k === 'm') v.muted = !v.muted;
    else if (k === 'Home') v.currentTime = 0;
    else if (/^[0-9]$/.test(k) && v.duration > 0) v.currentTime = (v.duration * k) / 10;
    else if (k === '>' || k === '<') stepSpeed(k === '>' ? 1 : -1);
    else if (k === 'c' && SUBS.length) ccCycle();
    else if (k === 't' && $('#wide').offsetParent) $('#wide').click();
    else if (k === 'a') abStep();
    else if (k === '?') KeySheet.open();
    else if (k === 'ArrowUp' || k === 'ArrowDown') {
        e.preventDefault();
        v.volume = Math.max(0, Math.min(1, v.volume + (k === 'ArrowUp' ? 0.05 : -0.05)));
        if (k === 'ArrowUp') v.muted = false;
        store('vvol', Math.round(v.volume * 100));
    } else if (k === 'Escape' && !pset.hidden) psetOpen(false);
    else if (k === 'Escape' && !fsEl()) stage.classList.contains('fs') ? exitFS() : $('#close').click();
});
addEventListener('keyup', (e) => {
    if (e.key === ' ' && !keysOff() && document.activeElement.tagName === 'BUTTON') e.preventDefault();
}); // Space on a focused button must not click it a second time
