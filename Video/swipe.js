/* Swipe sideways on the picture to skip / rewind (phones and tablets). Drag a finger left / right: a label shows where you would land, the video jumps when you lift the finger.
   Up / down swipes (volume, brightness) stay in pplus.js. Same switch: Picture and sound > "Swipe on the picture" (vp_gest). It ignores buttons, the seek bar and panels, and the 22 px at the screen's left / right edge (the phone's own back gesture). */
(function () {
    'use strict';
    var D = document,
        vw = D.getElementById('vw'),
        v = D.getElementById('v');
    if (!vw || !v) return;
    var tip = D.createElement('div');
    tip.id = 'swk';
    vw.appendChild(tip);
    var s = null;
    var on = function () {
        try {
            return localStorage.getItem('vp_gest') !== '0';
        } catch (e) {
            return true;
        }
    };
    var clock = function (t) {
        t = Math.max(0, Math.round(t));
        var h = Math.floor(t / 3600),
            m = Math.floor((t % 3600) / 60),
            x = t % 60;
        return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x;
    };
    var hide = function () {
        tip.classList.remove('show');
    };
    vw.addEventListener(
        'touchstart',
        function (e) {
            s = null;
            if (e.touches.length !== 1 || !on() || !(v.duration > 0) || !isFinite(v.duration)) return;
            if (e.target.closest('button,input,select,textarea,a,label,#ui,#bar,#pset,#segskip,#segp,.ppanel,.qpanel,.hmodal,#lockov'))
                return;
            var t = e.touches[0];
            if (t.clientX < 22 || t.clientX > innerWidth - 22) return;
            s = { x: t.clientX, y: t.clientY, w: vw.getBoundingClientRect().width || innerWidth, t0: v.currentTime, mode: '', d: 0 };
        },
        { passive: true },
    );
    vw.addEventListener(
        'touchmove',
        function (e) {
            if (!s) return;
            var t = e.touches[0],
                dx = t.clientX - s.x,
                dy = t.clientY - s.y;
            if (!s.mode) {
                if (Math.abs(dx) > 18 && Math.abs(dx) > Math.abs(dy) * 1.6)
                    s.mode = 'seek'; // clearly sideways: ours
                else if (Math.abs(dy) > 18) {
                    s = null;
                    return;
                } // mostly up / down: volume / brightness (pplus.js)
                else return;
            }
            e.preventDefault();
            var span = Math.min(v.duration, Math.max(90, Math.min(300, v.duration * 0.12))); // a swipe across the whole picture = 90 s ... 5 min, depending on how long the video is
            s.d = (dx / s.w) * span;
            s.to = Math.max(0, Math.min(v.duration - 0.5, s.t0 + s.d));
            s.d = s.to - s.t0;
            tip.innerHTML =
                (s.d >= 0 ? '+' : '−') + clock(Math.abs(s.d)) + '<small>' + clock(s.to) + ' / ' + clock(v.duration) + '</small>';
            tip.classList.add('show');
        },
        { passive: false },
    );
    var end = function (e) {
        var had = s;
        s = null;
        hide();
        if (!had || had.mode !== 'seek') return;
        window.vSwipeAt = Date.now();
        if (e.cancelable) e.preventDefault();
        if (e.type === 'touchend' && Math.abs(had.d) >= 1) v.currentTime = had.to;
    };
    vw.addEventListener('touchend', end);
    vw.addEventListener('touchcancel', end);
})();
