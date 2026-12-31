panes.push({
    id: 'conv',
    icon: 'film',
    title: 'Conversion',
    sub: 'Copies the player can make for a video: one that plays on a device that cannot play the original, other sizes (4K, 2K, 1080p, 720p, 480p) and a fix for videos that were stored with too few bits. A small program in bin/ does the work.',
    build: function () {
        var box = el('div', { class: 'panel' }),
            VAPI = 'Video/api.php',
            cfg = { level: 'balanced', strength: 'medium', hw: 'off' },
            tool = null,
            ds = null,
            low = null;
        function mbx(b) {
            return b >= 1073741824
                ? (b / 1073741824).toFixed(1) + ' GB'
                : b >= 1048576
                  ? Math.round(b / 1048576) + ' MB'
                  : Math.max(0, Math.round(b / 1024)) + ' KB';
        }
        function vget(q) {
            return fetch(VAPI + '?' + q, { cache: 'no-store', credentials: 'same-origin' }).then(function (r) {
                return r.json();
            });
        }
        function vpost(a, o) {
            return fetch(VAPI + '?a=' + a, { method: 'POST', credentials: 'same-origin', body: new URLSearchParams(o || {}) }).then(
                function (r) {
                    return r.json();
                },
            );
        }
        function save(k, v) {
            var o = {};
            o[k] = v;
            cfg[k] = v;
            vpost('convcfg', o).then(function (d) {
                say(d.ok ? 'Saved' : d.error || 'Not saved');
            });
        }
        function sure(label, fn) {
            var b = btn(label, function () {
                if (b._armed) {
                    b._armed = false;
                    b.textContent = label;
                    fn();
                } else {
                    b._armed = true;
                    b.textContent = 'Click again to delete';
                    setTimeout(function () {
                        b._armed = false;
                        b.textContent = label;
                    }, 4000);
                }
            });
            return b;
        }
        function load() {
            vget('a=derived')
                .then(function (d) {
                    ds = d;
                    draw();
                })
                .catch(function () {});
        }
        function kind(label, text, key, what) {
            var k = ds ? ds[key] : null;
            return row(label, text, [
                el('span', {}, k ? k.n + ' files, ' + mbx(k.bytes) : '…'),
                ' ',
                sure('Delete', function () {
                    vpost('cleanup', { what: what }).then(function (d) {
                        say(d.error || 'Deleted ' + (d.removed || 0) + ' files (' + mbx(d.bytes || 0) + ')');
                        load();
                    });
                }),
            ]);
        }
        function draw() {
            box.innerHTML = '';
            box.appendChild(
                row(
                    'Conversion tool',
                    tool
                        ? 'Found: ' + tool + '. It needs ffmpeg (set in Video/config.php).'
                        : 'NOT FOUND. Make sure Video/tools/mediatool.php is there and PHP can be run from the command line (Video/config.php, php_cli). Without it the player cannot make copies.',
                    el('span', {}, tool ? 'Ready' : 'Missing'),
                ),
            );
            box.appendChild(
                row(
                    'Quality of the copies',
                    'Balanced is quick and looks good. High and Max take clearly longer and make bigger files; use them for videos you care about. A 4K copy at Max can take many times the length of the video on a normal PC.',
                    sel(
                        [
                            ['balanced', 'Balanced'],
                            ['high', 'High'],
                            ['max', 'Max'],
                        ],
                        cfg.level,
                        function (v) {
                            save('level', v);
                        },
                    ),
                ),
            );
            box.appendChild(
                row(
                    'Cleaning strength',
                    'Used when a video is made bigger or fixed: how much blockiness, noise and banding is smoothed away before it is sharpened. Strong cleans more but can look waxy.',
                    sel(
                        [
                            ['light', 'Light'],
                            ['medium', 'Medium'],
                            ['strong', 'Strong'],
                        ],
                        cfg.strength,
                        function (v) {
                            save('strength', v);
                        },
                    ),
                ),
            );
            box.appendChild(
                row(
                    'Use the graphics card',
                    'Much faster, but the files come out a bit bigger or softer than with the processor. If the card cannot do it the processor is used automatically. Automatic tries NVIDIA, then AMD / Intel through VAAPI (Linux), then Intel QSV, then AMD AMF (Windows). On Linux with an AMD card pick VAAPI; the user that runs the web server must be in the group "render".',
                    sel(
                        [
                            ['off', 'No, use the processor (best quality)'],
                            ['auto', 'Automatic'],
                            ['vaapi', 'AMD / Intel on Linux (VAAPI)'],
                            ['nvenc', 'NVIDIA'],
                            ['amf', 'AMD on Windows (AMF)'],
                            ['qsv', 'Intel (QSV)'],
                        ],
                        cfg.hw,
                        function (v) {
                            save('hw', v);
                        },
                    ),
                ),
            );
            box.appendChild(el('h3', { class: 'setgrp' }, 'Space used by copies'));
            box.appendChild(
                kind(
                    'Converted copies',
                    'Made so a video plays on a device that cannot play the original. They live in storage/web with the same name as the original.',
                    'converted',
                    'converted',
                ),
            );
            box.appendChild(
                kind(
                    'Enhanced copies',
                    'The low-bitrate fix, also in storage/web, named "... [enhanced]". Your originals are never touched.',
                    'enhanced',
                    'enhanced',
                ),
            );
            box.appendChild(
                kind(
                    'Resized videos',
                    'The 4K / 2K / 1080p / 720p / 480p versions that sit next to their originals in your video folder. Only the ones made here are deleted.',
                    'resized',
                    'resized',
                ),
            );
            box.appendChild(
                kind('Light copies', 'The small copies for slow connections (player settings > Compression).', 'light', 'light'),
            );
            box.appendChild(el('h3', { class: 'setgrp' }, 'Videos that look starved of bitrate'));
            var out = el(
                'div',
                { class: 'note' },
                low
                    ? low.total +
                          ' of your videos are stored with too few bits for their size.' +
                          (low.items.length
                              ? ' The worst: ' +
                                low.items
                                    .slice(0, 6)
                                    .map(function (x) {
                                        return x.path + ' (' + x.w + '×' + x.h + ', ' + x.kbit + ' kbit/s)';
                                    })
                                    .join('; ') +
                                '.'
                              : '')
                    : '',
            );
            box.appendChild(
                row(
                    'Find them',
                    'A 1080p video stored at a very low bitrate looks like a blurry 480p one. A fix cannot bring back the lost detail, but it removes the blocks and banding so it looks cleaner. Open such a video, player settings > Quality > "Make an enhanced copy", or fix many at once by running Video/tools/enhance.php (see Video/tools/README.txt).',
                    btn('Look for them', function () {
                        vget('a=lowbitrate').then(function (d) {
                            low = d;
                            draw();
                        });
                    }),
                ),
            );
            if (low) box.appendChild(out);
        }
        vget('a=convcfg').then(function (d) {
            cfg = d.cfg || cfg;
            tool = d.tool;
            draw();
        });
        load();
        draw();
        return [box];
    },
});

/* accounts: name + password sign-in, guests, invite links, roles (Shared/acctlib.php, Shared/api/accounts.php) */
