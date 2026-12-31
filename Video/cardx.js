/* The ⋯ drawer on every thumbnail, and the Info dialog (Info: every fact about the video, like the Info of the Manga section).
   Uses the globals of app.js / pplus.js: V, SEL, setSel, paintSel, toggleFav, openEdit, esc, fmt, mb, cantPlay, whyNot, VQueueAdd. */
let cmenu = null,
    cmenuFor = 0,
    vinfoTok = 0;
const cmIc = (d) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
function closeCardMenu() {
    if (!cmenu) return;
    cmenu.remove();
    cmenu = null;
    cmenuFor = 0;
    document.querySelectorAll('.cmore.open').forEach((b) => b.classList.remove('open'));
}
function favPop(btn, on) {
    // a heart jumps up on the thumbnail
    const R = document.documentElement,
        th = btn.closest('.th');
    if (!th || R.classList.contains('nofx') || R.classList.contains('m-still') || R.dataset.mpop === 'off') return;
    const h = document.createElement('i');
    h.className = 'm-heart' + (on ? '' : ' off');
    h.innerHTML = '<svg class="ic"><use href="#i-heart"/></svg>';
    th.appendChild(h);
    h.animate(
        [
            { opacity: 0, scale: 0.3 },
            { opacity: 1, scale: 1.25, offset: 0.3 },
            { opacity: 1, scale: 1, offset: 0.65 },
            { opacity: 0, scale: 1, translate: '0 -18px' },
        ],
        { duration: 900, easing: 'ease-out' },
    ).onfinish = () => h.remove();
}
function openCardMenu(btn) {
    const id = +btn.dataset.id,
        x = V[id];
    if (!x) return;
    if (cmenu && cmenuFor === id) {
        closeCardMenu();
        return;
    }
    closeCardMenu();
    cmenuFor = id;
    btn.classList.add('open');
    const m = document.createElement('div');
    m.className = 'cmenu glass';
    m.setAttribute('role', 'menu');
    const item = (ico, label, fn, cls) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'menuitem');
        b.className = cls || '';
        b.innerHTML = (ico.startsWith('<') ? cmIc(ico) : `<svg class="ic"><use href="#i-${ico}"/></svg>`) + `<span>${label}</span>`;
        b.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            closeCardMenu();
            fn();
        };
        m.appendChild(b);
    };
    item(
        'heart',
        x.fav ? 'Unfavorite' : 'Favorite',
        () => {
            favPop(btn, !x.fav);
            toggleFav(id);
        },
        x.fav ? 'on' : '',
    );
    item('pencil', 'Edit', () => openEdit(id));
    item('info', 'Info', () => openVInfo(id));
    if (window.VQueueAdd) {
        item('<path d="M12 5v14M5 12h14"/>', 'Queue', () => VQueueAdd(id, x.name, false));
        item('skip-forward', 'Play next', () => VQueueAdd(id, x.name, true));
    }
    item('<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 12.5l3 3 5-6"/>', 'Select', () => {
        setSel(true);
        SEL.add(id);
        selLast = id;
        paintSel();
    });
    item('external-link', 'Open in a new tab', () => window.open(location.pathname + '#v' + id, '_blank'));
    document.body.appendChild(m);
    cmenu = m;
    const r = btn.getBoundingClientRect(),
        w = m.offsetWidth,
        h = m.offsetHeight;
    let left = Math.max(8, Math.min(innerWidth - w - 8, r.left)),
        top = r.bottom + 6;
    if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 6);
    m.style.left = left + 'px';
    m.style.top = top + 'px';
    requestAnimationFrame(() => m.classList.add('show'));
}
document.addEventListener(
    'pointerdown',
    (e) => {
        if (cmenu && !e.target.closest('.cmenu,.cmore')) closeCardMenu();
    },
    true,
);
document.addEventListener(
    'keydown',
    (e) => {
        if (cmenu && e.key === 'Escape') {
            e.stopPropagation();
            closeCardMenu();
        }
    },
    true,
);
addEventListener('scroll', closeCardMenu, { passive: true });
addEventListener('resize', closeCardMenu);

/* ---------- Info ---------- */
const viKb = (b) => (b >= 1e6 ? (b / 1e6).toFixed(b >= 1e7 ? 0 : 1) + ' Mb/s' : Math.round(b / 1000) + ' kb/s');
const viDate = (s) =>
    s
        ? new Date(s * 1000).toLocaleString(undefined, {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
          })
        : '-';
const viLen = (s) => {
    s = Math.round(s);
    const h = Math.floor(s / 3600),
        m = Math.floor((s % 3600) / 60);
    return (h ? h + ' h ' : '') + m + ' min ' + (s % 60) + ' s';
};
const viRow = (k, v) =>
    v == null || v === '' ? '' : `<div class="irow"><span>${esc(k)}</span><b>${typeof v === 'object' ? v.html : esc(v)}</b></div>`;
function vinfoHTML(d, x) {
    let h =
        viRow('Name', d.name) +
        viRow('Folder', d.folder || '(library root)') +
        viRow('Container', d.container) +
        viRow('Size on disk', mb(d.size) + ' (' + Number(d.size).toLocaleString() + ' bytes)') +
        viRow('Length', d.dur > 0 ? viLen(d.dur) : null) +
        viRow('Overall bitrate', d.bitrate ? viKb(d.bitrate) : null) +
        viRow('Modified', viDate(d.mtime)) +
        viRow('Chapters', d.chapters || null);
    const vs = d.video || [];
    vs.forEach((v, i) => {
        h +=
            `<p class="ihead">Video${vs.length > 1 ? ' ' + (i + 1) : ''}</p>` +
            viRow(
                'Resolution',
                v.w ? v.w + ' × ' + v.h + (v.h >= 2160 ? ' (4K)' : v.h >= 1080 ? ' (Full HD)' : v.h >= 720 ? ' (HD)' : '') : null,
            ) +
            viRow('Aspect ratio', v.dar) +
            viRow('Frame rate', v.fps ? v.fps + ' fps' : null) +
            viRow('Codec', [v.codec, v.profile].filter(Boolean).join(' · ')) +
            viRow('Colour', [v.pix, v.bits ? v.bits + '-bit' : '', v.hdr].filter(Boolean).join(' · ')) +
            viRow('Bitrate', v.br ? viKb(v.br) : null);
    });
    const as = d.audio || [];
    if (as.length) {
        h += `<p class="ihead">Audio · ${as.length} track${as.length === 1 ? '' : 's'}</p>`;
        as.forEach((a) => {
            h += viRow(
                [a.lang, a.title].filter(Boolean).join(' · ') || 'Track',
                [a.codec, a.ch, a.hz ? a.hz + ' Hz' : '', a.br ? viKb(a.br) : ''].filter(Boolean).join(' · '),
            );
        });
    }
    const ss = d.subs_in || [],
        sf = d.subs_files || [];
    if (ss.length || sf.length) {
        h += `<p class="ihead">Subtitles</p>`;
        ss.forEach((s) => {
            h += viRow([s.lang, s.title].filter(Boolean).join(' · ') || 'Track', s.codec + ' · inside the file');
        });
        sf.forEach((f) => {
            h += viRow('File', f);
        });
    }
    h +=
        `<p class="ihead">In your library</p>` +
        viRow('Favourite', d.fav ? 'Yes' + (d.fav.status ? ' · ' + d.fav.status : '') : 'No') +
        viRow(
            'Your tags',
            (d.tags || []).length
                ? d.tags.map((t) => '#' + esc(t)).join('  ') && { html: d.tags.map((t) => '#' + esc(t)).join('  ') }
                : 'none',
        ) +
        viRow('From the folder name', (d.ftags || []).length ? { html: d.ftags.map((t) => '#' + esc(t)).join('  ') } : null);
    h += `<p class="ihead">In this browser</p>` + viRow('Plays here', cantPlay(x) ? { html: '⚠ ' + esc(whyNot(x)) } : 'Yes');
    if (!d.probed)
        h += `<p class="hint" style="margin-top:10px">${d.noprobe ? 'ffprobe is not installed, so only what the library knows is shown.' : 'The file could not be read in detail.'}</p>`;
    h += `<p class="ihead">Location</p><div class="irow"><b style="text-align:left;opacity:.75;font-weight:500">${esc(d.path)}</b></div>`;
    return h;
}
async function openVInfo(id) {
    const body = $('#vibody'),
        tok = ++vinfoTok,
        x = V[id] || {};
    $('#visub').textContent = x.name || '';
    body.innerHTML = '<p class="hint">Reading the file…</p>';
    $('#vimodal').hidden = false;
    setTimeout(() => $('#viclose').focus(), 30);
    let d;
    try {
        d = await (await fetch('api.php?a=info&id=' + id)).json();
    } catch (e) {
        d = { error: 'Network error' };
    }
    if (tok !== vinfoTok) return;
    body.innerHTML = !d || d.error ? `<p class="hint">${esc(d?.error || 'No info for this video')}</p>` : vinfoHTML(d, x);
}
const closeVInfo = () => {
    vinfoTok++;
    document.activeElement?.blur?.();
    $('#vimodal').hidden = true;
};
$('#viclose').onclick = closeVInfo;
$('#vimodal').onclick = (e) => {
    if (e.target === $('#vimodal')) closeVInfo();
};
$('#vimodal').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closeVInfo();
});
