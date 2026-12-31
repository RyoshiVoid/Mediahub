/* Named timestamps: dots on the seek bar and a clickable list; the owner adds and removes them. Uses app.js globals v, cur, fmt. */
(function () {
    'use strict';
    const owner = !!(window.HubAU && HubAU.acct && HubAU.acct.role === 'owner');
    const make = (tag, props) => Object.assign(document.createElement(tag), props);
    const css = make('style', {
        textContent:
            '#stbox{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}#stbox button,#stbox input{font:inherit;color:inherit;background:rgba(127,127,127,.18);border:0;border-radius:10px;padding:6px 10px}#stmarks{position:absolute;inset:0;pointer-events:none;z-index:2}#stmarks i{position:absolute;top:50%;width:6px;height:6px;margin:-3px;border-radius:50%;background:#facc15}',
    });
    const box = make('div', { id: 'stbox' }),
        marks = make('div', { id: 'stmarks' });
    const hov = make('div', { id: 'sthov', hidden: true }),
        bar = document.getElementById('seekw');
    css.textContent +=
        '#sthov{position:absolute;left:0;right:0;top:calc(100% + 4px);height:0;pointer-events:none;z-index:6}#sthov[hidden]{display:none}#sthov span{position:absolute;top:0;white-space:nowrap;background:rgba(0,0,0,.88);color:#fff;border-radius:8px;padding:3px 7px;font-size:.75rem}#sthov span.on{background:#facc15;color:#000;z-index:1}';
    bar.append(hov);
    const over = (e) => {
        hov.hidden = !list.length;
        const r = bar.getBoundingClientRect(),
            at = ((e.clientX - r.left) / r.width) * (v.duration || 0);
        const ends = []; // each label sits under its own spot on the timeline; labels that would overlap drop a row
        [...hov.children].forEach((c, i) => {
            const w = c.offsetWidth,
                mid = v.duration ? Math.min(1, list[i].t / v.duration) * r.width : 0,
                left = Math.max(0, Math.min(r.width - w, mid - w / 2));
            let row = ends.findIndex((end) => end + 4 <= left);
            if (row < 0) row = ends.length;
            ends[row] = left + w;
            c.style.left = left + 'px';
            c.style.top = row * 24 + 'px';
        });
        let n = -1;
        list.forEach((s, i) => {
            if (s.t <= at) n = i;
        });
        [...hov.children].forEach((c, i) => c.classList.toggle('on', i === n));
    };
    ['pointermove', 'pointerdown'].forEach((t) => bar.addEventListener(t, over));
    ['pointerleave', 'pointerup', 'pointercancel'].forEach((t) =>
        bar.addEventListener(t, (e) => {
            if (t === 'pointerleave' || e.pointerType === 'touch') hov.hidden = true;
        }),
    );
    document.head.append(css);
    document.getElementById('opts').after(box);
    document.getElementById('seekw').append(marks);
    let id = 0,
        list = [];
    function draw() {
        box.textContent = '';
        marks.textContent = '';
        hov.textContent = '';
        if (!list.length) hov.hidden = true;
        list.forEach((s) => hov.append(make('span', { textContent: fmt(s.t) + '  ' + s.label })));
        list.forEach((s) => {
            box.append(
                make('button', {
                    type: 'button',
                    textContent: fmt(s.t) + '  ' + s.label,
                    onclick: () => {
                        v.currentTime = s.t;
                        v.play().catch(() => {});
                    },
                }),
            );
            if (owner)
                box.append(
                    make('button', { type: 'button', textContent: '×', title: 'Remove ' + s.label, onclick: () => send({ del: s.k }) }),
                );
            if (v.duration) {
                const m = make('i', {});
                m.style.left = Math.min(100, (s.t / v.duration) * 100) + '%';
                marks.append(m);
            }
        });
        if (!owner || !id) return;
        const name = make('input', { placeholder: 'Name this moment', maxLength: 80 });
        const add = () => {
            if (name.value.trim()) send({ t: Math.floor(v.currentTime), label: name.value });
        };
        name.onkeydown = (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') add();
        };
        name.onkeyup = name.onkeypress = (e) => e.stopPropagation();
        box.append(name, make('button', { type: 'button', textContent: '+ Timestamp at current time', onclick: add }));
    }
    function take(r, forId) {
        if (forId !== id) return;
        if (r.error) {
            alert(r.error);
            return;
        }
        list = r.list;
        draw();
    }
    function send(data) {
        const at = id;
        fetch('stamps.php', { method: 'POST', body: new URLSearchParams(Object.assign({ id: at }, data)) })
            .then((r) => r.json())
            .then((r) => take(r, at))
            .catch(() => alert('Could not save'));
    }
    function check() {
        const now = cur ? cur.id : 0;
        if (now === id) return;
        id = now;
        list = [];
        draw();
        if (now)
            fetch('stamps.php?id=' + now)
                .then((r) => r.json())
                .then((r) => take(r, now))
                .catch(() => {});
    }
    ['loadstart', 'timeupdate'].forEach((n) => v.addEventListener(n, check));
    v.addEventListener('loadedmetadata', () => {
        check();
        draw();
    });
})();
