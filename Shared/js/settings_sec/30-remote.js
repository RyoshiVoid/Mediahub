panes.push({
    id: 'remote',
    icon: 'upload',
    title: 'Data saver',
    sub: 'Your own choice (it is saved with your account): the server sends YOU smaller pictures on a slow connection: manga pages, covers and video thumbnails. Your original files are never changed.',
    build: function () {
        var box = el('div', { class: 'panel' }),
            rem = null,
            cs = { files: 0, bytes: 0, max: 0, stats: { n: 0, orig: 0, out: 0, since: 0 } };
        function mb(b) {
            return b >= 1073741824
                ? (b / 1073741824).toFixed(2) + ' GB'
                : b >= 1048576
                  ? Math.round(b / 1048576) + ' MB'
                  : Math.max(0, Math.round(b / 1024)) + ' KB';
        }
        function put(o) {
            return post(Object.assign({ a: 'remote' }, o)).then(function (d) {
                say(d.error || 'Saved');
                if (d.remote) {
                    rem = d.remote;
                    draw();
                    stat();
                }
                return d;
            });
        }
        function stat() {
            fetch(API + '?a=remote_stat', { cache: 'no-store', credentials: 'same-origin' })
                .then(function (r) {
                    return r.json();
                })
                .then(function (d) {
                    if (d && d.stats) {
                        cs = d;
                        draw();
                    }
                })
                .catch(function () {});
        }
        function slider(min, max, step, val, fmt, fn) {
            var out = el('span', { style: 'min-width:70px;display:inline-block;text-align:right' }, fmt(val)),
                r = el('input', { type: 'range', min: min, max: max, step: step, value: val });
            r.oninput = function () {
                out.textContent = fmt(+r.value);
            };
            r.onchange = function () {
                fn(+r.value);
            };
            return el('div', { style: 'display:flex;gap:10px;align-items:center' }, [r, out]);
        }
        function devCookie() {
            var m = document.cookie.match(/(?:^|; )hub_ds=([01])/);
            return m ? m[1] : '';
        }
        function setDev(v) {
            if (v === '') document.cookie = 'hub_ds=; max-age=0; path=/';
            else document.cookie = 'hub_ds=' + v + '; max-age=31536000; path=/; samesite=lax';
            say('Saved. Reopen the chapter');
            draw();
        }
        function why() {
            if (rem.mode === 'all') return 'the server sends smaller files to everybody';
            if (devCookie() === '1') return 'you chose "Always data saver" for this device below';
            if (rem.mode === 'off') return 'the data saver is switched off';
            if (devCookie() === '0') return 'you chose "Always full quality" for this device below';
            return rem.lan ? 'you are on your own network' : 'you are outside your own network (like your friends)';
        }
        function draw() {
            box.innerHTML = '';
            if (!rem) return;
            var kv = el('div', { class: 'kv' });
            function kvr(a, b) {
                kv.appendChild(el('div', {}, a));
                kv.appendChild(el('div', {}, b));
            }
            kvr('This device now', (rem.active ? 'Smaller files: ON' : 'Original files: data saver OFF') + ' (' + why() + ')');
            kvr('The server sees you as', rem.ip + (rem.lan ? ' - inside your own network' : ' - outside your own network'));
            kvr(
                'Picture tools on the server',
                rem.cwebp
                    ? 'cwebp (WebP tools): ready'
                    : rem.gd
                      ? rem.webp
                          ? 'GD with WebP: ready'
                          : 'GD without WebP: pictures are saved as JPEG instead (a bit larger)'
                      : 'cwebp and GD are missing: the data saver cannot work (install cwebp or enable gd in php.ini)',
            );
            kvr(
                'Manga pages are made',
                rem.wq[0] +
                    ' px wide, quality ' +
                    rem.wq[1] +
                    (rem.thumbs ? ', plus small covers and video thumbnails' : ', covers and video thumbnails stay as they are'),
            );
            box.appendChild(kv);
            box.appendChild(
                row(
                    'Who gets the smaller files',
                    'Automatic = only people outside your own network (your friends), so you keep the original quality. Behind a Cloudflare tunnel or a local proxy the visitor address is read from CF-Connecting-IP / X-Forwarded-For.',
                    sel(
                        [
                            ['off', 'Nobody (everybody gets the originals)'],
                            ['auto', 'Automatic (people outside my network)'],
                            ['all', 'Everybody, also me'],
                        ],
                        rem.mode,
                        function (v) {
                            put({ mode: v });
                        },
                    ),
                ),
            );
            var P = rem.profiles || {};
            box.appendChild(
                row(
                    'Page quality',
                    'Balanced ' +
                        (P.balanced || [1100, 62])[0] +
                        ' px / Saver ' +
                        (P.saver || [900, 50])[0] +
                        ' px / Ultra ' +
                        (P.ultra || [700, 38])[0] +
                        ' px wide. Smaller = faster but softer. Double pages get 1.6 times the width. Custom lets you choose both numbers.',
                    sel(
                        [
                            ['balanced', 'Balanced'],
                            ['saver', 'Saver (recommended)'],
                            ['ultra', 'Ultra (smallest)'],
                            ['custom', 'Custom'],
                        ],
                        rem.profile,
                        function (v) {
                            put({ profile: v });
                        },
                    ),
                ),
            );
            if (rem.profile === 'custom') {
                box.appendChild(
                    row(
                        'Page width',
                        'Pages wider than this are scaled down. Sharp text needs about 800 px on a phone, 1100 px or more on a big screen.',
                        slider(
                            500,
                            1600,
                            50,
                            rem.width,
                            function (x) {
                                return x + ' px';
                            },
                            function (x) {
                                put({ width: x });
                            },
                        ),
                    ),
                );
                box.appendChild(
                    row(
                        'Picture quality',
                        'Higher = sharper and larger. 40-55 is usually fine for manga, 60+ for colour pages.',
                        slider(
                            20,
                            90,
                            5,
                            rem.quality,
                            function (x) {
                                return String(x);
                            },
                            function (x) {
                                put({ quality: x });
                            },
                        ),
                    ),
                );
            }
            box.appendChild(
                row(
                    'Covers and video thumbnails',
                    'Also send small versions of the covers (about 220 px) and the video thumbnails (about 260 px). These are the pictures that fill the lists, so they matter most when you open a page.',
                    toggle(!!rem.thumbs, function (v) {
                        put({ thumbs: v ? '1' : '0' });
                    }),
                ),
            );
            box.appendChild(
                row(
                    'This device only',
                    'Each person chooses this for himself. "Always full quality" is ignored when the server says Everybody.',
                    sel(
                        [
                            ['', 'Follow the server'],
                            ['1', 'Always data saver'],
                            ['0', 'Always full quality'],
                        ],
                        devCookie(),
                        setDev,
                    ),
                ),
            );
            var OWN2 = !(window.HubAU && HubAU.acct && HubAU.acct.role && HubAU.acct.role !== 'owner');
            if (OWN2)
                box.appendChild(
                    row(
                        'Space for the small copies',
                        cs.files +
                            ' pictures use ' +
                            mb(cs.bytes) +
                            ' in storage/mvar. The oldest ones are removed when the limit is reached; they are made again when someone opens that page.',
                        [
                            sel(
                                [
                                    [0.5, '0.5 GB'],
                                    [1.5, '1.5 GB'],
                                    [3, '3 GB'],
                                    [6, '6 GB'],
                                    [10, '10 GB'],
                                    [25, '25 GB'],
                                ],
                                rem.cache,
                                function (v) {
                                    put({ cache: v });
                                },
                            ),
                            ' ',
                            btn('Delete them', function () {
                                post({ a: 'remote_clear' }).then(function (d) {
                                    say(d.error || 'Deleted');
                                    stat();
                                });
                            }),
                        ],
                    ),
                );
            var t = cs.stats;
            if (OWN2)
                box.appendChild(
                    row(
                        'Saved so far',
                        t.n
                            ? t.n +
                                  ' pictures converted: ' +
                                  mb(t.orig) +
                                  ' became ' +
                                  mb(t.out) +
                                  ' (' +
                                  Math.round((1 - t.out / Math.max(1, t.orig)) * 100) +
                                  '% smaller)' +
                                  (t.since ? ', counted since ' + new Date(t.since * 1000).toLocaleDateString() : '') +
                                  '. Every later view of a converted picture is served from the cache.'
                            : 'Nothing converted yet. Open a chapter as a visitor outside your network, or choose "Everybody" to try it yourself.',
                        t.n
                            ? btn('Reset the counter', function () {
                                  post({ a: 'remote_reset' }).then(function () {
                                      say('Reset');
                                      stat();
                                  });
                              })
                            : null,
                    ),
                );
        }
        get().then(function (st) {
            if (st.remote) {
                rem = st.remote;
                draw();
            }
        });
        stat();
        return [
            box,
            el('p', {
                class: 'note',
                html: 'Only pictures are converted. Videos are not (a normal video needs far more than 50-100 KB/s); for video use the <b>Loading</b> section below.',
            }),
        ];
    },
});
