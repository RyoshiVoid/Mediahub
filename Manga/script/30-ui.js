/* (theme: Shared/js/hub.php sets body.light-mode; the switch lives in the menu drawer) */

/* ---------- page width ---------- */
const scaler = $('imageScaler'),
    scaleN = $('scaleNum');
const sv = +get('ms_scale', 0);
let scale = sv >= 20 && sv <= 100 ? sv : innerWidth <= 600 ? 100 : 60;
function updateScale(v, keep) {
    scale = clampN(Math.round(v), 20, 100);
    scaler.value = scale;
    scaleN.value = scale;
    document.documentElement.style.setProperty('--manga-scale', scale + '%');
    if (!keep) store('ms_scale', scale);
}
updateScale(scale, true);
scaler.oninput = (e) => updateScale(+e.target.value);
scaleN.onchange = (e) => {
    updateScale(e.target.value === '' ? scale : +e.target.value);
    e.target.blur();
};
$('zoomInBtn').onclick = () => updateScale(scale + 5);
$('zoomOutBtn').onclick = () => updateScale(scale - 5);

/* ---------- the chapter drawer (right side, same look as the menu drawer; opened from the reader's bar or the menu) ---------- */
const drawer = $('chapterDrawer'),
    backdrop = $('drawerBackdrop');
let drawerBack = null;
const openDrawer = () => {
    drawerBack = document.activeElement;
    drawer.classList.add('open');
    backdrop.classList.add('show');
    drawer.setAttribute('aria-hidden', 'false');
    $('drawerBtn').setAttribute('aria-expanded', 'true');
    drawer.inert = false;
    const a = dgrid.querySelector('.card.active') || $('chapterSearch');
    setTimeout(() => {
        a.scrollIntoView?.({ block: 'center' });
        (touch ? $('dclose') : a).focus({ preventScroll: true });
    }, 60);
};
const closeDrawer = () => {
    if (!drawer.classList.contains('open')) return;
    drawer.classList.remove('open');
    backdrop.classList.remove('show');
    drawer.setAttribute('aria-hidden', 'true');
    $('drawerBtn').setAttribute('aria-expanded', 'false');
    drawer.inert = true;
    if (drawerBack && drawerBack.focus && document.contains(drawerBack)) drawerBack.focus({ preventScroll: true });
};
drawer.inert = true; // nothing inside a closed drawer can be tabbed to
backdrop.onclick = $('dclose').onclick = closeDrawer;
$('drawerBtn').onclick = () => (drawer.classList.contains('open') ? closeDrawer() : openDrawer());
