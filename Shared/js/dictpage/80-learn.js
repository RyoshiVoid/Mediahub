/* ---------------- learning from folders ---------------- */
const learnedNote = (l) => (l && l.length ? ' · ' + l.length + ' character' + (l.length === 1 ? '' : 's') + ' found in your folders' : '');
function showOffers(offers) {
    // folders inside a category folder that no entry knows: each can be a franchise or a category of its own
    const box = $('dpoffers');
    if (!offers || !offers.length) {
        box.hidden = true;
        box.innerHTML = '';
        return;
    }
    box.hidden = false;
    box.innerHTML =
        '<h3>Found in your folders</h3><p class="sub">These folders sit inside a category folder but are not in the dictionary yet. Tick them and say what each one is: a franchise, a character, or a category of its own (folders like that are pre-set when they hold names the dictionary knows). “Not these” stops them being offered.</p>' +
        offers
            .map(
                (o) =>
                    `<div class="dpoffer" data-cat="${o.category}"><b>${esc(o.catname)}</b><div class="dpoffnames">${o.items.map((it) => `<span class="chip chk"><label><input type="checkbox" value="${esc(it.name)}"> ${esc(it.name)}</label><select aria-label="What is ${esc(it.name)}?"><option value="franchise">franchise</option><option value="category" ${it.as === 'category' ? 'selected' : ''}>category</option><option value="character">character</option></select></span>`).join('')}</div><div class="dprow"><button type="button" data-oa="all">Tick all</button><button type="button" class="pri" data-oa="add">Add the ticked</button><button type="button" data-oa="no">Not these</button></div></div>`,
            )
            .join('');
    box.onclick = async (e) => {
        const b = e.target.closest('button[data-oa]');
        if (!b) return;
        const wrap = b.closest('.dpoffer');
        if (b.dataset.oa === 'all') {
            wrap.querySelectorAll('input').forEach((i) => (i.checked = true));
            return;
        }
        const items = [...wrap.querySelectorAll('input:checked')].map((i) => ({
            name: i.value,
            as: i.closest('.chk').querySelector('select').value,
        }));
        if (!items.length) {
            toast('Tick at least one');
            return;
        }
        b.disabled = true;
        const r = await api('learn_franchises', {
            category: wrap.dataset.cat,
            items: JSON.stringify(items),
            dismiss: b.dataset.oa === 'no' ? '1' : '',
        });
        if (r.error) {
            toast('⚠ ' + r.error);
            b.disabled = false;
            return;
        }
        toast(b.dataset.oa === 'no' ? 'Okay, not offered again' : 'Added ' + r.franchises.length + learnedNote(r.learned));
        await load();
        showOffers(r.offers);
    };
}
async function loadIgnore() {
    const t = $('dpign');
    if (!t || !D.owner) return;
    const r = await api('learn_ignore');
    if (r.names) t.value = r.names.join(', ');
}
if ($('dpignsave'))
    $('dpignsave').onclick = async () => {
        const r = await api('learn_ignore', { names: $('dpign').value });
        if (r.error) {
            toast('⚠ ' + r.error);
            return;
        }
        toast('Saved' + (r.removed ? ' · removed ' + r.removed + ' learned character' + (r.removed === 1 ? '' : 's') : ''));
        $('dpign').value = r.names.join(', ');
        load();
    };
async function learnAll(quiet) {
    const r = await api('learn', {});
    if (r.error) {
        if (!quiet) toast('⚠ ' + r.error);
        return;
    }
    if (r.learned.length) {
        toast(
            'Found ' +
                r.learned.length +
                ' character' +
                (r.learned.length === 1 ? '' : 's') +
                ' in your folders and added ' +
                (r.learned.length === 1 ? 'it' : 'them'),
        );
        await load();
    } else if (!quiet) toast('Nothing new in your folders');
    showOffers(r.offers);
}
if ($('dplearn')) $('dplearn').onclick = () => learnAll(false);
