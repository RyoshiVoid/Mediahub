  /* ---------------- suggestions: a member proposes, the owner adds it (the form is filled in for him) or dismisses it ---------------- */
  const KIND = {franchise: 'Franchise', character: 'Character', artist: 'Artist'}, when = t => new Date(t * 1000).toLocaleDateString();
  async function loadSuggest() {
    const d = await api('proposals'); const box = $('dpsug'); if (d.error) { box.textContent = d.error; return; }
    const list = d.proposals || [], r = ROLE(); let h = '';
    if (d.owner) {
      h += `<h2>Waiting for you</h2><p class="sub">Names your members suggested. “Add” opens the form with their words filled in; check it and save.</p>`;
      h += list.length ? list.map((p, i) => `<div class="dpitem" style="--i:${Math.min(i, 12)}" data-pid="${p.id}"><div class="body"><b>${esc(p.name)}</b> <span class="dpt ${p.kind}">${p.kind}</span><div class="dpn">from ${esc(p.who)} · ${when(p.created)}${p.parent ? ' · belongs to ' + esc(p.parent) : ''}</div>${p.aliases ? `<div class="dpa" style="margin-top:6px">${p.aliases.split(',').map(a => a.trim()).filter(Boolean).map(a => `<span class="chip">${esc(a)}</span>`).join('')}</div>` : ''}${p.note ? `<div class="dpn" style="margin-top:6px;opacity:.8">“${esc(p.note)}”</div>` : ''}</div><div class="acts"><button type="button" class="pri" data-pa="add">Add</button><button type="button" data-pa="no">Dismiss</button></div></div>`).join('') : '<div class="dpempty">Nothing is waiting. 🎉</div>';
      box.innerHTML = h; const open = list.length; const bd = $('dpsbadge'); bd.hidden = !open; bd.textContent = open;
      box.onclick = async e => {
        const b = e.target.closest('button[data-pa]'); if (!b) return; const id = +b.closest('[data-pid]').dataset.pid, p = list.find(x => x.id === id);
        if (b.dataset.pa === 'no') { await api('proposal_done', {id, status: 'dismissed'}); toast('Dismissed'); loadSuggest(); return; }
        openTab('names'); editor(null, p.kind, null, {name: p.name, aliases: p.aliases, parent: p.parent, onSaved: async () => { await api('proposal_done', {id, status: 'accepted'}); loadSuggest(); }});
      };
      return;
    }
    if (r !== 'member') { box.innerHTML = '<h2>Suggest a name</h2><p class="sub">Guests can look at the dictionary but not suggest names. Ask the owner for an account.</p>'; return; }
    h += `<h2>Suggest a name</h2><p class="sub">Is a game, character or artist missing? Tell the owner here. He checks it and adds it to the dictionary.</p>
      <div class="dpsgrid">
        <div class="dpf"><label for="sk">What is it?</label><select id="sk"><option value="category">A category (r34, anime, games …)</option><option value="franchise">A franchise (game, anime, series)</option><option value="character">A character</option><option value="artist">An artist</option></select></div>
        <div class="dpf"><label for="sn">Name</label><input id="sn" type="text" maxlength="120" autocomplete="off" placeholder="Honkai Star Rail"></div>
        <div class="dpf wide"><label for="sa">Other names (commas)</label><input id="sa" type="text" maxlength="400" autocomplete="off" placeholder="honkai star, hsr"></div>
        <div class="dpf" id="spw" hidden><label for="sp">Belongs to (the franchise, artist or category)</label><input id="sp" type="text" maxlength="120" autocomplete="off" placeholder="Honkai Star Rail"></div>
        <div class="dpf wide"><label for="sno">Anything he should know? (optional)</label><input id="sno" type="text" maxlength="300" autocomplete="off"></div>
      </div><div class="dperr" id="serr"></div><div class="dprow"><button type="button" class="pri" id="ssend">Send suggestion</button></div>`;
    if (list.length) h += `<h3 style="margin:22px 0 4px">Your suggestions</h3>` + list.map((p, i) => `<div class="dpitem" style="--i:${Math.min(i, 12)}"><div class="body"><b>${esc(p.name)}</b> <span class="dpt ${p.kind}">${p.kind}</span><div class="dpn">${when(p.created)}</div></div><span class="dpst ${p.status}">${p.status === 'open' ? 'waiting' : p.status}</span></div>`).join('');
    box.innerHTML = h; $('sk').onchange = () => { $('spw').hidden = !['character', 'franchise'].includes($('sk').value); };
    $('ssend').onclick = async () => {
      $('ssend').disabled = true; const r = await api('propose', {kind: $('sk').value, name: $('sn').value, aliases: $('sa').value, parent: $('sp').value, note: $('sno').value}); $('ssend').disabled = false;
      if (r.error) { $('serr').textContent = r.error; return; } toast('Sent. Thank you!'); loadSuggest();
    };
  }
  async function badge() { if (!D.owner) return; const d = await api('proposals'); const bd = $('dpsbadge'); if (d && d.proposals) { bd.hidden = !d.proposals.length; bd.textContent = d.proposals.length; } }

  load().then(() => { openTab((location.hash || '#names').slice(1), false); badge(); if (D.owner) { learnAll(true); loadIgnore(); } }); sortLog();   // the owner opening the page = the folders are looked at again (new character folders appear by themselves)
  addEventListener('load', moveInk); if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveInk);
})();
