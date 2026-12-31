/* ---------- editor: name, tags (the ones it already has), favorite, with ( ) and [ ] suggestions ---------- */
const modal = $('modal'),
    mname = $('mname'),
    msugs = $('msugs');
let EN = null,
    MT = [];
const fillStatus = (sel) => {
    $('mstatus').innerHTML =
        '<option value="">(no tag)</option>' +
        MSTATUS.map((s) => `<option value="${esc(s)}"${s === sel ? ' selected' : ''}>${esc(s)}</option>`).join('');
};
const drawMT = () => {
    const p = parseName(mname.value);
    const auto = [
        ...p.lang.map((t) => ['🌐', t]),
        ...p.cat.map((t) => ['📂', t]),
        ...p.tag.map((t) => ['#', t]),
        ...p.other.map((t) => ['🏷', t]),
        ...p.character.map((t) => ['👤', t]),
    ];
    $('mtagl').innerHTML =
        auto.map(([i, t]) => `<span class="auto" title="comes from the name">${i} ${esc(t)}</span>`).join('') +
            MT.map((t) => `<span>⭐ ${esc(t)} <u data-t="${esc(t)}">×</u></span>`).join('') || '<em>no tags</em>';
};
async function openEditor(p) {
    const info = await getJSON('api/state.php?a=info&path=' + q(p));
    if (info.error || !('manual' in info)) {
        toast('Could not load that folder - check the connection and try again.');
        return;
    } // (saving from an empty editor used to delete its favorite + tags)
    EN = { path: p };
    mname.value = disp(p.split('/').pop());
    $('martist').value = info.artist || '';
    MT = [...(info.manual || [])];
    $('mfav').checked = !!info.fav;
    fillStatus(info.fav ? info.fav.s : '');
    $('mstatus').disabled = !info.fav;
    drawMT();
    msugs.innerHTML = '';
    $('merr').textContent = '';
    $('mnewtag').value = '';
    modal.hidden = false;
    mname.focus();
    if (!NAMES) {
        NAMES = await getJSON('api/names.php');
        if (!NAMES.paren) NAMES = { paren: [], bracket: [], brace: [] };
    }
}
function sugCheck() {
    const pos = mname.selectionStart,
        m = mname.value.slice(0, pos).match(/([({\[])([^()\[\]{}]*)$/);
    if (!m || !NAMES) {
        msugs.innerHTML = '';
        return;
    }
    const t = m[2].trim().toLowerCase(),
        list = (m[1] === '(' ? NAMES.paren : m[1] === '[' ? NAMES.bracket : NAMES.brace) || [];
    msugs.dataset.start = pos - m[0].length;
    msugs.dataset.open = m[1];
    msugs.innerHTML = list
        .filter((x) => x.toLowerCase().includes(t))
        .slice(0, 10)
        .map((x) => `<button type="button" data-v="${esc(x)}">${esc(x)}</button>`)
        .join('');
}
['input', 'keyup', 'click'].forEach((t) =>
    mname.addEventListener(t, () => {
        drawMT();
        sugCheck();
    }),
);
msugs.addEventListener('pointerdown', (e) => e.preventDefault());
msugs.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const open = msugs.dataset.open,
        close = open === '(' ? ')' : open === '[' ? ']' : '}',
        start = +msugs.dataset.start,
        pos = mname.selectionStart;
    let rest = mname.value.slice(pos);
    if (rest[0] === close) rest = rest.slice(1);
    mname.value = mname.value.slice(0, start) + open + b.dataset.v + close + rest;
    const c = start + b.dataset.v.length + 2;
    mname.setSelectionRange(c, c);
    mname.focus();
    drawMT();
    sugCheck();
};
$('mtagl').onclick = (e) => {
    const t = e.target.dataset.t;
    if (t) {
        MT = MT.filter((x) => x !== t);
        drawMT();
    }
};
$('mnewtag').onkeydown = (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    const t = slug(e.target.value);
    if (t && !MT.includes(t)) MT.push(t);
    e.target.value = '';
    drawMT();
};
mname.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        $('msave').click();
    }
});
$('mfav').onchange = (e) => ($('mstatus').disabled = !e.target.checked);
/* ---------- cover: pick one of the folder's own pages, or upload a picture ---------- */
const COV = $('covpages');
function showCover(p) {
    const now = $('covnow').querySelector('img');
    if (now) now.src = 'api/cover.php?path=' + q(p) + '&m=' + Date.now();
    COV.innerHTML = '<span class="hint">Reading the folder…</span>';
    getJSON('api/chapter.php?path=' + q(p))
        .then((d) => {
            const list = (d && d.pages) || [];
            if (!list.length) {
                COV.innerHTML = '<span class="hint">No pictures in this folder - upload one instead.</span>';
                return;
            }
            COV.innerHTML = list
                .map(
                    (u, i) =>
                        `<button type="button" class="covpg" data-i="${i}" title="Use page ${i + 1}"><img loading="lazy" alt="" src="../${u}"></button>`,
                )
                .join(''); // (the page paths are relative to the hub folder)
        })
        .catch(() => {
            COV.innerHTML = '';
        });
}
async function pickCover(path, i) {
    $('coverr').textContent = '';
    const fd = new FormData();
    fd.append('a', 'pick');
    fd.append('path', path);
    fd.append('i', i);
    let d;
    try {
        d = await (await fetch('api/coverpick.php', { method: 'POST', body: fd })).json();
    } catch (e) {
        d = { error: 'Network error' };
    }
    if (!d || d.error) {
        $('coverr').textContent = '⚠ ' + ((d && d.error) || 'Something went wrong');
        return;
    }
    showCover(path);
    paintCoverCard(path, d.m);
    toast('Cover changed');
}
function paintCoverCard(path, m) {
    document.querySelectorAll(`.card[data-p="${CSS.escape(path)}"] img`).forEach((img) => {
        img.src = 'api/cover.php?path=' + q(path) + '&m=' + (m || Date.now());
    });
}
COV.onclick = (e) => {
    const b = e.target.closest('.covpg');
    if (!b || !EN) return;
    b.disabled = true;
    pickCover(EN.path, +b.dataset.i).then(() => {
        b.disabled = false;
    });
};
$('covsec').addEventListener('toggle', function () {
    if (this.open && EN && !COV.dataset.done) {
        COV.dataset.done = '1';
        showCover(EN.path);
    } else if (!this.open) COV.dataset.done = '';
});
$('covfile').onchange = async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f || !EN) return;
    $('coverr').textContent = '';
    const fd = new FormData();
    fd.append('a', 'upload');
    fd.append('path', EN.path);
    fd.append('img', f);
    let d;
    try {
        d = await (await fetch('api/coverpick.php', { method: 'POST', body: fd })).json();
    } catch (err) {
        d = { error: 'Network error' };
    }
    e.target.value = '';
    if (!d || d.error) {
        $('coverr').textContent = '⚠ ' + ((d && d.error) || 'Something went wrong');
        return;
    }
    showCover(EN.path);
    paintCoverCard(EN.path, d.m);
    toast('Cover changed');
};
const closeEditor = () => {
    document.activeElement?.blur?.();
    modal.hidden = true;
}; // give the keyboard back to the reader
$('mcancel').onclick = closeEditor;
modal.onclick = (e) => {
    if (e.target === modal) closeEditor();
};
let saving = false;
$('msave').onclick = async () => {
    if (saving) return;
    saving = true;
    $('msave').disabled = true; // (a double click used to send two renames)
    try {
        const t = slug($('mnewtag').value);
        if (t && !MT.includes(t)) MT.push(t);
        const vg = (L.vs && Object.values(L.vs).find((x) => x.path === EN.path)) || VMETA[EN.path]; // a grouped series: its name is changed through regroup, its tags / artist / favourite through rename.php
        if (vg && mname.value.trim() && mname.value.trim() !== vg.title) {
            const rr = await postJSON('api/library.php?a=regroup', {
                op: 'rename',
                paths: JSON.stringify([EN.path]),
                title: mname.value.trim(),
            });
            if (rr.error) {
                $('merr').textContent = rr.error;
                saving = false;
                $('msave').disabled = false;
                return;
            }
            EN.path = join(parentOf(EN.path), mname.value.trim());
            mname.value = mname.value.trim();
        }
        const fav = $('mfav').checked ? 1 : 0,
            r = await postJSON('api/rename.php', {
                path: EN.path,
                name: mname.value,
                artist: $('martist').value,
                tags: JSON.stringify(MT),
                fav,
                status: fav ? $('mstatus').value : '',
            });
        if (r.error) {
            $('merr').textContent = r.error;
            return;
        }
        const old = EN.path,
            nw = r.path,
            fix = (s) => (s === old || s.startsWith(old + '/') ? nw + s.slice(old.length) : s);
        closeEditor();
        NAMES = null;
        savePos();
        movePos(old, nw); // the reading position follows the rename
        const rp = cur ? fix(cur.path) : null,
            bp = fix(L.path);
        await loadState();
        L.ready = false;
        cur = null; // reload the list (and the chapter, if it was the one renamed)
        const keepY = scrollY;
        nav(rp ? { b: bp, r: rp } : { b: bp }, true);
        if (!rp) [80, 350, 900].forEach((ms) => setTimeout(() => scrollTo(0, keepY), ms)); // (the list is rebuilt: it used to jump back to the top)
    } finally {
        saving = false;
        $('msave').disabled = false;
    }
};
const gridClick = (e) => {
    const f = e.target.closest('.cfav'),
        pen = e.target.closest('.pen'),
        rc = e.target.closest('.rcont'),
        inf = e.target.closest('.inf');
    if (inf) {
        e.preventDefault();
        e.stopPropagation();
        openInfo(inf.dataset.p);
        return;
    }
    if (rc) {
        e.preventDefault();
        e.stopPropagation();
        resume(rc.dataset.c);
        return;
    }
    if (f || pen) {
        e.preventDefault();
        e.stopPropagation();
        const p = (f || pen).dataset.p;
        f ? toggleFavM(p) : openEditor(p);
    }
};
mgrid.addEventListener('click', gridClick);
dgrid.addEventListener('click', gridClick);
if (touch) {
    mgrid.addEventListener('contextmenu', (e) => e.preventDefault());
    dgrid.addEventListener('contextmenu', (e) => e.preventDefault());
}
