panes.push({
    id: 'speed',
    icon: 'zap',
    title: 'Speed',
    sub: 'Trade looks for speed, or let a strong PC use more of its CPU and graphics card.',
    build: function () {
        var MODES = { lite: [1, false], balanced: [2, false], max: [4, true] };
        var box = el('div', { class: 'panel' }),
            mode = ls('hub_perf', 'balanced'),
            jobs = el('div'),
            hw = el('div');
        function push(m, j, w) {
            return post({ a: 'perf', mode: m, jobs: j, hw: w ? 1 : 0 }).then(function (d) {
                say(d.error || 'Saved');
                return d;
            });
        }
        var state = { m: mode, j: MODES[mode] ? MODES[mode][0] : 2, w: MODES[mode] ? MODES[mode][1] : false };
        function applyClient(m) {
            lsSet('hub_perf', m);
            var R = document.documentElement;
            ['lite', 'balanced', 'max'].forEach(function (x) {
                R.classList.toggle('perf-' + x, x === m);
            });
            R.classList.toggle('nofx', m === 'lite' || ls('hubfx') === '0');
        }
        function drawSub() {
            jobs.innerHTML = '';
            hw.innerHTML = '';
            jobs.appendChild(
                sel(
                    [
                        [1, '1 (gentle)'],
                        [2, '2'],
                        [3, '3'],
                        [4, '4'],
                        [6, '6 (all cores)'],
                    ],
                    state.j,
                    function (v) {
                        state.j = +v;
                        push(state.m, state.j, state.w);
                    },
                ),
            );
            hw.appendChild(
                toggle(state.w, function (v) {
                    state.w = v;
                    push(state.m, state.j, state.w);
                }),
            );
        }
        var s = seg(
            [
                ['lite', 'Lite'],
                ['balanced', 'Balanced'],
                ['max', 'Max'],
            ],
            function () {
                return state.m;
            },
            function (v) {
                state.m = v;
                state.j = MODES[v][0];
                state.w = MODES[v][1];
                applyClient(v);
                push(v, state.j, state.w);
                drawSub();
            },
        );
        setTimeout(function () {
            s.querySelectorAll('button').forEach(function (b, i) {
                b.classList.toggle('on', ['lite', 'balanced', 'max'][i] === state.m);
                b.addEventListener('click', function () {
                    s.querySelectorAll('button').forEach(function (x, k) {
                        x.classList.toggle('on', k === i);
                    });
                });
            });
        }, 0);
        get().then(function (st) {
            if (st.perf) {
                state.m = st.perf.mode;
                state.j = st.perf.jobs;
                state.w = st.perf.hw;
                drawSub();
                s.querySelectorAll('button').forEach(function (b, i) {
                    b.classList.toggle('on', ['lite', 'balanced', 'max'][i] === state.m);
                });
            }
        });
        drawSub();
        box.appendChild(
            row(
                'Speed profile',
                "Lite = no blur / animations, for phones and old devices (this device). Balanced = the normal look. Max = everything on, and the server uses more of the PC. The profile changes this device's look and the server's thumbnail work.",
                s,
            ),
        );
        var OWN = !(window.HubAU && HubAU.acct && HubAU.acct.role && HubAU.acct.role !== 'owner'); // how many ffmpeg runs / hardware decoding = how the SERVER works: the owner's
        if (OWN)
            box.appendChild(
                row(
                    'Thumbnails at the same time',
                    'How many ffmpeg runs may make thumbnails in parallel. Seek-bar previews use one separate slot and never hold up a thumbnail. Your Core i5-8600 has 6 cores: 3-4 is a good value.',
                    jobs,
                ),
            );
        if (OWN)
            box.appendChild(
                row(
                    'Use the graphics card for ffmpeg',
                    'Lets ffmpeg decode video on the graphics card when making thumbnails and previews. The right decoder is picked automatically (NVIDIA CUDA, AMD / Intel VAAPI or QSV, Apple VideoToolbox, Windows auto). Every thumbnail also tries the CPU, so a file or card that cannot decode it still gets its picture.',
                    hw,
                ),
            );
        return [
            box,
            el('p', {
                class: 'note',
                html: 'For the biggest PHP speed-up on XAMPP (Windows) open <code>php.ini</code> and set <code>opcache.enable=1</code>, <code>opcache.memory_consumption=256</code>, <code>realpath_cache_size=4096K</code>, <code>realpath_cache_ttl=600</code>, then restart Apache.',
            }),
        ];
    },
});
