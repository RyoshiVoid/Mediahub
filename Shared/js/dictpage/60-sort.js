/* ---------------- sort files into folders (videos) ---------------- */
// one section for both libraries: the same actions, answered by Video/api.php (sortplan, sortrun ...) or Manga/api/sort.php (plan, run ...)
const SORT = {
    video: {
        url: 'Video/api.php',
        n: { plan: 'sortplan', run: 'sortrun', undo: 'sortundo', log: 'sortlog', inbox: 'sortinbox' },
        ph: 'empty = files lying loose at the top of the video library',
        lbl: 'Sort the videos that are in this folder',
        what: 'file',
    },
    manga: {
        url: 'Manga/api/sort.php',
        n: { plan: 'plan', run: 'run', undo: 'undo', log: 'log', inbox: 'inbox' },
        ph: 'the manga folder to sort, for example nhentai',
        lbl: 'Sort the galleries and folders that are directly in this manga folder',
        what: 'folder',
    },
};
const cfg = () => SORT[$('dssrc').value];
async function vapi(a, data) {
    const c = cfg(),
        u = c.url + '?a=' + c.n[a];
    try {
        const r = data ? await fetch(u, { method: 'POST', body: new URLSearchParams(data) }) : await fetch(u);
        return await r.json();
    } catch (e) {
        return { error: 'The server did not answer' };
    }
}
function sortSwitch() {
    const c = cfg();
    $('dsin').placeholder = c.ph;
    $('dsinl').textContent = c.lbl;
    $('dsplan').innerHTML = '';
    $('dsin').value = '';
    sortLog();
}
async function sortLog() {
    const d = await vapi('log');
    if (d.error) return;
    if (document.activeElement !== $('dsin')) $('dsin').value = d.inbox || '';
    $('dslog').innerHTML =
        (d.batches || [])
            .map(
                (b) =>
                    `<div class="dslog"><span class="grow">${new Date(b.t * 1000).toLocaleString()} · ${b.moves.length} ${cfg().what}${b.moves.length === 1 ? '' : 's'} moved${b.undone ? ' · <i>undone</i>' : ''}</span>${b.undone ? '' : `<button type="button" data-undo="${esc(b.id)}">Undo</button>`}</div>`,
            )
            .join('') || '<div class="dpn">Nothing sorted yet.</div>';
}
async function sortPreview() {
    const out = $('dsplan');
    out.innerHTML = '<div class="dpempty">Looking…</div>';
    const d = await vapi('plan');
    if (d.error) {
        out.innerHTML = '<div class="dpres warn">' + esc(d.error) + '</div>';
        return;
    }
    const rows = d.rows || [];
    let h = '';
    if (d.error) {
        out.innerHTML = '<div class="dpres warn">' + esc(d.error) + '</div>';
        return;
    }
    if (rows.length && d.total > rows.length)
        h += `<div class="dpn" style="margin:8px 0">Showing the first ${rows.length} of ${d.total}. “Move” moves the ticked ones; <button type="button" id="dsgoall">Move all ${d.total}</button> moves everything in the plan (the server works it out again and moves nothing else).</div>`;
    if (rows.length)
        h +=
            `<div class="dsbar"><label><input type="checkbox" id="dsall" checked> select all</label><span class="grow"></span><span class="dpn" id="dscount"></span><button type="button" class="pri" id="dsgo">Move</button></div>` +
            rows
                .map(
                    (r) =>
                        `<label class="dsrow"><input type="checkbox" class="dsc" value="${r.id}" checked><span class="t">${esc(r.from)}<br>→ <span class="to">${esc(r.to)}</span><br><span class="why">${esc(r.reason)}</span></span></label>`,
                )
                .join('');
    if (!rows.length) h += '<div class="dpres">Nothing to move' + (d.nothing ? '' : '.') + '</div>';
    if (d.nothing)
        h += `<div class="dpn" style="margin:8px 0">${d.nothing} file${d.nothing === 1 ? '' : 's'} in this folder match nothing in the dictionary, so they stay.</div>`;
    if ((d.skipped || []).length)
        h +=
            '<details><summary>' +
            d.skipped.length +
            ' left alone</summary>' +
            d.skipped.map((s) => `<div class="dpres warn"><b>${esc(s.path)}</b><br>${esc(s.why)}</div>`).join('') +
            '</details>';
    out.innerHTML = h;
    const upd = () => {
        const n = out.querySelectorAll('.dsc:checked').length;
        if ($('dscount')) $('dscount').textContent = n + ' of ' + rows.length + ' selected';
        if ($('dsgo')) {
            $('dsgo').disabled = !n;
            $('dsgo').textContent = 'Move ' + n + ' file' + (n === 1 ? '' : 's');
        }
    };
    upd();
    out.onchange = (e) => {
        if (e.target.id === 'dsall') out.querySelectorAll('.dsc').forEach((c) => (c.checked = e.target.checked));
        upd();
    };
    if ($('dsgoall'))
        $('dsgoall').onclick = async () => {
            if (!confirm('Move all ' + d.total + ' ' + cfg().what + 's into their folders? Every sort can be undone from “Earlier sorts”.'))
                return;
            $('dsgoall').disabled = true;
            const r = await vapi('run', { all: '1' });
            if (r.error) {
                toast('⚠ ' + r.error);
                $('dsgoall').disabled = false;
                return;
            }
            toast(
                'Moved ' +
                    r.moved +
                    ' ' +
                    cfg().what +
                    (r.moved === 1 ? '' : 's') +
                    ((r.failed || []).length ? ' · ' + r.failed.length + ' failed: ' + r.failed[0].why : ''),
            );
            sortLog();
            sortPreview();
        };
    if ($('dsgo'))
        $('dsgo').onclick = async () => {
            const ids = [...out.querySelectorAll('.dsc:checked')].map((c) => c.value).join(',');
            if (!ids) return;
            $('dsgo').disabled = true;
            const r = await vapi('run', { ids });
            if (r.error) {
                toast('⚠ ' + r.error);
                $('dsgo').disabled = false;
                return;
            }
            toast(
                'Moved ' +
                    r.moved +
                    ' ' +
                    cfg().what +
                    (r.moved === 1 ? '' : 's') +
                    ((r.failed || []).length ? ' · ' + r.failed.length + ' failed: ' + r.failed[0].why : ''),
            );
            sortLog();
            sortPreview();
        };
}
$('dssrc').onchange = sortSwitch;
$('dsprev').onclick = sortPreview;
$('dsset').onclick = async () => {
    const r = await vapi('inbox', { inbox: $('dsin').value });
    toast(r.error ? '⚠ ' + r.error : 'Saved');
};
$('dslog').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-undo]');
    if (!b || !confirm('Move these files back where they were?')) return;
    b.disabled = true;
    const r = await vapi('undo', { batch: b.dataset.undo });
    toast(
        r.error
            ? '⚠ ' + r.error
            : 'Moved back ' + r.restored + ((r.failed || []).length ? ' · ' + r.failed.length + ' could not: ' + r.failed[0].why : ''),
    );
    sortLog();
    sortPreview();
});
