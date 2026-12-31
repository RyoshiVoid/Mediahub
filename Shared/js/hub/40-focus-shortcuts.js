/* ---------- focus-cards privacy lock toggle ---------- */
function initFocusLock() {
    D.querySelectorAll('.focus-grid').forEach(function (grid) {
        var btn = D.createElement('button');
        btn.className = 'focus-lock-btn';
        btn.innerHTML = '<svg class="ic"><use href="#i-lock"/></svg><span>Privacy</span>';
        btn.onclick = function () {
            grid.classList.toggle('privacy-locked');
            var locked = grid.classList.contains('privacy-locked');
            btn.classList.toggle('on', locked);
            btn.querySelector('span').textContent = locked ? 'Public' : 'Privacy';
            btn.querySelector('use').setAttribute('href', locked ? '#i-unlock' : '#i-lock');
        };
        grid.prepend(btn);
    });
}
D.addEventListener('DOMContentLoaded', initFocusLock);
/* ---------- remember place + shortcuts ---------- */
remember();
addEventListener('hashchange', remember);
addEventListener('pagehide', remember);
D.addEventListener('visibilitychange', function () {
    if (D.hidden) remember();
});
addEventListener(
    'keydown',
    function (e) {
        if (!cfg.keys || !e.altKey || e.ctrlKey || e.metaKey) return;
        var t = e.target;
        if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
        var go = {
            Digit1: 'video',
            Numpad1: 'video',
            Digit2: 'manga',
            Numpad2: 'manga',
            Digit0: 'hub',
            Numpad0: 'hub',
            Comma: 'settings',
            Digit3: 'bin',
            Numpad3: 'bin',
        }[e.code];
        if (!go) return;
        e.preventDefault();
        e.stopImmediatePropagation(); // Alt+1 must not also "jump to 10 %" in the player
        if (go === 'bin' && (sec === 'video' || sec === 'manga') && window.BinPanel) {
            closeMenu(true);
            window.BinPanel.open(sec === 'manga' ? 'manga' : 'videos');
            return;
        } // the bin opens over the page
        if (go === 'settings' && window.HubSettings) {
            window.HubSettings.open();
            return;
        }
        if (go !== sec) {
            remember();
            location.href = target(go);
        }
    },
    true,
);

window.Hub = {
    cfg: cfg,
    set: set,
    reset: reset,
    target: target,
    section: section,
    base: BP,
    DEF: DEF,
    KEY: KEY,
    ACCENTS: ACCENTS,
    THEMES: THEMES,
    FONTS: FONTS,
    TAGK: TAGK,
    theme: theme,
    accent: accent,
    SECT: SECT,
    menu: addMenu,
    openMenu: function () {
        openMenu();
    },
    closeMenu: function () {
        closeMenu();
    },
    toast: toast,
};
