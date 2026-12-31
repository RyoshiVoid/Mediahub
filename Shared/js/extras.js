// Settings in a window over any page, swipe to close, cover zoom, favourite pop, counting numbers.
(function () {
    var H = window.Hub,
        R = document.documentElement;
    if (!H) return;
    function still() {
        return R.classList.contains('nofx') || R.classList.contains('m-still') || !Element.prototype.animate;
    }
    function ms(n) {
        return n * ({ fast: 0.7, relaxed: 1.5 }[R.dataset.mspeed] || 1);
    }
    var EASE = 'cubic-bezier(.22,1,.36,1)';

    /* ---------- settings window ---------- */
    var box = null,
        pushed = false;
    var inside = R.classList.contains('embed'),
        onPage = /settings\.php$/.test(location.pathname);
    function open(hash) {
        if (box) return;
        if (H.closeMenu) H.closeMenu();
        box = document.createElement('div');
        box.id = 'm-set';
        box.innerHTML =
            '<div class="m-sheet" role="dialog" aria-modal="true" aria-label="Settings"><div class="m-shead"><i class="m-grab"></i><b>Settings</b><button type="button" aria-label="Close settings">&#10005;</button></div><iframe title="Settings"></iframe></div>';
        box.querySelector('iframe').src = H.base + 'settings.php?embed=1' + (hash || '');
        box.addEventListener('click', function (e) {
            if (e.target === box || e.target.closest('.m-shead button')) close();
        });
        swipe(box.querySelector('.m-shead'), box.querySelector('.m-sheet'), 'y', true, close);
        document.body.appendChild(box);
        R.classList.add('m-setting');
        if (!still()) {
            box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' });
            box.querySelector('.m-sheet').animate(
                [
                    { scale: 0.94, translate: '0 14px' },
                    { scale: 1, translate: '0 0' },
                ],
                { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' },
            );
        }
        history.pushState(Object.assign({}, history.state, { mset: 1 }), '');
        pushed = true;
    }
    function close(fromHistory) {
        if (!box) return;
        var b = box;
        box = null;
        R.classList.remove('m-setting');
        if (pushed && fromHistory !== true) {
            pushed = 'leaving';
            history.back();
        } else pushed = false;
        if (still()) return b.remove();
        b.querySelector('.m-sheet').animate([{ scale: 1 }, { scale: 0.94 }], { duration: 280, easing: 'ease-in', fill: 'forwards' });
        b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, easing: 'ease-out', fill: 'forwards' }).onfinish = function () {
            b.remove();
        };
    }
    if (!inside && !onPage) {
        window.HubSettings = { open: open, close: close };
        addEventListener(
            'click',
            function (e) {
                var a = e.target.closest && e.target.closest('a[href]');
                if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button || !/settings\.php$/.test(a.pathname)) return;
                e.preventDefault();
                e.stopPropagation();
                open(a.hash);
            },
            true,
        );
        addEventListener(
            'popstate',
            function (e) {
                if (pushed === 'leaving') {
                    pushed = false;
                    e.stopImmediatePropagation();
                } else if (box) {
                    e.stopImmediatePropagation();
                    close(true);
                }
            },
            true,
        );
        addEventListener(
            'keydown',
            function (e) {
                if (box && e.key === 'Escape') close();
            },
            true,
        );
    }
    if (inside) {
        // links to other pages leave the window
        addEventListener(
            'click',
            function (e) {
                var a = e.target.closest && e.target.closest('a[href]');
                if (a && !/settings\.php$/.test(a.pathname) && a.origin === location.origin) {
                    e.preventDefault();
                    e.stopPropagation();
                    parent.location.href = a.href;
                }
            },
            true,
        );
        addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && parent.HubSettings) parent.HubSettings.close();
        });
    }

    /* ---------- swipe to close ---------- */
    // handle: where the finger starts; el: what moves; axis 'x' or 'y'; both: either direction counts
    function swipe(handle, el, axis, both, done) {
        var from = null,
            d = 0,
            lock = 0;
        function reset() {
            from = null;
            d = 0;
            lock = 0;
            el.style.translate = '';
        }
        function start(e) {
            if (!e.touches || e.touches.length !== 1) {
                reset();
                return;
            }
            from = e.touches[0];
            d = 0;
            lock = 0;
            el.style.translate = '';
        }
        handle.addEventListener('touchstart', start, { passive: true });
        handle.addEventListener(
            'touchmove',
            function (e) {
                if (!from) return;
                if (e.touches.length !== 1) {
                    reset();
                    return;
                }
                var t = e.touches[0],
                    dx = t.clientX - from.clientX,
                    dy = t.clientY - from.clientY;
                if (!lock) {
                    var main = Math.abs(axis === 'x' ? dx : dy),
                        cross = Math.abs(axis === 'x' ? dy : dx);
                    if (Math.max(main, cross) < 12) return; // a tap or a tiny drift: do not move anything yet
                    if (main < cross * 1.25) {
                        lock = -1;
                        return;
                    } // mostly the other way: leave it to scrolling
                    if (axis === 'x' ? dx < 0 : dy < 0) {
                        if (!both) {
                            lock = -1;
                            return;
                        }
                    }
                    lock = 1;
                }
                if (lock !== 1) return;
                d = axis === 'x' ? dx : dy;
                if (!both && d < 0) d = 0;
                el.style.translate = axis === 'x' ? d + 'px 0' : '0 ' + d + 'px';
            },
            { passive: true },
        );
        function end() {
            if (!from) return;
            var was = lock === 1,
                dir = d,
                go = was && Math.abs(dir) > 90,
                tr = el.style.translate;
            reset();
            if (!was) return;
            if (!still())
                el.animate(
                    [
                        { translate: tr || '0 0' },
                        {
                            translate: go
                                ? axis === 'x'
                                    ? dir < 0
                                        ? '-100% 0'
                                        : '100% 0'
                                    : '0 ' + (dir < 0 ? '-' : '') + '100%'
                                : '0 0',
                        },
                    ],
                    { duration: ms(180), easing: EASE },
                );
            if (go)
                setTimeout(
                    function () {
                        el.style.translate = '';
                        done();
                    },
                    still() ? 0 : ms(150),
                );
        }
        function cancel() {
            if (from) reset();
        }
        handle.addEventListener('touchend', end);
        handle.addEventListener('touchcancel', cancel);
        return start;
    }
    // the menu goes out to the right, dialogs go down (only when they are not scrolled)
    var wired = new WeakSet();
    addEventListener(
        'touchstart',
        function (e) {
            if (!e.target.closest) return;
            var dr = e.target.closest('.hdrawer'),
                mb = e.target.closest('.mbox');
            if (dr && !wired.has(dr)) {
                wired.add(dr);
                swipe(dr, dr, 'x', false, function () {
                    H.closeMenu();
                })(e);
            }
            if (mb && !wired.has(mb) && mb.scrollTop <= 0 && !e.target.closest('input,textarea,select,[type=range]')) {
                wired.add(mb);
                swipe(mb.firstElementChild || mb, mb, 'y', false, function () {
                    var x =
                        mb.querySelector('[data-close],.mclose,.x,.hd-x') ||
                        Array.prototype.filter.call(mb.querySelectorAll('button'), function (b) {
                            return /^(cancel|close|done|✕|×)$/i.test(b.textContent.trim());
                        })[0];
                    if (x) x.click();
                    else if (mb.parentNode) mb.parentNode.click();
                })(e);
            }
        },
        { passive: true, capture: true },
    );

    /* ---------- favourite / bookmark pop ---------- */
    addEventListener(
        'click',
        function (e) {
            if (still() || R.dataset.mpop === 'off' || !e.target.closest) return;
            var b = e.target.closest('.cfav,#favo,#favp,#mfav,#rmark,#efav,#abmark');
            if (!b) return;
            var big = R.dataset.mpop === 'burst';
            b.animate([{ scale: 1 }, { scale: big ? 1.6 : 1.3, offset: 0.4 }, { scale: 0.92, offset: 0.7 }, { scale: 1 }], {
                duration: ms(380),
                easing: 'ease-out',
            });
            if (big)
                b.animate([{ boxShadow: '0 0 0 0 var(--claude-accent)' }, { boxShadow: '0 0 0 16px transparent' }], {
                    duration: ms(450),
                    easing: 'ease-out',
                });
        },
        true,
    );

    /* ---------- hub numbers count up, chart bars rise ---------- */
    var seen = new WeakSet();
    function count() {
        if (still() || R.dataset.mcount === 'off') return;
        document.querySelectorAll('.dstat b').forEach(function (b) {
            if (seen.has(b)) return;
            seen.add(b);
            var m = /^(\D{0,2})([\d,]+(?:\.\d+)?)(.*)$/.exec(b.textContent);
            if (!m) return;
            var end = parseFloat(m[2].replace(/,/g, '')),
                dec = (m[2].split('.')[1] || '').length,
                final = b.textContent,
                t0 = null;
            requestAnimationFrame(function step(t) {
                if (t0 === null) t0 = t;
                var p = Math.min(1, (t - t0) / ms(800)),
                    v = end * (1 - Math.pow(1 - p, 3));
                b.textContent =
                    p < 1 ? m[1] + v.toLocaleString(undefined, { minimumFractionDigits: dec, maximumFractionDigits: dec }) + m[3] : final;
                if (p < 1) requestAnimationFrame(step);
            });
        });
        document.querySelectorAll('.dbar,.dsplit i').forEach(function (b, i) {
            if (seen.has(b)) return;
            seen.add(b);
            var wide = b.tagName === 'I';
            b.style.transformOrigin = wide ? 'left' : 'bottom';
            b.animate([{ transform: wide ? 'scaleX(0)' : 'scaleY(0)' }, { transform: 'none' }], {
                duration: ms(600),
                delay: (i % 16) * 30,
                easing: EASE,
                fill: 'backwards',
            });
        });
    }
    var main = document.querySelector('.hubmain');
    if (main) {
        new MutationObserver(count).observe(main, { childList: true, subtree: true });
        count();
    }
})();
