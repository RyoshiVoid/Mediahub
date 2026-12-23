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

