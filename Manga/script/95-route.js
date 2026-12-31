/* ---------- routing: #b=<folder being browsed>&r=<chapter being read>  (refresh keeps your place) ---------- */
const nav = (o, replace) => {
    const h = '#' + new URLSearchParams(o).toString();
    if (replace) {
        if (location.hash === h) {
            route();
            return;
        }
        selfNav = true;
        const st = history.state;
        location.replace(h);
        try {
            history.replaceState(st, '');
        } catch (e) {}
    } // (replace() forgets history.state: put it back)
    else location.hash = h;
};
/* ---------- bookmarks overview: every bookmark of every chapter in one list (Shared/js/marksview.js) ---------- */
let BMGO = null; // a bookmark chosen in the overview: the chapter opens at that page
const BMV = MarksView.create({
    title: 'Bookmarks',
    empty: 'No bookmarks yet. Press B while reading (or the bookmark button) to keep a page with a note.',
    load: () => getJSON('api/marks.php?all=1'),
    shape: (it) => ({
        title: disp(it.name),
        sub: it.series ? disp(it.series) : '',
        thumb: it.cover,
        port: true,
        marks: it.marks.map((x) => ({ i: x.i, label: 'p. ' + (x.p + 1), note: x.n })),
    }),
    open: (it, m) => {
        const x = it.marks.find((k) => k.i === m.i),
            pg = x ? x.p : 0;
        if (reading() && cur && cur.path === it.path) {
            bmJump(pg);
            return;
        }
        BMGO = { path: it.path, p: pg };
        location.hash = '#o=' + q(it.path);
    },
    remove: async (it, m) => {
        const r = await postJSON('api/marks.php', { op: 'delete', path: it.path, i: m.i });
        if (r.error) toast('⚠ ' + r.error);
        return !r.error;
    },
});
$('mbm').onclick = () => BMV.open();
if (/[?&]bookmarks=1/.test(location.search)) setTimeout(() => BMV.open(), 400);

/* ---------- smart collections: saved searches as chips (Shared/js/collections.js) ---------- */
let PEND = null;
const COL = Collections.create({
    section: 'manga',
    host: $('cols'),
    state: () => ({ path: L.path, q: S.q.trim(), tags: [...S.tags], view: S.view, status: S.status, sort: S.sort }),
    active: () => !!(S.q.trim() || S.tags.size || S.view !== 'lib' || S.status),
    apply: (c) => {
        if ((c.path || '') !== L.path) {
            PEND = c;
            nav({ b: c.path || '' });
            return;
        }
        S.q = c.q || '';
        S.tags = new Set(c.tags || []);
        S.view = c.view || 'lib';
        S.status = c.status || '';
        if (c.sort != null) S.sort = c.sort;
        $('msearch').value = S.q;
        msug.hidden = true;
        paintViews();
        renderMain();
        scrollTo(0, 0);
    },
});
