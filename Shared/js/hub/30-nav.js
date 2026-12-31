/* ---------- switching sections: a short directional cross-fade of the page content ----------
     No full-screen cover and nothing hidden on <html>, so the new page is readable and clickable from the
     first frame, and nothing can survive into the back/forward cache to cover it later. */
var NKEY = 'hub:navdir';
var NAVORDER = { hub: 0, bin: 1, settings: 1, video: 2, manga: 3 }; // which way "further along" is
function navMark(v) {
    try {
        sessionStorage.setItem(NKEY, v);
    } catch (e) {}
}
function navRead() {
    try {
        return sessionStorage.getItem(NKEY);
    } catch (e) {
        return null;
    }
}
function navDrop() {
    try {
        sessionStorage.removeItem(NKEY);
    } catch (e) {}
}
function navShift(f, t) {
    // the direction the new page slides in from: forward = from the right
    var d = (NAVORDER[t] || 0) - (NAVORDER[f] || 0);
    return d > 0 ? '10px,0px' : d < 0 ? '-10px,0px' : '0px,6px'; // sideways inside a section: just a small rise
}
function navSet(v) {
    var q = v.split(',');
    H.style.setProperty('--navx', q[0]);
    H.style.setProperty('--navy', q[1]);
}
function navClean() {
    H.classList.remove('nav-out', 'nav-in');
    H.style.removeProperty('--navx');
    H.style.removeProperty('--navy');
}
function navRoot() {
    return D.querySelector('main, .setwrap');
} // the scrolling content of any page of the hub

var NAVSEL = '.hubsw a, .hubl, .brand, .wmain[data-go], [data-nav]'; // not .ibtn.back: that one does history.back() itself
D.addEventListener(
    'click',
    function (e) {
        if (!cfg.motion || !cfg.anPage || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        var a = e.target && e.target.closest ? e.target.closest(NAVSEL) : null;
        if (!a || !a.href) return;
        var u;
        try {
            u = new URL(a.href, location.href);
        } catch (err) {
            return;
        }
        if (u.origin !== location.origin || u.pathname === location.pathname) return;
        e.preventDefault();
        navMark(sec + '>' + section(u.pathname));
        if (!navRoot()) {
            location.href = a.href;
            return;
        }
        navSet('0px,0px');
        H.classList.add('nav-out'); // the content fades where it stands; the header stays, so you see where you are going
        setTimeout(function () {
            location.href = a.href;
        }, 100);
    },
    true,
);

var navPending = cfg.motion && cfg.anPage ? navRead() : null;
if (navPending) navDrop(); // consumed exactly once, below - it can never replay on an unrelated page
if (navPending)
    D.addEventListener('DOMContentLoaded', function () {
        var root = navRoot();
        if (!root) return navClean();
        navSet(navShift.apply(null, navPending.split('>')));
        H.classList.add('nav-in');
        var done = function () {
            navClean();
        };
        root.addEventListener('animationend', done, { once: true });
        setTimeout(done, 600); // if the animation never fires the page is still left in a good state
    });
else navDrop();
addEventListener('pagehide', function () {
    navClean();
    if (navPending) {
        navPending = null;
        navDrop();
    }
});
addEventListener('pageshow', function (e) {
    if (e.persisted) navClean();
});
