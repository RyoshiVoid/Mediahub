/* grids render 40 cards at a time as you scroll (covers load only for what you see) */
function lazy(cont, root, tpl, step = 40) {
    let items = [],
        n = 0;
    const io = new IntersectionObserver((en) => en[0].isIntersecting && more(), { root, rootMargin: '700px' });
    function more() {
        if (n >= items.length) return;
        io.disconnect();
        cont.querySelector('.gsent')?.remove();
        const part = items.slice(n, n + step),
            base = n;
        n += part.length;
        cont.insertAdjacentHTML(
            'beforeend',
            part.map((x, i) => tpl(x, base + i)).join('') + (n < items.length ? '<div class="gsent"></div>' : ''),
        );
        const s = cont.querySelector('.gsent');
        if (s) io.observe(s);
        if (cont === mgrid) {
            paintSel();
            pgScan();
        } // freshly drawn cards show whether they are ticked, and get their page count
    }
    return {
        set(a, empty) {
            a = a.filter((x) => (x.pg !== undefined ? !isHid(x.path) : !(typeof x === 'string' ? isHid(join(L.path, x)) : cardHid(x))));
            items = a;
            n = 0;
            io.disconnect();
            cont.innerHTML = a.length ? '' : `<div class="fmsg gmsg">${empty || '<b>Nothing here</b>'}</div>`;
            more();
        },
        items: () => items,
    };
}
function emptyMsg() {
    // what an empty list says depends on why it is empty
    const filt = S.q.trim() || S.tags.size || S.status;
    if (S.view === 'fav' && !filt) return '<b>No favourites yet</b>Tap the heart on a series or chapter to keep it here.';
    if (S.view === 'recent' && !filt) return '<b>Nothing read yet</b>The chapters you open show up here.';
    if (filt)
        return (
            '<b>Nothing matches</b>' +
            (S.q.trim()
                ? 'No folder here is called “' + esc(S.q.trim()) + '”' + (S.tags.size ? ' with these tags' : '') + '. '
                : 'No folder here has all of these tags. ') +
            '<button type="button" data-clear>Clear search and filters</button>'
        );
    return L.path
        ? '<b>This folder is empty</b>Put chapter folders or .cbz files into it.'
        : '<b>The library is empty</b>Put your manga folders into <code>storage/manga</code>, then use Refresh in the menu.';
}
/* page counts (bottom right of a card): asked for in small batches for the cards that were drawn, the server keeps them cached per folder */
const PG = Object.create(null);
let pgT = 0,
    pgBusy = false;
const pgFmt = (n) => (n >= 10000 ? Math.round(n / 1000) + 'k' : n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'k' : String(n));
const pgBadge = (p) => {
    const c = PG[p];
    if (!c || !(c.pages > 0)) return '';
    const tip = `${c.pages} page${c.pages === 1 ? '' : 's'}${c.chapters ? ' · ' + c.chapters + ' chapter' + (c.chapters === 1 ? '' : 's') : ''}${c.partial ? ' (counted so far)' : ''}`;
    return c.chapters
        ? `<span class="pgb" title="${tip}">${c.chapters}${c.partial ? '+' : ''} ${c.chapters === 1 ? 'Chapter' : 'Chapters'}</span>`
        : `<span class="pgb" title="${tip}">${pgFmt(c.pages)}${c.partial ? '+' : ''} ${c.pages === 1 ? 'Page' : 'Pages'}</span>`;
}; // a series shows its chapters, a single chapter / gallery its pages
function pgScan() {
    clearTimeout(pgT);
    pgT = setTimeout(pgRun, 120);
}
async function pgRun() {
    if (pgBusy) {
        pgScan();
        return;
    }
    pgBusy = true;
    try {
        for (let guard = 0; guard < 60; guard++) {
            const cards = [...mgrid.querySelectorAll('.mcard[data-p]:not([data-pg]):not(.vcard)')].slice(0, 24);
            if (!cards.length) break;
            cards.forEach((c) => (c.dataset.pg = '1'));
            const need = cards.map((c) => c.dataset.p).filter((p) => !(p in PG));
            if (need.length) {
                let d;
                try {
                    d = await (await fetch('api/counts.php?' + need.map((p) => 'p[]=' + encodeURIComponent(p)).join('&'))).json();
                } catch (e) {
                    cards.forEach((c) => delete c.dataset.pg);
                    break;
                }
                for (const p in d.counts) PG[p] = d.counts[p] || { pages: 0 };
                (d.todo || []).forEach((p) => {
                    const c = [...cards].find((x) => x.dataset.p === p);
                    if (c) delete c.dataset.pg;
                }); // not done yet: ask again
            }
            for (const c of cards) {
                const p = c.dataset.p,
                    th = c.querySelector('.th');
                if (th && PG[p] && !th.querySelector('.pgb')) th.insertAdjacentHTML('beforeend', pgBadge(p));
            }
        }
    } finally {
        pgBusy = false;
    }
}
const tpl = (mini) => (x, i) => {
    const it = typeof x === 'string' ? { n: x, p: join(L.path, x) } : x,
        fv = it.p in FAV,
        st = FAV[it.p] || '';
    if (it.vs) {
        const vp = it.vs.path || it.p,
            vfv = vp in FAV,
            vst = FAV[vp] || ''; // loose chapters of one series ("Title 1", "Title ch2") shown as one card; "Category/Title" is its path for favourites, tags and the editor
        return `<a class="card mcard vcard" href="#b=${q(parentOf(vp))}&v=${it.vs.id}" data-p="${esc(vp)}" data-n="${esc(it.n)}" title="${esc(disp(it.n))}" draggable="false" style="--i:${i % 12}"><div class="th"><i class="csel" aria-hidden="true"></i><img loading="lazy" decoding="async" src="${esc(it.vs.cover)}" alt="" draggable="false" onerror="this.classList.add('x')">${window.HubBadges ? HubBadges.html(tagsOf[it.n]) : ''}<span class="pgb">${it.vs.chapters} Chapters</span><div class="cact"><button class="cfav${vfv ? ' on' : ''}" data-p="${esc(vp)}" aria-label="Favorite"><svg class="ic"><use href="#i-heart"/></svg></button></div><button class="pen" data-p="${esc(vp)}" aria-label="Edit"><svg class="ic"><use href="#i-pencil"/></svg></button>${vfv && vst ? `<span class="stb">${esc(vst)}</span>` : ''}</div><p>${esc(disp(it.n))}<small>chapters grouped</small></p></a>`;
    }
    if (it.pg !== undefined)
        return `<a class="card mcard pcard" href="#" data-pg="${it.pg}" draggable="false" style="--i:${i % 12}"><div class="th"><img loading="lazy" decoding="async" src="api/pthumb.php?path=${q(it.path)}&i=${it.pg}" alt="" draggable="false" onerror="this.classList.add('x')"><span class="pgb">${it.pg + 1}</span></div></a>`; // gallery page: a page thumbnail
    const gal = !mini && !it.sub && L.gal && L.gal[it.n] && it.p === join(L.path, it.n) && !(DIRECT && (L.vid || L.path.includes('/'))); // ("open chapters straight in the reader" skips the page for chapters of a series)   // a single chapter / gallery of a category: its own page first (info + pages)
    return `<a class="card ${mini ? 'fcard' : 'mcard'}${cur && cur.path === it.p ? ' active' : ''}${it.sub ? ' rsub' : ''}" href="${gal ? '#b=' + q(L.path) + '&g=' + q(it.n) : '#o=' + q(it.p)}" data-p="${esc(it.p)}" data-n="${esc(it.n)}" title="${esc(disp(it.n))}" draggable="false" style="--i:${i % 12}"><div class="${mini ? 'fth' : 'th'}">${mini ? '' : '<i class="csel" aria-hidden="true"></i>'}<img loading="lazy" decoding="async" ${window.HubLoad ? HubLoad.src('api/cover.php?path=' + q(it.p)) : 'src="api/cover.php?path=' + q(it.p) + '"'} alt="" draggable="false" onerror="this.classList.add('x')">${!mini && window.HubBadges ? HubBadges.html(tagsOf[it.n]) : ''}<div class="cact"><button class="cfav${fv ? ' on' : ''}" data-p="${esc(it.p)}" aria-label="Favorite"><svg class="ic"><use href="#i-heart"/></svg></button></div><button class="pen" data-p="${esc(it.p)}" aria-label="Edit"><svg class="ic"><use href="#i-pencil"/></svg></button><button class="inf" data-p="${esc(it.p)}" aria-label="Info"><svg class="ic"><use href="#i-info"/></svg></button>${fv && st ? `<span class="stb">${esc(st)}</span>` : ''}${progHTML(it.p)}${contHTML(it.p)}${mini ? '' : pgBadge(it.p)}</div><p>${esc(disp(it.n))}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</p></a>`;
};
const prevLazy = lazy($('mprev'), null, tpl(false)); // page previews under a chapter's card
$('mprev').addEventListener('click', (e) => {
    const c = e.target.closest('.pcard');
    if (!c || !L.ginfo) return;
    e.preventDefault();
    BMGO = { path: L.ginfo.path, p: +c.dataset.pg };
    location.hash = '#o=' + q(L.ginfo.path);
});
const mainLazy = lazy(mgrid, null, tpl(false)),
    drawLazy = lazy(dgrid, dgrid, tpl(true));

function paintViews() {
    document.querySelectorAll('#mviews button[data-v]').forEach((b) => {
        b.classList.toggle('on', b.dataset.v === S.view);
        b.setAttribute('aria-pressed', String(b.dataset.v === S.view));
    });
    $('msort').value = S.sort;
    $('msort').disabled = S.view === 'recent'; // Recent keeps "newest first"
    const f = $('mfstat');
    f.hidden = S.view !== 'fav';
    if (!f.hidden)
        f.innerHTML = [['', 'All'], ...MSTATUS.map((s) => [s, s]), ['_none', 'No label']]
            .map(([k, l]) => `<button class="${S.status === k ? 'on' : ''}" data-s="${esc(k)}">${esc(l)}</button>`)
            .join('');
}
function renderMain() {
    paintViews();
    if (S.view === 'lib' && mfilterOn() && !L.gname) {
        $('crumbs').hidden = false;
        renderFiltered();
        return;
    }
    if (S.view === 'lib' && L.gname && L.ginfo) {
        // a chapter's card lies over the library, which stays drawn behind it
        applyFilter();
        mainLazy.set(
            view.map((n) => ({ n, p: join(L.path, n), vs: L.vs && L.vs[n] })),
            emptyMsg(),
        );
        const tot = L.ginfo.pages,
            cap = L.pgAll ? tot : Math.min(tot, 10);
        $('cmore').hidden = tot <= 10;
        $('cmore').textContent = L.pgAll ? 'Show fewer pages' : 'Show ' + (tot - 10) + ' more pages';
        prevLazy.set(
            Array.from({ length: cap }, (_, k) => ({ pg: k, path: L.ginfo.path })),
            '<b>No pages</b>',
        );
        renderSch();
        $('mtags').hidden = true;
        $('crumbs').hidden = false;
        renderInfo();
        return;
    }
    if (S.view === 'lib' && (L.vid || (L.path.includes('/') && L.dirs.length && !L.coll))) {
        // a series: its chapters go under its card
        prevLazy.set(
            L.vid ? L.vmem.map((n) => ({ n, p: join(L.path, n) })) : L.dirs.map((n) => ({ n, p: join(L.path, n), vs: L.vs && L.vs[n] })),
            emptyMsg(),
        );
    }
    if (S.view === 'lib' && L.vid) {
        applyFilter();
        mainLazy.set(
            view.map((n) => ({ n, p: join(L.path, n), vs: L.vs && L.vs[n] })),
            emptyMsg(),
        );
        $('sch').hidden = true;
        $('cmore').hidden = true;
        $('mtags').hidden = true;
        $('crumbs').hidden = false;
        renderInfo();
        return;
    } // inside a grouped series: only its chapters, in chapter order
    if (S.view === 'lib') {
        applyFilter();
        mainLazy.set(
            view.map((n) => ({ n, p: join(L.path, n), vs: L.vs && L.vs[n] })),
            emptyMsg(),
        );
        $('sch').hidden = true;
        $('cmore').hidden = true;
        renderChips();
        $('crumbs').hidden = false;
        renderInfo();
        return;
    }
    const w = words();
    let list =
        S.view === 'fav' ? ST.favs.filter((f) => !S.status || (S.status === '_none' ? !f.s : f.s === S.status)).map((f) => f.p) : ST.recent;
    if (S.view === 'fav' && S.sort === 'name-desc') list = list.slice().reverse();
    mainLazy.set(
        list
            .map((p) => (VMETA[p] ? { n: VMETA[p].title, p, vs: VMETA[p] } : { n: p.split('/').pop(), p, sub: parentOf(p) }))
            .filter((it) => {
                if (mfilterOn() && !(IDX[it.p] && mmatch(it.p))) return false;
                const f = fold(it.p);
                return w.every((x) => f.includes(x));
            }),
        emptyMsg(),
    ); // chapters show their series name underneath
    $('mtags').hidden = true;
    $('crumbs').hidden = true;
    $('sinfo').hidden = true;
    $('sch').hidden = true;
    $('cmore').hidden = true;
}
$('mviews').onclick = async (e) => {
    const b = e.target.closest('button[data-v]');
    if (!b) return; // (Recycle bin / Select / Edit tags are not views)
    S.view = b.dataset.v;
    S.status = '';
    if (S.view !== 'lib') await loadState();
    renderMain();
    scrollTo(0, 0);
};
$('msort').onchange = (e) => {
    S.sort = e.target.value;
    if (window.Hub) Hub.set({ msort: S.sort });
    if (window.HubReveal) HubReveal();
    renderMain();
    scrollTo(0, 0);
};
mgrid.addEventListener('click', (e) => {
    if (e.target.closest('[data-clear]')) {
        e.preventDefault();
        e.stopPropagation();
        S.q = '';
        S.tags.clear();
        S.status = '';
        $('msearch').value = '';
        renderMain();
    }
});
$('mfstat').onclick = (e) => {
    const b = e.target.closest('button');
    if (b) {
        S.status = b.dataset.s;
        renderMain();
    }
};
function renderDrawer() {
    const t = fold($('chapterSearch').value.trim());
    drawLazy.set(t ? L.dirs.filter((n) => fold(n).includes(t)) : L.dirs);
}
const TSEL = new Set(); // tags ticked in edit mode, to delete several at once
function renderChips() {
    // home page: language, ( ) category, { } tags, [ ] other, characters used by 2+ folders, + your own tags (every tag is also found through the search box)
    const MARK = { cat: '()', lang: '[]', other: '[]', tag: '{}' }; // how this tag is written in the folder name
    const chip = (t) =>
        `<button class="k-${KIND[t] || 'manual'} ${S.tags.has(t) ? 'on' : ''}${TSEL.has(t) ? ' tsel' : ''}" data-t="${esc(t)}"${ks(KIND[t])}${DW[t] ? ` title="${esc('From the name dictionary: ' + DW[t])}"` : ''}>${esc(t)}${MARK[AUTOK[t]] || signMark(AUTOK[t]) ? `<em class="mk">${MARK[AUTOK[t]] || signMark(AUTOK[t])}</em>` : ''}<i>${TI[t] || ''}</i></button>`;
    const by = (k, min = 1) =>
        Object.keys(TI)
            .filter((t) => KIND[t] === k && TI[t] >= min && !S.tags.has(t))
            .sort((a, b) => (b === 'general') - (a === 'general') || TI[b] - TI[a] || a.localeCompare(b)); // no cap: the row scrolls sideways
    const row = (kind, list) =>
        list.length
            ? `<div class="chips frow" data-kind="${kind}"${ks(kind)}>${kind === 'selected' ? '' : `<b class="k-${kind}">${esc((G.find((g) => g[0] === kind) || [])[1] || '')}</b>`}${list.map(chip).join('')}</div>`
            : '';
    const G = [
        ['lang', 'Language', by('lang')],
        ['cat', 'Category ( )', by('cat')],
        ['tag', 'Tags { }', by('tag')],
        ['other', 'Other [ ]', by('other')],
        ['character', 'Character', by('character', 2)],
        ['manual', 'My tags', by('manual')],
        ...TT.types.map((ty) => [ty.id, ty.name, by(ty.id)]),
    ].filter((g) => g[2].length);
    const rows =
        row('selected', [...S.tags]) +
        G.filter((g) => !gOff[g[0]])
            .map((g) => row(g[0], g[2]))
            .join(''); // a group pill shows / hides its row (remembered)
    const pills = G.map(
        (g) => `<button class="kt k-${g[0]}${gOff[g[0]] ? '' : ' on'}" data-grp="${g[0]}"${ks(g[0])}>${esc(g[1])}</button>`,
    ).join('');
    $('mtags').innerHTML =
        rows || pills
            ? `<div class="chips tools">${pills}${S.tagEdit ? '<button class="kt kmgr on" data-mode="types">⚙ Types</button>' : ''}</div>` +
              rows
            : '';
    $('mtags').hidden = !$('mtags').innerHTML;
}
function renderCrumbs() {
    const parts = L.path ? L.path.split('/') : [];
    $('crumbs').innerHTML = $('dcrumbs').innerHTML = ['<a href="#b=">Library</a>']
        .concat(parts.map((p, i) => `<a href="#b=${q(parts.slice(0, i + 1).join('/'))}">${esc(p)}</a>`))
        .join('<span>›</span>');
}
const toggleTag = (t) => {
    S.tags.has(t) ? S.tags.delete(t) : S.tags.add(t);
    renderMain();
    document.querySelectorAll('#mtags .chips').forEach((c) => (c.scrollLeft = 0));
};
