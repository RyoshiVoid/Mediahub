panes.push({
    id: 'loading',
    icon: 'activity',
    title: 'Loading',
    sub: 'How thumbnails, manga pages and video previews load on THIS device. For slow connections. Saved in this browser only, every device picks its own.',
    build: function () {
        var HL = window.HubLoad;
        if (!HL) return [el('p', { class: 'note' }, 'Shared/js/loadmode.php did not load.')];
        var box = el('div', { class: 'panel' }),
            info = el('p', { class: 'note' }),
            st = HL.state(),
            preset = st.preset,
            vals = Object.assign({}, st.effective);
        delete vals.preset;
        function base(p) {
            return p === 'auto' ? HL.PRESETS[HL.hint() ? 'slow' : 'normal'] : HL.PRESETS[p];
        }
        function persist(note) {
            HL.save(preset, preset === 'custom' ? vals : null);
            say(note || 'Saved. Pages that are already open need a reload');
        }
        // fix() turns on whatever the chosen option needs, so no dropdown is ever dead (it returns a sentence for the toast)
        function set(k, conv, fix) {
            return function (v) {
                vals[k] = conv ? conv(v) : v;
                var note = fix ? fix() : '';
                preset = 'custom';
                persist(note);
                draw();
            };
        }
        function needSeq() {
            if (vals.pages !== 'seq') {
                vals.pages = 'seq';
                return 'Saved. "One after another" was turned on too, this needs it';
            }
            return '';
        }
        function nums(a, b) {
            var o = [];
            for (var i = a; i <= b; i++) o.push([i, i === 1 ? '1 (gentlest)' : String(i)]);
            return o;
        }
        function draw() {
            box.innerHTML = '';
            box.appendChild(
                row(
                    'Profile',
                    "Automatic = normal, except when the server's Data saver is on for this device (your friends) or the browser asks to save data. Changing any detail below turns the profile into Custom.",
                    sel(
                        [
                            ['auto', 'Automatic'],
                            ['normal', 'Normal'],
                            ['slow', 'Slow connection'],
                            ['veryslow', 'Very slow'],
                            ['custom', 'Custom'],
                        ],
                        preset,
                        function (v) {
                            if (v !== 'custom') vals = Object.assign({}, base(v));
                            preset = v;
                            persist();
                            draw();
                        },
                    ),
                ),
            );
            box.appendChild(
                row(
                    'Thumbnails',
                    'Covers and video thumbnails. "Only what I see" waits until a card is on screen and then loads them in order, top to bottom, instead of everything at once. "Mouse over" keeps a grey box until you point at the card (a touch screen has no mouse, so it works like the option above).',
                    sel(
                        [
                            ['normal', 'Normal (the browser decides)'],
                            ['view', 'Only what I see, a few at a time'],
                            ['hover', 'Only when the mouse is over the card'],
                            ['off', 'Never (titles only)'],
                        ],
                        vals.thumbs,
                        set('thumbs'),
                    ),
                ),
            );
            var tp = sel(
                nums(1, 4),
                vals.thumbPar,
                set('thumbPar', Number, function () {
                    if (vals.thumbs === 'normal') {
                        vals.thumbs = 'view';
                        return 'Saved. Thumbnails switched to "Only what I see", that is what this number controls';
                    }
                    return '';
                }),
            );
            box.appendChild(
                row(
                    'Thumbnails downloaded at once',
                    'How many pictures this browser asks for together (not the same as the ffmpeg setting under Speed). On a 50-100 KB/s line 1 or 2 is best: the first covers appear sooner and nothing fights for the line.',
                    tp,
                ),
            );
            box.appendChild(
                row(
                    'Manga pages',
                    '"One after another" downloads the pages of a chapter in order, starting at the page you are on and going to the end. Each page shows whether it is waiting, loading or failed (tap a failed page to try again), and a small bar at the bottom counts them. Pages are kept compressed, so memory use stays as it is.',
                    sel(
                        [
                            ['normal', 'Normal (the browser decides)'],
                            ['seq', 'One after another'],
                        ],
                        vals.pages,
                        set('pages', null, function () {
                            if (vals.pages !== 'seq' && vals.gate) {
                                vals.gate = 0;
                                return 'Saved. The loading screen was turned off too, it needs "One after another"';
                            }
                            return '';
                        }),
                    ),
                ),
            );
            var pp = sel(nums(1, 5), vals.pagePar, set('pagePar', Number, needSeq));
            var gt = sel(
                [
                    [1, 'On'],
                    [0, 'Off'],
                ],
                vals.gate ? 1 : 0,
                set('gate', Number, function () {
                    return vals.gate ? needSeq() : '';
                }),
            );
            box.appendChild(
                row(
                    'Pages downloaded at once',
                    'Several downloads share the same line, so more is not faster on a slow connection. 1-2 shows the first page soonest; 3-5 only helps when the line is fast but far away.',
                    pp,
                ),
            );
            box.appendChild(
                row(
                    'Loading screen when a chapter opens',
                    'Shows "Loading", how many pages are in (for example 0 / 24 pages) and a "Skip loading" button, and goes away by itself when every page is there. Skipping keeps loading in the background, and each page that is still coming shows its own progress. Choosing On also turns on "One after another" (it needs it).',
                    gt,
                ),
            );
            box.appendChild(
                row(
                    'Video hover preview',
                    'Pointing at (or holding) a video thumbnail plays the WHOLE video muted. On a slow line that downloads the video before you even decide to watch it.',
                    sel(
                        [
                            [1, 'On'],
                            [0, 'Off (recommended on slow lines)'],
                        ],
                        vals.vprev ? 1 : 0,
                        set('vprev', Number),
                    ),
                ),
            );
            box.appendChild(
                row(
                    'Video seek-bar preview',
                    'Moving over the seek bar normally shows the picture at that moment (one large preview image, or a second copy of the video). "Time only" skips both.',
                    sel(
                        [
                            ['frames', 'Picture and time'],
                            ['time', 'Time only'],
                        ],
                        vals.vseek,
                        set('vseek'),
                    ),
                ),
            );
            box.appendChild(
                row(
                    'Video compression',
                    'Which file the player uses. "Light copy when there is one" plays a 720p copy of about 3 Mbit/s whenever the server has made one for that video (you make it from the player settings, under Quality); videos without a copy play as the original. Each video can still be switched in its own player settings (Compression).',
                    sel(
                        [
                            ['orig', 'Original file'],
                            ['lite', 'Light copy when there is one'],
                        ],
                        vals.vq,
                        set('vq'),
                    ),
                ),
            );
            box.appendChild(
                row(
                    'Video loading panel',
                    'A panel over the player that says "Loading" or "Buffering", how many seconds are buffered and how much of the video is downloaded. It only appears when playback really waits for data.',
                    sel(
                        [
                            [1, 'On'],
                            [0, 'Off'],
                        ],
                        vals.vload ? 1 : 0,
                        set('vload', Number),
                    ),
                ),
            );
            box.appendChild(
                row(
                    'Wait before playing',
                    'Press play (or run out of data while playing) and the video waits until this many seconds are buffered, then continues by itself, so it does not stutter. "Play now" skips the wait. Off = start at once like a normal player.',
                    sel(
                        [
                            [0, 'Off'],
                            [10, '10 seconds'],
                            [15, '15 seconds'],
                            [20, '20 seconds'],
                            [30, '30 seconds'],
                            [60, '1 minute'],
                            [120, '2 minutes'],
                        ],
                        vals.vbuf,
                        set('vbuf', Number),
                    ),
                ),
            );
            box.appendChild(
                row(
                    'Preview',
                    'See the loading screens right now, however fast your connection is: the chapter loading screen with a page that is still coming, and the video panel that waits for the buffer.',
                    [
                        btn('Chapter loading', function () {
                            HL.preview('chapter');
                        }),
                        ' ',
                        btn('Video buffering', function () {
                            HL.preview('video');
                        }),
                    ],
                ),
            );
            var h = HL.hint();
            info.textContent =
                preset === 'auto'
                    ? h
                        ? 'Automatic: this device is treated as slow because ' + h + '.'
                        : 'Automatic: nothing says this device is slow, so everything loads normally.'
                    : '';
        }
        draw();
        return [
            box,
            info,
            el('p', {
                class: 'note',
                html: 'Tip for a slow upload: also open <b>Data saver</b> (smaller pictures from the server). These two work together: the Data saver makes each file smaller, Loading decides when and in what order the files are fetched.',
            }),
        ];
    },
});
