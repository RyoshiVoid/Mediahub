/* Quality (4K / 2K / 1080p / 720p / 480p), "this can't play here: convert it?", and the progress panel ("Converting 37%").
   The work itself is done on the server by the PHP helper Video/tools/mediatool.php; this file only asks for it and shows how far it is (API: lib/convapi.php).
   Runs after app.js, pplus.js and menu.js. */
(function () {
    'use strict';
    var $ = function (s) {
        return document.querySelector(s);
    };
    var Q = (window.PMQ = {
        sel: null,
        data: null,
        job: null,
        poll: 0,
        no: {},
        label: function () {
            return Q.sel ? Q.sel.label : typeof cur !== 'undefined' && cur && cur.web ? 'Converted copy' : 'Original';
        },
    });
    var KIND = { convert: 'Converting', resize: 'Making', enhance: 'Enhancing' };

    function post(a, p) {
        return fetch('api.php?a=' + a, { method: 'POST', body: new URLSearchParams(p || {}), cache: 'no-store' }).then(function (r) {
            return r.json();
        });
    }
    function getj(a, p) {
        return fetch('api.php?' + new URLSearchParams(Object.assign({ a: a }, p || {})), { cache: 'no-store' }).then(function (r) {
            return r.json();
        });
    }
    function el(tag, cls, txt) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (txt != null) e.textContent = txt;
        return e;
    }
    function range(r) {
        return r && r[1] ? 'about ' + mb(r[0]) + ' to ' + mb(r[1]) : '';
    }
    function mins(sec) {
        return sec >= 90 ? Math.round(sec / 60) + ' min' : Math.max(1, Math.round(sec)) + ' s';
    }
    function eta(kind, dur) {
        var x = parseFloat(localStorage.getItem('vconv_x_' + kind));
        return x > 0 && dur > 0
            ? 'about ' + mins(dur / x) + ' on this computer (based on your last one)'
            : 'a few times the length of the video, depending on your computer';
    }

    /* ---- what this video plays now: the chosen copy, else whatever the player would pick ---- */
    var baseSrc = window.srcOf;
    window.srcOf = function (c) {
        return Q.sel && Q.sel.id === c.id ? Q.sel.url : baseSrc(c);
    };
    var baseOpen = window.openPlayer;
    window.openPlayer = function (id) {
        if (Q.sel && Q.sel.id !== id) Q.sel = null;
        if (!Q.job || Q.job.vid !== id) hidePanel();
        /* the message of the previous video never stays */ return baseOpen.apply(this, arguments);
    };
    function playing(url) {
        return !!url && (v.getAttribute('src') || '') === url;
    }
    function choose(url, label) {
        Q.sel = { id: cur.id, url: url, label: label };
        switchSrc(url);
        if (window.VIsland) VIsland.notify('Quality: ' + label);
        if (window.PM) PM.refresh();
        draw();
    }

    /* ---- the panel over the picture ---- */
    function panel() {
        var p = $('#jobp');
        if (p) return p;
        var host = $('#vw') || $('#stage');
        p = el('div', 'jobp');
        p.id = 'jobp';
        p.hidden = true;
        p.innerHTML =
            '<div class="jt"></div><div class="jp"></div><div class="jb"><i></i></div><div class="jl"></div><div class="jl jx"></div><div class="jr"></div>';
        host.appendChild(p);
        return p;
    }
    function show(o) {
        // {title, pct, line, err, buttons: [[label, fn, primary]]}
        var p = panel();
        p.hidden = false;
        p.querySelector('.jt').textContent = o.title || '';
        p.querySelector('.jp').textContent = o.pct == null ? '' : Math.round(o.pct * 100) + '%';
        p.querySelector('.jb').style.display = o.pct == null ? 'none' : '';
        p.querySelector('.jb i').style.width = Math.round((o.pct || 0) * 100) + '%';
        p.querySelector('.jl').textContent = o.line || '';
        p.querySelector('.jx').textContent = o.err || '';
        var r = p.querySelector('.jr');
        r.innerHTML = '';
        (o.buttons || []).forEach(function (b) {
            var x = el('button', b[2] ? 'go' : '', b[0]);
            x.type = 'button';
            x.onclick = b[1];
            r.appendChild(x);
        });
    }
    function hidePanel() {
        var p = $('#jobp');
        if (p) p.hidden = true;
    }

    /* ---- jobs ---- */
    function title(j) {
        return j.kind === 'convert' ? 'Converting' : j.kind === 'enhance' ? 'Enhancing' : 'Making ' + (j.label || 'a new size');
    }
    function paintJob(s) {
        var j = Q.job;
        if (!j) return;
        var line = [];
        if (s.eta) line.push('about ' + mins(s.eta) + ' left');
        if (s.speed) line.push(s.speed + ' speed');
        if (s.message) line.push(s.message);
        show({
            title: title(j),
            pct: s.pct || 0,
            line: line.join(' · ') || 'Starting…',
            buttons: [
                ['Hide', hidePanel],
                ['Cancel', cancelJob],
            ],
        });
        drawProgress(s.pct || 0);
        Q.last = s;
        if (window.VIsland)
            VIsland.job('conv', title(j), { pct: Math.round((s.pct || 0) * 100), sub: s.eta ? 'about ' + mins(s.eta) + ' left' : '' }); // the slim capsule at the top: still there after "Hide", on every page
    }
    function endJob(finishedText) {
        // the job is over: capsule and the note for the other pages
        try {
            localStorage.removeItem('hub_conv_job');
        } catch (e) {}
        if (window.VIsland) {
            if (finishedText) VIsland.jobDone('conv', finishedText);
            else VIsland.jobClear('conv');
        }
    }
    addEventListener('hub:job', function (e) {
        // a click on the capsule: show the progress again
        if (!e.detail || e.detail.id !== 'conv') return;
        if (!Q.job) {
            var last = 0;
            try {
                last = +localStorage.getItem('hub_conv_done') || 0;
            } catch (x) {}
            if (last && typeof openPlayer === 'function') openPlayer(last, 'push');
            return;
        } // finished: go to that video
        if (typeof cur !== 'undefined' && cur && !$('#player').hidden) {
            var p = $('#jobp');
            if (p) p.hidden = false;
            if (Q.last) paintJob(Q.last);
        } else if (typeof openPlayer === 'function') openPlayer(Q.job.vid, 'push');
    });
    function drawProgress(p) {
        var w = $('#qualbox .qwork');
        if (w) {
            w.querySelector('i').style.width = Math.round(p * 100) + '%';
            w.querySelector('b').textContent = title(Q.job) + ' ' + Math.round(p * 100) + '%';
        }
    }
    function fail(msg) {
        Q.job = null;
        clearTimeout(Q.poll);
        endJob();
        if (window.VIsland) VIsland.notify('Conversion failed: ' + msg, { kind: 'warn' });
        show({ title: 'It did not work', err: msg, buttons: [['Close', hidePanel, true]] });
        draw();
    }
    function cancelJob() {
        if (Q.job && Q.job.id) post('jobcancel', { job: Q.job.id });
        show({ title: 'Stopping…', buttons: [] });
    }
    function track(job, kind, label) {
        Q.job = { id: job, kind: kind, label: label, vid: cur.id };
        try {
            localStorage.setItem('hub_conv_job', JSON.stringify({ id: job, title: title(Q.job), vid: Q.job.vid }));
        } catch (e) {}
        clearTimeout(Q.poll);
        poll();
    }
    function poll() {
        clearTimeout(Q.poll);
        var j = Q.job;
        if (!j) return;
        getj('jobstatus', { job: j.id })
            .then(function (s) {
                if (Q.job !== j) return;
                if (s.state === 'done') return done(j, s);
                if (s.state === 'error') return fail(s.message || 'The conversion failed.');
                if (s.state === 'cancelled') {
                    Q.job = null;
                    endJob();
                    hidePanel();
                    toast('Stopped');
                    return draw();
                }
                paintJob(s);
                Q.poll = setTimeout(poll, 1500);
            })
            .catch(function () {
                Q.poll = setTimeout(poll, 4000);
            });
    }
    function done(j, s) {
        try {
            localStorage.setItem('hub_conv_done', String(j.vid));
        } catch (e) {}
        Q.job = null;
        endJob(
            j.kind === 'convert'
                ? 'Conversion finished'
                : j.kind === 'enhance'
                  ? 'Enhanced version ready'
                  : (j.label || 'New size') + ' is ready',
        );
        var x = parseFloat(s.speed);
        if (x > 0)
            try {
                localStorage.setItem('vconv_x_' + j.kind, String(x));
            } catch (e) {}
        fetch('api.php?a=video&id=' + j.vid, { cache: 'no-store' })
            .then(function (r) {
                return r.json();
            })
            .then(function (d) {
                hidePanel();
                if (!d || !d.video || typeof cur === 'undefined' || !cur || cur.id !== j.vid) return;
                Object.assign(cur, d.video);
                if (V[cur.id] && V[cur.id] !== cur) Object.assign(V[cur.id], d.video);
                $('#warn').textContent = cantPlay(cur) ? $('#warn').textContent : '';
                if (j.kind === 'convert') {
                    Q.sel = null;
                    switchSrc(srcOf(cur));
                    toast('Converted: playing the copy that works here');
                    try {
                        var p = v.play();
                        if (p && p.catch) p.catch(function () {});
                    } catch (e) {}
                } else if (j.kind === 'resize') {
                    var m = (cur.vars || []).filter(function (x) {
                        return x.label === j.label;
                    })[0];
                    if (m) choose(m.url, m.label);
                    toast(j.label + ' is ready');
                } else toast('Enhanced version is ready. Pick it under Quality to compare it with the original');
                if (window.PM) PM.refresh();
                draw();
            })
            .catch(function () {
                hidePanel();
                draw();
            });
    }
    function start(kind, p) {
        show({ title: 'Starting…', pct: null, line: '' });
        post(kind, Object.assign({ id: cur.id }, p || {}))
            .then(function (d) {
                if (d.error) return fail(d.error);
                if (d.ready) {
                    hidePanel();
                    return done({ kind: kind, vid: cur.id, label: p && p.h ? labelOf(+p.h) : '' }, {});
                }
                if (d.busy) return enqueue(kind, p);
                track(d.job, kind, d.label || (p && p.h ? labelOf(+p.h) : ''));
            })
            .catch(function () {
                fail('Could not reach the server.');
            });
    }
    function labelOf(h) {
        return h >= 2160 ? '4K' : h >= 1440 ? '2K' : h + 'p';
    }
    // jobs wait in a line (kept in this browser) and start one after another while a video page is open
    function line() {
        try {
            return JSON.parse(localStorage.getItem('hub_conv_queue') || '[]');
        } catch (e) {
            return [];
        }
    }
    function saveLine(q) {
        try {
            localStorage.setItem('hub_conv_queue', JSON.stringify(q));
        } catch (e) {}
    }
    function enqueue(kind, p) {
        var q = line(),
            item = { vid: cur.id, kind: kind, p: p || {} };
        if (
            !q.some(function (x) {
                return x.vid === item.vid && x.kind === kind && x.p.h === item.p.h;
            })
        )
            q.push(item);
        saveLine(q);
        hidePanel();
        toast('Added to the line (' + q.length + ' waiting). It starts by itself.');
    }
    var pumping = false;
    function pump() {
        var q = line();
        if (pumping || Q.job || !q.length) return;
        var it = q[0];
        pumping = true;
        post(it.kind, Object.assign({ id: it.vid }, it.p))
            .then(function (d) {
                if (d.busy) return;
                saveLine(line().slice(1));
                if (d.job) {
                    Q.job = { id: d.job, kind: it.kind, label: d.label || (it.p.h ? labelOf(+it.p.h) : ''), vid: it.vid };
                    try {
                        localStorage.setItem('hub_conv_job', JSON.stringify({ id: d.job, title: title(Q.job), vid: it.vid }));
                    } catch (e) {}
                    poll();
                } else if (d.error && window.VIsland) VIsland.notify('Conversion failed: ' + d.error, { kind: 'warn' });
            })
            .catch(function () {})
            .then(function () {
                pumping = false;
            });
    }
    setInterval(pump, 4000);

    /* ---- the "can't play here" offer ---- */
    function offer() {
        if (!cur || Q.no[cur.id] || Q.job) return;
        var vid = cur.id;
        getj('variants', { id: vid })
            .then(function (d) {
                if (!cur || cur.id !== vid || !cantPlay(cur)) return;
                var why = typeof whyNot === 'function' ? whyNot(cur) : 'This device cannot play this video';
                if (!d.tool)
                    return show({
                        title: 'This video cannot play here',
                        line: why + '. The conversion tool is missing (see Video/tools/README.txt), so it cannot be fixed from here.',
                        buttons: [['Close', hidePanel, true]],
                    });
                show({
                    title: 'This video cannot play on this device',
                    line:
                        why +
                        '. Make a copy that does? It is made once on the server and kept (' +
                        range(d.web.est) +
                        ', ' +
                        eta('convert', d.video.dur) +
                        ').',
                    buttons: [
                        [
                            'Convert',
                            function () {
                                start('convert');
                            },
                            true,
                        ],
                        [
                            'Not now',
                            function () {
                                Q.no[vid] = 1;
                                hidePanel();
                            },
                        ],
                    ],
                });
            })
            .catch(function () {});
    }
    window.convAfterOpen = function () {
        if (!cur) return;
        Q.data = null;
        if (window.PM) PM.refresh();
        getj('variants', { id: cur.id })
            .then(function (d) {
                // a job that was started earlier (page reload, another tab) goes on showing its progress
                var act =
                    (d.items || []).filter(function (i) {
                        return i.job;
                    })[0] ||
                    (d.web && d.web.job ? { job: d.web.job, label: '' } : null) ||
                    (d.enhanced && d.enhanced.job ? { job: d.enhanced.job } : null);
                if (act && !Q.job && cur && cur.id === d.video.id) {
                    var kind = d.web && d.web.job === act.job ? 'convert' : d.enhanced && d.enhanced.job === act.job ? 'enhance' : 'resize';
                    track(act.job, kind, act.label || '');
                }
            })
            .catch(function () {});
    };
    v.addEventListener('error', function () {
        // the heuristic said "fine" but the device could not decode it after all
        var c = v.error && v.error.code;
        if (cur && !cur.web && (c === 3 || c === 4) && !Q.no[cur.id] && !Q.job) offer2();
    });
    v.addEventListener('playing', function () {
        if (!Q.job && !Q.waiting && v.videoWidth > 0) hidePanel();
    }); // it plays: nothing to offer
    function offer2() {
        var vid = cur.id;
        getj('variants', { id: vid }).then(function (d) {
            if (!cur || cur.id !== vid || !d.tool || !v.error) return;
            show({
                title: 'This device could not play it',
                line: 'Make a copy that plays here? (' + range(d.web.est) + ', ' + eta('convert', d.video.dur) + ')',
                buttons: [
                    [
                        'Convert',
                        function () {
                            start('convert');
                        },
                        true,
                    ],
                    [
                        'Not now',
                        function () {
                            Q.no[vid] = 1;
                            hidePanel();
                        },
                    ],
                ],
            });
        });
    }

    /* ---- the Quality page ---- */
    function row(title, sub, state, fn, on, off) {
        var b = el('button', 'qrow' + (on ? ' on' : ''));
        b.type = 'button';
        b.appendChild(el('b', '', title));
        b.appendChild(el('small', '', sub));
        if (state) b.appendChild(el('i', 'qs', state));
        if (off) b.disabled = true;
        else b.onclick = fn;
        return b;
    }
    function ask(box, text, goLabel, go) {
        var a = el('div', 'qask');
        a.appendChild(el('div', '', text));
        var r = el('div', 'row'),
            g = el('button', 'pbtn', goLabel),
            c = el('button', 'pbtn', 'Cancel');
        g.type = c.type = 'button';
        g.onclick = go;
        c.onclick = draw;
        r.appendChild(g);
        r.appendChild(c);
        a.appendChild(r);
        var old = box.querySelector('.qask');
        if (old) old.remove();
        box.insertBefore(a, box.querySelector('.qnote'));
    }
    function draw() {
        if (Q.data) paint(Q.data);
    }
    function paint(d) {
        var box = $('#qualbox');
        if (!box) return;
        box.innerHTML = '';
        var ql = el('div', 'ql'),
            vd = d.video;
        ql.appendChild(
            row(
                'Original',
                vd.w + '×' + vd.h + ' · ' + mb(vd.size),
                playing(cur.orig) ? 'Playing' : 'Play',
                function () {
                    choose(cur.orig, 'Original');
                },
                playing(cur.orig),
            ),
        );
        if (cur.web)
            ql.appendChild(
                row(
                    'Converted',
                    'made so it plays on this device · ' + mb(d.web.size),
                    playing(cur.play) ? 'Playing' : 'Play',
                    function () {
                        choose(cur.play, 'Converted copy');
                    },
                    playing(cur.play),
                ),
            );
        if (cur.enh)
            ql.appendChild(
                row(
                    'Enhanced',
                    'low-bitrate fix · ' + mb(cur.enh.size) + ' · compare it with the original',
                    playing(cur.enh.url) ? 'Playing' : 'Play',
                    function () {
                        choose(cur.enh.url, 'Enhanced');
                    },
                    playing(cur.enh.url),
                ),
            );
        ql.appendChild(el('hr'));
        d.items.forEach(function (it) {
            if (it.same) return ql.appendChild(row(it.label, 'this is the size of the original', '', null, false, true));
            var mine = (cur.vars || []).filter(function (x) {
                return x.h === it.h;
            })[0];
            if (mine)
                return ql.appendChild(
                    row(
                        it.label,
                        'ready · ' + mb(mine.size),
                        playing(mine.url) ? 'Playing' : 'Play',
                        function () {
                            choose(mine.url, mine.label);
                        },
                        playing(mine.url),
                    ),
                );
            if (it.job || (Q.job && Q.job.vid === cur.id && Q.job.label === it.label))
                return ql.appendChild(
                    row(it.label, 'being made…', Math.round((it.pct || 0) * 100) + '%', function () {
                        if (Q.job) paintJob({ pct: it.pct });
                    }),
                );
            ql.appendChild(
                row(it.label, (it.up ? 'bigger than the original · ' : 'smaller · ') + range(it.est), 'Make', function () {
                    ask(
                        box,
                        (it.up
                            ? 'Upscaling can make the picture cleaner and sharper but it cannot add detail that is not in the file. '
                            : '') +
                            'Make ' +
                            it.label +
                            '? ' +
                            range(it.est) +
                            ', ' +
                            eta('resize', vd.dur) +
                            '. It is saved next to the original and named after its size.' +
                            (d.free && it.est[1] * 1.15 > d.free ? ' WARNING: this may not fit on the disk.' : ''),
                        'Make ' + it.label,
                        function () {
                            start('resize', { h: it.h });
                        },
                    );
                }),
            );
        });
        box.appendChild(ql);
        if (Q.job && Q.job.vid === cur.id) {
            var w = el('div', 'qwork');
            w.appendChild(el('b', '', title(Q.job)));
            var bar = el('div', 'qbar');
            bar.appendChild(el('i'));
            w.appendChild(bar);
            var s = el('button', 'pbtn', 'Show');
            s.type = 'button';
            s.onclick = function () {
                paintJob({ pct: 0 });
            };
            var c = el('button', 'pbtn', 'Cancel');
            c.type = 'button';
            c.onclick = cancelJob;
            w.appendChild(s);
            w.appendChild(c);
            box.appendChild(w);
        }
        if (d.low) {
            var e = d.enhanced;
            box.appendChild(
                el(
                    'div',
                    'qnote',
                    'This video looks starved of bitrate (' +
                        vd.w +
                        '×' +
                        vd.h +
                        ' but stored with very few bits), so it looks softer or blockier than it should. A fix cleans up the blocks and banding; it cannot bring back detail that was never saved.',
                ),
            );
            if (!e.ready && !e.job && d.tool) {
                var eb = el('button', 'pbtn', 'Make an enhanced copy');
                eb.type = 'button';
                eb.onclick = function () {
                    ask(
                        box,
                        'Make an enhanced copy? ' +
                            range(e.est) +
                            ', ' +
                            eta('enhance', vd.dur) +
                            '. The original is not touched: the copy goes to storage/web and you compare the two here.',
                        'Make it',
                        function () {
                            start('enhance');
                        },
                    );
                };
                var wrap = el('div', 'psr');
                wrap.appendChild(eb);
                box.appendChild(wrap);
            }
        }
        if (!d.tool)
            box.appendChild(
                el(
                    'div',
                    'qnote',
                    'The conversion helper (Video/tools/mediatool.php or the PHP command line program) is missing, so new sizes cannot be made. See Video/tools/README.txt.',
                ),
            );
        box.appendChild(
            el(
                'div',
                'qnote',
                'Free space on the disk: ' +
                    mb(d.free || 0) +
                    '. Delete converted or resized copies any time in Settings > Video & Manga > Conversion.',
            ),
        );
    }
    function render() {
        var box = $('#qualbox');
        if (!box || !cur) return;
        if (!Q.data) {
            box.innerHTML = '';
            box.appendChild(el('div', 'qnote', 'Loading…'));
        }
        var vid = cur.id;
        getj('variants', { id: vid })
            .then(function (d) {
                if (!cur || cur.id !== vid) return;
                Q.data = d;
                paint(d);
                if (window.PM) PM.refresh();
            })
            .catch(function () {
                var b = $('#qualbox');
                if (b) b.textContent = 'Could not load the sizes.';
            });
    }
    if (window.PM)
        PM.onopen.quality = function () {
            Q.data = null;
            render();
        };
})();
