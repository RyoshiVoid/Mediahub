/* Time steps (intro / recap / ending / preview): "Skip intro" button, auto skip, coloured parts on the seek bar and the editor.
   Loaded after app.js and uses its globals: v, cur, $, toast, fmt, esc, next. Server: segments.php */
(function () {
    'use strict';
    const stage = $('#stage'),
        opts = $('#opts');
    const NAME = { intro: 'Intro', recap: 'Recap', ending: 'Ending', preview: 'Preview' };
    let list = [],
        eps = [],
        vid = 0,
        shown = null,
        busy = false,
        last = 0;
    const done = new Set(); // auto skip works once per part and per opening, so you can rewind into an intro and watch it
    let autoSkip = false;
    try {
        autoSkip = localStorage.getItem('vsegauto') === '1';
    } catch (e) {}

    const el = (html) => {
        const t = document.createElement('template');
        t.innerHTML = html.trim();
        return t.content.firstChild;
    };
    const skipBtn = el('<button id="segskip" type="button" hidden></button>');
    stage.appendChild(skipBtn);
    const marks = el('<div id="segmarks"></div>');
    $('#seekw').appendChild(marks);
    const openBtn = el('<button id="segbtn" type="button" aria-expanded="false" title="Intro / ending times">⏭ Intro / ending</button>');
    opts.insertBefore(openBtn, $('#bmp'));
    const panel = el(`<div id="segp" hidden>
    <div id="seglist"></div>
    <div class="segrow segform">
      <select id="segk" aria-label="Kind">${Object.keys(NAME)
          .map((k) => `<option value="${k}">${NAME[k]}</option>`)
          .join('')}</select>
      <input id="sega" placeholder="start 0:00" aria-label="Start time" autocomplete="off"><button type="button" data-now="sega" title="Use the current time">Now</button>
      <input id="segb" placeholder="end 1:30" aria-label="End time" autocomplete="off"><button type="button" data-now="segb" title="Use the current time">Now</button>
      <button type="button" id="segsave">Add</button>
    </div>
    <div class="segrow">
      <label><input type="checkbox" id="segauto"> Skip automatically</label>
      <button type="button" id="segdet" title="Finds the music that repeats in the episodes of this folder">Auto-detect folder</button>
      <button type="button" id="segch" title="Read the chapters stored inside the video file">Read chapters</button>
      <button type="button" id="segcopy" title="Use these times for every video of this folder">Copy to folder</button>
    </div>
    <small id="segmsg" aria-live="polite"></small>
  </div>`);
    opts.insertBefore(panel, $('#bmp'));
    const q = (s) => panel.querySelector(s);
    let editing = '';

    const post = async (o) => {
        try {
            return await (await fetch('segments.php', { method: 'POST', body: new URLSearchParams(o) })).json();
        } catch (e) {
            return { error: 'The server did not answer' };
        }
    };
    const parse = (s) => {
        s = String(s).trim().replace(',', '.');
        if (!/^(\d+:){0,2}\d+(\.\d+)?$/.test(s)) return NaN;
        return s.split(':').reduce((a, x) => a * 60 + +x, 0);
    };
    const clock = (t) => {
        const m = Math.floor(t / 60),
            s = Math.round((t - m * 60) * 10) / 10;
        return m + ':' + (s < 10 ? '0' : '') + s;
    };

    function resetForm() {
        editing = '';
        q('#sega').value = q('#segb').value = '';
        q('#segsave').textContent = 'Add';
    }
    function paint() {
        const d = v.duration > 0 ? v.duration : 0;
        marks.innerHTML = d
            ? list
                  .map(
                      (x) =>
                          `<i class="${x.k}" style="left:${Math.min(100, (x.a / d) * 100)}%;width:${(Math.max(0, Math.min(d, x.b) - x.a) / d) * 100}%"></i>`,
                  )
                  .join('')
            : '';
        q('#seglist').innerHTML =
            list
                .map(
                    (x) =>
                        `<div class="segrow" data-i="${x.i}"><b class="${x.k}">${NAME[x.k] || x.k}</b><button type="button" class="seggo" title="Jump there">${clock(x.a)} – ${clock(x.b)}</button><small>${x.src === 'audio' ? 'detected' : x.src === 'chapter' ? 'from chapters' : ''}</small><button type="button" class="seged">Edit</button><button type="button" class="segdel" aria-label="Delete">×</button></div>`,
                )
                .join('') ||
            '<small>No time steps yet. Play to the start of the intro and press “Now”, do the same at its end, then “Add”.</small>';
        tick();
    }
    function set(r) {
        if (r.error) {
            q('#segmsg').textContent = '⚠ ' + r.error;
            return false;
        }
        if (r.segments) {
            list = r.segments;
            paint();
        }
        return true;
    }
    async function load(id) {
        let r = {};
        try {
            r = await (await fetch('segments.php?id=' + id)).json();
        } catch (e) {}
        if (id !== vid) return;
        list = r.segments || [];
        eps = r.episodes || [];
        paint();
    }
    function sync() {
        // another video (or the player closed)
        const id = cur ? cur.id : 0;
        done.clear();
        last = 0;
        if (id === vid) return;
        vid = id;
        list = [];
        eps = [];
        resetForm();
        q('#segmsg').textContent = '';
        paint();
        if (id) load(id);
    }
    const jump = (x) => {
        done.add(x.i);
        if (x.k === 'ending' && v.duration - x.b < 3) next();
        else v.currentTime = Math.min(v.duration || x.b, x.b);
    };
    function tick() {
        const t = v.currentTime,
            x = list.find((x) => t >= x.a && t < x.b - 1) || null;
        // auto skip only when playback runs into the part, not when you drag the slider into the middle of it
        if (x && autoSkip && !v.paused && !done.has(x.i) && t - x.a < 1.5 && t >= last && t - last < 3) {
            last = t;
            toast('Skipped ' + NAME[x.k].toLowerCase());
            jump(x);
            return;
        }
        last = t;
        shown = x;
        skipBtn.hidden = !x;
        if (x) skipBtn.textContent = 'Skip ' + NAME[x.k].toLowerCase() + ' ▸';
    }
    v.addEventListener('timeupdate', tick);
    ['loadstart', 'emptied'].forEach((e) => v.addEventListener(e, sync));
    ['loadedmetadata', 'durationchange'].forEach((e) => v.addEventListener(e, paint));
    skipBtn.onclick = (e) => {
        e.stopPropagation();
        if (shown) jump(shown);
    };
    ['click', 'dblclick', 'pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach((t) =>
        skipBtn.addEventListener(t, (e) => e.stopPropagation()),
    ); // the video's tap gestures must not react

    openBtn.onclick = () => {
        panel.hidden = !panel.hidden;
        openBtn.setAttribute('aria-expanded', String(!panel.hidden));
    };
    panel.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && e.target.tagName === 'INPUT') q('#segsave').click();
    }); // typing must not control the player
    q('#segauto').checked = autoSkip;
    q('#segauto').onchange = (e) => {
        autoSkip = e.target.checked;
        try {
            localStorage.setItem('vsegauto', autoSkip ? '1' : '0');
        } catch (x) {}
    };
    panel.addEventListener('click', async (e) => {
        const b = e.target.closest('button');
        if (!b || busy) return;
        const id = vid;
        if (b.dataset.now) {
            q('#' + b.dataset.now).value = clock(v.currentTime);
            return;
        }
        const row = b.closest('[data-i]'),
            x = row && list.find((k) => k.i === row.dataset.i);
        if (b.classList.contains('seggo')) {
            done.add(x.i);
            v.currentTime = x.a;
            return;
        }
        if (b.classList.contains('seged')) {
            editing = x.i;
            q('#segk').value = x.k;
            q('#sega').value = clock(x.a);
            q('#segb').value = clock(x.b);
            q('#segsave').textContent = 'Save';
            return;
        }
        q('#segmsg').textContent = '';
        if (b.classList.contains('segdel')) {
            const r = await post({ op: 'delete', id, i: x.i });
            if (id === vid) {
                set(r);
                resetForm();
            }
            return;
        }
        if (b.id === 'segsave') {
            const a = parse(q('#sega').value),
                z = parse(q('#segb').value);
            if (isNaN(a) || isNaN(z)) {
                q('#segmsg').textContent = 'Type times like 1:30 (or press “Now”).';
                return;
            }
            const r = await post({ op: editing ? 'edit' : 'add', id, i: editing, k: q('#segk').value, a, b: z });
            if (id === vid && set(r)) resetForm();
        } else if (b.id === 'segch') {
            const r = await post({ op: 'chapters', id });
            if (id === vid) set(r);
        } else if (b.id === 'segcopy') {
            const r = await post({ op: 'copy', id });
            if (id === vid && set(r)) q('#segmsg').textContent = 'Copied to ' + r.count + ' other video(s).';
        } else if (b.id === 'segdet') {
            if (eps.length < 2) {
                q('#segmsg').textContent = 'Auto-detect needs at least 2 episodes in the same folder.';
                return;
            }
            const all = eps.slice();
            busy = true;
            b.disabled = true;
            let err = '';
            for (let n = 0; n < all.length && !err; n++) {
                q('#segmsg').textContent = `Listening to episode ${n + 1} of ${all.length}…`;
                const r = await post({ op: 'fingerprint', id: all[n] });
                err = r.error || '';
            }
            if (!err) {
                q('#segmsg').textContent = 'Comparing…';
                const r = await post({ op: 'detect', id });
                err = r.error || '';
                if (!err) {
                    if (id === vid) set(r);
                    q('#segmsg').textContent = r.count
                        ? `Found times in ${r.count} of ${all.length} episodes. Check them once.`
                        : 'No repeating intro / ending found.';
                }
            }
            if (err) q('#segmsg').textContent = '⚠ ' + err;
            busy = false;
            b.disabled = false;
        }
    });
    sync();
})();
