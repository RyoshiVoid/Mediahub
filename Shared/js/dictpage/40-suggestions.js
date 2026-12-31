/* ---------------- suggestions from the library ---------------- */
async function find(source) {
    modal(
        `<h2>Find in my library</h2><p class="sub">The site looks at your folder names and file names and suggests entries. Nothing is added until you press Add.</p><div class="dpf"><label>Look in</label><select id="fsrc"><option value="video">Videos</option><option value="manga">Manga</option></select></div><div id="fsug"><div class="dpempty">Looking…</div></div><div class="acts"><button type="button" id="fcancel">Close</button></div>`,
    );
    $('fcancel').onclick = closeModal;
    if (typeof source === 'string') $('fsrc').value = source;
    $('fsrc').onchange = run;
    run();
    let found = {};
    const rerun = () => run();
    async function run() {
        const out = $('fsug');
        out.innerHTML = '<div class="dpempty">Looking…</div>';
        const d = await api('suggest&source=' + $('fsrc').value);
        if (d.error) {
            out.innerHTML = '<div class="dpempty">' + esc(d.error) + '</div>';
            return;
        }
        const ign = JSON.parse(localStorage.getItem('dpign') || '[]'),
            rows = [];
        const pair = (name, type, kidNames) =>
            `<button type="button" class="own pri" data-add="${esc(JSON.stringify({ n: name, t: type, k: kidNames || [] }))}">Add</button><button type="button" class="own" data-no="${esc(name)}">Remove</button>`;
        const resolution = (n) => /^(\d{3,4}[pi]?|[248]k|uhd|fhd|qhd|hd|sd|\d{3,4}\s*x\s*\d{3,4})$/i.test(String(n).trim()); // those have tags of their own
        for (const f of (d.folders || []).filter((f) => !ign.includes(f.name) && !resolution(f.name))) {
            const kidNames = (f.children || []).filter((c) => !c.known && !resolution(c.name)).map((c) => c.name);
            rows.push(
                `<div class="dpsug ${f.known ? 'known' : ''}"><span class="grow"><b>${esc(f.name)}</b> <span class="dpn">${f.files} file${f.files === 1 ? '' : 's'}${f.from ? ' · ' + esc(f.from) : ''}${kidNames.length ? ' · ' + kidNames.length + ' sub-folders' : ''}</span></span>${f.known ? '<span class="dpn">already known</span>' : pair(f.name, f.type, kidNames)}</div>`,
            );
        }
        const words = (d.words || []).filter((w) => !ign.includes(w.word) && !resolution(w.word));
        if (words.length)
            rows.push(
                '<h3 style="margin:14px 0 4px">Words that come back often</h3><p class="sub">These appear in many names and are not in the dictionary.</p>' +
                    words
                        .map(
                            (w) =>
                                `<div class="dpsug"><span class="grow"><b>${esc(w.word)}</b> <span class="dpn">${w.files} files</span></span>${pair(w.word, 'artist')}</div>`,
                        )
                        .join(''),
            );
        if (ign.length)
            rows.push(`<div class="dprow"><button type="button" data-restore="1">Show the ${ign.length} removed again</button></div>`);
        const chars = d.characters || [];
        if (chars.length)
            rows.unshift(
                '<h3 style="margin:14px 0 4px">Probably characters</h3><p class="sub">Words that come back in titles of one parody. Check each, then add.</p>' +
                    chars
                        .map(
                            (c, i) =>
                                `<div class="dpsug"><label class="grow"><input type="checkbox" data-ci="${i}"> <b>${esc(c.name)}</b> <span class="dpn">of ${esc(c.franchise)} · ${c.files} of ${c.of} titles</span></label><button type="button" class="own" data-w="${esc(c.name)}" data-t="franchise" title="Not a character">Add as franchise</button></div>`,
                        )
                        .join('') +
                    '<div class="dprow"><button type="button" class="pri" data-bulk="chars">Add the ticked characters</button></div>',
            );
        const many = (t) => (d.folders || []).filter((f) => f.type === t && !f.known && f.files >= 3);
        if ($('fsrc').value === 'manga' && (many('franchise').length || many('artist').length))
            rows.unshift(
                `<div class="dprow" style="margin:6px 0 10px">${many('franchise').length ? `<button type="button" class="pri" data-bulk="franchise">Add all ${many('franchise').length} parodies seen 3+ times</button>` : ''}${many('artist').length ? `<button type="button" data-bulk="artist">Add all ${many('artist').length} artists seen 3+ times</button>` : ''}</div>`,
            );
        found = d;
        out.innerHTML = rows.join('') || '<div class="dpempty">Nothing to suggest.</div>';
    }
    $('fsug').addEventListener('click', async (ev) => {
        const b = ev.target.closest('button');
        if (!b) return;
        b.disabled = true;
        if (b.dataset.restore) {
            localStorage.removeItem('dpign');
            await rerun();
            return;
        }
        if (b.dataset.no) {
            const l = JSON.parse(localStorage.getItem('dpign') || '[]');
            l.push(b.dataset.no);
            localStorage.setItem('dpign', JSON.stringify(l));
            b.closest('.dpsug').remove();
            return;
        }
        if (b.dataset.add) {
            // the full form: any type, other names ...; afterwards back to this list
            const x = JSON.parse(b.dataset.add),
                src = $('fsrc').value,
                back = () => find(src);
            editor(null, x.t, null, {
                name: x.n,
                pick: true,
                onCancel: back,
                onSaved: async (entry) => {
                    if (entry && entry.type === 'franchise')
                        for (const k of x.k) await api('add', { type: 'character', name: k, parent_id: entry.id });
                    await load();
                    back();
                },
            });
            return;
        }
        if (b.dataset.bulk) {
            const items =
                b.dataset.bulk === 'chars'
                    ? [...$('fsug').querySelectorAll('input[data-ci]:checked')].map((i) => {
                          const c = found.characters[+i.dataset.ci];
                          return { type: 'character', name: c.name, franchise: c.franchise };
                      })
                    : (found.folders || [])
                          .filter((f) => f.type === b.dataset.bulk && !f.known && f.files >= 3)
                          .map((f) => ({ type: f.type, name: f.name, alias: f.alias || '' }));
            if (!items.length) {
                toast('Tick at least one');
                b.disabled = false;
                return;
            }
            const r = await api('quickadd', { items: JSON.stringify(items) });
            if (r.error) {
                toast('⚠ ' + r.error);
                b.disabled = false;
                return;
            }
            toast('Added ' + r.added + learnedNote(r.learned));
            await load();
            await rerun();
            return;
        }
    });
}
