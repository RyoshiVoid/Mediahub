/* ---------- panes ---------- */
var T = hubKey('theme'),
    A = hubKey('accent'),
    BG = hubKey('bg'),
    MO = hubKey('motion'),
    DE = hubKey('density');
var panes = [];

var animShared = {};
panes.push({
    id: 'appearance',
    icon: 'palette',
    title: 'Appearance',
    sub: 'Theme, colour and the size of things. Changes apply right away.',
    build: function () {
        var swatch = el('div', { class: 'swatches' }),
            custom = el('input', { type: 'color', title: 'Custom colour', value: '#6f9bf5' });
        var sw = H.ACCENTS.map(function (c) {
            var b = el('button', {
                type: 'button',
                title: c,
                style: '--c:' + c,
                onclick: function () {
                    A.set(c);
                    refreshAll();
                    say('Saved');
                },
            });
            swatch.appendChild(b);
            return [b, c];
        });
        custom.oninput = function () {
            A.set(custom.value);
            refreshAll();
        };
        custom.onchange = function () {
            say('Saved');
        };
        swatch.appendChild(custom);
        var hexa = el('input', {
            type: 'text',
            class: 'hexin',
            maxlength: 7,
            spellcheck: 'false',
            placeholder: '#rrggbb',
            'aria-label': 'Accent colour as hex',
        });
        hexa.oninput = function () {
            var v = hexa.value.trim();
            if (v && v[0] !== '#') v = '#' + v;
            var good = /^#[0-9a-f]{6}$/i.test(v);
            hexa.classList.toggle('bad', !good);
            if (good) {
                A.set(v.toLowerCase());
                refreshAll();
            }
        };
        hexa.onchange = function () {
            if (!hexa.classList.contains('bad')) say('Saved');
        };
        swatch.appendChild(hexa);
        refreshers.push(function () {
            var cur = (A.get() || '').toLowerCase();
            sw.forEach(function (p) {
                p[0].classList.toggle('on', p[1] === cur);
            });
            if (/^#[0-9a-f]{6}$/i.test(cur)) {
                custom.value = cur;
                if (document.activeElement !== hexa) {
                    hexa.value = cur;
                    hexa.classList.remove('bad');
                }
            }
        });
        var GA = hubKey('gap'),
            TI = hubKey('titles'),
            TCn = hubKey('tagCounts');

        /* tag colours: one picker per kind, with a live preview of how the pills look */
        var prev = el('div', { class: 'tagprev', 'aria-hidden': 'true' }),
            cols = el('div', { class: 'tagcols' });
        H.TAGK.forEach(function (k) {
            prev.appendChild(el('span', { class: 'tp k-' + k[0] }, [k[1], el('i', {}, String(k[0].length + 3))]));
            var inp = el('input', { type: 'color', 'aria-label': k[1] + ' colour' });
            var cur = function () {
                var c = (H.cfg.tagColors || {})[k[0]];
                return /^#[0-9a-f]{6}$/i.test(c || '') ? c : k[3];
            };
            inp.oninput = function () {
                var o = Object.assign({}, H.cfg.tagColors);
                o[k[0]] = inp.value;
                H.set({ tagColors: o });
            };
            inp.onchange = function () {
                say('Saved');
            };
            refreshers.push(function () {
                inp.value = cur();
            });
            cols.appendChild(
                el('label', { class: 'tagcol', title: k[2] }, [inp, el('span', {}, [el('b', {}, k[1]), el('small', {}, k[2])])]),
            );
        });
        var resetCols = el(
            'button',
            {
                type: 'button',
                class: 'btn small',
                onclick: function () {
                    H.set({ tagColors: {} });
                    refreshAll();
                    say('Tag colours reset');
                },
            },
            'Reset colours',
        );

        /* your own tag types (made with "Tags > Types" in Video and Manga): listed here with a colour picker each. They live on the server, so a colour changed here
       changes everywhere (same call as the types dialog; every other field of the type is sent back unchanged) */
        var ctypes = el('div', { class: 'tagcols' });
        var TSRC = [
            ['Video', 'Video/api.php?a=types', 'Video/api.php?a=types'],
            ['Manga', 'Manga/api/tagtypes.php', 'Manga/api/tagtypes.php'],
        ];
        var ruleText = function (t) {
            var r = t.rule || '';
            return !r
                ? 'manual'
                : r === 'sign'
                  ? 'automatic: between ' + t.open + ' ' + t.close
                  : r === 'rest'
                    ? 'automatic: everything except signs and numbers'
                    : 'automatic: ' + r;
        };
        function loadTypes() {
            ctypes.textContent = 'Loading…';
            Promise.all(
                TSRC.map(function (s) {
                    return fetch(s[1], { cache: 'no-store' })
                        .then(function (r) {
                            return r.json();
                        })
                        .then(function (d) {
                            return { sec: s[0], url: s[2], types: Array.isArray(d.types) ? d.types : [] };
                        })
                        .catch(function () {
                            return { sec: s[0], types: null };
                        });
                }),
            ).then(function (all) {
                ctypes.textContent = '';
                var any = false;
                Array.prototype.slice.call(prev.querySelectorAll('.tp.own')).forEach(function (n) {
                    n.remove();
                });
                all.forEach(function (s) {
                    if (s.types === null) {
                        ctypes.appendChild(el('p', { class: 'hint' }, s.sec + ': not reachable right now.'));
                        return;
                    }
                    s.types.forEach(function (t) {
                        any = true;
                        prev.appendChild(el('span', { class: 'tp own', style: '--k:' + t.color }, [t.name, el('i', {}, String(s.sec[0]))]));
                        var inp = el('input', { type: 'color', value: t.color, 'aria-label': t.name + ' colour' });
                        inp.onchange = function () {
                            var body = new URLSearchParams({ op: 'edit', id: t.id });
                            Object.keys(t).forEach(function (k) {
                                if (k !== 'id') body.set(k, k === 'color' ? inp.value : t[k]);
                            });
                            fetch(s.url, { method: 'POST', body: body })
                                .then(function (r) {
                                    return r.json();
                                })
                                .then(function (d) {
                                    if (d.error) {
                                        say(d.error);
                                        inp.value = t.color;
                                    } else {
                                        t.color = inp.value;
                                        say('Saved: ' + t.name + ' (' + s.sec + ')');
                                        loadTypes();
                                    }
                                })
                                .catch(function () {
                                    say('Could not save (server not reachable)');
                                    inp.value = t.color;
                                });
                        };
                        ctypes.appendChild(
                            el('label', { class: 'tagcol', title: s.sec + ' type, ' + ruleText(t) }, [
                                inp,
                                el('span', {}, [el('b', {}, t.name), el('small', {}, s.sec + ' · ' + ruleText(t))]),
                            ]),
                        );
                    });
                });
                if (!any)
                    ctypes.appendChild(
                        el(
                            'p',
                            { class: 'hint' },
                            'No own types yet. Make one with Edit tags > ⚙ Types in Video or Manga: it shows up here by itself.',
                        ),
                    );
            });
        }
        loadTypes();
        var pals = el('div', { class: 'm-themes' }),
            fontl = el('div', { class: 'm-themes m-fonts' });
        H.THEMES.forEach(function (p) {
            var b = el(
                'button',
                {
                    type: 'button',
                    style: '--a:' + p[3] + ';--b:' + p[6] + ';--c:' + p[10],
                    onclick: function () {
                        H.set({ palette: p[0], theme: p[2], accent: p[10] });
                        refreshAll();
                        say('Saved');
                    },
                },
                [el('i'), p[1]],
            );
            pals.appendChild(b);
            refreshers.push(function () {
                b.classList.toggle('on', H.cfg.palette === p[0] && H.theme() === p[2]);
            });
        });
        H.FONTS.forEach(function (f) {
            var b = el(
                'button',
                {
                    type: 'button',
                    style: 'font-family:' + f[2],
                    onclick: function () {
                        H.set({ font: f[0] });
                        refreshAll();
                        say('Saved');
                    },
                },
                [el('b', {}, 'Aa'), f[1]],
            );
            fontl.appendChild(b);
            refreshers.push(function () {
                b.classList.toggle('on', H.cfg.font === f[0]);
            });
        });
        var FS = hubKey('fsize');
        return [
            grp('Colours'),
            row('Theme', 'Pick a look. It also sets the matching accent colour.', []),
            el('div', { class: 'setrow wide' }, [pals]),
            row(
                'Light or dark',
                'Auto follows your system setting. Also in the menu of every page.',
                seg(
                    [
                        ['auto', 'Auto'],
                        ['dark', 'Dark'],
                        ['light', 'Light'],
                    ],
                    T.get,
                    T.set,
                ),
            ),
            row(
                'Accent colour',
                'Used for highlights, progress and the active tab. Very dark colours are lightened so text stays readable.',
                swatch,
            ),
            grp('Font'),
            row('Font', 'Used for all text. Japanese and other scripts use your device font.', []),
            el('div', { class: 'setrow wide' }, [fontl]),
            row(
                'Text size',
                'Makes text bigger or smaller on this device.',
                seg(
                    [
                        [90, 'Small'],
                        [100, 'Normal'],
                        [112, 'Large'],
                        [125, 'Huge'],
                    ],
                    FS.get,
                    function (v) {
                        FS.set(+v);
                    },
                ),
            ),
            grp('Cards'),
            row(
                'Card size',
                'How big the thumbnails and covers are in the lists.',
                seg(
                    [
                        ['compact', 'Compact'],
                        ['normal', 'Normal'],
                        ['large', 'Large'],
                    ],
                    DE.get,
                    DE.set,
                ),
            ),
            row(
                'Spacing',
                'The gap between cards.',
                seg(
                    [
                        ['tight', 'Tight'],
                        ['normal', 'Normal'],
                        ['airy', 'Airy'],
                    ],
                    GA.get,
                    GA.set,
                ),
            ),
            row(
                'Titles under cards',
                'How much of the name shows under a card.',
                seg(
                    [
                        [0, 'Hidden'],
                        [1, '1 line'],
                        [2, '2 lines'],
                        [3, '3 lines'],
                    ],
                    TI.get,
                    function (v) {
                        TI.set(+v);
                    },
                ),
            ),
            grp('Tags'),
            row('Show counts', 'The number of items that carry each tag.', toggle(TCn.get, TCn.set)),
            row('Tag colours', 'One colour per kind of tag. Changes apply to both sections.', [prev]),
            el('div', { class: 'setrow wide' }, [cols, el('div', { class: 'ctl' }, resetCols)]),
            grp('Your own tag types'),
            row(
                'Colours of your own types',
                'Types you made with Types in Video and Manga, with their rule. A colour changed here applies everywhere.',
                [],
            ),
            el('div', { class: 'setrow wide' }, [ctypes]),
        ];
    },
});
