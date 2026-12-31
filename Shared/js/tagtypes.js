/* Your own tag types: the manager dialog (add / rename / recolour / delete, automatic rule) and the rule evaluator.
   Used by Manga and Video. The PHP twin of the rules is Shared/tagrules.php (tt_eval): keep both in step.
   TagTypesUI.create({video, get: () => ({types, assign}), post: async body => result, ask: async {title,name,text,yes,red} => bool,
       optional: preview: async (ruleValues, typeId) => {n, total, tags:[[tag, count]], more, scope?}   live "what would it find" under the rule
                 builtins: [[id, label]]   the built-in types a type's tags can be moved to
                 count: typeId => number    how many tags a type has (default: counted in assign)
                 move: async (fromId, toId|'') => result   moves all tags of a type (default: post({op:'move', id, to}))}) -> {open(focusNew), close(), isOpen()}
   post() also gets op 'reorder' (ids = JSON list of type ids) */
(function () {
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\\/-]/g, '\\$&');
    const slug = (s) =>
        String(s)
            .toLowerCase()
            .replace(/[^\p{L}\p{N}]+/gu, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 40);
    const SIGNS = [
        ['(', ')'],
        ['[', ']'],
        ['{', '}'],
        ['【', '】'],
        ['「', '」'],
        ['『', '』'],
        ['（', '）'],
        ['~', '~'],
        ['-', '-'],
        ['+', '+'],
        ['=', '='],
        ["'", "'"],
        ['@', '@'],
    ]; // all allowed in Windows folder names (< > " | are not)
    const RULES = [
        // [id, label in the list, help shown under it, video only]
        ['', 'Manual only (you give it tags)', 'No rule: you give tags this type yourself (Edit tags, tap a tag).'],
        [
            'sign',
            'Automatic: tags written between signs',
            'Every word or list written between the two signs becomes a tag: "(action, drama)" gives action and drama.',
        ],
        ['rest', 'Automatic: the title', 'The name without signs, brackets and trailing numbers (episode / chapter / season).'],
        [
            'words',
            'Automatic: when the name contains certain words',
            'Your words, separated by commas. "4k=2160p|uhd" = tag 4k, also found when the name says 2160p or uhd. Whole words only.',
        ],
        [
            'year',
            'Automatic: a year in the name',
            'Finds 1900-2099 in the name (1998, 2024). Choose the decade (1990s) if the exact year is too much.',
        ],
        ['initial', 'Automatic: first letter of the title', 'a-z and 0-9: a quick A-Z index of everything.'],
        [
            'regex',
            'Automatic: my own pattern (advanced)',
            'A regular expression. What sits in the first ( ) group becomes the tag; without a group, the whole match. Not case sensitive.',
        ],
        ['ext', 'Automatic: file type (mp4, mkv…)', 'The file extension of every video.', 1],
        [
            'size',
            'Automatic: file size',
            'Buckets by file size, smallest first, written as name<limit. The last one has no limit. Example: small<300MB, medium<1.5GB, large<6GB, huge',
            1,
        ],
    ];
    const SIZES_DEFAULT = 'small<300MB, medium<1.5GB, large<6GB, huge';
    function sizesErr(s) {
        // the same checks as tt_sizes() in Shared/tagrules.php (empty = the default buckets)
        s = String(s || '').trim() || SIZES_DEFAULT;
        const it = s
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean),
            M = { kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12 },
            seen = [];
        let prev = 0;
        if (it.length < 2 || it.length > 8) return 'Use 2 to 8 buckets, for example: small<300MB, medium<1.5GB, large';
        for (let i = 0; i < it.length; i++) {
            let name;
            if (i === it.length - 1) {
                if (it[i].includes('<')) return 'The last bucket has no limit: write just its name, for example: …, huge';
                name = it[i];
            } else {
                const m = /^(.+?)\s*<\s*([0-9]+(?:[.,][0-9]+)?)\s*(kb|mb|gb|tb)?$/i.exec(it[i]);
                if (!m) return 'Write each bucket like  small<300MB  (name, <, limit, then KB / MB / GB / TB)';
                const lim = parseFloat(m[2].replace(',', '.')) * M[(m[3] || 'mb').toLowerCase()];
                if (lim <= prev) return 'The limits must grow: every bucket is bigger than the one before';
                prev = lim;
                name = m[1];
            }
            const sl = slug(name);
            if (!sl) return 'Every bucket needs a name (letters or digits)';
            if (seen.includes(sl)) return 'Two buckets have the same name';
            seen.push(sl);
        }
        return '';
    }

    /* ---------- the rules (same results as tt_eval in Shared/tagrules.php) ---------- */
    const splitList = (t) =>
        t
            .split(/\s*[,;/|]\s*/)
            .map((x) => x.trim())
            .filter(Boolean);
    const signRe = (ty) => new RegExp(reEsc(ty.open) + '(.*?)' + reEsc(ty.close), 'g');
    function title(name, types, video) {
        for (const ty of types) if (ty.rule === 'sign' && ty.open) name = name.replace(signRe(ty), ' ');
        name = name
            .replace(/\([^()]*\)|\[[^\[\]]*\]|\{[^{}]*\}/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        if (video) name = name.replace(/[\s._#-]*s\d{1,2}[\s._-]*e\d{1,4}.*$/i, '');
        return name
            .replace(/[\s._#-]+(?:chapter|chap|ch|episode|ep|volume|vol|v|c)\.?[\s._#-]*\d+(?:\.\d+)?(?:\s*[-~]\s*\d+(?:\.\d+)?)?\s*$/i, '')
            .replace(/[\s._#-]*\d+(?:\.\d+)?(?:\s*[-~]\s*\d+(?:\.\d+)?)?\s*$/, '')
            .trim();
    }
    function parseWords(s) {
        return String(s || '')
            .split(/[,\n]+/)
            .map((w) => w.trim())
            .filter(Boolean)
            .map((w) => {
                const p = w.split('='),
                    canon = p[0].trim(),
                    al = [canon];
                if (p[1])
                    p[1].split('|').forEach((a) => {
                        if (a.trim()) al.push(a.trim());
                    });
                return [canon, al];
            });
    }
    const wordRe = (a) =>
        new RegExp(
            '(?<![\\p{L}\\p{N}])' +
                a
                    .toLowerCase()
                    .split(/[\s._-]+/)
                    .filter(Boolean)
                    .map(reEsc)
                    .join('[\\s._-]*') +
                '(?![\\p{L}\\p{N}])',
            'iu',
        );
    const wcache = new Map();
    function evalRule(ty, text, all, video) {
        // every tag (slug) this type finds in the text
        const out = [],
            rule = ty.rule || '';
        if (rule === 'sign') {
            for (const m of text.matchAll(signRe(ty))) for (const t of splitList(m[1])) if (/\p{L}/u.test(t)) out.push(slug(t));
        } else if (rule === 'rest') {
            const r = title(text, all, video);
            if (/\p{L}/u.test(r)) out.push(slug(r));
        } else if (rule === 'words') {
            let L = wcache.get(ty.words);
            if (!L) {
                L = parseWords(ty.words).map(([c, al]) => [c, al.map(wordRe)]);
                if (wcache.size > 50) wcache.clear();
                wcache.set(ty.words, L);
            }
            for (const [c, res] of L) if (res.some((r) => r.test(text))) out.push(slug(c));
        } else if (rule === 'year') {
            const ys = [...new Set(text.match(/(?<![0-9])(?:19|20)[0-9]{2}(?![0-9])/g) || [])].slice(0, 2);
            for (const y of ys) out.push(ty.opt === 'decade' ? y.slice(0, 3) + '0s' : y);
        } else if (rule === 'initial') {
            let r = title(text, all, video) || text;
            const m = r.match(/[\p{L}\p{N}]/u);
            if (m) out.push(/\p{N}/u.test(m[0]) ? '0-9' : m[0].toLowerCase());
        } else if (rule === 'regex') {
            try {
                for (const m of [...text.matchAll(new RegExp(ty.pat, 'giu'))].slice(0, 5)) {
                    const s = slug(m.length > 1 ? m[1] || '' : m[0]);
                    if (s) out.push(s);
                }
            } catch (e) {}
        }
        return [...new Set(out.filter(Boolean))];
    }

    /* ---------- the dialog ---------- */
    const signErr = (o, c) => {
        const ok = (x) => /^[^\p{L}\p{N}\s\\/:*?"<>|]{1,3}$/u.test(x);
        return ok(o) && ok(c)
            ? ''
            : 'A sign is 1-3 characters: no letters, digits, spaces or \\ / : * ? " < > |  (Windows does not allow those in folder names).';
    };
    function ruleHTML(t, video) {
        return '<div hidden>' + ruleHTML0(Object.assign({}, t, { rule: '' }), video) + '</div>';
    } // automatic rules were removed: the controls stay in the page, hidden (and always "manual"), so nothing else has to change
    function ruleHTML0(t, video) {
        // (old) the "Automatic" part of a type
        const rule = t.rule || '',
            pair = SIGNS.findIndex((p) => p[0] === t.open && p[1] === t.close),
            custom = rule === 'sign' && pair < 0,
            help = (RULES.find((r) => r[0] === rule) || RULES[0])[2];
        return (
            `<select class="kr" aria-label="Automatic rule">${RULES.filter((r) => video || !r[3])
                .map((r) => `<option value="${r[0]}"${r[0] === rule ? ' selected' : ''}>${esc(r[1])}</option>`)
                .join('')}</select>` +
            `<select class="ks" aria-label="Sign"${rule === 'sign' ? '' : ' hidden'}>${SIGNS.map((p, i) => `<option value="${i}"${i === pair ? ' selected' : ''}>${esc(p[0] + ' ' + p[1])}</option>`).join('')}<option value="c"${custom ? ' selected' : ''}>Other sign…</option></select>` +
            `<span class="kco"${custom ? '' : ' hidden'}><input class="ko" maxlength="3" value="${esc(t.open || '')}" placeholder="open" aria-label="Opening sign"><input class="kcl" maxlength="3" value="${esc(t.close || '')}" placeholder="close" aria-label="Closing sign"></span>` +
            `<select class="ky" aria-label="Year or decade"${rule === 'year' ? '' : ' hidden'}><option value="">Exact year (1998)</option><option value="decade"${t.opt === 'decade' ? ' selected' : ''}>Decade (1990s)</option></select>` +
            (video
                ? `<select class="ksrc" aria-label="Read the…"${rule && rule !== 'ext' && rule !== 'size' ? '' : ' hidden'}><option value="name">Reads: the file name</option><option value="folder"${t.src === 'folder' ? ' selected' : ''}>Reads: its folder name</option><option value="path"${t.src === 'path' ? ' selected' : ''}>Reads: the whole path</option></select>`
                : '') +
            `<textarea class="kw" rows="2" spellcheck="false" placeholder="1080p, 720p, 4k=2160p|uhd, x265=hevc|h265" aria-label="Words"${rule === 'words' ? '' : ' hidden'}>${esc(t.words || '')}</textarea>` +
            `<input class="kp" spellcheck="false" placeholder="e.g. \\bS(\\d+)E\\d+\\b" value="${esc(t.pat || '')}" aria-label="Pattern"${rule === 'regex' ? '' : ' hidden'}>` +
            `<input class="kz" spellcheck="false" placeholder="${SIZES_DEFAULT}" value="${esc(t.sizes || '')}" aria-label="Size buckets (empty = the default ones)"${rule === 'size' ? '' : ' hidden'}>` +
            `<small class="khelp">${esc(help)}</small><div class="kprev" aria-live="polite"></div>`
        );
    }
    const ruleVals = (box) => {
        // read the rule controls inside a row / the add box
        const q = (s) => box.querySelector(s),
            rule = q('.kr').value,
            o = { rule, open: '', close: '', words: '', pat: '', opt: '', sizes: '', src: q('.ksrc') ? q('.ksrc').value : 'name' };
        if (rule === 'sign') {
            const v = q('.ks').value;
            if (v !== 'c') [o.open, o.close] = SIGNS[+v];
            else {
                o.open = q('.ko').value;
                o.close = q('.kcl').value;
            }
        }
        if (rule === 'words') o.words = q('.kw').value;
        if (rule === 'regex') o.pat = q('.kp').value;
        if (rule === 'year') o.opt = q('.ky').value;
        if (rule === 'size') o.sizes = q('.kz').value.trim();
        return o;
    };
    const ruleErr = (v) => {
        if (v.rule === 'sign') return signErr(v.open, v.close);
        if (v.rule === 'words' && !parseWords(v.words).length) return 'Write at least one word (separate them with commas).';
        if (v.rule === 'regex') {
            if (!v.pat.trim()) return 'Write a pattern.';
            try {
                new RegExp(v.pat, 'iu');
            } catch (e) {
                return 'That pattern is not valid.';
            }
        }
        if (v.rule === 'size') return sizesErr(v.sizes);
        return '';
    };
    const showRule = (box, video) => {
        const q = (s) => box.querySelector(s),
            r = q('.kr').value,
            c = q('.ks').value === 'c';
        q('.ks').hidden = r !== 'sign';
        q('.kco').hidden = !(r === 'sign' && c);
        q('.ky').hidden = r !== 'year';
        q('.kw').hidden = r !== 'words';
        q('.kp').hidden = r !== 'regex';
        if (q('.kz')) q('.kz').hidden = r !== 'size';
        if (q('.ksrc')) q('.ksrc').hidden = !r || r === 'ext' || r === 'size';
        q('.khelp').textContent = (RULES.find((x) => x[0] === r) || RULES[0])[2];
    };

    function create(cfg) {
        const video = !!cfg.video;
        let m = document.getElementById('ttmodal');
        if (!m) {
            m = document.createElement('div');
            m.id = 'ttmodal';
            m.className = 'hmodal';
            m.hidden = true;
            m.setAttribute('role', 'dialog');
            m.setAttribute('aria-modal', 'true');
            m.innerHTML = `<div class="mbox glass"><h3>Tag types</h3>
                <p class="hint">Your own types sit next to the built-in ones. You give a type its tags by hand: Edit tags, then tap a tag. (Franchises, characters and artists come from the Dictionary by themselves.) Deleting a type never touches your files: its tags go back to where they were.</p>
                <div id="ttlist"></div>
                <div class="krow knew"><input id="ttname" placeholder="New type name" maxlength="24" autocomplete="off" spellcheck="false"><input id="ttcol" type="color" value="#f59e0b" aria-label="Colour"><button id="ttadd" class="primary" type="button">Add</button></div>
                <div class="krow krule" id="ttrule"></div><p id="tterr" class="kerr"></p><p id="ttmsg" class="kmsg" aria-live="polite"></p>
                <div class="mrow"><button id="ttclose" class="primary" type="button">Done</button></div></div>`;
            document.body.appendChild(m);
        }
        const $ = (id) => m.querySelector('#' + id),
            api = {};
        const err = (r) => {
            if (r && r.error) {
                $('tterr').textContent = r.error;
                return true;
            }
            return false;
        };
        const count = (id) => Object.values(cfg.get().assign).filter((v) => v === id).length,
            num = (id) => (cfg.count ? cfg.count(id) : count(id));
        const moveHTML = (t) => {
            // "Move its tags to…": built-in types, your other types, and Automatic (only for a type without a rule: the tags of an automatic type would come straight back)
            const own = cfg.get().types.filter((x) => x.id !== t.id),
                bi = cfg.builtins || [];
            return (
                `<select class="kmv" aria-label="Move all its tags to another type"${num(t.id) ? '' : ' disabled'}><option value="">Move its tags to…</option>` +
                (bi.length
                    ? `<optgroup label="Built-in">${bi.map((b) => `<option value="${esc(b[0])}">${esc(b[1])}</option>`).join('')}</optgroup>`
                    : '') +
                (own.length
                    ? `<optgroup label="Your types">${own.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</optgroup>`
                    : '') +
                (t.rule ? '' : '<option value="__auto">Automatic</option>') +
                '</select>'
            );
        };
        /* live preview: what would this rule find? (debounced, a newer answer replaces an older one) */
        function preview(box) {
            const el = box && box.querySelector('.kprev');
            if (!el || !cfg.preview) return;
            const v = ruleVals(box),
                e = ruleErr(v);
            clearTimeout(box._pt);
            box._ps = (box._ps || 0) + 1;
            if (!v.rule) {
                el.textContent = '';
                return;
            }
            if (e) {
                el.textContent = '';
                return;
            }
            el.textContent = 'Checking…';
            const seq = box._ps;
            box._pt = setTimeout(async () => {
                let r;
                try {
                    r = await cfg.preview(v, box.dataset.id || '');
                } catch (x) {
                    r = null;
                }
                if (seq !== box._ps || !el.isConnected) return;
                if (!r || r.error) {
                    el.textContent = r && r.error ? r.error : '';
                    return;
                }
                el.innerHTML = r.n
                    ? `<b>Finds ${r.n} of ${r.total}${r.scope ? ' ' + esc(r.scope) : ''}:</b> ` +
                      r.tags.map((x) => `<span>${esc(x[0])} <i>${x[1]}</i></span>`).join('') +
                      (r.more ? ` <em>+${r.more} more</em>` : '')
                    : `<b>Finds nothing</b> among ${r.total}${r.scope ? ' ' + esc(r.scope) : ''} yet.`;
            }, 250);
        }
        function render() {
            const T = cfg.get().types;
            $('ttlist').innerHTML = T.length
                ? T.map(
                      (t, i) =>
                          `<div class="ktype" data-id="${esc(t.id)}"><div class="krow khead"><input type="color" class="kc" value="${esc(t.color)}" aria-label="Colour"><input class="kn" value="${esc(t.name)}" maxlength="24" spellcheck="false" aria-label="Name"><button class="kup" type="button" aria-label="Move up" title="Move up"${i === 0 ? ' disabled' : ''}>▲</button><button class="kdn" type="button" aria-label="Move down" title="Move down"${i === T.length - 1 ? ' disabled' : ''}>▼</button></div><div class="krow kact"><small>${num(t.id)} tag${num(t.id) === 1 ? '' : 's'}</small>${moveHTML(t)}<button class="kdel" type="button">Delete</button></div><div class="krow krule">${ruleHTML(t, video)}</div></div>`,
                  ).join('')
                : '<p class="hint">No types of your own yet. Add one below.</p>';
            $('tterr').textContent = '';
        }
        const resetAdd = () => {
            $('ttrule').innerHTML = ruleHTML({}, video);
            $('ttmsg').textContent = '';
        }; // (only when the dialog opens or a type was added: editing another type must not wipe what you are typing here)
        api.open = (focusNew) => {
            render();
            resetAdd();
            m.hidden = false;
            (focusNew ? $('ttname') : $('ttclose')).focus();
        };
        api.close = () => {
            if (m.hidden) return;
            m.hidden = true;
            cfg.onClose && cfg.onClose();
        };
        api.isOpen = () => !m.hidden;
        $('ttrule').addEventListener('change', () => {
            showRule($('ttrule'), video);
            preview($('ttrule'));
        });
        const ruleBox = (e) => e.target.closest('.krule') && (e.target.closest('.ktype') || $('ttrule'));
        m.addEventListener('input', (e) => {
            const b = ruleBox(e);
            if (b) preview(b);
        });
        m.addEventListener('focusin', (e) => {
            const b = ruleBox(e);
            if (b && b.querySelector('.kprev') && !b.querySelector('.kprev').textContent) preview(b);
        });
        $('ttadd').onclick = async () => {
            const v = ruleVals($('ttrule')),
                e = ruleErr(v);
            if (e) {
                $('tterr').textContent = e;
                return;
            }
            const r = await cfg.post({ op: 'add', name: $('ttname').value, color: $('ttcol').value, ...v });
            if (err(r)) return;
            $('ttname').value = '';
            render();
            resetAdd();
        };
        $('ttname').addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.isComposing) {
                e.preventDefault();
                $('ttadd').click();
            }
        });
        $('ttlist').addEventListener('change', async (e) => {
            const box = e.target.closest('.ktype');
            if (!box || e.target.classList.contains('kmv')) return;
            showRule(box, video);
            const v = ruleVals(box),
                x = ruleErr(v);
            if (x) {
                $('tterr').textContent = x;
                return;
            }
            const id = box.dataset.id,
                r = await cfg.post({ op: 'edit', id, name: box.querySelector('.kn').value, color: box.querySelector('.kc').value, ...v });
            const bad = err(r);
            render();
            if (bad) $('tterr').textContent = r.error;
            else {
                $('ttmsg').textContent = '';
                if (e.target.closest('.krule')) preview($('ttlist').querySelector(`.ktype[data-id="${CSS.escape(id)}"]`));
            }
        });
        $('ttlist').addEventListener('change', async (e) => {
            // "Move its tags to…"
            const sel = e.target.closest('.kmv');
            if (!sel) return;
            const t = cfg.get().types.find((x) => x.id === sel.closest('.ktype').dataset.id),
                to = sel.value;
            sel.value = '';
            if (!t || !to) return;
            const n = num(t.id),
                tn =
                    to === '__auto'
                        ? 'Automatic'
                        : ((cfg.builtins || []).find((b) => b[0] === to) || [
                              0,
                              (cfg.get().types.find((x) => x.id === to) || {}).name || to,
                          ])[1];
            $('ttmsg').textContent = '';
            if (!n) {
                $('tterr').textContent = 'This type has no tags to move.';
                return;
            }
            if (
                !(await cfg.ask({
                    title: 'Move its tags?',
                    name: t.name,
                    text: `All ${n} tag${n === 1 ? '' : 's'} of “${t.name}” become “${tn}”. No file and no folder is changed.`,
                    yes: 'Move tags',
                }))
            )
                return;
            const r = await (cfg.move
                ? cfg.move(t.id, to === '__auto' ? '' : to)
                : cfg.post({ op: 'move', id: t.id, to: to === '__auto' ? '' : to }));
            render();
            if (err(r)) return;
            $('ttmsg').textContent = `Moved ${n} tag${n === 1 ? '' : 's'} to “${tn}”.`;
        });
        $('ttlist').addEventListener('click', async (e) => {
            // reorder
            const b = e.target.closest('.kup,.kdn');
            if (!b) return;
            const id = b.closest('.ktype').dataset.id,
                ids = cfg.get().types.map((x) => x.id),
                i = ids.indexOf(id),
                j = i + (b.classList.contains('kup') ? -1 : 1);
            if (i < 0 || j < 0 || j >= ids.length) return;
            [ids[i], ids[j]] = [ids[j], ids[i]];
            $('ttmsg').textContent = '';
            const r = await cfg.post({ op: 'reorder', ids: JSON.stringify(ids) });
            render();
            if (err(r)) return;
            const nb = $('ttlist').querySelector(`.ktype[data-id="${CSS.escape(id)}"] .${b.classList.contains('kup') ? 'kup' : 'kdn'}`);
            (nb && !nb.disabled
                ? nb
                : $('ttlist').querySelector(`.ktype[data-id="${CSS.escape(id)}"] .${b.classList.contains('kup') ? 'kdn' : 'kup'}`)
            )?.focus();
        });
        $('ttlist').addEventListener('click', async (e) => {
            const b = e.target.closest('.kdel');
            if (!b) return;
            const t = cfg.get().types.find((x) => x.id === b.closest('.ktype').dataset.id);
            if (!t) return;
            const n = num(t.id);
            if (
                !(await cfg.ask({
                    title: 'Delete this type?',
                    name: t.name,
                    text:
                        `Its ${n} tag${n === 1 ? '' : 's'} go back to Automatic` +
                        (t.rule ? ' (the ones its rule made disappear with it)' : '') +
                        '. No file and no folder is changed.',
                    yes: 'Delete type',
                    red: true,
                }))
            )
                return;
            const r = await cfg.post({ op: 'delete', id: t.id });
            render();
            if (err(r)) return;
        });
        $('ttclose').onclick = api.close;
        m.addEventListener('click', (e) => {
            if (e.target === m) api.close();
        });
        document.addEventListener(
            'keydown',
            (e) => {
                if (e.key === 'Escape' && !m.hidden && !(document.getElementById('qmodal') && !document.getElementById('qmodal').hidden)) {
                    e.stopImmediatePropagation();
                    api.close();
                }
            },
            true,
        );
        return api;
    }
    window.TagTypesUI = { create, evalRule, RULES, slug };
})();
