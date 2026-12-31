/* ---------------- tabs ---------------- */
const TABS = ['names', 'try', 'suggest', 'sort', 'find'];
function moveInk() {
    const on = document.querySelector('#dptabs button.on'),
        ink = document.querySelector('#dptabs .ink');
    if (!on || !ink || !on.offsetWidth) return;
    ink.style.width = on.offsetWidth + 'px';
    ink.style.transform = 'translateX(' + on.offsetLeft + 'px)';
    on.scrollIntoView && on.scrollIntoView({ block: 'nearest', inline: 'center' });
}
function openTab(name, push) {
    if (!TABS.includes(name)) name = 'names';
    document.querySelectorAll('#dptabs button').forEach((b) => {
        const on = b.dataset.tab === name;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('.dppanel').forEach((p) => {
        const on = p.id === 'p-' + name;
        if (on && p.hidden) {
            p.hidden = false;
            p.classList.remove('on');
            void p.offsetWidth;
        }
        p.classList.toggle('on', on);
        if (!on) p.hidden = true;
    });
    moveInk();
    if (push !== false) history.replaceState(null, '', '#' + name);
    if (name === 'suggest') loadSuggest();
}
document.querySelectorAll('#dptabs button').forEach((b) => (b.onclick = () => openTab(b.dataset.tab)));
addEventListener('resize', moveInk);
