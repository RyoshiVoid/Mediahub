/* ---------- select mode: pick many videos and act on all of them at once ----------
   The ticks are ids, not cards: they survive scrolling, searching and filtering ("3 not shown" says so), and
   "Select all" asks the server for every match, not only the cards loaded so far. After an action only the
   videos that FAILED stay ticked (non-destructive actions keep the whole selection, so you can chain them). */
const SEL = new Set();
let selOn = false,
    selLast = null,
    bulkOp = '',
    dMode = 'one',
    favBulk = false;
const BULK = ['buldl', 'buldel', 'bulrename', 'bultagadd', 'bultagdel', 'bulartist', 'bulfav', 'bulunfav'];
function paintSel() {
    const vis = new Set(order);
    let hid = 0;
    SEL.forEach((i) => {
        if (!vis.has(i)) hid++;
    });
    $('#seln').textContent = SEL.size ? SEL.size + ' selected' + (hid ? ' · ' + hid + ' not shown' : '') : 'Tap videos to select them';
    document.querySelectorAll('#grid .card').forEach((c) => {
        const on = selOn && SEL.has(+c.dataset.id);
        c.classList.toggle('pick', on);
        if (selOn) c.setAttribute('aria-pressed', String(on));
        else c.removeAttribute('aria-pressed');
    });
    $('#selbar').hidden = !selOn;
    BULK.forEach((i) => ($('#' + i).disabled = !SEL.size));
}
function setSel(on) {
    selOn = on;
    if (!on) {
        SEL.clear();
        selLast = null;
    }
    document.body.classList.toggle('selecting', on);
    $('#selmode').classList.toggle('on', on);
    $('#selmode').setAttribute('aria-pressed', String(on));
    $('#selmode span').textContent = on ? 'Selecting' : 'Select';
    if (on) {
        stopPrev();
        sug.hidden = true;
    } else if (TSEL.size) TSEL.clear();
    paintSel();
    renderTags();
    renderFacets();
    paintTagBar(); // (tags picked in Select mode are dropped when it ends)
}
async function selectAll() {
    const b = $('#selall');
    b.disabled = true;
    let d = null;
    try {
        d = await (await fetch('api.php?a=ids&' + listParams())).json();
    } catch (e) {}
    b.disabled = false;
    if (!d || !Array.isArray(d.ids)) {
        order.forEach((i) => SEL.add(i));
        toast('Selected the ' + order.length + ' videos loaded so far');
    } else {
        d.ids.forEach((i) => SEL.add(i));
        if (d.ids.length >= 5000) toast('Selected the first 5000 matches');
    }
    paintSel();
}
async function selPost(op, extra, btnId) {
    const b = $('#' + btnId),
        txt = b.innerHTML;
    b.disabled = true;
    b.textContent = 'Working…';
    const body = new URLSearchParams({ op, ids: [...SEL].join(',') });
    for (const k in extra || {}) body.set(k, extra[k]);
    let d;
    try {
        d = await (await fetch('api.php?a=bulk', { method: 'POST', body })).json();
    } catch (e) {
        d = { error: 'Network error - is the server running?' };
    }
    b.innerHTML = txt;
    if (!d || d.error) {
        toast('⚠ ' + ((d && d.error) || 'Something went wrong'));
        paintSel();
        return null;
    }
    return d;
}
function report(d, what) {
    // "Tagged 12 videos" / "... · 2 failed: reason" (the failed ones stay ticked)
    const f = Object.keys(d.failed || {});
    toast(what + ' ' + d.done + ' video' + (d.done === 1 ? '' : 's') + (f.length ? ' · ' + f.length + ' failed: ' + d.failed[f[0]] : ''));
}
$('#selmode').onclick = () => setSel(!selOn);
$('#selx').onclick = () => setSel(false);
$('#selall').onclick = selectAll;
$('#selnone').onclick = () => {
    SEL.clear();
    selLast = null;
    paintSel();
};
grid.addEventListener(
    'click',
    (e) => {
        // while selecting, a tap ticks the card (never opens it); Shift-click ticks a whole range
        if (!selOn) return;
        const c = e.target.closest('.card');
        if (!c) return;
        e.preventDefault();
        e.stopPropagation();
        const id = +c.dataset.id;
        if (e.shiftKey && selLast != null && order.includes(selLast) && selLast !== id) {
            const a = order.indexOf(selLast),
                z = order.indexOf(id);
            order.slice(Math.min(a, z), Math.max(a, z) + 1).forEach((i) => SEL.add(i));
        } else SEL.has(id) ? SEL.delete(id) : SEL.add(id);
        selLast = id;
        paintSel();
    },
    true,
);

/* download the selection as one .zip (Video/zip.php streams it). A form submit, so the browser saves it straight to disk. */
$('#buldl').onclick = async () => {
    if (!SEL.size) return;
    const ids = [...SEL].join(',');
    let d = null;
    try {
        d = await (await fetch('zip.php', { method: 'POST', body: new URLSearchParams({ ids, check: 1 }) })).json();
    } catch (e) {}
    if (!d || !d.count) {
        toast('⚠ ' + ((d && d.error) || 'Nothing could be downloaded'));
        return;
    }
    toast(
        'Downloading ' +
            d.count +
            ' video' +
            (d.count === 1 ? '' : 's') +
            ' · ' +
            (d.bytes >= 1e9 ? (d.bytes / 1073741824).toFixed(1) + ' GB' : Math.ceil(d.bytes / 1048576) + ' MB'),
    );
    const f = document.createElement('form');
    f.method = 'post';
    f.action = 'zip.php';
    f.hidden = true;
    const i = document.createElement('input');
    i.name = 'ids';
    i.value = ids;
    f.appendChild(i);
    document.body.appendChild(f);
    f.submit();
    f.remove();
};
$('#bulfav').onclick = () => {
    // pick one label for all of them, or keep the label each one already has
    if (!SEL.size) return;
    favBulk = true;
    $('#smT').textContent = 'Favourite ' + SEL.size + ' video' + (SEL.size === 1 ? '' : 's');
    $('#smsub').textContent = 'Pick a label for all of them, or keep the label each one already has.';
    $('#sopts').innerHTML =
        '<button data-keep="1" class="plain">Keep their own labels</button>' +
        STATUS.map((s) => `<button data-s="${esc(s)}">${esc(s)}</button>`).join('') +
        '<button data-s="" class="plain">No label</button>';
    smodal.hidden = false;
    setTimeout(() => $('#sopts button')?.focus(), 30);
};
async function bulkFav(on, status, setStatus) {
    const d = await selPost(
        'fav',
        { on: on ? '1' : '0', status: status || '', setstatus: setStatus ? '1' : '0' },
        on ? 'bulfav' : 'bulunfav',
    );
    if (!d) return;
    (d.okIds || []).forEach((i) => {
        const x = V[i];
        if (!x) return;
        if (!on) {
            x.fav = false;
            x.st = '';
        } else {
            if (setStatus || !x.fav) x.st = status || '';
            x.fav = true;
        }
        repaintFav(i);
    });
    report(d, on ? 'Favourited' : 'Removed from favourites:');
    paintSel();
    if (S.view === 'fav') load(true, order.length || PER);
}
$('#bulunfav').onclick = async () => {
    if (!SEL.size) return;
    if (
        !(await ask({
            title: 'Remove ' + SEL.size + ' from favourites?',
            text: 'Their favourite labels are removed too. The videos stay in the library.',
            yes: 'Remove from favourites',
        }))
    )
        return;
    bulkFav(false);
};
$('#bultagadd').onclick = () => {
    if (SEL.size) openBulk('tagadd');
};
$('#bultagdel').onclick = () => {
    if (SEL.size) openBulk('tagdel');
};
$('#bulartist').onclick = () => {
    if (SEL.size) openBulk('artist');
};
$('#bulrename').onclick = () => {
    if (!SEL.size) return;
    $('#bulrn').value = '';
    $('#bulrerr').textContent = '';
    $('#bulkmodal').hidden = false;
    setTimeout(() => $('#bulrn').focus(), 60);
};
$('#buldel').onclick = () => {
    if (!SEL.size) return;
    dMode = 'bulk';
    const names = [...SEL]
        .map((i) => V[i]?.name)
        .filter(Boolean)
        .slice(0, 5);
    $('#dttl').textContent = 'Delete ' + SEL.size + ' video' + (SEL.size === 1 ? '' : 's') + '?';
    $('#dname').textContent =
        names.join(', ') +
        (SEL.size > names.length ? (names.length ? ' and ' : '') + (SEL.size - names.length) + (names.length ? ' more' : ' videos') : '');
    $('#derr').textContent = '';
    dmodal.hidden = false;
    setTimeout(() => $('#dcancel').focus(), 60);
};

/* the tag dialog, used for adding and for removing */
function openBulk(op) {
    const n = SEL.size,
        vs = ' video' + (n === 1 ? '' : 's');
    bulkOp = op;
    $('#bulttl').textContent =
        op === 'artist' ? 'Set the artist of ' + n + vs : op === 'tagadd' ? 'Add a tag to ' + n + vs : 'Remove a tag from ' + n + vs;
    $('#bulsub').textContent =
        op === 'artist'
            ? 'The same artist for all of them (it replaces the old one). Leave it empty to remove the artist.'
            : op === 'tagadd'
              ? 'Videos that already have it simply keep it.'
              : 'Only this one tag is removed; the others stay. Folder tags are protected and stay.';
    $('#bulyes').textContent = op === 'artist' ? 'Set for all' : op === 'tagadd' ? 'Add to all' : 'Remove from all';
    $('#bulin').setAttribute('list', op === 'artist' ? 'artlist' : 'taglist');
    $('#bulin').placeholder = op === 'artist' ? 'Artist name' : '';
    if (op === 'artist')
        $('#artlist').innerHTML = TAGS.filter((t) => t.ar)
            .map((t) => `<option value="${esc(t.tag.slice(7))}">`)
            .join('');
    $('#bulin').value = '';
    $('#bulerr').textContent = '';
    $('#bulmodal').hidden = false;
    setTimeout(() => $('#bulin').focus(), 60);
}
const closeBulk = () => {
    $('#bulmodal').hidden = true;
};
$('#bulno').onclick = closeBulk;
$('#bulmodal').onclick = (e) => {
    if (e.target === $('#bulmodal')) closeBulk();
};
$('#bulmodal').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closeBulk();
    if (e.key === 'Enter' && !e.isComposing && e.target.tagName !== 'BUTTON') {
        e.preventDefault();
        $('#bulyes').click();
    }
});
$('#bulyes').onclick = async () => {
    if (bulkOp === 'artist') {
        // one artist for the whole selection (empty = remove)
        const name = $('#bulin').value.trim().replace(/,/g, ' &'),
            b = $('#bulyes');
        if (b.disabled) return;
        b.disabled = true;
        const d = await selPost('artist', { artist: name }, 'bulartist');
        b.disabled = false;
        if (!d) return;
        closeBulk();
        (d.okIds || []).forEach((i) => {
            if (V[i]) V[i].artist = name;
        });
        TAGS = [];
        Object.keys(TC).forEach((k) => delete TC[k]);
        dropTagCache();
        report(d, name ? 'Artist set on' : 'Artist removed from');
        renderTags();
        load(true, order.length || PER);
        return;
    }
    const tag = slug($('#bulin').value.trim());
    if (!tag) {
        $('#bulerr').textContent = 'Type a tag name (letters or numbers) first.';
        return;
    }
    const op = bulkOp,
        b = $('#bulyes');
    if (b.disabled) return;
    b.disabled = true;
    const d = await selPost(op, { tag }, op === 'tagadd' ? 'bultagadd' : 'bultagdel');
    b.disabled = false;
    if (!d) return;
    closeBulk();
    (d.okIds || []).forEach((i) => {
        const x = V[i];
        if (x) x.tags = op === 'tagadd' ? (x.tags.includes(tag) ? x.tags : [...x.tags, tag]) : x.tags.filter((t) => t !== tag);
    });
    dropTagCache();
    report(d, op === 'tagadd' ? 'Tagged “' + tag + '” on' : 'Removed “' + tag + '” from');
    TAGS = [];
    Object.keys(TC).forEach((k) => delete TC[k]);
    renderTags();
    load(true, order.length || PER);
};
const closeBulkRen = () => {
    $('#bulkmodal').hidden = true;
};
$('#bulrno').onclick = closeBulkRen;
$('#bulkmodal').onclick = (e) => {
    if (e.target === $('#bulkmodal')) closeBulkRen();
};
$('#bulkmodal').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closeBulkRen();
});
$('#bulrn').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        $('#bulryes').click();
    }
});
$('#bulryes').onclick = async () => {
    const name = $('#bulrn').value.trim();
    if (!name) {
        $('#bulrerr').textContent = 'Type a new name first.';
        return;
    }
    if (/[\\/:*?"<>|]/.test(name)) {
        $('#bulrerr').textContent = 'These characters are not allowed in file names: \\ / : * ? " < > |';
        return;
    }
    const b = $('#bulryes');
    if (b.disabled) return;
    b.disabled = true;
    b.textContent = 'Renaming…';
    if (cur && SEL.has(cur.id)) $('#close').click(); // Windows cannot rename a file that is playing
    const d = await selPost('rename', { name }, 'bulrename');
    b.disabled = false;
    b.textContent = 'Rename all';
    if (!d) return;
    closeBulkRen();
    report(d, 'Renamed');
    TAGS = [];
    Object.keys(TC).forEach((k) => delete TC[k]);
    paintSel();
    load(true, order.length || PER);
};
paintSel();
/* ---------- delete = move the file to storage/recycle bin/videos (asks first; nothing is erased) ----------
   One dialog for both: dMode 'one' = the video in the edit dialog, 'bulk' = everything ticked. */
const dmodal = $('#dmodal');
let dId = 0;
function openDelete() {
    if (!ed) return;
    dMode = 'one';
    dId = ed.id;
    $('#dttl').textContent = 'Delete this video?';
    $('#dname').textContent = V[dId]?.name || '';
    $('#derr').textContent = '';
    dmodal.hidden = false;
    setTimeout(() => $('#dcancel').focus(), 60);
}
const closeDelete = () => {
    document.activeElement?.blur?.();
    dmodal.hidden = true;
};
$('#rendel').onclick = openDelete;
$('#dcancel').onclick = closeDelete;
dmodal.onclick = (e) => {
    if (e.target === dmodal) closeDelete();
};
['keydown', 'keyup', 'keypress'].forEach((t) =>
    dmodal.addEventListener(t, (e) => {
        e.stopPropagation();
        if (t === 'keydown' && e.key === 'Escape') closeDelete();
    }),
);
const dropCards = (ids) => {
    ids.forEach((id) => {
        forgetPos(id);
        delete V[id];
        const i = order.indexOf(id);
        if (i >= 0) order.splice(i, 1);
        document.querySelectorAll(`.card[data-id="${id}"]`).forEach((c) => c.remove());
    });
};
$('#dyes').onclick = async () => {
    const b = $('#dyes');
    if (b.disabled) return;
    if (dMode === 'bulk') {
        if (!SEL.size) {
            closeDelete();
            return;
        }
        b.disabled = true;
        b.textContent = 'Moving…';
        if (cur && SEL.has(cur.id)) {
            savePos();
            $('#close').click();
        } // Windows cannot move a file that is still open
        const d = await selPost('delete', {}, 'buldel');
        b.disabled = false;
        b.textContent = 'Move to recycle bin';
        if (!d) return;
        closeDelete();
        const ok = d.okIds || [];
        ok.forEach((i) => SEL.delete(i));
        dropCards(ok);
        dropTagCache();
        report(d, 'Moved to the recycle bin:');
        paintSel();
        window.BinPanel?.refresh();
        load(true, order.length || PER);
        return;
    }
    const id = dId,
        playing = cur && cur.id === id,
        pos = playing ? v.currentTime : 0;
    b.disabled = true;
    b.textContent = 'Moving…';
    $('#derr').textContent = '';
    thv.removeAttribute('src');
    thv.load();
    if (playing) {
        savePos();
        v.pause();
        v.removeAttribute('src');
        v.load();
    } // Windows cannot move a file that is still open
    let d;
    try {
        d = await (await fetch('api.php?a=delete', { method: 'POST', body: new URLSearchParams({ id }) })).json();
    } catch (e) {
        d = { error: 'Network error' };
    }
    b.disabled = false;
    b.textContent = 'Move to recycle bin';
    if (!d || d.error) {
        $('#derr').textContent = '⚠ ' + (d?.error || 'Something went wrong');
        if (playing) openPlayer(id, 'replace', false, pos);
        return;
    } // failed: put the video back in the player
    SEL.delete(id);
    dropCards([id]);
    closeDelete();
    closeEdit();
    if (playing) $('#close').click();
    dropTagCache();
    window.BinPanel?.refresh();
    toast('Moved to the recycle bin');
    load(true, order.length || PER);
};
/* something came back from the recycle bin: show it at once */
addEventListener('bin:changed', (e) => {
    if (e.detail?.section === 'videos') {
        dropTagCache();
        load(true, order.length || PER);
    }
});
