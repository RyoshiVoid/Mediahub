/* ---------- Video side of the shared filter bar (Shared/js/filterbar.js) ---------- */
const FB = FilterBar({
    kind: 'video',
    after: $('#views'),
    only: () => S.tags,
    radio: () => S.f,
    options: async () => (await fetch('api.php?a=filteropts', { cache: 'no-store' })).json(),
    changed: () => {
        renderTags();
        scrollTo(0, 0);
        grid.classList.add('m-busy'); // old cards dim, then the new ones rise in
        if (window.HubReveal) HubReveal();
        load(true).finally(() => grid.classList.remove('m-busy'));
    },
});
