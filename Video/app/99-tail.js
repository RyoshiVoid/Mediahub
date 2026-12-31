/* ---------- thumbnail preview: hover (desktop) or press-and-hold (phone) = a quick run through the SCENES of the video ----------
   It is the same picture the seek bar uses (sprite.php: one small frame every few seconds, made once by ffmpeg, then cached), so nothing of the video is
   downloaded. About a dozen scenes show one after the other; move the pointer across the thumbnail to jump to the scene under it. */
let hv = null,
    hvT,
    hvAt = 0,
    hot = null;
const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
const SCN = new Map(); // video id -> {st: 'loading' | 'ready' | 'none', d: sprite numbers, p: promise}
function sceneGet(id) {
    let o = SCN.get(id);
    if (o) return o.p;
    o = { st: 'loading' };
    SCN.set(id, o);
    if (SCN.size > 80) SCN.delete(SCN.keys().next().value);
    o.p = (async () => {
        let wasBusy = false;
        for (let t = 0; t < 20; t++) {
            let d = null;
            try {
                d = await (await fetch('sprite.php?id=' + id)).json();
            } catch (e) {}
            if (!d) break;
            if (d.busy) {
                wasBusy = true;
                await new Promise((r) => setTimeout(r, Math.min(3000, 500 + t * 200)));
                continue;
            }
            if (!d.ok) break;
            const ok = await new Promise((r) => {
                const im = new Image();
                im.onload = () => r(true);
                im.onerror = () => r(false);
                im.src = d.url;
            });
            if (ok) {
                o.st = 'ready';
                o.d = d;
                return o;
            }
            break;
        }
        o.st = 'none';
        if (wasBusy && SCN.get(id) === o) SCN.delete(id); // busy for too long: let a later hover ask again
        return o;
    })();
    return o.p;
}
function stopPrev() {
    clearTimeout(hvT);
    if (!hv) return;
    clearInterval(hv.iv);
    clearTimeout(hv.vt);
    if (hv.vid) {
        hv.vid.pause();
        hv.vid.removeAttribute('src');
        hv.vid.load();
        hv.vid.remove();
    }
    hv.pane?.remove();
    hv.bar?.remove();
    hv.el.classList.remove('pv', 'scwait');
    hv = null;
}
function startPrev(th) {
    const id = +th.parentElement.dataset.id;
    if (!V[id]) return;
    const h = (hv = { el: th, id, iv: 0, idle: 0, pane: null, bar: null, move: null });
    hvAt = Date.now();
    th.classList.add('scwait');
    h.vt = setTimeout(() => {
        // still there: play the video itself, muted
        const x = V[id];
        if (hv !== h || cantPlay(x)) return;
        const m = (h.vid = document.createElement('video'));
        m.className = 'pvvid';
        m.muted = true;
        m.loop = true;
        m.playsInline = true;
        fullOf(id).then((f) => {
            if (hv === h && f) {
                m.src = srcOf(f);
                m.play().catch(() => {});
            }
        });
        m.onloadedmetadata = () => {
            if (m.duration > 30) m.currentTime = m.duration * 0.1;
        };
        m.onplaying = () => {
            clearInterval(h.iv);
            h.move = null;
            h.bar?.remove();
            th.classList.remove('scwait');
            m.classList.add('on');
        };
        th.appendChild(m);
    }, 1100);
    sceneGet(id).then((o) => {
        if (hv !== h) return;
        th.classList.remove('scwait');
        if (o.st !== 'ready') return;
        const d = o.d,
            n = Math.max(1, d.n),
            W = th.clientWidth,
            H = th.clientHeight;
        if (!W || !H) return;
        const s = Math.max(W / d.tw, H / d.th),
            fw = d.tw * s,
            fh = d.th * s,
            rows = Math.ceil(n / d.cols); // the picture is scaled to COVER the thumbnail, like the still image
        const pane = document.createElement('div'),
            bar = document.createElement('div');
        pane.className = 'scn';
        bar.className = 'scbar';
        bar.innerHTML = '<i></i>';
        pane.style.backgroundImage = `url("${d.url}")`;
        pane.style.backgroundSize = `${d.cols * fw}px ${rows * fh}px`;
        th.append(pane, bar);
        h.pane = pane;
        h.bar = bar;
        th.classList.add('pv');
        const show = (i) => {
            i = Math.max(0, Math.min(n - 1, i));
            pane.style.backgroundPosition = `${-(i % d.cols) * fw - (fw - W) / 2}px ${-Math.floor(i / d.cols) * fh - (fh - H) / 2}px`;
            bar.firstChild.style.width = (n > 1 ? (i / (n - 1)) * 100 : 100) + '%';
        };
        const k = Math.min(n, 12),
            picks = Array.from({ length: k }, (_, j) => (k > 1 ? Math.round((j * (n - 1)) / (k - 1)) : 0));
        let j = 0;
        show(picks[0]);
        if (h.vid?.classList.contains('on')) {
            bar.remove();
            return;
        }
        h.iv = setInterval(() => {
            if (Date.now() < h.idle) return;
            j = (j + 1) % k;
            show(picks[j]);
        }, 650);
        h.move = (e) => {
            const r = th.getBoundingClientRect();
            h.idle = Date.now() + 1400;
            show(Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (n - 1)));
        };
    });
}
/* Scene warm-up: when you stop for a moment, the scene pictures of the first cards on screen are made in the background, one after the other, so the hover is instant
   (the server makes each one with ffmpeg, once, then keeps it). Not on phones (no hover there), not while a video is open or with "Preview on hover" off.
   Only while the page is idle and the visible thumbnails are done, so it never competes with them. localStorage key vwarm = 0 turns it off. */
let warmT = 0,
    warmBusy = false,
    warmStop = false;
const warmIdle = () =>
    new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 1000 }) : setTimeout(r, 200)));
function warmThumbsBusy() {
    for (const c of grid.querySelectorAll('.card')) {
        const r = c.getBoundingClientRect();
        if (r.bottom <= 0 || r.top >= innerHeight) continue;
        const im = c.querySelector('.th img');
        if (!im) continue;
        if (im._hs && !im._hd) return true; // HubLoad is fetching this thumbnail
        const s = im.getAttribute('src') || '';
        if (window.HubLoad && s.indexOf('data:') === 0) {
            if (im._vis && !im._hd) return true;
        } else if (s && !im.complete) return true;
        if (im.naturalWidth === 4 && im.naturalHeight === 4) return true; // busy placeholder, waiting for its retry
    }
    return false;
}
function warmScenes() {
    clearTimeout(warmT);
    if (hasTouch || noPrev() || selOn || get('vwarm', '1') === '0') return;
    if (window.HubLoad && /^(hover|off)$/.test(HubLoad.cfg().thumbs)) return; // these modes keep pictures off the wire until asked
    warmT = setTimeout(warmRun, 2500);
}
async function warmRun() {
    warmT = 0;
    if (warmBusy) {
        warmT = setTimeout(warmRun, 1200);
        return;
    }
    if (document.hidden || !$('#player').hidden || selOn) return;
    warmBusy = true;
    warmStop = false;
    const stopped = () => warmStop || document.hidden || !$('#player').hidden || selOn || hasTouch || noPrev();
    try {
        for (let w = 0; w < 40; w++) {
            if (stopped()) return;
            if (!warmThumbsBusy()) {
                await warmIdle();
                if (stopped()) return;
                if (!warmThumbsBusy()) break;
            }
            await new Promise((r) => setTimeout(r, 400));
        }
        if (stopped() || warmThumbsBusy()) return;
        const ids = [...grid.querySelectorAll('.card')]
            .filter((c) => {
                const r = c.getBoundingClientRect();
                return r.bottom > 0 && r.top < innerHeight;
            })
            .slice(0, 12)
            .map((c) => +c.dataset.id);
        for (const id of ids) {
            if (stopped()) break;
            if (SCN.has(id)) continue;
            await warmIdle();
            if (stopped()) break;
            await sceneGet(id);
            await new Promise((r) => setTimeout(r, 400));
        }
    } finally {
        warmBusy = false;
    }
}
addEventListener(
    'scroll',
    () => {
        warmStop = true;
        warmScenes();
    },
    { passive: true },
);
new MutationObserver(warmScenes).observe(grid, { childList: true });
grid.addEventListener('pointermove', (e) => {
    if (hv?.move && e.pointerType === 'mouse' && hv.el.contains(e.target)) hv.move(e);
});
if (!touch) {
    grid.addEventListener('mouseover', (e) => {
        const th = e.target.closest('.th');
        if (!th || th === hot || selOn || noPrev() || e.target.closest('.cmore')) return;
        hot = th;
        stopPrev();
        hvT = setTimeout(() => startPrev(th), 700);
    });
    grid.addEventListener('mouseout', (e) => {
        const th = e.target.closest('.th');
        if (th && !th.contains(e.relatedTarget)) {
            hot = null;
            stopPrev();
        }
    });
}
if (hasTouch) {
    // hold a thumbnail for ~0.35 s
    grid.addEventListener(
        'touchstart',
        (e) => {
            const th = e.target.closest('.th');
            if (!th || selOn || noPrev() || e.target.closest('.cmore')) return; // (no preview while ticking cards)
            lpX = e.touches[0].clientX;
            lpY = e.touches[0].clientY;
            clearTimeout(lpT);
            lpT = setTimeout(() => {
                lpFired = true;
                stopPrev();
                startPrev(th);
                navigator.vibrate?.(15);
            }, 350);
        },
        { passive: true },
    );
    grid.addEventListener(
        'touchmove',
        (e) => {
            if (Math.hypot(e.touches[0].clientX - lpX, e.touches[0].clientY - lpY) > 12) clearTimeout(lpT);
        },
        { passive: true },
    );
    ['touchend', 'touchcancel'].forEach((t) =>
        grid.addEventListener(t, () => {
            clearTimeout(lpT);
            setTimeout(() => (lpFired = false), 500);
        }),
    ); // (iOS sends no click after a long press)
    document.addEventListener(
        'touchstart',
        (e) => {
            if (hv && !e.target.closest('.th')) stopPrev();
        },
        { passive: true },
    );
    grid.addEventListener('contextmenu', (e) => {
        if (touch) e.preventDefault();
    });
    addEventListener('scroll', () => hv && Date.now() - hvAt > 700 && stopPrev(), { passive: true });
}

/* ---------- remember search, scroll and the open video across refreshes ---------- */
const saveState = () => {
    try {
        sessionStorage.st = JSON.stringify({ q: S.q, tags: [...S.tags], view: S.view, status: S.status, n: order.length, y: scrollY });
    } catch (e) {}
};
addEventListener('pagehide', saveState);
document.addEventListener('visibilitychange', () => document.hidden && saveState());
(async () => {
    let s = null;
    try {
        s = JSON.parse(sessionStorage.st || 'null');
    } catch (e) {}
    if (s) {
        S.q = s.q;
        $('#q').value = s.q;
        S.tags = new Set(s.tags);
        S.view = s.view || 'all';
        S.status = s.status || '';
        renderTags();
    }
    paintViews();
    loadCompat(); // (which formats this device cannot play: fills the filter)
    syncPos();
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) syncPos();
    }); // pick up what the other devices watched
    await load(true, s?.n);
    if (s) scrollTo(0, s.y);
    const id = +location.hash.slice(2);
    if (id) {
        history.replaceState({ p: 0 }, '', '#v' + id);
        openPlayer(id, 'none');
    }
})();

/* ---------- bookmarks with notes: api.php?a=marks (storage/vmarks.json). The server is the truth, so every device shows the same list.
   B adds one at the current time, the Bookmark button adds one and opens its note. Markers on the seek bar; tap a time to jump there. ---------- */
let BM = [],
    bmId = 0,
    bmTok = 0;
const bmReq = async (o, post) => {
    try {
        return await (
            await fetch(
                'api.php?a=marks' + (post ? '' : '&id=' + o.id),
                post ? { method: 'POST', body: new URLSearchParams(o) } : undefined,
            )
        ).json();
    } catch (e) {
        return { error: 'Network error' };
    }
};
function bmPaint() {
    const d = v.duration > 0 ? v.duration : 0;
    $('#bmn').textContent = BM.length ? BM.length : '';
    $('#bmp').hidden = !BM.length;
    $('#bmmarks').innerHTML = d
        ? BM.map((b) => `<i style="left:${Math.min(100, (b.t / d) * 100)}%" title="${esc(fmt(b.t) + (b.n ? ' · ' + b.n : ''))}"></i>`).join(
              '',
          )
        : '';
    const foc = document.activeElement && document.activeElement.classList.contains('bmnote') ? document.activeElement : null;
    if (foc && foc.closest('#bmlist')) return; // never rebuild the list under a note that is being typed
    $('#bmlist').innerHTML = BM.map(
        (b) =>
            `<div class="bmrow" data-i="${esc(b.i)}" data-t="${b.t}"><button class="bmgo" type="button" title="Jump to ${fmt(b.t)}">${fmt(b.t)}</button><input class="bmnote" maxlength="200" placeholder="Add a note…" value="${esc(b.n)}" aria-label="Note for ${fmt(b.t)}" autocomplete="off"><button class="bmdel" type="button" aria-label="Delete bookmark" title="Delete">×</button></div>`,
    ).join('');
}
async function bmLoad(id) {
    const tok = ++bmTok,
        r = await bmReq({ id });
    if (tok !== bmTok || id !== bmId) return;
    BM = r.marks || [];
    bmPaint();
}
function bmSync() {
    // the video changed (or the player closed): load its bookmarks. Fires on every v.src change, so openPlayer / closePlayer stay untouched.
    const id = cur ? cur.id : 0;
    if (id === bmId) return;
    bmId = id;
    bmTok++;
    BM = [];
    bmPaint();
    if (id) bmLoad(id);
}
['loadstart', 'emptied'].forEach((t) => v.addEventListener(t, bmSync));
['loadedmetadata', 'durationchange'].forEach((t) => v.addEventListener(t, bmPaint));
function bmFocus(i) {
    const el = $('#bmlist').querySelector(`[data-i="${CSS.escape(i)}"] .bmnote`);
    if (el) {
        el.scrollIntoView({ block: 'nearest' });
        el.focus();
    }
}
async function bmAdd(focus) {
    if (!cur || !(v.duration > 0)) {
        toast('Start the video first');
        return;
    }
    const t = Math.round(v.currentTime * 10) / 10,
        near = BM.find((b) => Math.abs(b.t - t) < 1);
    if (near) {
        toast('Already bookmarked at ' + fmt(near.t));
        if (focus) bmFocus(near.i);
        return;
    }
    const id = cur.id,
        r = await bmReq({ op: 'add', id, t }, true);
    if (r.error) {
        toast('⚠ ' + r.error);
        return;
    }
    if (id !== bmId) return;
    BM = r.marks || [];
    bmPaint();
    toast('Bookmarked ' + fmt(t));
    if (focus && r.i) bmFocus(r.i);
}
$('#bm').onclick = () => bmAdd(true);
$('#bmlist').onclick = async (e) => {
    const row = e.target.closest('.bmrow');
    if (!row) return;
    if (e.target.closest('.bmgo')) {
        v.currentTime = +row.dataset.t;
        return;
    }
    if (e.target.closest('.bmdel')) {
        const id = bmId,
            r = await bmReq({ op: 'delete', id, i: row.dataset.i }, true);
        if (id !== bmId) return;
        if (r.error && !r.marks) {
            toast('⚠ ' + r.error);
            return;
        }
        BM = r.marks || [];
        bmPaint();
    }
};
$('#bmlist').addEventListener('change', async (e) => {
    const row = e.target.closest('.bmrow');
    if (!row || !e.target.classList.contains('bmnote')) return;
    const id = bmId,
        r = await bmReq({ op: 'edit', id, i: row.dataset.i, n: e.target.value }, true);
    if (id !== bmId) return;
    if (r.error) toast('⚠ ' + r.error);
    if (r.marks) {
        BM = r.marks;
        const keep = document.activeElement;
        bmPaint();
        if (keep && keep.isConnected === false) {
            /* list was rebuilt */
        }
    }
});
$('#bmlist').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter' && !e.isComposing && e.target.classList.contains('bmnote')) {
        e.preventDefault();
        e.target.blur();
    }
    if (e.key === 'Escape') e.target.blur();
});
addEventListener('keydown', (e) => {
    // B = bookmark here (no note: tap the Bookmark button to add one)
    if (e.key.toLowerCase() !== 'b' || keysOff() || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !cur) return;
    const el = document.activeElement;
    if (/INPUT|TEXTAREA|SELECT/.test(el.tagName) && el.type !== 'range') return;
    e.preventDefault();
    bmAdd(false);
});
