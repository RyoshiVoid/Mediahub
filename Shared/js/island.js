/* THE ISLAND: one small pill at the top of the screen (loaded by hub.js on every page).
     VIsland.notify(text, {kind, long})   a message: "Moved to the recycle bin: 20 videos", errors, "Copied" ... every toast of the hub goes through here
     VIsland.show('vol', 0..1)            volume   (Video also shows it by itself whenever the video's volume or mute changes)
     VIsland.show('bri', 40..180)         brightness of the picture (Picture and sound)
     VIsland.skip(+10, time)              the jump of the arrow keys / double tap: "+10 s" (adds up while you keep pressing)
     VIsland.countdown({title,text,seconds,go,onCancel})   "Up next: ... in 5 s" with Cancel / Play now
     VIsland.job(id,title,{sub,pct}) / jobDone(id,text) / jobClear(id)   a slim live capsule at the top while the server works (conversion, library scan ...)
     playback speed                       shown by itself when the speed of the video changes
   It grows out of a dot, draws its icon, shrinks away again. It sits in whatever is full screen at the moment (the player, the reader), so it also
   shows there. Look: Shared/css/island.css. Lite / "All animations off" (html.nofx): it just appears and disappears. */
(function () {
    'use strict';
    if (window.VIsland) return;
    var D = document,
        NS = 'http://www.w3.org/2000/svg';
    var isl = D.createElement('div');
    isl.className = 'isl';
    isl.setAttribute('role', 'status');
    isl.setAttribute('aria-live', 'polite');
    isl.innerHTML =
        '<span class="isl-ic"></span><span class="isl-bar"><i></i></span><b class="isl-n">0</b><span class="isl-msg"></span><span class="isl-cd"><b class="isl-cdt"></b><span class="isl-cds"></span></span><button type="button" class="isl-b isl-no">Cancel</button><button type="button" class="isl-b isl-go">Play now</button><i class="isl-prog"></i>';
    var ic = isl.querySelector('.isl-ic'),
        fill = isl.querySelector('.isl-bar i'),
        num = isl.querySelector('.isl-n'),
        msg = isl.querySelector('.isl-msg'),
        hideT = 0,
        variant = '';
    var meas = D.createElement('span');
    meas.className = 'isl-msg isl-meas';
    meas.setAttribute('aria-hidden', 'true');
    var SPK = 'M11 5 6 9H2v6h4l5 4V5z';
    var SHAPES = {
        // every shape is drawn with pathLength=1, so the "drawing" animation is the same length for all of them
        x: [SPK, 'M22 9l-6 6', 'M16 9l6 6'],
        1: [SPK, 'M15.5 8.5a5 5 0 0 1 0 7'],
        2: [SPK, 'M15.5 8.5a5 5 0 0 1 0 7', 'M19 5a10 10 0 0 1 0 14'],
        sun: [
            'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
            'M12 2v2',
            'M12 20v2',
            'M4.9 4.9l1.4 1.4',
            'M17.7 17.7l1.4 1.4',
            'M2 12h2',
            'M20 12h2',
            'M4.9 19.1l1.4-1.4',
            'M17.7 6.3l1.4-1.4',
        ],
        ok: ['M20 6L9 17l-5-5'],
        warn: ['M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z', 'M12 9v4', 'M12 17h.01'],
        trash: ['M3 6h18', 'M8 6V4h8v2', 'M19 6l-1 14H6L5 6', 'M10 11v6', 'M14 11v6'],
        heart: ['M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z'],
        info: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 16v-4', 'M12 8h.01'],
        speed: ['M13 2L3 14h9l-1 8 10-12h-9l1-8z'],
        fwd: ['M13 17l5-5-5-5', 'M6 17l5-5-5-5'],
        back: ['M11 17l-5-5 5-5', 'M18 17l-5-5 5-5'],
        cc: ['M3 5h18v14H3z', 'M10.5 10.2a2.4 2.4 0 1 0 0 3.6', 'M17.5 10.2a2.4 2.4 0 1 0 0 3.6'],
        quality: ['M4 21v-7', 'M4 10V3', 'M12 21v-9', 'M12 8V3', 'M20 21v-5', 'M20 12V3', 'M1 14h6', 'M9 8h6', 'M17 16h6'],
    };
    function drawIcon(name) {
        // a new <svg> each time, so the stroke animation starts again from nothing
        var s = D.createElementNS(NS, 'svg');
        s.setAttribute('viewBox', '0 0 24 24');
        s.setAttribute('aria-hidden', 'true');
        (SHAPES[name] || SHAPES.info).forEach(function (d, i) {
            var p = D.createElementNS(NS, 'path');
            p.setAttribute('d', d);
            p.setAttribute('pathLength', '1');
            p.style.animationDelay = i * 35 + 'ms';
            s.appendChild(p);
        });
        ic.textContent = '';
        ic.appendChild(s);
    }
    function mount() {
        // inside whatever is full screen right now (the player / reader), otherwise the page
        var p = D.fullscreenElement || D.webkitFullscreenElement;
        if (!p || /^(VIDEO|IMG|CANVAS)$/.test(p.tagName)) p = D.body;
        if (p && isl.parentNode !== p) p.appendChild(isl);
        if (p && live.parentNode && live.parentNode !== p) p.appendChild(live);
    }
    ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (t) {
        D.addEventListener(t, function () {
            if (isl.classList.contains('on')) mount();
            else if (isl.parentNode) mount();
        });
    });
    function hide() {
        if (cd) {
            clearInterval(cd.iv);
            cd = null;
        }
        isl.classList.remove('on');
        isl.style.width = '';
        variant = '';
        live.classList.remove('under');
    }
    function open(mode, kind, w, ms) {
        mount();
        var opening = !isl.classList.contains('on');
        isl.dataset.m = mode;
        isl.dataset.k = kind;
        isl.style.width = w + 'px';
        isl.classList.add('on');
        live.classList.add('under'); // the capsule steps aside while the island is out
        clearTimeout(hideT);
        hideT = setTimeout(hide, ms);
        return opening;
    }
    var cd = null; // the running "up next" countdown
    function show(kind, val) {
        // kind 'vol': val 0..1      kind 'bri': val in percent (40..180)
        if (cd) return;
        var vol = kind === 'vol',
            pct = Math.round(vol ? val * 100 : val),
            f = Math.max(0, Math.min(1, vol ? val : (val - 40) / 140));
        var want = vol ? (pct === 0 ? 'x' : pct < 34 ? '1' : '2') : 'sun',
            opening = !isl.classList.contains('on') || isl.dataset.m !== 'lvl';
        open('lvl', vol ? 'vol' : 'bri', Math.min(250, Math.max(150, innerWidth - 24)), 1500);
        if (opening || want !== variant) {
            drawIcon(want);
            variant = want;
        }
        if (opening) {
            fill.style.transition = 'none';
            fill.style.transform = 'scaleX(0)';
            void fill.offsetWidth;
            fill.style.transition = '';
        } // the bar is drawn from empty to the value
        fill.style.transform = 'scaleX(' + f + ')';
        num.textContent = pct;
    }
    function kindOf(t) {
        if (/^\s*subtitles?\b/i.test(t)) return 'cc';
        if (/^\s*quality\b/i.test(t)) return 'quality';
        if (/^\s*(\u26a0|error|could not|couldn.t|failed|cannot|can.t|no \w+ found|not allowed)/i.test(t)) return 'warn';
        if (/recycle|erased|deleted|trash/i.test(t)) return 'trash';
        if (/favou?rit/i.test(t)) return 'heart';
        if (
            /^\s*(copied|saved|restored|done|added|renamed|tagged|removed|moved|kept|created|updated|set|refreshed|synced)|\b(saved|restored|copied|renamed|tagged|created|updated|synced|done)\b|\bok\b/i.test(
                t,
            )
        )
            return 'ok';
        return 'info';
    }
    function notify(text, o) {
        // o: {kind: 'ok'|'warn'|'trash'|'heart'|'info'|'speed', long: true (stays longer)}
        if (cd) return;
        o = o || {};
        text = String(text == null ? '' : text)
            .replace(/^\s*\u26a0\s*/, '')
            .trim();
        if (!text) return;
        var kind = o.kind || kindOf(String(arguments[0] || ''));
        if (kind === 'warn') o.long = true;
        msg.textContent = text;
        meas.textContent = text;
        meas.style.font = getComputedStyle(msg).font;
        if (!meas.parentNode) D.body.appendChild(meas);
        var maxW = Math.min(innerWidth - 24, 560),
            natural = meas.offsetWidth + 20 + 11 + 30,
            w = Math.min(maxW, Math.max(120, natural));
        var opening = !isl.classList.contains('on') || isl.dataset.m !== 'msg';
        msg.style.whiteSpace = natural > maxW ? 'normal' : 'nowrap';
        open('msg', kind, w, o.ms || (o.long ? 4800 : 2300));
        if (opening || kind !== variant) {
            drawIcon(kind);
            variant = kind;
        }
    }

    /* ---- skip: "+10 s" (adds up while the key is pressed again and again) ---- */
    var skipAcc = 0,
        skipT = 0;
    function clock(t) {
        t = Math.max(0, Math.round(t));
        var h = Math.floor(t / 3600),
            m = Math.floor((t % 3600) / 60),
            s = t % 60;
        return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s;
    }
    function skip(d, t) {
        var now = Date.now();
        if (now - skipT > 1100) skipAcc = 0;
        skipT = now;
        skipAcc += d;
        if (!skipAcc) skipAcc = d;
        notify((skipAcc > 0 ? '+' : '\u2212') + Math.abs(skipAcc) + ' s' + (t != null ? '   \u00b7   ' + clock(t) : ''), {
            kind: skipAcc > 0 ? 'fwd' : 'back',
            ms: 1100,
        });
    }
    /* ---- countdown: "Up next ... in 5 s" with Cancel / Play now ---- */
    function cdStop(hideIt) {
        if (!cd) return null;
        clearInterval(cd.iv);
        var c = cd;
        cd = null;
        if (hideIt) hide();
        return c;
    }
    function countdown(o) {
        cdStop(false);
        var secs = Math.max(1, +o.seconds || 5),
            end = Date.now() + secs * 1000,
            label = isl.querySelector('.isl-cdn');
        isl.querySelector('.isl-cdt').textContent = (o.title || 'Up next') + '  \u00b7  in ' + secs + ' s';
        isl.querySelector('.isl-cds').textContent = o.text || '';
        open('cd', 'fwd', Math.min(480, Math.max(300, innerWidth - 24)), secs * 1000 + 4000);
        drawIcon('fwd');
        variant = 'fwd';
        var pr = isl.querySelector('.isl-prog');
        pr.style.transition = 'none';
        pr.style.transform = 'scaleX(1)';
        void pr.offsetWidth;
        pr.style.transition = 'transform ' + secs + 's linear';
        pr.style.transform = 'scaleX(0)';
        cd = { go: o.go, onCancel: o.onCancel, iv: 0 };
        function tick() {
            if (!cd) return;
            var left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
            isl.querySelector('.isl-cdt').textContent = (o.title || 'Up next') + '  \u00b7  in ' + left + ' s';
            if (Date.now() >= end) {
                var c = cdStop(true);
                if (c && c.go) c.go();
            }
        }
        cd.iv = setInterval(tick, 250);
    }
    isl.querySelector('.isl-no').onclick = function () {
        var c = cdStop(true);
        if (c && c.onCancel) c.onCancel();
    };
    isl.querySelector('.isl-go').onclick = function () {
        var c = cdStop(true);
        if (c && c.go) c.go();
    };

    /* ---- jobs: a slim live capsule at the top while the server works (conversion, library scan ...). It stays on every page; click = open it ---- */
    var live = D.createElement('div');
    live.className = 'isl-live';
    live.hidden = true;
    live.setAttribute('role', 'status');
    live.innerHTML =
        '<svg class="isl-ring" viewBox="0 0 24 24" aria-hidden="true"><circle class="bg" cx="12" cy="12" r="9"/><circle class="fg" cx="12" cy="12" r="9"/></svg><span class="isl-lt"></span><b class="isl-lp"></b>';
    var JOBS = {},
        lt = live.querySelector('.isl-lt'),
        lp = live.querySelector('.isl-lp'),
        fg = live.querySelector('.fg'),
        CIRC = 56.55,
        jt = {};
    function paintLive() {
        var ids = Object.keys(JOBS);
        if (!ids.length) {
            live.hidden = true;
            return;
        }
        var best = ids.reduce(function (a, b) {
                return JOBS[b].t > JOBS[a].t ? b : a;
            }),
            j = JOBS[best];
        if (!live.parentNode) {
            D.body.appendChild(live);
            mount();
        }
        live.hidden = false;
        live.dataset.id = best;
        live.classList.toggle('ok', !!j.done);
        live.classList.toggle('ind', !j.done && j.pct == null);
        lt.textContent = j.title + (j.sub ? '  \u00b7  ' + j.sub : '');
        lp.textContent = j.done ? '' : (j.pct != null ? j.pct + '%' : '') + (ids.length > 1 ? '  +' + (ids.length - 1) : '');
        fg.style.strokeDashoffset = j.done ? 0 : j.pct != null ? CIRC * (1 - Math.max(0, Math.min(100, j.pct)) / 100) : CIRC * 0.75;
    }
    function job(id, title, o) {
        o = o || {};
        clearTimeout(jt[id]);
        JOBS[id] = {
            title: String(title || ''),
            sub: o.sub || '',
            pct: o.pct == null ? null : Math.round(o.pct),
            t: Date.now(),
            done: false,
        };
        if (D.body) paintLive();
        else D.addEventListener('DOMContentLoaded', paintLive);
    }
    function jobClear(id) {
        clearTimeout(jt[id]);
        delete JOBS[id];
        if (D.body) paintLive();
    }
    function jobDone(id, text, ms) {
        clearTimeout(jt[id]);
        JOBS[id] = { title: String(text || 'Done'), sub: '', pct: 100, t: Date.now(), done: true };
        if (D.body) paintLive();
        jt[id] = setTimeout(
            function () {
                jobClear(id);
            },
            ms || (id === 'conv' ? 15000 : 4500),
        );
    }
    live.addEventListener('click', function () {
        if (live.dataset.id === 'conv' && JOBS.conv && JOBS.conv.done && !/\/Video\//.test(location.pathname)) {
            var last = 0;
            try {
                last = +localStorage.getItem('hub_conv_done') || 0;
            } catch (e) {}
            if (last) {
                location.href = BASE + 'Video/#v' + last;
                return;
            }
        }
        window.dispatchEvent(new CustomEvent('hub:job', { detail: { id: live.dataset.id } }));
    });

    /* a conversion started on the Video page keeps showing on every other page (conv.js writes hub_conv_job; the Video page itself feeds the capsule from its own polling) */
    var BASE = ((D.currentScript && D.currentScript.src) || '').replace(/Shared\/js\/island\.js.*$/, '');
    function convWatch() {
        var j = null;
        try {
            j = JSON.parse(localStorage.getItem('hub_conv_job') || 'null');
        } catch (e) {}
        if (!j || !j.id) {
            if (JOBS.conv && !JOBS.conv.done) jobClear('conv');
            return;
        }
        if (window.PMQ && window.PMQ.job) {
            setTimeout(convWatch, 3000);
            return;
        }
        fetch(BASE + 'Video/api.php?a=jobstatus&job=' + encodeURIComponent(j.id), { cache: 'no-store' })
            .then(function (r) {
                return r.json();
            })
            .then(function (s) {
                var end = function () {
                    try {
                        localStorage.removeItem('hub_conv_job');
                    } catch (e) {}
                };
                if (s.state === 'done') {
                    end();
                    if (j.vid)
                        try {
                            localStorage.setItem('hub_conv_done', String(j.vid));
                        } catch (e) {}
                    jobDone('conv', (j.title || 'Conversion') + ' finished');
                    return;
                }
                if (s.state === 'error') {
                    end();
                    jobClear('conv');
                    notify('Conversion failed' + (s.message ? ': ' + s.message : ''), { kind: 'warn' });
                    return;
                }
                if (s.state === 'cancelled' || s.error) {
                    end();
                    jobClear('conv');
                    return;
                }
                job('conv', j.title || 'Converting', {
                    pct: Math.round((s.pct || 0) * 100),
                    sub: s.eta ? 'about ' + Math.max(1, Math.round(s.eta / 60)) + ' min left' : '',
                });
                setTimeout(convWatch, 2000);
            })
            .catch(function () {
                setTimeout(convWatch, 5000);
            });
    }
    if (D.readyState === 'loading')
        D.addEventListener('DOMContentLoaded', function () {
            setTimeout(convWatch, 900);
        });
    else setTimeout(convWatch, 900);
    window.addEventListener('storage', function (e) {
        if (e.key === 'hub_conv_job' && e.newValue) setTimeout(convWatch, 300);
    });

    window.VIsland = {
        show: show,
        notify: notify,
        hide: hide,
        skip: skip,
        countdown: countdown,
        cancelCountdown: function () {
            cdStop(true);
        },
        job: job,
        jobDone: jobDone,
        jobClear: jobClear,
    };

    /* Video: the volume and the speed of the player show up by themselves */
    function hookVideo() {
        var v = D.getElementById('v'),
            pl = D.getElementById('player');
        if (v) {
            var quiet = Date.now() + 1500,
                calm = function () {
                    quiet = Date.now() + 900;
                }; // loading a video sets volume / speed again: that must not pop the island
            ['loadstart', 'loadedmetadata', 'emptied'].forEach(function (t) {
                v.addEventListener(t, calm);
            });
            v.addEventListener('volumechange', function () {
                if (Date.now() < quiet || (pl && pl.hidden)) return;
                show('vol', v.muted ? 0 : v.volume);
            });
            var lastRate = v.playbackRate;
            v.addEventListener('ratechange', function () {
                if (v.playbackRate === lastRate) return;
                lastRate = v.playbackRate;
                if (Date.now() < quiet || (pl && pl.hidden)) return;
                notify(Math.round(v.playbackRate * 100) / 100 + '\u00d7', { kind: 'speed' });
            });
        }
    }
    if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', hookVideo);
    else hookVideo(); // (this file is loaded from the page head: the player does not exist yet)
})();
