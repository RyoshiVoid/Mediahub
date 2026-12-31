/* ---------- tags (selected ones jump to the front) ---------- */
const resRank = (t) => {
    const s = String(t).toLowerCase();
    if (s === '4k') return 2161;
    if (s === 'sd') return 1;
    const m = /^(\d{3,4})p$/.exec(s);
    return m ? +m[1] : 0;
};
const byRes = (list) => {
    const r = list.filter((t) => resRank(t.tag)).sort((a, b) => resRank(b.tag) - resRank(a.tag));
    let i = 0;
    return list.map((t) => (resRank(t.tag) ? r[i++] : t));
};
function renderTags() {
    // same layout as Manga: a row of toggles, then one labelled row per group (selected tags first)
    TAGS.forEach((t) => {
        if (t.ar) TK[t.tag] = 'artist';
        else if (t.kd != null) TK[t.tag] = SK[t.kd] || 'x';
        else if (t.m != null) TK[t.tag] = t.m === 1 ? 'top' : 'tag';
    }); // kd = the effective kind sent by the server
    const chip = (t, c) =>
        `<button class="${S.tags.has(t) ? 'on ' : ''}${kc(t)}${TSEL.has(t) ? ' tsel' : ''}" data-t="${esc(t)}">${esc(t.replace(/^artist:/, ''))}${c != null ? `<i>${c}</i>` : ''}</button>`;
    const pill = (k, label) => `<button class="kt k-${k}${fon(k) ? ' on' : ''}" data-k="${k}">${esc(label)}</button>`;
    const row = (k, label, list) =>
        list.length
            ? `<div class="chips frow" data-kind="${k}">${label ? `<b class="k-${k}">${esc(label)}</b>` : ''}${byRes(list)
                  .map((t) => chip(t.tag, t.c))
                  .join('')}</div>`
            : '';
    const rest = TAGS.filter((t) => !S.tags.has(t.tag));
    const top = rest.filter((t) => TK[t.tag] === 'top'),
        art = rest.filter((t) => t.ar),
        plain = rest.filter((t) => TK[t.tag] !== 'top' && !t.ar);
    $('#tags').innerHTML =
        `<div class="chips tools">${pill('top', 'Folder')}${pill('tag', 'Tags')}${TAGS.some((t) => t.ar) ? pill('artist', 'Artists') : ''}${pill('cat', 'Categories')}${pill('char', 'Characters')}${TT.types.map((t) => pill(t.id, t.name)).join('')}${tEdit ? '<button class="kt kmgr on" data-mode="types">⚙ Types</button>' : ''}</div>` +
        row(
            'selected',
            '',
            [...S.tags].map((t) => ({ tag: t, c: TC[t] })),
        ) +
        (fon('top') ? row('top', 'Folder', top) : '') +
        (fon('artist') ? row('artist', 'Artist', art) : '') +
        (fon('tag') ? row('tag', 'Tags', plain) : '');
    $('#taglist').innerHTML = TAGS.map((t) => `<option value="${esc(t.tag)}">`).join('');
}
try {
    TAGS = JSON.parse(localStorage.tagCache2);
    TAGS.forEach((t) => (TC[t.tag] = t.c));
    renderTags();
} catch (e) {
    TAGS = [];
}
const pickTag = (t) => (tEdit ? openTagEdit(t) : toggleTag(t)); // in edit mode a tap renames instead of filtering
const listTop = () => {
    // after the list changed (tag on / off): scroll up to where the cards start, never stay in the empty space below a shorter list
    const hh = (document.querySelector('header.glass')?.offsetHeight || 0) + ($('#stk')?.offsetHeight || 0),
        y = Math.max(0, grid.getBoundingClientRect().top + scrollY - hh - 8);
    if (scrollY > y) scrollTo(0, y);
};
const toggleTag = (t) => {
    S.tags.has(t) ? S.tags.delete(t) : S.tags.add(t);
    renderTags();
    document.querySelectorAll('#tags .chips').forEach((c) => (c.scrollLeft = 0));
    listTop();
    const chip = [...document.querySelectorAll('#tags button[data-t]')].find((b) => b.dataset.t === t),
        calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (chip && !calm)
        chip.animate([{ scale: '.8', opacity: 0.4 }, { scale: '1.06' }, { scale: '1', opacity: 1 }], { duration: 240, easing: 'ease-out' });
    grid.classList.add('m-busy'); // the old cards dim at once, so the tap is felt before the answer arrives
    if (window.HubReveal) HubReveal();
    load(true)
        .then(listTop)
        .finally(() => grid.classList.remove('m-busy'));
};

/* ---------- library ---------- */
async function load(reset, limit) {
    if (reset) {
        ctl?.abort();
        S.busy = false;
    } else if (S.busy || S.done) return;
    S.busy = true;
    ctl = new AbortController();
    const sig = ctl.signal;
    const keepY = reset && limit ? scrollY : -1; // a refresh of the same list (rename, bulk edit): stay where you were
    if (keepY >= 0) {
        grid.style.minHeight = grid.offsetHeight + 'px';
        setTimeout(() => {
            grid.style.minHeight = '';
        }, 8000);
    }
    const p = listParams();
    p.set('page', reset ? 0 : S.page);
    p.set('offset', reset ? 0 : order.length);
    p.set('slim', '1'); // the cards only need the small version of each video; the rest is asked when a video opens (see fullOf)
    if (reset && limit) p.set('limit', Math.min(300, Math.max(limit, PER)));
    if (reset && !order.length) grid.innerHTML = '<div class="gmsg"><span class="gspin"></span>Loading the library…</div>';
    let d;
    try {
        d = await (await fetch('api.php?' + p, { signal: sig })).json();
    } catch (e) {
        if (sig.aborted) return;
        S.busy = false;
        if (reset)
            grid.innerHTML =
                '<div class="gmsg"><b>Could not reach the library</b>Check that the web server is running, then <button type="button" data-retry>try again</button>.</div>';
        return;
    }
    if (sig.aborted) return;
    if (typeof FB !== 'undefined') FB.paint(); // the count on "All filters" also follows tags picked elsewhere
    if (!d || !Array.isArray(d.videos)) {
        S.busy = false;
        if (reset)
            grid.innerHTML =
                '<div class="gmsg"><b>The library answered with an error</b>' +
                esc(d?.error || 'See storage/error.log for details.') +
                ' <button type="button" data-retry>Try again</button></div>';
        return;
    } // a PHP error page must not freeze infinite scroll
    if (reset) {
        order.length = 0;
        grid.innerHTML = ''; // cleared only once new data is here, so the scroll position stays
        const keep = new Set();
        d.videos.forEach((x) => keep.add(x.id));
        for (const k in V) if (!keep.has(+k) && (!cur || cur.id != k) && !SEL.has(+k)) delete V[k]; // don't let memory grow forever
    }
    d.videos.forEach((x) => {
        V[x.id] = cur && cur.id === x.id && !cur.slim ? Object.assign(cur, x, { slim: 0 }) : x;
        order.push(x.id);
    }); // (the video that is playing keeps its play / light / enhanced addresses)
    grid.insertAdjacentHTML('beforeend', d.videos.map((x, i) => card(x, '', i)).join(''));
    if (reset && !d.videos.length) grid.innerHTML = emptyHTML();
    if (d.types) setTT(d);
    if (d.tags) {
        TAGS = d.tags;
        TAGS.forEach((t) => (TC[t.tag] = t.c));
        renderTags();
        rev = d.rev;
        store('tagCache2', JSON.stringify(TAGS));
    }
    S.done = d.done ?? d.videos.length < d.per;
    S.page = Math.ceil(order.length / PER);
    S.busy = false;
    if (reset) {
        loadFacets();
        probeLoop();
    }
    paintSel(); // freshly drawn cards show whether they are ticked
    io.unobserve($('#sentinel'));
    io.observe($('#sentinel'));
    if (keepY >= 0) {
        scrollTo(0, keepY);
        requestAnimationFrame(() => {
            scrollTo(0, keepY);
            grid.style.minHeight = '';
        });
    }
}
/* ---------- small updates after probing: re-render only the cards whose shown data changed ---------- */
const CARD_FIELDS = ['name', 'dur', 'w', 'h', 'ext', 'vc', 'ac', 'web', 'thumb', 'fav', 'st', 'tags'];
const sameCard = (a, b) =>
    CARD_FIELDS.every((k) =>
        k === 'tags' ? JSON.stringify(a.tags || []) === JSON.stringify(b.tags || []) : (a[k] ?? '') === (b[k] ?? ''),
    );
function paintCards(rows) {
    const at = new Map();
    order.forEach((id, i) => at.set(+id, i));
    let n = 0;
    const keepY = scrollY;
    for (const x of rows) {
        const id = +x.id,
            i = at.get(id);
        if (i == null || !V[id]) continue;
        const old = V[id],
            same = sameCard(old, x);
        if (cur && cur.id === id && !cur.slim) {
            Object.assign(cur, x, { slim: 0 });
            if (same) continue;
        } else {
            V[id] = x;
            if (same) continue;
        }
        const c = grid.querySelector(`.card[data-id="${id}"]`);
        if (!c) continue;
        if (typeof hv !== 'undefined' && hv && hv.el.closest('.card') === c) stopPrev();
        c.insertAdjacentHTML('afterend', card(V[id], '', i));
        c.remove();
        n++;
    }
    if (n) {
        paintSel();
        if (scrollY !== keepY) scrollTo(0, keepY);
    }
    return n;
}
function probeListSensitive() {
    // these list settings depend on length / resolution, which probing fills in
    if (S.minlen || S.minh || S.cant || S.f.dur || S.f.minh) return true;
    if (S.sort === 'long' || S.sort === 'short' || S.sort === 'res') return true;
    const RES = /^(?:4k|sd|(?:2160|1440|1080|720|480)p?)$/i,
        qs = S.q.trim().split(/\s+/).filter(Boolean);
    if (qs.some((w) => RES.test(w.replace(/^-/, '')) || /^(?:res|dur|len|length):/i.test(w.replace(/^-/, '')))) return true;
    return [...S.tags].some((t) => RES.test(t));
}
async function refreshProbeMeta() {
    // probing can add the Resolution type and change its tag counts
    let got = false;
    try {
        const d = await (await fetch('api.php?a=types')).json();
        if (d && Array.isArray(d.types)) {
            setTT(d);
            got = true;
        }
    } catch (e) {}
    if (got) renderTags();
    loadCompat();
    loadFacets();
}
async function refreshProbeCards(ids) {
    const want = [...new Set(ids.map(Number))].filter((id) => order.includes(id));
    if (!want.length) {
        refreshProbeMeta();
        return;
    }
    if (probeListSensitive()) {
        load(true, order.length || PER);
        loadCompat();
        return;
    } // membership / order can change: keep the old full refresh
    let d;
    try {
        d = await (await fetch('api.php?a=cards&ids=' + want.slice(0, 200).join(','))).json();
    } catch (e) {}
    if (!d || !Array.isArray(d.videos)) {
        load(true, order.length || PER);
        loadCompat();
        return;
    } // older server without a=cards
    paintCards(d.videos);
    refreshProbeMeta();
}
function listParams() {
    // the current search + filters + sort, the same for the list, "Select all" and the tag rows
    const p = new URLSearchParams({ q: S.q, tags: [...S.tags].join(','), view: S.view, status: S.status, sort: S.sort });
    if (S.view === 'resume') p.set('ids', resumeIds().join(','));
    if (S.minlen) p.set('minlen', S.minlen);
    if (S.minh) p.set('minh', S.minh);
    if (S.cant) p.set('bad', BADC || 'none|none|none');
    const [lo, hi] = (S.f.dur || '').split('-');
    if (+lo) p.set('minlen', lo);
    if (+hi) p.set('maxlen', hi);
    for (const k of ['days', 'minh', 'ext', 'by']) if (S.f[k]) p.set(k, S.f[k]);
    return p;
}
function emptyHTML() {
    // what an empty list says depends on why it is empty
    const filt =
        S.q.trim() || S.tags.size || S.status || Object.values(S.f).some(Boolean) || (typeof FB !== 'undefined' && FB.hidden().length);
    if (S.view === 'resume' && !filt)
        return '<div class="gmsg"><b>Nothing to continue yet</b>Turn on “Remember position” in a video’s options (or in Settings): videos you stop halfway show up here, on every device that uses this server.</div>';
    if (S.view === 'fav' && !filt) return '<div class="gmsg"><b>No favourites yet</b>Tap the heart on a video to keep it here.</div>';
    if (S.view === 'recent' && !filt) return '<div class="gmsg"><b>Nothing watched yet</b>The last videos you play show up here.</div>';
    if (filt)
        return (
            '<div class="gmsg"><b>No video matches</b>' +
            (S.q.trim()
                ? 'Nothing is called “' + esc(S.q.trim()) + '”' + (S.tags.size ? ' with these tags' : '') + '. '
                : S.tags.size
                  ? 'No video has all of these tags. '
                  : 'Nothing fits these filters. ') +
            '<button type="button" data-clear>Clear search and filters</button></div>'
        );
    return '<div class="gmsg"><b>The library is empty</b>Put videos into <code>storage/videos</code>, then use Refresh in the menu.</div>';
}
grid.addEventListener('click', (e) => {
    if (e.target.closest('[data-retry]')) {
        e.preventDefault();
        load(true);
    } else if (e.target.closest('[data-clear]')) {
        e.preventDefault();
        goHome();
    }
});
CardCull.attach(grid); // far-away cards are not laid out or painted (Shared/js/cardcull.js)
const io = new IntersectionObserver((en) => en[0].isIntersecting && load(), { rootMargin: '700px' });
$('#tags').onclick = (e) => {
    if (moved > 5) {
        moved = 0;
        return;
    }
    const tb = selOn && tEdit && e.target.closest('button[data-t]');
    if (tb) {
        toggleTSel(tb.dataset.t);
        return;
    }
    const b = e.target.closest('button');
    if (!b) return; // (Select mode: a tap on a tag picks it, like it picks a video)
    if (b.dataset.mode === 'types') {
        TTUI.open();
        return;
    }
    if (b.dataset.k) {
        fOn[b.dataset.k] = !fon(b.dataset.k);
        store('vfon', JSON.stringify(fOn));
        renderTags();
        loadFacets();
        return;
    } // show / hide the Categories / Characters rows
    if (b.dataset.t) pickTag(b.dataset.t);
};
let scanning = false,
    scanWas = false;
async function rescan() {
    // the menu's Refresh: look for new / removed files, then redraw what is on screen
    if (scanning) return;
    scanning = true;
    scanWas = false;
    Jobs.set('scan', 'Scanning the library…', { sub: 'looking for new and removed videos' });
    try {
        const d = await (await fetch('api.php?a=scan')).json();
        Jobs.clear('scan');
        toast(d.added ? d.added + ' new video' + (d.added > 1 ? 's' : '') + ' found' : 'Library is up to date');
    } catch (e) {
        Jobs.clear('scan');
        toast('Rescan failed - is the server running?');
    }
    scanning = false;
    load(true, order.length || PER);
}
async function scanWatch() {
    // the library is also scanned by itself every minute (by the page's refresh check): show it while it runs, say what it found
    if (document.hidden || scanning) return;
    try {
        const d = await (await fetch('api.php?a=scanstat', { cache: 'no-store' })).json();
        if (d.run) {
            scanWas = true;
            Jobs.set('scan', 'Scanning the library…', {
                sub: (d.n || 0).toLocaleString() + ' files checked' + (d.added ? ' · ' + d.added + ' new' : ''),
            });
        } else if (scanWas) {
            scanWas = false;
            Jobs.clear('scan');
            if (d.added || d.removed) {
                Jobs.done(
                    'scan',
                    (d.added ? d.added + ' new video' + (d.added > 1 ? 's' : '') : '') +
                        (d.added && d.removed ? ' · ' : '') +
                        (d.removed ? d.removed + ' removed' : ''),
                );
                load(true, order.length || PER);
            }
        }
    } catch (e) {}
}
(function tick() {
    // every 2.5 s only while a scan is running, otherwise every 12 s: far fewer requests
    Promise.resolve(scanWatch()).finally(() => setTimeout(tick, scanWas ? 2500 : 12000));
})();
addEventListener('hub:refresh', (e) => {
    e.preventDefault();
    rescan();
});
