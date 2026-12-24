    function create(cfg) {
        const video = !!cfg.video; let m = document.getElementById('ttmodal');
        if (!m) {
            m = document.createElement('div'); m.id = 'ttmodal'; m.className = 'hmodal'; m.hidden = true; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
            m.innerHTML = `<div class="mbox glass"><h3>Tag types</h3>
                <p class="hint">Your own types sit next to the built-in ones. You give a type its tags by hand: Edit tags, then tap a tag. (Franchises, characters and artists come from the Dictionary by themselves.) Deleting a type never touches your files: its tags go back to where they were.</p>
                <div id="ttlist"></div>
                <div class="krow knew"><input id="ttname" placeholder="New type name" maxlength="24" autocomplete="off" spellcheck="false"><input id="ttcol" type="color" value="#f59e0b" aria-label="Colour"><button id="ttadd" class="primary" type="button">Add</button></div>
                <div class="krow krule" id="ttrule"></div><p id="tterr" class="kerr"></p><p id="ttmsg" class="kmsg" aria-live="polite"></p>
                <div class="mrow"><button id="ttclose" class="primary" type="button">Done</button></div></div>`;
            document.body.appendChild(m);
        }
        const $ = id => m.querySelector('#' + id), api = {};
        const err = r => { if (r && r.error) { $('tterr').textContent = r.error; return true; } return false; };
        const count = id => Object.values(cfg.get().assign).filter(v => v === id).length, num = id => cfg.count ? cfg.count(id) : count(id);
        const moveHTML = t => {   // "Move its tags to…": built-in types, your other types, and Automatic (only for a type without a rule: the tags of an automatic type would come straight back)
            const own = cfg.get().types.filter(x => x.id !== t.id), bi = cfg.builtins || [];
            return `<select class="kmv" aria-label="Move all its tags to another type"${num(t.id) ? '' : ' disabled'}><option value="">Move its tags to…</option>`
                + (bi.length ? `<optgroup label="Built-in">${bi.map(b => `<option value="${esc(b[0])}">${esc(b[1])}</option>`).join('')}</optgroup>` : '')
                + (own.length ? `<optgroup label="Your types">${own.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</optgroup>` : '')
                + (t.rule ? '' : '<option value="__auto">Automatic</option>') + '</select>';
        };
        /* live preview: what would this rule find? (debounced, a newer answer replaces an older one) */
        function preview(box) {
            const el = box && box.querySelector('.kprev'); if (!el || !cfg.preview) return;
            const v = ruleVals(box), e = ruleErr(v); clearTimeout(box._pt); box._ps = (box._ps || 0) + 1;
            if (!v.rule) { el.textContent = ''; return; }
            if (e) { el.textContent = ''; return; }
            el.textContent = 'Checking…';
            const seq = box._ps;
            box._pt = setTimeout(async () => {
                let r; try { r = await cfg.preview(v, box.dataset.id || ''); } catch (x) { r = null; }
                if (seq !== box._ps || !el.isConnected) return;
                if (!r || r.error) { el.textContent = r && r.error ? r.error : ''; return; }
                el.innerHTML = r.n ? `<b>Finds ${r.n} of ${r.total}${r.scope ? ' ' + esc(r.scope) : ''}:</b> ` + r.tags.map(x => `<span>${esc(x[0])} <i>${x[1]}</i></span>`).join('') + (r.more ? ` <em>+${r.more} more</em>` : '') : `<b>Finds nothing</b> among ${r.total}${r.scope ? ' ' + esc(r.scope) : ''} yet.`;
            }, 250);
        }
        function render() {
            const T = cfg.get().types;
            $('ttlist').innerHTML = T.length ? T.map((t, i) => `<div class="ktype" data-id="${esc(t.id)}"><div class="krow khead"><input type="color" class="kc" value="${esc(t.color)}" aria-label="Colour"><input class="kn" value="${esc(t.name)}" maxlength="24" spellcheck="false" aria-label="Name"><button class="kup" type="button" aria-label="Move up" title="Move up"${i === 0 ? ' disabled' : ''}>▲</button><button class="kdn" type="button" aria-label="Move down" title="Move down"${i === T.length - 1 ? ' disabled' : ''}>▼</button></div><div class="krow kact"><small>${num(t.id)} tag${num(t.id) === 1 ? '' : 's'}</small>${moveHTML(t)}<button class="kdel" type="button">Delete</button></div><div class="krow krule">${ruleHTML(t, video)}</div></div>`).join('') : '<p class="hint">No types of your own yet. Add one below.</p>';
            $('tterr').textContent = '';
        }
        const resetAdd = () => { $('ttrule').innerHTML = ruleHTML({}, video); $('ttmsg').textContent = ''; };   // (only when the dialog opens or a type was added: editing another type must not wipe what you are typing here)
        api.open = focusNew => { render(); resetAdd(); m.hidden = false; (focusNew ? $('ttname') : $('ttclose')).focus(); };
        api.close = () => { if (m.hidden) return; m.hidden = true; cfg.onClose && cfg.onClose(); };
        api.isOpen = () => !m.hidden;
        $('ttrule').addEventListener('change', () => { showRule($('ttrule'), video); preview($('ttrule')); });
        const ruleBox = e => e.target.closest('.krule') && (e.target.closest('.ktype') || $('ttrule'));
        m.addEventListener('input', e => { const b = ruleBox(e); if (b) preview(b); });
        m.addEventListener('focusin', e => { const b = ruleBox(e); if (b && b.querySelector('.kprev') && !b.querySelector('.kprev').textContent) preview(b); });
        $('ttadd').onclick = async () => {
            const v = ruleVals($('ttrule')), e = ruleErr(v); if (e) { $('tterr').textContent = e; return; }
            const r = await cfg.post({op: 'add', name: $('ttname').value, color: $('ttcol').value, ...v}); if (err(r)) return; $('ttname').value = ''; render(); resetAdd();
        };
        $('ttname').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('ttadd').click(); } });
        $('ttlist').addEventListener('change', async e => {
            const box = e.target.closest('.ktype'); if (!box || e.target.classList.contains('kmv')) return; showRule(box, video);
            const v = ruleVals(box), x = ruleErr(v); if (x) { $('tterr').textContent = x; return; }
            const id = box.dataset.id, r = await cfg.post({op: 'edit', id, name: box.querySelector('.kn').value, color: box.querySelector('.kc').value, ...v}); const bad = err(r); render(); if (bad) $('tterr').textContent = r.error;
            else { $('ttmsg').textContent = ''; if (e.target.closest('.krule')) preview($('ttlist').querySelector(`.ktype[data-id="${CSS.escape(id)}"]`)); }
        });
        $('ttlist').addEventListener('change', async e => {   // "Move its tags to…"
            const sel = e.target.closest('.kmv'); if (!sel) return; const t = cfg.get().types.find(x => x.id === sel.closest('.ktype').dataset.id), to = sel.value; sel.value = ''; if (!t || !to) return;
            const n = num(t.id), tn = to === '__auto' ? 'Automatic' : ((cfg.builtins || []).find(b => b[0] === to) || [0, (cfg.get().types.find(x => x.id === to) || {}).name || to])[1];
            $('ttmsg').textContent = ''; if (!n) { $('tterr').textContent = 'This type has no tags to move.'; return; }
            if (!await cfg.ask({title: 'Move its tags?', name: t.name, text: `All ${n} tag${n === 1 ? '' : 's'} of “${t.name}” become “${tn}”. No file and no folder is changed.`, yes: 'Move tags'})) return;
            const r = await (cfg.move ? cfg.move(t.id, to === '__auto' ? '' : to) : cfg.post({op: 'move', id: t.id, to: to === '__auto' ? '' : to})); render(); if (err(r)) return;
            $('ttmsg').textContent = `Moved ${n} tag${n === 1 ? '' : 's'} to “${tn}”.`;
        });
        $('ttlist').addEventListener('click', async e => {   // reorder
            const b = e.target.closest('.kup,.kdn'); if (!b) return; const id = b.closest('.ktype').dataset.id, ids = cfg.get().types.map(x => x.id), i = ids.indexOf(id), j = i + (b.classList.contains('kup') ? -1 : 1);
            if (i < 0 || j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; $('ttmsg').textContent = '';
            const r = await cfg.post({op: 'reorder', ids: JSON.stringify(ids)}); render(); if (err(r)) return;
            const nb = $('ttlist').querySelector(`.ktype[data-id="${CSS.escape(id)}"] .${b.classList.contains('kup') ? 'kup' : 'kdn'}`); (nb && !nb.disabled ? nb : $('ttlist').querySelector(`.ktype[data-id="${CSS.escape(id)}"] .${b.classList.contains('kup') ? 'kdn' : 'kup'}`))?.focus();
        });
        $('ttlist').addEventListener('click', async e => {
            const b = e.target.closest('.kdel'); if (!b) return; const t = cfg.get().types.find(x => x.id === b.closest('.ktype').dataset.id); if (!t) return; const n = num(t.id);
            if (!await cfg.ask({title: 'Delete this type?', name: t.name, text: `Its ${n} tag${n === 1 ? '' : 's'} go back to Automatic` + (t.rule ? ' (the ones its rule made disappear with it)' : '') + '. No file and no folder is changed.', yes: 'Delete type', red: true})) return;
            const r = await cfg.post({op: 'delete', id: t.id}); render(); if (err(r)) return;
        });
        $('ttclose').onclick = api.close; m.addEventListener('click', e => { if (e.target === m) api.close(); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden && !(document.getElementById('qmodal') && !document.getElementById('qmodal').hidden)) { e.stopImmediatePropagation(); api.close(); } }, true);
        return api;
    }
    window.TagTypesUI = {create, evalRule, RULES, slug};
})();
