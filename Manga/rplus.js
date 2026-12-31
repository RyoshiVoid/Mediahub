/* Reader extras (loaded after script.js; DOM-only, script.js is untouched).  See CHANGES_READER_V2.md.
   Reading mode: SINGLE = the normal scrolling reader (one page per row)   DOUBLE = two pages side by side, still the same scrolling reader.
   Direction (Double only): left-to-right or right-to-left (manga: the first page of a pair is on the right).
   Brightness + sepia filter (key N = night preset).  No extra bars, no overlay: everything scrolls, the old controls keep working. */
(function () {
    'use strict';
    var D = document,
        reader = D.getElementById('reader'),
        canvas = D.getElementById('mangaCanvas'),
        rset = D.getElementById('rsettings');
    if (!canvas) return;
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
    var say = function (m) {
        var t = D.getElementById('toast');
        if (!t) return;
        t.textContent = m;
        t.hidden = false;
        clearTimeout(say._t);
        say._t = setTimeout(function () {
            t.hidden = true;
        }, 2200);
    };
    /* old versions saved "scroll" / paged "single": both mean the normal reader now; only "double" is kept */
    var S = {
        mode: ls('mp_mode', 'single') === 'double' ? 'double' : 'single',
        dir: ls('mp_dir', 'ltr') === 'rtl' ? 'rtl' : 'ltr',
        br: +ls('mp_br', 100),
        se: +ls('mp_se', 0),
        cover: ls('mp_cover', '1') !== '0',
    };
    try {
        localStorage.removeItem('mp_inv');
        localStorage.removeItem('mp_fit');
        localStorage.removeItem('mp_secs');
    } catch (e) {}

    function paintFilter() {
        var f = (S.br !== 100 ? 'brightness(' + S.br / 100 + ') ' : '') + (S.se ? 'sepia(' + S.se / 100 + ')' : '');
        D.documentElement.style.setProperty('--mf', f.trim() || 'none');
    }
    var pages = function () {
        return [].slice.call(canvas.querySelectorAll('img.manga-page'));
    };
    function topPage() {
        var P = pages();
        for (var i = 0; i < P.length; i++) {
            var r = P[i].getBoundingClientRect();
            if (r.height > 0 && r.bottom > 80) return P[i];
        }
        return null;
    }
    function paintLayout(keep) {
        var anchor = keep ? topPage() : null;
        canvas.classList.toggle('mp-double', S.mode === 'double');
        canvas.classList.toggle('mp-rtl', S.mode === 'double' && S.dir === 'rtl');
        canvas.classList.toggle('mp-cover', S.cover);
        arrange();
        panelPaint();
        if (anchor)
            requestAnimationFrame(function () {
                try {
                    anchor.scrollIntoView({ block: 'start' });
                } catch (e) {}
            }); // stay on the same page when the layout changes
    }
    /* landscape pages (double spreads, covers) take the whole row */
    function mark(im) {
        if (im.naturalWidth && im.naturalHeight) im.classList.toggle('mp-wide', im.naturalWidth > im.naturalHeight * 1.1);
        arrange();
    }
    /* a page left alone on its row (before a wide page, or the last one) is centred instead of hanging on one side */
    function arrange() {
        var P = pages(),
            n = 0,
            prev = null; // n = pages already in the current row
        P.forEach(function (im, i) {
            im.classList.remove('mp-solo');
            var span = im.classList.contains('mp-wide') || (S.cover && i === 0);
            if (span) {
                if (n === 1 && prev) prev.classList.add('mp-solo');
                n = 0;
                prev = null;
            } else if (n === 0) {
                n = 1;
                prev = im;
            } else {
                n = 0;
                prev = null;
            }
        });
        if (n === 1 && prev) prev.classList.add('mp-solo');
    }
    canvas.addEventListener(
        'load',
        function (e) {
            if (e.target && e.target.classList && e.target.classList.contains('manga-page')) mark(e.target);
        },
        true,
    );
    new MutationObserver(function () {
        pages().forEach(mark);
    }).observe(canvas, { childList: true });

    function setMode(m) {
        S.mode = m === 'double' ? 'double' : 'single';
        lw('mp_mode', S.mode);
        paintLayout(true);
    }
    function setCover(on) {
        S.cover = !!on;
        lw('mp_cover', on ? 1 : 0);
        paintLayout(true);
    }
    function setDir(d) {
        S.dir = d;
        lw('mp_dir', d);
        paintLayout(false);
        say(
            S.mode === 'double'
                ? d === 'rtl'
                    ? 'Right to left: the first page of a pair is on the right'
                    : 'Left to right: the first page of a pair is on the left'
                : 'Direction only applies to Double page',
        );
    }

    D.addEventListener(
        'keydown',
        function (e) {
            if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !reader || reader.hidden) return;
            var t = e.target;
            if (t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable)) return;
            if (D.querySelector('.hmodal:not([hidden]), .bp:not([hidden]), .hubmenu:not([hidden]), .bconfirm:not([hidden])')) return;
            var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
            if (k === 'm') {
                e.preventDefault();
                setMode(S.mode === 'double' ? 'single' : 'double');
                say(S.mode === 'double' ? 'Double page' : 'Single page');
            } else if (k === 'r' && S.mode === 'double') {
                e.preventDefault();
                setDir(S.dir === 'rtl' ? 'ltr' : 'rtl');
            } else if (k === 'n' && !e.shiftKey) {
                e.preventDefault();
                var night = S.br === 80 && S.se === 35;
                S.br = night ? 100 : 80;
                S.se = night ? 0 : 35;
                lw('mp_br', S.br);
                lw('mp_se', S.se);
                paintFilter();
                panelPaint();
                say(night ? 'Night filter off' : 'Night filter on');
            }
        },
        true,
    );

    /* ---------- the reader settings panel (the gear) ---------- */
    var painters = [];
    function panelPaint() {
        painters.forEach(function (f) {
            f();
        });
    }
    if (rset) {
        var wrap = el('div', 'mpx');
        var mkSeg = function (label, opts, get, set) {
            var r = el('div', 'srow');
            r.appendChild(el('label', '', label));
            var s = el('div', 'mpseg');
            opts.forEach(function (o) {
                var b = el('button', '', o[1]);
                b.type = 'button';
                b.onclick = function () {
                    set(o[0]);
                };
                s.appendChild(b);
            });
            r.appendChild(s);
            painters.push(function () {
                [].forEach.call(s.children, function (b, i) {
                    b.classList.toggle('on', opts[i][0] === get());
                });
            });
            wrap.appendChild(r);
            return r;
        };
        var mkRange = function (label, min, max, step, get, set, fmt) {
            var r = el('div', 'srow');
            r.appendChild(el('label', '', label));
            var i = el('input');
            i.type = 'range';
            i.min = min;
            i.max = max;
            i.step = step;
            var o = el('em', 'mpo');
            i.oninput = function () {
                set(+i.value);
                o.textContent = fmt(+i.value);
            };
            r.appendChild(i);
            r.appendChild(o);
            painters.push(function () {
                i.value = get();
                o.textContent = fmt(get());
            });
            wrap.appendChild(r);
        };
        mkSeg(
            'Reading mode',
            [
                ['single', 'Single'],
                ['double', 'Double'],
            ],
            function () {
                return S.mode;
            },
            setMode,
        );
        var cv = mkSeg(
            'First page alone (Double)',
            [
                [true, 'Yes'],
                [false, 'No'],
            ],
            function () {
                return S.cover;
            },
            setCover,
        );
        var dr = mkSeg(
            'Direction (Double)',
            [
                ['ltr', 'Left → right'],
                ['rtl', 'Right → left'],
            ],
            function () {
                return S.dir;
            },
            setDir,
        );
        painters.push(function () {
            dr.style.opacity = cv.style.opacity = S.mode === 'double' ? '' : '.45';
        });
        mkRange(
            'Brightness',
            40,
            130,
            5,
            function () {
                return S.br;
            },
            function (x) {
                S.br = x;
                lw('mp_br', x);
                paintFilter();
            },
            function (x) {
                return x + '%';
            },
        );
        mkRange(
            'Sepia',
            0,
            100,
            5,
            function () {
                return S.se;
            },
            function (x) {
                S.se = x;
                lw('mp_se', x);
                paintFilter();
            },
            function (x) {
                return x + '%';
            },
        );
        wrap.appendChild(
            el(
                'p',
                'hint',
                'Single = one page per row (the normal reader). Double = two pages side by side like an open book (the first page alone if you like, wide pages always alone); the zoom is the width of one page. Both scroll. Keys: M mode · R direction · N night filter.',
            ),
        );
        rset.appendChild(wrap);
    }
    paintFilter();
    paintLayout(false);
})();
