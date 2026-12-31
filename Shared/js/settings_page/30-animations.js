/* ---------- Animations: a small, quiet set of transitions ---------- */
panes.push({
    id: 'animations',
    icon: 'zap',
    title: 'Animations',
    sub: 'Short transitions for menus, pages and loading. Turn them off for a still interface.',
    build: function () {
        var rows = [],
            gated = []; // (own copies: the ones in Appearance are local to its build)
        var sw = function (label, desc, key) {
            var K = hubKey(key),
                r = row(label, desc, toggle(K.get, K.set));
            gated.push(r);
            return r;
        };
        var add = function (r, g) {
            rows.push(r);
            if (g !== false) gated.push(r);
            return r;
        };
        add(
            row(
                'All animations',
                'The master switch. Off = nothing moves anywhere (Hub, Video, Manga) and the switches below are ignored. Best for slow phones and old PCs. Also in the ☰ menu of every page.',
                toggle(MO.get, MO.set),
            ),
            false,
        );
        var pick = function (label, desc, key, opts) {
            var K = hubKey(key),
                r = row(label, desc, seg(opts, K.get, K.set));
            add(r);
            return r;
        };
        var M2 = hubKey('aMode');
        rows.push(
            row(
                'Animation',
                'Follow the device obeys its "reduce motion" or "remove animations" setting. Always moves anyway.',
                seg(
                    [
                        ['system', 'Follow the device'],
                        ['reduced', 'Reduced'],
                        ['always', 'Always'],
                    ],
                    M2.get,
                    M2.set,
                ),
            ),
        );
        pick('Speed', 'How long everything takes.', 'aSpeed', [
            ['fast', 'Fast'],
            ['normal', 'Normal'],
            ['relaxed', 'Relaxed'],
        ]);
        rows.push(grp('Cards'));
        var CA = hubKey('aCards'),
            demo = el('div', { class: 'm-themes' });
        [
            ['rise', 'Rise'],
            ['glide', 'Glide'],
            ['fade', 'Fade'],
            ['grow', 'Grow'],
            ['flip', 'Flip'],
            ['off', 'Off'],
        ].forEach(function (o) {
            var anim = o[0] === 'off' ? '' : 'animation-name:d-' + o[0];
            var b = el(
                'button',
                {
                    type: 'button',
                    onclick: function () {
                        CA.set(o[0]);
                        refreshAll();
                        say('Saved');
                    },
                },
                [el('span', { class: 'm-demo' }, [el('u', { style: anim }), el('u', { style: anim }), el('u', { style: anim })]), o[1]],
            );
            demo.appendChild(b);
            refreshers.push(function () {
                b.classList.toggle('on', CA.get() === o[0]);
            });
        });
        add(row('Cards appearing', 'While scrolling and switching tabs. Glide slides cards smoothly to their new place.', []));
        add(el('div', { class: 'setrow wide' }, [demo]));
        rows.push(grp('Opening and closing'));
        pick('Opening a video or manga', 'Zoom grows the cover into the page and shrinks it back.', 'aOpen', [
            ['zoom', 'Zoom'],
            ['up', 'Slide up'],
            ['fade', 'Fade'],
            ['off', 'Off'],
        ]);
        pick('Dialogs', 'Auto slides up on a phone and grows on a computer.', 'aDialog', [
            ['auto', 'Auto'],
            ['sheet', 'Sheet'],
            ['grow', 'Grow'],
            ['fade', 'Fade'],
            ['off', 'Off'],
        ]);
        pick('Menu', 'The three-lines menu.', 'aMenu', [
            ['slide', 'Slide'],
            ['fade', 'Fade'],
            ['off', 'Off'],
        ]);
        rows.push(grp('Touch and text'));
        pick('Press', 'What a card or button does under your finger or mouse.', 'aPress', [
            ['sink', 'Sink'],
            ['bounce', 'Bounce'],
            ['off', 'Off'],
        ]);
        pick('Favourite and bookmark', 'When you tap the heart or the bookmark.', 'aPop', [
            ['pop', 'Pop'],
            ['burst', 'Burst'],
            ['off', 'Off'],
        ]);
        pick('Tab highlight', 'The pill that marks the current tab.', 'aTabs', [
            ['glide', 'Glide'],
            ['bounce', 'Bounce'],
            ['instant', 'Instant'],
        ]);
        pick('Text cursor', 'How it moves while you type.', 'aCaret', [
            ['glide', 'Glide'],
            ['smooth', 'Extra smooth'],
            ['snappy', 'Snappy'],
            ['off', 'Normal cursor'],
        ]);
        pick('Sending a comment', '', 'aComment', [
            ['fly', 'Fly up'],
            ['rise', 'Rise'],
            ['off', 'Off'],
        ]);
        pick('Page headings', '', 'aTitle', [
            ['type', 'Typed'],
            ['fade', 'Fade'],
            ['off', 'Off'],
        ]);
        pick('Hub numbers and charts', 'Numbers count up and bars rise.', 'aCount', [
            ['on', 'On'],
            ['off', 'Off'],
        ]);
        rows.push(grp('Moving around'));
        rows.push(sw('Between pages', 'A short fade between Hub, Video and Manga.', 'anPage'));
        rows.push(sw('Loading placeholders', 'Quiet placeholder cards while a list loads.', 'anSkel'));
        rows.push(
            sw('Menus, buttons and small motion', 'Dialogs, drawers, toasts and button presses appear without any transition.', 'anUi'),
        );
        refreshers.push(function () {
            var on = !!MO.get();
            gated.forEach(function (r) {
                r.classList.toggle('dim', !on);
            });
        });
        return rows;
    },
});

panes.push({
    id: 'navigation',
    icon: 'compass',
    title: 'Navigation',
    sub: 'Moving between Hub, Video, Manga and the recycle bin.',
    build: function () {
        var SW = hubKey('switcher'),
            KE = hubKey('keys'),
            RE = hubKey('restore'),
            ST = hubKey('start');
        return [
            row(
                'Section switcher in the headers',
                'The Hub · Video · Manga switch in the header. Takes effect the next time a page opens.',
                toggle(SW.get, SW.set),
            ),
            row(
                'Keyboard shortcuts',
                'Alt + 1 Video, Alt + 2 Manga, Alt + 3 Recycle bin, Alt + 0 Hub, Alt + , Settings - from any page.',
                toggle(KE.get, KE.set),
            ),
            row('Remember where I was', 'Switching back to a section returns to the video / chapter you had open.', toggle(RE.get, RE.set)),
            row(
                'Recycle bin',
                'Everything Video and Manga deleted is moved there. You can put it back or erase it for good.',
                el('a', { class: 'btn small', href: 'bin.php', 'data-nav': '' }, 'Open'),
            ),
            row(
                'Open on startup',
                'What opens when you visit the site address. The Hub button in a section always shows the Hub.',
                seg(
                    [
                        ['hub', 'Hub'],
                        ['video', 'Video'],
                        ['manga', 'Manga'],
                        ['last', 'Last used'],
                    ],
                    ST.get,
                    ST.set,
                ),
            ),
        ];
    },
});

panes.push({
    id: 'video',
    icon: 'film',
    title: 'Video',
    sub: 'Defaults for the player. They are the same switches you find inside Video.',
    build: function () {
        var rem = lsBool('vrem', false),
            vol = lsNum('vvol', 100),
            rep = lsNum('vrep', 0),
            shuf = lsBool('vshuf', false);
        var spd = {
            get: function () {
                return SP[+ls('vspd', 0) % SP.length];
            },
            set: function (v) {
                lsSet('vspd', SP.indexOf(+v));
            },
        };
        return [
            row(
                'Remember playback position',
                'Resume a video where you stopped (a little bar shows on the card).',
                toggle(rem.get, rem.set),
            ),
            row(
                'Playback speed',
                'The speed videos start with.',
                seg(
                    [
                        [0.5, '0.5x'],
                        [1, '1x'],
                        [1.25, '1.25x'],
                        [1.5, '1.5x'],
                        [2, '2x'],
                    ],
                    spd.get,
                    spd.set,
                ),
            ),
            row(
                'Volume',
                'iPhone ignores this: use its side buttons.',
                range(0, 100, 1, vol.get, vol.set, function (v) {
                    return v + '%';
                }),
            ),
            row(
                'Repeat',
                'What happens when a video ends.',
                seg(
                    [
                        [0, 'Off'],
                        [1, 'All'],
                        [2, 'One'],
                    ],
                    rep.get,
                    rep.set,
                ),
            ),
            row('Shuffle', 'Play random videos after the current one.', toggle(shuf.get, shuf.set)),
            row(
                'Sort the library by',
                'The order of All and Favorites. The sort button in Video changes the same setting.',
                select(
                    [
                        ['', 'Favourites first'],
                        ['folder', 'Folder order'],
                        ['name', 'Name A–Z'],
                        ['name-desc', 'Name Z–A'],
                        ['new', 'Newest added'],
                        ['old', 'Oldest added'],
                        ['size', 'Largest first'],
                    ],
                    hubKey('vsort').get,
                    hubKey('vsort').set,
                ),
            ),
        ];
    },
});

panes.push({
    id: 'manga',
    icon: 'book-open',
    title: 'Manga',
    sub: 'Reader defaults. They are the same values you set in the reader (the gear button).',
    build: function () {
        var size = lsNum('ms_size', 25),
            spd = lsNum('ms_spd', 1),
            nx = lsBool('ms_next', true),
            nn = lsNum('ms_nextn', 3);
        var sc = {
            get: function () {
                var n = parseFloat(ls('ms_scale', 0));
                return n >= 20 && n <= 100 ? n : innerWidth <= 600 ? 100 : 60;
            },
            set: function (v) {
                lsSet('ms_scale', Math.round(v));
            },
        };
        return [
            row(
                'Page width',
                'How wide the pictures are, in % of the screen.',
                range(20, 100, 1, sc.get, sc.set, null, true).concat(el('span', {}, '%')),
            ),
            row(
                'Scroll size',
                'How far arrow keys and auto-scroll move each step, in % of the screen (0 - 100).',
                range(0, 100, 1, size.get, size.set, null, true).concat(el('span', {}, '%')),
            ),
            row(
                'Auto-scroll speed',
                'Steps per second (1 - 10). Auto-scroll itself always starts off.',
                range(1, 10, 0.5, spd.get, spd.set, function (v) {
                    return v + 'x';
                }),
            ),
            row('Next chapter automatically', 'Open the next chapter when you reach the end.', toggle(nx.get, nx.set)),
            row(
                'Scrolls at the end',
                'How many times you scroll past the last page first (0 = immediately).',
                range(0, 10, 1, nn.get, nn.set, null, true),
            ),
            row(
                'Sort folders by',
                'The order of the library. The sort button in Manga changes the same setting.',
                select(
                    [
                        ['', 'Name A–Z'],
                        ['name-desc', 'Name Z–A'],
                        ['fav', 'Favourites first'],
                        ['read', 'Recently read first'],
                        ['unread', 'Unread first'],
                    ],
                    hubKey('msort').get,
                    hubKey('msort').set,
                ),
            ),
        ];
    },
});

/* this device */
function keysWhere(f) {
    var o = [];
    try {
        for (var i = 0; i < localStorage.length; i++) {
            var k = localStorage.key(i);
            if (f(k)) o.push(k);
        }
    } catch (e) {}
    return o;
}
var isVidPos = function (k) {
        return /^pos\d+$/.test(k) || k === 'vposidx';
    },
    isMangaPos = function (k) {
        return /^mp:/.test(k) || k === 'mp_idx';
    },
    isCache = function (k) {
        return /^tagCache/.test(k) || k === 'vfon';
    };
var isPlace = function (k) {
        return /^hub_last/.test(k) || k === 'mlast';
    },
    isPrefs = function (k) {
        return /^(vrem|vspd|vvol|vrep|vshuf|ms_size|ms_spd|ms_next|ms_nextn|ms_scale)$/.test(k);
    };
panes.push({
    id: 'device',
    icon: 'smartphone',
    title: 'This device',
    sub: 'Everything here is saved in this browser. Your videos, tags and favourites on the server are never touched. (Look and player settings are also shared with your other devices: see Sync.)',
    build: function () {
        function act(label, desc, f, btn, danger) {
            var b = el(
                'button',
                {
                    type: 'button',
                    class: 'btn small' + (danger ? ' danger' : ''),
                    onclick: function () {
                        if (!confirm(label + '?\n\n' + desc)) return;
                        var n = keysWhere(f).length;
                        keysWhere(f).forEach(function (k) {
                            try {
                                localStorage.removeItem(k);
                            } catch (e) {}
                        });
                        say(n + ' item(s) cleared');
                        refreshAll();
                    },
                },
                btn,
            );
            var small = el('small');
            refreshers.push(function () {
                small.textContent = desc + ' (' + keysWhere(f).length + ' saved)';
            });
            return el('div', { class: 'setrow' }, [
                el('div', { class: 'lab' }, [el('strong', {}, label), small]),
                el('div', { class: 'ctl' }, b),
            ]);
        }
        var ex = el(
                'button',
                {
                    type: 'button',
                    class: 'btn small',
                    onclick: function () {
                        var data = { hub: H.cfg, local: {} };
                        keysWhere(isPrefs).forEach(function (k) {
                            data.local[k] = ls(k, '');
                        });
                        var txt = JSON.stringify(data);
                        navigator.clipboard && navigator.clipboard.writeText
                            ? navigator.clipboard.writeText(txt).then(
                                  function () {
                                      say('Copied to clipboard');
                                  },
                                  function () {
                                      prompt('Copy this:', txt);
                                  },
                              )
                            : prompt('Copy this:', txt);
                    },
                },
                'Copy',
            ),
            im = el(
                'button',
                {
                    type: 'button',
                    class: 'btn small',
                    onclick: function () {
                        var t = prompt('Paste settings you copied from another device:');
                        if (!t) return;
                        try {
                            var d = JSON.parse(t);
                            if (!d || typeof d !== 'object') throw 0;
                            if (d.hub && typeof d.hub === 'object') {
                                var p = {};
                                for (var hk in d.hub) if (hk in H.DEF) p[hk] = d.hub[hk];
                                H.set(p);
                            } // only keys this version knows
                            for (var k in d.local || {}) if (isPrefs(k)) lsSet(k, String(d.local[k]));
                            refreshAll();
                            say('Imported');
                        } catch (e) {
                            alert('That is not valid settings text.');
                        }
                    },
                },
                'Paste',
            );
        /* FULL backup: one file with settings, tags, favourites, tag types, collections, bookmarks, positions, stats (Shared/api/backup.php) */
        var fdl = el('a', { class: 'btn small', href: 'Shared/api/backup.php?a=export', download: '' }, 'Download'),
            fpick = el('input', { type: 'file', accept: '.json,application/json', style: 'display:none' }),
            frs = el(
                'button',
                {
                    type: 'button',
                    class: 'btn small',
                    onclick: function () {
                        fpick.value = '';
                        fpick.click();
                    },
                },
                'Restore…',
            );
        function sendRestore(text) {
            var fd = new FormData();
            fd.append('data', text);
            return fetch('Shared/api/backup.php?a=import', { method: 'POST', body: fd })
                .then(function (r) {
                    return r.json().catch(function () {
                        return { error: 'The server did not answer' };
                    });
                })
                .then(function (d) {
                    return d;
                });
        }
        fpick.addEventListener('change', function () {
            var f = fpick.files && fpick.files[0];
            if (!f) return;
            f.text()
                .then(function (text) {
                    var info;
                    try {
                        var j = JSON.parse(text);
                        if (j.app !== 'media-hub-backup') throw 0;
                        info =
                            'made ' +
                            (j.created ? new Date(j.created).toLocaleString() : '?') +
                            ', ' +
                            Object.keys(j.files || {}).length +
                            ' parts';
                    } catch (e) {
                        alert('That is not a backup file made by this app.');
                        return null;
                    }
                    if (
                        !confirm(
                            'Restore this backup (' +
                                info +
                                ')?\n\nSettings, collections, tag types and bookmarks of the backup replace the current ones; tags, favourites and positions are ADDED back (newer positions win). A safety copy of the current state is kept in storage/backups.',
                        )
                    )
                        return null;
                    return sendRestore(text, '');
                })
                .then(function (d) {
                    if (!d) return;
                    if (d.error) {
                        alert('Restore failed: ' + d.error);
                        return;
                    }
                    alert(
                        'Restored ' +
                            (d.restored || []).length +
                            ' parts' +
                            (d.videos_touched ? ', tags and favourites of ' + d.videos_touched + ' videos' : '') +
                            (d.skipped && d.skipped.length ? '\nNot restored: ' + d.skipped.join(', ') : '') +
                            '\nSafety copy: storage/backups/' +
                            d.safety_copy,
                    );
                    location.reload();
                });
        });
        return [
            act('Forget video resume positions', 'Videos start from the beginning again.', isVidPos, 'Clear'),
            act('Forget manga reading positions', 'Chapters open on their first page again.', isMangaPos, 'Clear'),
            act('Forget last places', 'Where Video, Manga and the switcher take you back to.', isPlace, 'Clear'),
            act('Clear cached tag lists', 'They are downloaded again on the next visit.', isCache, 'Clear'),
            act('Reset Video + Manga preferences', 'Speed, volume, scroll size, page width and similar.', isPrefs, 'Reset', true),
            ownOnly(
                row(
                    'Full backup',
                    'ONE file with your settings, tags, favourites, tag types, collections, bookmarks, watch positions and stats (not the videos or manga themselves, not the accounts). Restore it after a re-install or on another computer.',
                    [fdl, frs, fpick],
                ),
            ),
            row('Settings backup', 'Copy your settings to another phone or computer, and paste them there.', [ex, im]),
            row(
                'Reset the look and navigation',
                'Theme, accent, animations, cards, tag colours, sorting and the switcher.',
                el(
                    'button',
                    {
                        type: 'button',
                        class: 'btn small danger',
                        onclick: function () {
                            if (confirm('Reset all hub settings?')) {
                                H.reset();
                                refreshAll();
                                say('Reset');
                            }
                        },
                    },
                    'Reset',
                ),
            ),
        ];
    },
});

/* sync between devices */
panes.push({
    id: 'sync',
    icon: 'refresh-cw',
    title: 'Sync',
    sub: 'Keep your settings the same on every phone and computer that uses this server.',
    build: function () {
        var SY = window.__settingsSync,
            st = el('small');
        function paint() {
            var t = SY ? SY.last() : 0;
            st.textContent = !SY
                ? 'Not available on this page.'
                : SY.off()
                  ? 'This device does not sync.'
                  : t
                    ? 'Last sync: ' + new Date(t).toLocaleString()
                    : 'Not synced yet.';
        }
        refreshers.push(paint);
        paint();
        return [
            row(
                'Sync my settings between devices',
                'Look, theme, player options (speed, repeat, shuffle, subtitles, auto play, remember position, large player) and reader options. The newest change on any device wins. Volume and watch positions are not part of this (positions have their own sync).',
                toggle(
                    function () {
                        return ls('sync_off', '0') !== '1';
                    },
                    function (v) {
                        lsSet('sync_off', v ? '0' : '1');
                        if (v && SY) SY.sync();
                        paint();
                    },
                ),
            ),
            el('div', { class: 'setrow' }, [
                el('div', { class: 'lab' }, [el('strong', {}, 'Sync now'), st]),
                el(
                    'div',
                    { class: 'ctl' },
                    el(
                        'button',
                        {
                            type: 'button',
                            class: 'btn small',
                            onclick: function () {
                                if (!SY) return;
                                SY.sync();
                                setTimeout(paint, 900);
                            },
                        },
                        'Sync now',
                    ),
                ),
            ]),
        ];
    },
});

/* system (asks the server) */
var gb = function (b) {
    return b == null
        ? '-'
        : b >= 1e12
          ? (b / 1e12).toFixed(2) + ' TB'
          : b >= 1e9
            ? (b / 1e9).toFixed(1) + ' GB'
            : b >= 1e6
              ? Math.round(b / 1e6) + ' MB'
              : Math.round(b / 1e3) + ' KB';
};
var sysBox = el('div', { class: 'panel' });
function loadSystem() {
    sysBox.innerHTML =
        '<div class="setrow"><div class="lab"><strong>Checking…</strong><small>Measuring the cache folders can take a few seconds on big libraries.</small></div></div>';
    fetch('Shared/status.php?full=1', { cache: 'no-store' })
        .then(function (r) {
            return r.json();
        })
        .then(function (s) {
            var yes = function (v, y, n, u) {
                return v === true
                    ? '<span class="ok">' + (y || 'Yes') + '</span>'
                    : v === false
                      ? '<span class="no">' + (n || 'No') + '</span>'
                      : '<span class="unk">' + (u || 'Not checked') + '</span>';
            };
            var sz = function (k) {
                var o = (s.sizes || {})[k];
                return o ? gb(o.bytes) + ' - ' + o.files.toLocaleString() + ' files' + (o.approx ? ' (at least)' : '') : '-';
            };
            var when = function (t) {
                return t ? new Date(t * 1000).toLocaleString() : '-';
            };
            var rows = [
                ['PHP', s.php + ' - ' + s.os],
                ['SQLite (video library)', yes(s.ext.sqlite, 'Ready', 'Missing: enable pdo_sqlite')],
                ['ffmpeg (video thumbnails)', yes(s.ffmpeg, 'Works', 'Not found: set the path in Video/config.php', 'Unknown')],
                [
                    'PHP code cache (OPcache)',
                    yes(
                        (s.perf || {}).opcache,
                        'On',
                        'Off: PHP re-reads and re-compiles every file on every request. In php.ini set zend_extension=opcache and opcache.enable=1, then restart Apache (makes every page and API call noticeably faster)',
                    ),
                ],
                [
                    'Compression + caching (Apache)',
                    (s.perf || {}).deflate == null
                        ? '<span class="unk">Not known (PHP is not running as an Apache module)</span>'
                        : s.perf.deflate && s.perf.expires
                          ? '<span class="ok">mod_deflate and mod_expires are on</span>'
                          : '<span class="no">' +
                            (s.perf.deflate ? '' : 'mod_deflate is off ') +
                            (s.perf.expires ? '' : 'mod_expires is off ') +
                            ': enable them in httpd.conf (LoadModule), the .htaccess files then make pages about 4 times smaller</span>',
                ],
                [
                    'cwebp (fast covers, avatars, data saver)',
                    yes(s.ext.cwebp, 'Ready', 'Missing: GD fallback or full pictures/refused avatars will be used'),
                ],
                ['GD (fallback image resizing)', yes(s.ext.gd, 'Ready', 'Missing: install cwebp for covers/avatars')],
                ['ZipArchive', yes(s.ext.zip, 'Ready', 'Missing')],
                ['Videos in the library', s.video.count == null ? '-' : s.video.count.toLocaleString() + ' (' + gb(s.video.bytes) + ')'],
                ['Video favourites', s.video.favs == null ? '-' : s.video.favs],
                ['Last video scan', when(s.video.lastScan)],
                ['Manga categories', s.manga.folders == null ? '-' : s.manga.folders],
                ['Manga favourites', s.manga.favs == null ? '-' : s.manga.favs],
                ['Disk free', s.disk.free ? gb(s.disk.free) + ' of ' + gb(s.disk.total) : '-'],
                ['Video thumbnails', sz('thumbs')],
                ['Converted videos', sz('web')],
                ['Light copies', sz('lite')],
                ['Manga covers', sz('mthumbs')],
                ['Manga folder cache', sz('mcache')],
                ['storage/videos', sz('videos')],
                ['storage/manga', sz('manga')],
                ['Failed thumbnail / cover markers', String(s.markers)],
            ];
            var kv = el('div', { class: 'kv' });
            rows.forEach(function (r) {
                kv.appendChild(el('div', {}, r[0]));
                kv.appendChild(el('div', { html: r[1] }));
            });
            sysBox.innerHTML = '';
            sysBox.appendChild(kv);
        })
        .catch(function () {
            sysBox.innerHTML =
                '<div class="setrow"><div class="lab"><strong>Could not read the server status</strong><small>Open this page through the web server (http://localhost/…), not as a file.</small></div></div>';
        });
}
panes.push({
    id: 'system',
    icon: 'server',
    title: 'System',
    sub: 'Read-only check of the server, and a few safe maintenance buttons.',
    onopen: loadSystem,
    build: function () {
        return [
            sysBox,
            el('div', { class: 'panel', style: 'margin-top:16px' }, [
                row(
                    'Look for new videos now',
                    'Normally this happens by itself about once a minute while Video is open.',
                    el(
                        'button',
                        {
                            type: 'button',
                            class: 'btn small',
                            onclick: function () {
                                fetch('Video/api.php?a=scan')
                                    .then(function (r) {
                                        return r.json();
                                    })
                                    .then(
                                        function (d) {
                                            say((d.added || 0) + ' new video(s)');
                                            loadSystem();
                                        },
                                        function () {
                                            say('Could not reach Video');
                                        },
                                    );
                            },
                        },
                        'Rescan',
                    ),
                ),
                row(
                    'Try failed thumbnails again',
                    'Deletes only the small "failed" marker files, so covers that failed once (for example before ffmpeg was set up) are made again.',
                    el(
                        'button',
                        {
                            type: 'button',
                            class: 'btn small',
                            onclick: function () {
                                fetch('Shared/status.php', { method: 'POST', body: new URLSearchParams({ a: 'markers' }) })
                                    .then(function (r) {
                                        return r.json();
                                    })
                                    .then(
                                        function (d) {
                                            say((d.removed || 0) + ' marker(s) removed');
                                            loadSystem();
                                        },
                                        function () {
                                            say('Failed');
                                        },
                                    );
                            },
                        },
                        'Retry',
                    ),
                ),
            ]),
        ];
    },
});

panes.push({
    id: 'about',
    icon: 'info',
    title: 'About',
    sub: 'Media Hub 2.0 - a private Video + Manga library that runs on your own PC.',
    build: function () {
        var k = function (t) {
            return el('span', { class: 'kbd' }, t);
        };
        var sc = el('div', { class: 'shortcuts' });
        [
            ['Alt + 1', 'Video'],
            ['Alt + 2', 'Manga'],
            ['Alt + 3', 'Recycle bin (opens over Video / Manga)'],
            ['Alt + 0', 'Hub'],
            ['Alt + ,', 'Settings'],
            ['/', 'Search (Video, Manga)'],
            ['S', 'Select mode on / off'],
            ['Ctrl + A', 'Select everything (in select mode)'],
            ['Shift + click', 'Select a whole range'],
            ['Esc', 'Close a dialog / leave select mode'],
            ['C', 'Chapter drawer (manga reader)'],
        ].forEach(function (p) {
            sc.appendChild(k(p[0]));
            sc.appendChild(el('span', {}, p[1]));
        });
        return [
            el('div', { class: 'panel' }, [sc]),
            el('p', {
                class: 'note',
                html: 'Inside Video press <span class="kbd">?</span> for its shortcuts. In the manga reader the arrow keys scroll, <span class="kbd">Ctrl</span> + <span class="kbd">↑ ↓</span> change the auto-scroll speed.',
            }),
        ];
    },
});

/* accounts / privacy / speed / data saver (Shared/js/settings_sec.php) */
if (window.HubSecPanes) panes = panes.concat(HubSecPanes({ el: el, row: row, grp: grp, say: say, seg: seg, ls: ls, lsSet: lsSet }));
