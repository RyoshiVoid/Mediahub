/* ---------- reader ---------- */
/* ---------- reading position: "page/total" per chapter (newest 1500 chapters kept), progress on cards, continue button on series ---------- */
const POSMAX = 1500,
    rmKey = (k) => {
        try {
            localStorage.removeItem(k);
        } catch (e) {}
    };
let posIdx = [];
try {
    posIdx = JSON.parse(get('mp_idx', '[]'));
    if (!Array.isArray(posIdx)) posIdx = [];
} catch (e) {
    posIdx = [];
}
if (get('mp_idx') === undefined)
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith('mp:')) posIdx.push(k.slice(3));
        }
        store('mp_idx', JSON.stringify(posIdx));
    } catch (e) {} // adopt what the old version saved
const posOf = (p) => {
    const m = /^(\d+)(?:\/(\d+))?$/.exec(get('mp:' + p, '') || '');
    return m ? { pg: +m[1], tot: +(m[2] || 0) } : null;
};
const isDone = (z) => !!z && z.tot > 1 && z.pg >= z.tot - 1;
function setPos(p, pg, tot) {
    store('mp:' + p, pg + '/' + tot);
    if (posIdx[0] !== p) {
        posIdx = [p, ...posIdx.filter((x) => x !== p)];
        while (posIdx.length > POSMAX) rmKey('mp:' + posIdx.pop());
        store('mp_idx', JSON.stringify(posIdx));
    }
}
function forgetPos(p) {
    rmKey('mp:' + p);
    if (posIdx.includes(p)) {
        posIdx = posIdx.filter((x) => x !== p);
        store('mp_idx', JSON.stringify(posIdx));
    }
}
function movePos(old, nw) {
    // a renamed folder keeps its reading positions
    if (old === nw) return;
    posIdx = posIdx.map((p) => {
        if (p !== old && !p.startsWith(old + '/')) return p;
        const np = nw + p.slice(old.length),
            v = get('mp:' + p, null);
        rmKey('mp:' + p);
        if (v != null) store('mp:' + np, v);
        return np;
    });
    store('mp_idx', JSON.stringify(posIdx));
}
const progHTML = (p) => {
    const z = posOf(p);
    if (!z || !z.tot) return '';
    return isDone(z)
        ? '<span class="rdb">✓ read</span>'
        : z.pg > 0
          ? `<i class="rbar" style="width:${Math.round((100 * z.pg) / (z.tot - 1))}%"></i>`
          : '';
};
const contHTML = (p) => {
    const pre = p + '/',
        c = posIdx.find((x) => x.startsWith(pre));
    return c
        ? `<button class="rcont${isDone(posOf(c)) ? ' done' : ''}" data-c="${esc(c)}" aria-label="Continue reading" title="${isDone(posOf(c)) ? 'Open the next chapter' : 'Continue reading'}">${isDone(posOf(c)) ? '✓' : '▶'} ${esc(c.slice(pre.length))}</button>`
        : '';
};
function paintProg() {
    // refresh the bars / badges of the cards on screen (after reading)
    document.querySelectorAll('.card[data-p]').forEach((c) => {
        const th = c.querySelector('.th,.fth');
        if (!th) return;
        th.querySelectorAll('.rbar,.rdb,.rcont').forEach((x) => x.remove());
        const h = progHTML(c.dataset.p) + contHTML(c.dataset.p);
        if (h) th.insertAdjacentHTML('beforeend', h);
    });
}
async function resume(c) {
    // series card: open the chapter you were reading (or the one after it, if you finished it)
    let target = c;
    if (isDone(posOf(c))) {
        const d = sortedSib(await getJSON('api/chapter.php?path=' + q(c))),
            i = d.siblings ? d.siblings.indexOf(d.title) : -1;
        if (i >= 0 && d.siblings[i + 1] != null) target = join(parentOf(c), d.siblings[i + 1]);
    }
    location.hash = '#o=' + q(target);
}

/* ---------- reader ---------- */
let seq = null,
    pageIO = null,
    imgs = [],
    posT = 0,
    uiT = 0,
    restoring = false,
    scrolled = false,
    quietUntil = 0,
    pf = [],
    pfFor = '';
const hasAR = typeof CSS !== 'undefined' && !!CSS.supports && CSS.supports('aspect-ratio', '1 / 1');
function teardown() {
    seq?.stop();
    seq = null;
    pageIO?.disconnect();
    pageIO = null;
    imgs = [];
    restoring = false;
    canvas.innerHTML = '';
} // frees every decoded page
async function restorePage(pg, opts = {}) {
    // saved position / bookmark: bring one page into view without loading the whole prefix first
    if (!imgs[pg]) return false;
    const alive = opts.alive || (() => true);
    restoring = true;
    if (seq) {
        if (opts.at) seq.at(pg);
        seq.show(imgs[pg]);
        await Promise.race([seq.when(pg), new Promise((r) => setTimeout(r, 25000))]);
        await imgs[pg].decode().catch(() => {});
    } else {
        const near = imgs.slice(pg, Math.min(imgs.length, pg + 2)),
            pin = () => {
                if (restoring && imgs[pg]) imgs[pg].scrollIntoView();
            };
        const oa = reader.style.overflowAnchor;
        reader.style.overflowAnchor = 'none'; // keep the page still while it and its neighbour load
        try {
            near.forEach((i) => {
                i.addEventListener('load', pin, { once: true });
                i.src = i.dataset.src;
            });
            imgs[pg].scrollIntoView(); // start at the page straight away; the placeholder pages above stay as they are until needed
            await Promise.race([Promise.all(near.map((i) => i.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 5000))]);
        } finally {
            reader.style.overflowAnchor = oa;
        }
    }
    if (!alive() || !imgs[pg]) return false;
    imgs[pg].scrollIntoView();
    restoring = false;
    quietUntil = Date.now() + 600;
    paintPage();
    return true;
}
function curPage() {
    // index of the picture at the top of the screen
    if (!imgs.length) return 0;
    let lo = 0,
        hi = imgs.length - 1;
    const y = reader.scrollTop + 10;
    while (lo < hi) {
        const m = (lo + hi) >> 1;
        imgs[m].offsetTop + imgs[m].offsetHeight < y ? (lo = m + 1) : (hi = m);
    }
    return lo;
}
function savePos() {
    if (cur && imgs.length && !restoring && scrolled) setPos(cur.path, atEnd() ? imgs.length - 1 : curPage(), imgs.length);
} // (at the very bottom = last page, even when it is a short one)   // (an untouched chapter never overwrites a saved position)
function readPct() {
    // how much of the chapter is behind you: page number + how far into the current page, 100 % at the bottom
    if (!imgs.length) return 0;
    if (atEnd()) return 100;
    const i = curPage(),
        im = imgs[i],
        f = im.offsetHeight ? clampN((reader.scrollTop - im.offsetTop) / im.offsetHeight, 0, 1) : 0;
    return Math.min(99, Math.round((100 * (i + f)) / imgs.length));
}
function paintPage() {
    if (cur && imgs.length) {
        if (seq && !restoring) seq.at(curPage());
        const pc = readPct(),
            b = $('currentChapterDisplay');
        b.textContent = cur.title + ' · ' + (curPage() + 1) + '/' + imgs.length + ' · ' + pc + '%';
        b.style.setProperty('--rp', pc + '%');
    }
}
async function prefetchCheck() {
    // near the end of a chapter: warm the cache with the first pictures of the next one
    if (!cur || !hasNext() || pfFor === cur.path || curPage() < imgs.length - 4) return;
    pfFor = cur.path;
    const d = await getJSON('api/chapter.php?path=' + q(join(cur.parent, cur.sib[cur.idx + 1])));
    pf = (d.pages || [])
        .filter((u) => !/\.pdf$/i.test(u))
        .slice(0, d.ds || seq ? 1 : 3)
        .map((u) => {
            const im = new Image();
            im.src = '../' + u;
            return im;
        });
}
async function openReader(p, tok = rTok) {
    if (cur && cur.path === p && reading()) {
        skipDir = 0;
        return;
    }
    const d = sortedSib(await getJSON('api/chapter.php?path=' + q(p)), p);
    if (tok !== rTok) return; // the user already went somewhere else
    if (d.error === 'Network error') {
        skipDir = 0;
        if (cur) cur.want = '';
        return loadFail(
            'Could not load the chapter',
            () => openReader(p, rTok),
            () => nav({ b: L.ready ? L.path : parentOf(p) }, true),
        );
    }
    if (d.hidden) {
        skipDir = 0;
        if (cur) cur.want = '';
        toast('That is hidden. Untick it in Filters to open it.');
        return nav({}, true);
    }
    if (d.error) {
        skipDir = 0;
        if (cur) cur.want = '';
        toast('That chapter no longer exists.');
        forgetPos(p);
        loadState();
        return nav({ b: L.ready ? L.path : parentOf(p) }, true);
    }
    if (!d.pages.length) {
        // empty folder (e.g. "Extras"): keep going the way the user was stepping, otherwise stay where we were
        const par = parentOf(p),
            i = d.siblings.indexOf(d.title),
            nx = skipDir && i >= 0 ? d.siblings[i + skipDir] : null;
        if (nx != null) return nav({ b: par, r: join(par, nx) }, true);
        skipDir = 0;
        toast('That chapter has no pages (empty folder).');
        if (cur) {
            cur.want = '';
            return nav({ b: cur.parent, r: cur.path }, true);
        }
        loadState();
        return nav({ b: L.ready ? L.path : par }, true);
    }
    skipDir = 0;
    const parent = parentOf(p);
    d.siblings = d.siblings.filter((n) => n === d.title || !isHid(join(parent, n)));
    if (L.path !== parent) {
        if (!(await showListing(parent))) return;
    }
    if (keepAuto) keepAuto = false;
    else setAuto(false); // auto-scroll stays on when you go to the next/previous chapter, not when you reopen one
    endCount = 0;
    endClock = 0;
    cur = { path: p, title: disp(d.title), parent, sib: d.siblings, idx: d.siblings.indexOf(d.title), want: '' };
    postJSON('api/state.php?a=seen', { path: p }).then(async () => {
        if (S.view === 'recent') {
            await loadState();
            renderMain();
        }
    });
    document.querySelectorAll('.card.active').forEach((c) => c.classList.remove('active'));
    document.querySelectorAll(`.card[data-p="${CSS.escape(p)}"]`).forEach((c) => c.classList.add('active'));
    $('currentChapterDisplay').textContent = disp(d.title);
    $('currentChapterDisplay').title = disp(d.title);
    $('currentChapterDisplay').style.setProperty('--rp', '0%');
    $('prevChapterBtn').disabled = cur.idx <= 0;
    $('nextChapterBtn').disabled = !hasNext();
    $('zipBtn').href = 'api/zip.php?folder=' + q('storage/manga/' + p);
    $('zipBtn').setAttribute('download', ARC_EXT.test(d.title) ? d.title : d.title + '.zip');
    $('zipBtn').classList.remove('disabled');

    teardown();
    reader.hidden = false;
    $('rclose').hidden = false;
    body.classList.add('reading', 'lock');
    reader.scrollTop = 0;
    scrolled = false;
    quietUntil = Date.now() + 500;
    // pages far from the screen are unloaded again, so long galleries don't eat the phone's memory
    pageIO = new IntersectionObserver(
        (es) =>
            es.forEach((en) => {
                const im = en.target;
                if (en.isIntersecting) {
                    if (!im.getAttribute('src')) {
                        if (seq) {
                            if (!restoring) seq.show(im);
                        } else if (!restoring) im.src = im.dataset.src;
                    }
                } // Settings > Loading: "one after another" fetches the pages itself
                else if ((seq && seq.hide(im)) || (im.getAttribute('src') && im.complete && im.naturalHeight)) {
                    if (hasAR) {
                        im.style.aspectRatio = im.naturalWidth + ' / ' + im.naturalHeight;
                        im.style.minHeight = '0';
                    } // keeps its height even when the page width (zoom) changes
                    else im.style.height = im.clientHeight + 'px';
                    im.removeAttribute('src');
                }
            }),
        { root: reader, rootMargin: (d.ds ? '120%' : '250%') + ' 0px' },
    );
    const frag = document.createDocumentFragment();
    d.pages.forEach((u) => {
        if (u.toLowerCase().endsWith('.pdf')) {
            const f = document.createElement('iframe');
            f.loading = 'lazy';
            f.src = '../' + u;
            f.className = 'pdf-frame';
            frag.appendChild(f);
            return;
        }
        const im = new Image();
        im.className = 'manga-page';
        im.decoding = 'async';
        im.alt = '';
        im.dataset.src = '../' + u;
        im.onload = () => {
            im.style.height = '';
            im.style.aspectRatio = '';
            im.style.minHeight = '';
        };
        frag.appendChild(im);
        imgs.push(im);
        pageIO.observe(im);
    });
    if (hasNext()) {
        const c = document.createElement('div');
        c.className = 'next-chapter-card';
        const b = document.createElement('button');
        b.textContent = '▶ Next: ' + disp(d.siblings[cur.idx + 1]);
        b.onclick = () => step(1);
        c.appendChild(b);
        frag.appendChild(c);
    }
    canvas.appendChild(frag);
    if (innerWidth <= 900) closeDrawer();
    const z = posOf(p);
    let saved = z && !isDone(z) ? z.pg : 0; // continue where you stopped (a finished chapter starts from the top again)
    if (BMGO && BMGO.path === p) {
        saved = Math.min(BMGO.p, imgs.length - 1);
        BMGO = null;
    } // ... unless a bookmark was chosen in the overview
    seq = (window.HubLoad && HubLoad.seq(imgs, { par: HubLoad.cfg().pagePar, start: saved })) || null; // pages one after another, from where you continue (null = the normal way)
    if (seq && HubLoad.cfg().gate) seq.gate({ onBack: () => $('rclose').click() }); // "Loading  0 / N pages  [Skip loading]"
    setPos(p, z ? z.pg : 0, imgs.length);
    paintPage();
    bmLoad();
    if (saved > 0 && imgs[saved]) {
        if (!(await restorePage(saved, { alive: () => tok === rTok && cur && cur.path === p }))) return; // another chapter owns the screen now (imgs is not ours any more)
        // While we jumped, the observer's "this page is on screen" messages were ignored (restoring) and it only talks again when something CHANGES,
        // so the pages around the start page were fetched but never shown. Observing again makes it report the current state once more.
        requestAnimationFrame(() => {
            if (tok !== rTok || !cur || cur.path !== p || !pageIO) return;
            imgs.forEach((im) => {
                pageIO.unobserve(im);
                pageIO.observe(im);
            });
        });
    }
}
function closeReader() {
    if (!reading()) return;
    savePos();
    setAuto(false);
    reader.hidden = true;
    $('rclose').hidden = true;
    $('rsettings').hidden = true;
    body.classList.remove('reading', 'lock');
    teardown();
    cur = null;
    $('currentChapterDisplay').textContent = 'No Chapter Loaded';
    $('currentChapterDisplay').style.setProperty('--rp', '0%');
    $('zipBtn').classList.add('disabled');
    document.querySelectorAll('.card.active').forEach((c) => c.classList.remove('active'));
    paintProg();
}
const step = (dir) => {
    if (!cur || cur.sib[cur.idx + dir] == null) return;
    const want = join(cur.parent, cur.sib[cur.idx + dir]);
    if (cur.want === want) return; // already on its way
    savePos();
    cur.want = want;
    skipDir = dir;
    keepAuto = autoOn;
    nav({ b: cur.parent, r: want }, true);
};
$('prevChapterBtn').onclick = () => step(-1);
$('nextChapterBtn').onclick = () => step(1);
$('rclose').onclick = () => nav({ b: cur ? cur.parent : L.path }, true); // close the chapter only: to its series (Back is the other button)   // came from a list = Back, otherwise (reload, bookmark, drawer) go to the list
canvas.onclick = (e) => {
    if (e.target === canvas) $('rclose').click();
}; // click the side space = go back

reader.addEventListener(
    'scroll',
    () => {
        $('scrollTopBtn').classList.toggle('show', reader.scrollTop > 600);
        if (!atEnd()) endCount = 0;
        if (!cur) return;
        if (Date.now() > quietUntil) scrolled = true;
        if (RS.nextN === 0 && RS.next && scrolled && !restoring && Date.now() > quietUntil && atEnd() && hasNext()) countEnd(true); // 0 = no extra scrolls needed
        if (!uiT)
            uiT = setTimeout(() => {
                uiT = 0;
                paintPage();
            }, 120);
        if (posT) return;
        posT = setTimeout(() => {
            posT = 0;
            savePos();
            prefetchCheck();
        }, 400); // remember the page you are on
    },
    { passive: true },
);
$('scrollTopBtn').onclick = () => reader.scrollTo({ top: 0, behavior: 'smooth' });
