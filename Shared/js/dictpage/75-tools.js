/* ---------------- your own "find names" rules, and deleting many at once ---------------- */
$('dpnames').onclick = () => {
    let last = {};
    try {
        last = JSON.parse(localStorage.getItem('dp_find') || '{}');
    } catch (e) {}
    const opt = (v, t, cur) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${t}</option>`;
    modal(`<h2>Find names</h2><p class="sub">Take the text between two marks in your file names. Example: <b>[</b> and <b>]</b> for artists, <b>(</b> and <b>)</b> for series.</p>
      <div class="dpf"><label for="xt">Add as</label><select id="xt">${opt('artist', 'Artist', last.type)}${opt('franchise', 'Franchise', last.type)}${opt('character', 'Character', last.type)}${opt('tag', 'Tag', last.type)}</select></div>
      <div class="dpf"><label for="xo">Starts with</label><input id="xo" type="text" value="${esc(last.open || '[')}"></div>
      <div class="dpf"><label for="xc">Ends with</label><input id="xc" type="text" value="${esc(last.close || ']')}"></div>
      <div class="dpf"><label for="xs">Look in</label><select id="xs">${opt('manga', 'Manga', last.source)}${opt('video', 'Videos', last.source)}</select></div>
      <div class="dpf"><label for="xf">Only this folder (optional)</label><input id="xf" type="text" value="${esc(last.folder || '')}"></div>
      <div class="dpf chk"><input type="checkbox" id="xonly"><label for="xonly">Use these names only in that section</label></div>
      <div class="dperr" id="ferr"></div><div id="xr" style="max-height:30vh;overflow:auto"></div>
      <div class="acts"><span class="grow"></span><button type="button" id="fcancel">Close</button><button type="button" id="xgo">Find</button><button type="button" class="pri" id="xadd" hidden>Add ticked</button></div>`);
    $('fcancel').onclick = closeModal;
    const rule = () => ({ type: $('xt').value, open: $('xo').value, close: $('xc').value, source: $('xs').value, folder: $('xf').value });
    $('xgo').onclick = async () => {
        try {
            localStorage.setItem('dp_find', JSON.stringify(rule()));
        } catch (e) {}
        const r = await api('find', rule());
        $('ferr').textContent = r.error || '';
        if (r.error) return;
        r.found = r.found.filter(([n]) => !/^(\d{3,4}[pi]?|[248]k|uhd|fhd|qhd|hd|sd|\d{3,4}\s*x\s*\d{3,4})$/i.test(String(n).trim()));
        $('xr').innerHTML =
            r.found
                .map(
                    ([n, c]) =>
                        `<label style="display:block"><input type="checkbox" value="${esc(n)}"> ${esc(n)} <small>(${c})</small></label>`,
                )
                .join('') || 'Nothing new found.';
        $('xadd').hidden = !r.found.length;
    };
    $('xadd').onclick = async () => {
        const names = [...$('xr').querySelectorAll('input:checked')].map((i) => i.value);
        if (!names.length) return;
        const r = await api('addmany', Object.assign(rule(), { items: JSON.stringify(names), only: $('xonly').checked ? 1 : 0 }));
        if (r.error) {
            $('ferr').textContent = r.error;
            return;
        }
        closeModal();
        toast('Added ' + r.added);
        load();
    };
};
let picking = false;
const picked = new Set();
const paintPicked = () => {
    document.querySelectorAll('#dplist [data-id]').forEach((n) => {
        n.style.outline = picked.has(+n.dataset.id) ? '2px solid var(--claude-accent, #6c8cff)' : '';
    });
    $('dpdel').textContent = 'Delete selected (' + picked.size + ')';
};
$('dpsel').onclick = () => {
    picking = !picking;
    picked.clear();
    $('dpsel').textContent = picking ? 'Done' : 'Select';
    $('dpmerge').hidden = !picking;
    $('dpdel').hidden = !picking;
    $('dpauto').hidden = !picking || !D.entries.some((e) => e.auto);
    paintPicked();
};
$('dpauto').onclick = () => {
    D.entries.filter((e) => e.auto).forEach((e) => picked.add(e.id));
    paintPicked();
};
$('dplist').addEventListener(
    'click',
    (e) => {
        if (!picking) return;
        const n = e.target.closest('[data-id]');
        if (!n) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        const id = +n.dataset.id;
        picked.has(id) ? picked.delete(id) : picked.add(id);
        paintPicked();
    },
    true,
);
new MutationObserver(() => {
    if (picking) paintPicked();
}).observe($('dplist'), { childList: true });
$('dpdel').onclick = async () => {
    if (!picked.size || !confirm('Delete ' + picked.size + ' entries? Characters inside them go too.')) return;
    const r = await api('deletemany', { items: JSON.stringify([...picked]) });
    if (r.error) {
        toast('⚠ ' + r.error);
        return;
    }
    picked.clear();
    toast('Deleted');
    load();
};

/* match counts, unused entries, merging */
let counts = null,
    onlyUnused = false;
const paintCounts = () => {
    if (!counts) return;
    document.querySelectorAll('#dplist [data-count]').forEach((n) => {
        const c = counts[n.dataset.count] || 0,
            t = ' ' + c + (c === 1 ? ' match' : ' matches');
        if (n.textContent !== t) n.textContent = t;
    });
    document.querySelectorAll('#dplist [data-id]').forEach((n) => {
        n.style.display = onlyUnused && counts[n.dataset.id] ? 'none' : '';
    });
};
const loadCounts = async () => {
    const r = await api('counts');
    if (r.counts) {
        counts = r.counts;
        paintCounts();
    }
};
let countTimer = 0;
new MutationObserver((records) => {
    if (records.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1))) {
        paintCounts();
        clearTimeout(countTimer);
        countTimer = setTimeout(loadCounts, 600);
    }
}).observe($('dplist'), { childList: true, subtree: true });
$('dpunused').onclick = () => {
    onlyUnused = !onlyUnused;
    $('dpunused').textContent = onlyUnused ? 'Show all' : 'Unused';
    paintCounts();
};
$('dpmerge').onclick = async () => {
    const list = [...picked].map((id) => D.entries.find((e) => e.id === id)).filter(Boolean);
    if (list.length < 2) {
        toast('Pick two or more');
        return;
    }
    if (!confirm('Keep "' + list[0].name + '" (the first you picked) and add the others as its other spellings?')) return;
    const r = await api('merge', { items: JSON.stringify(list.map((e) => e.id)) });
    if (r.error) {
        toast('⚠ ' + r.error);
        return;
    }
    picked.clear();
    toast('Merged into ' + r.name);
    load();
};
