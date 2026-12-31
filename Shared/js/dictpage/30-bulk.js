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
        $('bgo').disabled = true;
        const r = await api('import', { text: $('btx').value });
        $('bgo').disabled = false;
        if (r.error) {
            $('ferr').textContent = r.error;
            return;
        }
        toast(
            'Imported ' +
                (r.categories ? r.categories + ' categories, ' : '') +
                r.franchises +
                ' franchises, ' +
                r.artists +
                ' artists, ' +
                r.characters +
                ' characters' +
                learnedNote(r.learned),
        );
        if (r.errors && r.errors.length) {
            $('ferr').textContent = r.errors.slice(0, 3).join(' · ');
        } else closeModal();
        load();
    };
}
