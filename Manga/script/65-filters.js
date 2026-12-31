/* ---------- Manga side of the shared filter bar (Shared/js/filterbar.js). The hidden list is the same one Video uses. ---------- */
let IDX = nul();
const MF = new Set(),
    MR = {};
const loadIdx = async () => {
    const d = await getJSON('api/filter.php');
    if (d.items) IDX = d.items;
};
const mfilterOn = () => MF.size || Object.values(MR).some(Boolean);
function isHid(p) {
    // a folder is hidden when it, or a folder above it, has a hidden tag or artist
    const H = MFB.hidden();
    if (!H.length || !p) return false;
    const parts = String(p).split('/');
    return parts.some((_, i) => {
        const x = IDX[parts.slice(0, i + 1).join('/')];
        return x && (x[0].some((t) => H.includes(t)) || (x[1] && H.includes('artist:' + x[1])));
    });
}
function mmatch(p) {
    const x = IDX[p],
        days = +MR.days;
    return (
        [...MF].every((t) => (t.startsWith('artist:') ? x[1] === t.slice(7) : x[0].includes(t))) &&
        (!days || x[2] >= Date.now() / 1000 - days * 86400) &&
        (!MR.by || x[3] === MR.by) &&
        (!MR.ext || x[4] === MR.ext)
    );
}
const MFB = FilterBar({
    kind: 'manga',
    after: $('mviews'),
    only: () => MF,
    radio: () => MR,
    options: async () => {
        await Promise.all([loadIdx(), loadTypes()]);
        const c = { tags: nul(), artist: nul(), ext: nul(), by: nul() },
            inc = (k, v) => (c[k][v] = (c[k][v] || 0) + 1);
        for (const p in IDX) {
            const [tags, artist, , by, ext] = IDX[p];
            inc('ext', ext);
            tags.forEach((t) => inc('tags', t));
            if (artist) inc('artist', artist);
            inc('by', by);
        }
        const type = (t) => (TT.types.find((y) => y.id === TT.assign[t]) || {}).name || TT.assign[t] || '';
        return {
            tags: Object.entries(c.tags).map(([t, n]) => [t, n, type(t)]),
            artist: Object.entries(c.artist),
            ext: Object.entries(c.ext),
            by: Object.entries(c.by),
        };
    },
    changed: () => {
        if (window.HubReveal) HubReveal(); // the new cards rise in like on opening
        scrollTo(0, 0);
        if (S.view === 'lib' && L.gname && mfilterOn()) {
            location.hash = '#b=' + q(L.path);
            return;
        } // picking a filter on a chapter's page goes back to the list
        renderMain();
        renderDrawer();
    },
});
// the index covers the whole library, so it is only fetched on load when something is actually hidden
mgrid.style.visibility = 'hidden'; // nothing is shown until we know what to leave out
const unveil = () => {
    mgrid.style.visibility = '';
};
setTimeout(unveil, 4000);
MFB.ready
    .then(async () => {
        if (!MFB.hidden().length) return;
        await loadIdx();
        if (L.ready) {
            renderMain();
            renderDrawer();
        }
    })
    .finally(unveil);
const cardHid = (x) =>
    x.vs && x.vs.members ? x.vs.members.some((m) => isHid(join(parentOf(x.vs.path || x.p), m))) || isHid(x.vs.path || x.p) : isHid(x.p); // a grouped series hides if any of its chapters is hidden
function renderFiltered() {
    // picks under "Only show" list every match below the open folder, however deep
    const w = words(),
        pre = L.path ? L.path + '/' : '';
    const list = Object.keys(IDX).filter((p) => p.startsWith(pre) && mmatch(p) && w.every((x) => fold(p).includes(x)));
    mainLazy.set(
        list.sort().map((p) => ({ n: p.split('/').pop(), p, sub: parentOf(p) })),
        '<b>Nothing matches these filters</b>',
    );
    ['sinfo', 'sch', 'cmore', 'mtags'].forEach((id) => ($(id).hidden = true));
    prevLazy.set([], ' ');
}
