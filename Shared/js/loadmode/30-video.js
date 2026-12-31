/* ---------------- video: loading / buffering panel + "wait until N seconds are buffered" ----------------
     vload(video, host): a panel over the video that says "Loading" (first data) or "Buffering" (playback ran dry) with the seconds that are buffered.
     With a pre-buffer set (Settings > Loading) pressing play, or a stall, pauses until that many seconds are buffered; "Play now" skips the wait. */
function vload(v, host) {
    if (!v || !host) return null;
    var el = document.createElement('div');
    el.className = 'hub-vload';
    el.hidden = true;
    el.innerHTML =
        '<span class="sp"></span><div class="vt">Loading</div><div class="vl"></div><div class="vb"><i></i></div><button type="button" class="vk" hidden>Play now</button>';
    host.appendChild(el);
    var T = el.querySelector('.vt'),
        Ln = el.querySelector('.vl'),
        B = el.querySelector('.vb i'),
        K = el.querySelector('.vk');
    var hold = false,
        skip = false,
        started = false,
        needT = 0,
        ignore = 0;
    function conf() {
        var c = cfg();
        return { on: +c.vload !== 0, buf: +c.vbuf || 0 };
    }
    function endOfRange() {
        var t = v.currentTime || 0,
            b = v.buffered;
        for (var i = 0; b && i < b.length; i++) if (b.start(i) <= t + 0.35 && b.end(i) >= t - 0.05) return b.end(i);
        return t;
    }
    function ahead() {
        return Math.max(0, endOfRange() - (v.currentTime || 0));
    }
    function frac() {
        var d = v.duration;
        return d > 0 && isFinite(d) ? Math.min(1, endOfRange() / d) : 0;
    }
    function target() {
        var d = v.duration,
            rest = d > 0 && isFinite(d) ? d - (v.currentTime || 0) - 0.5 : 1e9;
        return Math.max(1, Math.min(conf().buf, rest));
    }
    function ourPause() {
        if (!v.paused) {
            ignore++;
            v.pause();
        }
    }
    function show(on) {
        el.hidden = !on;
        el.classList.toggle('hold', hold && on);
    }
    function paint() {
        var a = ahead(),
            f = frac();
        T.textContent = started ? 'Buffering' : 'Loading';
        K.hidden = !hold;
        if (hold) {
            var tg = target();
            Ln.textContent = 'Buffered ' + Math.min(Math.ceil(tg), Math.floor(a)) + ' / ' + Math.ceil(tg) + ' s';
            B.style.width = Math.min(100, (a / tg) * 100) + '%';
        } else {
            Ln.textContent =
                (a >= 1 ? Math.floor(a) + ' s buffered' : 'Waiting for data') +
                (f ? ' · ' + Math.round(f * 100) + '% of the video downloaded' : '');
            B.style.width = Math.round(f * 100) + '%';
        }
    }
    function need() {
        if (hold) return true;
        if (!conf().on || v.error || !(v.currentSrc || v.getAttribute('src')) || v.ended) return false;
        if (!v.paused && v.readyState < 3) return true; // playing, but the next picture is not here yet
        if (v.readyState < 2 && v.networkState === 2) return true; // first data of a new video, or after a jump
        return false;
    }
    function release(manual) {
        hold = false;
        if (manual) skip = true;
        needT = 0;
        show(false);
        var p = v.play();
        if (p && p.catch) p.catch(function () {});
    }
    function startHold() {
        hold = true;
        try {
            v.preload = 'auto';
        } catch (e) {}
        ourPause();
        paint();
        show(true);
    }
    function tick() {
        if (hold && (ahead() >= target() || v.ended)) release(false);
        var n = need(),
            now = Date.now();
        if (n) {
            if (!needT) needT = now;
            if (hold || now - needT >= 400) {
                paint();
                show(true);
            }
        } else {
            needT = 0;
            show(false);
        }
    }
    v.addEventListener('play', function () {
        if (hold) return release(true); // the viewer presses play again while we wait = "Play now"
        if (!conf().buf || skip || v.ended) return;
        if (ahead() >= target()) return;
        startHold();
    });
    v.addEventListener('waiting', function () {
        if (conf().buf && !hold && !v.ended) {
            skip = false;
            startHold();
        }
        tick();
    });
    v.addEventListener('pause', function () {
        if (ignore > 0) {
            ignore--;
            return;
        }
        if (hold) {
            hold = false;
            show(false);
        }
    }); // the viewer paused by hand: stop waiting
    v.addEventListener('playing', function () {
        started = true;
        if (!hold) show(false);
    });
    function reset() {
        hold = false;
        skip = false;
        started = false;
        ignore = 0;
        needT = 0;
        show(false);
        if (conf().buf) {
            try {
                v.preload = 'auto';
            } catch (e) {}
        }
    }
    v.addEventListener('loadstart', reset);
    v.addEventListener('emptied', reset); // another video, or the player was closed
    ['progress', 'timeupdate', 'canplay', 'loadedmetadata', 'durationchange', 'seeking', 'seeked', 'stalled', 'error', 'ended'].forEach(
        function (t) {
            v.addEventListener(t, tick);
        },
    );
    K.onclick = function () {
        release(true);
    };
    var iv = setInterval(tick, 300);
    if (conf().buf) {
        try {
            v.preload = 'auto';
        } catch (e) {}
    }
    return {
        tick: tick,
        state: function () {
            return { hold: hold, skip: skip, started: started, shown: !el.hidden };
        },
        destroy: function () {
            clearInterval(iv);
            if (el.parentNode) el.parentNode.removeChild(el);
        },
    };
}
