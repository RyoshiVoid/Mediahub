/* ---------------- chapter pages, one after another ----------------
     Pages are downloaded in order (from the page you are on to the end, then the ones above) by `par` downloads at a time and kept as compressed blobs.
     A page near the screen jumps the queue. The reader's own observer still decides which pages are decoded (memory), exactly as before.
     Every page that is not there yet keeps its own place in the chapter and shows what it is doing: waiting / contacting the server / "43%" / failed (tap to retry).
     Optional loading screen when the chapter opens ("Loading  0 / 24 pages  [Skip loading]"), and a small pill at the bottom while pages are still coming. */
function seqOK() {
    return cfg().pages === 'seq' && !!(window.fetch && window.Blob && window.URL && URL.createObjectURL && window.AbortController);
}
function kb(n) {
    return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
}
function badge(i, kind, s) {
    // the small drawing inside a page that is not loaded yet
    s = s || {};
    var P = 'Page ' + (i + 1),
        g,
        l1,
        l2 = '',
        col = '#999',
        bg = '#4aa3ff';
    var spin =
        '<circle cx="150" cy="30" r="13" fill="none" stroke="#999" stroke-width="3" stroke-dasharray="22 60"><animateTransform attributeName="transform" type="rotate" from="0 150 30" to="360 150 30" dur="1s" repeatCount="indefinite"/></circle>';
    if (kind === 'fail') {
        col = '#ff6b6b';
        g = '<path d="M138 18l24 24m0-24l-24 24" stroke="#ff6b6b" stroke-width="4" stroke-linecap="round"/>';
        l1 = P + ' could not load';
        l2 = (s.err ? s.err + ' · ' : '') + 'tap to retry';
    } else if (kind === 'wait') {
        g = '<circle cx="150" cy="30" r="5" fill="#999" opacity=".6"/>';
        l1 = P;
        l2 = 'waiting…';
    } else if (!s.hdr) {
        g = spin;
        l1 = P;
        l2 = 'contacting the server…';
    } else if (s.total) {
        var w = Math.round(200 * s.pct);
        g =
            '<rect x="50" y="26" width="200" height="8" rx="4" fill="#777" opacity=".35"/><rect x="50" y="26" width="' +
            w +
            '" height="8" rx="4" fill="' +
            bg +
            '"/>';
        l1 = P + ' · ' + Math.round(s.pct * 100) + '%';
        l2 = kb(s.got) + ' of ' + kb(s.total);
    } else {
        g = spin;
        l1 = P;
        l2 = kb(s.got) + ' loaded';
    }
    var svg =
        '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="110">' +
        g +
        '<text x="150" y="72" font-family="sans-serif" font-size="18" font-weight="700" fill="' +
        col +
        '" text-anchor="middle">' +
        l1 +
        '</text>' +
        '<text x="150" y="94" font-family="sans-serif" font-size="13" fill="' +
        col +
        '" text-anchor="middle">' +
        l2 +
        '</text></svg>';
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
}
function seq(imgs, o) {
    if (!seqOK()) return null;
    o = o || {};
    var par = Math.max(1, Math.min(5, +o.par || 3)),
        n = imgs.length,
        S = [],
        inflight = 0,
        cur = Math.max(0, +o.start || 0),
        near = {},
        stopped = false,
        waiters = {},
        hudT = 0,
        gate = null,
        i;
    for (i = 0; i < n; i++) {
        S.push({ st: 'wait', tries: 0, pct: 0, hold: 0, blob: null, hdr: false, got: 0, total: 0, mk: -1, err: '' });
        imgs[i]._pi = i;
        imgs[i].addEventListener('click', clickFail);
    }
    var hud = document.createElement('div');
    hud.className = 'hub-seqhud';
    hud.hidden = true;
    hud.innerHTML = '<span class="t"></span><span class="bar"><i></i></span><button type="button" hidden>Retry failed</button>';
    document.body.appendChild(hud);
    hud.querySelector('button').onclick = function () {
        retryAll();
    };
    function clickFail(e) {
        var i = e.currentTarget._pi;
        if (S[i] && S[i].st === 'fail') {
            e.preventDefault();
            retry(i);
        }
    }
    function dropBtn(s) {
        if (s.btn) {
            if (s.btn.parentNode) s.btn.parentNode.removeChild(s.btn);
            s.btn = null;
        }
    }
    function mark(i) {
        var im = imgs[i],
            s = S[i];
        im.classList.remove('pg-wait', 'pg-load', 'pg-fail');
        if (s.st === 'ok') {
            im.style.backgroundImage = '';
            dropBtn(s);
            return;
        }
        var k = s.st === 'load' ? 'load' : s.st === 'fail' ? 'fail' : 'wait';
        im.classList.add('pg-' + k);
        if (k === 'fail') {
            if (!s.btn && im.parentNode) {
                var w = document.createElement('div');
                w.className = 'pg-rwrap';
                w.innerHTML = '<button type="button" class="pg-retry">Retry page ' + (i + 1) + '</button>';
                w.firstChild.onclick = function (e) {
                    e.preventDefault();
                    e.stopPropagation();
                    retry(i);
                };
                im.parentNode.insertBefore(w, im.nextSibling);
                s.btn = w;
            }
        } else dropBtn(s);
        if (!im.getAttribute('src')) im.style.backgroundImage = badge(i, k, s);
    }
    function counts() {
        var c = { ok: 0, ld: 0, wt: 0, bad: 0, part: 0 };
        for (var i = 0; i < n; i++) {
            var st = S[i].st;
            if (st === 'ok') c.ok++;
            else if (st === 'load') {
                c.ld++;
                c.part += S[i].pct;
            } else if (st === 'fail') c.bad++;
            else c.wt++;
        }
        return c;
    }
    function paintHud() {
        hudT = 0;
        var c = counts(),
            t = hud.querySelector('.t'),
            btn = hud.querySelector('button');
        hud.classList.toggle('bad', c.bad > 0);
        btn.hidden = c.bad === 0;
        if (c.ok === n) hud.hidden = true;
        else {
            hud.hidden = false;
            hud.querySelector('.bar i').style.width = Math.round(((c.ok + c.part) / n) * 100) + '%';
            t.textContent =
                c.bad && !c.ld && !c.wt
                    ? c.bad + ' of ' + n + ' pages failed'
                    : 'Pages ' + c.ok + ' / ' + n + (c.ld ? ' · loading ' + c.ld : '') + (c.bad ? ' · ' + c.bad + ' failed' : '');
        }
        if (gate) gate.paint(c);
    }
    function hudSoon() {
        if (!hudT) hudT = setTimeout(paintHud, 120);
    }
    function apply(i) {
        var im = imgs[i],
            s = S[i];
        if (s.blob && near[i] && !im.getAttribute('src')) im.src = s.blob;
    }
    function settle(i) {
        var w = waiters[i];
        if (w) {
            delete waiters[i];
            w.forEach(function (f) {
                f();
            });
        }
    }
    function pick() {
        var now = Date.now(),
            b = -1,
            i,
            k;
        for (k in near) {
            i = +k;
            if (S[i] && S[i].st === 'wait' && (b < 0 || i < b)) b = i;
        }
        if (b >= 0) return b;
        for (i = cur; i < n; i++) if (S[i].st === 'wait' && S[i].hold <= now) return i;
        for (i = 0; i < cur; i++) if (S[i].st === 'wait' && S[i].hold <= now) return i; // the pages above the start page: the FIRST page of the chapter first
        return -1;
    }
    function pump() {
        if (stopped) return;
        var g = 0;
        while (inflight < par && g++ < 50) {
            var i = pick();
            if (i < 0) break;
            start(i);
        }
        hudSoon();
    }
    function fail(i, why) {
        var s = S[i];
        s.tries++;
        s.pct = 0;
        s.err = why || '';
        if (s.tries <= 2) {
            s.st = 'wait';
            s.hold = Date.now() + 2500 * s.tries;
            setTimeout(pump, 2600 * s.tries);
        } // two quiet retries, then the page is marked as failed
        else s.st = 'fail';
        mark(i);
        settle(i);
    }
    function start(i) {
        var s = S[i],
            ac = new AbortController(),
            tm = 0;
        s.st = 'load';
        s.pct = 0;
        s.hdr = false;
        s.got = 0;
        s.total = 0;
        s.mk = -1;
        s.ac = ac;
        inflight++;
        mark(i);
        function arm() {
            clearTimeout(tm);
            tm = setTimeout(function () {
                s.stalled = true;
                ac.abort();
            }, 30000);
        } // 30 s without a single byte = failed
        arm();
        fetch(imgs[i].dataset.src, { credentials: 'same-origin', signal: ac.signal })
            .then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                var type = r.headers.get('content-type') || '',
                    total = +r.headers.get('content-length') || 0;
                s.hdr = true;
                s.total = total;
                mark(i);
                hudSoon();
                if (!r.body || !r.body.getReader) return r.blob();
                var rd = r.body.getReader(),
                    chunks = [],
                    got = 0;
                return (function step() {
                    arm();
                    return rd.read().then(function (x) {
                        if (x.done) return new Blob(chunks, { type: type });
                        chunks.push(x.value);
                        got += x.value.length;
                        s.got = got;
                        if (total) s.pct = Math.min(0.99, got / total);
                        var mk = total ? Math.floor(s.pct * 50) : Math.floor(got / 51200); // redraw every 2 % (or every 50 KB when the size is not known)
                        if (mk !== s.mk) {
                            s.mk = mk;
                            mark(i);
                        }
                        hudSoon();
                        return step();
                    });
                })();
            })
            .then(function (b) {
                if (!b || !b.size) throw new Error('empty answer');
                s.blob = URL.createObjectURL(b);
                s.st = 'ok';
                s.pct = 1;
                s.tries = 0;
                mark(i);
                apply(i);
                settle(i);
            })
            .catch(function (e) {
                if (stopped) return;
                if (e && e.name === 'AbortError' && !s.stalled) {
                    s.st = 'wait';
                    s.pct = 0;
                    mark(i);
                    return;
                } // we cancelled it ourselves (a nearer page needed the line)
                var why = s.stalled
                    ? 'no data for 30 s'
                    : e && /^HTTP/.test(e.message)
                      ? e.message
                      : e && e.message === 'empty answer'
                        ? 'empty answer'
                        : 'network error';
                s.stalled = false;
                fail(i, why);
            })
            .then(function () {
                clearTimeout(tm);
                s.ac = null;
                inflight--;
                pump();
            });
    }
    function retry(i) {
        var s = S[i];
        if (!s || s.st === 'ok' || s.st === 'load') return;
        s.st = 'wait';
        s.tries = 0;
        s.hold = 0;
        mark(i);
        pump();
    }
    function retryAll() {
        for (var i = 0; i < n; i++) if (S[i].st === 'fail') retry(i);
    }
    function prio(i) {
        // a page on / next to the screen must not wait behind far-away pages
        if (S[i].st !== 'wait') return;
        S[i].hold = 0;
        if (inflight >= par && Math.abs(i - cur) <= 2) {
            var far = -1,
                fd = 2;
            for (var k = 0; k < n; k++)
                if (S[k].st === 'load' && !near[k] && Math.abs(k - cur) > fd) {
                    far = k;
                    fd = Math.abs(k - cur);
                }
            if (far >= 0 && S[far].ac) S[far].ac.abort();
        }
        pump();
    }
    /* the loading screen shown while a chapter opens */
    function makeGate(go) {
        var el = document.createElement('div');
        el.className = 'hub-gate';
        el.hidden = true;
        el.setAttribute('role', 'status');
        el.innerHTML =
            '<div class="gs"></div><div class="gt">Loading</div><div class="gc"></div><div class="gb"><i></i></div><div class="gx"></div>' +
            '<button type="button" class="gk">Skip loading</button><button type="button" class="gr" hidden>Retry failed</button>' +
            (go.onBack ? '<button type="button" class="gback">Back</button>' : '');
        document.body.appendChild(el);
        var shown = false,
            closed = false,
            delay = setTimeout(
                function () {
                    if (!closed) {
                        el.hidden = false;
                        shown = true;
                        var k = el.querySelector('.gk');
                        if (k && k.focus)
                            try {
                                k.focus({ preventScroll: true });
                            } catch (e) {}
                    }
                },
                go.delay == null ? 250 : go.delay,
            ); // a chapter that is already cached never flashes the screen
        function close() {
            closed = true;
            clearTimeout(delay);
            if (el.parentNode) el.parentNode.removeChild(el);
            gate = null;
        }
        el.querySelector('.gk').onclick = close;
        el.querySelector('.gr').onclick = function () {
            retryAll();
        };
        if (go.onBack)
            el.querySelector('.gback').onclick = function () {
                close();
                go.onBack();
            };
        return {
            close: close,
            isOpen: function () {
                return !closed;
            },
            paint: function (c) {
                if (closed) return;
                if (c.ok === n) return close();
                el.querySelector('.gc').textContent = c.ok + ' / ' + n + ' pages';
                el.querySelector('.gb i').style.width = Math.round(((c.ok + c.part) / n) * 100) + '%';
                var waiting = c.ld + c.wt;
                el.querySelector('.gx').textContent = c.bad
                    ? c.bad + (c.bad === 1 ? ' page' : ' pages') + ' could not load' + (waiting ? ', the rest keeps loading' : '')
                    : '';
                el.querySelector('.gr').hidden = c.bad === 0;
            },
        };
    }
    for (i = 0; i < n; i++) mark(i); // every page starts as "waiting"
    var api = {
        show: function (im) {
            var i = im._pi;
            if (i == null) return;
            near[i] = 1;
            if (S[i].st === 'ok') apply(i);
            else prio(i);
        },
        hide: function (im) {
            if (im._pi != null) delete near[im._pi];
        },
        at: function (i) {
            if (i !== cur) {
                cur = Math.max(0, Math.min(n - 1, i));
                pump();
            }
        },
        when: function (i) {
            return new Promise(function (res) {
                if (!S[i] || S[i].st === 'ok' || S[i].st === 'fail') return res();
                (waiters[i] = waiters[i] || []).push(res);
            });
        },
        gate: function (go) {
            if (gate || stopped) return;
            gate = makeGate(go || {});
            gate.paint(counts());
        },
        gateOpen: function () {
            return !!(gate && gate.isOpen());
        },
        retryAll: retryAll,
        state: function () {
            return S.map(function (s) {
                return s.st;
            });
        },
        stop: function () {
            stopped = true;
            clearTimeout(hudT);
            if (gate) gate.close();
            S.forEach(function (s) {
                dropBtn(s);
                if (s.ac) {
                    try {
                        s.ac.abort();
                    } catch (e) {}
                }
                if (s.blob) {
                    try {
                        URL.revokeObjectURL(s.blob);
                    } catch (e) {}
                    s.blob = null;
                }
            });
            for (var i = 0; i < n; i++) {
                imgs[i].removeEventListener('click', clickFail);
                settle(i);
            }
            if (hud.parentNode) hud.parentNode.removeChild(hud);
        },
    };
    pump();
    return api;
}
