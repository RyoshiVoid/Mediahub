  /* ---------------- wiring ---------------- */
  $('dptgo').onclick = test; $('dptin').addEventListener('keydown', e => { if (e.key === 'Enter') test(); });
  $('dpq').addEventListener('input', e => { query = e.target.value.trim(); render(); });
  $('dpnh').onclick = async () => { const r = await api('nhentai', {}); if (r.error) { toast('⚠ ' + r.error); return; } toast('Added ' + r.added + ' from nhentai names'); load(); };
  $('dpaddt').onclick = () => editor(null, 'tag'); $('dpaddk').onclick = () => editor(null, 'category'); $('dpaddf').onclick = () => editor(null, 'franchise'); $('dpadda').onclick = () => editor(null, 'artist'); $('dpbulk').onclick = bulk; $('dpfind').onclick = find;
  $('dplist').addEventListener('click', e => {
    const b = e.target.closest('button[data-act]'); if (!b) return; const id = +b.closest('[data-id]').dataset.id, en = byId(id);
    if (b.dataset.act === 'edit') editor(en); else if (b.dataset.act === 'addc') editor(null, 'character', id); else if (b.dataset.act === 'addf') editor(null, 'franchise', id);
  });
  $('dpprol').addEventListener('click', async e => {
    const b = e.target.closest('button[data-p]'); if (!b) return; const i = +b.dataset.p, j = i + +b.dataset.d, o = D.priority.slice(); [o[i], o[j]] = [o[j], o[i]];
    const r = await api('priority', {order: o.join(',')}); if (r.error) { toast('⚠ ' + r.error); return; } D.priority = r.priority; renderPrio();
  });
  $('back').onclick = e => { if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1) { e.preventDefault(); history.back(); } };
