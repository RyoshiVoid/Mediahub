/* ---------- keep the lists honest: files deleted or renamed outside the page ---------- */
let refreshing = false;
async function refreshListing(force) {
    // force: after our own changes (bulk actions, restore) - keeps the search and tag filters
    if (refreshing || !L.ready || (!force && (reading() || document.hidden))) return;
    refreshing = true;
    const d = await getJSON('api/browse.php?path=' + q(L.path));
    refreshing = false;
    if (d.error === 'Network error') return; // no connection right now: keep what is on screen, try again at the next tick
    if (d.error) {
        if (L.path) {
            toast('That folder no longer exists.');
            nav({ b: '' }, true);
        }
        return;
    }
    d.dirs = orderDirs(d.dirs); // the same order as the first draw, so an unchanged folder is recognised as unchanged and the list is NOT redrawn (it used to jump back to the top every 30 s)
    if (force || JSON.stringify(d.dirs) !== JSON.stringify(L.dirs) || JSON.stringify(d.manual) !== JSON.stringify(L.manual)) {
        L.dirs = d.dirs;
        L.manual = mnl(d.manual);
        derive();
        renderMain();
        renderDrawer();
        $('scanCount').textContent = `${d.dirs.length} folders`;
    }
}
setInterval(refreshListing, 30000);
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
        refreshListing();
        loadState().then(() => S.view !== 'lib' && renderMain());
    }
});
addEventListener('hub:refresh', async (e) => {
    e.preventDefault();
    toast('Reading the folder again…');
    NAMES = null;
    await loadState();
    await refreshListing(true);
    toast('Up to date');
}); // the menu's Refresh
addEventListener('bin:changed', async (e) => {
    if (e.detail?.section === 'manga' || e.detail?.section === 'trash') {
        NAMES = null;
        await loadState();
        await refreshListing(true);
    }
}); // restored folders show up at once

/* ---------- the menu drawer (Shared/js/hub.php): theme + Refresh live there; these are Manga's own actions ---------- */
window.Hub?.menu([
    { icon: 'layers', label: 'Folders & chapters', hint: 'C', run: () => openDrawer() },
    { icon: 'check', label: 'Select folders', hint: 'S', run: () => setSel(true) },
    { icon: 'bookmark', label: 'Bookmarks', hint: 'all your notes', run: () => BMV.open() },
    { icon: 'keyboard', label: 'Keyboard shortcuts', hint: '?', run: () => KeySheet.open() },
    { icon: 'pencil', label: 'Edit mode', hint: 'folders · tags', run: () => setTagEdit(true) },
    {
        icon: 'search',
        label: 'Search',
        hint: '/',
        run: () => {
            if (reading()) $('rclose').click();
            $('msearch').focus();
        },
    },
]);
