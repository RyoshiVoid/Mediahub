/* ---------- your own tag types (api/tagtypes.php): add / rename / recolour / delete, give any tag a type ---------- */
const BUILTIN = ['lang', 'cat', 'tag', 'other', 'character', 'manual'],
    KLABEL = { lang: 'Language', cat: 'Category ( )', tag: 'Tags { }', other: 'Other [ ]', character: 'Character', manual: 'My tags' };
let TT = { types: [], assign: nul() },
    DW = nul(); // DW: tag -> why the name dictionary made it
const typeOk = (a) => BUILTIN.includes(a) || TT.types.some((t) => t.id === a);
const kcol = (k) => (TT.types.find((t) => t.id === k) || {}).color || '';
const ks = (k) => (kcol(k) ? ` style="--k:${kcol(k)}"` : '');
const klabel = (k) => KLABEL[k] || (TT.types.find((t) => t.id === k) || {}).name || k;
const setTT = (r) => {
    if (r && Array.isArray(r.types)) TT = { types: r.types, assign: Object.assign(nul(), Array.isArray(r.assign) ? {} : r.assign || {}) };
    return r;
};
const signRe = (ty) => new RegExp(reEsc(ty.open) + '(.*?)' + reEsc(ty.close), 'g');
const stripSigns = (n) => {
    for (const ty of TT.types) if (ty.rule === 'sign') n = n.replace(signRe(ty), ' ');
    return n.replace(/\([^()]*\)|\[[^\[\]]*\]|\{[^{}]*\}/g, ' ');
};
const isTitleKind = (k) => k === 'character' || (TT.types.find((t) => t.id === k) || {}).rule === 'rest'; // kinds that are the TITLE (rename only, no delete)
const signMark = (k) => {
    const t = TT.types.find((x) => x.id === k);
    return t && t.rule === 'sign' ? (t.open === t.close ? t.open : t.open + t.close) : '';
};
const grpOf = (k) => GRP[k] || ((t) => (t ? [t.open, t.close, signRe(t)] : GRP.cat))(TT.types.find((x) => x.id === k));
const isDerived = (k) => {
    const t = TT.types.find((x) => x.id === k);
    return !!t && ['words', 'year', 'initial', 'regex'].includes(t.rule);
}; // tags found by a rule anywhere in the name: no folder name to rename, change the rule instead
const customHelp = (k) => {
    const t = TT.types.find((x) => x.id === k);
    if (!t) return '';
    const h = (TagTypesUI.RULES.find((r) => r[0] === t.rule) || [])[2] || '';
    return t.rule === 'sign'
        ? `Written between ${t.open} ${t.close} in the folder names.`
        : t.rule === 'rest'
          ? 'It is the title part of the folder names (without signs and numbers). You can rename it, not delete it.'
          : t.rule
            ? `Made by the automatic rule of “${t.name}”: change the rule in ⚙ Types. ${h}`
            : 'One of your own tags.';
};
const loadTypes = async () => setTT(await getJSON('api/tagtypes.php'));
const typeOp = async (body) => {
    const r = await postJSON('api/tagtypes.php', body);
    if (r.error) return r;
    setTT(r);
    if (L.ready) {
        derive();
        renderMain();
    }
    return r;
};
function derive() {
    tagsOf = nul();
    TI = nul();
    KIND = nul();
    AUTOK = nul();
    NF = nul();
    TF = nul();
    DW = nul();
    for (const n of L.dirs) for (const [tg, why] of Object.entries((L.dict || {})[n] || {})) if (!DW[tg]) DW[tg] = why; // reasons of the tags from the name dictionary
    const pri = { lang: 6, cat: 5, tag: 4, other: 3, character: 2, manual: 1 };
    for (const n of L.dirs) {
        const t = new Set(); // tags = what YOU gave + what the name dictionary found. Nothing is read out of the folder name any more (the old automatic ( ) [ ] { } tags were removed).
        for (const x of L.manual[n] || []) {
            t.add(x);
            if (!KIND[x]) KIND[x] = 'manual';
        }
        tagsOf[n] = [...t];
        NF[n] = fold(disp(n));
        TF[n] = tagsOf[n].map(fold);
        for (const x of t) TI[x] = (TI[x] || 0) + 1;
    }
    for (const x in TI) {
        AUTOK[x] = KIND[x];
        const a = TT.assign[x];
        if (a && typeOk(a)) KIND[x] = a;
    } // the type YOU chose wins over the automatic one
}
const words = () =>
    fold(S.q)
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean);
function applyFilter() {
    const w = words();
    view = L.dirs.filter((n) => {
        const t = tagsOf[n],
            low = NF[n],
            tf = TF[n];
        return [...S.tags].every((x) => t.includes(x)) && w.every((x) => low.includes(x) || tf.some((y) => y.includes(x)));
    });
    sortNames(view);
}
/* the sort picked in the strip (remembered, Settings > Manga shows the same choice). L.dirs is already in natural A-Z order. */
function sortNames(list) {
    const p = (n) => join(L.path, n);
    if (S.sort === 'name-desc') list.reverse();
    else if (S.sort === 'fav') {
        const f = (n) => (p(n) in FAV ? 0 : 1);
        list.sort((a, b) => f(a) - f(b));
    } // (Array.sort is stable: A-Z stays inside each group)
    else if (S.sort === 'read' || S.sort === 'unread') {
        const rank = (n) => {
            const x = p(n),
                pre = x + '/',
                i = posIdx.findIndex((y) => y === x || y.startsWith(pre));
            return i < 0 ? 1e9 : i;
        }; // position in the reading history, newest first
        const r = Object.create(null);
        list.forEach((n) => (r[n] = rank(n)));
        list.sort(S.sort === 'read' ? (a, b) => r[a] - r[b] : (a, b) => (r[a] < 1e9) - (r[b] < 1e9));
    }
    return list;
}
