/* ---------------- try it ---------------- */
async function test() {
    const p = $('dptin').value.trim();
    if (!p) return;
    const out = $('dptout');
    out.innerHTML = '<div class="dpres">…</div>';
    const r = await api('test', { path: p });
    if (r.error) {
        out.innerHTML = '<div class="dpres warn">' + esc(r.error) + '</div>';
        return;
    }
    let h = '';
    h += (r.tags || []).length
        ? r.tags
              .map(
                  (t) =>
                      `<div class="dpres"><b>${esc(t.tag)}</b> <span class="dpt ${t.type}">${t.type}</span><div class="why">${t.why.map((w) => (t.implied ? '' : 'matched ') + esc(w)).join(' · ')}</div></div>`,
              )
              .join('')
        : '<div class="dpres warn">Nothing in the dictionary matches this name.</div>';
    h += (r.ambiguous || [])
        .map(
            (a) =>
                `<div class="dpres warn">“${esc(a.alias)}” (in ${esc(a.label)}) could be: ${a.options.map((o) => esc(o.name) + (o.parent ? ' (' + esc(o.parent) + ')' : '')).join(' or ')}. Nothing was tagged for it: put the file in a franchise folder or add the franchise to its name.</div>`,
        )
        .join('');
    const f = r.folder || {};
    h += `<div class="dpres">Would be sorted into: ${f.path ? '<span class="dpfold">' + esc(f.path) + '</span>' : '<span class="dpfold">nowhere yet</span>'} <span class="why">(${esc(f.reason || '')})</span></div>`;
    out.innerHTML = h;
}
