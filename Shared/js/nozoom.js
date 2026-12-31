// Stops pinch-zoom and double-tap zoom on phones (Video + Manga, every page and fullscreen mode)
(function () {
    var d = document,
        w = window;
    function lockMeta() {
        var m = d.querySelector('meta[name=viewport]');
        if (!m) {
            m = d.createElement('meta');
            m.name = 'viewport';
            (d.head || d.documentElement).appendChild(m);
        }
        m.setAttribute('content', 'width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover');
    }
    lockMeta();
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', lockMeta);
    w.addEventListener('load', lockMeta);
    var R = d.documentElement;
    // iOS ignores user-scalable=no; manipulation stops double-tap zoom there while the pinch blockers below stop pinch.
    var iOS = /iP(hone|ad|od)/.test(navigator.platform || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    R.style.touchAction = iOS ? 'manipulation' : 'pan-x pan-y';
    function block(e) {
        if (e && e.cancelable !== false) e.preventDefault();
    }
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (t) {
        d.addEventListener(t, block, { passive: false });
        w.addEventListener(t, block, { passive: false });
    });
    function multi(e) {
        if ((e.touches && e.touches.length > 1) || (e.scale !== undefined && e.scale !== 1)) block(e);
    }
    d.addEventListener('touchstart', multi, { passive: false });
    d.addEventListener('touchmove', multi, { passive: false });
})();
