  /* ---------------- quick add, tick + remove, undo ---------------- */
  $('dpquick').onsubmit = async ev => {
    ev.preventDefault(); const names = $('qnames').value.split(',').map(s => s.trim()).filter(Boolean); if (!names.length) return;
    const r = await api('quickadd', {items: JSON.stringify(names.map(name => ({type: $('qtype').value, name, scope: $('qscope').value})))});
    if (r.error) { toast('⚠ ' + r.error); return; } $('qnames').value = ''; toast('Added ' + r.added); load(); $('qnames').focus();
  };
  function paintPicked() { const b = $('dpdel'); b.hidden = !picked.size; b.textContent = 'Remove ' + picked.size + ' selected'; }
  $('dplist').addEventListener('change', e => {
    if (!e.target.classList.contains('dppick')) return; const id = +e.target.closest('[data-id]').dataset.id; e.target.checked ? picked.add(id) : picked.delete(id); paintPicked();
  });
  $('dpdel').onclick = async () => { const r = await api('bulkdelete', {ids: JSON.stringify([...picked])}); if (r.error) { toast('⚠ ' + r.error); return; } picked.clear(); $('dpundo').hidden = false; toast('Removed ' + r.removed); load(); };
  $('dpundo').onclick = async () => { const r = await api('undo', {}); if (r.error) { toast('⚠ ' + r.error); return; } $('dpundo').hidden = true; toast('Brought back'); load(); };
  $('dpscopes').onclick = e => { const b = e.target.closest('button'); if (!b) return; scopeF = b.dataset.s; $('dpscopes').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); render(); };

  /* ---------------- finders ---------------- */
  let rules = [], hits = [];
  const draft = () => ({start: $('fs').value, end: $('fe').value, type: $('ft').value, scope: $('fsc').value, auto: $('fauto').checked ? 1 : 0});
  const ruleText = r => (r.start && r.end ? 'Between “' + r.start + '” and “' + r.end + '”' : r.start ? 'After “' + r.start + '”' : 'Before “' + r.end + '”') + ' is ' + (r.type === 'artist' ? 'an artist' : 'a ' + r.type) + (r.scope ? ' · ' + r.scope + ' only' : '') + (r.auto ? ' · adds by itself' : '');
  function drawRules() { $('frules').innerHTML = rules.map((r, i) => `<div class="dpsug"><span class="grow">${esc(ruleText(r))}</span><button type="button" data-use="${i}">Find</button><button type="button" data-rm="${i}" aria-label="Delete rule">×</button></div>`).join(''); }
  async function loadFinders() { const r = await api('finders'); if (!r.error) { rules = r.rules; drawRules(); } }
  async function saveRules() { const r = await api('finders', {rules: JSON.stringify(rules)}); if (r.error) { toast('⚠ ' + r.error); return false; } rules = r.rules; drawRules(); return true; }
  async function scan(rule) {
    const out = $('ffound'); out.innerHTML = '<div class="dpempty">Looking…</div>'; const d = await api('finder_scan', {rule: JSON.stringify(rule)});
    if (d.error) { out.innerHTML = '<div class="dpempty">' + esc(d.error) + '</div>'; return; }
    hits = d.found.map(h => Object.assign(h, {type: rule.type, scope: rule.scope})); const fresh = hits.filter(h => !h.known).length;
    out.innerHTML = !hits.length ? '<div class="dpempty">Nothing found in ' + d.scanned + ' names.</div>' :
      `<div class="dprow"><label class="dpchk grow"><input type="checkbox" id="fall"> Select all ${fresh} new</label><button type="button" class="pri" id="fadd">Add selected</button></div>` +
      hits.map((h, i) => `<div class="dpsug ${h.known ? 'known' : ''}"><label class="grow">${h.known ? '' : `<input type="checkbox" data-h="${i}">`} <b>${esc(h.name)}</b> <span class="dpn">${h.files} file${h.files === 1 ? '' : 's'}${h.known ? ' · already added' : ''}<br>${esc(h.example)}</span></label></div>`).join('');
  }
  $('fpre').onclick = e => { const b = e.target.closest('button'); if (b) { $('fs').value = b.dataset.s; $('fe').value = b.dataset.e; } };
  $('ffind').onclick = () => scan(draft());
  $('fsave2').onclick = async () => { const r = draft(); if (!r.start && !r.end) { toast('Write what stands before or after the name'); return; } rules.push(r); if (await saveRules()) toast('Rule saved'); };
  $('frules').onclick = async e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.use) scan(rules[+b.dataset.use]); else { rules.splice(+b.dataset.rm, 1); saveRules(); } };
  $('ffound').addEventListener('change', e => { if (e.target.id === 'fall') $('ffound').querySelectorAll('input[data-h]').forEach(c => c.checked = e.target.checked); });
  $('ffound').addEventListener('click', async e => {
    if (e.target.id !== 'fadd') return; const items = [...$('ffound').querySelectorAll('input[data-h]:checked')].map(c => { const h = hits[+c.dataset.h]; return {type: h.type, name: h.name, scope: h.scope}; });
    if (!items.length) { toast('Tick at least one'); return; }
    const r = await api('quickadd', {items: JSON.stringify(items)}); if (r.error) { toast('⚠ ' + r.error); return; } toast('Added ' + r.added); await load(); $('ffound').innerHTML = '';
  });
