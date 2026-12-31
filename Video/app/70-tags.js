/* ---------- tags + rename for the open video ---------- */
const slug = (s) =>
    s
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-+|-+$/g, '');
/* folder tags ("system" tags) come from the folder names: shown with a folder mark and no ×, exactly like the name tags in Manga */
const dictWhy = (x, t) => (x.dict && x.dict[t] ? x.dict[t] : ''); // tags of the name dictionary: removable, with the reason
const tagChip = (x, t) =>
    (x.sys || []).includes(t)
        ? `<span class="${kc(t)} sys${S.tags.has(t) ? ' on' : ''}" title="Read from the video itself (its resolution)"><svg class="ic"><use href="#i-info"/></svg><i class="tgt" data-f="${esc(t)}" role="button" tabindex="0" title="${S.tags.has(t) ? 'Filter on: click to turn it off' : 'Show only videos with this tag'}">${esc(t)}</i></span>`
        : `<span class="${kc(t)}${dictWhy(x, t) ? ' dct' : ''}${S.tags.has(t) ? ' on' : ''}">${dictWhy(x, t) ? '<svg class="ic"><use href="#i-book-open"/></svg>' : ''}<i class="tgt" data-f="${esc(t)}" role="button" tabindex="0" title="${dictWhy(x, t) ? esc('From the name dictionary: ' + dictWhy(x, t)) : S.tags.has(t) ? 'Filter on: click to turn it off' : 'Show only videos with this tag'}">${esc(t)}</i> <u data-t="${esc(t)}" role="button" aria-label="Remove tag ${esc(t)}" title="${dictWhy(x, t) ? 'Never tag this video with it again' : 'Remove this tag from the video'}">×</u></span>`;
const profileURL = (n) => {
    const id = (window.HUB_USERS || {})[n];
    return '../profile.php' + (id ? '?u=' + id : '');
};
const drawArtist = () => {
    // [ ARTIST | name ] right above the tags: click the name = only this artist's videos
    const a = cur && cur.artist,
        el = $('#vartist'),
        on = a && S.tags.has('artist:' + a);
    el.hidden = !a;
    el.innerHTML = a
        ? `<button type="button" class="vart${on ? ' on' : ''}" data-f="${esc('artist:' + a)}" title="${on ? 'Filter on: click to turn it off' : 'Show only videos by ' + esc(a)}"><b>Artist</b><span>${esc(a)}</span></button>`
        : '';
    let by = $('#vby');
    if (!by) {
        by = document.createElement('p');
        by.id = 'vby';
        el.after(by);
    }
    by.innerHTML = cur && cur.by ? `Uploaded by <a href="${esc(profileURL(cur.by))}">${esc(cur.by)}</a>` : '';
};
const drawTags = () => {
    drawArtist();
    $('#vtags').innerHTML = cur.tags.map((t) => tagChip(cur, t)).join('');
    $('#vtags').closest('.vtagrow').hidden = !cur.tags.length;
};
function playerFilter(tag) {
    // a tag or the artist clicked in the player: show only those videos, click again = off
    S.tags.has(tag) ? S.tags.delete(tag) : S.tags.add(tag);
    S.view = 'all';
    S.status = '';
    paintViews();
    $('#close').click();
    renderTags();
    load(true).then(listTop);
    scrollTo(0, 0);
}
$('#vartist').onclick = (e) => {
    const b = e.target.closest('[data-f]');
    if (b) playerFilter(b.dataset.f);
};
const tagReq = async (op, tag) => {
    try {
        return await (await fetch('api.php?a=tag', { method: 'POST', body: new URLSearchParams({ id: cur.id, tag, op }) })).json();
    } catch (e) {
        return { error: 'Network error' };
    }
};
$('#vtags').onclick = async (e) => {
    const f = e.target.closest('[data-f]');
    if (f) {
        playerFilter(f.dataset.f);
        return;
    }
    const t = e.target.dataset.t;
    if (!t || !cur) return;
    const d = await tagReq('del', t);
    if (d.error) {
        toast('⚠ ' + d.error);
        return;
    }
    cur.tags = cur.tags.filter((x) => x !== t);
    drawTags();
    related(cur.id);
    dropTagCache();
};
$('#newtag').onkeydown = async (e) => {
    if (e.key !== 'Enter' || e.isComposing || !cur) return;
    const t = slug(e.target.value);
    if (!t) {
        if (e.target.value.trim()) toast('A tag needs at least one letter or number');
        return;
    }
    const d = await tagReq('add', t);
    if (d.error) {
        toast('⚠ ' + d.error);
        return;
    }
    if (!cur.tags.includes(t)) cur.tags.push(t);
    e.target.value = '';
    drawTags();
    related(cur.id);
    dropTagCache();
};
const dropTagCache = () => {
    try {
        localStorage.removeItem('tagCache2');
    } catch (e) {}
};
/* ---------- tag kinds: the top folder + hand-made tags live on the home page; categories (folders in between) and
   characters (the video's own folder) appear as extra rows once you pick a tag / search, or when you switch them on ---------- */
const KIND = ['folder', 'category', 'character', 'tag'];
function fillKinds(cur, autoNow) {
    // the Type selector of the tag dialog: automatic, the 4 built-in kinds, your own types, "+ New type"
    $('#tkind').innerHTML =
        `<option id="tkauto" value="auto">Automatic (now: ${esc(autoNow)})</option><option value="top">Folder (home page row)</option><option value="cat">Category</option><option value="char">Character</option><option value="tag">Plain tag</option>` +
        TT.types.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('') +
        '<option value="__new">＋ New type…</option>';
    $('#tkind').value = cur;
    if ($('#tkind').value !== cur) $('#tkind').value = 'auto';
    $('#tkind').dataset.prev = $('#tkind').value;
}
$('#tkind').onchange = (e) => {
    if (e.target.value === '__new') {
        e.target.value = e.target.dataset.prev || 'auto';
        TTUI.open(true);
    } else e.target.dataset.prev = e.target.value;
};
let ttDirty = false;
const TTUI = TagTypesUI.create({
    video: true,
    get: () => TT,
    ask: (o) => ask(o),
    builtins: [
        ['top', 'Folder'],
        ['cat', 'Category'],
        ['char', 'Character'],
        ['tag', 'Plain tag'],
    ],
    preview: (v, id) =>
        fetch('api.php?a=types', { method: 'POST', body: new URLSearchParams({ op: 'preview', id, ...v }) })
            .then((x) => x.json())
            .catch(() => ({ error: 'Network error' })), // what would this rule find? (nothing is saved)
    post: async (body) => {
        const r = await fetch('api.php?a=types', { method: 'POST', body: new URLSearchParams(body) })
            .then((x) => x.json())
            .catch(() => ({ error: 'Network error' }));
        if (!r.error) {
            setTT(r);
            ttDirty = true;
            renderTags();
        }
        return r;
    },
    onClose: () => {
        if (!ttDirty) return;
        ttDirty = false;
        dropTagCache();
        renderTags();
        load(true, order.length || PER);
        if (!tmodal.hidden) fillKinds($('#tkind').dataset.prev || 'auto', 'automatic');
    },
}); // (a type made from the tag dialog shows up in its selector)
const wantF = () => !!(S.tags.size || S.q.trim() || fon('cat') || fon('char') || TT.types.some((t) => fon(t.id)));
async function loadFacets() {
    const tok = ++fTok;
    if (!wantF()) {
        facets = { cat: [], char: [] };
        renderFacets();
        return;
    }
    const p = new URLSearchParams({
        a: 'facets',
        q: S.q,
        tags: [...S.tags].join(','),
        view: S.view,
        status: S.status,
        ids: S.view === 'resume' ? resumeIds().join(',') : '',
    });
    let d;
    try {
        d = await (await fetch('api.php?' + p)).json();
    } catch (e) {
        return;
    }
    if (tok !== fTok || !d || !d.cat) return;
    facets = d;
    for (const k in d)
        (d[k] || []).forEach((t) => {
            TC[t.tag] = t.c;
            TK[t.tag] = k;
        });
    renderFacets(); // k = cat | char | a type id
}
function renderFacets() {
    const row = (k, label) =>
        (facets[k] || []).length && fon(k)
            ? `<div class="frow"><b class="k-${k}">${label}</b>${byRes(facets[k])
                  .map(
                      (t) =>
                          `<button class="${S.tags.has(t.tag) ? 'on ' : ''}k-${k}${TSEL.has(t.tag) ? ' tsel' : ''}" data-t="${esc(t.tag)}">${esc(t.tag)}<i>${t.c}</i></button>`,
                  )
                  .join('')}</div>`
            : '';
    const html =
            row('cat', 'Categories') +
            row('char', 'Characters') +
            TT.types.map((t) => (facets[t.id] ? row(t.id, esc(t.name)) : '')).join(''),
        f = $('#facets');
    f.innerHTML = html;
    f.hidden = !html;
}
$('#facets').onclick = (e) => {
    const t = e.target.closest('button')?.dataset.t;
    if (!t) return;
    if (selOn && tEdit) toggleTSel(t);
    else pickTag(t);
};
/* EDIT MODE (one mode for everything): a tap on a video edits it, a tap on a tag renames / merges / deletes it, the tick box on a tag collects
   several tags to delete at once, and "Select" (only visible in here) picks many videos for a bulk action. Tap Edit again to go back to normal. */
function setTagEdit(on) {
    tEdit = on;
    document.body.classList.toggle('tedit', on);
    $('#tagedit').classList.toggle('on', on);
    $('#tagedit').setAttribute('aria-pressed', String(on));
    $('#selmode').hidden = !on;
    if (!on) {
        if (selOn) setSel(false);
        TSEL.clear();
    }
    renderTags();
    renderFacets();
    paintTagBar(); // (the ⚙ Types button and the tick boxes only show while editing)
    if (on)
        toast(
            'Edit mode: tap a video to edit it, tap a tag to rename or delete it. “Select” (next to Edit) picks several videos or tags at once.',
        );
}
function toggleTSel(t) {
    TSEL.has(t) ? TSEL.delete(t) : TSEL.add(t);
    renderTags();
    renderFacets();
    paintTagBar();
}
function paintTagBar() {
    const n = TSEL.size;
    $('#tagbar').hidden = !(tEdit && selOn && n);
    $('#tagn').textContent = n + ' tag' + (n === 1 ? '' : 's') + ' selected';
}
$('#tagclear').onclick = () => {
    TSEL.clear();
    renderTags();
    renderFacets();
    paintTagBar();
};
$('#tagdel').onclick = async () => {
    const tags = [...TSEL];
    if (!tags.length) return;
    const isFolder = (t) => TK[t] === 'top' || Object.values(V).some((x) => (x.sys || []).includes(t)),
        folderish = tags.filter(isFolder); // (a tag that is a folder name on at least one video shown)
    const x = $('#qextra');
    x.hidden = !folderish.length;
    $('#qchk').checked = true;
    $('#qchkt').textContent = 'Also move the videos out of the folders these tags come from (' + folderish.join(', ') + ')';
    const ok = await ask({
        title: 'Delete ' + tags.length + ' tag' + (tags.length === 1 ? '' : 's') + '?',
        name: tags.join(', '),
        text:
            'They are removed from every video that has them. The videos and folders themselves stay as they are' +
            (folderish.length ? ', except for the folder tags if you leave the box ticked.' : '.'),
        yes: 'Delete tags',
        red: true,
    });
    const lift = !x.hidden && $('#qchk').checked;
    x.hidden = true;
    if (!ok) return;
    const body = new URLSearchParams();
    tags.forEach((t) => body.append('tags[]', t));
    body.set('folder', lift ? '1' : '0');
    let d;
    try {
        d = await (await fetch('api.php?a=tagdelete', { method: 'POST', body })).json();
    } catch (e) {
        d = { error: 'Network error' };
    }
    if (!d || d.error) {
        toast('⚠ ' + (d?.error || 'Something went wrong'));
        return;
    }
    tags.forEach((t) => S.tags.delete(t));
    TSEL.clear();
    dropTagCache();
    paintTagBar();
    toast(
        'Deleted ' +
            d.tags +
            ' tag' +
            (d.tags === 1 ? '' : 's') +
            (d.moved ? ' · ' + d.moved + ' video' + (d.moved === 1 ? '' : 's') + ' moved' : '') +
            (d.warn ? ' · ' + d.warn : ''),
    );
    renderTags();
    load(true, order.length || PER);
};
grid.addEventListener(
    'click',
    (e) => {
        // in edit mode a tap on a video opens its editor (never plays it); its own heart / pencil buttons keep working
        if (!tEdit || selOn) return;
        const c = e.target.closest('.card');
        if (!c || e.target.closest('.cfav,.cpen,[data-retry],[data-clear]')) return;
        e.preventDefault();
        e.stopPropagation();
        openEdit(+c.dataset.id);
    },
    true,
);
$('#tagedit').onclick = () => setTagEdit(!tEdit);

/* rename a tag everywhere (all videos that have it) + optionally the folder on disk */
const tmodal = $('#tmodal');
let tOld = '';
let tKind0 = 'auto',
    tName0 = '';
async function openTagEdit(tag) {
    let d;
    try {
        d = await (await fetch('api.php?a=tagrename', { method: 'POST', body: new URLSearchParams({ old: tag }) })).json();
    } catch (e) {
        toast('Network error');
        return;
    }
    if (!d || d.error) {
        toast(d?.error || 'Could not read that tag');
        return;
    }
    tOld = tag;
    $('#tnm').value = d.name;
    tName0 = d.name;
    tKind0 = d.kind || 'auto';
    fillKinds(tKind0, d.eff === 4 ? tyName(TT.assign[tag]) : KIND[d.eff] || 'tag');
    $('#tnm').disabled = !!d.auto;
    $('#tdel').hidden = !!d.auto;
    $('#terr').textContent = '';
    $('#tmT').textContent = 'Edit tag: ' + tag;
    $('#tinfo').textContent =
        'Applies to all ' +
        d.videos +
        ' video' +
        (d.videos > 1 ? 's' : '') +
        ' with this tag. ' +
        (d.auto
            ? 'It is made by an automatic type: change the rule in ⚙ Types (you can still give it another type here).'
            : 'Renaming it to an existing tag merges the two.');
    $('#tfolderrow').hidden = !d.folders.length;
    $('#tfolder').checked = d.folders.length > 0;
    $('#tpaths').textContent = d.folders.length
        ? (d.folders.length > 1 ? d.folders.length + ' folders: ' : 'Folder: ') + d.folders.join('  ·  ')
        : '';
    tmodal.hidden = false;
    setTimeout(() => {
        $('#tnm').focus();
        $('#tnm').select();
    }, 60);
}
const closeTagEdit = () => {
    document.activeElement?.blur?.();
    tmodal.hidden = true;
};
$('#tcancel').onclick = closeTagEdit;
tmodal.onclick = (e) => {
    if (e.target === tmodal) closeTagEdit();
};
['keydown', 'keyup', 'keypress'].forEach((t) =>
    tmodal.addEventListener(t, (e) => {
        e.stopPropagation();
        if (t !== 'keydown') return;
        if (e.key === 'Escape') closeTagEdit();
        else if (e.key === 'Enter' && !e.isComposing && e.target.tagName !== 'BUTTON') $('#tsave').click();
    }),
);
const tagPost = async (body) => {
    try {
        return await (await fetch('api.php?a=' + body.a, { method: 'POST', body: new URLSearchParams(body) })).json();
    } catch (e) {
        return { error: 'Network error' };
    }
};
$('#tsave').onclick = async () => {
    const name = $('#tnm').value.trim();
    if (!name) {
        $('#terr').textContent = 'Type the new name (or use Delete tag).';
        return;
    }
    if (!slug(name)) {
        $('#terr').textContent = 'A tag needs at least one letter or number.';
        return;
    }
    const kindNow = $('#tkind').value;
    if (name === tName0 || (slug(name) === tOld && name === tOld)) {
        // the name stays (as pre-filled): maybe only the TYPE changed
        if (kindNow !== tKind0) {
            const r = await tagPost({ a: 'tagkind', tag: tOld, kind: kindNow });
            if (!r || r.error) {
                $('#terr').textContent = '⚠ ' + (r?.error || 'Could not change the type');
                return;
            }
            if (kindNow === 'auto') {
                delete TK[tOld];
                delete TT.assign[tOld];
            } else {
                TK[tOld] = kindNow;
                if (!SK.includes(kindNow)) TT.assign[tOld] = kindNow;
                else delete TT.assign[tOld];
            }
            dropTagCache();
            closeTagEdit();
            toast('“' + tOld + '” is now ' + (kindNow === 'auto' ? 'automatic' : kindName(kindNow)));
            renderTags();
            load(true, order.length || PER);
            return;
        }
        closeTagEdit();
        return;
    }
    const b = $('#tsave'),
        body = { a: 'tagrename', old: tOld, name, folder: $('#tfolder').checked && !$('#tfolderrow').hidden ? 1 : 0 };
    b.disabled = true;
    b.textContent = 'Renaming…';
    $('#terr').textContent = '';
    let d = await tagPost(body);
    if (d && d.confirm === 'merge') {
        // the new name is already a tag: merging is fine, but only on purpose
        b.disabled = false;
        b.textContent = 'Rename';
        if (
            !(await ask({
                title: 'Merge into “' + d.tag + '”?',
                name: tOld + '  →  ' + d.tag,
                text:
                    '“' +
                    d.tag +
                    '” already exists on ' +
                    d.count +
                    ' video(s). Both tags become one; this cannot be split again automatically.',
                yes: 'Merge tags',
            }))
        )
            return;
        b.disabled = true;
        b.textContent = 'Renaming…';
        d = await tagPost({ ...body, merge: 1 });
    }
    b.disabled = false;
    b.textContent = 'Rename';
    if (!d || d.error) {
        $('#terr').textContent = '⚠ ' + (d?.error || 'Something went wrong');
        return;
    }
    if (S.tags.delete(tOld)) S.tags.add(d.tag); // keep the filter that was active
    if (kindNow !== tKind0) {
        const r = await tagPost({ a: 'tagkind', tag: d.tag, kind: kindNow });
        if (r && !r.error) {
            if (kindNow === 'auto') delete TK[d.tag];
            else TK[d.tag] = kindNow;
            if (!SK.includes(kindNow)) TT.assign[d.tag] = kindNow;
        }
    } // rename first (it carries the old type along), then apply the new type
    dropTagCache();
    closeTagEdit();
    toast(d.warn ? 'Renamed, but: ' + d.warn : 'Renamed to “' + d.tag + '”');
    renderTags();
    load(true, order.length || PER);
};
$('#tdel').onclick = async () => {
    const tag = tOld;
    if (!tag) return;
    if (
        !(await ask({
            title: 'Delete this tag?',
            name: tag,
            text: 'It is removed from every video that has it. The videos and folders themselves stay as they are.',
            yes: 'Delete tag',
            red: true,
        }))
    )
        return;
    const d = await tagPost({ a: 'tagdelete', tags: tag });
    if (!d || d.error) {
        $('#terr').textContent = '⚠ ' + (d?.error || 'Something went wrong');
        return;
    }
    S.tags.delete(tag);
    dropTagCache();
    closeTagEdit();
    toast('Deleted the tag “' + tag + '”');
    renderTags();
    load(true, order.length || PER);
};

/* our own question dialog (the same one Manga uses): resolves true / false */
function ask({ title, name, text, yes, red }) {
    return new Promise((res) => {
        const m = $('#qmodal'),
            y = $('#qyes'),
            n = $('#qno'),
            back = document.activeElement;
        $('#qtitle').textContent = title;
        $('#qname').textContent = name || '';
        $('#qtext').textContent = text || '';
        y.textContent = yes;
        y.classList.toggle('red', !!red);
        const end = (v) => {
            m.hidden = true;
            y.onclick = n.onclick = m.onclick = null;
            m.removeEventListener('keydown', key, true);
            back?.focus?.();
            res(v);
        };
        const key = (e) => {
            e.stopPropagation();
            if (e.key === 'Escape') {
                e.preventDefault();
                end(false);
            }
        };
        y.onclick = () => end(true);
        n.onclick = () => end(false);
        m.onclick = (e) => {
            if (e.target === m) end(false);
        };
        m.addEventListener('keydown', key, true);
        m.hidden = false;
        setTimeout(() => n.focus(), 30);
    });
}
