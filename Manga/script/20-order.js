/* THE chapter / folder order. Used everywhere (the list, the refresh every 30 s, the sibling list that "next chapter" walks): before, the first draw was sorted here
       but the refresh and the reader took the server's own order, so the list jumped as soon as the refresh came. Sort keys are made once per name (it used to run a regex inside every comparison). */
function orderDirs(list) {
    const k = new Map();
    for (const n of list) k.set(n, codeless(n));
    return list.slice().sort((a, b) => natCmp(k.get(a), k.get(b)) || natCmp(a, b) || (a < b ? -1 : a > b ? 1 : 0));
}
// Next / Previous chapter follow what is on the screen: with a search or tags active in the folder you opened it from, only the matching folders are stepped through
// (the open chapter always stays in the list, so its own position is never lost). `p` = path of the chapter the list belongs to.
const sortedSib = (d, p) => {
    if (!d || !Array.isArray(d.siblings)) return d;
    d.siblings = orderDirs(d.siblings);
    if (p && L.ready && L.path === parentOf(p) && S.view === 'lib' && !L.vid && (S.q.trim() || S.tags.size) && Array.isArray(view)) {
        const keep = new Set(view),
            f = d.siblings.filter((n) => keep.has(n) || n === d.title);
        if (f.length) d.siblings = f;
    }
    return d;
};
/* a load that failed because of the connection (not because the folder is gone): say so and offer Retry, never "no longer exists" (that also used to forget your reading position) */
function loadFail(title, retryFn, backFn) {
    document.querySelectorAll('.hub-gate.lfail').forEach((e) => e.remove());
    const el = document.createElement('div');
    el.className = 'hub-gate lfail';
    el.setAttribute('role', 'alert');
    el.innerHTML = `<div class="gt">${esc(title)}</div><div class="gx">Check the connection, then try again.</div><button type="button" class="gk">Retry</button><button type="button" class="gback">Back</button>`;
    document.body.appendChild(el);
    el.querySelector('.gk').onclick = () => {
        el.remove();
        retryFn();
    };
    el.querySelector('.gback').onclick = () => {
        el.remove();
        backFn && backFn();
    };
    el.querySelector('.gk').focus();
}
function parseName(name) {
    name = disp(name);
    const r = { cat: [], lang: [], other: [], tag: [], character: [] },
        add = (k, s) => {
            if (s && !r[k].includes(s)) r[k].push(s);
        };
    for (const m of name.matchAll(/\(([^()]*)\)/g)) for (const t of splitList(m[1])) if (/\p{L}/u.test(t)) add('cat', slug(t));
    for (const m of name.matchAll(/\[([^\[\]]*)\]/g))
        for (const t of splitList(m[1])) {
            if (!/\p{L}/u.test(t) || CODE_T.test(t)) continue;
            const l = LANGS[slug(plain(t))] || LANGS[slug(t)];
            l ? add('lang', l) : add('other', slug(t));
        }
    for (const m of name.matchAll(/\{([^{}]*)\}/g)) for (const t of splitList(m[1])) if (/\p{L}/u.test(t)) add('tag', slug(t));
    const autos = TT.types.filter((ty) => ty.rule && ty.rule !== 'rest');
    for (const ty of autos) {
        r[ty.id] = [];
        for (const t of TagTypesUI.evalRule(ty, name, autos)) add(ty.id, t);
    } // your own types: signs, words, years, first letter, patterns (Shared/js/tagtypes.js)
    if (!r.cat.length) r.cat.push('general');
    const rest = stripSigns(name).replace(/\s+/g, ' ').trim().replace(CH_TAIL, '').replace(NUM_TAIL, '').trim();
    if (/\p{L}/u.test(rest)) {
        add('character', slug(rest));
        for (const ty of TT.types) if (ty.rule === 'rest') r[ty.id] = [slug(rest)];
    }
    return r;
}
