/* search + tag drop-down under it */
const sug = $('#sug');
async function suggest(val) {
    val = val.trim();
    if (!val) {
        sug.hidden = true;
        return;
    }
    if (/[:"]/.test(val)) {
        const last = (val.match(/(?:^|\s)-?(?:tag:)?([^\s:"]*)$/i) || [])[1];
        if (!last) {
            sug.hidden = true;
            return;
        }
        val = last;
    } // with operators (size:>1gb ...) only the tag being typed is completed
    try {
        const d = await (await fetch('api.php?a=tags&q=' + encodeURIComponent(val))).json();
        d.tags.forEach((t) => (TC[t.tag] = t.c));
        sug.innerHTML = d.tags.length
            ? d.tags
                  .map((t) => {
                      const ck = t.ar ? 'artist' : t.k === 4 ? TT.assign[t.tag] || 'x' : SK[t.k] || 'x';
                      return `<button class="${S.tags.has(t.tag) ? 'on ' : ''}k-${ck}" data-t="${esc(t.tag)}">${esc(t.tag.replace(/^artist:/, ''))}<i>${t.c} · ${t.ar ? 'artist' : t.k === 4 ? esc(tyName(ck)) : KIND[t.k] || 'tag'}</i></button>`;
                  })
                  .join('')
            : '<span class="none">No matching tags</span>';
        sug.hidden = false;
    } catch (e) {}
}
$('#q').oninput = (e) => {
    clearTimeout(sugT);
    const val = e.target.value;
    sugT = setTimeout(() => {
        S.q = val;
        load(true);
        suggest(val);
    }, 220);
};
$('#q').onfocus = () => suggest($('#q').value);
sug.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    pickTag(b.dataset.t);
    if (!tEdit) b.classList.toggle('on', S.tags.has(b.dataset.t));
};
document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.sw')) sug.hidden = true;
});

function paintViews() {
    document.querySelectorAll('#views button[data-v]').forEach((b) => {
        b.classList.toggle('on', b.dataset.v === S.view);
        b.setAttribute('aria-pressed', String(b.dataset.v === S.view));
    });
    $('#vsort').value = S.sort;
    $('#vsort').disabled = S.view === 'recent' || S.view === 'resume'; // those two keep "newest first"
    const f = $('#fstat');
    f.hidden = S.view !== 'fav';
    if (!f.hidden)
        f.innerHTML = [['', 'All'], ...STATUS.map((s) => [s, s]), ['_none', 'No tag']]
            .map(([k, l]) => `<button class="${S.status === k ? 'on' : ''}" data-s="${esc(k)}">${esc(l)}</button>`)
            .join('');
}
$('#views').onclick = (e) => {
    const b = e.target.closest('button[data-v]');
    if (!b) return;
    if (b.dataset.v === 'resume') syncPos();
    S.view = b.dataset.v;
    S.status = '';
    paintViews();
    scrollTo(0, 0);
    load(true);
};
$('#fstat').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    S.status = b.dataset.s;
    paintViews();
    load(true);
};
$('#vcant').onclick = () => {
    S.cant = !S.cant;
    $('#vcant').classList.toggle('on', S.cant);
    $('#vcant').setAttribute('aria-pressed', S.cant);
    scrollTo(0, 0);
    load(true);
};
$('#vlen').onchange = (e) => {
    S.minlen = +e.target.value;
    scrollTo(0, 0);
    load(true);
};
$('#vres').onchange = (e) => {
    S.minh = +e.target.value;
    scrollTo(0, 0);
    load(true);
};
$('#vsort').onchange = (e) => {
    S.sort = e.target.value;
    if (window.Hub) Hub.set({ vsort: S.sort });
    if (window.HubReveal) HubReveal();
    scrollTo(0, 0);
    load(true);
}; // remembered (Settings > Video shows the same choice)
function goHome() {
    // clears search + tags and returns to the top of the library
    if (!$('#player').hidden) {
        closePlayer();
        history.replaceState(null, '', location.pathname + location.search);
    }
    S.q = '';
    S.f = {};
    S.tags.clear();
    S.view = 'all';
    S.status = '';
    S.cant = false;
    $('#vcant').classList.remove('on');
    paintViews();
    $('#q').value = '';
    sug.hidden = true;
    if (typeof FB !== 'undefined') FB.paint();
    renderTags();
    load(true);
    scrollTo(0, 0);
}
$('#home').onclick = goHome;

/* ---------- auto refresh when the library changes ---------- */
async function poll() {
    if (document.hidden) return;
    try {
        const ids = [...document.querySelectorAll('#grid .card[data-id]')].map((c) => +c.dataset.id).slice(0, 150);
        const d = await (await fetch('api.php?a=rev&ids=' + ids.join(','))).json();
        if (d.gone && d.gone.length) dropCards(d.gone); // a removed video disappears from the page by itself
        if (rev !== null && d.rev !== rev) {
            if ($('#player').hidden) load(true, order.length || PER);
            else pending = true;
        }
        rev = d.rev;
    } catch (e) {}
}
setInterval(poll, 15000);
setTimeout(poll, 2000); // also checks soon after opening, so deleted files vanish quickly
document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopPrev();
    else poll();
});
