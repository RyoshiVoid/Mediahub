/* ---------- series page header: cover, title, chapters / pages, Start / Continue.  Also the category bar (how loose chapters are grouped) ---------- */
const CAPN = () => (matchMedia('(max-width: 700px)').matches ? 4 : 6); // chapters shown before "Show more": 4 on a phone, 6 on a computer
const chHash = (p) => '#b=' + q(parentOf(p)) + '&g=' + q(p.split('/').pop());
const topOfPage = () => {
    $('mlay').scrollTop = 0;
    scrollTo(0, 0);
}; // the header card scrolls inside #mlay on a phone: open every chapter / series at its top
$('cmore').onclick = () => {
    L.pgAll = !L.pgAll;
    renderMain();
}; // gallery page: the first 4 / 6 pages, this shows the rest
function renderSch() {
    // chapter list under the header of a chapter page: the next chapters of its series (or more by the same artist)
    const el = $('sch'),
        s = L.ginfo;
    if (!(L.gname && s)) {
        el.hidden = true;
        return;
    }
    const se = s.series,
        src = se
            ? { label: 'Chapters', list: se.list }
            : s.related && s.related.list && s.related.list.length
              ? s.related
              : { label: 'Chapters', list: [{ path: s.path, title: s.title, pages: s.pages }] };
    if (!src || !src.list || !src.list.length) {
        el.hidden = true;
        return;
    }
    const list = src.list.filter((c) => !isHid(c.path));
    el.hidden = false;
    el.innerHTML = `<h3>${esc(src.label)} <small>${list.length}</small></h3><div class="chl">${list.map((c) => `<a class="chi${c.path === s.path ? ' cur' : ''}" href="${chHash(c.path)}"><img loading="lazy" src="api/cover.php?path=${q(c.path)}" alt="" onerror="this.classList.add('x')"><span>${esc(disp(c.title))}<small>${c.pages} page${c.pages === 1 ? '' : 's'}</small></span></a>`).join('')}</div>`;
    const box = el.querySelector('.chl'),
        cu = el.querySelector('.chi.cur');
    if (cu) box.scrollTop = Math.max(0, cu.offsetTop - box.offsetTop - 4); // a 2 row window onto all chapters, already at this one
}
const upName = (p) => {
    const n = (window.MUP || {})[p.split('/')[0]];
    return n && (window.HUB_USERS || {})[n] ? n : window.HUB_OWNER;
};
const upLink = (n) => {
    const id = (window.HUB_USERS || {})[n];
    return `<a class="upby" href="../profile.php${id ? '?u=' + id : ''}">${esc(n)}</a>`;
};
let sinfoKey = '',
    sinfoTok = 0,
    DIRECT = get('mdirect', '0') === '1';
let ccKey = '';
async function updateComments() {
    // threads under the header: a chapter page = this chapter + its series; a series page = the series (ids, so they survive renames / moves)
    if (!(window.HubComments && window.HubAU && HubAU.acct && HubAU.acct.on)) return;
    let plan = [];
    if (L.gname && L.ginfo) {
        const s = L.ginfo;
        if (s.id) plan.push({ scope: 'mchapter', target: s.id, title: s.series ? 'Chapter comments' : 'Comments' });
        if (s.series && s.series.id) plan.push({ scope: 'mseries', target: s.series.id, title: 'Series comments' });
    } else if (L.vid) plan.push({ scope: 'mseries', target: L.vid, title: 'Series comments' });
    else if (L.path && L.path.includes('/') && L.dirs.length && !L.coll && $('sinfo') && !$('sinfo').hidden) {
        const k = 'sid|' + L.path;
        if (L.sidKey !== k) {
            const r = await getJSON('api/library.php?a=nodeid&path=' + q(L.path));
            L.sidKey = k;
            L.sid = r.kind === 'series' ? r.id : 0;
        }
        if (L.sid) plan.push({ scope: 'mseries', target: L.sid, title: 'Series comments' });
    }
    const key = plan.map((x) => x.scope + x.target).join(',') + '|' + L.path;
    if (key === ccKey) return;
    ccKey = key;
    ['mc1', 'mc2'].forEach((id, i) => (plan[i] ? HubComments.mount($(id), plan[i]) : HubComments.unmount($(id))));
}
async function renderInfo() {
    await renderInfo0();
    updateComments().catch(() => {});
}
async function renderInfo0() {
    const el = $('sinfo'),
        key = L.path + '|' + L.vid,
        t = ++sinfoTok;
    if (sinfoKey === key && !el.hidden) return;
    let d = null;
    if (L.gname && L.ginfo) {
        const s = L.ginfo,
            m = s.meta || {},
            pos = posOf(s.path);
        const rows = [
            ['Artist', m.artist],
            ['Circle', m.circle],
            ['Parody', m.parody],
            ['Language', m.lang],
            ['Translated by', m.group],
            ['Event', m.event],
            ['ID', m.id],
            ['Flags', (m.flags || []).join(', ')],
            ['Uploaded by', upName(s.path)],
        ].filter((x) => x[1]);
        sinfoKey = key;
        el.hidden = false;
        el.className = 'sinfo';
        const se = s.series,
            chH = (c) => chHash(c.path);
        const strip = se
            ? `<div class="si-s"><a href="${se.path ? '#b=' + q(se.path) : '#b=' + q(se.cat) + '&v=' + se.id}">${esc(disp(se.title))}</a><span>${se.index ? 'chapter ' + se.index + ' of ' + se.total : ''}</span>${se.prev ? `<a class="sn" href="${chH(se.prev)}" title="${esc(se.prev.title)}">‹ Previous</a>` : ''}${se.next ? `<a class="sn" href="${chH(se.next)}" title="${esc(se.next.title)}">Next ›</a>` : ''}</div>`
            : `<div class="si-s"><a href="#b=${q(s.path.includes('/') ? s.path.split('/')[0] : '')}">${esc(s.path.includes('/') ? s.path.split('/')[0] : 'Library')}</a><span>single chapter · chapter 1 of 1</span></div>`; // the series this chapter belongs to; a chapter that sits alone in its category is a series of one, so it gets the same strip
        el.innerHTML = `<div class="si-c"><img src="${s.cover ? esc('../' + s.cover) : 'api/cover.php?path=' + q(s.path)}" alt="" onerror="this.classList.add('x')"></div><div class="si-b">${strip}<h2>${esc(s.title)}</h2>${rows.length ? `<dl class="si-m">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${k === 'Uploaded by' ? upLink(v) : esc(String(v))}</dd>`).join('')}</dl>` : ''}<p>${s.pages} page${s.pages === 1 ? '' : 's'}</p><div class="si-a"><button type="button" id="gread" class="pri">${pos && !isDone(pos) && pos.pg > 0 ? 'Read from the start' : 'Read'}</button>${pos && !isDone(pos) && pos.pg > 0 ? `<button type="button" id="gcont">Continue · page ${pos.pg + 1}</button>` : ''}<a class="si-dl" href="api/zip.php?folder=${q(s.path)}">Download .zip</a></div></div>`;
        $('gread').onclick = () => {
            BMGO = { path: s.path, p: 0 };
            location.hash = '#o=' + q(s.path);
        };
        if ($('gcont'))
            $('gcont').onclick = () => {
                location.hash = '#o=' + q(s.path);
            };
        return;
    }
    if (L.vid && L.vinfo) {
        const s = L.vinfo;
        d = {
            title: s.title,
            cover: s.cover ? '../' + s.cover : s.list[0] ? 'api/cover.php?path=' + q(s.list[0].path) : '',
            chapters: s.chapters,
            pages: s.pages,
            note: 'grouped by name',
            paths: s.list.map((c) => c.path),
            first: s.list[0] && s.list[0].path,
        };
    } else if (L.path.includes('/') && L.dirs.length && !L.coll) {
        // (a folder named like a franchise / character is a collection of separate galleries: no series header)
        const i = await getJSON('api/info.php?path=' + q(L.path));
        if (t !== sinfoTok) return;
        if (i.kind === 'series')
            d = {
                title: L.path.split('/').pop(),
                cover: 'api/cover.php?path=' + q(L.path),
                chapters: i.chapters,
                pages: i.pages,
                paths: null,
                first: i.first ? join(L.path, i.first) : null,
                prefix: L.path + '/',
            };
    }
    if (t !== sinfoTok) return;
    if (!d) {
        // top level of a category: only the grouping switch
        if (L.path && !L.path.includes('/')) {
            const c = await getJSON('api/library.php?a=cats');
            if (t !== sinfoTok) return;
            const m = ((c.cats || []).find((x) => x.name === L.path) || {}).mode;
            if (m) {
                sinfoKey = key;
                el.hidden = false;
                el.className = 'sbar';
                el.innerHTML = `<span>${m === 'series' ? 'Loose chapters like “Title 1”, “Title ch2” are grouped into one series.' : 'Every folder is shown on its own (gallery mode).'}</span><button type="button" id="simode">${m === 'series' ? 'Show every folder on its own' : 'Group loose chapters'}</button>`;
                $('simode').onclick = async () => {
                    $('simode').disabled = true;
                    const r = await postJSON('api/library.php?a=setmode', { cat: L.path, mode: m === 'series' ? 'gallery' : 'series' });
                    if (r.error) toast('⚠ ' + r.error);
                    L.ready = false;
                    sinfoKey = '';
                    route();
                };
                return;
            }
        }
        el.hidden = true;
        sinfoKey = '';
        return;
    }
    sinfoKey = key;
    el.hidden = false;
    el.className = 'sinfo';
    const cont = d.paths ? posIdx.find((x) => d.paths.includes(x)) : posIdx.find((x) => x.startsWith(d.prefix));
    el.innerHTML = `<div class="si-c"><img src="${esc(d.cover)}" alt="" onerror="this.classList.add('x')"></div><div class="si-b"><h2>${esc(disp(d.title))}</h2><p>${d.chapters} chapter${d.chapters === 1 ? '' : 's'} · ${d.pages} page${d.pages === 1 ? '' : 's'}${d.note ? ' · ' + d.note : ''}</p>${window.HUB_OWNER ? `<p>Uploaded by ${upLink(upName(L.path))}</p>` : ''}<div class="si-a">${cont ? `<button type="button" id="sicont" class="pri">${isDone(posOf(cont)) ? 'Next chapter' : 'Continue'} · ${esc(cont.split('/').pop())}</button>` : ''}${d.first ? `<button type="button" id="sifirst"${cont ? '' : ' class="pri"'}>Start from the first chapter</button>` : ''}<button type="button" id="sidirect" title="Chapters of a series can open their own page (info + pages) or go straight to the reader">${DIRECT ? 'Chapters: straight to the reader' : 'Chapters: open their page'}</button></div></div>`;
    $('sidirect').onclick = () => {
        DIRECT = !DIRECT;
        store('mdirect', DIRECT ? '1' : '0');
        sinfoKey = '';
        renderMain();
    };
    if (cont) $('sicont').onclick = () => resume(cont);
    if (d.first)
        $('sifirst').onclick = () => {
            location.hash = '#o=' + q(d.first);
        };
}
mgrid.addEventListener('click', (e) => {
    // a page thumbnail of the gallery page opens the reader at that page
    const c = e.target.closest('.pcard');
    if (!c || !L.ginfo) return;
    e.preventDefault();
    BMGO = { path: L.ginfo.path, p: +c.dataset.pg };
    location.hash = '#o=' + q(L.ginfo.path);
});
async function showListing(b) {
    const t = rTok; // a newer navigation started while we waited = this answer is stale
    $('scanCount').textContent = 'Loading…';
    const d = await getJSON('api/browse.php?path=' + q(b));
    if (t !== rTok) return false;
    if (d.error === 'Network error') {
        $('scanCount').textContent = 'No connection';
        loadFail(
            'Could not load the list',
            () => route(),
            () => b && nav({ b: '' }, true),
        );
        return false;
    }
    if (d.error) {
        $('scanCount').textContent = d.error;
        if (b) nav({ b: '' }, true);
        else mgrid.innerHTML = `<div class="fmsg">${esc(d.error)}. Check that storage/manga exists.</div>`;
        return false;
    }
    const vs = nul(),
        gal = nul(); // category level: loose chapters that belong together become one card (api/library.php decides; nothing moves on disk)
    if (b && !b.includes('/')) {
        const g = await getJSON('api/library.php?a=cat&name=' + q(b));
        if (t !== rTok) return false;
        const hide = new Set();
        for (const it of g.items || [])
            if (it.kind === 'vseries' && it.members && !d.dirs.includes(it.title)) {
                if (it.cover) it.cover = '../' + it.cover;
                vs[it.title] = it;
                it.members.forEach((m) => hide.add(m));
            }
        d.dirs = d.dirs.filter((n) => !hide.has(n)).concat(Object.keys(vs));
    }
    let coll = false;
    {
        const k = await getJSON('api/library.php?a=kids&path=' + q(b));
        if (t !== rTok) return false;
        Object.assign(gal, k.kids || {});
        coll = !!k.collection;
    } // which of these folders are chapters (they open the chapter page)
    d.dirs = orderDirs(d.dirs); // [numbers] in a name only help searching, they are not part of the order
    L = {
        path: b,
        dirs: d.dirs,
        manual: mnl(d.manual),
        ready: true,
        dict: d.dict || {},
        coll,
        vs,
        gal,
        vid: 0,
        vmem: [],
        vinfo: null,
        gname: '',
        ginfo: null,
    };
    S.q = '';
    S.tags.clear();
    S.view = 'lib';
    S.status = '';
    $('msearch').value = '';
    $('chapterSearch').value = '';
    msug.hidden = true;
    if (PEND && (PEND.path || '') === b) {
        const c = PEND;
        PEND = null;
        S.q = c.q || '';
        S.tags = new Set(c.tags || []);
        S.view = c.view || 'lib';
        S.status = c.status || '';
        if (c.sort != null) S.sort = c.sort;
        $('msearch').value = S.q;
        paintViews();
    } // a collection that lives in another folder: now that the folder is open, its search is applied
    derive();
    renderCrumbs();
    renderMain();
    renderDrawer();
    topOfPage();
    $('scanCount').textContent = `${d.dirs.length} folders`;
    return true;
}
async function route() {
    const tok = ++rTok; // every await below checks it: only the newest navigation may touch the screen (older answers used to win when they arrived last)
    const h = new URLSearchParams(location.hash.slice(1)),
        o = h.get('o'),
        b = h.get('b') || '',
        r = h.get('r'),
        v = +h.get('v') || 0,
        g = h.get('g') || '';
    if (o) {
        // a card was clicked: folders with sub-folders open as a list, folders with pictures open the reader
        const d = await getJSON('api/browse.php?path=' + q(o));
        if (tok !== rTok) return;
        if (d.error) {
            toast('That folder no longer exists.');
            loadState();
            return nav({ b: '' }, true);
        }
        return d.dirs.length || !d.imgs ? nav({ b: o }, true) : nav({ b: parentOf(o), r: o }, true);
    }
    if (!L.ready || L.path !== b) {
        if (!(await showListing(b))) return;
    }
    if (tok !== rTok) return;
    if ((L.vid || 0) !== v) {
        // #b=<category>&v=<id>: the chapters of one grouped series
        L.vid = 0;
        L.vmem = [];
        L.vinfo = null;
        L.showAll = false;
        if (v) {
            const s = await getJSON('api/library.php?a=series&id=' + v);
            if (tok !== rTok) return;
            if (s.list) {
                L.vid = v;
                L.vinfo = s;
                L.vmem = s.list.map((c) => c.path.split('/').pop());
            }
        }
        sinfoKey = '';
        renderMain();
        topOfPage();
    }
    if ((L.gname || '') !== g) {
        // #b=<category>&g=<folder>: the page of one gallery / single chapter
        L.gname = '';
        L.ginfo = null;
        L.pgAll = false;
        if (g && L.gal && L.gal[g]) {
            const s = await getJSON('api/library.php?a=chapter&path=' + q(join(L.path, g)));
            if (tok !== rTok) return;
            if (s.kind === 'gallery') {
                L.gname = g;
                L.ginfo = s;
            }
        }
        sinfoKey = '';
        renderMain();
        topOfPage();
    }
    r ? await openReader(r, tok) : $('reader').hidden ? closeReader() : await Smooth.close(closeReader); // the closing animation only when the reader is really open
    if (tok === rTok && !selfNav) store('mlast', location.hash);
}
addEventListener('hashchange', (e) => {
    if (selfNav) selfNav = false;
    else if (history.state == null) {
        // a new history entry made by clicking a card: remember whether the page before it was a list. Then X can go Back (no duplicate entries, no old chapter coming back)
        try {
            if (/(^|&)o=/.test(new URL(e.newURL).hash.slice(1)))
                history.replaceState({ fl: !new URLSearchParams(new URL(e.oldURL).hash.slice(1)).has('r') }, '');
        } catch (x) {}
    }
    route();
});

/* ---------- reader settings: scroll size, auto-scroll, auto next chapter (all remembered) ---------- */
const RS = {
    size: clampN(+get('ms_size', 25), 0, 100),
    spd: clampN(+get('ms_spd', 1), 1, 10),
    next: get('ms_next', '1') === '1',
    nextN: Math.round(clampN(+get('ms_nextn', 3), 0, 10)),
};
let autoOn = false,
    keepAuto = false,
    raf = 0,
    lastTs = 0,
    acc = 0,
    endCount = 0,
    endT = 0,
    endClock = 0,
    lastCount = 0;
const reading = () => !reader.hidden;
const atEnd = () => reader.scrollTop >= reader.scrollHeight - reader.clientHeight - 2;
const pageStep = () => (reader.clientHeight * RS.size) / 100;
function paintRS() {
    $('sizeNum').value = RS.size;
    $('sizeRange').value = RS.size;
    $('spdNum').value = RS.spd;
    $('spdRange').value = RS.spd;
    $('nextNum').value = RS.nextN;
    $('autoTog').classList.toggle('on', autoOn);
    $('autoTog').setAttribute('aria-pressed', autoOn);
    $('nextTog').classList.toggle('on', RS.next);
    $('nextTog').setAttribute('aria-pressed', RS.next);
    $('autoBtn').classList.toggle('on', autoOn);
    icon($('autoBtn'), autoOn ? 'pause' : 'play');
}
const setSize = (v) => {
    RS.size = clampN(Math.round(v), 0, 100);
    store('ms_size', RS.size);
    paintRS();
};
const setSpd = (v) => {
    RS.spd = clampN(Math.round(v * 2) / 2, 1, 10);
    store('ms_spd', RS.spd);
    paintRS();
};
const setNextN = (v) => {
    RS.nextN = Math.round(clampN(v, 0, 10));
    store('ms_nextn', RS.nextN);
    paintRS();
};
function setAuto(on) {
    autoOn = on && reading();
    paintRS();
    if (autoOn && !raf) {
        lastTs = 0;
        acc = 0;
        raf = requestAnimationFrame(tick);
    }
}
function tick(ts) {
    // smooth auto-scroll: speed x (scroll size) per second
    if (!autoOn || !reading()) {
        raf = 0;
        return;
    }
    const dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0;
    lastTs = ts;
    if (atEnd()) {
        endClock += dt;
        if (endClock >= 1) {
            endClock = 0;
            countEnd(true);
        }
        if (!RS.next || !hasNext()) {
            setAuto(false);
            raf = 0;
            return;
        }
    } else endClock = 0;
    acc += dt * RS.spd * pageStep();
    const whole = Math.floor(acc);
    if (whole >= 1) {
        reader.scrollTop += whole;
        acc -= whole;
    }
    raf = requestAnimationFrame(tick);
}
const hasNext = () => cur && cur.idx >= 0 && cur.idx < cur.sib.length - 1;
function countEnd(force) {
    // each try to scroll past the last page counts; after N tries the next chapter opens
    if (!RS.next || !hasNext() || (cur && cur.want)) return;
    const now = Date.now();
    if (!force && now - lastCount < 450) return;
    lastCount = now;
    endCount++;
    clearTimeout(endT);
    endT = setTimeout(() => (endCount = 0), 4000);
    if (endCount >= RS.nextN) {
        endCount = 0;
        toast('Next chapter…');
        step(1);
    } else {
        const left = RS.nextN - endCount;
        toast(`Scroll ${left} more time${left > 1 ? 's' : ''} for the next chapter`);
    }
}
function scrollStep(dir) {
    const px = pageStep() * dir;
    if (px) reader.scrollBy({ top: px, behavior: 'smooth' });
}
$('sUp').onclick = () => setSize(RS.size + 5);
$('sDown').onclick = () => setSize(RS.size - 5); // these change the NUMBER (5 each); the arrow keys do the scrolling
$('sizeRange').oninput = (e) => setSize(+e.target.value);
$('sizeNum').onchange = (e) => {
    setSize(+e.target.value);
    e.target.blur();
};
$('spdRange').oninput = (e) => setSpd(+e.target.value);
$('spdDown').onclick = () => setSpd(RS.spd - 0.5);
$('spdUp').onclick = () => setSpd(RS.spd + 0.5); // 0.5 each
$('spdNum').onchange = (e) => {
    setSpd(+e.target.value);
    e.target.blur();
};
$('nextNum').onchange = (e) => {
    setNextN(+e.target.value);
    e.target.blur();
};
$('autoTog').onclick = $('autoBtn').onclick = () => setAuto(!autoOn);
$('nextTog').onclick = () => {
    RS.next = !RS.next;
    store('ms_next', RS.next ? 1 : 0);
    paintRS();
};
$('setBtn').onclick = () => {
    $('rsettings').hidden = !$('rsettings').hidden;
};
document.addEventListener('pointerdown', (e) => {
    if (!$('rsettings').hidden && !e.target.closest('#rsettings,#setBtn')) $('rsettings').hidden = true;
});
reader.addEventListener(
    'wheel',
    (e) => {
        if (e.deltaY > 0 && atEnd()) countEnd();
    },
    { passive: true },
);
let ty = 0;
reader.addEventListener(
    'touchstart',
    (e) => {
        ty = e.touches[0].clientY;
    },
    { passive: true },
);
reader.addEventListener(
    'touchend',
    (e) => {
        if (ty - e.changedTouches[0].clientY > 40 && atEnd()) countEnd();
    },
    { passive: true },
);
paintRS();
