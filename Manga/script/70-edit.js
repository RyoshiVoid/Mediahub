/* ---------- tag editor: rename / delete a tag on every folder that has it ---------- */
const GRP = {
    cat: ['(', ')', /\(([^()]*)\)/g],
    lang: ['[', ']', /\[([^\[\]]*)\]/g],
    other: ['[', ']', /\[([^\[\]]*)\]/g],
    tag: ['{', '}', /\{([^{}]*)\}/g],
};
const langOf = (t) => LANGS[slug(plain(t))] || LANGS[slug(t)];
const isTok = (kind, tag, t) => (kind === 'lang' ? langOf(t) === tag : kind === 'other' ? !langOf(t) && slug(t) === tag : slug(t) === tag);
const reEsc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const KIND_HELP = {
    cat: 'Written as ( ) in the folder names.',
    lang: 'Written as [ ] (a language) in the folder names.',
    other: 'Written as [ ] in the folder names.',
    tag: 'Written as { } in the folder names.',
    character: 'It is the title part of the folder names. You can rename it, not delete it.',
    manual: 'One of your own tags (it is not part of the folder names).',
};
function editName(name, kind, tag, to) {
    // the folder name with that tag renamed (to = '' cuts it out); null = nothing to change
    const [o, c, re] = grpOf(kind);
    let hit = false;
    const out = name.replace(re, (all, inner) => {
        const keep = [];
        for (const t of splitList(inner)) {
            if (isTok(kind, tag, t)) {
                hit = true;
                if (to) keep.push(to);
            } else keep.push(t);
        }
        const uniq = keep.filter((t, i) => keep.findIndex((u) => slug(u) === slug(t)) === i);
        return uniq.length ? o + uniq.join(', ') + c : '';
    });
    return hit ? out.replace(/\s+/g, ' ').trim() : null;
}
function editTitle(name, tag, to) {
    // character tag = the title text (before the ( ) [ ] { } groups and the chapter / volume number)
    const ext = (name.match(ARC_EXT) || [''])[0];
    name = disp(name); // (.cbz / .zip stays)
    const rest = stripSigns(name).replace(/\s+/g, ' ').trim().replace(CH_TAIL, '').replace(NUM_TAIL, '').trim();
    if (slug(rest) !== tag) return null;
    const m = new RegExp(rest.split(' ').map(reEsc).join('\\s+'), 'i').exec(name);
    return m ? name.slice(0, m.index) + to + name.slice(m.index + m[0].length) + ext : null;
}
function tagNameErr(kind, to) {
    if (!to) return '';
    if (/[\\/:*?"<>|\x00-\x1f]/.test(to)) return 'These characters are not allowed in folder names: \\ / : * ? " < > |';
    if ((isTitleKind(kind) ? /[()\[\]{}]/ : /[()\[\]{},;]/).test(to)) return 'Brackets and commas are not allowed inside a tag name.';
    return to.length > 60 ? 'That name is too long.' : '';
}
function planTagEdit(kind, tag, to) {
    // which folders of this list would be renamed, and which can't be
    const cand = L.dirs.filter((n) => tagsOf[n].includes(tag)),
        ops = [],
        bad = [];
    const taken = new Set(L.dirs.filter((n) => !cand.includes(n)).map((n) => n.toLowerCase()));
    for (const n of cand) {
        const nn = isTitleKind(kind) ? editTitle(n, tag, to) : editName(n, kind, tag, to);
        if (nn == null) {
            bad.push([n, 'tag not found in the name']);
            continue;
        }
        if (nn === n) continue;
        if (!/[\p{L}\p{N}]/u.test(nn)) {
            bad.push([n, 'the name would be empty']);
            continue;
        }
        if (taken.has(nn.toLowerCase())) {
            bad.push([n, 'a folder with that name exists']);
            continue;
        }
        taken.add(nn.toLowerCase());
        ops.push({ from: n, to: nn });
    }
    return { ops, bad };
}
function ask({ title, name, text, yes, red }) {
    // our own question dialog (same style as the Video section): resolves true / false
    return new Promise((res) => {
        $('qtitle').textContent = title;
        $('qname').textContent = name || '';
        $('qtext').textContent = text || '';
        const y = $('qyes');
        y.textContent = yes;
        y.classList.toggle('red', !!red);
        $('qmodal').hidden = false;
        $('qno').focus();
        const done = (v) => {
            $('qmodal').hidden = true;
            y.onclick = $('qno').onclick = null;
            document.removeEventListener('keydown', key, true);
            res(v);
        };
        const key = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopImmediatePropagation();
                done(false);
            }
        };
        document.addEventListener('keydown', key, true);
        y.onclick = () => done(true);
        $('qno').onclick = () => done(false);
    });
}
let TE = null;
const teTo = () => $('tname').value.trim();
function tagPlanPaint() {
    const { tag, kind } = TE,
        to = teTo(),
        err = tagNameErr(kind, to);
    let msg = err;
    if (isDerived(kind)) {
        $('tplan').textContent = customHelp(kind);
        $('terr').textContent = '';
        $('tsave').disabled = to !== tag;
        return;
    }
    if (!err && kind === 'manual')
        msg = to ? `Renames your tag on ${TI[tag] || 0} folders.` : `Removes your tag from ${TI[tag] || 0} folders.`;
    else if (!err && !to && isTitleKind(kind)) msg = 'A character tag is the title itself: rename it, it cannot be deleted.';
    else if (!err) {
        const p = planTagEdit(kind, tag, to);
        msg = to
            ? `Will rename ${p.ops.length} folder${p.ops.length === 1 ? '' : 's'}.`
            : `Will cut it out of the names of ${p.ops.length} folder${p.ops.length === 1 ? '' : 's'}.`;
        if (p.bad.length)
            msg += ` ${p.bad.length} can't be changed (${p.bad
                .slice(0, 3)
                .map((b) => b[0] + ': ' + b[1])
                .join('; ')}).`;
    }
    $('tplan').textContent = msg;
    $('terr').textContent = '';
    $('tsave').disabled = !!err || (!to && isTitleKind(kind));
}
function fillTypes(auto, cur) {
    // the Type selector of the tag dialog
    $('ttype').innerHTML =
        `<option value="">Automatic (now: ${esc(klabel(auto))})</option>` +
        BUILTIN.map((k) => `<option value="${k}">${esc(KLABEL[k])}</option>`).join('') +
        TT.types.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('') +
        '<option value="__new">＋ New type…</option>';
    $('ttype').value = cur;
    $('ttype').dataset.prev = cur;
}
$('ttype').onchange = (e) => {
    if (e.target.value === '__new') {
        e.target.value = e.target.dataset.prev || '';
        openTypes(true);
    } else e.target.dataset.prev = e.target.value;
};
const tagsOfType = (id) => {
    const s = new Set(Object.keys(TT.assign).filter((k) => TT.assign[k] === id));
    for (const x in TI) if (KIND[x] === id) s.add(x);
    return [...s];
}; // every tag of a type that the page knows (the folders listed now + the ones you assigned)
const TTUI = TagTypesUI.create({
    video: false,
    get: () => TT,
    ask: (o) => ask(o),
    post: (body) => typeOp(body),
    builtins: BUILTIN.map((k) => [k, KLABEL[k]]),
    count: (id) => tagsOfType(id).length,
    move: (from, to) => typeOp({ op: 'assignmany', type: to, tags: JSON.stringify(tagsOfType(from)) }), // the page knows what the rules found: it sends the tags
    preview: async (v, id) => {
        // what would this rule find in the folders of this list? (client side, nothing is saved)
        const autos = TT.types.filter((t) => t.rule && t.id !== id).concat([v]),
            cnt = new Map(),
            dirs = L.dirs || [];
        let n = 0;
        for (const name of dirs) {
            const f = TagTypesUI.evalRule(v, disp(name), autos, false);
            if (f.length) {
                n++;
                f.forEach((x) => cnt.set(x, (cnt.get(x) || 0) + 1));
            }
        }
        return {
            n,
            total: dirs.length,
            tags: [...cnt].sort((a, b) => b[1] - a[1]).slice(0, 12),
            more: Math.max(0, cnt.size - 12),
            scope: 'folders in this list',
        };
    },
    onClose: () => {
        if (TE) fillTypes(TE.kind, $('ttype').dataset.prev || '');
    },
}); // the manager dialog is shared with the Video section
const openTypes = (focusNew) => TTUI.open(focusNew);
$('mtags').addEventListener(
    'click',
    (e) => {
        if (e.target.closest('[data-mode="types"]')) {
            e.stopPropagation();
            openTypes();
        }
    },
    true,
);
function openTagEditor(tag) {
    const kind = AUTOK[tag] || KIND[tag]; // renaming works on how the tag is WRITTEN (automatic kind); the Type is only its label
    if (kind === 'cat' && tag === 'general') {
        toast('"general" is the default category: it is not written in any folder name.');
        return;
    }
    TE = { tag, kind };
    const n = kind === 'manual' ? TI[tag] || 0 : L.dirs.filter((x) => tagsOf[x].includes(tag)).length;
    $('thead').textContent = 'Edit tag: ' + tag;
    $('tinfo').textContent = `${KIND_HELP[kind] || customHelp(kind)} Used by ${n} folder${n === 1 ? '' : 's'} here.`;
    $('tname').value = tag;
    fillTypes(kind, TT.assign[tag] || '');
    tagPlanPaint();
    $('tmodal').hidden = false;
    $('tname').focus();
    $('tname').select();
}
const closeTagEditor = () => {
    $('tmodal').hidden = true;
    TE = null;
};
/* EDIT MODE (one mode for everything): a tap on a folder edits it, a tap on a tag renames / deletes it, the tick box on a tag collects several
       tags to delete at once, and "Select" (only visible in here) picks many folders for a bulk action. Tap Edit again to go back to normal. */
function setTagEdit(on) {
    S.tagEdit = on;
    $('mtagedit').classList.toggle('on', on);
    $('mtagedit').setAttribute('aria-pressed', String(on));
    $('mtagedit').querySelector('span').textContent = 'Edit';
    $('mtags').classList.toggle('editing', on);
    body.classList.toggle('tedit', on);
    $('msel').hidden = !on;
    if (!on) {
        if (selOn) setSel(false);
        TSEL.clear();
    }
    if (on) {
        if (S.view !== 'lib') {
            S.view = 'lib';
            renderMain();
        }
        toast(
            'Edit mode: tap a folder to edit it, tap a tag to rename or delete it. “Select” (next to Edit) picks several folders or tags at once.',
        );
    }
    renderChips();
    paintTagBar();
}
function toggleTSel(t) {
    TSEL.has(t) ? TSEL.delete(t) : TSEL.add(t);
    renderChips();
    paintTagBar();
}
function paintTagBar() {
    const n = TSEL.size;
    $('tagbar').hidden = !(S.tagEdit && selOn && n);
    $('tagn').textContent = n + ' tag' + (n === 1 ? '' : 's') + ' selected';
}
$('tagclear').onclick = () => {
    TSEL.clear();
    renderChips();
    paintTagBar();
};
/* deleting several tags at once: every folder that carries any of them is renamed ONCE with all of them cut out
       ("test (fff, ttt)" -> "test"; tags spread over different folders -> each folder gets its own new name); your own tags are removed in one call */
const SIGNKINDS = () => ['cat', 'lang', 'other', 'tag', ...TT.types.filter((t) => t.rule === 'sign').map((t) => t.id)];
function planMultiDel(tags) {
    const kinds = Object.create(null),
        manual = [],
        skipped = [],
        ops = [],
        bad = [];
    for (const t of tags) {
        const k = AUTOK[t] || KIND[t];
        if (k === 'manual') manual.push(t);
        else if (isTitleKind(k) || isDerived(k) || (k === 'cat' && t === 'general')) skipped.push(t);
        else kinds[t] = k;
    }
    const names = L.dirs.filter((n) => Object.keys(kinds).some((t) => (tagsOf[n] || []).includes(t))),
        taken = new Set(L.dirs.filter((n) => !names.includes(n)).map((n) => n.toLowerCase()));
    for (const n of names) {
        let nn = n;
        for (const t in kinds)
            for (const k of [kinds[t], ...SIGNKINDS()]) {
                const r = editName(nn, k, t, '');
                if (r != null) nn = r;
            } // (a tag written in two bracket styles in one name loses both)
        if (nn === n) continue;
        if (!/[\p{L}\p{N}]/u.test(nn)) {
            bad.push([n, 'the name would be empty']);
            continue;
        }
        if (taken.has(nn.toLowerCase())) {
            bad.push([n, 'a folder with that name exists']);
            continue;
        }
        taken.add(nn.toLowerCase());
        ops.push({ from: n, to: nn });
    }
    return { ops, bad, manual, skipped, kinds };
}
$('tagdel').onclick = async () => {
    const tags = [...TSEL];
    if (!tags.length || $('tagdel').disabled) return;
    const p = planMultiDel(tags),
        todo = Object.keys(p.kinds).concat(p.manual);
    if (!todo.length) {
        toast(
            p.skipped.length
                ? 'These cannot be deleted here: ' +
                      p.skipped.join(', ') +
                      ' (titles and automatic rules are not written as tags in the names).'
                : 'Nothing to delete.',
        );
        return;
    }
    const eg = p.ops
            .slice(0, 2)
            .map((o) => disp(o.from) + '  →  ' + disp(o.to))
            .join('   ·   '),
        nm = p.manual.reduce((a, t) => a + (TI[t] || 0), 0);
    let msg = p.ops.length
        ? `${p.ops.length} folder name${p.ops.length === 1 ? '' : 's'} on disk change (the tags are cut out): ${eg}${p.ops.length > 2 ? ' …' : ''}.`
        : '';
    if (p.manual.length)
        msg += ` Your own tag${p.manual.length === 1 ? '' : 's'} (${p.manual.join(', ')}) ${p.manual.length === 1 ? 'is' : 'are'} removed from ${nm} folder${nm === 1 ? '' : 's'}.`;
    if (p.bad.length)
        msg += ` ${p.bad.length} can't be changed (${p.bad
            .slice(0, 2)
            .map((b) => b[0] + ': ' + b[1])
            .join('; ')}).`;
    if (p.skipped.length) msg += ` Left alone: ${p.skipped.join(', ')}.`;
    if (!p.ops.length && !p.manual.length) {
        toast(msg.trim() || 'No folder name can be changed.');
        return;
    }
    if (
        !(await ask({
            title: `Delete ${todo.length} tag${todo.length === 1 ? '' : 's'}?`,
            name: todo.join(', '),
            text: msg.trim() + ' Nothing else is touched.',
            yes: 'Delete tags',
            red: true,
        }))
    )
        return;
    $('tagdel').disabled = true;
    let done = 0;
    const errs = [];
    if (p.manual.length) {
        const r = await postJSON('api/tagop.php', { parent: L.path, tags: JSON.stringify(p.manual), to: '' });
        if (r.error) errs.push(r.error);
        else done += r.n || 0;
    }
    for (const op of p.ops) {
        $('tagn').textContent = `Renaming ${done + errs.length + 1}…`;
        const old = join(L.path, op.from),
            r = await postJSON('api/rename.php', { path: old, name: op.to, keep: 1 });
        if (r.error) errs.push(op.from + ': ' + r.error);
        else {
            done++;
            movePos(old, r.path);
        }
    }
    for (const t of todo) await postJSON('api/tagtypes.php', { op: 'retag', from: t, to: '', type: '__keep' }); // a deleted tag loses its type too
    await loadTypes();
    todo.forEach((t) => S.tags.delete(t));
    TSEL.clear();
    $('tagdel').disabled = false;
    paintTagBar();
    NAMES = null;
    await loadState();
    L.ready = false;
    toast(
        errs.length
            ? `Changed ${done}, ${errs.length} failed: ${errs[0]}`
            : `Done: ${todo.length} tag${todo.length === 1 ? '' : 's'} deleted, ${done} folder${done === 1 ? '' : 's'} changed`,
    );
    nav({ b: L.path }, true);
};
mgrid.addEventListener(
    'click',
    (e) => {
        // in edit mode a tap on a folder opens its editor (never opens it); its own heart / pencil / info / continue buttons keep working
        if (!S.tagEdit || selOn) return;
        const c = e.target.closest('.card[data-p]');
        if (!c || e.target.closest('.cfav,.pen,.rcont,.inf,[data-clear]')) return;
        e.preventDefault();
        e.stopPropagation();
        openEditor(c.dataset.p);
    },
    true,
);
$('mtagedit').onclick = () => setTagEdit(!S.tagEdit);
const tpick = (t) => (S.tagEdit ? openTagEditor(t) : toggleTag(t));
$('tname').oninput = () => TE && tagPlanPaint();
$('tname').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        $('tsave').click();
    }
});
$('tcancel').onclick = closeTagEditor;
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('tmodal').hidden) closeTagEditor();
});
$('tsave').onclick = async () => {
    if (!TE || TE.busy) return;
    const { tag, kind } = TE,
        to = teTo(),
        nt = $('ttype').value,
        typeChanged = nt !== (TT.assign[tag] || '');
    if (tagNameErr(kind, to) || (!to && isTitleKind(kind)) || (isDerived(kind) && to !== tag)) return;
    if (to === tag) {
        if (typeChanged) {
            TE.busy = true;
            const r = await typeOp({ op: 'assign', tag, type: nt });
            if (r.error) {
                TE.busy = false;
                $('terr').textContent = r.error;
                return;
            }
            toast('Type changed');
        }
        closeTagEditor();
        return;
    }
    const plan = kind === 'manual' ? null : planTagEdit(kind, tag, to),
        n = kind === 'manual' ? TI[tag] || 0 : plan.ops.length;
    if (plan && !plan.ops.length) {
        $('terr').textContent = 'No folder name can be changed.';
        return;
    }
    if (
        !to &&
        !(await ask({
            title: 'Remove this tag?',
            name: tag,
            text:
                `It is removed from ${n} folder${n === 1 ? '' : 's'}.` +
                (kind === 'manual' ? '' : ' Their folder names on disk change (the tag is cut out of the name). Nothing else is touched.'),
            yes: 'Remove tag',
            red: true,
        }))
    )
        return;
    if (
        to &&
        n > 20 &&
        !(await ask({ title: `Rename ${n} folders?`, name: `${tag}  →  ${to}`, text: 'Their folder names on disk change.', yes: 'Rename' }))
    )
        return;
    TE.busy = true;
    $('tsave').disabled = true;
    let done = 0;
    const errs = [];
    if (!plan) {
        const r = await postJSON('api/tagop.php', { parent: L.path, tag, to: to ? slug(to) : '' });
        r.error ? errs.push(r.error) : (done = r.n || 0);
    } else
        for (const op of plan.ops) {
            $('tplan').textContent = `Renaming ${done + errs.length + 1} / ${plan.ops.length}…`;
            const old = join(L.path, op.from),
                r = await postJSON('api/rename.php', { path: old, name: op.to, keep: 1 });
            if (r.error) errs.push(op.from + ': ' + r.error);
            else {
                done++;
                movePos(old, r.path);
            }
        }
    await postJSON('api/tagtypes.php', {
        op: 'retag',
        from: tag,
        to: to ? (kind === 'lang' ? langOf(to) || slug(to) : slug(to)) : '',
        type: typeChanged ? nt : '__keep',
    });
    await loadTypes(); // the tag's type follows a rename and goes away with a delete
    closeTagEditor();
    NAMES = null;
    S.tags.delete(tag);
    await loadState();
    L.ready = false;
    toast(errs.length ? `Changed ${done}, ${errs.length} failed: ${errs[0]}` : `Done: ${done} folder${done === 1 ? '' : 's'} changed`);
    nav({ b: L.path }, true);
};
