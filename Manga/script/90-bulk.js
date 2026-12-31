/* tags: "(X)" "[X]" "{X}" go into the folder names (they are name tags); plain text is one of your own tags */
const BR = { '(': ')', '[': ']', '{': '}' };
function nameTagKind(open, t) {
    return open === '(' ? 'cat' : open === '{' ? 'tag' : langOf(t) ? 'lang' : 'other';
}
async function bulkTag(op) {
    const paths = [...SEL];
    if (!paths.length) return;
    const input = $('bulin').value.trim(),
        m = /^([(\[{])\s*([^()\[\]{}]+?)\s*[)\]}]$/.exec(input);
    if (!input) {
        $('bulerr').textContent = 'Type a tag name first.';
        return;
    }
    const raw = m ? m[2].trim() : input,
        tag = slug(raw);
    if (!tag) {
        $('bulerr').textContent = 'A tag needs at least one letter or number.';
        return;
    }
    const wantName = op === 'tagadd' && !m && $('bulnm').checked,
        mm = m || (wantName ? [null, $('bulnb').value, raw] : null); // mm = the bracket the tag is written with (own tag + the box ticked: [ ] ( ) or { } chosen next to it)
    try {
        localStorage.setItem('mg_nm', $('bulnm').checked ? '1' : '0');
        localStorage.setItem('mg_nb', $('bulnb').value);
    } catch (e) {}
    const err = mm ? tagNameErr('cat', raw) : '';
    if (err) {
        $('bulerr').textContent = err;
        return;
    }
    if ($('bulyes').disabled) return;
    $('bulyes').disabled = true;
    $('bulerr').textContent = '';
    let res;
    if (op === 'tagadd' && !mm) {
        // your own tag: one request for all of them
        const r = await postJSON('api/tagop.php', { op: 'add', paths: JSON.stringify(paths), tags: JSON.stringify([tag]) });
        res = { ok: r.error ? [] : r.paths || paths, fail: r.error ? Object.fromEntries(paths.map((p) => [p, r.error])) : {}, moved: {} };
    } else if (op === 'tagadd') {
        // a name tag: added to the end of each folder name (folders that already carry it are left alone)
        if (wantName) await postJSON('api/tagop.php', { op: 'add', paths: JSON.stringify(paths), tags: JSON.stringify([tag]) }); // ... and your own tag too
        const kind = nameTagKind(mm[1], raw);
        res = await bulkRun(paths, 'bultagadd', (p) => {
            const n = nameOf(p),
                ext = (n.match(ARC_EXT) || [''])[0];
            if (parseName(n)[kind].includes(kind === 'lang' ? langOf(raw) : tag)) return { ok: 1 };
            return postJSON('api/rename.php', {
                path: p,
                name: (disp(n).trim() + ' ' + mm[1] + raw + BR[mm[1]] + ext).replace(/\s+/g, ' '),
                keep: 1,
            });
        });
    } else {
        // remove: from your own tags (one request) and cut out of the names that carry it
        const r = await postJSON('api/tagop.php', { paths: JSON.stringify(paths), tags: JSON.stringify([tag]) });
        const own = new Set(r.error ? [] : r.paths || []);
        res = await bulkRun(paths, 'bultagdel', (p) => {
            let n = nameOf(p),
                nn = n;
            const pn = parseName(n);
            for (const k of ['cat', 'lang', 'other', 'tag'])
                if (pn[k].includes(tag) && !(k === 'cat' && tag === 'general')) nn = editName(nn, k, tag, '') ?? nn;
            if (nn === n)
                return own.has(p)
                    ? { ok: 1 }
                    : pn.character.includes(tag)
                      ? { error: 'it is the title itself (rename the folder instead)' }
                      : null;
            if (!/[\p{L}\p{N}]/u.test(nn)) return { error: 'the name would be empty' };
            return postJSON('api/rename.php', { path: p, name: nn, keep: 1 });
        });
        if (r.error) Object.assign(res.fail, Object.fromEntries(paths.filter((p) => !res.ok.includes(p)).map((p) => [p, r.error])));
    }
    $('bulyes').disabled = false;
    if (!res.ok.length && Object.keys(res.fail).length) {
        $('bulerr').textContent = Object.entries(res.fail)
            .slice(0, 2)
            .map(([p, e]) => nameOf(p) + ': ' + e)
            .join(' · ');
        return;
    }
    $('bulmodal').hidden = true;
    settle(res, op === 'tagadd' ? 'Tagged “' + raw + '” on' : 'Removed “' + raw + '” from', true);
    await afterBulk();
}
function openBulk(op) {
    if (!SEL.size) return;
    const n = SEL.size;
    bulkOp = op;
    $('bulttl').textContent = (op === 'tagadd' ? 'Add a tag to ' : 'Remove a tag from ') + n + ' folder' + (n === 1 ? '' : 's');
    $('bulsub').textContent = op === 'tagadd' ? 'Folders that already have it keep it.' : 'Only this one tag goes; the others stay.';
    $('bulhint').textContent =
        op === 'tagadd'
            ? 'Plain text = one of your own tags. Written as (Category), [Language] or {Tag} it is added to the folder names instead.'
            : 'Your own tags are removed from the list; name tags are cut out of the folder names. The title (character) cannot be removed.';
    $('bulyes').textContent = op === 'tagadd' ? 'Add to all' : 'Remove from all';
    $('bulin').value = '';
    $('bulerr').textContent = '';
    $('bulnmrow').hidden = op !== 'tagadd';
    try {
        $('bulnm').checked = localStorage.getItem('mg_nm') === '1';
        $('bulnb').value = localStorage.getItem('mg_nb') || '[';
    } catch (e) {}
    $('mtaglist').innerHTML = Object.keys(TI)
        .sort()
        .slice(0, 400)
        .map((t) => `<option value="${esc(t)}">`)
        .join('');
    $('bulmodal').hidden = false;
    setTimeout(() => $('bulin').focus(), 60);
}
$('bultagadd').onclick = () => openBulk('tagadd');
$('bultagdel').onclick = () => openBulk('tagdel');
const closeBulk = () => {
    $('bulmodal').hidden = true;
};
$('bulno').onclick = closeBulk;
$('bulmodal').onclick = (e) => {
    if (e.target === $('bulmodal')) closeBulk();
};
$('bulmodal').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closeBulk();
    else if (e.key === 'Enter' && !e.isComposing && e.target.tagName !== 'BUTTON') {
        e.preventDefault();
        $('bulyes').click();
    }
});
$('bulyes').onclick = () => bulkTag(bulkOp);

/* favourites: one label for all, or keep the label each one already has */
$('bulfav').onclick = () => {
    if (!SEL.size) return;
    favBulk = true;
    $('smT').textContent = 'Favourite ' + SEL.size + ' folder' + (SEL.size === 1 ? '' : 's');
    $('smsub').textContent = 'Pick a label for all of them, or keep the label each one already has.';
    $('sopts').innerHTML =
        '<button data-keep="1" class="plain">Keep their own labels</button>' +
        MSTATUS.map((s) => `<button data-s="${esc(s)}">${esc(s)}</button>`).join('') +
        '<button data-s="" class="plain">No label</button>';
    $('smodal').hidden = false;
    setTimeout(() => $('sopts').querySelector('button')?.focus(), 30);
};
async function bulkFav(on, status, keep) {
    const res = await bulkRun([...SEL], on ? 'bulfav' : 'bulunfav', (p) =>
        on && keep && p in FAV ? { ok: 1 } : postJSON('api/state.php?a=fav', { path: p, on: on ? '1' : '0', status: status || '' }),
    );
    settle(res, on ? 'Favourited' : 'Removed from favourites:', true);
    await loadState();
    renderMain();
    paintSel();
}
$('bulunfav').onclick = async () => {
    if (!SEL.size) return;
    if (
        !(await ask({
            title: 'Remove ' + SEL.size + ' from favourites?',
            text: 'Their favourite labels are removed too. The folders stay where they are.',
            yes: 'Remove from favourites',
        }))
    )
        return;
    bulkFav(false);
};

$('bulrename').onclick = () => {
    if (!SEL.size) return;
    $('bulrn').value = '';
    $('bulrp').value = '';
    $('bulrb').value = '';
    $('bulrerr').textContent = '';
    $('bulkmodal').hidden = false;
    setTimeout(() => $('bulrn').focus(), 60);
};
const closeBulkRen = () => {
    $('bulkmodal').hidden = true;
};
$('bulrno').onclick = closeBulkRen;
$('bulkmodal').onclick = (e) => {
    if (e.target === $('bulkmodal')) closeBulkRen();
};
$('bulkmodal').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closeBulkRen();
    else if (e.key === 'Enter' && !e.isComposing && e.target.id === 'bulrn') {
        e.preventDefault();
        $('bulryes').click();
    }
});
$('bulryes').onclick = async () => {
    const base = $('bulrn').value.trim(),
        grp = (el) => {
            const t = el.value.trim();
            return t === '' ? undefined : t === '-' ? '' : t;
        },
        par = grp($('bulrp')),
        brk = grp($('bulrb')); // undefined = keep, '' = remove, text = set
    if (!base && par === undefined && brk === undefined) {
        $('bulrerr').textContent = 'Type a new name, or a ( ) / [ ] part.';
        return;
    }
    let err = base ? tagNameErr('character', base) : '';
    if (!err && par) err = tagNameErr('cat', par);
    if (!err && brk) err = tagNameErr('cat', brk);
    if (err) {
        $('bulrerr').textContent = err;
        return;
    }
    if ($('bulryes').disabled) return;
    $('bulryes').disabled = true;
    const taken = new Map(); // parent -> names that are taken (the siblings we know + the names given in this batch)
    const takenIn = (par) => {
        if (!taken.has(par))
            taken.set(par, new Set(par === L.path ? L.dirs.filter((n) => !SEL.has(join(par, n))).map((n) => n.toLowerCase()) : []));
        return taken.get(par);
    };
    const res = await bulkRun([...SEL], 'bulryes', (p) => {
        const old = nameOf(p),
            ch = parseName(old).character[0],
            t = takenIn(parentOf(p)); // keeps ( ) [ ] { } and a trailing chapter number
        let nn = base ? (ch && editTitle(old, ch, base)) || retitle(old, base) : old;
        if (nn && (par !== undefined || brk !== undefined)) nn = setGroups(nn, par, brk);
        if (!nn || nn === old) return { ok: 1 };
        if (t.has(nn.toLowerCase())) return { error: '“' + nn + '” already exists' };
        t.add(nn.toLowerCase());
        return postJSON('api/rename.php', { path: p, name: nn, keep: 1 });
    });
    $('bulryes').textContent = 'Rename all';
    $('bulryes').disabled = false;
    if (!res.ok.length) {
        $('bulrerr').textContent =
            Object.entries(res.fail)
                .slice(0, 3)
                .map(([p, e]) => nameOf(p) + ': ' + e)
                .join(' · ') || 'Nothing to rename.';
        return;
    }
    closeBulkRen();
    settle(res, 'Renamed', true);
    await afterBulk();
};
/* new title: ( ) [ ] { } and a trailing chapter/volume number are kept */
function setGroups(name, par, brk) {
    // set / remove ALL ( ) groups and / or ALL [ ] groups of a folder name (a [number] to find it by is never touched); undefined = leave that kind alone
    const ext = (name.match(ARC_EXT) || [''])[0];
    let b = ext ? name.slice(0, -ext.length) : name;
    if (par !== undefined) b = b.replace(/\s*\([^()]*\)/g, ' ');
    if (brk !== undefined) b = b.replace(/\s*\[(?!\s*(?:(?:nhentai|nh)[\s#:_-]*|#)?\d+\s*\])[^\[\]]*\]/gi, ' ');
    b = b.replace(/\s+/g, ' ').trim();
    if (par) b += ' (' + par + ')';
    if (brk) b += ' [' + brk + ']';
    return (b + ext).replace(/\s+/g, ' ');
}
function retitle(name, base) {
    const ext = (name.match(ARC_EXT) || [''])[0],
        n = disp(name).trim();
    const masked = n.replace(/\([^()]*\)|\[[^\[\]]*\]|\{[^{}]*\}/g, '');
    const t = masked.match(CH_TAIL) || masked.match(NUM_TAIL);
    const groups = (n.match(/\([^()]*\)|\[[^\[\]]*\]|\{[^{}]*\}/g) || []).join(' ');
    return (base + (groups ? ' ' + groups : '') + (t ? ' ' + t[0].trim() : '') + ext).replace(/\s+/g, ' ').trim();
}
$('buldel').onclick = async () => {
    const paths = [...SEL];
    if (!paths.length) return;
    if (
        !(await ask({
            title: 'Delete ' + paths.length + ' folder' + (paths.length === 1 ? '' : 's') + '?',
            name:
                paths
                    .slice(0, 4)
                    .map((p) => disp(nameOf(p)))
                    .join(', ') + (paths.length > 4 ? ' and ' + (paths.length - 4) + ' more' : ''),
            text: 'Nothing is erased. They are moved to the Recycle bin with their sub-folder layout and disappear from this site. Put them back from there with their tags and favourites.',
            yes: 'Move to recycle bin',
            red: true,
        }))
    )
        return;
    const res = await bulkRun(paths, 'buldel', (p) => postJSON('api/delete.php', { path: p }));
    const gone = (s) => res.ok.some((p) => s === p || s.startsWith(p + '/'));
    posIdx.filter(gone).forEach(forgetPos);
    if (cur && gone(cur.path)) cur = null;
    settle(res, 'Moved to the recycle bin:');
    window.BinPanel?.refresh();
    await afterBulk();
};
paintSel();
$('mdel').onclick = async () => {
    // "delete" = move into the ( for delete ) folder (the site never reads it); asks first
    if (!EN) return;
    const p = EN.path;
    if (
        !(await ask({
            title: 'Delete this folder?',
            name: disp(p.split('/').pop()),
            text: 'Nothing is erased. It is moved to the Recycle bin with its sub-folder layout and disappears from this site. Put it back from there and it returns to the same place with its tags and favourite.',
            yes: 'Move to recycle bin',
            red: true,
        }))
    )
        return;
    $('mdel').disabled = true;
    const r = await postJSON('api/delete.php', { path: p });
    $('mdel').disabled = false;
    if (r.error) {
        $('merr').textContent = r.error;
        return;
    }
    closeEditor();
    NAMES = null;
    posIdx.filter((x) => x === p || x.startsWith(p + '/')).forEach(forgetPos);
    const inside = (s) => s === p || s.startsWith(p + '/');
    if (cur && inside(cur.path)) cur = null;
    SEL.delete(p);
    window.BinPanel?.refresh();
    await loadState();
    L.ready = false;
    toast('Moved to the recycle bin');
    nav({ b: inside(L.path) ? parentOf(p) : L.path }, true);
};
$('mtags').onclick = (e) => {
    if (moved > 5) {
        moved = 0;
        return;
    }
    const gp = e.target.closest('[data-grp]');
    if (gp) {
        gOff[gp.dataset.grp] = !gOff[gp.dataset.grp];
        store('ms_goff', JSON.stringify(gOff));
        renderChips();
        return;
    }
    const t = e.target.closest('button')?.dataset.t;
    if (!t) return;
    if (selOn && S.tagEdit) toggleTSel(t);
    else tpick(t);
}; // (Select mode: a tap on a tag picks it, like it picks a folder)

// tag rows: mouse wheel + drag scrolling on desktop (touch scrolls natively)
let dragC = null,
    dx0 = 0,
    ds0 = 0,
    moved = 0;
$('mtags').addEventListener(
    'wheel',
    (e) => {
        const c = e.target.closest && e.target.closest('.chips');
        if (c && Math.abs(e.deltaY) > Math.abs(e.deltaX) && c.scrollWidth > c.clientWidth) {
            c.scrollLeft += e.deltaY;
            e.preventDefault();
        }
    },
    { passive: false },
);
document.addEventListener('pointerdown', (e) => {
    const c = e.target.closest && e.target.closest('.chips');
    if (c && e.pointerType === 'mouse') {
        dragC = c;
        dx0 = e.clientX;
        ds0 = c.scrollLeft;
        moved = 0;
    }
});
addEventListener('pointermove', (e) => {
    if (!dragC) return;
    moved = Math.max(moved, Math.abs(e.clientX - dx0));
    dragC.scrollLeft = ds0 - (e.clientX - dx0);
});
addEventListener('pointerup', () => (dragC = null));

/* search + tag drop-down */
let sT;
const msug = $('msug');
function suggest() {
    const w = words2();
    if (!w.length) {
        msug.hidden = true;
        return;
    }
    const hit = Object.keys(TI)
        .filter((t) => {
            const f = fold(t);
            return w.some((x) => f.includes(x));
        })
        .sort((a, b) => TI[b] - TI[a])
        .slice(0, 24);
    msug.innerHTML = hit.length
        ? hit.map((t) => `<button class="${S.tags.has(t) ? 'on' : ''}" data-t="${esc(t)}">${esc(t)}<i>${TI[t]}</i></button>`).join('')
        : '<span style="opacity:.6;font-size:.85rem">No matching tags</span>';
    msug.hidden = false;
}
const words2 = () =>
    fold($('msearch').value)
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean);
$('msearch').oninput = (e) => {
    clearTimeout(sT);
    sT = setTimeout(() => {
        S.q = e.target.value;
        renderMain();
        if (S.view === 'lib') suggest();
    }, 200);
};
$('msearch').onfocus = () => S.view === 'lib' && suggest();
msug.onclick = (e) => {
    const b = e.target.closest('button');
    if (b) {
        toggleTag(b.dataset.t);
        b.classList.toggle('on', S.tags.has(b.dataset.t));
    }
};
document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.sw')) msug.hidden = true;
});
let dT;
$('chapterSearch').oninput = () => {
    clearTimeout(dT);
    dT = setTimeout(renderDrawer, 150);
};
$('homeBtn').onclick = () => {
    S.view = 'lib';
    S.status = '';
    if (L.path === '') {
        S.q = '';
        S.tags.clear();
        $('msearch').value = '';
        msug.hidden = true;
        renderMain();
        scrollTo(0, 0);
    } else nav({ b: '' });
};
