/* ---------- select mode: pick many folders and act on all of them at once ----------
       Same rules as Video: the ticks are paths, so they survive scrolling, searching and moving between folders ("3 not shown");
       "Select all" takes the whole list (also the cards not drawn yet); every action reports per folder, and only the
       folders that FAILED stay ticked after a delete (the other actions keep the selection, so you can chain them). */
const SEL = new Set();
let selOn = false,
    selLast = null,
    bulkOp = '',
    favBulk = false;
const nameOf = (p) => p.split('/').pop();
const listPaths = () => mainLazy.items().map((it) => it.p); // the whole current list, in screen order
const BULK = ['buldl', 'buldel', 'bulrename', 'bultagadd', 'bultagdel', 'bulfav', 'bulunfav', 'bulgroup', 'bulsplit', 'bulauto'];
function paintSel() {
    const vis = new Set(listPaths());
    let hid = 0;
    SEL.forEach((p) => {
        if (!vis.has(p)) hid++;
    });
    $('seln').textContent = SEL.size ? SEL.size + ' selected' + (hid ? ' · ' + hid + ' not shown' : '') : 'Tap folders to select them';
    document.querySelectorAll('#mgrid .card[data-p]').forEach((c) => {
        const on = selOn && SEL.has(c.dataset.p);
        c.classList.toggle('pick', on);
        if (selOn) c.setAttribute('aria-pressed', String(on));
        else c.removeAttribute('aria-pressed');
    });
    $('selbar').hidden = !selOn;
    BULK.forEach((i) => ($(i).disabled = !SEL.size));
}
function setSel(on) {
    if (on && reading()) $('rclose').click();
    selOn = on;
    if (!on) {
        SEL.clear();
        selLast = null;
        TSEL.clear();
    }
    body.classList.toggle('selecting', on);
    $('msel').classList.toggle('on', on);
    $('msel').setAttribute('aria-pressed', String(on));
    $('msel').querySelector('span').textContent = on ? 'Selecting' : 'Select';
    msug.hidden = true;
    paintSel();
    renderChips();
    paintTagBar(); // (tags picked in Select mode are dropped when it ends)
}
const selectAll = () => {
    listPaths().forEach((p) => SEL.add(p));
    paintSel();
};
$('msel').onclick = () => setSel(!selOn);
$('selx').onclick = () => setSel(false);
/* download the selection: one .zip holding one .zip per folder (api/zip.php streams it). A form submit, so it goes straight to disk. */
$('buldl').onclick = async () => {
    if (!SEL.size) return;
    const paths = JSON.stringify([...SEL]);
    let d = null;
    try {
        d = await (await fetch('api/zip.php', { method: 'POST', body: new URLSearchParams({ paths, check: 1 }) })).json();
    } catch (e) {}
    if (!d || !d.count) {
        toast('⚠ ' + ((d && d.error) || 'Nothing could be downloaded'));
        return;
    }
    toast(
        'Downloading ' +
            d.count +
            ' · ' +
            (d.bytes >= 1e9 ? (d.bytes / 1073741824).toFixed(1) + ' GB' : Math.ceil(d.bytes / 1048576) + ' MB'),
    );
    const f = document.createElement('form');
    f.method = 'post';
    f.action = 'api/zip.php';
    f.hidden = true;
    const i = document.createElement('input');
    i.name = 'paths';
    i.value = paths;
    f.appendChild(i);
    document.body.appendChild(f);
    f.submit();
    f.remove();
};
/* grouping by hand (owner): Group / Take out / Automatic. The server remembers each choice; chapters in a series FOLDER cannot be regrouped. */
const OWNER = !(window.HubAU && HubAU.acct && HubAU.acct.role && HubAU.acct.role !== 'owner');
async function regroup(op, title) {
    const r = await postJSON('api/library.php?a=regroup', { op, paths: JSON.stringify([...SEL]), title: title || '' });
    if (r.error) {
        toast('⚠ ' + r.error);
        return false;
    }
    const keep = op !== 'merge' && op !== 'group';
    SEL.clear();
    selLast = null;
    L.ready = false;
    await route();
    if (keep) paintSel();
    toast(op === 'split' ? 'Taken out of the group' : op === 'reset' ? 'Back to automatic' : 'Grouped');
    return true;
}
$('bulgroup').onclick = () => {
    if (SEL.size < 2) {
        toast('Tick at least two chapters or groups');
        return;
    }
    const first = [...SEL][0],
        v = Object.values(L.vs || {}).find((x) => x.path === first),
        def = v
            ? v.title
            : disp(nameOf(first))
                  .replace(/[\s._-]*(?:ch(?:apter)?|ep(?:isode)?|vol(?:ume)?|part)?\.?\s*\d+(?:\.\d+)?\s*$/i, '')
                  .trim();
    const t = prompt('Name of the group:', def);
    if (t && t.trim()) regroup('group', t.trim());
};
$('bulsplit').onclick = () => {
    if (!SEL.size) return;
    regroup('split');
};
$('bulauto').onclick = () => {
    if (!SEL.size) return;
    if (confirm('Forget your grouping choices for the ticked items and let the names decide again?')) regroup('reset');
};
$('selall').onclick = selectAll;
$('selnone').onclick = () => {
    SEL.clear();
    selLast = null;
    paintSel();
};
mgrid.addEventListener(
    'click',
    (e) => {
        // while selecting, a tap ticks the card (never opens it); Shift-click ticks a whole range
        if (!selOn) return;
        const c = e.target.closest('.card[data-p]');
        if (!c) return;
        e.preventDefault();
        e.stopPropagation();
        const p = c.dataset.p,
            L2 = listPaths();
        if (e.shiftKey && selLast && selLast !== p && L2.includes(selLast)) {
            const a = L2.indexOf(selLast),
                z = L2.indexOf(p);
            L2.slice(Math.min(a, z), Math.max(a, z) + 1).forEach((x) => SEL.add(x));
        } else SEL.has(p) ? SEL.delete(p) : SEL.add(p);
        selLast = p;
        paintSel();
    },
    true,
);

/* run one request per folder, with progress on the button; {ok: [paths], fail: {path: reason}, moved: {old: new}} */
async function bulkRun(paths, btn, fn) {
    const b = $(btn),
        txt = b.innerHTML,
        res = { ok: [], fail: {}, moved: {} };
    b.disabled = true;
    for (let i = 0; i < paths.length; i++) {
        b.textContent = i + 1 + ' / ' + paths.length + '…';
        try {
            const r = await fn(paths[i]);
            if (r === null) continue;
            if (r.error) res.fail[paths[i]] = r.error;
            else {
                res.ok.push(paths[i]);
                if (r.path && r.path !== paths[i]) res.moved[paths[i]] = r.path;
            }
        } catch (e) {
            res.fail[paths[i]] = 'Network error';
        }
    }
    b.innerHTML = txt;
    b.disabled = !SEL.size;
    return res;
}
function settle(res, verb, keepOk) {
    // follow renames, drop what is gone, report
    for (const [o, n] of Object.entries(res.moved)) {
        movePos(o, n);
        if (SEL.delete(o)) SEL.add(n);
    }
    if (!keepOk) res.ok.forEach((p) => SEL.delete(p));
    const f = Object.keys(res.fail);
    toast(
        verb +
            ' ' +
            res.ok.length +
            ' folder' +
            (res.ok.length === 1 ? '' : 's') +
            (f.length ? ' · ' + f.length + ' failed: ' + nameOf(f[0]) + ': ' + res.fail[f[0]] : ''),
    );
}
async function afterBulk() {
    NAMES = null;
    await loadState();
    await refreshListing(true);
    renderMain();
    paintSel();
} // (keeps the search and the tag filters)
