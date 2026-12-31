/* ---------- positions are shared through the server (storage/vstate.json): every device continues where another one stopped.
   localStorage stays as the cache, so everything still works while the server is unreachable; the next sync catches up. ---------- */
let posBusy = false,
    posAgain = false,
    posPushT = 0,
    lastPush = 0;
const posDel = () => {
    try {
        return JSON.parse(get('vposdel', '{}')) || {};
    } catch (e) {
        return {};
    }
};
function posItems(last) {
    // what changed on this device since the last successful sync (the first sync sends everything)
    const items = [];
    let L = [];
    try {
        L = JSON.parse(get('vposidx', '[]'));
    } catch (e) {}
    for (const id of L) {
        const o = readPos(id);
        if (o && o.t > 1) {
            if (!o.u) o.u = 1;
            if (o.u > last) items.push({ id, t: o.t, d: o.d || 0, u: o.u });
        }
    }
    const del = posDel();
    for (const id in del) if (del[id] > last) items.push({ id: +id, x: 1, u: del[id] });
    return items;
}
function pushPos(force) {
    // while playing at most every 15 s; pause / close / forgetting send right away
    if (force || Date.now() - lastPush > 15000) {
        clearTimeout(posPushT);
        posPushT = 0;
        syncPos();
    } else if (!posPushT)
        posPushT = setTimeout(
            () => {
                posPushT = 0;
                syncPos();
            },
            15000 - (Date.now() - lastPush),
        );
}
async function syncPos() {
    if (posBusy) {
        posAgain = true;
        return;
    }
    posBusy = true;
    lastPush = Date.now();
    try {
        const last = +get('vpossync', 0),
            t0 = Date.now(),
            del = posDel();
        const r = await fetch('api.php?a=possync', {
                method: 'POST',
                body: JSON.stringify({ now: t0, items: posItems(last) }),
                headers: { 'Content-Type': 'text/plain' },
                keepalive: true,
            }),
            d = await r.json();
        if (!d || !d.pos) throw 0;
        const t1 = Date.now();
        let changed = false;
        for (const id in d.pos) {
            // take over what another device saved later than ours (a = age in ms: converted to this clock)
            const e = d.pos[id],
                su = t1 - e.a,
                o = readPos(+id),
                lu = o ? o.u || 1 : 0;
            if (su <= lu + 2000) continue;
            if (e.x) {
                if (o) {
                    localStorage.removeItem(posKey(+id));
                    changed = true;
                }
            } else {
                store(posKey(+id), JSON.stringify({ t: e.t, d: e.d, f: e.f, u: su }));
                changed = true;
            }
        }
        let L = [];
        try {
            L = JSON.parse(get('vposidx', '[]'));
        } catch (e) {}
        const ids = new Set(L);
        for (const id in d.pos) if (!d.pos[id].x) ids.add(+id);
        for (const id of [...ids]) {
            const o = readPos(id);
            if (!d.pos[id] && o && (o.u || 1) <= last) {
                localStorage.removeItem(posKey(id));
                ids.delete(id);
                changed = true;
            }
        } // the server no longer has it (video deleted): drop our copy
        const L2 = [...ids].filter((id) => readPos(id)).sort((a, b) => (readPos(b).u || 0) - (readPos(a).u || 0));
        L2.slice(POSMAX).forEach((x) => localStorage.removeItem(posKey(x)));
        store('vposidx', JSON.stringify(L2.slice(0, POSMAX)));
        for (const id in del) if (del[id] <= t0) delete del[id];
        store('vposdel', JSON.stringify(del));
        store('vpossync', t0);
        if (changed) {
            document.querySelectorAll('.card[data-id]').forEach((c) => paintProg(+c.dataset.id));
            if (S.view === 'resume') load(true, order.length || PER);
        }
    } catch (e) {
    } finally {
        posBusy = false;
        if (posAgain) {
            posAgain = false;
            setTimeout(syncPos, 500);
        }
    } // offline: nothing is lost, the next sync sends it
}
addEventListener('pagehide', () => {
    try {
        savePos();
        if (navigator.sendBeacon)
            navigator.sendBeacon('api.php?a=possync', JSON.stringify({ now: Date.now(), items: posItems(+get('vpossync', 0)) }));
    } catch (e) {}
}); // closing the tab / app: the last position still gets out

/* The control bar is always painted from the video element's REAL state, in one place.
   (Changing src / load() cancels the browser's queued "pause" event, which is why the icon and the
   timeline used to stay stuck on the previous video.) */
const ppIcon = () => icon($('#pp'), v.paused ? 'play' : 'pause');
function paintTime(force) {
    const d = v.duration,
        ok = isFinite(d) && d > 0;
    $('#td').textContent = ok ? fmt(d) : '0:00';
    if (dragging && !force) return;
    $('#tc').textContent = fmt(ok ? v.currentTime : 0);
    $('#seek').value = ok ? (v.currentTime / d) * 1000 : 0;
}
function paintBuf() {
    // how far the video is downloaded (thin line under the seek bar)
    const b = v.buffered,
        d = v.duration,
        t = v.currentTime;
    let f = 0;
    if (b.length && d > 0) for (let i = 0; i < b.length; i++) if (b.start(i) <= t + 0.5 && b.end(i) >= t) f = b.end(i) / d;
    $('#seekw').style.setProperty('--buf', Math.min(1, f));
}
function resetUI() {
    abClear(false);
    dragging = false;
    lastUI = 0;
    paintTime(true);
    ppIcon(); // a new video never inherits the loop
    $('#seekw').style.setProperty('--buf', 0);
    $('#flash').className = '';
}

/* ---------- subtitles: "Name.srt" / "Name.en.vtt" next to the video (server converts SRT -> WebVTT) ---------- */
let SUBS = [],
    subI = -1,
    subTok = 0;
async function loadSubs(id, pick) {
    // pick = the number of a subtitle to switch on (the one that was just added)
    const tok = ++subTok;
    v.querySelectorAll('track').forEach((t) => t.remove());
    SUBS = [];
    subI = -1;
    let d;
    try {
        d = await (await fetch('api.php?a=subs&id=' + id)).json();
    } catch (e) {
        d = null;
    }
    if (tok !== subTok || !cur || cur.id !== id) return;
    SUBS = d?.subs || [];
    SUBS.forEach((x) => {
        const t = document.createElement('track');
        t.kind = 'subtitles';
        t.label = x.label;
        t.src = 'api.php?a=sub&id=' + id + '&n=' + x.n;
        v.appendChild(t);
        t.track.mode = 'disabled';
    });
    $('#ccsel').innerHTML =
        '<option value="-1">' +
        (SUBS.length ? 'Off' : 'None yet') +
        '</option>' +
        SUBS.map((x, k) => `<option value="${k}">${esc(x.label)}</option>`).join('');
    $('#ccrow').hidden = false;
    if (pick != null && SUBS.length)
        setSub(
            Math.max(
                0,
                SUBS.findIndex((x) => x.n === pick),
            ),
        );
    else if (SUBS.length && get('vcc', '0') === '1') setSub(0); // once you switch them on they stay on for the next videos
}
async function addSubs(files) {
    // from the + Add button or dropped on the video
    const id = cur && cur.id;
    if (!id) return;
    let last = null,
        bad = '';
    for (const f of files) {
        if (!/\.(srt|vtt|ass|ssa)$/i.test(f.name)) {
            bad = 'Only .srt, .vtt, .ass and .ssa files.';
            continue;
        }
        const fd = new FormData();
        fd.append('id', id);
        fd.append('file', f);
        try {
            const d = await (await fetch('api.php?a=subup', { method: 'POST', body: fd })).json();
            if (d.ok) last = d.n;
            else bad = d.error || 'Could not add it.';
        } catch (e) {
            bad = 'No connection.';
        }
    }
    if (bad) toast(bad);
    if (last != null) {
        await loadSubs(id, last);
        toast('Subtitles added: ' + (SUBS[subI]?.label || ''));
    }
}
$('#ccadd').onclick = () => $('#ccfile').click();
$('#ccdel').onclick = async () => {
    // delete the subtitle that is on (only one added from the player)
    const x = SUBS[subI],
        id = cur && cur.id;
    if (!x || !x.del || !id) return;
    if (
        !(await ask({
            title: 'Delete this subtitle?',
            text: '“' + x.label + '” is removed from the disk. The video is not touched.',
            yes: 'Delete',
        }))
    )
        return;
    const fd = new FormData();
    fd.append('id', id);
    fd.append('n', x.n);
    try {
        const d = await (await fetch('api.php?a=subdel', { method: 'POST', body: fd })).json();
        if (d.error) {
            toast(d.error);
            return;
        }
    } catch (e) {
        toast('No connection.');
        return;
    }
    await loadSubs(id);
    toast('Subtitle deleted');
};
$('#ccfile').onchange = (e) => {
    const fs = [...e.target.files];
    e.target.value = '';
    if (fs.length) addSubs(fs);
};
{
    const st = $('#stage'),
        isF = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    st.addEventListener('dragover', (e) => {
        if (isF(e)) e.preventDefault();
    });
    st.addEventListener('drop', (e) => {
        if (!isF(e)) return;
        e.preventDefault();
        addSubs([...e.dataTransfer.files]);
    });
}
function setSub(i) {
    // -1 = off
    subI = i;
    [...v.textTracks].forEach((t, k) => (t.mode = k === i ? 'showing' : 'disabled'));
    $('#ccsel').value = i;
    $('#ccdel').hidden = !(i >= 0 && SUBS[i] && SUBS[i].del);
    store('vcc', i >= 0 ? 1 : 0);
}
$('#ccsel').onchange = (e) => {
    setSub(+e.target.value);
    if (window.VIsland) VIsland.notify(subI >= 0 ? 'Subtitles: ' + SUBS[subI].label : 'Subtitles off');
};
const ccCycle = () => {
    if (!SUBS.length) {
        toast('No subtitles yet: use + Add in the player settings.');
        return;
    }
    setSub(subI + 1 >= SUBS.length ? -1 : subI + 1);
    toast(subI >= 0 ? 'Subtitles: ' + SUBS[subI].label : 'Subtitles off');
};
