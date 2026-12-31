/* ---------- Info dialog: pages, size, formats, last update, reading time and YOUR progress ---------- */
const IF = {
    n: (v) => Number(v).toLocaleString(),
    size: (b) =>
        b >= 1073741824
            ? (b / 1073741824).toFixed(2) + ' GB'
            : b >= 1048576
              ? (b / 1048576).toFixed(1) + ' MB'
              : Math.max(1, Math.round(b / 1024)) + ' KB',
    date: (s) => (s ? new Date(s * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '-'),
    time: (pages) => {
        const m = Math.round((pages * 7) / 60);
        return m < 1 ? 'under a minute' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60 ? (m % 60) + ' min' : '');
    }, // ~7 s per page
};
let infoTok = 0;
const iname = (p) =>
    disp(
        String(p)
            .split('/')
            .pop()
            .replace(/\.(cbz|zip)$/i, ''),
    );
function progressUnder(path) {
    // chapters read / started below a folder, from the positions saved in this browser (newest first)
    let read = 0,
        started = 0,
        last = null;
    for (const p of posIdx) {
        if (p !== path && !p.startsWith(path + '/')) continue;
        const o = posOf(p);
        if (!o) continue;
        started++;
        if (o.tot > 0 && o.pg >= o.tot - 1) read++;
        if (!last) last = { p, pg: o.pg, tot: o.tot };
    }
    return { read, started, last };
}
function infoRows(d, live, compact) {
    // compact = the short series block shown under a chapter inside the reader
    const r = (k, label, text, raw) =>
        `<div class="irow" data-k="${k}"${raw != null ? ` data-v="${esc(String(raw))}"` : ''}><span>${esc(label)}</span><b>${esc(text)}</b></div>`;
    const fm = Object.entries(d.formats || {})
        .sort((a, b) => b[1] - a[1])
        .map(([e, n]) => e.toUpperCase() + ' ' + IF.n(n))
        .join(' · ');
    let h = compact
        ? ''
        : r('type', 'Type', d.kind === 'series' ? 'Series' : d.kind === 'archive' ? 'Chapter (archive)' : 'Chapter', d.kind);
    if (d.artist && !compact) h += r('artist', 'Artist', d.artist, d.artist); // set by hand: Edit mode > the folder > Artist
    if (d.kind === 'series') h += r('chapters', 'Chapters', IF.n(d.chapters) + (d.empty ? ` (${d.empty} empty)` : ''), d.chapters);
    h += r(
        'pages',
        'Pages',
        IF.n(d.pages) +
            (d.kind === 'series' && d.chapters ? ` · about ${Math.round(d.pages / (d.chapters - d.empty || 1))} per chapter` : ''),
        d.pages,
    );
    h += r('size', 'Size on disk', IF.size(d.size), d.size);
    if (fm && !compact) h += r('formats', 'Pictures', fm);
    if (d.dim && !compact) h += r('dim', 'Page size', d.dim[0] + ' × ' + d.dim[1] + ' px');
    if (!compact) h += r('date', d.kind === 'series' ? 'Last updated' : 'Modified', IF.date(d.newest), d.newest);
    if (d.kind === 'series' && d.first && !compact) h += r('range', 'From … to', iname(d.first) + ' … ' + iname(d.last));
    if (d.pages && !compact) h += r('time', 'Reading time', 'about ' + IF.time(d.pages));
    if (d.partial && !compact) h += r('partial', 'Note', 'a very big folder: the numbers are partial');
    const pr = progressUnder(d.path);
    if (d.kind === 'series') {
        const pct = d.chapters ? Math.round((pr.read / d.chapters) * 100) : 0;
        h +=
            `<p class="ihead">Your progress</p>` +
            r(
                'read',
                'Chapters read',
                `${pr.read} of ${d.chapters}` + (pr.started > pr.read ? ` · ${pr.started - pr.read} in progress` : ''),
                pr.read,
            ) +
            `<div class="ibar"><i style="width:${pct}%"></i></div>`;
        if (pr.last) h += r('last', 'Stopped at', iname(pr.last.p) + (pr.last.tot ? ` · page ${pr.last.pg + 1}/${pr.last.tot}` : ''));
    } else {
        const o = live ? { pg: live.pg - 1, tot: live.tot } : posOf(d.path);
        h +=
            `<p class="ihead">Your place</p>` +
            (o && o.tot
                ? r('place', 'Page', `${o.pg + 1} of ${o.tot} (${Math.round(((o.pg + 1) / o.tot) * 100)}%)`, o.pg + 1) +
                  `<div class="ibar"><i style="width:${Math.round(((o.pg + 1) / o.tot) * 100)}%"></i></div>`
                : r('place', 'Page', 'not started yet'));
    }
    return h;
}
const folderRow = (d) =>
    `<p class="ihead">Folder</p><div class="irow"><b style="text-align:left;opacity:.75;font-weight:500">${esc(d.path)}</b></div>`;
async function openInfo(path, live) {
    const body = $('ibody'),
        tok = ++infoTok;
    $('idl').hidden = true;
    $('iT').textContent = 'Info';
    $('isub').textContent = iname(path);
    body.innerHTML = '<p class="hint">Reading the folder…</p>';
    $('imodal').hidden = false;
    setTimeout(() => $('iclose').focus(), 30);
    const get1 = async (p) => {
        try {
            return await (await fetch('api/info.php?path=' + encodeURIComponent(p))).json();
        } catch (e) {
            return { error: 'Network error' };
        }
    };
    const par = live && path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''; // inside the reader: the series totals too
    const [d, sd] = await Promise.all([get1(path), par ? get1(par) : null]);
    if (tok !== infoTok) return;
    if (!d || d.error) {
        body.innerHTML = `<p class="hint">${esc(d?.error || 'No info for this folder')}</p>`;
        return;
    }
    body.innerHTML =
        infoRows(d, live) +
        (sd && !sd.error && sd.kind === 'series' ? `<p class="ihead">The series · ${esc(iname(par))}</p>` + infoRows(sd, null, true) : '') +
        folderRow(d);
    {
        // Download: the folder (or the whole series) as ONE .zip, streamed by api/zip.php; a .cbz / .zip chapter is sent as it is. It also lives in the Folders drawer (the arrow at the top) while a chapter is open.
        const dl = $('idl'),
            arc = ARC_EXT.test(path);
        dl.hidden = false;
        dl.href = 'api/zip.php?folder=' + q(path);
        dl.setAttribute('download', arc ? path.split('/').pop() : iname(path) + '.zip');
        dl.textContent = 'Download .zip' + (d.size ? ' · ' + IF.size(d.size) : '');
    }
}
const closeInfo = () => {
    infoTok++;
    document.activeElement?.blur?.();
    $('imodal').hidden = true;
};
$('iclose').onclick = closeInfo;
$('imodal').onclick = (e) => {
    if (e.target === $('imodal')) closeInfo();
};
$('imodal').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closeInfo();
});
$('rinfo').onclick = () => {
    if (cur && imgs.length) openInfo(cur.path, { pg: curPage() + 1, tot: imgs.length });
};

CardCull.attach(mgrid); // far-away covers are not laid out or painted (Shared/js/cardcull.js)
