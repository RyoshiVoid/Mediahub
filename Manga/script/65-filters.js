    /* ---------- Manga side of the shared filter bar (Shared/js/filterbar.js). The hidden list is the same one Video uses. ---------- */
    let IDX = nul(); const MF = new Set(), MR = {};
    const loadIdx = async () => { const d = await getJSON('api/filter.php'); if (d.items) IDX = d.items; };
    const mfilterOn = () => MF.size || Object.values(MR).some(Boolean);
    function isHid(p) {   // a folder is hidden when it, or a folder above it, has a hidden tag or artist
        const H = MFB.hidden(); if (!H.length || !p) return false;
        const parts = String(p).split('/');
        return parts.some((_, i) => { const x = IDX[parts.slice(0, i + 1).join('/')]; return x && (x[0].some(t => H.includes(t)) || (x[1] && H.includes('artist:' + x[1]))); });
    }
    function mmatch(p) {
        const x = IDX[p], days = +MR.days;
        return [...MF].every(t => t.startsWith('artist:') ? x[1] === t.slice(7) : x[0].includes(t)) && (!days || x[2] >= Date.now() / 1000 - days * 86400) && (!MR.by || x[3] === MR.by);
    }
    const MFB = FilterBar({
        after: $('mviews'), only: MF, radio: () => MR, pre: {artist: 'artist:'},
        tags: {tags: 'Tags', char: 'Characters', artist: 'Artists'},
        radios: {days: ['Date added', [['', 'Any time'], ['1', 'Last 24 hours'], ['7', 'Last week'], ['30', 'Last month'], ['365', 'Last year']]], by: ['Uploaded by', null]},
        options: async () => {
            await loadIdx();
            const c = {tags: nul(), char: nul(), artist: nul(), by: nul()}, inc = (k, v) => c[k][v] = (c[k][v] || 0) + 1;
            for (const p in IDX) { const [tags, artist, , by] = IDX[p]; tags.forEach(t => { const ty = TT.types.find(y => y.id === TT.assign[t]); inc(ty && ty.name === 'Characters' ? 'char' : 'tags', t); }); if (artist) inc('artist', artist); inc('by', by); }
            return Object.fromEntries(Object.entries(c).map(([k, o]) => [k, Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))]));
        },
        changed: () => { if (S.view !== 'lib' || !L.gname) { renderMain(); renderDrawer(); MFB.fade(mgrid); } scrollTo(0, 0); },
    });
    Promise.all([loadIdx(), MFB.ready]).then(() => { if (L.ready) { renderMain(); renderDrawer(); } });
    function renderFiltered() {   // picks under "Only show" list every match below the open folder, however deep
        const w = words(), pre = L.path ? L.path + '/' : '';
        const list = Object.keys(IDX).filter(p => p.startsWith(pre) && mmatch(p) && w.every(x => fold(p).includes(x)));
        mainLazy.set(list.sort().map(p => ({n: p.split('/').pop(), p, sub: parentOf(p)})), '<b>Nothing matches these filters</b>');
        ['sinfo', 'sch', 'cmore', 'mtags'].forEach(id => $(id).hidden = true); prevLazy.set([], ' ');
    }
