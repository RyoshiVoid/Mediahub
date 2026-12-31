/* ---------- favorites + edit dialog ---------- */
const rmodal = $('#rmodal'),
    nn = $('#newname'),
    smodal = $('#smodal');
let ed = null,
    favId = 0;
const thv = $('#thv'),
    thseek = $('#thseek');
const closeEdit = () => {
    document.activeElement?.blur?.();
    rmodal.hidden = true;
    ed = null;
    $('#thsec').open = false;
    thv.removeAttribute('src');
    thv.load();
};
$('#thsec').addEventListener('toggle', () => {
    // the frame picker only loads the video when you open it
    if ($('#thsec').open && ed && V[ed.id]) {
        $('#thmsg').textContent = '';
        const eid = ed.id;
        fullOf(eid).then((x) => {
            if (ed && ed.id === eid && $('#thsec').open && x) thv.src = x.play;
        });
    } else {
        thv.removeAttribute('src');
        thv.load();
    }
});
thv.onloadedmetadata = () => {
    // start at the frame you are watching, otherwise ~10 % in
    const t = ed && cur && cur.id === ed.id && v.currentTime > 0 ? v.currentTime : Math.min(thv.duration * 0.1, 30);
    thv.currentTime = isFinite(t) ? t : 0;
    thseek.value = thv.duration > 0 ? (thv.currentTime / thv.duration) * 1000 : 0;
    $('#thtime').textContent = fmt(thv.currentTime);
};
thv.onerror = () => {
    if (thv.getAttribute('src')) $('#thmsg').textContent = 'This browser can’t show frames of this file.';
};
thseek.oninput = () => {
    if (thv.duration > 0) {
        thv.currentTime = (thseek.value / 1000) * thv.duration;
        $('#thtime').textContent = fmt(thv.currentTime);
    }
};
$('#thuse').onclick = async () => {
    if (!ed || !(thv.videoWidth > 0)) {
        $('#thmsg').textContent = 'Open the picker and wait for the frame to appear first.';
        return;
    }
    const id = ed.id,
        c = document.createElement('canvas'),
        w = Math.min(640, thv.videoWidth);
    c.width = w;
    c.height = Math.round((w * thv.videoHeight) / thv.videoWidth);
    c.getContext('2d').drawImage(thv, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
    if (!blob) {
        $('#thmsg').textContent = 'Could not capture that frame.';
        return;
    }
    const fd = new FormData();
    fd.append('id', id);
    fd.append('img', blob, 'thumb.jpg');
    $('#thuse').disabled = true;
    $('#thmsg').textContent = 'Saving…';
    let d;
    try {
        d = await (await fetch('api.php?a=thumb', { method: 'POST', body: fd })).json();
    } catch (e) {
        d = { error: 'Network error' };
    }
    $('#thuse').disabled = false;
    if (!d || d.error) {
        $('#thmsg').textContent = '⚠ ' + (d?.error || 'Could not save');
        return;
    }
    if (V[id]) V[id].thumb = d.thumb;
    document.querySelectorAll(`.card[data-id="${id}"] .th img`).forEach((i) => (i.src = d.thumb));
    $('#thmsg').textContent = '✓ Thumbnail updated';
};
const paintHeart = () => {
    if (!cur) return;
    $('#favp').classList.toggle('on', !!cur.fav);
    const fo = $('#favo');
    if (fo) {
        fo.classList.toggle('on', !!cur.fav);
        fo.setAttribute('aria-pressed', cur.fav ? 'true' : 'false');
        $('#favolab').textContent = cur.fav ? 'Favourite ♥' : 'Favourite';
    }
    $('#fst').textContent = cur.fav ? '♥ ' + (cur.st || 'Favorite') : '';
};
function repaintFav(id) {
    const x = V[id];
    document.querySelectorAll(`.card[data-id="${id}"]`).forEach((c) => {
        c.querySelector('.fvi')?.remove();
        c.querySelector('.stb')?.remove();
        if (x.fav)
            c.querySelector('.th').insertAdjacentHTML(
                'beforeend',
                '<i class="fvi" aria-hidden="true"><svg class="ic"><use href="#i-heart"/></svg></i>',
            );
        if (x.fav && x.st) c.querySelector('.th').insertAdjacentHTML('beforeend', `<span class="stb">${esc(x.st)}</span>`);
    });
    if (cur && cur.id === id) paintHeart();
}
async function setFav(id, on, status = '') {
    let d;
    try {
        d = await (await fetch('api.php?a=fav', { method: 'POST', body: new URLSearchParams({ id, on: on ? 1 : 0, status }) })).json();
    } catch (e) {
        d = { error: 'Network error' };
    }
    if (!d || d.error) {
        toast('⚠ Could not save the favourite: ' + (d?.error || 'unknown error'));
        return;
    }
    if (V[id]) {
        V[id].fav = on;
        V[id].st = on ? status : '';
        repaintFav(id);
    }
    if (S.view === 'fav' && !on) load(true, order.length);
}
function toggleFav(id) {
    if (V[id]?.fav) {
        setFav(id, false);
        return;
    }
    favId = id;
    favBulk = false;
    $('#smT').textContent = 'Added to favorites ♥';
    $('#smsub').textContent = 'Add a label to it?';
    $('#sopts').innerHTML =
        STATUS.map((s) => `<button data-s="${esc(s)}">${esc(s)}</button>`).join('') + '<button data-s="" class="plain">No label</button>';
    smodal.hidden = false;
    setTimeout(() => $('#sopts button')?.focus(), 30);
}
$('#sopts').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    smodal.hidden = true;
    if (favBulk) {
        favBulk = false;
        bulkFav(true, b.dataset.s || '', !b.dataset.keep);
    } else setFav(favId, true, b.dataset.s);
};
const closeFavPick = () => {
    smodal.hidden = true;
    favBulk = false;
};
$('#scancel').onclick = closeFavPick;
smodal.onclick = (e) => {
    if (e.target === smodal) closeFavPick();
};
smodal.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closeFavPick();
});
$('#favp').onclick = $('#favo').onclick = () => cur && toggleFav(cur.id);

const fillStatus = (sel) => {
    $('#estatus').innerHTML =
        '<option value="">(no tag)</option>' +
        STATUS.map((s) => `<option value="${esc(s)}"${s === sel ? ' selected' : ''}>${esc(s)}</option>`).join('');
};
const drawE = () => ($('#etags').innerHTML = ed.tags.map((t) => tagChip(ed, t)).join('') || '<em>no tags yet</em>');
function openEdit(id) {
    const x = V[id];
    if (!x) return;
    ed = { id, tags: [...x.tags], sys: [...(x.sys || [])], dict: x.dict || {} };
    nn.value = x.file.replace(/\.[^.]+$/, '');
    $('#eartist').value = x.artist || '';
    $('#efav').checked = !!x.fav;
    fillStatus(x.st);
    $('#estatus').disabled = !x.fav;
    drawE();
    $('#renerr').textContent = '';
    $('#enewtag').value = '';
    rmodal.hidden = false;
    setTimeout(() => {
        nn.focus();
        nn.select();
    }, 60);
}
$('#ren').onclick = () => cur && openEdit(cur.id);
$('#efav').onchange = (e) => ($('#estatus').disabled = !e.target.checked);
$('#etags').onclick = (e) => {
    const t = e.target.dataset.t;
    if (t && ed && !ed.sys.includes(t)) {
        ed.tags = ed.tags.filter((x) => x !== t);
        drawE();
    }
};
['keydown', 'keyup', 'keypress'].forEach((t) =>
    rmodal.addEventListener(t, (e) => {
        // typing here must never reach the player shortcuts
        e.stopPropagation();
        if (t !== 'keydown') return;
        if (e.key === 'Escape') closeEdit();
        else if (e.key === 'Enter' && !e.isComposing) {
            if (e.target.id === 'enewtag') {
                const g = slug(e.target.value);
                if (g && ed && !ed.tags.includes(g)) ed.tags.push(g);
                e.target.value = '';
                drawE();
            } else if (e.target.tagName !== 'SELECT' && e.target.tagName !== 'BUTTON') $('#rensave').click();
        }
    }),
);
$('#rencancel').onclick = closeEdit;
rmodal.onclick = (e) => {
    if (e.target === rmodal) closeEdit();
};
$('#rensave').onclick = async () => {
    if (!ed || $('#rensave').disabled || !V[ed.id]) return; // (a double click used to send two renames)
    const id = ed.id,
        x = V[id],
        typed = nn.value,
        btn = $('#rensave'),
        changed = typed.trim() !== x.file.replace(/\.[^.]+$/, ''),
        playing = cur && cur.id === id,
        pos = playing ? v.currentTime : 0,
        wasPlaying = playing && !v.paused;
    const g = slug($('#enewtag').value);
    if (g && !ed.tags.includes(g)) ed.tags.push(g);
    btn.disabled = true;
    btn.textContent = 'Saving…';
    $('#renerr').textContent = '';
    if (changed) {
        thv.removeAttribute('src');
        thv.load();
    }
    if (playing && changed) {
        savePos();
        v.pause();
        v.removeAttribute('src');
        v.load();
        hideTip(true);
        await new Promise((r) => setTimeout(r, 700));
    } // let go of the file first (Windows can't rename open files)
    const fav = $('#efav').checked ? 1 : 0;
    let d;
    try {
        d = await (
            await fetch('api.php?a=edit', {
                method: 'POST',
                body: new URLSearchParams({
                    id,
                    name: typed,
                    artist: $('#eartist').value,
                    tags: JSON.stringify(ed.tags),
                    fav,
                    status: fav ? $('#estatus').value : '',
                }),
            })
        ).json();
    } catch (e) {
        d = { error: 'Network error' };
    }
    btn.disabled = false;
    btn.textContent = 'Save';
    let nv = {};
    try {
        nv = await (await fetch('api.php?a=video&id=' + id)).json();
    } catch (e) {}
    if (nv && nv.video) {
        V[id] = nv.video;
        if (rem && changed && !d.error && pos > 1) {
            store(posKey(id), JSON.stringify({ t: pos, f: nv.video.file, u: Date.now() }));
            pushPos(true);
        }
    }
    if (playing) {
        if (changed) {
            EPS = [];
            await openPlayer(id, 'replace', wasPlaying, pos);
        } else {
            cur = V[id];
            drawTags();
            paintHeart();
            updateSession();
        }
    }
    load(true, order.length);
    dropTagCache();
    if (d.error) $('#renerr').textContent = '⚠ ' + d.error;
    else {
        closeEdit();
        toast('Saved');
    } // stays open on errors so you can fix the name and retry
};

/* ---------- episodes: videos in the same folder whose names differ only by a number ---------- */
async function episodes(id) {
    if (EPS.length > 1 && EPS.includes(id) && $('#epl').children.length === EPS.length) {
        // same series: just move the highlight
        $('#epl')
            .querySelectorAll('.ep')
            .forEach((b) => b.classList.toggle('on', +b.dataset.id === id));
        const on = $('#epl .on');
        if (on) $('#epl').scrollTop = on.offsetTop - $('#epl').clientHeight / 2 + on.offsetHeight / 2;
        return;
    }
    $('#eps').hidden = true;
    $('#player').classList.remove('haseps');
    EPS = [];
    let d;
    try {
        d = await (await fetch('api.php?a=episodes&id=' + id)).json();
    } catch (e) {
        return;
    }
    if (!cur || cur.id !== id || !d.list || d.list.length < 2) return;
    EPS = d.list.map((e) => e.id);
    $('#epn').textContent = '(' + d.list.length + ')';
    $('#epl').innerHTML = d.list
        .map((e) => `<button class="ep${e.id === id ? ' on' : ''}" data-id="${e.id}"><b>${e.ep}</b><span>${esc(e.name)}</span></button>`)
        .join('');
    $('#eps').hidden = false;
    $('#player').classList.add('haseps');
    const on = $('#epl .on');
    if (on) $('#epl').scrollTop = on.offsetTop - $('#epl').clientHeight / 2 + on.offsetHeight / 2;
}
$('#epl').onclick = (e) => {
    const b = e.target.closest('.ep');
    if (b && cur && +b.dataset.id !== cur.id) {
        ctx = 'eps';
        openPlayer(+b.dataset.id, 'replace', true);
    }
};

/* ---------- the menu drawer (Shared/js/hub.php): theme + Refresh live there; these are Video's own actions ---------- */
