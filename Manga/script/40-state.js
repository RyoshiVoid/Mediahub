/* ---------- state ---------- */
const S = { q: '', tags: new Set(), view: 'lib', status: '', sort: (window.Hub && Hub.cfg.msort) || '' };
let gOff = {};
try {
    gOff = JSON.parse(get('ms_goff', '{}')) || {};
} catch (e) {} // tag groups switched off with their pill
let L = { path: '', dirs: [], manual: nul(), ready: false },
    tagsOf = nul(),
    TI = nul(),
    KIND = nul(),
    AUTOK = nul(),
    NF = nul(),
    TF = nul(),
    view = [],
    cur = null,
    NAMES = null,
    selfNav = false,
    rTok = 0,
    skipDir = 0,
    stTok = 0;
let ST = { favs: [], recent: [] },
    FAV = nul();
const mgrid = $('mgrid'),
    dgrid = $('folderGrid'),
    reader = $('reader'),
    canvas = $('mangaCanvas');

async function loadState() {
    const t = ++stTok,
        d = await getJSON('api/state.php?a=get');
    if (t !== stTok || d.error || !d.favs) return; // (an older answer arriving late must not win)
    ST = d;
    FAV = nul();
    d.favs.forEach((f) => (FAV[f.p] = f.s));
    paintFavs();
    await loadV(t);
}
// favourites / recent can hold grouped series ("Category/Title", nothing on disk): ask which of the short paths are groups, so they show as group cards
let VMETA = nul();
async function loadV(t) {
    const c = [...new Set([...ST.favs.map((f) => f.p), ...(ST.recent || [])])]
        .filter((p) => p.split('/').length === 2 && !(p in VMETA))
        .slice(0, 200);
    if (!c.length) return;
    const r = await getJSON('api/library.php?a=vinfo&' + c.map((p) => 'p[]=' + encodeURIComponent(p)).join('&'));
    if (t !== stTok) return;
    c.forEach((p) => (VMETA[p] = (r.v && r.v[p]) || null));
    if (c.some((p) => VMETA[p]) && S.view !== 'lib') renderMain();
}
function paintFavs() {
    // hearts + status badges on the cards that are on screen
    document.querySelectorAll('.card[data-p]').forEach((c) => {
        const p = c.dataset.p,
            on = p in FAV;
        c.querySelector('.cfav')?.classList.toggle('on', on);
        c.querySelector('.stb')?.remove();
        if (on && FAV[p]) c.querySelector('.th,.fth').insertAdjacentHTML('beforeend', `<span class="stb">${esc(FAV[p])}</span>`);
    });
}
