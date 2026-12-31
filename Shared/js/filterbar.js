/* The filter bar + panel used by BOTH Video and Manga: the sections, their order and how tags are sorted into them live here only.
   The hidden list is one per account and shared by the two.
   cfg: after (element), only () -> Set of picked tags (a function: the pages replace their set), radio () -> object, kind 'video' | 'manga',
   options() -> {tags: [[tag, count, typeName]], artist, ext, by: [[name, count]]}, changed() */
window.FilterBar = function (cfg) {
    'use strict';
    const API = '../Video/api.php?a=hidden',
        R = document.documentElement;
    const still = () =>
        R.classList.contains('nofx') || R.classList.contains('m-still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const anim = (el, frames, ms = 380, delay = 0) => {
        if (el && !still()) el.animate(frames, { duration: ms, delay, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
    };
    const E = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const SECTIONS = {
        tags: 'Tags',
        ...(cfg.kind === 'video' ? { cat: 'Categories' } : {}),
        franchise: 'Franchise',
        char: 'Characters',
        artist: 'Artists',
    };
    const RADIOS = {
        // every filter of both libraries. Duration and Quality only exist for videos (a manga has no length or resolution to filter on)
        days: [
            'Date added',
            [
                ['', 'Any time'],
                ['1', 'Last 24 hours'],
                ['7', 'Last week'],
                ['30', 'Last month'],
                ['365', 'Last year'],
            ],
        ],
        ...(cfg.kind === 'video'
            ? {
                  dur: [
                      'Duration',
                      [
                          ['', 'Any'],
                          ['0-600', 'Under 10 min'],
                          ['600-1800', '10–30 min'],
                          ['1800-3600', '30–60 min'],
                          ['3600-0', 'Over 1 hour'],
                      ],
                  ],
                  minh: [
                      'Quality',
                      [
                          ['', 'Any'],
                          ['720', '720p and up'],
                          ['1080', '1080p and up'],
                          ['2160', '4K'],
                      ],
                  ],
              }
            : {}),
        ext: ['Type', null],
        by: ['Uploaded by', null],
    };
    const sectionOf = (type) =>
        /^franchise/i.test(type) ? 'franchise' : /^(cat$|categor)/i.test(type) ? 'cat' : /^char/i.test(type) ? 'char' : 'tags'; // by the NAME of the tag's type, so it is the same in both libraries
    function group(o) {
        const g = { ...o, tags: [], cat: [], franchise: [], char: [] };
        for (const [t, c, type] of o.tags || []) g[sectionOf(type || '')].push([t, c]);
        for (const k of ['tags', 'cat', 'franchise', 'char', 'artist', 'by', 'ext'])
            if (g[k]) g[k].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
        return g;
    }
    let HID = [],
        FO = null,
        open = '',
        mode = 'only',
        find = '';
    const bar = document.createElement('div');
    bar.id = 'fbar';
    const panel = document.createElement('div');
    panel.id = 'fpanel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Filters');
    cfg.after.after(bar);
    document.body.appendChild(panel);
    const radio = cfg.radio,
        pre = (k) => (k === 'artist' ? 'artist:' : ''),
        name = (t) => t.replace(/^artist:/, '');
    const keys = () => (open === 'all' ? [...Object.keys(SECTIONS), ...Object.keys(RADIOS)] : [open]);
    const count = () => cfg.only().size + HID.length + Object.values(radio()).filter(Boolean).length;
    function paintBar() {
        // buttons are kept and only updated, so their colours can glide
        const only = cfg.only(),
            n = count();
        const list = [
            ['all', 'All filters' + (n ? ` <i>${n}</i>` : ''), n],
            ...Object.entries(SECTIONS).map(([k, l]) => [
                k,
                l,
                FO && (FO[k] || []).some(([t]) => only.has(pre(k) + t) || HID.includes(pre(k) + t)),
            ]),
            ...Object.entries(RADIOS).map(([k, [l]]) => [k, l, radio()[k]]),
            ['reset', 'Reset', 0],
        ];
        for (const [k, label, on] of list) {
            let b = bar.querySelector(`[data-p="${k}"]`);
            if (!b) {
                b = document.createElement('button');
                b.type = 'button';
                b.dataset.p = k;
                bar.appendChild(b);
            }
            if (b._h !== label) b.innerHTML = b._h = label;
            b.classList.toggle('on', !!on);
            b.classList.toggle('open', open === k);
            b.setAttribute('aria-expanded', open === k);
            if (k === 'reset') b.classList.toggle('gone', !n);
        }
    }
    function sec(k) {
        if (SECTIONS[k]) {
            const only = cfg.only();
            const list = (FO[k] || []).filter(([t]) => t.toLowerCase().includes(find)).slice(0, 200);
            return `<section><h4>${SECTIONS[k]}</h4><div class="flist">${
                list
                    .map(([t, c]) => {
                        const v = pre(k) + t;
                        return `<button type="button" data-t="${E(v)}" class="${only.has(v) ? 'only' : HID.includes(v) ? 'hide' : ''}">${E(t)}<i>${c}</i></button>`;
                    })
                    .join('') || '<small>Nothing here</small>'
            }</div></section>`;
        }
        const [label, fixed] = RADIOS[k],
            opts = fixed || [['', 'Any'], ...(FO[k] || []).map(([v, c]) => [v, v + ' (' + c + ')'])];
        return `<section><h4>${label}</h4><div class="flist">${opts.map(([v, l]) => `<button type="button" data-r="${k}" data-v="${E(v)}" class="${(radio()[k] || '') === v ? 'only' : ''}">${E(l)}</button>`).join('')}</div></section>`;
    }
    const chips = () =>
        [
            ['Only showing', [...cfg.only()], 'only'],
            ['Hidden', HID, 'hide'],
        ]
            .map(
                ([title, list, kind]) =>
                    `<div class="fchosen ${kind}"><b>${title}</b>${list.map((t) => `<button type="button" data-un="${E(t)}" title="Remove">${E(name(t))} ×</button>`).join('') || '<small>none</small>'}</div>`,
            )
            .join('');
    function build() {
        // a new panel: everything slides in
        const tagged = keys().some((k) => SECTIONS[k]);
        panel.innerHTML = `${tagged ? `<div class="fhead"><div class="fmode ${mode}"><button type="button" data-m="only" aria-pressed="${mode === 'only'}">Only show</button><button type="button" data-m="hide" aria-pressed="${mode === 'hide'}">Hide</button></div><div class="fch">${chips()}</div><input type="search" id="ffind" placeholder="Find a tag or artist"></div>` : ''}<div class="fbody">${keys().map(sec).join('')}</div><div class="fhead"><button type="button" data-done>Done</button></div>`;
        anim(panel.querySelector('.fbody'), [
            { opacity: 0, translate: '0 16px' },
            { opacity: 1, translate: '0 0' },
        ]);
        [...panel.querySelectorAll('.flist button')].slice(0, 30).forEach((b, i) =>
            anim(
                b,
                [
                    { opacity: 0, translate: '0 12px', scale: 0.85 },
                    { opacity: 1, translate: '0 0', scale: 1 },
                ],
                420,
                40 + i * 16,
            ),
        );
    }
    function update() {
        // a choice changed: patch the buttons in place (colours glide), chips pop in, the panel grows or shrinks
        if (!open || !FO || !panel.querySelector('.fbody')) return;
        const h = panel.offsetHeight,
            only = cfg.only();
        panel
            .querySelectorAll('[data-t]')
            .forEach((b) => (b.className = only.has(b.dataset.t) ? 'only' : HID.includes(b.dataset.t) ? 'hide' : ''));
        panel.querySelectorAll('[data-r]').forEach((b) => (b.className = (radio()[b.dataset.r] || '') === b.dataset.v ? 'only' : ''));
        const c = panel.querySelector('.fch');
        if (c) {
            const old = new Set([...c.querySelectorAll('[data-un]')].map((b) => b.dataset.un));
            c.innerHTML = chips();
            c.querySelectorAll('[data-un]').forEach((b) => {
                if (!old.has(b.dataset.un))
                    anim(b, [
                        { scale: 0.6, opacity: 0 },
                        { scale: 1, opacity: 1 },
                    ]);
            });
        }
        if (panel.offsetHeight !== h) anim(panel, [{ height: h + 'px' }, { height: panel.offsetHeight + 'px' }]);
    }
    function place() {
        // under the bar, and never taller than the room left below it (the Done button stayed off screen)
        if (panel.hidden) return;
        const top = Math.max(8, Math.min(bar.getBoundingClientRect().bottom + 6, innerHeight * 0.3));
        panel.style.top = top + 'px';
        panel.style.maxHeight = innerHeight - top - 10 + 'px';
    }
    addEventListener('resize', place);
    async function show(k) {
        open = open === k ? '' : k;
        find = '';
        paintBar();
        if (!open) {
            panel.hidden = true;
            return;
        } // (Shared/js/motion.js fades it out)
        try {
            FO = group(await cfg.options());
        } catch (e) {
            FO = FO || {};
        }
        if (open !== k) return;
        const was = !panel.hidden;
        panel.hidden = false;
        const h = was ? panel.offsetHeight : 0;
        build();
        paintBar();
        place();
        if (was) anim(panel, [{ height: h + 'px' }, { height: panel.offsetHeight + 'px' }]);
        else
            anim(
                panel,
                [
                    { opacity: 0, scale: 0.9, translate: '-50% -18px' },
                    { opacity: 1, scale: 1, translate: '-50% 0' },
                ],
                440,
            );
    }
    const close = () => {
        if (!open) return;
        open = '';
        panel.hidden = true;
        paintBar();
    };
    const apply = () => {
        paintBar();
        update();
        cfg.changed();
        requestAnimationFrame(place);
    };
    let chain = Promise.resolve(),
        seq = 0;
    function save() {
        // the list is filtered on the server, so the videos are asked for only after it has the new hidden list
        paintBar();
        update();
        const mine = ++seq,
            tags = JSON.stringify(HID);
        chain = chain.then(async () => {
            // one request at a time: a slow old answer must not undo a newer choice
            let d;
            try {
                d = await (await fetch(API, { method: 'POST', body: new URLSearchParams({ tags }) })).json();
            } catch (e) {}
            if (mine !== seq) return;
            if (d && d.hidden) HID = d.hidden;
            apply();
        });
    }
    function reset() {
        cfg.only().clear();
        Object.keys(radio()).forEach((k) => delete radio()[k]);
        close();
        if (HID.length) {
            HID = [];
            save();
        } else apply();
    }
    bar.onclick = (e) => {
        const b = e.target.closest('button');
        if (b) b.dataset.p === 'reset' ? reset() : show(b.dataset.p);
    };
    panel.onclick = (e) => {
        e.stopPropagation();
        const b = e.target.closest('button');
        if (!b) return;
        const d = b.dataset;
        if (d.m) {
            mode = d.m;
            const m = panel.querySelector('.fmode');
            m.className = 'fmode ' + mode;
            m.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.m === mode));
        } else if (d.t) {
            const t = d.t,
                only = cfg.only();
            if (mode === 'only') {
                only.has(t) ? only.delete(t) : only.add(t);
                if (HID.includes(t)) {
                    HID = HID.filter((x) => x !== t);
                    save();
                } else apply();
            } else {
                only.delete(t);
                HID = HID.includes(t) ? HID.filter((x) => x !== t) : [...HID, t];
                save();
            }
        } else if (d.un) {
            if (cfg.only().delete(d.un)) apply();
            else {
                HID = HID.filter((x) => x !== d.un);
                save();
            }
        } else if (d.r) {
            radio()[d.r] = d.v;
            apply();
        } else if ('done' in d) close();
    };
    panel.oninput = (e) => {
        if (e.target.id !== 'ffind') return;
        find = e.target.value.trim().toLowerCase();
        const h = panel.offsetHeight;
        panel.querySelector('.fbody').innerHTML = keys().map(sec).join('');
        if (panel.offsetHeight !== h) anim(panel, [{ height: h + 'px' }, { height: panel.offsetHeight + 'px' }], 180);
    };
    document.addEventListener('pointerdown', (e) => {
        if (!e.target.closest('#fpanel,#fbar')) close();
    });
    document.addEventListener(
        'keydown',
        (e) => {
            if (e.key === 'Escape' && open) {
                e.stopPropagation();
                close();
            }
        },
        true,
    );
    paintBar();
    const ready = fetch(API, { cache: 'no-store' })
        .then((r) => r.json())
        .then((d) => {
            HID = d.hidden || [];
            paintBar();
        })
        .catch(() => {});
    return { paint: paintBar, close, ready, hidden: () => HID };
};
