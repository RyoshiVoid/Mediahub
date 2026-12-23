document.addEventListener('DOMContentLoaded', () => {
    const $ = id => document.getElementById(id), body = document.body;
    const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
    const q = encodeURIComponent, touch = matchMedia('(pointer:coarse)').matches;
    const getJSON = async u => { try { return await (await fetch(u)).json(); } catch (e) { return {error: 'Network error'}; } };
    const postJSON = async (u, o) => { try { return await (await fetch(u, {method: 'POST', body: new URLSearchParams(o)})).json(); } catch (e) { return {error: 'Network error'}; } };
    const store = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
    const get = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } };
    const icon = (el, n) => el.querySelector('use').setAttribute('href', '#i-' + n);
    const join = (p, n) => (p ? p + '/' : '') + n, parentOf = p => p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
    const slug = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    const clampN = (x, a, b) => Math.max(a, Math.min(b, isFinite(x) ? x : a));
    const ARC_EXT = /\.(cbz|zip)$/i, disp = n => n.replace(ARC_EXT, '');   // .cbz / .zip chapters show without the extension
    const nul = () => Object.create(null), mnl = o => Object.assign(nul(), o || {});   // plain {} breaks on a folder called "constructor" / "toString"
    const fold = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase();   // "pokemon" finds "Pokémon"
    const failed = r => { if (r.error) { toast(r.error === 'Network error' ? 'Could not save - network error.' : r.error); return true; } return false; };
    const MSTATUS = ['Already read', 'Read it now', 'Read it later', 'Dropped', 'Weekly drop', 'For a reread'];
    let toastT; const toast = m => { if (window.VIsland) { VIsland.notify(m); return; } const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 3200); };

    /* ---------- tags from folder names ----------
       ( ) = category · [ ] = language when it is one (otherwise "other": artist, circle, digital…) · { } = normal tags · the rest of the name = a "character" tag.
       "(manhwa, manga)" = two tags. No ( ) at all = General. Text with no letters (years, numbers) never becomes a tag. */
    const LANGS = {};
    for (const [canon, aliases] of Object.entries({
        english: 'en eng', japanese: 'ja jp jpn jap', chinese: 'zh cn chi chs cht zho mandarin cantonese', korean: 'ko kr kor', spanish: 'es esp espanol castellano',
        french: 'fr fra francais', german: 'de ger deutsch', russian: 'ru rus', italian: 'it ita italiano', portuguese: 'pt por portugues brazilian pt-br ptbr',
        thai: 'th', vietnamese: 'vi vn viet', indonesian: 'id indo', malay: 'ms', arabic: 'ar', turkish: 'tr', polish: 'pl', dutch: 'nl', filipino: 'tl tagalog fil',
        hindi: 'hi', hebrew: 'he', greek: 'el', ukrainian: 'uk ukr', czech: 'cs', swedish: 'sv', hungarian: 'hu', romanian: 'ro', persian: 'fa farsi', bengali: 'bn', multilingual: 'multi multi-language'})) {
        LANGS[canon] = canon; aliases.split(' ').forEach(a => LANGS[a] = canon);
    }
    const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '');
    const splitList = t => t.split(/\s*[,;/|]\s*/).map(x => x.trim()).filter(Boolean);
    const CH_TAIL = /[\s._#-]+(?:chapter|chap|ch|episode|ep|volume|vol|v|c)\.?[\s._#-]*\d+(?:\.\d+)?(?:\s*[-~]\s*\d+(?:\.\d+)?)?\s*$/i;
    const NUM_TAIL = /[\s._#-]*\d+(?:\.\d+)?(?:\s*[-~]\s*\d+(?:\.\d+)?)?\s*$/;
    const CODE_T = /^(?:(?:nhentai|nh)[\s#:_-]*)?#?\d+$/i;   // "[177013]", "[nhentai 177013]": a number to find the book by - never a tag
    const CODE_RE = /\s*\[\s*(?:(?:nhentai|nh)[\s#:_-]*|#)?\d+\s*\]\s*/gi, codeless = n => n.replace(CODE_RE, ' ').trim() || n;   // ... and never part of the sort order
    const natCmp = new Intl.Collator(undefined, {numeric: true, sensitivity: 'base'}).compare;
    /* THE chapter / folder order. Used everywhere (the list, the refresh every 30 s, the sibling list that "next chapter" walks): before, the first draw was sorted here
       but the refresh and the reader took the server's own order, so the list jumped as soon as the refresh came. Sort keys are made once per name (it used to run a regex inside every comparison). */
    function orderDirs(list) {
        const k = new Map(); for (const n of list) k.set(n, codeless(n));
        return list.slice().sort((a, b) => natCmp(k.get(a), k.get(b)) || natCmp(a, b) || (a < b ? -1 : a > b ? 1 : 0));
    }
    // Next / Previous chapter follow what is on the screen: with a search or tags active in the folder you opened it from, only the matching folders are stepped through
    // (the open chapter always stays in the list, so its own position is never lost). `p` = path of the chapter the list belongs to.
    const sortedSib = (d, p) => {
        if (!d || !Array.isArray(d.siblings)) return d;
        d.siblings = orderDirs(d.siblings);
        if (p && L.ready && L.path === parentOf(p) && S.view === 'lib' && !L.vid && (S.q.trim() || S.tags.size) && Array.isArray(view)) {
            const keep = new Set(view), f = d.siblings.filter(n => keep.has(n) || n === d.title);
            if (f.length) d.siblings = f;
        }
        return d;
    };
    /* a load that failed because of the connection (not because the folder is gone): say so and offer Retry, never "no longer exists" (that also used to forget your reading position) */
    function loadFail(title, retryFn, backFn) {
        document.querySelectorAll('.hub-gate.lfail').forEach(e => e.remove());
        const el = document.createElement('div'); el.className = 'hub-gate lfail'; el.setAttribute('role', 'alert');
        el.innerHTML = `<div class="gt">${esc(title)}</div><div class="gx">Check the connection, then try again.</div><button type="button" class="gk">Retry</button><button type="button" class="gback">Back</button>`;
        document.body.appendChild(el);
        el.querySelector('.gk').onclick = () => { el.remove(); retryFn(); }; el.querySelector('.gback').onclick = () => { el.remove(); backFn && backFn(); };
        el.querySelector('.gk').focus();
    }
    function parseName(name) {
        name = disp(name);
        const r = {cat: [], lang: [], other: [], tag: [], character: []}, add = (k, s) => { if (s && !r[k].includes(s)) r[k].push(s); };
        for (const m of name.matchAll(/\(([^()]*)\)/g)) for (const t of splitList(m[1])) if (/\p{L}/u.test(t)) add('cat', slug(t));
        for (const m of name.matchAll(/\[([^\[\]]*)\]/g)) for (const t of splitList(m[1])) {
            if (!/\p{L}/u.test(t) || CODE_T.test(t)) continue;
            const l = LANGS[slug(plain(t))] || LANGS[slug(t)]; l ? add('lang', l) : add('other', slug(t));
        }
        for (const m of name.matchAll(/\{([^{}]*)\}/g)) for (const t of splitList(m[1])) if (/\p{L}/u.test(t)) add('tag', slug(t));
        const autos = TT.types.filter(ty => ty.rule && ty.rule !== 'rest');
        for (const ty of autos) { r[ty.id] = []; for (const t of TagTypesUI.evalRule(ty, name, autos)) add(ty.id, t); }   // your own types: signs, words, years, first letter, patterns (Shared/js/tagtypes.js)
        if (!r.cat.length) r.cat.push('general');
        const rest = stripSigns(name).replace(/\s+/g, ' ').trim().replace(CH_TAIL, '').replace(NUM_TAIL, '').trim();
        if (/\p{L}/u.test(rest)) { add('character', slug(rest)); for (const ty of TT.types) if (ty.rule === 'rest') r[ty.id] = [slug(rest)]; }
        return r;
    }

    /* (theme: Shared/js/hub.js sets body.light-mode; the switch lives in the menu drawer) */

    /* ---------- page width ---------- */
    const scaler = $('imageScaler'), scaleN = $('scaleNum');
    const sv = +get('ms_scale', 0); let scale = sv >= 20 && sv <= 100 ? sv : innerWidth <= 600 ? 100 : 60;
    function updateScale(v, keep) { scale = clampN(Math.round(v), 20, 100); scaler.value = scale; scaleN.value = scale; document.documentElement.style.setProperty('--manga-scale', scale + '%'); if (!keep) store('ms_scale', scale); }
    updateScale(scale, true);
    scaler.oninput = e => updateScale(+e.target.value); scaleN.onchange = e => { updateScale(e.target.value === '' ? scale : +e.target.value); e.target.blur(); }; $('zoomInBtn').onclick = () => updateScale(scale + 5); $('zoomOutBtn').onclick = () => updateScale(scale - 5);

    /* ---------- the chapter drawer (right side, same look as the menu drawer; opened from the reader's bar or the menu) ---------- */
    const drawer = $('chapterDrawer'), backdrop = $('drawerBackdrop');
    let drawerBack = null;
    const openDrawer = () => {
        drawerBack = document.activeElement; drawer.classList.add('open'); backdrop.classList.add('show'); drawer.setAttribute('aria-hidden', 'false'); $('drawerBtn').setAttribute('aria-expanded', 'true');
        drawer.inert = false; const a = dgrid.querySelector('.card.active') || $('chapterSearch'); setTimeout(() => { a.scrollIntoView?.({block: 'center'}); (touch ? $('dclose') : a).focus({preventScroll: true}); }, 60);
    };
    const closeDrawer = () => {
        if (!drawer.classList.contains('open')) return;
        drawer.classList.remove('open'); backdrop.classList.remove('show'); drawer.setAttribute('aria-hidden', 'true'); $('drawerBtn').setAttribute('aria-expanded', 'false'); drawer.inert = true;
        if (drawerBack && drawerBack.focus && document.contains(drawerBack)) drawerBack.focus({preventScroll: true});
    };
    drawer.inert = true;   // nothing inside a closed drawer can be tabbed to
    backdrop.onclick = $('dclose').onclick = closeDrawer;
    $('drawerBtn').onclick = () => drawer.classList.contains('open') ? closeDrawer() : openDrawer();

    /* ---------- state ---------- */
    const S = {q: '', tags: new Set(), view: 'lib', status: '', sort: (window.Hub && Hub.cfg.msort) || ''};
    let gOff = {}; try { gOff = JSON.parse(get('ms_goff', '{}')) || {}; } catch (e) {}   // tag groups switched off with their pill
    let L = {path: '', dirs: [], manual: nul(), ready: false}, tagsOf = nul(), TI = nul(), KIND = nul(), AUTOK = nul(), NF = nul(), TF = nul(), view = [], cur = null, NAMES = null, selfNav = false, rTok = 0, skipDir = 0, stTok = 0;
    let ST = {favs: [], recent: []}, FAV = nul();
    const mgrid = $('mgrid'), dgrid = $('folderGrid'), reader = $('reader'), canvas = $('mangaCanvas');

    async function loadState() {
        const t = ++stTok, d = await getJSON('api/state.php?a=get'); if (t !== stTok || d.error || !d.favs) return;   // (an older answer arriving late must not win)
        ST = d; FAV = nul(); d.favs.forEach(f => FAV[f.p] = f.s); paintFavs();
        await loadV(t);
    }
    // favourites / recent can hold grouped series ("Category/Title", nothing on disk): ask which of the short paths are groups, so they show as group cards
    let VMETA = nul();
    async function loadV(t) {
        const c = [...new Set([...ST.favs.map(f => f.p), ...(ST.recent || [])])].filter(p => p.split('/').length === 2 && !(p in VMETA)).slice(0, 200); if (!c.length) return;
        const r = await getJSON('api/library.php?a=vinfo&' + c.map(p => 'p[]=' + encodeURIComponent(p)).join('&')); if (t !== stTok) return;
        c.forEach(p => VMETA[p] = (r.v && r.v[p]) || null);
        if (c.some(p => VMETA[p]) && S.view !== 'lib') renderMain();
    }
    function paintFavs() {   // hearts + status badges on the cards that are on screen
        document.querySelectorAll('.card[data-p]').forEach(c => {
            const p = c.dataset.p, on = p in FAV; c.querySelector('.cfav')?.classList.toggle('on', on); c.querySelector('.stb')?.remove();
            if (on && FAV[p]) (c.querySelector('.th,.fth')).insertAdjacentHTML('beforeend', `<span class="stb">${esc(FAV[p])}</span>`);
        });
    }

    /* ---------- your own tag types (api/tagtypes.php): add / rename / recolour / delete, give any tag a type ---------- */
    const BUILTIN = ['lang', 'cat', 'tag', 'other', 'character', 'manual'], KLABEL = {lang: 'Language', cat: 'Category ( )', tag: 'Tags { }', other: 'Other [ ]', character: 'Character', manual: 'My tags'};
    let TT = {types: [], assign: nul()}, DW = nul();   // DW: tag -> why the name dictionary made it
    const typeOk = a => BUILTIN.includes(a) || TT.types.some(t => t.id === a);
    const kcol = k => (TT.types.find(t => t.id === k) || {}).color || '';
    const ks = k => kcol(k) ? ` style="--k:${kcol(k)}"` : '';
    const klabel = k => KLABEL[k] || (TT.types.find(t => t.id === k) || {}).name || k;
    const setTT = r => { if (r && Array.isArray(r.types)) TT = {types: r.types, assign: Object.assign(nul(), Array.isArray(r.assign) ? {} : r.assign || {})}; return r; };
    const signRe = ty => new RegExp(reEsc(ty.open) + '(.*?)' + reEsc(ty.close), 'g');
    const stripSigns = n => { for (const ty of TT.types) if (ty.rule === 'sign') n = n.replace(signRe(ty), ' '); return n.replace(/\([^()]*\)|\[[^\[\]]*\]|\{[^{}]*\}/g, ' '); };
    const isTitleKind = k => k === 'character' || (TT.types.find(t => t.id === k) || {}).rule === 'rest';   // kinds that are the TITLE (rename only, no delete)
    const signMark = k => { const t = TT.types.find(x => x.id === k); return t && t.rule === 'sign' ? (t.open === t.close ? t.open : t.open + t.close) : ''; };
    const grpOf = k => GRP[k] || (t => t ? [t.open, t.close, signRe(t)] : GRP.cat)(TT.types.find(x => x.id === k));
    const isDerived = k => { const t = TT.types.find(x => x.id === k); return !!t && ['words', 'year', 'initial', 'regex'].includes(t.rule); };   // tags found by a rule anywhere in the name: no folder name to rename, change the rule instead
    const customHelp = k => { const t = TT.types.find(x => x.id === k); if (!t) return ''; const h = (TagTypesUI.RULES.find(r => r[0] === t.rule) || [])[2] || ''; return t.rule === 'sign' ? `Written between ${t.open} ${t.close} in the folder names.` : t.rule === 'rest' ? 'It is the title part of the folder names (without signs and numbers). You can rename it, not delete it.' : t.rule ? `Made by the automatic rule of “${t.name}”: change the rule in ⚙ Types. ${h}` : 'One of your own tags.'; };
    const loadTypes = async () => setTT(await getJSON('api/tagtypes.php'));
    const typeOp = async body => { const r = await postJSON('api/tagtypes.php', body); if (r.error) return r; setTT(r); if (L.ready) { derive(); renderMain(); } return r; };
    function derive() {
        tagsOf = nul(); TI = nul(); KIND = nul(); AUTOK = nul(); NF = nul(); TF = nul(); DW = nul();
        for (const n of L.dirs) for (const [tg, why] of Object.entries((L.dict || {})[n] || {})) if (!DW[tg]) DW[tg] = why;   // reasons of the tags from the name dictionary
        const pri = {lang: 6, cat: 5, tag: 4, other: 3, character: 2, manual: 1};
        for (const n of L.dirs) {
            const t = new Set();   // tags = what YOU gave + what the name dictionary found. Nothing is read out of the folder name any more (the old automatic ( ) [ ] { } tags were removed).
            for (const x of (L.manual[n] || [])) { t.add(x); if (!KIND[x]) KIND[x] = 'manual'; }
            tagsOf[n] = [...t]; NF[n] = fold(disp(n)); TF[n] = tagsOf[n].map(fold); for (const x of t) TI[x] = (TI[x] || 0) + 1;
        }
        for (const x in TI) { AUTOK[x] = KIND[x]; const a = TT.assign[x]; if (a && typeOk(a)) KIND[x] = a; }   // the type YOU chose wins over the automatic one
    }
    const words = () => fold(S.q).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    function applyFilter() {
        const w = words();
        view = L.dirs.filter(n => { const t = tagsOf[n], low = NF[n], tf = TF[n]; return [...S.tags].every(x => t.includes(x)) && w.every(x => low.includes(x) || tf.some(y => y.includes(x))); });
        sortNames(view);
    }
    /* the sort picked in the strip (remembered, Settings > Manga shows the same choice). L.dirs is already in natural A-Z order. */
    function sortNames(list) {
        const p = n => join(L.path, n);
        if (S.sort === 'name-desc') list.reverse();
        else if (S.sort === 'fav') { const f = n => p(n) in FAV ? 0 : 1; list.sort((a, b) => f(a) - f(b)); }   // (Array.sort is stable: A-Z stays inside each group)
        else if (S.sort === 'read' || S.sort === 'unread') {
            const rank = n => { const x = p(n), pre = x + '/', i = posIdx.findIndex(y => y === x || y.startsWith(pre)); return i < 0 ? 1e9 : i; };   // position in the reading history, newest first
            const r = Object.create(null); list.forEach(n => r[n] = rank(n));
            list.sort(S.sort === 'read' ? (a, b) => r[a] - r[b] : (a, b) => (r[a] < 1e9) - (r[b] < 1e9));
        }
        return list;
    }

    /* grids render 40 cards at a time as you scroll (covers load only for what you see) */
    function lazy(cont, root, tpl, step = 40) {
        let items = [], n = 0;
        const io = new IntersectionObserver(en => en[0].isIntersecting && more(), {root, rootMargin: '700px'});
        function more() {
            if (n >= items.length) return;
            io.disconnect(); cont.querySelector('.gsent')?.remove();
            const part = items.slice(n, n + step), base = n; n += part.length;
            cont.insertAdjacentHTML('beforeend', part.map((x, i) => tpl(x, base + i)).join('') + (n < items.length ? '<div class="gsent"></div>' : ''));
            const s = cont.querySelector('.gsent'); if (s) io.observe(s);
            if (cont === mgrid) { paintSel(); pgScan(); }   // freshly drawn cards show whether they are ticked, and get their page count
        }
        return {set(a, empty) { items = a; n = 0; io.disconnect(); cont.innerHTML = a.length ? '' : `<div class="fmsg gmsg">${empty || '<b>Nothing here</b>'}</div>`; more(); }, items: () => items};
    }
    function emptyMsg() {   // what an empty list says depends on why it is empty
        const filt = S.q.trim() || S.tags.size || S.status;
        if (S.view === 'fav' && !filt) return '<b>No favourites yet</b>Tap the heart on a series or chapter to keep it here.';
        if (S.view === 'recent' && !filt) return '<b>Nothing read yet</b>The chapters you open show up here.';
        if (filt) return '<b>Nothing matches</b>' + (S.q.trim() ? 'No folder here is called “' + esc(S.q.trim()) + '”' + (S.tags.size ? ' with these tags' : '') + '. ' : 'No folder here has all of these tags. ') + '<button type="button" data-clear>Clear search and filters</button>';
        return L.path ? '<b>This folder is empty</b>Put chapter folders or .cbz files into it.' : '<b>The library is empty</b>Put your manga folders into <code>storage/manga</code>, then use Refresh in the menu.';
    }
    /* page counts (bottom right of a card): asked for in small batches for the cards that were drawn, the server keeps them cached per folder */
    const PG = Object.create(null); let pgT = 0, pgBusy = false;
    const pgFmt = n => n >= 10000 ? Math.round(n / 1000) + 'k' : n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'k' : String(n);
    const pgBadge = p => { const c = PG[p]; if (!c || !(c.pages > 0)) return ''; const tip = `${c.pages} page${c.pages === 1 ? '' : 's'}${c.chapters ? ' · ' + c.chapters + ' chapter' + (c.chapters === 1 ? '' : 's') : ''}${c.partial ? ' (counted so far)' : ''}`;
        return c.chapters ? `<span class="pgb" title="${tip}">${c.chapters}${c.partial ? '+' : ''} ${c.chapters === 1 ? 'Chapter' : 'Chapters'}</span>` : `<span class="pgb" title="${tip}">${pgFmt(c.pages)}${c.partial ? '+' : ''} ${c.pages === 1 ? 'Page' : 'Pages'}</span>`; };   // a series shows its chapters, a single chapter / gallery its pages
    function pgScan() { clearTimeout(pgT); pgT = setTimeout(pgRun, 120); }
    async function pgRun() {
        if (pgBusy) { pgScan(); return; } pgBusy = true;
        try {
            for (let guard = 0; guard < 60; guard++) {
                const cards = [...mgrid.querySelectorAll('.mcard[data-p]:not([data-pg]):not(.vcard)')].slice(0, 24); if (!cards.length) break;
                cards.forEach(c => c.dataset.pg = '1');
                const need = cards.map(c => c.dataset.p).filter(p => !(p in PG));
                if (need.length) {
                    let d; try { d = await (await fetch('api/counts.php?' + need.map(p => 'p[]=' + encodeURIComponent(p)).join('&'))).json(); } catch (e) { cards.forEach(c => delete c.dataset.pg); break; }
                    for (const p in d.counts) PG[p] = d.counts[p] || {pages: 0};
                    (d.todo || []).forEach(p => { const c = [...cards].find(x => x.dataset.p === p); if (c) delete c.dataset.pg; });   // not done yet: ask again
                }
                for (const c of cards) { const p = c.dataset.p, th = c.querySelector('.th'); if (th && PG[p] && !th.querySelector('.pgb')) th.insertAdjacentHTML('beforeend', pgBadge(p)); }
            }
        } finally { pgBusy = false; }
    }
    const tpl = mini => (x, i) => {
        const it = typeof x === 'string' ? {n: x, p: join(L.path, x)} : x, fv = it.p in FAV, st = FAV[it.p] || '';
        if (it.vs) { const vp = it.vs.path || it.p, vfv = vp in FAV, vst = FAV[vp] || '';   // loose chapters of one series ("Title 1", "Title ch2") shown as one card; "Category/Title" is its path for favourites, tags and the editor
            return `<a class="card mcard vcard" href="#b=${q(parentOf(vp))}&v=${it.vs.id}" data-p="${esc(vp)}" data-n="${esc(it.n)}" title="${esc(disp(it.n))}" draggable="false" style="--i:${i % 12}"><div class="th"><i class="csel" aria-hidden="true"></i><img loading="lazy" decoding="async" src="${esc(it.vs.cover)}" alt="" draggable="false" onerror="this.classList.add('x')">${window.HubBadges ? HubBadges.html(tagsOf[it.n]) : ''}<span class="pgb">${it.vs.chapters} Chapters</span><div class="cact"><button class="cfav${vfv ? ' on' : ''}" data-p="${esc(vp)}" aria-label="Favorite"><svg class="ic"><use href="#i-heart"/></svg></button></div><button class="pen" data-p="${esc(vp)}" aria-label="Edit"><svg class="ic"><use href="#i-pencil"/></svg></button>${vfv && vst ? `<span class="stb">${esc(vst)}</span>` : ''}</div><p>${esc(disp(it.n))}<small>chapters grouped</small></p></a>`; }
        if (it.pg !== undefined) return `<a class="card mcard pcard" href="#" data-pg="${it.pg}" draggable="false" style="--i:${i % 12}"><div class="th"><img loading="lazy" decoding="async" src="api/pthumb.php?path=${q(it.path)}&i=${it.pg}" alt="" draggable="false" onerror="this.classList.add('x')"><span class="pgb">${it.pg + 1}</span></div></a>`;   // gallery page: a page thumbnail
        const gal = !mini && !it.sub && L.gal && L.gal[it.n] && it.p === join(L.path, it.n) && !(DIRECT && (L.vid || L.path.includes('/')));   // ("open chapters straight in the reader" skips the page for chapters of a series)   // a single chapter / gallery of a category: its own page first (info + pages)
        return `<a class="card ${mini ? 'fcard' : 'mcard'}${cur && cur.path === it.p ? ' active' : ''}${it.sub ? ' rsub' : ''}" href="${gal ? '#b=' + q(L.path) + '&g=' + q(it.n) : '#o=' + q(it.p)}" data-p="${esc(it.p)}" data-n="${esc(it.n)}" title="${esc(disp(it.n))}" draggable="false" style="--i:${i % 12}"><div class="${mini ? 'fth' : 'th'}">${mini ? '' : '<i class="csel" aria-hidden="true"></i>'}<img loading="lazy" decoding="async" ${window.HubLoad ? HubLoad.src('api/cover.php?path=' + q(it.p)) : 'src="api/cover.php?path=' + q(it.p) + '"'} alt="" draggable="false" onerror="this.classList.add('x')">${!mini && window.HubBadges ? HubBadges.html(tagsOf[it.n]) : ''}<div class="cact"><button class="cfav${fv ? ' on' : ''}" data-p="${esc(it.p)}" aria-label="Favorite"><svg class="ic"><use href="#i-heart"/></svg></button></div><button class="pen" data-p="${esc(it.p)}" aria-label="Edit"><svg class="ic"><use href="#i-pencil"/></svg></button><button class="inf" data-p="${esc(it.p)}" aria-label="Info"><svg class="ic"><use href="#i-info"/></svg></button>${fv && st ? `<span class="stb">${esc(st)}</span>` : ''}${progHTML(it.p)}${contHTML(it.p)}${mini ? '' : pgBadge(it.p)}</div><p>${esc(disp(it.n))}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</p></a>`;
    };
    const prevLazy = lazy($('mprev'), null, tpl(false));   // page previews under a chapter's card
    $('mprev').addEventListener('click', e => {
        const c = e.target.closest('.pcard'); if (!c || !L.ginfo) return; e.preventDefault();
        BMGO = {path: L.ginfo.path, p: +c.dataset.pg}; location.hash = '#o=' + q(L.ginfo.path); });
    const mainLazy = lazy(mgrid, null, tpl(false)), drawLazy = lazy(dgrid, dgrid, tpl(true));

    function paintViews() {
        document.querySelectorAll('#mviews button[data-v]').forEach(b => { b.classList.toggle('on', b.dataset.v === S.view); b.setAttribute('aria-pressed', String(b.dataset.v === S.view)); });
        $('msort').value = S.sort; $('msort').disabled = S.view === 'recent';   // Recent keeps "newest first"
        const f = $('mfstat'); f.hidden = S.view !== 'fav';
        if (!f.hidden) f.innerHTML = [['', 'All'], ...MSTATUS.map(s => [s, s]), ['_none', 'No label']].map(([k, l]) => `<button class="${S.status === k ? 'on' : ''}" data-s="${esc(k)}">${esc(l)}</button>`).join('');
    }
    function renderMain() {
        paintViews();
        if (S.view === 'lib' && L.gname && L.ginfo) {   // a chapter's card lies over the library, which stays drawn behind it
            applyFilter(); mainLazy.set(view.map(n => ({n, p: join(L.path, n), vs: L.vs && L.vs[n]})), emptyMsg());
            const tot = L.ginfo.pages, cap = L.pgAll ? tot : Math.min(tot, 10);
            $('cmore').hidden = tot <= 10; $('cmore').textContent = L.pgAll ? 'Show fewer pages' : 'Show ' + (tot - 10) + ' more pages'; prevLazy.set(Array.from({length: cap}, (_, k) => ({pg: k, path: L.ginfo.path})), '<b>No pages</b>'); renderSch(); $('mtags').hidden = true; $('crumbs').hidden = false; renderInfo(); return; }
        if (S.view === 'lib' && (L.vid || (L.path.includes('/') && L.dirs.length && !L.coll))) {   // a series: its chapters go under its card
            prevLazy.set(L.vid ? L.vmem.map(n => ({n, p: join(L.path, n)})) : L.dirs.map(n => ({n, p: join(L.path, n), vs: L.vs && L.vs[n]})), emptyMsg()); }
        if (S.view === 'lib' && L.vid) { applyFilter(); mainLazy.set(view.map(n => ({n, p: join(L.path, n), vs: L.vs && L.vs[n]})), emptyMsg()); $('sch').hidden = true; $('cmore').hidden = true; $('mtags').hidden = true; $('crumbs').hidden = false; renderInfo(); return; }   // inside a grouped series: only its chapters, in chapter order
        if (S.view === 'lib') { applyFilter(); mainLazy.set(view.map(n => ({n, p: join(L.path, n), vs: L.vs && L.vs[n]})), emptyMsg()); $('sch').hidden = true; $('cmore').hidden = true; renderChips(); $('crumbs').hidden = false; renderInfo(); return; }
        const w = words();
        let list = S.view === 'fav' ? ST.favs.filter(f => !S.status || (S.status === '_none' ? !f.s : f.s === S.status)).map(f => f.p) : ST.recent;
        if (S.view === 'fav' && S.sort === 'name-desc') list = list.slice().reverse();
        mainLazy.set(list.map(p => VMETA[p] ? {n: VMETA[p].title, p, vs: VMETA[p]} : ({n: p.split('/').pop(), p, sub: parentOf(p)})).filter(it => { const f = fold(it.p); return w.every(x => f.includes(x)); }), emptyMsg());   // chapters show their series name underneath
        $('mtags').hidden = true; $('crumbs').hidden = true; $('sinfo').hidden = true; $('sch').hidden = true; $('cmore').hidden = true;
    }
    $('mviews').onclick = async e => {
        const b = e.target.closest('button[data-v]'); if (!b) return;   // (Recycle bin / Select / Edit tags are not views)
        S.view = b.dataset.v; S.status = '';
        if (S.view !== 'lib') await loadState();
        renderMain(); scrollTo(0, 0);
    };
    $('msort').onchange = e => { S.sort = e.target.value; if (window.Hub) Hub.set({msort: S.sort}); renderMain(); scrollTo(0, 0); };
    mgrid.addEventListener('click', e => { if (e.target.closest('[data-clear]')) { e.preventDefault(); e.stopPropagation(); S.q = ''; S.tags.clear(); S.status = ''; $('msearch').value = ''; renderMain(); } });
    $('mfstat').onclick = e => { const b = e.target.closest('button'); if (b) { S.status = b.dataset.s; renderMain(); } };
    function renderDrawer() { const t = fold($('chapterSearch').value.trim()); drawLazy.set(t ? L.dirs.filter(n => fold(n).includes(t)) : L.dirs); }
    const TSEL = new Set();   // tags ticked in edit mode, to delete several at once
    function renderChips() {   // home page: language, ( ) category, { } tags, [ ] other, characters used by 2+ folders, + your own tags (every tag is also found through the search box)
const MARK = {cat: '()', lang: '[]', other: '[]', tag: '{}'};   // how this tag is written in the folder name
        const chip = t => `<button class="k-${KIND[t] || 'manual'} ${S.tags.has(t) ? 'on' : ''}${TSEL.has(t) ? ' tsel' : ''}" data-t="${esc(t)}"${ks(KIND[t])}${DW[t] ? ` title="${esc('From the name dictionary: ' + DW[t])}"` : ''}>${esc(t)}${(MARK[AUTOK[t]] || signMark(AUTOK[t])) ? `<em class="mk">${MARK[AUTOK[t]] || signMark(AUTOK[t])}</em>` : ''}<i>${TI[t] || ''}</i></button>`;
        const by = (k, min = 1) => Object.keys(TI).filter(t => KIND[t] === k && TI[t] >= min && !S.tags.has(t)).sort((a, b) => (b === 'general') - (a === 'general') || TI[b] - TI[a] || a.localeCompare(b));   // no cap: the row scrolls sideways
        const row = (kind, list) => list.length ? `<div class="chips frow" data-kind="${kind}"${ks(kind)}>${kind === 'selected' ? '' : `<b class="k-${kind}">${esc((G.find(g => g[0] === kind) || [])[1] || '')}</b>`}${list.map(chip).join('')}</div>` : '';
        const G = [['lang', 'Language', by('lang')], ['cat', 'Category ( )', by('cat')], ['tag', 'Tags { }', by('tag')], ['other', 'Other [ ]', by('other')], ['character', 'Character', by('character', 2)], ['manual', 'My tags', by('manual')], ...TT.types.map(ty => [ty.id, ty.name, by(ty.id)])].filter(g => g[2].length);
        const rows = row('selected', [...S.tags]) + G.filter(g => !gOff[g[0]]).map(g => row(g[0], g[2])).join('');   // a group pill shows / hides its row (remembered)
        const pills = G.map(g => `<button class="kt k-${g[0]}${gOff[g[0]] ? '' : ' on'}" data-grp="${g[0]}"${ks(g[0])}>${esc(g[1])}</button>`).join('');
        $('mtags').innerHTML = rows || pills ? `<div class="chips tools">${pills}${S.tagEdit ? '<button class="kt kmgr on" data-mode="types">⚙ Types</button>' : ''}</div>` + rows : '';
        $('mtags').hidden = !$('mtags').innerHTML;
    }
    function renderCrumbs() {
        const parts = L.path ? L.path.split('/') : [];
        $('crumbs').innerHTML = $('dcrumbs').innerHTML = ['<a href="#b=">Library</a>'].concat(parts.map((p, i) => `<a href="#b=${q(parts.slice(0, i + 1).join('/'))}">${esc(p)}</a>`)).join('<span>›</span>');
    }
    const toggleTag = t => { S.tags.has(t) ? S.tags.delete(t) : S.tags.add(t); renderMain(); document.querySelectorAll('#mtags .chips').forEach(c => c.scrollLeft = 0); };
    /* ---------- tag editor: rename / delete a tag on every folder that has it ---------- */
    const GRP = {cat: ['(', ')', /\(([^()]*)\)/g], lang: ['[', ']', /\[([^\[\]]*)\]/g], other: ['[', ']', /\[([^\[\]]*)\]/g], tag: ['{', '}', /\{([^{}]*)\}/g]};
    const langOf = t => LANGS[slug(plain(t))] || LANGS[slug(t)];
    const isTok = (kind, tag, t) => kind === 'lang' ? langOf(t) === tag : kind === 'other' ? !langOf(t) && slug(t) === tag : slug(t) === tag;
    const reEsc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const KIND_HELP = {cat: 'Written as ( ) in the folder names.', lang: 'Written as [ ] (a language) in the folder names.', other: 'Written as [ ] in the folder names.', tag: 'Written as { } in the folder names.', character: 'It is the title part of the folder names. You can rename it, not delete it.', manual: 'One of your own tags (it is not part of the folder names).'};
    function editName(name, kind, tag, to) {   // the folder name with that tag renamed (to = '' cuts it out); null = nothing to change
        const [o, c, re] = grpOf(kind); let hit = false;
        const out = name.replace(re, (all, inner) => {
            const keep = [];
            for (const t of splitList(inner)) { if (isTok(kind, tag, t)) { hit = true; if (to) keep.push(to); } else keep.push(t); }
            const uniq = keep.filter((t, i) => keep.findIndex(u => slug(u) === slug(t)) === i);
            return uniq.length ? o + uniq.join(', ') + c : '';
        });
        return hit ? out.replace(/\s+/g, ' ').trim() : null;
    }
    function editTitle(name, tag, to) {   // character tag = the title text (before the ( ) [ ] { } groups and the chapter / volume number)
        const ext = (name.match(ARC_EXT) || [''])[0]; name = disp(name);   // (.cbz / .zip stays)
        const rest = stripSigns(name).replace(/\s+/g, ' ').trim().replace(CH_TAIL, '').replace(NUM_TAIL, '').trim();
        if (slug(rest) !== tag) return null;
        const m = new RegExp(rest.split(' ').map(reEsc).join('\\s+'), 'i').exec(name);
        return m ? name.slice(0, m.index) + to + name.slice(m.index + m[0].length) + ext : null;
    }
    function tagNameErr(kind, to) {
        if (!to) return '';
        if (/[\\/:*?"<>|\x00-\x1f]/.test(to)) return 'These characters are not allowed in folder names: \\ / : * ? " < > |';
        if ((isTitleKind(kind) ? /[()\[\]{}]/ : /[()\[\]{},;]/).test(to)) return 'Brackets and commas are not allowed inside a tag name.';
        return to.length > 60 ? 'That name is too long.' : '';
    }
    function planTagEdit(kind, tag, to) {   // which folders of this list would be renamed, and which can't be
        const cand = L.dirs.filter(n => tagsOf[n].includes(tag)), ops = [], bad = [];
        const taken = new Set(L.dirs.filter(n => !cand.includes(n)).map(n => n.toLowerCase()));
        for (const n of cand) {
            const nn = isTitleKind(kind) ? editTitle(n, tag, to) : editName(n, kind, tag, to);
            if (nn == null) { bad.push([n, 'tag not found in the name']); continue; }
            if (nn === n) continue;
            if (!/[\p{L}\p{N}]/u.test(nn)) { bad.push([n, 'the name would be empty']); continue; }
            if (taken.has(nn.toLowerCase())) { bad.push([n, 'a folder with that name exists']); continue; }
            taken.add(nn.toLowerCase()); ops.push({from: n, to: nn});
        }
        return {ops, bad};
    }
    function ask({title, name, text, yes, red}) {   // our own question dialog (same style as the Video section): resolves true / false
        return new Promise(res => {
            $('qtitle').textContent = title; $('qname').textContent = name || ''; $('qtext').textContent = text || ''; const y = $('qyes'); y.textContent = yes; y.classList.toggle('red', !!red);
            $('qmodal').hidden = false; $('qno').focus();
            const done = v => { $('qmodal').hidden = true; y.onclick = $('qno').onclick = null; document.removeEventListener('keydown', key, true); res(v); };
            const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); done(false); } };
            document.addEventListener('keydown', key, true); y.onclick = () => done(true); $('qno').onclick = () => done(false);
        });
    }
    let TE = null;
    const teTo = () => $('tname').value.trim();
    function tagPlanPaint() {
        const {tag, kind} = TE, to = teTo(), err = tagNameErr(kind, to); let msg = err;
        if (isDerived(kind)) { $('tplan').textContent = customHelp(kind); $('terr').textContent = ''; $('tsave').disabled = to !== tag; return; }
        if (!err && kind === 'manual') msg = to ? `Renames your tag on ${TI[tag] || 0} folders.` : `Removes your tag from ${TI[tag] || 0} folders.`;
        else if (!err && !to && isTitleKind(kind)) msg = 'A character tag is the title itself: rename it, it cannot be deleted.';
        else if (!err) {
            const p = planTagEdit(kind, tag, to); msg = to ? `Will rename ${p.ops.length} folder${p.ops.length === 1 ? '' : 's'}.` : `Will cut it out of the names of ${p.ops.length} folder${p.ops.length === 1 ? '' : 's'}.`;
            if (p.bad.length) msg += ` ${p.bad.length} can't be changed (${p.bad.slice(0, 3).map(b => b[0] + ': ' + b[1]).join('; ')}).`;
        }
        $('tplan').textContent = msg; $('terr').textContent = ''; $('tsave').disabled = !!err || (!to && isTitleKind(kind));
    }
    function fillTypes(auto, cur) {   // the Type selector of the tag dialog
        $('ttype').innerHTML = `<option value="">Automatic (now: ${esc(klabel(auto))})</option>` + BUILTIN.map(k => `<option value="${k}">${esc(KLABEL[k])}</option>`).join('') + TT.types.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('') + '<option value="__new">＋ New type…</option>';
        $('ttype').value = cur; $('ttype').dataset.prev = cur;
    }
    $('ttype').onchange = e => { if (e.target.value === '__new') { e.target.value = e.target.dataset.prev || ''; openTypes(true); } else e.target.dataset.prev = e.target.value; };
    const tagsOfType = id => { const s = new Set(Object.keys(TT.assign).filter(k => TT.assign[k] === id)); for (const x in TI) if (KIND[x] === id) s.add(x); return [...s]; };   // every tag of a type that the page knows (the folders listed now + the ones you assigned)
    const TTUI = TagTypesUI.create({video: false, get: () => TT, ask: o => ask(o), post: body => typeOp(body),
        builtins: BUILTIN.map(k => [k, KLABEL[k]]), count: id => tagsOfType(id).length,
        move: (from, to) => typeOp({op: 'assignmany', type: to, tags: JSON.stringify(tagsOfType(from))}),   // the page knows what the rules found: it sends the tags
        preview: async (v, id) => {   // what would this rule find in the folders of this list? (client side, nothing is saved)
            const autos = TT.types.filter(t => t.rule && t.id !== id).concat([v]), cnt = new Map(), dirs = L.dirs || []; let n = 0;
            for (const name of dirs) { const f = TagTypesUI.evalRule(v, disp(name), autos, false); if (f.length) { n++; f.forEach(x => cnt.set(x, (cnt.get(x) || 0) + 1)); } }
            return {n, total: dirs.length, tags: [...cnt].sort((a, b) => b[1] - a[1]).slice(0, 12), more: Math.max(0, cnt.size - 12), scope: 'folders in this list'};
        }, onClose: () => { if (TE) fillTypes(TE.kind, $('ttype').dataset.prev || ''); }});   // the manager dialog is shared with the Video section
    const openTypes = focusNew => TTUI.open(focusNew);
    $('mtags').addEventListener('click', e => { if (e.target.closest('[data-mode="types"]')) { e.stopPropagation(); openTypes(); } }, true);
    function openTagEditor(tag) {
        const kind = AUTOK[tag] || KIND[tag];   // renaming works on how the tag is WRITTEN (automatic kind); the Type is only its label
        if (kind === 'cat' && tag === 'general') { toast('"general" is the default category: it is not written in any folder name.'); return; }
        TE = {tag, kind}; const n = kind === 'manual' ? TI[tag] || 0 : L.dirs.filter(x => tagsOf[x].includes(tag)).length;
        $('thead').textContent = 'Edit tag: ' + tag; $('tinfo').textContent = `${KIND_HELP[kind] || customHelp(kind)} Used by ${n} folder${n === 1 ? '' : 's'} here.`;
        $('tname').value = tag; fillTypes(kind, TT.assign[tag] || ''); tagPlanPaint(); $('tmodal').hidden = false; $('tname').focus(); $('tname').select();
    }
const closeTagEditor = () => { $('tmodal').hidden = true; TE = null; };
    /* EDIT MODE (one mode for everything): a tap on a folder edits it, a tap on a tag renames / deletes it, the tick box on a tag collects several
       tags to delete at once, and "Select" (only visible in here) picks many folders for a bulk action. Tap Edit again to go back to normal. */
    function setTagEdit(on) {
        S.tagEdit = on; $('mtagedit').classList.toggle('on', on); $('mtagedit').setAttribute('aria-pressed', String(on)); $('mtagedit').querySelector('span').textContent = 'Edit';
        $('mtags').classList.toggle('editing', on); body.classList.toggle('tedit', on); $('msel').hidden = !on;
        if (!on) { if (selOn) setSel(false); TSEL.clear(); }
        if (on) { if (S.view !== 'lib') { S.view = 'lib'; renderMain(); } toast('Edit mode: tap a folder to edit it, tap a tag to rename or delete it. “Select” (next to Edit) picks several folders or tags at once.'); }
        renderChips(); paintTagBar();
    }
    function toggleTSel(t) { TSEL.has(t) ? TSEL.delete(t) : TSEL.add(t); renderChips(); paintTagBar(); }
    function paintTagBar() { const n = TSEL.size; $('tagbar').hidden = !(S.tagEdit && selOn && n); $('tagn').textContent = n + ' tag' + (n === 1 ? '' : 's') + ' selected'; }
    $('tagclear').onclick = () => { TSEL.clear(); renderChips(); paintTagBar(); };
    /* deleting several tags at once: every folder that carries any of them is renamed ONCE with all of them cut out
       ("test (fff, ttt)" -> "test"; tags spread over different folders -> each folder gets its own new name); your own tags are removed in one call */
    const SIGNKINDS = () => ['cat', 'lang', 'other', 'tag', ...TT.types.filter(t => t.rule === 'sign').map(t => t.id)];
    function planMultiDel(tags) {
        const kinds = Object.create(null), manual = [], skipped = [], ops = [], bad = [];
        for (const t of tags) { const k = AUTOK[t] || KIND[t]; if (k === 'manual') manual.push(t); else if (isTitleKind(k) || isDerived(k) || (k === 'cat' && t === 'general')) skipped.push(t); else kinds[t] = k; }
        const names = L.dirs.filter(n => Object.keys(kinds).some(t => (tagsOf[n] || []).includes(t))), taken = new Set(L.dirs.filter(n => !names.includes(n)).map(n => n.toLowerCase()));
        for (const n of names) {
            let nn = n; for (const t in kinds) for (const k of [kinds[t], ...SIGNKINDS()]) { const r = editName(nn, k, t, ''); if (r != null) nn = r; }   // (a tag written in two bracket styles in one name loses both)
            if (nn === n) continue;
            if (!/[\p{L}\p{N}]/u.test(nn)) { bad.push([n, 'the name would be empty']); continue; }
            if (taken.has(nn.toLowerCase())) { bad.push([n, 'a folder with that name exists']); continue; }
            taken.add(nn.toLowerCase()); ops.push({from: n, to: nn});
        }
        return {ops, bad, manual, skipped, kinds};
    }
    $('tagdel').onclick = async () => {
        const tags = [...TSEL]; if (!tags.length || $('tagdel').disabled) return; const p = planMultiDel(tags), todo = Object.keys(p.kinds).concat(p.manual);
        if (!todo.length) { toast(p.skipped.length ? 'These cannot be deleted here: ' + p.skipped.join(', ') + ' (titles and automatic rules are not written as tags in the names).' : 'Nothing to delete.'); return; }
        const eg = p.ops.slice(0, 2).map(o => disp(o.from) + '  →  ' + disp(o.to)).join('   ·   '), nm = p.manual.reduce((a, t) => a + (TI[t] || 0), 0);
        let msg = p.ops.length ? `${p.ops.length} folder name${p.ops.length === 1 ? '' : 's'} on disk change (the tags are cut out): ${eg}${p.ops.length > 2 ? ' …' : ''}.` : '';
        if (p.manual.length) msg += ` Your own tag${p.manual.length === 1 ? '' : 's'} (${p.manual.join(', ')}) ${p.manual.length === 1 ? 'is' : 'are'} removed from ${nm} folder${nm === 1 ? '' : 's'}.`;
        if (p.bad.length) msg += ` ${p.bad.length} can't be changed (${p.bad.slice(0, 2).map(b => b[0] + ': ' + b[1]).join('; ')}).`;
        if (p.skipped.length) msg += ` Left alone: ${p.skipped.join(', ')}.`;
        if (!p.ops.length && !p.manual.length) { toast(msg.trim() || 'No folder name can be changed.'); return; }
        if (!await ask({title: `Delete ${todo.length} tag${todo.length === 1 ? '' : 's'}?`, name: todo.join(', '), text: msg.trim() + ' Nothing else is touched.', yes: 'Delete tags', red: true})) return;
        $('tagdel').disabled = true; let done = 0; const errs = [];
        if (p.manual.length) { const r = await postJSON('api/tagop.php', {parent: L.path, tags: JSON.stringify(p.manual), to: ''}); if (r.error) errs.push(r.error); else done += r.n || 0; }
        for (const op of p.ops) { $('tagn').textContent = `Renaming ${done + errs.length + 1}…`; const old = join(L.path, op.from), r = await postJSON('api/rename.php', {path: old, name: op.to, keep: 1}); if (r.error) errs.push(op.from + ': ' + r.error); else { done++; movePos(old, r.path); } }
        for (const t of todo) await postJSON('api/tagtypes.php', {op: 'retag', from: t, to: '', type: '__keep'});   // a deleted tag loses its type too
        await loadTypes(); todo.forEach(t => S.tags.delete(t)); TSEL.clear(); $('tagdel').disabled = false; paintTagBar(); NAMES = null; await loadState(); L.ready = false;
        toast(errs.length ? `Changed ${done}, ${errs.length} failed: ${errs[0]}` : `Done: ${todo.length} tag${todo.length === 1 ? '' : 's'} deleted, ${done} folder${done === 1 ? '' : 's'} changed`); nav({b: L.path}, true);
    };
    mgrid.addEventListener('click', e => {   // in edit mode a tap on a folder opens its editor (never opens it); its own heart / pencil / info / continue buttons keep working
        if (!S.tagEdit || selOn) return; const c = e.target.closest('.card[data-p]'); if (!c || e.target.closest('.cfav,.pen,.rcont,.inf,[data-clear]')) return;
        e.preventDefault(); e.stopPropagation(); openEditor(c.dataset.p);
    }, true);
    $('mtagedit').onclick = () => setTagEdit(!S.tagEdit);
    const tpick = t => S.tagEdit ? openTagEditor(t) : toggleTag(t);
    $('tname').oninput = () => TE && tagPlanPaint();
    $('tname').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('tsave').click(); } });
    $('tcancel').onclick = closeTagEditor;
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('tmodal').hidden) closeTagEditor(); });
    $('tsave').onclick = async () => {
        if (!TE || TE.busy) return; const {tag, kind} = TE, to = teTo(), nt = $('ttype').value, typeChanged = nt !== (TT.assign[tag] || '');
        if (tagNameErr(kind, to) || (!to && isTitleKind(kind)) || (isDerived(kind) && to !== tag)) return;
        if (to === tag) { if (typeChanged) { TE.busy = true; const r = await typeOp({op: 'assign', tag, type: nt}); if (r.error) { TE.busy = false; $('terr').textContent = r.error; return; } toast('Type changed'); } closeTagEditor(); return; }
        const plan = kind === 'manual' ? null : planTagEdit(kind, tag, to), n = kind === 'manual' ? TI[tag] || 0 : plan.ops.length;
        if (plan && !plan.ops.length) { $('terr').textContent = 'No folder name can be changed.'; return; }
        if (!to && !await ask({title: 'Remove this tag?', name: tag, text: `It is removed from ${n} folder${n === 1 ? '' : 's'}.` + (kind === 'manual' ? '' : ' Their folder names on disk change (the tag is cut out of the name). Nothing else is touched.'), yes: 'Remove tag', red: true})) return;
        if (to && n > 20 && !await ask({title: `Rename ${n} folders?`, name: `${tag}  →  ${to}`, text: 'Their folder names on disk change.', yes: 'Rename'})) return;
        TE.busy = true; $('tsave').disabled = true; let done = 0; const errs = [];
        if (!plan) { const r = await postJSON('api/tagop.php', {parent: L.path, tag, to: to ? slug(to) : ''}); r.error ? errs.push(r.error) : done = r.n || 0; }
        else for (const op of plan.ops) {
            $('tplan').textContent = `Renaming ${done + errs.length + 1} / ${plan.ops.length}…`;
            const old = join(L.path, op.from), r = await postJSON('api/rename.php', {path: old, name: op.to, keep: 1});
            if (r.error) errs.push(op.from + ': ' + r.error); else { done++; movePos(old, r.path); }
        }
        await postJSON('api/tagtypes.php', {op: 'retag', from: tag, to: to ? (kind === 'lang' ? langOf(to) || slug(to) : slug(to)) : '', type: typeChanged ? nt : '__keep'}); await loadTypes();   // the tag's type follows a rename and goes away with a delete
        closeTagEditor(); NAMES = null; S.tags.delete(tag); await loadState(); L.ready = false;
        toast(errs.length ? `Changed ${done}, ${errs.length} failed: ${errs[0]}` : `Done: ${done} folder${done === 1 ? '' : 's'} changed`); nav({b: L.path}, true);
    };
    /* ---------- select mode: pick many folders and act on all of them at once ----------
       Same rules as Video: the ticks are paths, so they survive scrolling, searching and moving between folders ("3 not shown");
       "Select all" takes the whole list (also the cards not drawn yet); every action reports per folder, and only the
       folders that FAILED stay ticked after a delete (the other actions keep the selection, so you can chain them). */
    const SEL = new Set(); let selOn = false, selLast = null, bulkOp = '', favBulk = false;
    const nameOf = p => p.split('/').pop();
    const listPaths = () => mainLazy.items().map(it => it.p);   // the whole current list, in screen order
    const BULK = ['buldl', 'buldel', 'bulrename', 'bultagadd', 'bultagdel', 'bulfav', 'bulunfav', 'bulgroup', 'bulsplit', 'bulauto'];
    function paintSel() {
        const vis = new Set(listPaths()); let hid = 0; SEL.forEach(p => { if (!vis.has(p)) hid++; });
        $('seln').textContent = SEL.size ? SEL.size + ' selected' + (hid ? ' · ' + hid + ' not shown' : '') : 'Tap folders to select them';
        document.querySelectorAll('#mgrid .card[data-p]').forEach(c => {
            const on = selOn && SEL.has(c.dataset.p); c.classList.toggle('pick', on);
            if (selOn) c.setAttribute('aria-pressed', String(on)); else c.removeAttribute('aria-pressed');
        });
        $('selbar').hidden = !selOn;
        BULK.forEach(i => $(i).disabled = !SEL.size);
    }
    function setSel(on) {
                if (on && reading()) $('rclose').click();
        selOn = on; if (!on) { SEL.clear(); selLast = null; TSEL.clear(); }
        body.classList.toggle('selecting', on); $('msel').classList.toggle('on', on); $('msel').setAttribute('aria-pressed', String(on));
        $('msel').querySelector('span').textContent = on ? 'Selecting' : 'Select'; msug.hidden = true;
        paintSel(); renderChips(); paintTagBar();   // (tags picked in Select mode are dropped when it ends)
    }
    const selectAll = () => { listPaths().forEach(p => SEL.add(p)); paintSel(); };
    $('msel').onclick = () => setSel(!selOn);
    $('selx').onclick = () => setSel(false);
    /* download the selection: one .zip holding one .zip per folder (api/zip.php streams it). A form submit, so it goes straight to disk. */
    $('buldl').onclick = async () => {
        if (!SEL.size) return; const paths = JSON.stringify([...SEL]);
        let d = null; try { d = await (await fetch('api/zip.php', {method: 'POST', body: new URLSearchParams({paths, check: 1})})).json(); } catch (e) {}
        if (!d || !d.count) { toast('⚠ ' + ((d && d.error) || 'Nothing could be downloaded')); return; }
        toast('Downloading ' + d.count + ' · ' + (d.bytes >= 1e9 ? (d.bytes / 1073741824).toFixed(1) + ' GB' : Math.ceil(d.bytes / 1048576) + ' MB'));
        const f = document.createElement('form'); f.method = 'post'; f.action = 'api/zip.php'; f.hidden = true;
        const i = document.createElement('input'); i.name = 'paths'; i.value = paths; f.appendChild(i); document.body.appendChild(f); f.submit(); f.remove();
    };
    /* grouping by hand (owner): Group / Take out / Automatic. The server remembers each choice; chapters in a series FOLDER cannot be regrouped. */
    const OWNER = !(window.HubAU && HubAU.acct && HubAU.acct.role && HubAU.acct.role !== 'owner');
    async function regroup(op, title) {
        const r = await postJSON('api/library.php?a=regroup', {op, paths: JSON.stringify([...SEL]), title: title || ''});
        if (r.error) { toast('⚠ ' + r.error); return false; }
        const keep = op !== 'merge' && op !== 'group'; SEL.clear(); selLast = null; L.ready = false; await route(); if (keep) paintSel(); toast(op === 'split' ? 'Taken out of the group' : op === 'reset' ? 'Back to automatic' : 'Grouped'); return true;
    }
    $('bulgroup').onclick = () => {
        if (SEL.size < 2) { toast('Tick at least two chapters or groups'); return; }
        const first = [...SEL][0], v = Object.values(L.vs || {}).find(x => x.path === first), def = v ? v.title : disp(nameOf(first)).replace(/[\s._-]*(?:ch(?:apter)?|ep(?:isode)?|vol(?:ume)?|part)?\.?\s*\d+(?:\.\d+)?\s*$/i, '').trim();
        const t = prompt('Name of the group:', def); if (t && t.trim()) regroup('group', t.trim());
    };
    $('bulsplit').onclick = () => { if (!SEL.size) return; regroup('split'); };
    $('bulauto').onclick = () => { if (!SEL.size) return; if (confirm('Forget your grouping choices for the ticked items and let the names decide again?')) regroup('reset'); };
    $('selall').onclick = selectAll;
    $('selnone').onclick = () => { SEL.clear(); selLast = null; paintSel(); };
    mgrid.addEventListener('click', e => {   // while selecting, a tap ticks the card (never opens it); Shift-click ticks a whole range
        if (!selOn) return;
        const c = e.target.closest('.card[data-p]'); if (!c) return;
        e.preventDefault(); e.stopPropagation();
        const p = c.dataset.p, L2 = listPaths();
        if (e.shiftKey && selLast && selLast !== p && L2.includes(selLast)) { const a = L2.indexOf(selLast), z = L2.indexOf(p); L2.slice(Math.min(a, z), Math.max(a, z) + 1).forEach(x => SEL.add(x)); }
        else SEL.has(p) ? SEL.delete(p) : SEL.add(p);
        selLast = p; paintSel();
    }, true);

    /* run one request per folder, with progress on the button; {ok: [paths], fail: {path: reason}, moved: {old: new}} */
    async function bulkRun(paths, btn, fn) {
        const b = $(btn), txt = b.innerHTML, res = {ok: [], fail: {}, moved: {}}; b.disabled = true;
        for (let i = 0; i < paths.length; i++) {
            b.textContent = (i + 1) + ' / ' + paths.length + '…';
            try { const r = await fn(paths[i]); if (r === null) continue; if (r.error) res.fail[paths[i]] = r.error; else { res.ok.push(paths[i]); if (r.path && r.path !== paths[i]) res.moved[paths[i]] = r.path; } }
            catch (e) { res.fail[paths[i]] = 'Network error'; }
        }
        b.innerHTML = txt; b.disabled = !SEL.size; return res;
    }
    function settle(res, verb, keepOk) {   // follow renames, drop what is gone, report
        for (const [o, n] of Object.entries(res.moved)) { movePos(o, n); if (SEL.delete(o)) SEL.add(n); }
        if (!keepOk) res.ok.forEach(p => SEL.delete(p));
        const f = Object.keys(res.fail);
        toast(verb + ' ' + res.ok.length + ' folder' + (res.ok.length === 1 ? '' : 's') + (f.length ? ' · ' + f.length + ' failed: ' + nameOf(f[0]) + ': ' + res.fail[f[0]] : ''));
    }
    async function afterBulk() { NAMES = null; await loadState(); await refreshListing(true); renderMain(); paintSel(); }   // (keeps the search and the tag filters)

    /* tags: "(X)" "[X]" "{X}" go into the folder names (they are name tags); plain text is one of your own tags */
    const BR = {'(': ')', '[': ']', '{': '}'};
    function nameTagKind(open, t) { return open === '(' ? 'cat' : open === '{' ? 'tag' : langOf(t) ? 'lang' : 'other'; }
    async function bulkTag(op) {
        const paths = [...SEL]; if (!paths.length) return;
        const input = $('bulin').value.trim(), m = /^([(\[{])\s*([^()\[\]{}]+?)\s*[)\]}]$/.exec(input);
        if (!input) { $('bulerr').textContent = 'Type a tag name first.'; return; }
        const raw = m ? m[2].trim() : input, tag = slug(raw);
        if (!tag) { $('bulerr').textContent = 'A tag needs at least one letter or number.'; return; }
        const wantName = op === 'tagadd' && !m && $('bulnm').checked, mm = m || (wantName ? [null, $('bulnb').value, raw] : null);   // mm = the bracket the tag is written with (own tag + the box ticked: [ ] ( ) or { } chosen next to it)
        try { localStorage.setItem('mg_nm', $('bulnm').checked ? '1' : '0'); localStorage.setItem('mg_nb', $('bulnb').value); } catch (e) {}
        const err = mm ? tagNameErr('cat', raw) : ''; if (err) { $('bulerr').textContent = err; return; }
        if ($('bulyes').disabled) return; $('bulyes').disabled = true; $('bulerr').textContent = '';
        let res;
        if (op === 'tagadd' && !mm) {   // your own tag: one request for all of them
            const r = await postJSON('api/tagop.php', {op: 'add', paths: JSON.stringify(paths), tags: JSON.stringify([tag])});
            res = {ok: r.error ? [] : (r.paths || paths), fail: r.error ? Object.fromEntries(paths.map(p => [p, r.error])) : {}, moved: {}};
        } else if (op === 'tagadd') {   // a name tag: added to the end of each folder name (folders that already carry it are left alone)
            if (wantName) await postJSON('api/tagop.php', {op: 'add', paths: JSON.stringify(paths), tags: JSON.stringify([tag])});   // ... and your own tag too
            const kind = nameTagKind(mm[1], raw);
            res = await bulkRun(paths, 'bultagadd', p => {
                const n = nameOf(p), ext = (n.match(ARC_EXT) || [''])[0];
                if (parseName(n)[kind].includes(kind === 'lang' ? langOf(raw) : tag)) return {ok: 1};
                return postJSON('api/rename.php', {path: p, name: (disp(n).trim() + ' ' + mm[1] + raw + BR[mm[1]] + ext).replace(/\s+/g, ' '), keep: 1});
            });
        } else {   // remove: from your own tags (one request) and cut out of the names that carry it
            const r = await postJSON('api/tagop.php', {paths: JSON.stringify(paths), tags: JSON.stringify([tag])});
            const own = new Set(r.error ? [] : (r.paths || []));
            res = await bulkRun(paths, 'bultagdel', p => {
                let n = nameOf(p), nn = n; const pn = parseName(n);
                for (const k of ['cat', 'lang', 'other', 'tag']) if (pn[k].includes(tag) && !(k === 'cat' && tag === 'general')) nn = editName(nn, k, tag, '') ?? nn;
                if (nn === n) return own.has(p) ? {ok: 1} : (pn.character.includes(tag) ? {error: 'it is the title itself (rename the folder instead)'} : null);
                if (!/[\p{L}\p{N}]/u.test(nn)) return {error: 'the name would be empty'};
                return postJSON('api/rename.php', {path: p, name: nn, keep: 1});
            });
            if (r.error) Object.assign(res.fail, Object.fromEntries(paths.filter(p => !res.ok.includes(p)).map(p => [p, r.error])));
        }
        $('bulyes').disabled = false;
        if (!res.ok.length && Object.keys(res.fail).length) { $('bulerr').textContent = Object.entries(res.fail).slice(0, 2).map(([p, e]) => nameOf(p) + ': ' + e).join(' · '); return; }
        $('bulmodal').hidden = true;
        settle(res, op === 'tagadd' ? 'Tagged “' + raw + '” on' : 'Removed “' + raw + '” from', true);
        await afterBulk();
    }
    function openBulk(op) {
        if (!SEL.size) return; const n = SEL.size; bulkOp = op;
        $('bulttl').textContent = (op === 'tagadd' ? 'Add a tag to ' : 'Remove a tag from ') + n + ' folder' + (n === 1 ? '' : 's');
        $('bulsub').textContent = op === 'tagadd' ? 'Folders that already have it keep it.' : 'Only this one tag goes; the others stay.';
        $('bulhint').textContent = op === 'tagadd' ? 'Plain text = one of your own tags. Written as (Category), [Language] or {Tag} it is added to the folder names instead.' : 'Your own tags are removed from the list; name tags are cut out of the folder names. The title (character) cannot be removed.';
        $('bulyes').textContent = op === 'tagadd' ? 'Add to all' : 'Remove from all'; $('bulin').value = ''; $('bulerr').textContent = '';
        $('bulnmrow').hidden = op !== 'tagadd'; try { $('bulnm').checked = localStorage.getItem('mg_nm') === '1'; $('bulnb').value = localStorage.getItem('mg_nb') || '['; } catch (e) {}
        $('mtaglist').innerHTML = Object.keys(TI).sort().slice(0, 400).map(t => `<option value="${esc(t)}">`).join('');
        $('bulmodal').hidden = false; setTimeout(() => $('bulin').focus(), 60);
    }
    $('bultagadd').onclick = () => openBulk('tagadd');
    $('bultagdel').onclick = () => openBulk('tagdel');
    const closeBulk = () => { $('bulmodal').hidden = true; };
    $('bulno').onclick = closeBulk;
    $('bulmodal').onclick = e => { if (e.target === $('bulmodal')) closeBulk(); };
    $('bulmodal').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') closeBulk(); else if (e.key === 'Enter' && !e.isComposing && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('bulyes').click(); } });
    $('bulyes').onclick = () => bulkTag(bulkOp);

    /* favourites: one label for all, or keep the label each one already has */
    $('bulfav').onclick = () => {
        if (!SEL.size) return; favBulk = true;
        $('smT').textContent = 'Favourite ' + SEL.size + ' folder' + (SEL.size === 1 ? '' : 's'); $('smsub').textContent = 'Pick a label for all of them, or keep the label each one already has.';
        $('sopts').innerHTML = '<button data-keep="1" class="plain">Keep their own labels</button>' + MSTATUS.map(s => `<button data-s="${esc(s)}">${esc(s)}</button>`).join('') + '<button data-s="" class="plain">No label</button>';
        $('smodal').hidden = false; setTimeout(() => $('sopts').querySelector('button')?.focus(), 30);
    };
    async function bulkFav(on, status, keep) {
        const res = await bulkRun([...SEL], on ? 'bulfav' : 'bulunfav', p => on && keep && p in FAV ? {ok: 1} : postJSON('api/state.php?a=fav', {path: p, on: on ? '1' : '0', status: status || ''}));
        settle(res, on ? 'Favourited' : 'Removed from favourites:', true); await loadState(); renderMain(); paintSel();
    }
    $('bulunfav').onclick = async () => {
        if (!SEL.size) return;
        if (!await ask({title: 'Remove ' + SEL.size + ' from favourites?', text: 'Their favourite labels are removed too. The folders stay where they are.', yes: 'Remove from favourites'})) return;
        bulkFav(false);
    };

    $('bulrename').onclick = () => { if (!SEL.size) return; $('bulrn').value = ''; $('bulrp').value = ''; $('bulrb').value = ''; $('bulrerr').textContent = ''; $('bulkmodal').hidden = false; setTimeout(() => $('bulrn').focus(), 60); };
    const closeBulkRen = () => { $('bulkmodal').hidden = true; };
    $('bulrno').onclick = closeBulkRen;
    $('bulkmodal').onclick = e => { if (e.target === $('bulkmodal')) closeBulkRen(); };
    $('bulkmodal').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') closeBulkRen(); else if (e.key === 'Enter' && !e.isComposing && e.target.id === 'bulrn') { e.preventDefault(); $('bulryes').click(); } });
    $('bulryes').onclick = async () => {
        const base = $('bulrn').value.trim(), grp = el => { const t = el.value.trim(); return t === '' ? undefined : t === '-' ? '' : t; }, par = grp($('bulrp')), brk = grp($('bulrb'));   // undefined = keep, '' = remove, text = set
        if (!base && par === undefined && brk === undefined) { $('bulrerr').textContent = 'Type a new name, or a ( ) / [ ] part.'; return; }
        let err = base ? tagNameErr('character', base) : ''; if (!err && par) err = tagNameErr('cat', par); if (!err && brk) err = tagNameErr('cat', brk); if (err) { $('bulrerr').textContent = err; return; }
        if ($('bulryes').disabled) return; $('bulryes').disabled = true;
        const taken = new Map();   // parent -> names that are taken (the siblings we know + the names given in this batch)
        const takenIn = par => { if (!taken.has(par)) taken.set(par, new Set(par === L.path ? L.dirs.filter(n => !SEL.has(join(par, n))).map(n => n.toLowerCase()) : [])); return taken.get(par); };
        const res = await bulkRun([...SEL], 'bulryes', p => {
            const old = nameOf(p), ch = parseName(old).character[0], t = takenIn(parentOf(p));   // keeps ( ) [ ] { } and a trailing chapter number
            let nn = base ? ((ch && editTitle(old, ch, base)) || retitle(old, base)) : old;
            if (nn && (par !== undefined || brk !== undefined)) nn = setGroups(nn, par, brk);
            if (!nn || nn === old) return {ok: 1};
            if (t.has(nn.toLowerCase())) return {error: '“' + nn + '” already exists'};
            t.add(nn.toLowerCase()); return postJSON('api/rename.php', {path: p, name: nn, keep: 1});
        });
        $('bulryes').textContent = 'Rename all'; $('bulryes').disabled = false;
        if (!res.ok.length) { $('bulrerr').textContent = Object.entries(res.fail).slice(0, 3).map(([p, e]) => nameOf(p) + ': ' + e).join(' · ') || 'Nothing to rename.'; return; }
        closeBulkRen(); settle(res, 'Renamed', true); await afterBulk();
    };
    /* new title: ( ) [ ] { } and a trailing chapter/volume number are kept */
    function setGroups(name, par, brk) {   // set / remove ALL ( ) groups and / or ALL [ ] groups of a folder name (a [number] to find it by is never touched); undefined = leave that kind alone
        const ext = (name.match(ARC_EXT) || [''])[0]; let b = ext ? name.slice(0, -ext.length) : name;
        if (par !== undefined) b = b.replace(/\s*\([^()]*\)/g, ' ');
        if (brk !== undefined) b = b.replace(/\s*\[(?!\s*(?:(?:nhentai|nh)[\s#:_-]*|#)?\d+\s*\])[^\[\]]*\]/gi, ' ');
        b = b.replace(/\s+/g, ' ').trim();
        if (par) b += ' (' + par + ')'; if (brk) b += ' [' + brk + ']';
        return (b + ext).replace(/\s+/g, ' ');
    }
    function retitle(name, base) {
        const ext = (name.match(ARC_EXT) || [''])[0], n = disp(name).trim();
        const masked = n.replace(/\([^()]*\)|\[[^\[\]]*\]|\{[^{}]*\}/g, '');
        const t = masked.match(CH_TAIL) || masked.match(NUM_TAIL);
        const groups = (n.match(/\([^()]*\)|\[[^\[\]]*\]|\{[^{}]*\}/g) || []).join(' ');
        return (base + (groups ? ' ' + groups : '') + (t ? ' ' + t[0].trim() : '') + ext).replace(/\s+/g, ' ').trim();
    }
    $('buldel').onclick = async () => {
        const paths = [...SEL]; if (!paths.length) return;
        if (!await ask({title: 'Delete ' + paths.length + ' folder' + (paths.length === 1 ? '' : 's') + '?', name: paths.slice(0, 4).map(p => disp(nameOf(p))).join(', ') + (paths.length > 4 ? ' and ' + (paths.length - 4) + ' more' : ''),
            text: 'Nothing is erased. They are moved to the Recycle bin with their sub-folder layout and disappear from this site. Put them back from there with their tags and favourites.', yes: 'Move to recycle bin', red: true})) return;
        const res = await bulkRun(paths, 'buldel', p => postJSON('api/delete.php', {path: p}));
        const gone = s => res.ok.some(p => s === p || s.startsWith(p + '/'));
        posIdx.filter(gone).forEach(forgetPos); if (cur && gone(cur.path)) cur = null;
        settle(res, 'Moved to the recycle bin:'); window.BinPanel?.refresh();
        await afterBulk();
    };
    paintSel();
    $('mdel').onclick = async () => {   // "delete" = move into the ( for delete ) folder (the site never reads it); asks first
        if (!EN) return; const p = EN.path;
        if (!await ask({title: 'Delete this folder?', name: disp(p.split('/').pop()), text: 'Nothing is erased. It is moved to the Recycle bin with its sub-folder layout and disappears from this site. Put it back from there and it returns to the same place with its tags and favourite.', yes: 'Move to recycle bin', red: true})) return;
        $('mdel').disabled = true; const r = await postJSON('api/delete.php', {path: p}); $('mdel').disabled = false;
        if (r.error) { $('merr').textContent = r.error; return; }
        closeEditor(); NAMES = null; posIdx.filter(x => x === p || x.startsWith(p + '/')).forEach(forgetPos);
        const inside = s => s === p || s.startsWith(p + '/'); if (cur && inside(cur.path)) cur = null;
        SEL.delete(p); window.BinPanel?.refresh();
        await loadState(); L.ready = false; toast('Moved to the recycle bin'); nav({b: inside(L.path) ? parentOf(p) : L.path}, true);
    };
    $('mtags').onclick = e => { if (moved > 5) { moved = 0; return; } const gp = e.target.closest('[data-grp]'); if (gp) { gOff[gp.dataset.grp] = !gOff[gp.dataset.grp]; store('ms_goff', JSON.stringify(gOff)); renderChips(); return; } const t = e.target.closest('button')?.dataset.t; if (!t) return; if (selOn && S.tagEdit) toggleTSel(t); else tpick(t); };   // (Select mode: a tap on a tag picks it, like it picks a folder)

    // tag rows: mouse wheel + drag scrolling on desktop (touch scrolls natively)
    let dragC = null, dx0 = 0, ds0 = 0, moved = 0;
    $('mtags').addEventListener('wheel', e => { const c = e.target.closest && e.target.closest('.chips'); if (c && Math.abs(e.deltaY) > Math.abs(e.deltaX) && c.scrollWidth > c.clientWidth) { c.scrollLeft += e.deltaY; e.preventDefault(); } }, {passive: false});
    document.addEventListener('pointerdown', e => { const c = e.target.closest && e.target.closest('.chips'); if (c && e.pointerType === 'mouse') { dragC = c; dx0 = e.clientX; ds0 = c.scrollLeft; moved = 0; } });
    addEventListener('pointermove', e => { if (!dragC) return; moved = Math.max(moved, Math.abs(e.clientX - dx0)); dragC.scrollLeft = ds0 - (e.clientX - dx0); });
    addEventListener('pointerup', () => dragC = null);

    /* search + tag drop-down */
    let sT; const msug = $('msug');
    function suggest() {
        const w = words2(); if (!w.length) { msug.hidden = true; return; }
        const hit = Object.keys(TI).filter(t => { const f = fold(t); return w.some(x => f.includes(x)); }).sort((a, b) => TI[b] - TI[a]).slice(0, 24);
        msug.innerHTML = hit.length ? hit.map(t => `<button class="${S.tags.has(t) ? 'on' : ''}" data-t="${esc(t)}">${esc(t)}<i>${TI[t]}</i></button>`).join('') : '<span style="opacity:.6;font-size:.85rem">No matching tags</span>';
        msug.hidden = false;
    }
    const words2 = () => fold($('msearch').value).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    $('msearch').oninput = e => { clearTimeout(sT); sT = setTimeout(() => { S.q = e.target.value; renderMain(); if (S.view === 'lib') suggest(); }, 200); };
    $('msearch').onfocus = () => S.view === 'lib' && suggest();
    msug.onclick = e => { const b = e.target.closest('button'); if (b) { toggleTag(b.dataset.t); b.classList.toggle('on', S.tags.has(b.dataset.t)); } };
    document.addEventListener('pointerdown', e => { if (!e.target.closest('.sw')) msug.hidden = true; });
    let dT; $('chapterSearch').oninput = () => { clearTimeout(dT); dT = setTimeout(renderDrawer, 150); };
    $('homeBtn').onclick = () => {
        S.view = 'lib'; S.status = '';
        if (L.path === '') { S.q = ''; S.tags.clear(); $('msearch').value = ''; msug.hidden = true; renderMain(); scrollTo(0, 0); } else nav({b: ''});
    };

    /* ---------- routing: #b=<folder being browsed>&r=<chapter being read>  (refresh keeps your place) ---------- */
    const nav = (o, replace) => {
        const h = '#' + new URLSearchParams(o).toString();
        if (replace) { if (location.hash === h) { route(); return; } selfNav = true; const st = history.state; location.replace(h); try { history.replaceState(st, ''); } catch (e) {} }   // (replace() forgets history.state: put it back)
        else location.hash = h;
    };
    /* ---------- bookmarks overview: every bookmark of every chapter in one list (Shared/js/marksview.js) ---------- */
    let BMGO = null;   // a bookmark chosen in the overview: the chapter opens at that page
    const BMV = MarksView.create({title: 'Bookmarks', empty: 'No bookmarks yet. Press B while reading (or the bookmark button) to keep a page with a note.',
        load: () => getJSON('api/marks.php?all=1'),
        shape: it => ({title: disp(it.name), sub: it.series ? disp(it.series) : '', thumb: it.cover, port: true, marks: it.marks.map(x => ({i: x.i, label: 'p. ' + (x.p + 1), note: x.n}))}),
        open: (it, m) => { const x = it.marks.find(k => k.i === m.i), pg = x ? x.p : 0; if (reading() && cur && cur.path === it.path) { bmJump(pg); return; } BMGO = {path: it.path, p: pg}; location.hash = '#o=' + q(it.path); },
        remove: async (it, m) => { const r = await postJSON('api/marks.php', {op: 'delete', path: it.path, i: m.i}); if (r.error) toast('⚠ ' + r.error); return !r.error; }});
    $('mbm').onclick = () => BMV.open(); if (/[?&]bookmarks=1/.test(location.search)) setTimeout(() => BMV.open(), 400);

    /* ---------- smart collections: saved searches as chips (Shared/js/collections.js) ---------- */
    let PEND = null;
    const COL = Collections.create({section: 'manga', host: $('cols'),
        state: () => ({path: L.path, q: S.q.trim(), tags: [...S.tags], view: S.view, status: S.status, sort: S.sort}),
        active: () => !!(S.q.trim() || S.tags.size || S.view !== 'lib' || S.status),
        apply: c => {
            if ((c.path || '') !== L.path) { PEND = c; nav({b: c.path || ''}); return; }
            S.q = c.q || ''; S.tags = new Set(c.tags || []); S.view = c.view || 'lib'; S.status = c.status || ''; if (c.sort != null) S.sort = c.sort;
            $('msearch').value = S.q; msug.hidden = true; paintViews(); renderMain(); scrollTo(0, 0);
        }});
    /* ---------- series page header: cover, title, chapters / pages, Start / Continue.  Also the category bar (how loose chapters are grouped) ---------- */
    const CAPN = () => matchMedia('(max-width: 700px)').matches ? 4 : 6;   // chapters shown before "Show more": 4 on a phone, 6 on a computer
    const chHash = p => '#b=' + q(parentOf(p)) + '&g=' + q(p.split('/').pop());
    $('cmore').onclick = () => { L.pgAll = !L.pgAll; renderMain(); };   // gallery page: the first 4 / 6 pages, this shows the rest
    function renderSch() {   // chapter list under the header of a chapter page: the next chapters of its series (or more by the same artist)
        const el = $('sch'), s = L.ginfo; if (!(L.gname && s)) { el.hidden = true; return; }
        const se = s.series, src = se ? {label: 'Chapters', list: se.list} : (s.related && s.related.list && s.related.list.length ? s.related : {label: 'Chapters', list: [{path: s.path, title: s.title, pages: s.pages}]}); if (!src || !src.list || !src.list.length) { el.hidden = true; return; }
        const list = src.list; el.hidden = false;
        el.innerHTML = `<h3>${esc(src.label)} <small>${list.length}</small></h3><div class="chl">${list.map(c => `<a class="chi${c.path === s.path ? ' cur' : ''}" href="${chHash(c.path)}"><img loading="lazy" src="api/cover.php?path=${q(c.path)}" alt="" onerror="this.classList.add('x')"><span>${esc(disp(c.title))}<small>${c.pages} page${c.pages === 1 ? '' : 's'}</small></span></a>`).join('')}</div>`;
        const box = el.querySelector('.chl'), cu = el.querySelector('.chi.cur'); if (cu) box.scrollTop = Math.max(0, cu.offsetTop - box.offsetTop - 4);   // a 2 row window onto all chapters, already at this one
    }
    let sinfoKey = '', sinfoTok = 0, DIRECT = get('mdirect', '0') === '1';
    let ccKey = '';
    async function updateComments() {   // threads under the header: a chapter page = this chapter + its series; a series page = the series (ids, so they survive renames / moves)
        if (!(window.HubComments && window.HubAU && HubAU.acct && HubAU.acct.on)) return;
        let plan = [];
        if (L.gname && L.ginfo) { const s = L.ginfo; if (s.id) plan.push({scope: 'mchapter', target: s.id, title: s.series ? 'Chapter comments' : 'Comments'}); if (s.series && s.series.id) plan.push({scope: 'mseries', target: s.series.id, title: 'Series comments'}); }
        else if (L.vid) plan.push({scope: 'mseries', target: L.vid, title: 'Series comments'});
        else if (L.path && L.path.includes('/') && L.dirs.length && !L.coll && $('sinfo') && !$('sinfo').hidden) { const k = 'sid|' + L.path; if (L.sidKey !== k) { const r = await getJSON('api/library.php?a=nodeid&path=' + q(L.path)); L.sidKey = k; L.sid = r.kind === 'series' ? r.id : 0; } if (L.sid) plan.push({scope: 'mseries', target: L.sid, title: 'Series comments'}); }
        const key = plan.map(x => x.scope + x.target).join(',') + '|' + L.path; if (key === ccKey) return; ccKey = key;
        ['mc1', 'mc2'].forEach((id, i) => plan[i] ? HubComments.mount($(id), plan[i]) : HubComments.unmount($(id)));
    }
    async function renderInfo() { await renderInfo0(); updateComments().catch(() => {}); }
    async function renderInfo0() {
        const el = $('sinfo'), key = L.path + '|' + L.vid, t = ++sinfoTok;
        if (sinfoKey === key && !el.hidden) return;
        let d = null;
        if (L.gname && L.ginfo) {
            const s = L.ginfo, m = s.meta || {}, pos = posOf(s.path);
            const rows = [['Artist', m.artist], ['Circle', m.circle], ['Parody', m.parody], ['Language', m.lang], ['Translated by', m.group], ['Event', m.event], ['ID', m.id], ['Flags', (m.flags || []).join(', ')]].filter(x => x[1]);
            sinfoKey = key; el.hidden = false; el.className = 'sinfo';
            const se = s.series, chH = c => chHash(c.path);
            const strip = se ? `<div class="si-s"><a href="${se.path ? '#b=' + q(se.path) : '#b=' + q(se.cat) + '&v=' + se.id}">${esc(disp(se.title))}</a><span>${se.index ? 'chapter ' + se.index + ' of ' + se.total : ''}</span>${se.prev ? `<a class="sn" href="${chH(se.prev)}" title="${esc(se.prev.title)}">‹ Previous</a>` : ''}${se.next ? `<a class="sn" href="${chH(se.next)}" title="${esc(se.next.title)}">Next ›</a>` : ''}</div>` : `<div class="si-s"><a href="#b=${q(s.path.includes('/') ? s.path.split('/')[0] : '')}">${esc(s.path.includes('/') ? s.path.split('/')[0] : 'Library')}</a><span>single chapter · chapter 1 of 1</span></div>`;   // the series this chapter belongs to; a chapter that sits alone in its category is a series of one, so it gets the same strip
            el.innerHTML = `<div class="si-c"><img src="${s.cover ? esc("../" + s.cover) : "api/cover.php?path=" + q(s.path)}" alt="" onerror="this.classList.add('x')"></div><div class="si-b">${strip}<h2>${esc(s.title)}</h2>${rows.length ? `<dl class="si-m">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(String(v))}</dd>`).join('')}</dl>` : ''}<p>${s.pages} page${s.pages === 1 ? '' : 's'}</p><div class="si-a"><button type="button" id="gread" class="pri">${pos && !isDone(pos) && pos.pg > 0 ? 'Read from the start' : 'Read'}</button>${pos && !isDone(pos) && pos.pg > 0 ? `<button type="button" id="gcont">Continue · page ${pos.pg + 1}</button>` : ''}<a class="si-dl" href="api/zip.php?folder=${q(s.path)}">Download .zip</a></div></div>`;
            $('gread').onclick = () => { BMGO = {path: s.path, p: 0}; location.hash = '#o=' + q(s.path); };
            if ($('gcont')) $('gcont').onclick = () => { location.hash = '#o=' + q(s.path); };
            return;
        }
        if (L.vid && L.vinfo) { const s = L.vinfo; d = {title: s.title, cover: s.cover ? '../' + s.cover : (s.list[0] ? 'api/cover.php?path=' + q(s.list[0].path) : ''), chapters: s.chapters, pages: s.pages, note: 'grouped by name', paths: s.list.map(c => c.path), first: s.list[0] && s.list[0].path}; }
        else if (L.path.includes('/') && L.dirs.length && !L.coll) {   // (a folder named like a franchise / character is a collection of separate galleries: no series header)
            const i = await getJSON('api/info.php?path=' + q(L.path)); if (t !== sinfoTok) return;
            if (i.kind === 'series') d = {title: L.path.split('/').pop(), cover: 'api/cover.php?path=' + q(L.path), chapters: i.chapters, pages: i.pages, paths: null, first: i.first ? join(L.path, i.first) : null, prefix: L.path + '/'};
        }
        if (t !== sinfoTok) return;
        if (!d) {   // top level of a category: only the grouping switch
            if (L.path && !L.path.includes('/')) {
                const c = await getJSON('api/library.php?a=cats'); if (t !== sinfoTok) return; const m = ((c.cats || []).find(x => x.name === L.path) || {}).mode;
                if (m) { sinfoKey = key; el.hidden = false; el.className = 'sbar'; el.innerHTML = `<span>${m === 'series' ? 'Loose chapters like “Title 1”, “Title ch2” are grouped into one series.' : 'Every folder is shown on its own (gallery mode).'}</span><button type="button" id="simode">${m === 'series' ? 'Show every folder on its own' : 'Group loose chapters'}</button>`;
                    $('simode').onclick = async () => { $('simode').disabled = true; const r = await postJSON('api/library.php?a=setmode', {cat: L.path, mode: m === 'series' ? 'gallery' : 'series'}); if (r.error) toast('⚠ ' + r.error); L.ready = false; sinfoKey = ''; route(); }; return; }
            }
            el.hidden = true; sinfoKey = ''; return;
        }
        sinfoKey = key; el.hidden = false; el.className = 'sinfo';
        const cont = d.paths ? posIdx.find(x => d.paths.includes(x)) : posIdx.find(x => x.startsWith(d.prefix));
        el.innerHTML = `<div class="si-c"><img src="${esc(d.cover)}" alt="" onerror="this.classList.add('x')"></div><div class="si-b"><h2>${esc(disp(d.title))}</h2><p>${d.chapters} chapter${d.chapters === 1 ? '' : 's'} · ${d.pages} page${d.pages === 1 ? '' : 's'}${d.note ? ' · ' + d.note : ''}</p><div class="si-a">${cont ? `<button type="button" id="sicont" class="pri">${isDone(posOf(cont)) ? 'Next chapter' : 'Continue'} · ${esc(cont.split('/').pop())}</button>` : ''}${d.first ? `<button type="button" id="sifirst"${cont ? '' : ' class="pri"'}>Start from the first chapter</button>` : ''}<button type="button" id="sidirect" title="Chapters of a series can open their own page (info + pages) or go straight to the reader">${DIRECT ? 'Chapters: straight to the reader' : 'Chapters: open their page'}</button></div></div>`;
        $('sidirect').onclick = () => { DIRECT = !DIRECT; store('mdirect', DIRECT ? '1' : '0'); sinfoKey = ''; renderMain(); };
        if (cont) $('sicont').onclick = () => resume(cont);
        if (d.first) $('sifirst').onclick = () => { location.hash = '#o=' + q(d.first); };
    }
    mgrid.addEventListener('click', e => {   // a page thumbnail of the gallery page opens the reader at that page
        const c = e.target.closest('.pcard'); if (!c || !L.ginfo) return; e.preventDefault();
        BMGO = {path: L.ginfo.path, p: +c.dataset.pg}; location.hash = '#o=' + q(L.ginfo.path);
    });
    async function showListing(b) {
        const t = rTok;   // a newer navigation started while we waited = this answer is stale
        $('scanCount').textContent = 'Loading…';
        const d = await getJSON('api/browse.php?path=' + q(b));
        if (t !== rTok) return false;
        if (d.error === 'Network error') { $('scanCount').textContent = 'No connection'; loadFail('Could not load the list', () => route(), () => b && nav({b: ''}, true)); return false; }
        if (d.error) { $('scanCount').textContent = d.error; if (b) nav({b: ''}, true); else mgrid.innerHTML = `<div class="fmsg">${esc(d.error)}. Check that storage/manga exists.</div>`; return false; }
        const vs = nul(), gal = nul();   // category level: loose chapters that belong together become one card (api/library.php decides; nothing moves on disk)
        if (b && !b.includes('/')) { const g = await getJSON('api/library.php?a=cat&name=' + q(b)); if (t !== rTok) return false; const hide = new Set();
            for (const it of g.items || []) if (it.kind === 'vseries' && it.members && !d.dirs.includes(it.title)) { if (it.cover) it.cover = '../' + it.cover; vs[it.title] = it; it.members.forEach(m => hide.add(m)); }
            d.dirs = d.dirs.filter(n => !hide.has(n)).concat(Object.keys(vs)); }
        let coll = false; { const k = await getJSON('api/library.php?a=kids&path=' + q(b)); if (t !== rTok) return false; Object.assign(gal, k.kids || {}); coll = !!k.collection; }   // which of these folders are chapters (they open the chapter page)
        d.dirs = orderDirs(d.dirs);   // [numbers] in a name only help searching, they are not part of the order
        L = {path: b, dirs: d.dirs, manual: mnl(d.manual), ready: true, dict: d.dict || {}, coll, vs, gal, vid: 0, vmem: [], vinfo: null, gname: '', ginfo: null}; S.q = ''; S.tags.clear(); S.view = 'lib'; S.status = '';
        $('msearch').value = ''; $('chapterSearch').value = ''; msug.hidden = true;
        if (PEND && (PEND.path || '') === b) { const c = PEND; PEND = null; S.q = c.q || ''; S.tags = new Set(c.tags || []); S.view = c.view || 'lib'; S.status = c.status || ''; if (c.sort != null) S.sort = c.sort; $('msearch').value = S.q; paintViews(); }   // a collection that lives in another folder: now that the folder is open, its search is applied
        derive(); renderCrumbs(); renderMain(); renderDrawer(); $('scanCount').textContent = `${d.dirs.length} folders`;
        return true;
    }
    async function route() {
        const tok = ++rTok;   // every await below checks it: only the newest navigation may touch the screen (older answers used to win when they arrived last)
        const h = new URLSearchParams(location.hash.slice(1)), o = h.get('o'), b = h.get('b') || '', r = h.get('r'), v = +h.get('v') || 0, g = h.get('g') || '';
        if (o) {   // a card was clicked: folders with sub-folders open as a list, folders with pictures open the reader
            const d = await getJSON('api/browse.php?path=' + q(o));
            if (tok !== rTok) return;
            if (d.error) { toast('That folder no longer exists.'); loadState(); return nav({b: ''}, true); }
            return d.dirs.length || !d.imgs ? nav({b: o}, true) : nav({b: parentOf(o), r: o}, true);
        }
        if (!L.ready || L.path !== b) { if (!await showListing(b)) return; }
        if (tok !== rTok) return;
        if ((L.vid || 0) !== v) {   // #b=<category>&v=<id>: the chapters of one grouped series
            L.vid = 0; L.vmem = []; L.vinfo = null;
            L.showAll = false;
            if (v) { const s = await getJSON('api/library.php?a=series&id=' + v); if (tok !== rTok) return; if (s.list) { L.vid = v; L.vinfo = s; L.vmem = s.list.map(c => c.path.split('/').pop()); } }
            sinfoKey = ''; renderMain(); scrollTo(0, 0);
        }
        if ((L.gname || '') !== g) {   // #b=<category>&g=<folder>: the page of one gallery / single chapter
            L.gname = ''; L.ginfo = null;
            L.pgAll = false;
            if (g && L.gal && L.gal[g]) { const s = await getJSON('api/library.php?a=chapter&path=' + q(join(L.path, g))); if (tok !== rTok) return; if (s.kind === 'gallery') { L.gname = g; L.ginfo = s; } }
            sinfoKey = ''; renderMain(); scrollTo(0, 0);
        }
        r ? await openReader(r, tok) : closeReader();
        if (tok === rTok && !selfNav) store('mlast', location.hash);
    }
    addEventListener('hashchange', e => {
        if (selfNav) selfNav = false;
        else if (history.state == null) {   // a new history entry made by clicking a card: remember whether the page before it was a list. Then X can go Back (no duplicate entries, no old chapter coming back)
            try { if (/(^|&)o=/.test(new URL(e.newURL).hash.slice(1))) history.replaceState({fl: !new URLSearchParams(new URL(e.oldURL).hash.slice(1)).has('r')}, ''); } catch (x) {}
        }
        route();
    });

    /* ---------- reader settings: scroll size, auto-scroll, auto next chapter (all remembered) ---------- */
    const RS = {size: clampN(+get('ms_size', 25), 0, 100), spd: clampN(+get('ms_spd', 1), 1, 10), next: get('ms_next', '1') === '1', nextN: Math.round(clampN(+get('ms_nextn', 3), 0, 10))};
    let autoOn = false, keepAuto = false, raf = 0, lastTs = 0, acc = 0, endCount = 0, endT = 0, endClock = 0, lastCount = 0;
    const reading = () => !reader.hidden;
    const atEnd = () => reader.scrollTop >= reader.scrollHeight - reader.clientHeight - 2;
    const pageStep = () => reader.clientHeight * RS.size / 100;
    function paintRS() {
        $('sizeNum').value = RS.size; $('sizeRange').value = RS.size; $('spdNum').value = RS.spd; $('spdRange').value = RS.spd; $('nextNum').value = RS.nextN;
        $('autoTog').classList.toggle('on', autoOn); $('autoTog').setAttribute('aria-pressed', autoOn);
        $('nextTog').classList.toggle('on', RS.next); $('nextTog').setAttribute('aria-pressed', RS.next);
        $('autoBtn').classList.toggle('on', autoOn); icon($('autoBtn'), autoOn ? 'pause' : 'play');
    }
    const setSize = v => { RS.size = clampN(Math.round(v), 0, 100); store('ms_size', RS.size); paintRS(); };
    const setSpd = v => { RS.spd = clampN(Math.round(v * 2) / 2, 1, 10); store('ms_spd', RS.spd); paintRS(); };
    const setNextN = v => { RS.nextN = Math.round(clampN(v, 0, 10)); store('ms_nextn', RS.nextN); paintRS(); };
    function setAuto(on) {
        autoOn = on && reading(); paintRS();
        if (autoOn && !raf) { lastTs = 0; acc = 0; raf = requestAnimationFrame(tick); }
    }
    function tick(ts) {   // smooth auto-scroll: speed x (scroll size) per second
        if (!autoOn || !reading()) { raf = 0; return; }
        const dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0; lastTs = ts;
        if (atEnd()) { endClock += dt; if (endClock >= 1) { endClock = 0; countEnd(true); } if (!RS.next || !hasNext()) { setAuto(false); raf = 0; return; } }
        else endClock = 0;
        acc += dt * RS.spd * pageStep(); const whole = Math.floor(acc);
        if (whole >= 1) { reader.scrollTop += whole; acc -= whole; }
        raf = requestAnimationFrame(tick);
    }
    const hasNext = () => cur && cur.idx >= 0 && cur.idx < cur.sib.length - 1;
    function countEnd(force) {   // each try to scroll past the last page counts; after N tries the next chapter opens
        if (!RS.next || !hasNext() || (cur && cur.want)) return;
        const now = Date.now(); if (!force && now - lastCount < 450) return; lastCount = now;
        endCount++; clearTimeout(endT); endT = setTimeout(() => endCount = 0, 4000);
        if (endCount >= RS.nextN) { endCount = 0; toast('Next chapter…'); step(1); }
        else { const left = RS.nextN - endCount; toast(`Scroll ${left} more time${left > 1 ? 's' : ''} for the next chapter`); }
    }
    function scrollStep(dir) { const px = pageStep() * dir; if (px) reader.scrollBy({top: px, behavior: 'smooth'}); }
    $('sUp').onclick = () => setSize(RS.size + 5); $('sDown').onclick = () => setSize(RS.size - 5);   // these change the NUMBER (5 each); the arrow keys do the scrolling
    $('sizeRange').oninput = e => setSize(+e.target.value);
    $('sizeNum').onchange = e => { setSize(+e.target.value); e.target.blur(); };
    $('spdRange').oninput = e => setSpd(+e.target.value);
    $('spdDown').onclick = () => setSpd(RS.spd - 0.5); $('spdUp').onclick = () => setSpd(RS.spd + 0.5);   // 0.5 each
    $('spdNum').onchange = e => { setSpd(+e.target.value); e.target.blur(); };
    $('nextNum').onchange = e => { setNextN(+e.target.value); e.target.blur(); };
    $('autoTog').onclick = $('autoBtn').onclick = () => setAuto(!autoOn);
    $('nextTog').onclick = () => { RS.next = !RS.next; store('ms_next', RS.next ? 1 : 0); paintRS(); };
    $('setBtn').onclick = () => { $('rsettings').hidden = !$('rsettings').hidden; };
    document.addEventListener('pointerdown', e => { if (!$('rsettings').hidden && !e.target.closest('#rsettings,#setBtn')) $('rsettings').hidden = true; });
    reader.addEventListener('wheel', e => { if (e.deltaY > 0 && atEnd()) countEnd(); }, {passive: true});
    let ty = 0; reader.addEventListener('touchstart', e => { ty = e.touches[0].clientY; }, {passive: true});
    reader.addEventListener('touchend', e => { if (ty - e.changedTouches[0].clientY > 40 && atEnd()) countEnd(); }, {passive: true});
    paintRS();

    /* ---------- reader ---------- */
    /* ---------- reading position: "page/total" per chapter (newest 1500 chapters kept), progress on cards, continue button on series ---------- */
    const POSMAX = 1500, rmKey = k => { try { localStorage.removeItem(k); } catch (e) {} };
    let posIdx = []; try { posIdx = JSON.parse(get('mp_idx', '[]')); if (!Array.isArray(posIdx)) posIdx = []; } catch (e) { posIdx = []; }
    if (get('mp_idx') === undefined) try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('mp:')) posIdx.push(k.slice(3)); } store('mp_idx', JSON.stringify(posIdx)); } catch (e) {}   // adopt what the old version saved
    const posOf = p => { const m = /^(\d+)(?:\/(\d+))?$/.exec(get('mp:' + p, '') || ''); return m ? {pg: +m[1], tot: +(m[2] || 0)} : null; };
    const isDone = z => !!z && z.tot > 1 && z.pg >= z.tot - 1;
    function setPos(p, pg, tot) {
        store('mp:' + p, pg + '/' + tot);
        if (posIdx[0] !== p) { posIdx = [p, ...posIdx.filter(x => x !== p)]; while (posIdx.length > POSMAX) rmKey('mp:' + posIdx.pop()); store('mp_idx', JSON.stringify(posIdx)); }
    }
    function forgetPos(p) { rmKey('mp:' + p); if (posIdx.includes(p)) { posIdx = posIdx.filter(x => x !== p); store('mp_idx', JSON.stringify(posIdx)); } }
    function movePos(old, nw) {   // a renamed folder keeps its reading positions
        if (old === nw) return;
        posIdx = posIdx.map(p => { if (p !== old && !p.startsWith(old + '/')) return p; const np = nw + p.slice(old.length), v = get('mp:' + p, null); rmKey('mp:' + p); if (v != null) store('mp:' + np, v); return np; });
        store('mp_idx', JSON.stringify(posIdx));
    }
    const progHTML = p => { const z = posOf(p); if (!z || !z.tot) return ''; return isDone(z) ? '<span class="rdb">✓ read</span>' : z.pg > 0 ? `<i class="rbar" style="width:${Math.round(100 * z.pg / (z.tot - 1))}%"></i>` : ''; };
    const contHTML = p => { const pre = p + '/', c = posIdx.find(x => x.startsWith(pre)); return c ? `<button class="rcont${isDone(posOf(c)) ? ' done' : ''}" data-c="${esc(c)}" aria-label="Continue reading" title="${isDone(posOf(c)) ? 'Open the next chapter' : 'Continue reading'}">${isDone(posOf(c)) ? '✓' : '▶'} ${esc(c.slice(pre.length))}</button>` : ''; };
    function paintProg() {   // refresh the bars / badges of the cards on screen (after reading)
        document.querySelectorAll('.card[data-p]').forEach(c => {
            const th = c.querySelector('.th,.fth'); if (!th) return;
            th.querySelectorAll('.rbar,.rdb,.rcont').forEach(x => x.remove());
            const h = progHTML(c.dataset.p) + contHTML(c.dataset.p); if (h) th.insertAdjacentHTML('beforeend', h);
        });
    }
    async function resume(c) {   // series card: open the chapter you were reading (or the one after it, if you finished it)
        let target = c;
        if (isDone(posOf(c))) { const d = sortedSib(await getJSON('api/chapter.php?path=' + q(c))), i = d.siblings ? d.siblings.indexOf(d.title) : -1; if (i >= 0 && d.siblings[i + 1] != null) target = join(parentOf(c), d.siblings[i + 1]); }
        location.hash = '#o=' + q(target);
    }

    /* ---------- reader ---------- */
    let seq = null, pageIO = null, imgs = [], posT = 0, uiT = 0, restoring = false, scrolled = false, quietUntil = 0, pf = [], pfFor = '';
    const hasAR = typeof CSS !== 'undefined' && !!CSS.supports && CSS.supports('aspect-ratio', '1 / 1');
    function teardown() { seq?.stop(); seq = null; pageIO?.disconnect(); pageIO = null; imgs = []; restoring = false; canvas.innerHTML = ''; }   // frees every decoded page
    function curPage() {   // index of the picture at the top of the screen
        if (!imgs.length) return 0;
        let lo = 0, hi = imgs.length - 1; const y = reader.scrollTop + 10;
        while (lo < hi) { const m = (lo + hi) >> 1; imgs[m].offsetTop + imgs[m].offsetHeight < y ? lo = m + 1 : hi = m; }
        return lo;
    }
    function savePos() { if (cur && imgs.length && !restoring && scrolled) setPos(cur.path, atEnd() ? imgs.length - 1 : curPage(), imgs.length); }   // (at the very bottom = last page, even when it is a short one)   // (an untouched chapter never overwrites a saved position)
    function readPct() {   // how much of the chapter is behind you: page number + how far into the current page, 100 % at the bottom
        if (!imgs.length) return 0; if (atEnd()) return 100;
        const i = curPage(), im = imgs[i], f = im.offsetHeight ? clampN((reader.scrollTop - im.offsetTop) / im.offsetHeight, 0, 1) : 0;
        return Math.min(99, Math.round(100 * (i + f) / imgs.length));
    }
    function paintPage() { if (cur && imgs.length) { if (seq && !restoring) seq.at(curPage()); const pc = readPct(), b = $('currentChapterDisplay'); b.textContent = cur.title + ' · ' + (curPage() + 1) + '/' + imgs.length + ' · ' + pc + '%'; b.style.setProperty('--rp', pc + '%'); } }
    async function prefetchCheck() {   // near the end of a chapter: warm the cache with the first pictures of the next one
        if (!cur || !hasNext() || pfFor === cur.path || curPage() < imgs.length - 4) return;
        pfFor = cur.path; const d = await getJSON('api/chapter.php?path=' + q(join(cur.parent, cur.sib[cur.idx + 1])));
        pf = (d.pages || []).filter(u => !/\.pdf$/i.test(u)).slice(0, (d.ds || seq) ? 1 : 3).map(u => { const im = new Image(); im.src = '../' + u; return im; });
    }
    async function openReader(p, tok = rTok) {
        if (cur && cur.path === p && reading()) { skipDir = 0; return; }
        const d = sortedSib(await getJSON('api/chapter.php?path=' + q(p)), p);
        if (tok !== rTok) return;   // the user already went somewhere else
        if (d.error === 'Network error') { skipDir = 0; if (cur) cur.want = ''; return loadFail('Could not load the chapter', () => openReader(p, rTok), () => nav({b: L.ready ? L.path : parentOf(p)}, true)); }
        if (d.error) { skipDir = 0; if (cur) cur.want = ''; toast('That chapter no longer exists.'); forgetPos(p); loadState(); return nav({b: L.ready ? L.path : parentOf(p)}, true); }
        if (!d.pages.length) {   // empty folder (e.g. "Extras"): keep going the way the user was stepping, otherwise stay where we were
            const par = parentOf(p), i = d.siblings.indexOf(d.title), nx = skipDir && i >= 0 ? d.siblings[i + skipDir] : null;
            if (nx != null) return nav({b: par, r: join(par, nx)}, true);
            skipDir = 0; toast('That chapter has no pages (empty folder).');
            if (cur) { cur.want = ''; return nav({b: cur.parent, r: cur.path}, true); }
            loadState(); return nav({b: L.ready ? L.path : par}, true);
        }
        skipDir = 0;
        const parent = parentOf(p);
        if (L.path !== parent) { if (!await showListing(parent)) return; }
        if (keepAuto) keepAuto = false; else setAuto(false);   // auto-scroll stays on when you go to the next/previous chapter, not when you reopen one
        endCount = 0; endClock = 0;
        cur = {path: p, title: disp(d.title), parent, sib: d.siblings, idx: d.siblings.indexOf(d.title), want: ''};
        postJSON('api/state.php?a=seen', {path: p}).then(async () => { if (S.view === 'recent') { await loadState(); renderMain(); } });
        document.querySelectorAll('.card.active').forEach(c => c.classList.remove('active'));
        document.querySelectorAll(`.card[data-p="${CSS.escape(p)}"]`).forEach(c => c.classList.add('active'));
        $('currentChapterDisplay').textContent = disp(d.title); $('currentChapterDisplay').title = disp(d.title); $('currentChapterDisplay').style.setProperty('--rp', '0%');
        $('prevChapterBtn').disabled = cur.idx <= 0; $('nextChapterBtn').disabled = !hasNext();
        $('zipBtn').href = 'api/zip.php?folder=' + q('storage/manga/' + p); $('zipBtn').setAttribute('download', ARC_EXT.test(d.title) ? d.title : d.title + '.zip'); $('zipBtn').classList.remove('disabled');

        teardown(); reader.hidden = false; $('rclose').hidden = false; body.classList.add('reading', 'lock'); reader.scrollTop = 0; scrolled = false; quietUntil = Date.now() + 500;
        // pages far from the screen are unloaded again, so long galleries don't eat the phone's memory
        pageIO = new IntersectionObserver(es => es.forEach(en => {
            const im = en.target;
            if (en.isIntersecting) { if (!im.getAttribute('src')) { if (seq) { if (!restoring) seq.show(im); } else im.src = im.dataset.src; } }   // Settings > Loading: "one after another" fetches the pages itself
            else if ((seq && seq.hide(im)) || (im.getAttribute('src') && im.complete && im.naturalHeight)) {
                if (hasAR) { im.style.aspectRatio = im.naturalWidth + ' / ' + im.naturalHeight; im.style.minHeight = '0'; }   // keeps its height even when the page width (zoom) changes
                else im.style.height = im.clientHeight + 'px';
                im.removeAttribute('src');
            }
        }), {root: reader, rootMargin: (d.ds ? '120%' : '250%') + ' 0px'});
        const frag = document.createDocumentFragment();
        d.pages.forEach(u => {
            if (u.toLowerCase().endsWith('.pdf')) { const f = document.createElement('iframe'); f.loading = 'lazy'; f.src = '../' + u; f.className = 'pdf-frame'; frag.appendChild(f); return; }
            const im = new Image(); im.className = 'manga-page'; im.decoding = 'async'; im.alt = ''; im.dataset.src = '../' + u; im.onload = () => { im.style.height = ''; im.style.aspectRatio = ''; im.style.minHeight = ''; };
            frag.appendChild(im); imgs.push(im); pageIO.observe(im);
        });
        if (hasNext()) {
            const c = document.createElement('div'); c.className = 'next-chapter-card';
            const b = document.createElement('button'); b.textContent = '▶ Next: ' + disp(d.siblings[cur.idx + 1]); b.onclick = () => step(1); c.appendChild(b); frag.appendChild(c);
        }
        canvas.appendChild(frag);
        if (innerWidth <= 900) closeDrawer();
        const z = posOf(p); let saved = z && !isDone(z) ? z.pg : 0;   // continue where you stopped (a finished chapter starts from the top again)
        if (BMGO && BMGO.path === p) { saved = Math.min(BMGO.p, imgs.length - 1); BMGO = null; }   // ... unless a bookmark was chosen in the overview
        seq = (window.HubLoad && HubLoad.seq(imgs, {par: HubLoad.cfg().pagePar, start: saved})) || null;   // pages one after another, from where you continue (null = the normal way)
        if (seq && HubLoad.cfg().gate) seq.gate({onBack: () => $('rclose').click()});   // "Loading  0 / N pages  [Skip loading]"
        setPos(p, z ? z.pg : 0, imgs.length); paintPage(); bmLoad();
        if (saved > 0 && imgs[saved]) {
            restoring = true;
            if (seq) { seq.show(imgs[saved]); await Promise.race([seq.when(saved), new Promise(r => setTimeout(r, 25000))]); await imgs[saved].decode().catch(() => {}); }   // only THIS page first, the others follow
            else {
            imgs.slice(0, saved + 1).forEach(i => i.src = i.dataset.src);
            await Promise.race([Promise.all(imgs.slice(0, saved + 1).map(i => i.decode().catch(() => {}))), new Promise(r => setTimeout(r, 5000))]);
            }
            if (tok !== rTok || !cur || cur.path !== p) return;   // another chapter owns the screen now (imgs is not ours any more)
            imgs[saved].scrollIntoView(); restoring = false; quietUntil = Date.now() + 600; paintPage();
            // While we jumped, the observer's "this page is on screen" messages were ignored (restoring) and it only talks again when something CHANGES,
            // so the pages around the start page were fetched but never shown. Observing again makes it report the current state once more.
            requestAnimationFrame(() => { if (tok !== rTok || !cur || cur.path !== p || !pageIO) return; imgs.forEach(im => { pageIO.unobserve(im); pageIO.observe(im); }); });
        }
    }
    function closeReader() {
        if (!reading()) return;
        savePos(); setAuto(false); reader.hidden = true; $('rclose').hidden = true; $('rsettings').hidden = true; body.classList.remove('reading', 'lock'); teardown(); cur = null;
        $('currentChapterDisplay').textContent = 'No Chapter Loaded'; $('currentChapterDisplay').style.setProperty('--rp', '0%'); $('zipBtn').classList.add('disabled');
        document.querySelectorAll('.card.active').forEach(c => c.classList.remove('active'));
        paintProg();
    }
    const step = dir => {
        if (!cur || cur.sib[cur.idx + dir] == null) return;
        const want = join(cur.parent, cur.sib[cur.idx + dir]); if (cur.want === want) return;   // already on its way
        savePos(); cur.want = want; skipDir = dir; keepAuto = autoOn; nav({b: cur.parent, r: want}, true);
    };
    $('prevChapterBtn').onclick = () => step(-1); $('nextChapterBtn').onclick = () => step(1);
    $('rclose').onclick = () => history.state && history.state.fl ? history.back() : nav({b: cur ? cur.parent : L.path}, true);   // came from a list = Back, otherwise (reload, bookmark, drawer) go to the list
    canvas.onclick = e => { if (e.target === canvas) $('rclose').click(); };   // click the side space = go back

    reader.addEventListener('scroll', () => {
        $('scrollTopBtn').classList.toggle('show', reader.scrollTop > 600);
        if (!atEnd()) endCount = 0;
        if (!cur) return;
        if (Date.now() > quietUntil) scrolled = true;
        if (RS.nextN === 0 && RS.next && scrolled && !restoring && Date.now() > quietUntil && atEnd() && hasNext()) countEnd(true);   // 0 = no extra scrolls needed
        if (!uiT) uiT = setTimeout(() => { uiT = 0; paintPage(); }, 120);
        if (posT) return;
        posT = setTimeout(() => { posT = 0; savePos(); prefetchCheck(); }, 400);   // remember the page you are on
    }, {passive: true});
    $('scrollTopBtn').onclick = () => reader.scrollTo({top: 0, behavior: 'smooth'});

    /* ---------- bookmarks with notes inside a chapter: api/marks.php (storage/mmarks.json). B adds one at the page you are on; the button opens the list ---------- */
    let BM = [];
    const bmPost = o => postJSON('api/marks.php', o);
    function bmPaintBtn() { const n = BM.length; $('rmarkn').textContent = n ? n : ''; $('rmark').classList.toggle('has', n > 0); }
    async function bmLoad() { const p = cur && cur.path; BM = []; bmPaintBtn(); if (!p) return; const r = await getJSON('api/marks.php?path=' + q(p)); if (!cur || cur.path !== p) return; BM = r.marks || []; bmPaintBtn(); if (!$('bmmodal').hidden) bmPaintList(); }
    function bmPaintList() {
        if (document.activeElement && document.activeElement.classList.contains('bmnote')) return;   // not under a note that is being typed
        $('bmlist').innerHTML = BM.length ? BM.map(b => `<div class="bmrow" data-i="${esc(b.i)}" data-p="${b.p}"><button class="bmgo" type="button" title="Go to page ${b.p + 1}">Page ${b.p + 1}</button><input class="bmnote" maxlength="200" placeholder="Add a note…" value="${esc(b.n)}" aria-label="Note for page ${b.p + 1}" autocomplete="off"><button class="bmdel" type="button" aria-label="Delete bookmark" title="Delete">×</button></div>`).join('') : '<p class="hint">No bookmarks in this chapter yet.</p>';
    }
    function bmOpen() { if (!cur) return; $('bmsub').textContent = cur.title + ' · page ' + (curPage() + 1) + ' of ' + imgs.length; bmPaintList(); $('bmmodal').hidden = false; setTimeout(() => $('bmclose').focus(), 30); }
    const bmClose = () => { document.activeElement?.blur?.(); $('bmmodal').hidden = true; };
    async function bmAdd(focusNote) {
        if (!cur || !imgs.length) return; const pg = curPage(), near = BM.find(b => b.p === pg);
        if (near) { toast('Page ' + (pg + 1) + ' is bookmarked already'); return near; }
        const p = cur.path, r = await bmPost({op: 'add', path: p, p: pg}); if (r.error) { toast('⚠ ' + r.error); return; }
        if (!cur || cur.path !== p) return; BM = r.marks || []; bmPaintBtn(); toast('Bookmarked page ' + (pg + 1)); if (!$('bmmodal').hidden) bmPaintList();
        return BM.find(b => b.i === r.i);
    }
    async function bmJump(pg) {   // the same way the saved position is restored: load the pages above it first so the heights are right
        if (!imgs[pg]) return; restoring = true;
        if (seq) { seq.at(pg); seq.show(imgs[pg]); await Promise.race([seq.when(pg), new Promise(r => setTimeout(r, 25000))]); await imgs[pg].decode().catch(() => {}); }
        else {
        imgs.slice(0, pg + 1).forEach(i => { if (!i.getAttribute('src')) i.src = i.dataset.src; });
        await Promise.race([Promise.all(imgs.slice(0, pg + 1).map(i => i.decode().catch(() => {}))), new Promise(r => setTimeout(r, 5000))]);
        }
        if (imgs[pg]) imgs[pg].scrollIntoView(); restoring = false; quietUntil = Date.now() + 600; paintPage();
    }
    $('rmark').onclick = bmOpen;
    $('bmclose').onclick = bmClose; $('bmmodal').onclick = e => { if (e.target === $('bmmodal')) bmClose(); };
    $('bmmodal').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing && e.target.classList.contains('bmnote')) { e.preventDefault(); $('bmclose').focus(); } });   // (focus stays inside the dialog)
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('bmmodal').hidden) { e.stopImmediatePropagation(); e.preventDefault(); bmClose(); } }, true);   // Esc closes THIS dialog only, wherever the focus is (it used to be able to close the reader behind it)
    $('bmadd').onclick = async () => { const b = await bmAdd(true); bmPaintList(); if (b) { const el = $('bmlist').querySelector(`[data-i="${CSS.escape(b.i)}"] .bmnote`); if (el) { el.scrollIntoView({block: 'nearest'}); el.focus(); } } };
    $('bmlist').onclick = async e => {
        const row = e.target.closest('.bmrow'); if (!row) return;
        if (e.target.closest('.bmgo')) { bmClose(); bmJump(+row.dataset.p); return; }
        if (e.target.closest('.bmdel')) { const p = cur && cur.path, r = await bmPost({op: 'delete', path: p, i: row.dataset.i}); if (!cur || cur.path !== p) return; if (r.error && !r.marks) { toast('⚠ ' + r.error); return; } BM = r.marks || []; bmPaintBtn(); bmPaintList(); }
    };
    $('bmlist').addEventListener('change', async e => {
        const row = e.target.closest('.bmrow'); if (!row || !e.target.classList.contains('bmnote')) return;
        const p = cur && cur.path, r = await bmPost({op: 'edit', path: p, i: row.dataset.i, n: e.target.value}); if (!cur || cur.path !== p) return;
        if (r.error) toast('⚠ ' + r.error); if (r.marks) BM = r.marks; bmPaintBtn();
    });
    document.addEventListener('keydown', e => {   // B = bookmark this page (the note is added with the button)
        if (e.key.toLowerCase() !== 'b' || !reading() || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) || document.querySelector('.hmodal:not([hidden]), .bp:not([hidden]), .hubmenu:not([hidden]), .bconfirm:not([hidden])')) return;
        e.preventDefault(); bmAdd(false);
    });

    /* ---------- favorites ---------- */
    let favPath = '';
    $('sopts').onclick = async e => {
        const b = e.target.closest('button'); if (!b) return; $('smodal').hidden = true;
        if (favBulk) { favBulk = false; return bulkFav(true, b.dataset.s || '', !!b.dataset.keep); }
        failed(await postJSON('api/state.php?a=fav', {path: favPath, on: 1, status: b.dataset.s})); await loadState(); if (S.view === 'fav') renderMain();
    };
    const closeFavPick = () => { $('smodal').hidden = true; favBulk = false; };
    $('scancel').onclick = closeFavPick; $('smodal').onclick = e => { if (e.target === $('smodal')) closeFavPick(); };
    async function toggleFavM(p) {
        if (p in FAV) { failed(await postJSON('api/state.php?a=fav', {path: p, on: 0})); await loadState(); if (S.view === 'fav') renderMain(); return; }
        favPath = p; favBulk = false; $('smT').textContent = 'Added to favorites ♥'; $('smsub').textContent = 'Add a label to it?';
        $('sopts').innerHTML = MSTATUS.map(s => `<button data-s="${esc(s)}">${esc(s)}</button>`).join('') + '<button data-s="" class="plain">No label</button>'; $('smodal').hidden = false;
        setTimeout(() => $('sopts').querySelector('button')?.focus(), 30);
    }

    /* ---------- editor: name, tags (the ones it already has), favorite, with ( ) and [ ] suggestions ---------- */
    const modal = $('modal'), mname = $('mname'), msugs = $('msugs'); let EN = null, MT = [];
    const fillStatus = sel => { $('mstatus').innerHTML = '<option value="">(no tag)</option>' + MSTATUS.map(s => `<option value="${esc(s)}"${s === sel ? ' selected' : ''}>${esc(s)}</option>`).join(''); };
    const drawMT = () => {
        const p = parseName(mname.value);
        const auto = [...p.lang.map(t => ['🌐', t]), ...p.cat.map(t => ['📂', t]), ...p.tag.map(t => ['#', t]), ...p.other.map(t => ['🏷', t]), ...p.character.map(t => ['👤', t])];
        $('mtagl').innerHTML = auto.map(([i, t]) => `<span class="auto" title="comes from the name">${i} ${esc(t)}</span>`).join('') + MT.map(t => `<span>⭐ ${esc(t)} <u data-t="${esc(t)}">×</u></span>`).join('') || '<em>no tags</em>';
    };
    async function openEditor(p) {
        const info = await getJSON('api/state.php?a=info&path=' + q(p));
        if (info.error || !('manual' in info)) { toast('Could not load that folder - check the connection and try again.'); return; }   // (saving from an empty editor used to delete its favorite + tags)
        EN = {path: p};
        mname.value = disp(p.split('/').pop()); $('martist').value = info.artist || ''; MT = [...(info.manual || [])]; $('mfav').checked = !!info.fav; fillStatus(info.fav ? info.fav.s : ''); $('mstatus').disabled = !info.fav;
        drawMT(); msugs.innerHTML = ''; $('merr').textContent = ''; $('mnewtag').value = ''; modal.hidden = false; mname.focus();
        if (!NAMES) { NAMES = await getJSON('api/names.php'); if (!NAMES.paren) NAMES = {paren: [], bracket: [], brace: []}; }
    }
    function sugCheck() {
        const pos = mname.selectionStart, m = mname.value.slice(0, pos).match(/([({\[])([^()\[\]{}]*)$/);
        if (!m || !NAMES) { msugs.innerHTML = ''; return; }
        const t = m[2].trim().toLowerCase(), list = (m[1] === '(' ? NAMES.paren : m[1] === '[' ? NAMES.bracket : NAMES.brace) || [];
        msugs.dataset.start = pos - m[0].length; msugs.dataset.open = m[1];
        msugs.innerHTML = list.filter(x => x.toLowerCase().includes(t)).slice(0, 10).map(x => `<button type="button" data-v="${esc(x)}">${esc(x)}</button>`).join('');
    }
    ['input', 'keyup', 'click'].forEach(t => mname.addEventListener(t, () => { drawMT(); sugCheck(); }));
    msugs.addEventListener('pointerdown', e => e.preventDefault());
    msugs.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        const open = msugs.dataset.open, close = open === '(' ? ')' : open === '[' ? ']' : '}', start = +msugs.dataset.start, pos = mname.selectionStart;
        let rest = mname.value.slice(pos); if (rest[0] === close) rest = rest.slice(1);
        mname.value = mname.value.slice(0, start) + open + b.dataset.v + close + rest;
        const c = start + b.dataset.v.length + 2; mname.setSelectionRange(c, c); mname.focus(); drawMT(); sugCheck();
    };
    $('mtagl').onclick = e => { const t = e.target.dataset.t; if (t) { MT = MT.filter(x => x !== t); drawMT(); } };
    $('mnewtag').onkeydown = e => { if (e.key !== 'Enter' || e.isComposing) return; const t = slug(e.target.value); if (t && !MT.includes(t)) MT.push(t); e.target.value = ''; drawMT(); };
    mname.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('msave').click(); } });
    $('mfav').onchange = e => $('mstatus').disabled = !e.target.checked;
    /* ---------- cover: pick one of the folder's own pages, or upload a picture ---------- */
    const COV = $('covpages');
    function showCover(p) {
        const now = $('covnow').querySelector('img'); if (now) now.src = 'api/cover.php?path=' + q(p) + '&m=' + Date.now();
        COV.innerHTML = '<span class="hint">Reading the folder…</span>';
        getJSON('api/chapter.php?path=' + q(p)).then(d => {
            const list = (d && d.pages) || [];
            if (!list.length) { COV.innerHTML = '<span class="hint">No pictures in this folder - upload one instead.</span>'; return; }
            COV.innerHTML = list.map((u, i) => `<button type="button" class="covpg" data-i="${i}" title="Use page ${i + 1}"><img loading="lazy" alt="" src="../${u}"></button>`).join('');   // (the page paths are relative to the hub folder)
        }).catch(() => { COV.innerHTML = ''; });
    }
    async function pickCover(path, i) {
        $('coverr').textContent = '';
        const fd = new FormData(); fd.append('a', 'pick'); fd.append('path', path); fd.append('i', i);
        let d; try { d = await (await fetch('api/coverpick.php', {method: 'POST', body: fd})).json(); } catch (e) { d = {error: 'Network error'}; }
        if (!d || d.error) { $('coverr').textContent = '⚠ ' + ((d && d.error) || 'Something went wrong'); return; }
        showCover(path); paintCoverCard(path, d.m);
        toast('Cover changed');
    }
    function paintCoverCard(path, m) {
        document.querySelectorAll(`.card[data-p="${CSS.escape(path)}"] img`).forEach(img => { img.src = 'api/cover.php?path=' + q(path) + '&m=' + (m || Date.now()); });
    }
    COV.onclick = e => {
        const b = e.target.closest('.covpg'); if (!b || !EN) return;
        b.disabled = true; pickCover(EN.path, +b.dataset.i).then(() => { b.disabled = false; });
    };
    $('covsec').addEventListener('toggle', function () { if (this.open && EN && !COV.dataset.done) { COV.dataset.done = '1'; showCover(EN.path); } else if (!this.open) COV.dataset.done = ''; });
    $('covfile').onchange = async e => {
        const f = e.target.files && e.target.files[0]; if (!f || !EN) return;
        $('coverr').textContent = '';
        const fd = new FormData(); fd.append('a', 'upload'); fd.append('path', EN.path); fd.append('img', f);
        let d; try { d = await (await fetch('api/coverpick.php', {method: 'POST', body: fd})).json(); } catch (err) { d = {error: 'Network error'}; }
        e.target.value = '';
        if (!d || d.error) { $('coverr').textContent = '⚠ ' + ((d && d.error) || 'Something went wrong'); return; }
        showCover(EN.path); paintCoverCard(EN.path, d.m); toast('Cover changed');
    };
    const closeEditor = () => { document.activeElement?.blur?.(); modal.hidden = true; };   // give the keyboard back to the reader
    $('mcancel').onclick = closeEditor; modal.onclick = e => { if (e.target === modal) closeEditor(); };
    let saving = false;
    $('msave').onclick = async () => {
        if (saving) return; saving = true; $('msave').disabled = true;   // (a double click used to send two renames)
        try {
            const t = slug($('mnewtag').value); if (t && !MT.includes(t)) MT.push(t);
            const vg = (L.vs && Object.values(L.vs).find(x => x.path === EN.path)) || VMETA[EN.path];   // a grouped series: its name is changed through regroup, its tags / artist / favourite through rename.php
            if (vg && mname.value.trim() && mname.value.trim() !== vg.title) {
                const rr = await postJSON('api/library.php?a=regroup', {op: 'rename', paths: JSON.stringify([EN.path]), title: mname.value.trim()});
                if (rr.error) { $('merr').textContent = rr.error; saving = false; $('msave').disabled = false; return; }
                EN.path = join(parentOf(EN.path), mname.value.trim()); mname.value = mname.value.trim();
            }
            const fav = $('mfav').checked ? 1 : 0, r = await postJSON('api/rename.php', {path: EN.path, name: mname.value, artist: $('martist').value, tags: JSON.stringify(MT), fav, status: fav ? $('mstatus').value : ''});
            if (r.error) { $('merr').textContent = r.error; return; }
            const old = EN.path, nw = r.path, fix = s => s === old || s.startsWith(old + '/') ? nw + s.slice(old.length) : s;
            closeEditor(); NAMES = null; savePos(); movePos(old, nw);   // the reading position follows the rename
            const rp = cur ? fix(cur.path) : null, bp = fix(L.path);
            await loadState(); L.ready = false; cur = null;   // reload the list (and the chapter, if it was the one renamed)
            const keepY = scrollY; nav(rp ? {b: bp, r: rp} : {b: bp}, true);
            if (!rp) [80, 350, 900].forEach(ms => setTimeout(() => scrollTo(0, keepY), ms));   // (the list is rebuilt: it used to jump back to the top)
        } finally { saving = false; $('msave').disabled = false; }
    };
    const gridClick = e => {
        const f = e.target.closest('.cfav'), pen = e.target.closest('.pen'), rc = e.target.closest('.rcont'), inf = e.target.closest('.inf');
        if (inf) { e.preventDefault(); e.stopPropagation(); openInfo(inf.dataset.p); return; }
        if (rc) { e.preventDefault(); e.stopPropagation(); resume(rc.dataset.c); return; }
        if (f || pen) { e.preventDefault(); e.stopPropagation(); const p = (f || pen).dataset.p; f ? toggleFavM(p) : openEditor(p); }
    };
    mgrid.addEventListener('click', gridClick); dgrid.addEventListener('click', gridClick);
    if (touch) { mgrid.addEventListener('contextmenu', e => e.preventDefault()); dgrid.addEventListener('contextmenu', e => e.preventDefault()); }

/* ---------- Info dialog: pages, size, formats, last update, reading time and YOUR progress ---------- */
const IF = {
    n: v => Number(v).toLocaleString(),
    size: b => b >= 1073741824 ? (b / 1073741824).toFixed(2) + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB',
    date: s => s ? new Date(s * 1000).toLocaleDateString(undefined, {year: 'numeric', month: 'short', day: 'numeric'}) : '-',
    time: pages => { const m = Math.round(pages * 7 / 60); return m < 1 ? 'under a minute' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60 ? (m % 60) + ' min' : ''); },   // ~7 s per page
};
let infoTok = 0;
const iname = p => disp(String(p).split('/').pop().replace(/\.(cbz|zip)$/i, ''));
function progressUnder(path) {   // chapters read / started below a folder, from the positions saved in this browser (newest first)
    let read = 0, started = 0, last = null;
    for (const p of posIdx) { if (p !== path && !p.startsWith(path + '/')) continue; const o = posOf(p); if (!o) continue; started++; if (o.tot > 0 && o.pg >= o.tot - 1) read++; if (!last) last = {p, pg: o.pg, tot: o.tot}; }
    return {read, started, last};
}
function infoRows(d, live, compact) {   // compact = the short series block shown under a chapter inside the reader
    const r = (k, label, text, raw) => `<div class="irow" data-k="${k}"${raw != null ? ` data-v="${esc(String(raw))}"` : ''}><span>${esc(label)}</span><b>${esc(text)}</b></div>`;
    const fm = Object.entries(d.formats || {}).sort((a, b) => b[1] - a[1]).map(([e, n]) => e.toUpperCase() + ' ' + IF.n(n)).join(' · ');
    let h = compact ? '' : r('type', 'Type', d.kind === 'series' ? 'Series' : d.kind === 'archive' ? 'Chapter (archive)' : 'Chapter', d.kind);
    if (d.artist && !compact) h += r('artist', 'Artist', d.artist, d.artist);   // set by hand: Edit mode > the folder > Artist
    if (d.kind === 'series') h += r('chapters', 'Chapters', IF.n(d.chapters) + (d.empty ? ` (${d.empty} empty)` : ''), d.chapters);
    h += r('pages', 'Pages', IF.n(d.pages) + (d.kind === 'series' && d.chapters ? ` · about ${Math.round(d.pages / (d.chapters - d.empty || 1))} per chapter` : ''), d.pages);
    h += r('size', 'Size on disk', IF.size(d.size), d.size);
    if (fm && !compact) h += r('formats', 'Pictures', fm);
    if (d.dim && !compact) h += r('dim', 'Page size', d.dim[0] + ' × ' + d.dim[1] + ' px');
    if (!compact) h += r('date', d.kind === 'series' ? 'Last updated' : 'Modified', IF.date(d.newest), d.newest);
    if (d.kind === 'series' && d.first && !compact) h += r('range', 'From … to', iname(d.first) + ' … ' + iname(d.last));
    if (d.pages && !compact) h += r('time', 'Reading time', 'about ' + IF.time(d.pages));
    if (d.partial && !compact) h += r('partial', 'Note', 'a very big folder: the numbers are partial');
    const pr = progressUnder(d.path);
    if (d.kind === 'series') {
        const pct = d.chapters ? Math.round(pr.read / d.chapters * 100) : 0;
        h += `<p class="ihead">Your progress</p>` + r('read', 'Chapters read', `${pr.read} of ${d.chapters}` + (pr.started > pr.read ? ` · ${pr.started - pr.read} in progress` : ''), pr.read) + `<div class="ibar"><i style="width:${pct}%"></i></div>`;
        if (pr.last) h += r('last', 'Stopped at', iname(pr.last.p) + (pr.last.tot ? ` · page ${pr.last.pg + 1}/${pr.last.tot}` : ''));
    } else {
        const o = live ? {pg: live.pg - 1, tot: live.tot} : posOf(d.path);
        h += `<p class="ihead">Your place</p>` + (o && o.tot ? r('place', 'Page', `${o.pg + 1} of ${o.tot} (${Math.round((o.pg + 1) / o.tot * 100)}%)`, o.pg + 1) + `<div class="ibar"><i style="width:${Math.round((o.pg + 1) / o.tot * 100)}%"></i></div>` : r('place', 'Page', 'not started yet'));
    }
    return h;
}
const folderRow = d => `<p class="ihead">Folder</p><div class="irow"><b style="text-align:left;opacity:.75;font-weight:500">${esc(d.path)}</b></div>`;
async function openInfo(path, live) {
    const body = $('ibody'), tok = ++infoTok;
    $('idl').hidden = true;
    $('iT').textContent = 'Info'; $('isub').textContent = iname(path); body.innerHTML = '<p class="hint">Reading the folder…</p>'; $('imodal').hidden = false; setTimeout(() => $('iclose').focus(), 30);
    const get1 = async p => { try { return await (await fetch('api/info.php?path=' + encodeURIComponent(p))).json(); } catch (e) { return {error: 'Network error'}; } };
    const par = live && path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';   // inside the reader: the series totals too
    const [d, sd] = await Promise.all([get1(path), par ? get1(par) : null]);
    if (tok !== infoTok) return;
    if (!d || d.error) { body.innerHTML = `<p class="hint">${esc(d?.error || 'No info for this folder')}</p>`; return; }
    body.innerHTML = infoRows(d, live) + (sd && !sd.error && sd.kind === 'series' ? `<p class="ihead">The series · ${esc(iname(par))}</p>` + infoRows(sd, null, true) : '') + folderRow(d);
    {   // Download: the folder (or the whole series) as ONE .zip, streamed by api/zip.php; a .cbz / .zip chapter is sent as it is. It also lives in the Folders drawer (the arrow at the top) while a chapter is open.
        const dl = $('idl'), arc = ARC_EXT.test(path);
        dl.hidden = false; dl.href = 'api/zip.php?folder=' + q(path);
        dl.setAttribute('download', arc ? path.split('/').pop() : iname(path) + '.zip');
        dl.textContent = 'Download .zip' + (d.size ? ' · ' + IF.size(d.size) : '');
    }
}
const closeInfo = () => { infoTok++; document.activeElement?.blur?.(); $('imodal').hidden = true; };
$('iclose').onclick = closeInfo; $('imodal').onclick = e => { if (e.target === $('imodal')) closeInfo(); };
$('imodal').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') closeInfo(); });
$('rinfo').onclick = () => { if (cur && imgs.length) openInfo(cur.path, {pg: curPage() + 1, tot: imgs.length}); };

    CardCull.attach(mgrid);   // far-away covers are not laid out or painted (Shared/js/cardcull.js)

    /* ---------- keyboard ---------- */
    KeySheet.install({title: 'Manga shortcuts', sections: () => [
        {h: 'Reader', rows: [['Space', 'Start / stop the auto-scroll'], ['Q', 'Reader settings'], ['G (or C)', 'Chapter / library drawer'], ['PageDown', 'Next screen'], ['Shift+Space / PageUp', 'Previous screen'], ['↑ / ↓', 'Scroll'], ['Ctrl+↑ / Ctrl+↓', 'Auto-scroll faster / slower'], ['Home / End', 'Top / bottom of the chapter'], ['+ / −', 'Zoom in / out'], ['0', 'Reset zoom'], ['Shift+← / Shift+→', 'Previous / next chapter'], ['B', 'Bookmark this page'], ['F', 'Fullscreen'], ['Esc', 'Close the reader']]},
        {h: 'Library', rows: [['/', 'Search'], ['?', 'This list'], ['S', 'Select several (inside Edit mode)'], ['Ctrl+A', 'Select all (in Select mode)'], ['Esc', 'Leave Edit / Select, close a dialog']]},
        {h: 'Anywhere in the hub', rows: [['Alt+1', 'Video'], ['Alt+2', 'Manga'], ['Alt+3', 'Recycle bin'], ['Alt+0', 'Hub home'], ['Alt+,', 'Settings']]}]});
    document.addEventListener('keydown', e => {
        if (document.querySelector('.bp:not([hidden]), .hubmenu:not([hidden]), .bconfirm:not([hidden])')) return;   // the recycle bin / menu own the keyboard while open
        const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
        if (e.key === 'Escape') {
            if (!modal.hidden) return closeEditor(); if (!$('smodal').hidden) return closeFavPick(); if (!$('rsettings').hidden) return $('rsettings').hidden = true; if (drawer.classList.contains('open')) return closeDrawer();
            if (reading()) return $('rclose').click();
            if (typing && document.activeElement.id === 'msearch') { document.activeElement.blur(); msug.hidden = true; return; }
            if (selOn) return setSel(false);
        }
        if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('.hmodal:not([hidden])')) {   // the library: / search · S select · C chapters (reader)
            const k1 = e.key.toLowerCase();
            const paged = !!($('pgv') && !$('pgv').hidden);   // the paged view (rplus.js) owns its own keys
            if ((k1 === 'c' || k1 === 'g') && reading()) { e.preventDefault(); return drawer.classList.contains('open') ? closeDrawer() : openDrawer(); }   // G (or C): the chapter / library drawer
            if (k1 === 'q' && reading() && !paged) { e.preventDefault(); return $('setBtn').click(); }   // Q: the reader settings
            if (!reading() && e.key === '/') { e.preventDefault(); $('msearch').focus(); $('msearch').select(); return; }
            if (!reading() && k1 === 's') { e.preventDefault(); if (S.tagEdit) setSel(!selOn); return; }   // (Select only exists inside edit mode)
        }
        if (!reading() && selOn && !typing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); return selectAll(); }
        if (typing || !reading() || !modal.hidden) return;
        const k = e.key;
        if (e.ctrlKey && (k === 'ArrowUp' || k === 'ArrowDown')) { e.preventDefault(); setSpd(RS.spd + (k === 'ArrowUp' ? 1 : -1)); toast(`Auto-scroll ${RS.spd}x`); return; }
        if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); if (k === 'ArrowDown' && atEnd()) countEnd(); else scrollStep(k === 'ArrowDown' ? 1 : -1); return; }
        if (e.ctrlKey || e.metaKey || e.altKey) return;   // leave the browser's own shortcuts alone
        const onBtn = ['BUTTON', 'A', 'SUMMARY'].includes(document.activeElement.tagName);   // Space on a focused button keeps clicking it
        if (k === ' ' && !onBtn && !e.shiftKey && !($('pgv') && !$('pgv').hidden)) { e.preventDefault(); setAuto(!autoOn); toast(autoOn ? 'Auto-scroll on' : 'Auto-scroll off'); return; }   // Space: start / stop the auto-scroll
        if (k === 'PageDown' || k === 'PageUp' || (k === ' ' && !onBtn)) { e.preventDefault(); const dir = k === 'PageUp' || (k === ' ' && e.shiftKey) ? -1 : 1; if (dir > 0 && atEnd()) countEnd(); else reader.scrollBy({top: reader.clientHeight * 0.9 * dir, behavior: 'smooth'}); return; }
        if (k === 'Home') { e.preventDefault(); reader.scrollTo({top: 0, behavior: 'smooth'}); return; }
        if (k === 'End') { e.preventDefault(); if (atEnd()) countEnd(); else reader.scrollTo({top: reader.scrollHeight, behavior: 'smooth'}); return; }
        if (k === '+' || k === '=') { e.preventDefault(); updateScale(scale + 5); }
        else if (k === '-' || k === '_') { e.preventDefault(); updateScale(scale - 5); }
        else if (k === '0') { e.preventDefault(); updateScale(60); }
        else if (k === 'ArrowLeft' && e.shiftKey) step(-1); else if (k === 'ArrowRight' && e.shiftKey) step(1);
        else if (k === 'f' || k === 'F') { try { Promise.resolve(document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); } catch (x) {} }
    });

    /* ---------- keep the lists honest: files deleted or renamed outside the page ---------- */
    let refreshing = false;
    async function refreshListing(force) {   // force: after our own changes (bulk actions, restore) - keeps the search and tag filters
        if (refreshing || !L.ready || (!force && (reading() || document.hidden))) return;
        refreshing = true; const d = await getJSON('api/browse.php?path=' + q(L.path)); refreshing = false;
        if (d.error === 'Network error') return;   // no connection right now: keep what is on screen, try again at the next tick
        if (d.error) { if (L.path) { toast('That folder no longer exists.'); nav({b: ''}, true); } return; }
        d.dirs = orderDirs(d.dirs);   // the same order as the first draw, so an unchanged folder is recognised as unchanged and the list is NOT redrawn (it used to jump back to the top every 30 s)
        if (force || JSON.stringify(d.dirs) !== JSON.stringify(L.dirs) || JSON.stringify(d.manual) !== JSON.stringify(L.manual)) { L.dirs = d.dirs; L.manual = mnl(d.manual); derive(); renderMain(); renderDrawer(); $('scanCount').textContent = `${d.dirs.length} folders`; }
    }
    setInterval(refreshListing, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { refreshListing(); loadState().then(() => S.view !== 'lib' && renderMain()); } });
    addEventListener('hub:refresh', async e => { e.preventDefault(); toast('Reading the folder again…'); NAMES = null; await loadState(); await refreshListing(true); toast('Up to date'); });   // the menu's Refresh
    addEventListener('bin:changed', async e => { if (e.detail?.section === 'manga' || e.detail?.section === 'trash') { NAMES = null; await loadState(); await refreshListing(true); } });   // restored folders show up at once

    /* ---------- the menu drawer (Shared/js/hub.js): theme + Refresh live there; these are Manga's own actions ---------- */
    window.Hub?.menu([
        {icon: 'layers', label: 'Folders & chapters', hint: 'C', run: () => openDrawer()},
        {icon: 'check', label: 'Select folders', hint: 'S', run: () => setSel(true)},
        {icon: 'bookmark', label: 'Bookmarks', hint: 'all your notes', run: () => BMV.open()},
        {icon: 'keyboard', label: 'Keyboard shortcuts', hint: '?', run: () => KeySheet.open()},
        {icon: 'pencil', label: 'Edit mode', hint: 'folders · tags', run: () => setTagEdit(true)},
        {icon: 'search', label: 'Search', hint: '/', run: () => { if (reading()) $('rclose').click(); $('msearch').focus(); }}
    ]);

    /* ---------- start (remember where you were) ---------- */
    loadState(); loadTypes().then(() => { if (L.ready) { derive(); renderMain(); } });
    if (!location.hash || location.hash === '#') { const last = get('mlast', ''); if (last && last !== '#') { selfNav = true; location.replace(last); } else route(); }
    else route();
});

