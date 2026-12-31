/* Player extras (loaded after app.js, uses its globals: v, cur, order, V, openPlayer, toast, flash, $, SUBS).  See CHANGES_PLAYER_PLUS.md.
   subtitle delay / size / colour · audio track picker · picture-in-picture key · frame step · brightness / contrast / volume boost (to 200 %) · panel opacity
   touch gestures · play queue (reorderable, "play next" from any card) · surprise me */
(function () {
    'use strict';
    if (typeof v === 'undefined' || !document.getElementById('pset')) return;
    var D = document,
        pset = D.getElementById('pset'),
        player = D.getElementById('player');
    var ls = function (k, d) {
        try {
            var x = localStorage.getItem(k);
            return x === null ? d : x;
        } catch (e) {
            return d;
        }
    };
    var lw = function (k, x) {
        try {
            localStorage.setItem(k, x);
        } catch (e) {}
    };
    var el = function (t, c, h) {
        var e = D.createElement(t);
        if (c) e.className = c;
        if (h != null) e.innerHTML = h;
        return e;
    };
    var esc2 = function (s) {
        return String(s).replace(/[&<>"]/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    };
    var clamp = function (x, a, b) {
        return Math.max(a, Math.min(b, x));
    };
    var ic = function (d) {
        return (
            '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
            d +
            '</svg>'
        );
    };

    /* ---------- the extra rows in the gear panel ---------- */
    var box = el('div', 'ppx');
    pset.appendChild(box);
    function row(label, ctl, cls) {
        var r = el('div', 'psr ' + (cls || ''));
        r.appendChild(el('span', '', label));
        r.appendChild(ctl);
        box.appendChild(r);
        return r;
    }
    function seg(opts, get, set) {
        var s = el('div', 'pseg');
        opts.forEach(function (o) {
            var b = el('button', '', o[1]);
            b.type = 'button';
            b.onclick = function () {
                set(o[0]);
                paint();
            };
            b._v = o[0];
            s.appendChild(b);
        });
        function paint() {
            [].forEach.call(s.children, function (b) {
                b.classList.toggle('on', String(b._v) === String(get()));
            });
        }
        s._paint = paint;
        paint();
        return s;
    }
    function slider(min, max, step, val, fn, fmt) {
        var w = el('div', 'ppr'),
            i = el('input', 'vsl'),
            t = el('em');
        i.type = 'range';
        i.min = min;
        i.max = max;
        i.step = step;
        i.value = val;
        var up = function () {
            t.textContent = fmt(+i.value);
            i.style.setProperty('--p', ((i.value - min) / (max - min)) * 100);
        };
        i.oninput = function () {
            fn(+i.value);
            up();
        };
        w.appendChild(i);
        w.appendChild(t);
        up();
        w._set = function (x) {
            i.value = x;
            up();
        };
        return w;
    }
    var btn = function (h, fn, title) {
        var b = el('button', 'ppb', h);
        b.type = 'button';
        if (title) b.title = title;
        b.onclick = fn;
        return b;
    };

    /* ---------- subtitles: delay, size, colour ---------- */
    var delay = 0,
        base = new WeakMap(),
        subSize = +ls('vp_ssz', 100),
        subCol = ls('vp_scol', '#ffffff'),
        subBg = +ls('vp_sbg', 0.6);
    var cue = el('style');
    cue.id = 'ppcue';
    D.head.appendChild(cue);
    function paintCue() {
        cue.textContent = '#v::cue{font-size:' + subSize + '%;color:' + subCol + ';background-color:rgba(0,0,0,' + subBg + ')}';
    }
    function applyDelay() {
        [].forEach.call(v.textTracks, function (t) {
            var cs = t.cues;
            if (!cs) return;
            [].forEach.call(cs, function (c) {
                var b = base.get(c);
                if (!b) {
                    b = [c.startTime, c.endTime];
                    base.set(c, b);
                }
                try {
                    c.startTime = Math.max(0, b[0] + delay);
                    c.endTime = Math.max(0.02, b[1] + delay);
                } catch (e) {}
            });
        });
    }
    var dLab = el('em', 'ppl', '0.0 s');
    function setDelay(x) {
        delay = Math.round(clamp(x, -30, 30) * 10) / 10;
        dLab.textContent = (delay > 0 ? '+' : '') + delay.toFixed(1) + ' s';
        applyDelay();
    }
    var dCtl = el('div', 'ppr2');
    dCtl.appendChild(
        btn(
            '−',
            function () {
                setDelay(delay - 0.1);
            },
            'Subtitles earlier (G)',
        ),
    );
    dCtl.appendChild(dLab);
    dCtl.appendChild(
        btn(
            '+',
            function () {
                setDelay(delay + 0.1);
            },
            'Subtitles later (H)',
        ),
    );
    dCtl.appendChild(
        btn(
            '0',
            function () {
                setDelay(0);
            },
            'Reset',
        ),
    );
    var subRows = [
        row('Subtitle delay', dCtl, 'ppsub'),
        row(
            'Subtitle size',
            seg(
                [
                    [75, 'S'],
                    [100, 'M'],
                    [140, 'L'],
                    [190, 'XL'],
                ],
                function () {
                    return subSize;
                },
                function (x) {
                    subSize = x;
                    lw('vp_ssz', x);
                    paintCue();
                },
            ),
            'ppsub',
        ),
        row(
            'Subtitle colour',
            seg(
                [
                    ['#ffffff', 'White'],
                    ['#ffe14d', 'Yellow'],
                    ['#7ee8ff', 'Cyan'],
                    ['#8dff8d', 'Green'],
                ],
                function () {
                    return subCol;
                },
                function (x) {
                    subCol = x;
                    lw('vp_scol', x);
                    paintCue();
                },
            ),
            'ppsub',
        ),
        row(
            'Subtitle background',
            seg(
                [
                    [0, 'None'],
                    [0.6, 'Shade'],
                    [1, 'Black'],
                ],
                function () {
                    return subBg;
                },
                function (x) {
                    subBg = x;
                    lw('vp_sbg', x);
                    paintCue();
                },
            ),
            'ppsub',
        ),
    ];
    paintCue();
    var cc = D.getElementById('ccrow'),
        showSub = function () {
            subRows.forEach(function (r) {
                r.hidden = cc.hidden;
            });
        };
    showSub();
    new MutationObserver(function () {
        showSub();
        setTimeout(applyDelay, 300);
    }).observe(cc, { attributes: true, attributeFilter: ['hidden'] });
    v.textTracks.addEventListener &&
        v.textTracks.addEventListener('change', function () {
            setTimeout(applyDelay, 80);
        });
    v.addEventListener('loadstart', function () {
        setDelay(0);
    });
    D.addEventListener(
        'load',
        function (e) {
            if (e.target && e.target.tagName === 'TRACK') setTimeout(applyDelay, 30);
        },
        true,
    );

    /* ---------- audio tracks ---------- */
    var aSel = el('select');
    aSel.setAttribute('aria-label', 'Audio track');
    var aRow = row('Audio track', aSel, 'ppaud');
    aRow.hidden = true;
    var aTok = 0,
        aOrig = '',
        aPoll = 0;
    function aName(t, i) {
        return (
            (t.title || (t.lang ? t.lang.toUpperCase() : 'Track ' + (i + 1))) +
            (t.ch ? ' · ' + (t.ch > 2 ? t.ch - 1 + '.1' : t.ch === 2 ? 'stereo' : 'mono') : '') +
            (t.codec ? ' · ' + t.codec : '')
        );
    }
    function loadAudio() {
        var tok = ++aTok;
        aRow.hidden = true;
        aSel.innerHTML = '';
        clearTimeout(aPoll);
        aOrig = '';
        if (!cur) return;
        var id = cur.id;
        var at = v.audioTracks; // Safari / iPhone can switch tracks natively
        if (at && at.length > 1) {
            for (var i = 0; i < at.length; i++)
                aSel.add(new Option(at[i].label || at[i].language || 'Track ' + (i + 1), 'n' + i, false, at[i].enabled));
            aSel.onchange = function () {
                for (var k = 0; k < at.length; k++) at[k].enabled = 'n' + k === aSel.value;
            };
            aRow.hidden = false;
            return;
        }
        fetch('api.php?a=audios&id=' + id)
            .then(function (r) {
                return r.json();
            })
            .then(function (d) {
                if (tok !== aTok || !cur || cur.id !== id || !d.tracks || d.tracks.length < 2) return;
                aOrig = v.currentSrc || cur.play;
                d.tracks.forEach(function (t, i) {
                    aSel.add(new Option(aName(t, i), String(i)));
                });
                aSel.value = '0';
                aRow.hidden = false;
                aSel.onchange = function () {
                    switchAudio(id, +aSel.value, tok);
                };
            })
            .catch(function () {});
    }
    function switchAudio(id, n, tok) {
        if (n === 0) return swap(aOrig || cur.play);
        toast('Making a copy with that audio track… (a large file can take a minute)');
        (function ask() {
            fetch('api.php?a=audiosw&id=' + id + '&n=' + n)
                .then(function (r) {
                    return r.json();
                })
                .then(function (d) {
                    if (tok !== aTok || !cur || cur.id !== id) return;
                    if (d.ready) {
                        toast('Audio track changed');
                        swap(d.url);
                    } else if (d.working) aPoll = setTimeout(ask, 2500);
                    else toast('⚠ ' + (d.error || 'Could not switch the audio track'));
                })
                .catch(function () {
                    toast('⚠ Network error');
                });
        })();
    }
    function swap(url) {
        var t = v.currentTime,
            was = !v.paused,
            rate = v.playbackRate;
        v.src = url;
        v.addEventListener('loadedmetadata', function f() {
            v.removeEventListener('loadedmetadata', f);
            v.currentTime = t;
            v.playbackRate = rate;
            if (was) v.play().catch(function () {});
        });
    }
    v.addEventListener('loadedmetadata', function () {
        if (cur && aSel._id !== cur.id) {
            aSel._id = cur.id;
            loadAudio();
        }
    });

    /* ---------- frame step (the speed control is the Speed row of the gear panel, app.js) ---------- */
    var fps = 0,
        ft = 0;
    function sniff() {
        // frame rate of the playing video, measured from two frames in a row
        if (!v.requestVideoFrameCallback || fps) return;
        var prev = null,
            n = 0;
        v.requestVideoFrameCallback(function cb(now, m) {
            if (prev !== null) {
                var d = m.mediaTime - prev;
                if (d > 0.004 && d < 0.2) {
                    fps = Math.round((1 / d) * 100) / 100;
                    return;
                }
            }
            prev = m.mediaTime;
            if (++n < 30) v.requestVideoFrameCallback(cb);
        });
    }
    v.addEventListener('loadstart', function () {
        fps = 0;
    });
    v.addEventListener('playing', sniff);
    function step(dir) {
        if (!cur) return;
        v.pause();
        v.currentTime = clamp(v.currentTime + dir / (fps || 24), 0, v.duration || 1e9);
        flash(dir, dir > 0 ? 'Next frame' : 'Previous frame');
    }
    var stp = el('div', 'ppr2');
    stp.appendChild(
        btn(
            ic('<path d="M15 18l-6-6 6-6"/>') + ' Frame',
            function () {
                step(-1);
            },
            'Previous frame ( , )',
        ),
    );
    stp.appendChild(
        btn(
            'Frame ' + ic('<path d="M9 18l6-6-6-6"/>'),
            function () {
                step(1);
            },
            'Next frame ( . )',
        ),
    );
    row('Frame step', stp);

    /* ---------- picture: brightness / contrast, volume boost ---------- */
    var br = +ls('vp_br', 100),
        co = +ls('vp_co', 100),
        vb = Math.min(200, +ls('vp_vb', 100));
    function paintPic() {
        v.style.setProperty('--vpf', br === 100 && co === 100 ? 'none' : 'brightness(' + br / 100 + ') contrast(' + co / 100 + ')');
    }
    var brCtl = slider(
            40,
            180,
            5,
            br,
            function (x) {
                br = x;
                lw('vp_br', x);
                paintPic();
                if (window.VIsland) VIsland.show('bri', x);
            },
            function (x) {
                return x + '%';
            },
        ),
        coCtl = slider(
            40,
            180,
            5,
            co,
            function (x) {
                co = x;
                lw('vp_co', x);
                paintPic();
            },
            function (x) {
                return x + '%';
            },
        );
    row('Brightness', brCtl);
    row('Contrast', coCtl);
    paintPic();
    var gB = btn(
        '',
        function () {
            lw('vp_gest', gestOn() ? '0' : '1');
            gestCss();
            gB.textContent = gestOn() ? 'On: up / down = brightness (left) and volume (right), sideways = skip' : 'Off';
        },
        'Slide one finger up / down on the picture: right side = volume, left side = brightness',
    );
    gB.textContent = gestOn() ? 'On: left = brightness, right = volume' : 'Off';
    row('Swipe on the picture', gB);
    var isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // there the page can never set video.volume
    var ac = null,
        gain = null,
        noVol = isIOS || ls('vp_novol', '0') === '1',
        lvl = Math.max(0, Math.min(1, +ls('vp_ivol', 1))); // noVol: iPhone / iPad - the page may not set video.volume there, so the level is made with the audio gain (the same Web Audio route as the boost); lvl = that level 0..1
    function ensureGain() {
        if (ac) return true;
        try {
            ac = new (window.AudioContext || window.webkitAudioContext)();
            var sn = ac.createMediaElementSource(v);
            gain = ac.createGain();
            sn.connect(gain);
            gain.connect(ac.destination);
            return true;
        } catch (e) {
            ac = null;
            gain = null;
            return false;
        }
    }
    function startGain() {
        // for the swipe: the video is connected to the audio route only once that route RUNS. A route that stays suspended (iOS may refuse to start it after a swipe) would make the video silent.
        if (gain) return Promise.resolve(true);
        try {
            ac = ac || new (window.AudioContext || window.webkitAudioContext)();
        } catch (e) {
            ac = null;
            return Promise.resolve(false);
        }
        function connect() {
            try {
                var sn = ac.createMediaElementSource(v);
                gain = ac.createGain();
                sn.connect(gain);
                gain.connect(ac.destination);
                return true;
            } catch (e) {
                gain = null;
                return false;
            }
        }
        if (ac.state === 'running') return Promise.resolve(connect());
        return new Promise(function (res) {
            var done = false,
                t = setTimeout(function () {
                    if (!done) {
                        done = true;
                        res(false);
                    }
                }, 500);
            function fin(ok) {
                if (!done) {
                    done = true;
                    clearTimeout(t);
                    res(ok);
                }
            }
            try {
                ac.resume().then(
                    function () {
                        fin(ac.state === 'running' ? connect() : false);
                    },
                    function () {
                        fin(false);
                    },
                );
            } catch (e) {
                fin(false);
            }
        });
    }
    function applyGain() {
        if (gain) {
            gain.gain.value = ((noVol ? lvl : 1) * vb) / 100;
            if (ac.state === 'suspended') ac.resume();
        }
    }
    function boost(p) {
        vb = p;
        lw('vp_vb', p);
        if (p <= 100 && !ac) return;
        if (!ac) {
            try {
                ac = new (window.AudioContext || window.webkitAudioContext)();
                var sn = ac.createMediaElementSource(v);
                gain = ac.createGain();
                sn.connect(gain);
                gain.connect(ac.destination);
            } catch (e) {
                ac = null;
                toast('Volume boost is not available in this browser');
                return;
            }
        }
        applyGain();
    }
    var vbCtl = slider(100, 200, 10, 100, boost, function (x) {
        return x + '%';
    });
    row('Volume boost', vbCtl);
    v.addEventListener('play', function () {
        if (ac && ac.state === 'suspended') ac.resume();
    });
    if (vb > 100)
        v.addEventListener('play', function f() {
            v.removeEventListener('play', f);
            boost(vb);
            vbCtl._set(vb);
        });
    // (panel opacity moved to Settings > Appearance > Panels: it applies to every panel, not only this one)
    var rst = btn('Reset picture + sound', function () {
        br = co = 100;
        lw('vp_br', 100);
        lw('vp_co', 100);
        paintPic();
        brCtl._set(100);
        coCtl._set(100);
        if (window.VIsland) VIsland.show('bri', 100);
        boost(100);
        vbCtl._set(100);
    });
    row('', rst);

    /* ---------- picture-in-picture (the button is the original #pip in the options row, key I) + the play queue button right after it ---------- */
    function pip() {
        try {
            if (D.pictureInPictureElement) return D.exitPictureInPicture();
            if (v.requestPictureInPicture)
                return v.requestPictureInPicture().catch(function () {
                    toast('Picture-in-picture is not available for this video');
                });
            if (v.webkitSetPresentationMode)
                v.webkitSetPresentationMode(v.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture');
        } catch (e) {
            toast('Picture-in-picture is not available here');
        }
    }
    var qB = el('button', '', ic('<path d="M11 12H3M16 6H3M16 18H3M18 9v6M21 12h-6"/>') + ' Play queue <small id="qn" hidden>0</small>');
    qB.id = 'qbtn';
    qB.type = 'button';
    qB.title = 'Play queue (Q)';
    qB.setAttribute('aria-label', 'Play queue');
    var pipOrig = D.getElementById('pip');
    if (pipOrig) pipOrig.insertAdjacentElement('afterend', qB);
    else (D.getElementById('opts') || player).appendChild(qB);

    /* ---------- touch gestures on the picture ----------
     Slide ONE finger up / down on the picture: right side = volume, left side = brightness (the island shows the value; a swipe over the whole picture is 100 % volume or 140 % brightness).
     It stays out of the way: the middle fifth does nothing, the swipe must be clearly vertical (a scroll or a sideways swipe is left alone), it never starts on a button / the seek bar /
     a panel or in the 36 px at the very top and bottom of the screen (the phone's own gestures live there). Switch: Picture and sound > "Swipe on the picture" (key vp_gest, 0 = off). */
    var vw = D.getElementById('vw');
    var g = null,
        lastTap = { t: 0, x: 0 },
        volNoted = false;
    function gestOn() {
        return ls('vp_gest', '1') !== '0';
    }
    function gestCss() {
        D.documentElement.classList.toggle('vp-gest', gestOn());
    } // html.vp-gest #vw {touch-action:none}: without it the browser starts scrolling the page and the swipe is cancelled (Android)
    gestCss();
    vw.addEventListener(
        'touchstart',
        function (e) {
            g = null;
            if (e.touches.length !== 1 || !gestOn() || e.target.closest('button,input,select,textarea,a,#ui,#bar,#pset,.ppanel,.hmodal'))
                return;
            var t = e.touches[0],
                r = vw.getBoundingClientRect(),
                fx = (t.clientX - r.left) / (r.width || 1);
            if (Math.min(t.clientY, innerHeight - t.clientY) < 36 || (fx > 0.4 && fx < 0.6)) return;
            g = {
                x: t.clientX,
                y: t.clientY,
                h: r.height,
                side: fx < 0.5 ? 'bri' : 'vol',
                mode: '',
                b: br,
                vol: noVol ? lvl : v.volume,
                moved: false,
            };
        },
        { passive: true },
    );
    vw.addEventListener(
        'touchmove',
        function (e) {
            if (!g) return;
            var t = e.touches[0],
                dx = t.clientX - g.x,
                dy = t.clientY - g.y;
            if (!g.mode) {
                if (Math.abs(dx) > 26 && Math.abs(dx) > Math.abs(dy) * 1.3) {
                    g = null;
                    return;
                } // clearly sideways: not ours
                if (Math.abs(dy) > 16 && Math.abs(dy) > Math.abs(dx) * 1.3) g.mode = g.side;
                else return; // mostly up / down: ours (a thumb drifts a little sideways)
            }
            e.preventDefault();
            g.moved = true;
            var k = -dy / Math.max(220, g.h);
            if (g.mode === 'vol') {
                var x = clamp(g.vol + k * 1.0, 0, 1);
                if (!noVol) {
                    v.muted = false;
                    v.volume = x;
                    if (Math.abs(v.volume - x) > 0.03) {
                        noVol = true;
                        lw('vp_novol', '1');
                        lvl = g.vol;
                    } // the phone ignored it: from now on the gain does it
                    else if (window.VIsland) VIsland.show('vol', x);
                }
                if (noVol) {
                    v.muted = false;
                    lvl = x;
                    lw('vp_ivol', x);
                    g.needGain = true;
                    if (ac) applyGain(); // the audio route may only be STARTED when the finger lifts (iOS rule, see touchend); once it runs the level follows the finger
                    if (window.VIsland) VIsland.show('vol', x);
                }
            } else if (g.mode === 'bri') {
                var y = clamp(Math.round((g.b + k * 140) / 5) * 5, 40, 180);
                if (y !== br) {
                    br = y;
                    lw('vp_br', y);
                    paintPic();
                    brCtl._set(y);
                }
                if (window.VIsland) VIsland.show('bri', br);
            }
        },
        { passive: false },
    );
    vw.addEventListener('touchend', function (e) {
        var had = g;
        g = null;
        if (!had) return;
        if (had.needGain)
            startGain().then(function (ok) {
                if (ok) applyGain();
                else if (!volNoted) {
                    volNoted = true;
                    toast('Tap the picture once to switch the volume on: this phone only allows it after a tap');
                }
            }); // a finger lifting counts as a tap: iOS lets the audio route start now
        if (had.moved) {
            e.preventDefault();
            return;
        } // a swipe is not a tap
        // (taps and double taps are handled in ONE place: v.onclick in app.js)
    });

    // A level chosen earlier on an iPhone / iPad: the audio route is started by the first tap (a real tap is the only moment iOS allows it, 'play' is not), and a stopped route is woken by any tap.
    document.addEventListener(
        'touchend',
        function () {
            if (!noVol || (gain && ac.state === 'running')) return;
            if (!gain) {
                if (lvl < 1 || vb > 100)
                    startGain().then(function (ok) {
                        if (ok) applyGain();
                    });
            } else ac.resume();
        },
        { passive: true, capture: true },
    ); // a plain tap always counts for the audio route: it is started / woken up here
    window.VPic = {
        get vol() {
            return noVol ? lvl : v.volume;
        },
        get viaGain() {
            return noVol;
        },
    }; // (read-only, for checking)

    /* ---------- play queue ---------- */
    var Q = [];
    try {
        Q = JSON.parse(ls('vp_q', '[]')) || [];
    } catch (e) {
        Q = [];
    }
    var qsave = function () {
        lw('vp_q', JSON.stringify(Q));
        var n = D.getElementById('qn');
        n.textContent = Q.length;
        n.hidden = !Q.length;
        qB.classList.toggle('hasq', !!Q.length);
    };
    var qname = function (q) {
        return (V[q.id] && V[q.id].name) || q.name || 'Video ' + q.id;
    };
    function qadd(id, name, front) {
        id = +id;
        if (!id) return;
        Q = Q.filter(function (q) {
            return q.id !== id;
        });
        var item = { id: id, name: name };
        if (front) Q.unshift(item);
        else Q.push(item);
        qsave();
        qdraw();
        toast(front ? 'Plays next: ' + name : 'Added to the queue (' + Q.length + '): ' + name);
    }
    var qp = el('div', 'qpanel');
    qp.hidden = true;
    qp.setAttribute('role', 'dialog');
    qp.setAttribute('aria-label', 'Play queue');
    (player.querySelector('#stage') || player).appendChild(qp);
    function qdraw() {
        if (qp.hidden) return;
        qp.innerHTML =
            '<div class="psh"><b>Play queue</b><span>' +
            (Q.length ? '<button type="button" data-q="clear">Clear</button>' : '') +
            '<button type="button" data-q="x" aria-label="Close">×</button></span></div>' +
            (Q.length
                ? '<ol>' +
                  Q.map(function (q, i) {
                      return (
                          '<li draggable="true" data-i="' +
                          i +
                          '"><span class="qgrip" aria-hidden="true">⋮⋮</span><button type="button" class="qn" data-q="play" title="Play now">' +
                          esc2(qname(q)) +
                          '</button><button type="button" data-q="up" aria-label="Move up">▲</button><button type="button" data-q="dn" aria-label="Move down">▼</button><button type="button" data-q="rm" aria-label="Remove">×</button></li>'
                      );
                  }).join('') +
                  '</ol>'
                : '<p class="qe">Nothing queued. Use the <b>+</b> on a video card ("Play next" with Shift, otherwise at the end).</p>');
    }
    qB.onclick = function () {
        qp.hidden = !qp.hidden;
        pset.hidden = true;
        qdraw();
    };
    qp.addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b) return;
        var li = b.closest('li'),
            i = li ? +li.dataset.i : -1,
            a = b.dataset.q;
        if (a === 'x') qp.hidden = true;
        else if (a === 'clear') {
            Q = [];
        } else if (a === 'rm') Q.splice(i, 1);
        else if (a === 'up' && i > 0) Q.splice(i - 1, 0, Q.splice(i, 1)[0]);
        else if (a === 'dn' && i < Q.length - 1) Q.splice(i + 1, 0, Q.splice(i, 1)[0]);
        else if (a === 'play') {
            var q = Q.splice(i, 1)[0];
            qsave();
            qdraw();
            if (q) openPlayer(q.id, 'replace', true);
            return;
        }
        qsave();
        qdraw();
    });
    var dragI = -1;
    qp.addEventListener('dragstart', function (e) {
        var li = e.target.closest('li');
        if (li) {
            dragI = +li.dataset.i;
            e.dataTransfer.effectAllowed = 'move';
            try {
                e.dataTransfer.setData('text/plain', String(dragI));
            } catch (x) {}
        }
    });
    qp.addEventListener('dragover', function (e) {
        if (dragI >= 0 && e.target.closest('li')) e.preventDefault();
    });
    qp.addEventListener('drop', function (e) {
        var li = e.target.closest('li');
        if (!li || dragI < 0) return;
        e.preventDefault();
        var to = +li.dataset.i;
        if (to !== dragI) {
            Q.splice(to, 0, Q.splice(dragI, 1)[0]);
            qsave();
            qdraw();
        }
        dragI = -1;
    });
    function qnext() {
        // the queue goes first; returns true when it took over
        if (!Q.length || !cur) return false;
        var q = Q.shift();
        qsave();
        qdraw();
        openPlayer(q.id, 'replace', true);
        return true;
    }
    addEventListener(
        'ended',
        function (e) {
            if (e.target === v && typeof rep !== 'undefined' && rep != 2 && Q.length && cur) {
                e.stopImmediatePropagation();
                var q0 = Q[0];
                if (typeof countdownNext === 'function') countdownNext(qnext, q0 && q0.name);
                else qnext();
            }
        },
        true,
    );
    D.addEventListener(
        'click',
        function (e) {
            if (e.target.closest && e.target.closest('#next') && Q.length) {
                e.stopImmediatePropagation();
                e.preventDefault();
                qnext();
            }
        },
        true,
    );
    /* the "+" on every card */
    function decorate(c) {
        return; // the "+" on the card moved into the ⋯ drawer (Video/cardx.js)
        if (!c || c.classList.contains('sk') || c.querySelector('.qb')) return;
        var th = c.querySelector('.th');
        if (!th || !c.dataset.id) return;
        var b = el('button', 'qb', ic('<path d="M12 5v14M5 12h14"/>'));
        b.type = 'button';
        b.title = 'Add to the play queue (Shift: play next)';
        b.setAttribute('aria-label', 'Add to the play queue');
        (c.querySelector('.cact') || th).appendChild(b); // beside the edit / favourite buttons (the hover preview ignores them)
    }
    function scan(root) {
        (root.querySelectorAll ? root.querySelectorAll('a.card') : []).forEach(decorate);
        if (root.matches && root.matches('a.card')) decorate(root);
    }
    var mo = new MutationObserver(function (recs) {
        recs.forEach(function (r) {
            r.addedNodes.forEach(function (n) {
                if (n.nodeType === 1) scan(n);
            });
        });
    });
    ['grid', 'rel', 'eps'].forEach(function (id) {
        var g2 = D.getElementById(id);
        if (g2) {
            scan(g2);
            mo.observe(g2, { childList: true, subtree: true });
        }
    });
    D.addEventListener(
        'click',
        function (e) {
            var b = e.target.closest && e.target.closest('.qb');
            if (!b) return;
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            var c = b.closest('a.card'),
                nm = '';
            if (c) {
                var id = c.dataset.id;
                nm = (V[id] && V[id].name) || (c.querySelector('.nm,.t,h3,strong') || {}).textContent || c.textContent.trim().slice(0, 60);
                qadd(id, String(nm).trim(), e.shiftKey);
            }
        },
        true,
    );
    qsave();
    window.VQueueAdd = function (id, name, next) {
        qadd(id, String(name || ''), !!next);
    };

    /* surprise me: moved next to the search bar of both sections (Shared/js/surprise.js) */

    /* ---------- keys: I pip · , . frame · G/H subtitle delay · Q queue ---------- */
    addEventListener(
        'keydown',
        function (e) {
            if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || player.hidden) return;
            var t = e.target;
            if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName) && t.type !== 'range') return;
            if (t && t.isContentEditable) return;
            var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
            if (k === 'i') {
                e.preventDefault();
                pip();
            } else if (k === ',') {
                e.preventDefault();
                step(-1);
            } else if (k === '.') {
                e.preventDefault();
                step(1);
            } else if (k === 'g' && !cc.hidden) {
                setDelay(delay - 0.1);
                flash(-1, 'Subtitles ' + dLab.textContent);
            } else if (k === 'h' && !cc.hidden) {
                setDelay(delay + 0.1);
                flash(1, 'Subtitles ' + dLab.textContent);
            } else if (k === 'q') {
                qB.click();
            }
        },
        true,
    );
})();
