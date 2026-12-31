/* ---------------- list ---------------- */
function chips(e) {
    return e.aliases.length
        ? e.aliases.map((a) => `<span class="chip">${esc(a)}</span>`).join('')
        : '<span class="dpn">no other names</span>';
}
function matches(e) {
    if (!query) return true;
    const q = query.toLowerCase();
    return e.name.toLowerCase().includes(q) || e.aliases.some((a) => a.toLowerCase().includes(q));
}
function render() {
    document.documentElement.classList.toggle('dpro', !D.owner);
    const tops = D.entries.filter((e) => e.type !== 'character'),
        orphans = D.entries.filter((e) => e.type === 'character' && !e.parent_id);
    const show = (e) => matches(e) || kids(e.id).some(matches) || franchisesOf(e.id).some(matches);
    const row = (c) =>
        `<div class="dpc" data-id="${c.id}"><span class="nm">${esc(c.name)}</span>${c.needs_parent ? '<span class="q" title="Only counts when its franchise is found too">needs franchise</span>' : ''}${c.learned ? '<span class="lrn" title="Found by looking at your folders">from folders</span>' : ''}${c.badge ? '<span class="lrn bdg">on thumbnails</span>' : ''}<span class="dpa">${chips(c)}</span><span class="grow"></span><button type="button" class="own" data-act="edit">Edit</button></div>`;
    let ci = 0;
    const card = (e) =>
        `<div class="dpe" data-id="${e.id}" style="--i:${Math.min(ci++, 14)}"><div class="dph"><b>${esc(e.name)}</b><span class="dpn" data-count="${e.id}"></span>${e.section ? `<span class="lrn">${e.section} only</span>` : ''}<span class="dpt ${e.type}">${e.type}</span>${e.badge ? '<span class="lrn bdg">on thumbnails</span>' : ''}${e.type === 'tag' ? '' : e.type === 'category' ? `<span class="dpn">${franchisesOf(e.id).length} franchise${franchisesOf(e.id).length === 1 ? '' : 's'}</span>` : `<span class="dpn">${kids(e.id).length} character${kids(e.id).length === 1 ? '' : 's'}</span>`}${e.type === 'franchise' && e.parent_id && byId(e.parent_id) ? `<span class="dpn">in ${esc(byId(e.parent_id).name)}</span>` : ''}${e.learned ? '<span class="lrn">from folders</span>' : ''}${e.own_folder ? '<span class="dpn">own folder</span>' : ''}<span class="grow"></span>${e.type === 'tag' ? '' : e.type === 'category' ? '<button type="button" class="own" data-act="addf">+ Franchise</button>' : '<button type="button" class="own" data-act="addc">+ Character</button>'}<button type="button" class="own" data-act="edit">Edit</button></div><div class="dpa">${chips(e)}</div>${
            e.type === 'category'
                ? franchisesOf(e.id).length
                    ? `<div class="dpa" style="margin-top:10px">${franchisesOf(e.id)
                          .map((f) => `<span class="chip" data-go="${f.id}">${esc(f.name)}</span>`)
                          .join('')}</div>`
                    : ''
                : kids(e.id).length
                  ? `<div class="dpk">${kids(e.id)
                        .filter((c) => !query || matches(c) || matches(e))
                        .map(row)
                        .join('')}</div>`
                  : ''
        }</div>`;
    const parts = [
        ...tops
            .filter(show)
            .sort((a, b) => {
                const o = { category: 0, franchise: 1, artist: 2, tag: 3 };
                return a.type === b.type ? a.name.localeCompare(b.name) : o[a.type] - o[b.type];
            })
            .map(card),
    ];
    const orph = orphans.filter(matches);
    if (orph.length)
        parts.push(
            `<div class="dpe"><div class="dph"><b>Characters without a franchise</b></div><div class="dpk">${orph.map(row).join('')}</div></div>`,
        );
    $('dplist').innerHTML =
        parts.join('') ||
        `<div class="dpempty">${D.entries.length ? 'Nothing matches your search.' : 'Nothing here yet. Add a franchise, or try “Find in my library”.'}</div>`;
    renderPrio();
    stats();
}
function stats() {
    // the three numbers in the page header
    const n = (t) => D.entries.filter((e) => e.type === t).length;
    $('dstT').textContent = n('tag');
    $('dstK').textContent = n('category');
    $('dstF').textContent = n('franchise');
    $('dstC').textContent = n('character');
    $('dstA').textContent = n('artist');
    const r = ROLE();
    $('dproleNote').textContent = D.owner
        ? ''
        : r === 'member'
          ? 'You can look everything up here and suggest new names (tab Suggestions). The owner adds them.'
          : 'You can look everything up here. Ask the owner for an account to suggest new names.';
}
function renderPrio() {
    const names = { character: 'Character folder (Franchise / Character)', franchise: 'Franchise folder', artist: 'Artist folder' };
    $('dpprol').innerHTML = D.priority
        .map(
            (k, i) =>
                `<div class="dpprow"><b>${i + 1}.</b><span>${names[k]}</span><span class="grow" style="flex:1"></span><span class="owneronly"><button type="button" data-p="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''}>▲</button><button type="button" data-p="${i}" data-d="1" ${i === 2 ? 'disabled' : ''}>▼</button></span></div>`,
        )
        .join('');
}
async function load() {
    const d = await api('list');
    if (d.error) {
        toast('⚠ ' + d.error);
        return;
    }
    D = d;
    render();
} // (returns a promise)
