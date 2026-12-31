/* ---------- duplicate finder: same video saved twice. Only the copies you did not choose go to the recycle bin, and only when you press the button of that group. ---------- */
const dupm = $('#dupmodal');
let dupGroups = [];
const dupBest = (g) => [...g].sort((a, b) => b.fav - a.fav || b.tags - a.tags || a.dir.length - b.dir.length || a.id - b.id)[0].id; // suggestion: favourite, then most tags of your own, then the shallower folder
function dupPaint(msg) {
    const sub = $('#dupsub'),
        n = dupGroups.length;
    sub.textContent =
        msg ||
        (n
            ? n +
              ' group' +
              (n === 1 ? '' : 's') +
              ' of identical files (same size, same start and end). Choose the copy to keep: its tags and favourite get the other copies’ too, the others go to the recycle bin.'
            : 'No duplicates found.');
    $('#duplist').innerHTML = dupGroups
        .map((g, gi) => {
            const best = dupBest(g);
            return `<section class="dgrp" data-g="${gi}"><div class="dcards">${g.map((v) => `<label class="dcard"><input type="radio" name="dg${gi}" value="${v.id}"${v.id === best ? ' checked' : ''}><span class="dkeep">Keep</span><img src="${v.thumb}" loading="lazy" alt=""><b>${esc(v.file)}</b><small>${mb(v.size)}${v.h ? ' · ' + v.w + '×' + v.h : ''}${v.dur ? ' · ' + fmt(v.dur) : ''}${v.vc ? ' · ' + esc(v.vc.toUpperCase()) : ''}</small><small>${v.dir ? '📁 ' + esc(v.dir) : '📁 (main folder)'}${v.fav ? ' · ♥' : ''}${v.tags ? ' · ' + v.tags + ' tag' + (v.tags === 1 ? '' : 's') : ''}</small></label>`).join('')}</div><button type="button" class="dgo primary">Keep the chosen copy, recycle the other ${g.length - 1}</button></section>`;
        })
        .join('');
}
async function openDupes() {
    dupm.hidden = false;
    $('#duperr').textContent = '';
    $('#duplist').innerHTML = '';
    $('#dupsub').textContent = 'Looking for identical files…';
    let d,
        tries = 0;
    do {
        try {
            d = await (await fetch('api.php?a=dupes')).json();
        } catch (e) {
            $('#duperr').textContent = 'Network error - is the server running?';
            return;
        }
        if (d.left > 0) $('#dupsub').textContent = 'Comparing files… ' + d.left + ' left';
    } while (d.left > 0 && ++tries < 200);
    dupGroups = d.groups || [];
    dupPaint(dupGroups.length ? '' : '');
}
$('#duplist').addEventListener('click', async (e) => {
    const b = e.target.closest('.dgo');
    if (!b || b.disabled) return;
    const gi = +b.closest('.dgrp').dataset.g,
        g = dupGroups[gi];
    if (!g) return;
    const keep = +b.closest('.dgrp').querySelector('input:checked').value,
        drop = g.filter((v) => v.id !== keep).map((v) => v.id);
    b.disabled = true;
    $('#duperr').textContent = '';
    const post = (a, o) =>
        fetch('api.php?a=' + a, { method: 'POST', body: new URLSearchParams(o) })
            .then((r) => r.json())
            .catch(() => ({ error: 'Network error' }));
    let r = await post('dupmerge', { keep, drop: drop.join(',') });
    if (r.error) {
        $('#duperr').textContent = r.error;
        b.disabled = false;
        return;
    }
    for (const id of drop) {
        r = await post('delete', { id });
        if (r.error) {
            $('#duperr').textContent = 'Could not move one copy: ' + r.error;
            b.disabled = false;
            return;
        }
    }
    dupGroups.splice(gi, 1);
    dupPaint();
    toast(
        'Kept “' +
            g.find((v) => v.id === keep).file +
            '”, ' +
            drop.length +
            ' cop' +
            (drop.length === 1 ? 'y' : 'ies') +
            ' in the recycle bin',
    );
    dropTagCache();
    load(true, order.length || PER);
});
const closeDupes = () => {
    dupm.hidden = true;
};
$('#dupclose').onclick = closeDupes;
dupm.onclick = (e) => {
    if (e.target === dupm) closeDupes();
};
dupm.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closeDupes();
});

/* ---------- watch time for the hub dashboard: the seconds you really watched (not paused, not skipped) are sent in small packages ---------- */
let wAcc = 0,
    wLast = 0,
    wId = 0,
    wNew = 1;
function wFlush(beacon) {
    if (wAcc < 1 || !wId) return;
    const body = new URLSearchParams({ id: wId, s: Math.min(600, Math.round(wAcc)), n: wNew });
    wAcc = 0;
    wNew = 0;
    try {
        if (beacon && navigator.sendBeacon) navigator.sendBeacon('api.php?a=watch', body);
        else fetch('api.php?a=watch', { method: 'POST', body, keepalive: true }).catch(() => {});
    } catch (e) {}
}
v.addEventListener('timeupdate', () => {
    if (!cur) return;
    const t = v.currentTime;
    if (wId !== cur.id) {
        wFlush();
        wId = cur.id;
        wNew = 1;
        wAcc = 0;
        wLast = t;
    }
    const d = t - wLast;
    wLast = t;
    if (!v.paused && d > 0 && d < 3) {
        wAcc += d;
        if (wAcc >= 30) wFlush();
    } // (a seek is a big jump: it counts as nothing)
});
v.addEventListener('seeking', () => {
    wLast = v.currentTime;
});
v.addEventListener('pause', () => wFlush());
v.addEventListener('ended', () => wFlush());
v.addEventListener('emptied', () => {
    wFlush();
    wId = 0;
}); // the player was closed or another video was loaded: the next one is a new play
addEventListener('pagehide', () => wFlush(true));

/* ---------- bookmarks overview: every bookmark of every video in one list (Shared/js/marksview.js) ---------- */
const BMV = MarksView.create({
    title: 'Bookmarks',
    empty: 'No bookmarks yet. Press B while a video plays (or the bookmark button) to keep a spot with a note.',
    load: () => fetch('api.php?a=allmarks').then((r) => r.json()),
    shape: (it) => ({ title: it.name, sub: it.dir, thumb: it.thumb, marks: it.marks.map((x) => ({ i: x.i, label: fmt(x.t), note: x.n })) }),
    open: (it, m) => {
        const x = it.marks.find((k) => k.i === m.i);
        ctx = $('#player').hidden ? 'list' : 'rel';
        openPlayer(it.id, $('#player').hidden ? 'push' : 'replace', true, x ? x.t : 0);
    },
    remove: async (it, m) => {
        const r = await tagPost({ a: 'marks', op: 'delete', id: it.id, i: m.i });
        if (r.error) toast('⚠ ' + r.error);
        return !r.error;
    },
});
$('#vbm').onclick = () => BMV.open();
if (/[?&]bookmarks=1/.test(location.search)) setTimeout(() => BMV.open(), 300);

/* ---------- smart collections: saved searches as chips (Shared/js/collections.js) ---------- */
const COL = Collections.create({
    section: 'video',
    host: $('#cols'),
    state: () => ({
        q: S.q.trim(),
        tags: [...S.tags],
        view: S.view,
        status: S.status,
        sort: S.sort,
        minlen: S.minlen,
        minh: S.minh,
        cant: S.cant,
    }),
    active: () => !!(S.q.trim() || S.tags.size || S.view !== 'all' || S.status || S.minlen || S.minh || S.cant),
    apply: (st) => {
        S.q = st.q || '';
        S.tags = new Set(st.tags || []);
        S.view = st.view || 'all';
        S.status = st.status || '';
        if (st.sort != null) S.sort = st.sort;
        S.minlen = st.minlen || 0;
        S.minh = st.minh || 0;
        S.cant = !!st.cant;
        $('#q').value = S.q;
        $('#vlen').value = S.minlen;
        $('#vres').value = S.minh;
        $('#vcant').classList.toggle('on', S.cant);
        sug.hidden = true;
        paintViews();
        renderTags();
        scrollTo(0, 0);
        load(true);
    },
});

window.Hub?.menu([
    { icon: 'bookmark', label: 'Bookmarks', hint: 'all your notes', run: () => BMV.open() },
    ...(window.HubAU && HubAU.acct && HubAU.acct.role && HubAU.acct.role !== 'owner'
        ? []
        : [{ icon: 'copy', label: 'Find duplicates', hint: 'same video saved twice', run: openDupes }]), // merging deletes: owner only
    {
        icon: 'info',
        label: 'Video info check',
        hint: 'length + resolution reading',
        run: async () => {
            // why some videos have no length / resolution
            try {
                const d = await (await fetch('api.php?a=probestat')).json();
                if (!d.ffprobe) {
                    toast('ffprobe was not found: install ffmpeg (C:\\ffmpeg\\bin) or set the path in Video/config.php');
                    return;
                }
                let m = d.ok + ' read · ' + d.todo + ' waiting · ' + d.failed + ' could not be read.';
                if (d.failed) {
                    m +=
                        ' Example: ' +
                        d.sample.file +
                        (d.sample.exists
                            ? d.sample.readable_now
                                ? ' (readable now: trying again)'
                                : ' - ffprobe says: ' + (d.sample.output || 'nothing')
                            : ' (file is missing)');
                    fetch('api.php?a=probestat&retry=1').catch(() => {});
                    probeLoop();
                } else if (d.todo) probeLoop();
                toast(m);
            } catch (e) {
                toast('Could not ask the server.');
            }
        },
    },
    { icon: 'check', label: 'Select videos', hint: 'S', run: () => setSel(true) },
    { icon: 'pencil', label: 'Edit mode', hint: 'videos · tags · folders', run: () => setTagEdit(true) },
    {
        icon: 'search',
        label: 'Search',
        hint: '/',
        run: () => {
            $('#q').focus();
        },
    },
    { icon: 'keyboard', label: 'Keyboard shortcuts', hint: '?', run: () => KeySheet.open() },
]);

/* ---------- chip rows (tags, Categories, Characters, tabs): mouse wheel + drag scroll on desktop (touch scrolls natively) ---------- */
let dragRow = null,
    dragX = null,
    dsl = 0;
const rowOf = (e) => e.target.closest && e.target.closest('.chips,.frow,#views,#fstat');
['#tags', '#facets', '#views', '#fstat'].forEach((sel) => {
    // listeners sit on the fixed containers, because the rows inside are re-created on every render
    const el = $(sel);
    el.addEventListener(
        'wheel',
        (e) => {
            const r = rowOf(e);
            if (r && r.scrollWidth > r.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                r.scrollLeft += e.deltaY;
                e.preventDefault();
            }
        },
        { passive: false },
    );
    el.addEventListener('pointerdown', (e) => {
        const r = rowOf(e);
        moved = 0;
        if (r && e.pointerType === 'mouse' && e.button === 0) {
            dragRow = r;
            dragX = e.clientX;
            dsl = r.scrollLeft;
        }
    });
});
addEventListener('pointermove', (e) => {
    if (!dragRow) return;
    moved = Math.max(moved, Math.abs(e.clientX - dragX));
    dragRow.scrollLeft = dsl - (e.clientX - dragX);
});
['pointerup', 'pointercancel'].forEach((t) =>
    addEventListener(t, () => {
        dragRow = null;
    }),
);
document.addEventListener(
    'click',
    (e) => {
        if (moved > 5 && rowOf(e)) {
            moved = 0;
            e.stopPropagation();
            e.preventDefault();
        }
    },
    true,
); // a drag is not a click on a chip

const noPrev = () => window.HubLoad && !HubLoad.cfg().vprev; // Settings > Loading: the preview downloads the WHOLE video, off on slow lines
