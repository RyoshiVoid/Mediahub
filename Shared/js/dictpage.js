/* Dictionary page. Data: Shared/api/dict.php.  Changing things is for the owner; members see the list read-only and can SUGGEST entries (tab Suggestions); guests only look. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const API = 'Shared/api/dict.php';
  let D = {entries: [], priority: ['character', 'franchise', 'artist'], owner: false}, query = '';
  const toast = (m) => { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 3200); };
  async function api(a, data) {
    try {
      const r = data ? await fetch(API + '?a=' + a, {method: 'POST', body: new URLSearchParams(data)}) : await fetch(API + '?a=' + a);
      return await r.json();
    } catch (e) { return {error: 'The server did not answer'}; }
  }
  const ROLE = () => (window.HubAU && HubAU.acct && HubAU.acct.role) || 'guest';
  const byId = id => D.entries.find(e => e.id === id);
  const kids = id => D.entries.filter(e => e.parent_id === id && e.type === 'character');
  const franchisesOf = id => D.entries.filter(e => e.parent_id === id && e.type === 'franchise');

  /* ---------------- list ---------------- */
  function chips(e) { return e.aliases.length ? e.aliases.map(a => `<span class="chip">${esc(a)}</span>`).join('') : '<span class="dpn">no other names</span>'; }
  function matches(e) { if (!query) return true; const q = query.toLowerCase(); return e.name.toLowerCase().includes(q) || e.aliases.some(a => a.toLowerCase().includes(q)); }
  function render() {
    document.documentElement.classList.toggle('dpro', !D.owner);
    const tops = D.entries.filter(e => e.type !== 'character'), orphans = D.entries.filter(e => e.type === 'character' && !e.parent_id);
    const show = e => matches(e) || kids(e.id).some(matches) || franchisesOf(e.id).some(matches);
    const row = c => `<div class="dpc" data-id="${c.id}"><span class="nm">${esc(c.name)}</span>${c.needs_parent ? '<span class="q" title="Only counts when its franchise is found too">needs franchise</span>' : ''}${c.learned ? '<span class="lrn" title="Found by looking at your folders">from folders</span>' : ''}${c.badge ? '<span class="lrn bdg">on thumbnails</span>' : ''}<span class="dpa">${chips(c)}</span><span class="grow"></span><button type="button" class="own" data-act="edit">Edit</button></div>`;
    let ci = 0;
    const card = e => `<div class="dpe" data-id="${e.id}" style="--i:${Math.min(ci++, 14)}"><div class="dph"><b>${esc(e.name)}</b><span class="dpt ${e.type}">${e.type}</span>${e.badge ? '<span class="lrn bdg">on thumbnails</span>' : ''}${e.type === 'tag' ? '' : e.type === 'category' ? `<span class="dpn">${franchisesOf(e.id).length} franchise${franchisesOf(e.id).length === 1 ? '' : 's'}</span>` : `<span class="dpn">${kids(e.id).length} character${kids(e.id).length === 1 ? '' : 's'}</span>`}${e.type === 'franchise' && e.parent_id && byId(e.parent_id) ? `<span class="dpn">in ${esc(byId(e.parent_id).name)}</span>` : ''}${e.learned ? '<span class="lrn">from folders</span>' : ''}${e.own_folder ? '<span class="dpn">own folder</span>' : ''}<span class="grow"></span>${e.type === 'tag' ? '' : e.type === 'category' ? '<button type="button" class="own" data-act="addf">+ Franchise</button>' : '<button type="button" class="own" data-act="addc">+ Character</button>'}<button type="button" class="own" data-act="edit">Edit</button></div><div class="dpa">${chips(e)}</div>${e.type === 'category' ? (franchisesOf(e.id).length ? `<div class="dpa" style="margin-top:10px">${franchisesOf(e.id).map(f => `<span class="chip" data-go="${f.id}">${esc(f.name)}</span>`).join('')}</div>` : '') : (kids(e.id).length ? `<div class="dpk">${kids(e.id).filter(c => !query || matches(c) || matches(e)).map(row).join('')}</div>` : '')}</div>`;
    const parts = [...tops.filter(show).sort((a, b) => { const o = {category: 0, franchise: 1, artist: 2, tag: 3}; return a.type === b.type ? a.name.localeCompare(b.name) : o[a.type] - o[b.type]; }).map(card)];
    const orph = orphans.filter(matches); if (orph.length) parts.push(`<div class="dpe"><div class="dph"><b>Characters without a franchise</b></div><div class="dpk">${orph.map(row).join('')}</div></div>`);
    $('dplist').innerHTML = parts.join('') || `<div class="dpempty">${D.entries.length ? 'Nothing matches your search.' : 'The dictionary is empty. Add a franchise, or use “Paste / export” to add many at once, or “Find in my library” to get suggestions.'}</div>`;
    renderPrio(); stats();
  }
  function stats() {   // the three numbers in the page header
    const n = t => D.entries.filter(e => e.type === t).length; $('dstT').textContent = n('tag'); $('dstK').textContent = n('category'); $('dstF').textContent = n('franchise'); $('dstC').textContent = n('character'); $('dstA').textContent = n('artist');
    const r = ROLE(); $('dproleNote').textContent = D.owner ? '' : r === 'member' ? 'You can look everything up here and suggest new names (tab Suggestions). The owner adds them.' : 'You can look everything up here. Ask the owner for an account to suggest new names.';
  }
  function renderPrio() {
    const names = {character: 'Character folder (Franchise / Character)', franchise: 'Franchise folder', artist: 'Artist folder'};
    $('dpprol').innerHTML = D.priority.map((k, i) => `<div class="dpprow"><b>${i + 1}.</b><span>${names[k]}</span><span class="grow" style="flex:1"></span><span class="owneronly"><button type="button" data-p="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''}>▲</button><button type="button" data-p="${i}" data-d="1" ${i === 2 ? 'disabled' : ''}>▼</button></span></div>`).join('');
  }
  async function load() { const d = await api('list'); if (d.error) { toast('⚠ ' + d.error); return; } D = d; render(); }   // (returns a promise)

  /* ---------------- dialog ---------------- */
  const modal = html => { $('dpmod').innerHTML = html; $('dpmask').hidden = false; const f = $('dpmod').querySelector('input[type=text],textarea'); if (f) f.focus(); };
  const closeModal = () => { $('dpmask').hidden = true; $('dpmod').innerHTML = ''; };
  $('dpmask').addEventListener('mousedown', e => { if (e.target === $('dpmask')) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('dpmask').hidden) closeModal(); });

  function editor(e, type, parentId, pre) {   // e = entry to edit, or null to add a new one of $type.  pre = {name, aliases, parent, onSaved}: a member's suggestion that is being added
    const isNew = !e, t = e ? e.type : type;
    const franchises = D.entries.filter(x => x.type === 'franchise'), artists = D.entries.filter(x => x.type === 'artist'), categories = D.entries.filter(x => x.type === 'category');
    let par = e ? e.parent_id : parentId;
    if (!e && pre && pre.parent && !par) { const lc = pre.parent.toLowerCase(), m = franchises.concat(artists).find(x => x.name.toLowerCase() === lc); if (m) par = m.id; }
    modal(`<h2>${isNew ? 'Add ' + t : 'Edit ' + esc(e.name)}</h2>
      <div class="dpf"><label for="fn">Name</label><input id="fn" type="text" value="${esc(e ? e.name : (pre && pre.name) || '')}" autocomplete="off"></div>
      ${t === 'category' ? `<div class="dpf"><label for="fp">Inside category (optional)</label><select id="fp"><option value="">(none)</option>${categories.filter(x => !e || x.id !== e.id).map(x => `<option value="${x.id}" ${x.id === par ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><small>For example Anime inside r34.</small></div>` : ''}
      <div class="dpf chk"><input type="checkbox" id="fbadge" ${e && e.badge ? 'checked' : ''}><label for="fbadge">Show on thumbnails <small>(a badge on the video / manga card, so people see it before they press play or read)</small></label></div>
      ${t === 'franchise' ? `<div class="dpf"><label for="fp">Category</label><select id="fp"><option value="">(none)</option>${categories.map(x => `<option value="${x.id}" ${x.id === par ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><small>For example r34, anime or games. Files of this franchise are sorted into Category / Franchise / Character.</small></div>` : ''}
      ${t === 'character' ? `<div class="dpf"><label for="fp">Belongs to</label><select id="fp"><option value="">(nothing: a character on its own)</option><optgroup label="Franchises">${franchises.map(x => `<option value="${x.id}" ${x.id === par ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup><optgroup label="Artists (original characters)">${artists.map(x => `<option value="${x.id}" ${x.id === par ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup></select></div>` : ''}
      <div class="dpf"><label for="fa">Other names (separate with commas)</label><input id="fa" type="text" value="${esc(e ? e.aliases.join(', ') : (pre && pre.aliases) || '')}" autocomplete="off"><small>The name itself always counts. Short forms and spellings go here, for example: honkai star, hsr</small></div>
      ${t === 'character' ? `<div class="dpf chk"><input id="fneed" type="checkbox" ${e && e.needs_parent ? 'checked' : ''}><label for="fneed">Only count it when its franchise is also found <small>(use this for common names like Robin, May or Ruby)</small></label></div>` : ''}
      ${t === 'artist' ? `<div class="dpf chk"><input id="fown" type="checkbox" ${e && e.own_folder ? 'checked' : ''}><label for="fown">Always keep this artist’s files together in their own folder</label></div>` : ''}
      <details><summary>Advanced</summary>
        <div class="dpf"><label for="ftag">Tag (leave empty to make it automatically)</label><input id="ftag" type="text" value="${esc(e && e.tag || '')}" autocomplete="off"></div>
        <div class="dpf"><label for="ffold">Folder name when sorting (leave empty to use the name)</label><input id="ffold" type="text" value="${esc(e && e.folder || '')}" autocomplete="off"></div></details>
      <div class="dperr" id="ferr"></div>
      <div class="acts">${isNew ? '' : '<button type="button" class="dng" id="fdel">Delete</button>'}<span class="grow"></span><button type="button" id="fcancel">Cancel</button><button type="button" class="pri" id="fsave">Save</button></div>`);
    $('fcancel').onclick = closeModal;
    if ($('fdel')) $('fdel').onclick = async () => {
      const n = kids(e.id).length; if (!confirm('Delete “' + e.name + '”' + (n ? ' and its ' + n + ' character' + (n === 1 ? '' : 's') : '') + '?')) return;
      const r = await api('delete', {id: e.id}); if (r.error) { $('ferr').textContent = r.error; return; } closeModal(); toast('Deleted'); load();
    };
    $('fsave').onclick = async () => {
      const name = $('fn').value.trim(); if (!name) { $('ferr').textContent = 'Give it a name.'; return; }
      const data = {name, aliases: $('fa').value, tag: $('ftag').value, folder: $('ffold').value};
      if (t === 'character') { data.parent_id = $('fp').value; if ($('fneed').checked) data.needs_parent = 1; }
      if (t === 'franchise' || t === 'category') data.parent_id = $('fp').value;
      if ($('fbadge').checked) data.badge = 1;
      if (t === 'artist' && $('fown').checked) data.own_folder = 1;
      if (isNew) data.type = t; else data.id = e.id;
      $('fsave').disabled = true; const r = await api(isNew ? 'add' : 'update', data); $('fsave').disabled = false;
      if (r.error) { $('ferr').textContent = r.error; return; } closeModal(); toast('Saved' + learnedNote(r.learned)); load(); if (r.offers) showOffers(r.offers); if (pre && pre.onSaved) pre.onSaved();
    };
  }

  /* ---------------- bulk paste / export ---------------- */
  async function bulk() {
    const ex = await api('export');
    modal(`<h2>Paste or export</h2>
      <p class="sub">One line per franchise or artist. After <b>|</b> come its characters, separated by <b>;</b>. Other names go after <b>=</b>. A <b>?</b> after a character means “only when its franchise is found too”. Artists start with <b>@</b>. A category starts with <b>%</b> and lists its franchises after <b>|</b>.</p>
      <pre class="dpres" style="white-space:pre-wrap">Honkai Star Rail = honkai star, hsr | Robin? ; Firefly = fire fly ; Kafka
@rdreamer = r dreamer | Some Original Character
%r34 = rule34 | Genshin Impact ; Honkai Star Rail</pre>
      <div class="dpf"><textarea id="btx" spellcheck="false" placeholder="Paste here…">${esc(ex.text || '')}</textarea><small>This box starts with your whole dictionary, so you can copy it as a backup. Importing adds new entries and updates existing ones; it never deletes anything.</small></div>
      <div class="dperr" id="ferr"></div><div class="acts"><button type="button" id="fcancel">Close</button><span class="grow"></span><button type="button" class="pri" id="bgo">Import</button></div>`);
    $('fcancel').onclick = closeModal;
    $('bgo').onclick = async () => {
      $('bgo').disabled = true; const r = await api('import', {text: $('btx').value}); $('bgo').disabled = false;
      if (r.error) { $('ferr').textContent = r.error; return; }
      toast('Imported ' + (r.categories ? r.categories + ' categories, ' : '') + r.franchises + ' franchises, ' + r.artists + ' artists, ' + r.characters + ' characters' + learnedNote(r.learned)); if (r.errors && r.errors.length) { $('ferr').textContent = r.errors.slice(0, 3).join(' · '); } else closeModal(); load();
    };
  }

  /* ---------------- suggestions from the library ---------------- */
  async function find() {
    modal(`<h2>Find in my library</h2><p class="sub">The site looks at your folder names and file names and suggests entries. Nothing is added until you press Add.</p><div class="dpf"><label>Look in</label><select id="fsrc"><option value="video">Videos</option><option value="manga">Manga</option></select></div><div id="fsug"><div class="dpempty">Looking…</div></div><div class="acts"><button type="button" id="fcancel">Close</button></div>`);
    $('fcancel').onclick = closeModal; $('fsrc').onchange = run; run(); let found = {}; const rerun = () => run();
    async function run() {
      const out = $('fsug'); out.innerHTML = '<div class="dpempty">Looking…</div>'; const d = await api('suggest&source=' + $('fsrc').value); if (d.error) { out.innerHTML = '<div class="dpempty">' + esc(d.error) + '</div>'; return; }
      const ign = JSON.parse(localStorage.getItem('dpign') || '[]'), rows = [];
      for (const f of d.folders || []) {
        const kidsN = (f.children || []).filter(c => !c.known).length;
        rows.push(`<div class="dpsug ${f.known ? 'known' : ''}"><span class="grow"><b>${esc(f.name)}</b> <span class="dpt ${f.type}">${f.type}</span> <span class="dpn">${f.files} file${f.files === 1 ? '' : 's'}${f.from ? ' · ' + esc(f.from) : ''}${(f.children || []).length ? ' · ' + f.children.length + ' sub-folders' : ''}</span></span>${f.known ? '<span class="dpn">already known</span>' : `<button type="button" class="own pri" data-add="${esc(JSON.stringify({n: f.name, t: f.type, k: (f.children || []).filter(c => !c.known).map(c => c.name)}))}">${kidsN ? 'Add + ' + kidsN + ' characters' : 'Add'}</button>`}</div>`);
      }
      const words = (d.words || []).filter(w => !ign.includes(w.word));
      if (words.length) rows.push('<h3 style="margin:14px 0 4px">Words that come back often</h3><p class="sub">These appear in many names and are not in the dictionary: maybe an artist or a game.</p>' + words.map(w => `<div class="dpsug"><span class="grow"><b>${esc(w.word)}</b> <span class="dpn">${w.files} files</span></span><button type="button" class="own" data-w="${esc(w.word)}" data-t="artist">Artist</button><button type="button" class="own" data-w="${esc(w.word)}" data-t="franchise">Franchise</button><button type="button" class="own" data-w="${esc(w.word)}" data-t="ignore">Ignore</button></div>`).join(''));
      const chars = d.characters || [];
      if (chars.length) rows.unshift('<h3 style="margin:14px 0 4px">Probably characters</h3><p class="sub">Words that come back in titles of one parody. Check each, then add.</p>' + chars.map((c, i) => `<div class="dpsug"><label class="grow"><input type="checkbox" data-ci="${i}"> <b>${esc(c.name)}</b> <span class="dpn">of ${esc(c.franchise)} · ${c.files} of ${c.of} titles</span></label></div>`).join('') + '<div class="dprow"><button type="button" class="pri" data-bulk="chars">Add the ticked characters</button></div>');
      const many = t => (d.folders || []).filter(f => f.type === t && !f.known && f.files >= 3);
      if ($('fsrc').value === 'manga' && (many('franchise').length || many('artist').length)) rows.unshift(`<div class="dprow" style="margin:6px 0 10px">${many('franchise').length ? `<button type="button" class="pri" data-bulk="franchise">Add all ${many('franchise').length} parodies seen 3+ times</button>` : ''}${many('artist').length ? `<button type="button" data-bulk="artist">Add all ${many('artist').length} artists seen 3+ times</button>` : ''}</div>`);
      found = d;
      out.innerHTML = rows.join('') || '<div class="dpempty">Nothing to suggest.</div>';
    }
    $('fsug').addEventListener('click', async ev => {
      const b = ev.target.closest('button'); if (!b) return; b.disabled = true;
      if (b.dataset.bulk) {
        const items = b.dataset.bulk === 'chars' ? [...$('fsug').querySelectorAll('input[data-ci]:checked')].map(i => { const c = found.characters[+i.dataset.ci]; return {type: 'character', name: c.name, franchise: c.franchise}; })
          : (found.folders || []).filter(f => f.type === b.dataset.bulk && !f.known && f.files >= 3).map(f => ({type: f.type, name: f.name, alias: f.alias || ''}));
        if (!items.length) { toast('Tick at least one'); b.disabled = false; return; }
        const r = await api('quickadd', {items: JSON.stringify(items)}); if (r.error) { toast('⚠ ' + r.error); b.disabled = false; return; } toast('Added ' + r.added + learnedNote(r.learned)); await load(); await rerun(); return;
      }
      if (b.dataset.add) { const x = JSON.parse(b.dataset.add); const r = await api('add', {type: x.t, name: x.n}); if (r.error) { toast('⚠ ' + r.error); b.disabled = false; return; }
        for (const k of x.k) await api('add', {type: 'character', name: k, parent_id: r.entry.id}); toast('Added ' + x.n); b.closest('.dpsug').classList.add('known'); b.replaceWith(Object.assign(document.createElement('span'), {className: 'dpn', textContent: 'added'})); load(); }
      else if (b.dataset.w) { if (b.dataset.t === 'ignore') { const l = JSON.parse(localStorage.getItem('dpign') || '[]'); l.push(b.dataset.w); localStorage.setItem('dpign', JSON.stringify(l)); b.closest('.dpsug').remove(); }
        else { const r = await api('add', {type: b.dataset.t, name: b.dataset.w}); if (r.error) { toast('⚠ ' + r.error); b.disabled = false; return; } toast('Added ' + b.dataset.w); b.closest('.dpsug').remove(); load(); } }
    });
  }

  /* ---------------- try it ---------------- */
  async function test() {
    const p = $('dptin').value.trim(); if (!p) return; const out = $('dptout'); out.innerHTML = '<div class="dpres">…</div>';
    const r = await api('test', {path: p}); if (r.error) { out.innerHTML = '<div class="dpres warn">' + esc(r.error) + '</div>'; return; }
    let h = '';
    h += (r.tags || []).length ? r.tags.map(t => `<div class="dpres"><b>${esc(t.tag)}</b> <span class="dpt ${t.type}">${t.type}</span><div class="why">${t.why.map(w => (t.implied ? '' : 'matched ') + esc(w)).join(' · ')}</div></div>`).join('') : '<div class="dpres warn">Nothing in the dictionary matches this name.</div>';
    h += (r.ambiguous || []).map(a => `<div class="dpres warn">“${esc(a.alias)}” (in ${esc(a.label)}) could be: ${a.options.map(o => esc(o.name) + (o.parent ? ' (' + esc(o.parent) + ')' : '')).join(' or ')}. Nothing was tagged for it: put the file in a franchise folder or add the franchise to its name.</div>`).join('');
    const f = r.folder || {}; h += `<div class="dpres">Would be sorted into: ${f.path ? '<span class="dpfold">' + esc(f.path) + '</span>' : '<span class="dpfold">nowhere yet</span>'} <span class="why">(${esc(f.reason || '')})</span></div>`;
    out.innerHTML = h;
  }

  /* ---------------- sort files into folders (videos) ---------------- */
  // one section for both libraries: the same actions, answered by Video/api.php (sortplan, sortrun ...) or Manga/api/sort.php (plan, run ...)
  const SORT = {video: {url: 'Video/api.php', n: {plan: 'sortplan', run: 'sortrun', undo: 'sortundo', log: 'sortlog', inbox: 'sortinbox'}, ph: 'empty = files lying loose at the top of the video library', lbl: 'Sort the videos that are in this folder', what: 'file'},
                manga: {url: 'Manga/api/sort.php', n: {plan: 'plan', run: 'run', undo: 'undo', log: 'log', inbox: 'inbox'}, ph: 'the manga folder to sort, for example nhentai', lbl: 'Sort the galleries and folders that are directly in this manga folder', what: 'folder'}};
  const cfg = () => SORT[$('dssrc').value];
  async function vapi(a, data) { const c = cfg(), u = c.url + '?a=' + c.n[a]; try { const r = data ? await fetch(u, {method: 'POST', body: new URLSearchParams(data)}) : await fetch(u); return await r.json(); } catch (e) { return {error: 'The server did not answer'}; } }
  function sortSwitch() { const c = cfg(); $('dsin').placeholder = c.ph; $('dsinl').textContent = c.lbl; $('dsplan').innerHTML = ''; $('dsin').value = ''; sortLog(); }
  async function sortLog() {
    const d = await vapi('log'); if (d.error) return; if (document.activeElement !== $('dsin')) $('dsin').value = d.inbox || '';
    $('dslog').innerHTML = (d.batches || []).map(b => `<div class="dslog"><span class="grow">${new Date(b.t * 1000).toLocaleString()} · ${b.moves.length} ${cfg().what}${b.moves.length === 1 ? '' : 's'} moved${b.undone ? ' · <i>undone</i>' : ''}</span>${b.undone ? '' : `<button type="button" data-undo="${esc(b.id)}">Undo</button>`}</div>`).join('') || '<div class="dpn">Nothing sorted yet.</div>';
  }
  async function sortPreview() {
    const out = $('dsplan'); out.innerHTML = '<div class="dpempty">Looking…</div>'; const d = await vapi('plan'); if (d.error) { out.innerHTML = '<div class="dpres warn">' + esc(d.error) + '</div>'; return; }
    const rows = d.rows || []; let h = ''; if (d.error) { out.innerHTML = '<div class="dpres warn">' + esc(d.error) + '</div>'; return; }
    if (rows.length && d.total > rows.length) h += `<div class="dpn" style="margin:8px 0">Showing the first ${rows.length} of ${d.total}. “Move” moves the ticked ones; <button type="button" id="dsgoall">Move all ${d.total}</button> moves everything in the plan (the server works it out again and moves nothing else).</div>`;
    if (rows.length) h += `<div class="dsbar"><label><input type="checkbox" id="dsall" checked> select all</label><span class="grow"></span><span class="dpn" id="dscount"></span><button type="button" class="pri" id="dsgo">Move</button></div>` + rows.map(r => `<label class="dsrow"><input type="checkbox" class="dsc" value="${r.id}" checked><span class="t">${esc(r.from)}<br>→ <span class="to">${esc(r.to)}</span><br><span class="why">${esc(r.reason)}</span></span></label>`).join('');
    if (!rows.length) h += '<div class="dpres">Nothing to move' + (d.nothing ? '' : '.') + '</div>';
    if (d.nothing) h += `<div class="dpn" style="margin:8px 0">${d.nothing} file${d.nothing === 1 ? '' : 's'} in this folder match nothing in the dictionary, so they stay.</div>`;
    if ((d.skipped || []).length) h += '<details><summary>' + d.skipped.length + ' left alone</summary>' + d.skipped.map(s => `<div class="dpres warn"><b>${esc(s.path)}</b><br>${esc(s.why)}</div>`).join('') + '</details>';
    out.innerHTML = h; const upd = () => { const n = out.querySelectorAll('.dsc:checked').length; if ($('dscount')) $('dscount').textContent = n + ' of ' + rows.length + ' selected'; if ($('dsgo')) { $('dsgo').disabled = !n; $('dsgo').textContent = 'Move ' + n + ' file' + (n === 1 ? '' : 's'); } }; upd();
    out.onchange = e => { if (e.target.id === 'dsall') out.querySelectorAll('.dsc').forEach(c => c.checked = e.target.checked); upd(); };
    if ($('dsgoall')) $('dsgoall').onclick = async () => {
      if (!confirm('Move all ' + d.total + ' ' + cfg().what + 's into their folders? Every sort can be undone from “Earlier sorts”.')) return; $('dsgoall').disabled = true;
      const r = await vapi('run', {all: '1'}); if (r.error) { toast('⚠ ' + r.error); $('dsgoall').disabled = false; return; }
      toast('Moved ' + r.moved + ' ' + cfg().what + (r.moved === 1 ? '' : 's') + ((r.failed || []).length ? ' · ' + r.failed.length + ' failed: ' + r.failed[0].why : '')); sortLog(); sortPreview();
    };
    if ($('dsgo')) $('dsgo').onclick = async () => {
      const ids = [...out.querySelectorAll('.dsc:checked')].map(c => c.value).join(','); if (!ids) return; $('dsgo').disabled = true;
      const r = await vapi('run', {ids}); if (r.error) { toast('⚠ ' + r.error); $('dsgo').disabled = false; return; }
      toast('Moved ' + r.moved + ' ' + cfg().what + (r.moved === 1 ? '' : 's') + ((r.failed || []).length ? ' · ' + r.failed.length + ' failed: ' + r.failed[0].why : '')); sortLog(); sortPreview();
    };
  }
  $('dssrc').onchange = sortSwitch; $('dsprev').onclick = sortPreview;
  $('dsset').onclick = async () => { const r = await vapi('inbox', {inbox: $('dsin').value}); toast(r.error ? '⚠ ' + r.error : 'Saved'); };
  $('dslog').addEventListener('click', async e => { const b = e.target.closest('button[data-undo]'); if (!b || !confirm('Move these files back where they were?')) return; b.disabled = true; const r = await vapi('undo', {batch: b.dataset.undo}); toast(r.error ? '⚠ ' + r.error : 'Moved back ' + r.restored + ((r.failed || []).length ? ' · ' + r.failed.length + ' could not: ' + r.failed[0].why : '')); sortLog(); sortPreview(); });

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
  /* ---------------- learning from folders ---------------- */
  const learnedNote = l => (l && l.length) ? ' · ' + l.length + ' character' + (l.length === 1 ? '' : 's') + ' found in your folders' : '';
  function showOffers(offers) {   // folders inside a category folder that no entry knows: each can be a franchise or a category of its own
    const box = $('dpoffers'); if (!offers || !offers.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '<h3>Found in your folders</h3><p class="sub">These folders sit inside a category folder but are not in the dictionary yet. Tick them and say what each one is: a franchise, a character, or a category of its own (folders like that are pre-set when they hold names the dictionary knows). “Not these” stops them being offered.</p>' + offers.map(o => `<div class="dpoffer" data-cat="${o.category}"><b>${esc(o.catname)}</b><div class="dpoffnames">${o.items.map(it => `<span class="chip chk"><label><input type="checkbox" value="${esc(it.name)}"> ${esc(it.name)}</label><select aria-label="What is ${esc(it.name)}?"><option value="franchise">franchise</option><option value="category" ${it.as === 'category' ? 'selected' : ''}>category</option><option value="character">character</option></select></span>`).join('')}</div><div class="dprow"><button type="button" data-oa="all">Tick all</button><button type="button" class="pri" data-oa="add">Add the ticked</button><button type="button" data-oa="no">Not these</button></div></div>`).join('');
    box.onclick = async e => {
      const b = e.target.closest('button[data-oa]'); if (!b) return; const wrap = b.closest('.dpoffer'); if (b.dataset.oa === 'all') { wrap.querySelectorAll('input').forEach(i => i.checked = true); return; }
      const items = [...wrap.querySelectorAll('input:checked')].map(i => ({name: i.value, as: i.closest('.chk').querySelector('select').value})); if (!items.length) { toast('Tick at least one'); return; }
      b.disabled = true; const r = await api('learn_franchises', {category: wrap.dataset.cat, items: JSON.stringify(items), dismiss: b.dataset.oa === 'no' ? '1' : ''}); if (r.error) { toast('⚠ ' + r.error); b.disabled = false; return; }
      toast(b.dataset.oa === 'no' ? 'Okay, not offered again' : 'Added ' + r.franchises.length + learnedNote(r.learned)); await load(); showOffers(r.offers);
    };
  }
  async function loadIgnore() { const t = $('dpign'); if (!t || !D.owner) return; const r = await api('learn_ignore'); if (r.names) t.value = r.names.join(', '); }
  if ($('dpignsave')) $('dpignsave').onclick = async () => { const r = await api('learn_ignore', {names: $('dpign').value}); if (r.error) { toast('⚠ ' + r.error); return; } toast('Saved' + (r.removed ? ' · removed ' + r.removed + ' learned character' + (r.removed === 1 ? '' : 's') : '')); $('dpign').value = r.names.join(', '); load(); };
  async function learnAll(quiet) { const r = await api('learn', {}); if (r.error) { if (!quiet) toast('⚠ ' + r.error); return; } if (r.learned.length) { toast('Found ' + r.learned.length + ' character' + (r.learned.length === 1 ? '' : 's') + ' in your folders and added ' + (r.learned.length === 1 ? 'it' : 'them')); await load(); } else if (!quiet) toast('Nothing new in your folders'); showOffers(r.offers); }
  if ($('dplearn')) $('dplearn').onclick = () => learnAll(false);

  /* ---------------- tabs ---------------- */
  const TABS = ['names', 'try', 'suggest', 'sort'];
  function moveInk() { const on = document.querySelector('#dptabs button.on'), ink = document.querySelector('#dptabs .ink'); if (!on || !ink || !on.offsetWidth) return; ink.style.width = on.offsetWidth + 'px'; ink.style.transform = 'translateX(' + on.offsetLeft + 'px)'; on.scrollIntoView && on.scrollIntoView({block: 'nearest', inline: 'center'}); }
  function openTab(name, push) {
    if (!TABS.includes(name)) name = 'names';
    document.querySelectorAll('#dptabs button').forEach(b => { const on = b.dataset.tab === name; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    document.querySelectorAll('.dppanel').forEach(p => { const on = p.id === 'p-' + name; if (on && p.hidden) { p.hidden = false; p.classList.remove('on'); void p.offsetWidth; } p.classList.toggle('on', on); if (!on) p.hidden = true; });
    moveInk(); if (push !== false) history.replaceState(null, '', '#' + name);
    if (name === 'suggest') loadSuggest();
  }
  document.querySelectorAll('#dptabs button').forEach(b => b.onclick = () => openTab(b.dataset.tab));
  addEventListener('resize', moveInk);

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
