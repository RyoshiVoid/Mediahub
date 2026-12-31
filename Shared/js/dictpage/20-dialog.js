/* ---------------- dialog ---------------- */
const modal = (html) => {
    $('dpmod').innerHTML = html;
    $('dpmask').hidden = false;
    const f = $('dpmod').querySelector('input[type=text],textarea');
    if (f) f.focus();
};
const closeModal = () => {
    $('dpmask').hidden = true;
    $('dpmod').innerHTML = '';
};
$('dpmask').addEventListener('mousedown', (e) => {
    if (e.target === $('dpmask')) closeModal();
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('dpmask').hidden) closeModal();
});

function editor(e, type, parentId, pre) {
    // e = entry to edit, or null to add a new one of $type.  pre = {name, aliases, parent, onSaved}: a member's suggestion that is being added
    const isNew = !e,
        t = e ? e.type : type;
    const franchises = D.entries.filter((x) => x.type === 'franchise'),
        artists = D.entries.filter((x) => x.type === 'artist'),
        categories = D.entries.filter((x) => x.type === 'category');
    let par = e ? e.parent_id : parentId;
    if (!e && pre && pre.parent && !par) {
        const lc = pre.parent.toLowerCase(),
            m = franchises.concat(artists).find((x) => x.name.toLowerCase() === lc);
        if (m) par = m.id;
    }
    modal(`<h2>${isNew ? 'Add ' + (pre && pre.pick ? 'to the dictionary' : t) : 'Edit ' + esc(e.name)}</h2>
      ${isNew && pre && pre.pick ? `<div class="dpf"><label for="ftype">Type</label><select id="ftype">${['artist', 'franchise', 'character', 'category', 'tag'].map((x) => `<option value="${x}" ${x === t ? 'selected' : ''}>${x[0].toUpperCase() + x.slice(1)}</option>`).join('')}</select></div>` : ''}
      <div class="dpf"><label for="fn">Name</label><input id="fn" type="text" value="${esc(e ? e.name : (pre && pre.name) || '')}" autocomplete="off"></div>
      <div class="dpf"><label for="fsec">Use it in</label><select id="fsec">${[
          ['', 'Videos and manga'],
          ['video', 'Videos only'],
          ['manga', 'Manga only'],
      ]
          .map((o) => `<option value="${o[0]}" ${e && e.section === o[0] ? 'selected' : ''}>${o[1]}</option>`)
          .join('')}</select></div>
      ${
          t === 'category'
              ? `<div class="dpf"><label for="fp">Inside category (optional)</label><select id="fp"><option value="">(none)</option>${categories
                    .filter((x) => !e || x.id !== e.id)
                    .map((x) => `<option value="${x.id}" ${x.id === par ? 'selected' : ''}>${esc(x.name)}</option>`)
                    .join('')}</select><small>For example Anime inside r34.</small></div>`
              : ''
      }
      <div class="dpf chk"><input type="checkbox" id="fbadge" ${e && e.badge ? 'checked' : ''}><label for="fbadge">Show on thumbnails <small>(a badge on the video / manga card, so people see it before they press play or read)</small></label></div>
      ${t === 'franchise' ? `<div class="dpf"><label for="fp">Category</label><select id="fp"><option value="">(none)</option>${categories.map((x) => `<option value="${x.id}" ${x.id === par ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><small>For example r34, anime or games. Files of this franchise are sorted into Category / Franchise / Character.</small></div>` : ''}
      ${t === 'character' ? `<div class="dpf"><label for="fp">Belongs to</label><select id="fp"><option value="">(nothing: a character on its own)</option><optgroup label="Franchises">${franchises.map((x) => `<option value="${x.id}" ${x.id === par ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup><optgroup label="Artists (original characters)">${artists.map((x) => `<option value="${x.id}" ${x.id === par ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup></select></div>` : ''}
      <div class="dpf"><label for="fa">Other names (separate with commas)</label><input id="fa" type="text" value="${esc(e ? e.aliases.join(', ') : (pre && pre.aliases) || '')}" autocomplete="off"><small>The name itself always counts. Short forms and spellings go here, for example: honkai star, hsr</small></div>
      ${t === 'character' ? `<div class="dpf chk"><input id="fneed" type="checkbox" ${e && e.needs_parent ? 'checked' : ''}><label for="fneed">Only count it when its franchise is also found <small>(use this for common names like Robin, May or Ruby)</small></label></div>` : ''}
      ${t === 'artist' ? `<div class="dpf chk"><input id="fown" type="checkbox" ${e && e.own_folder ? 'checked' : ''}><label for="fown">Always keep this artist’s files together in their own folder</label></div>` : ''}
      <details><summary>Advanced</summary>
        <div class="dpf"><label for="ftag">Tag (leave empty to make it automatically)</label><input id="ftag" type="text" value="${esc((e && e.tag) || '')}" autocomplete="off"></div>
        <div class="dpf"><label for="ffold">Folder name when sorting (leave empty to use the name)</label><input id="ffold" type="text" value="${esc((e && e.folder) || '')}" autocomplete="off"></div></details>
      <div class="dperr" id="ferr"></div>
      <div class="acts">${isNew ? '' : '<button type="button" class="dng" id="fdel">Delete</button>'}<span class="grow"></span><button type="button" id="fcancel">Cancel</button><button type="button" class="pri" id="fsave">Save</button></div>`);
    $('fcancel').onclick = () => {
        closeModal();
        if (pre && pre.onCancel) pre.onCancel();
    };
    if ($('ftype'))
        $('ftype').onchange = () =>
            editor(null, $('ftype').value, null, Object.assign({}, pre, { name: $('fn').value, aliases: $('fa').value }));
    if ($('fdel'))
        $('fdel').onclick = async () => {
            const n = kids(e.id).length;
            if (!confirm('Delete “' + e.name + '”' + (n ? ' and its ' + n + ' character' + (n === 1 ? '' : 's') : '') + '?')) return;
            const r = await api('delete', { id: e.id });
            if (r.error) {
                $('ferr').textContent = r.error;
                return;
            }
            closeModal();
            toast('Deleted');
            load();
        };
    $('fsave').onclick = async () => {
        const name = $('fn').value.trim();
        if (!name) {
            $('ferr').textContent = 'Give it a name.';
            return;
        }
        const data = { name, aliases: $('fa').value, tag: $('ftag').value, folder: $('ffold').value, section: $('fsec').value };
        if (t === 'character') {
            data.parent_id = $('fp').value;
            if ($('fneed').checked) data.needs_parent = 1;
        }
        if (t === 'franchise' || t === 'category') data.parent_id = $('fp').value;
        if ($('fbadge').checked) data.badge = 1;
        if (t === 'artist' && $('fown').checked) data.own_folder = 1;
        if (isNew) data.type = t;
        else data.id = e.id;
        $('fsave').disabled = true;
        const r = await api(isNew ? 'add' : 'update', data);
        $('fsave').disabled = false;
        if (r.error) {
            $('ferr').textContent = r.error;
            return;
        }
        closeModal();
        toast('Saved' + learnedNote(r.learned));
        load();
        if (r.offers) showOffers(r.offers);
        if (pre && pre.onSaved) pre.onSaved(r.entry);
    };
}
