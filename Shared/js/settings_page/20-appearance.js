  /* ---------- panes ---------- */
  var T = hubKey('theme'), A = hubKey('accent'), BG = hubKey('bg'), MO = hubKey('motion'), DE = hubKey('density');
  var panes = [];

  var animShared = {};
  panes.push({id: 'appearance', icon: 'palette', title: 'Appearance', sub: 'Looks the same in Video and Manga. Changes apply instantly.', build: function () {
    var swatch = el('div', {class: 'swatches'}), custom = el('input', {type: 'color', title: 'Custom colour', value: '#3b82f6'});
    var sw = H.ACCENTS.map(function (c) { var b = el('button', {type: 'button', title: c, style: '--c:' + c, onclick: function () { A.set(c); refreshAll(); say('Saved'); }}); swatch.appendChild(b); return [b, c]; });
    custom.oninput = function () { A.set(custom.value); refreshAll(); };
    custom.onchange = function () { say('Saved'); }; swatch.appendChild(custom);
    var hexa = el('input', {type: 'text', class: 'hexin', maxlength: 7, spellcheck: 'false', placeholder: '#rrggbb', 'aria-label': 'Accent colour as hex'});
    hexa.oninput = function () { var v = hexa.value.trim(); if (v && v[0] !== '#') v = '#' + v; var good = /^#[0-9a-f]{6}$/i.test(v); hexa.classList.toggle('bad', !good); if (good) { A.set(v.toLowerCase()); refreshAll(); } };
    hexa.onchange = function () { if (!hexa.classList.contains('bad')) say('Saved'); }; swatch.appendChild(hexa);
    refreshers.push(function () { var cur = (A.get() || '').toLowerCase(); sw.forEach(function (p) { p[0].classList.toggle('on', p[1] === cur); }); if (/^#[0-9a-f]{6}$/i.test(cur)) { custom.value = cur; if (document.activeElement !== hexa) { hexa.value = cur; hexa.classList.remove('bad'); } } });
    var tiles = el('div', {class: 'bgtiles'}), bgs = [['gradient', 'Gradient', 'gr'], ['plain', 'Plain', 'p']].map(function (o) {
      var b = el('button', {type: 'button', class: o[2], onclick: function () { BG.set(o[0]); refreshAll(); say('Saved'); }}, [el('i'), o[1]]); tiles.appendChild(b); return [b, o[0]];
    });
    /* Gradient: pick your two colours (hex or picker) */
    var gcols = el('div', {class: 'gcols'}), gk = [['bgc1', 'Colour 1'], ['bgc2', 'Colour 2']].map(function (o) {
      var pk = el('input', {type: 'color', 'aria-label': o[1]}), hx = el('input', {type: 'text', class: 'hexin', maxlength: 7, spellcheck: 'false', placeholder: '#rrggbb', 'aria-label': o[1] + ' hex'});
      var put = function (v) { var p = {}; p[o[0]] = v; H.set(p); refreshAll(); };
      pk.oninput = function () { put(pk.value); }; pk.onchange = function () { say('Saved'); };
      hx.oninput = function () { var v = hx.value.trim(); if (v && v[0] !== '#') v = '#' + v; var good = /^#[0-9a-f]{6}$/i.test(v); hx.classList.toggle('bad', !good); if (good) { var p = {}; p[o[0]] = v.toLowerCase(); H.set(p); pk.value = v; } };
      hx.onchange = function () { if (!hx.classList.contains('bad')) say('Saved'); };
      gcols.appendChild(el('label', {}, [o[1], pk, hx])); return [o[0], pk, hx];
    });
    refreshers.push(function () { bgs.forEach(function (p) { p[0].classList.toggle('on', p[1] === BG.get()); }); (gcols.closest('.setrow') || gcols).style.display = BG.get() === 'gradient' ? '' : 'none'; gk.forEach(function (g) { var v = H.cfg[g[0]]; g[1].value = v; if (document.activeElement !== g[2]) { g[2].value = v; g[2].classList.remove('bad'); } }); });
    var BL = hubKey('blur'), GL = hubKey('glass'), GA = hubKey('gap'), TI = hubKey('titles'), TL = hubKey('tagLook'), TCn = hubKey('tagCounts'), MQ = hubKey('mq'), BQ = hubKey('bgq');

    /* tag colours: one picker per kind, with a live preview of how the pills look */
    var prev = el('div', {class: 'tagprev', 'aria-hidden': 'true'}), cols = el('div', {class: 'tagcols'});
    H.TAGK.forEach(function (k) {
      prev.appendChild(el('span', {class: 'tp k-' + k[0]}, [k[1], el('i', {}, String(k[0].length + 3))]));
      var inp = el('input', {type: 'color', 'aria-label': k[1] + ' colour'});
      var cur = function () { var c = (H.cfg.tagColors || {})[k[0]]; return /^#[0-9a-f]{6}$/i.test(c || '') ? c : k[3]; };
      inp.oninput = function () { var o = Object.assign({}, H.cfg.tagColors); o[k[0]] = inp.value; H.set({tagColors: o}); };
      inp.onchange = function () { say('Saved'); };
      refreshers.push(function () { inp.value = cur(); });
      cols.appendChild(el('label', {class: 'tagcol', title: k[2]}, [inp, el('span', {}, [el('b', {}, k[1]), el('small', {}, k[2])])]));
    });
    var resetCols = el('button', {type: 'button', class: 'btn small', onclick: function () { H.set({tagColors: {}}); refreshAll(); say('Tag colours reset'); }}, 'Reset colours');

    /* your own tag types (made with "Tags > Types" in Video and Manga): listed here with a colour picker each. They live on the server, so a colour changed here
       changes everywhere (same call as the types dialog; every other field of the type is sent back unchanged) */
    var ctypes = el('div', {class: 'tagcols'});
    var TSRC = [['Video', 'Video/api.php?a=types', 'Video/api.php?a=types'], ['Manga', 'Manga/api/tagtypes.php', 'Manga/api/tagtypes.php']];
    var ruleText = function (t) { var r = t.rule || ''; return !r ? 'manual' : r === 'sign' ? 'automatic: between ' + t.open + ' ' + t.close : r === 'rest' ? 'automatic: everything except signs and numbers' : 'automatic: ' + r; };
    function loadTypes() {
      ctypes.textContent = 'Loading…';
      Promise.all(TSRC.map(function (s) {
        return fetch(s[1], {cache: 'no-store'}).then(function (r) { return r.json(); }).then(function (d) { return {sec: s[0], url: s[2], types: Array.isArray(d.types) ? d.types : []}; }).catch(function () { return {sec: s[0], types: null}; });
      })).then(function (all) {
        ctypes.textContent = ''; var any = false;
        Array.prototype.slice.call(prev.querySelectorAll('.tp.own')).forEach(function (n) { n.remove(); });
        all.forEach(function (s) {
          if (s.types === null) { ctypes.appendChild(el('p', {class: 'hint'}, s.sec + ': not reachable right now.')); return; }
          s.types.forEach(function (t) {
            any = true;
            prev.appendChild(el('span', {class: 'tp own', style: '--k:' + t.color}, [t.name, el('i', {}, String(s.sec[0]))]));
            var inp = el('input', {type: 'color', value: t.color, 'aria-label': t.name + ' colour'});
            inp.onchange = function () {
              var body = new URLSearchParams({op: 'edit', id: t.id}); Object.keys(t).forEach(function (k) { if (k !== 'id') body.set(k, k === 'color' ? inp.value : t[k]); });
              fetch(s.url, {method: 'POST', body: body}).then(function (r) { return r.json(); }).then(function (d) { if (d.error) { say(d.error); inp.value = t.color; } else { t.color = inp.value; say('Saved: ' + t.name + ' (' + s.sec + ')'); loadTypes(); } }).catch(function () { say('Could not save (server not reachable)'); inp.value = t.color; });
            };
            ctypes.appendChild(el('label', {class: 'tagcol', title: s.sec + ' type, ' + ruleText(t)}, [inp, el('span', {}, [el('b', {}, t.name), el('small', {}, s.sec + ' · ' + ruleText(t))])]));
          });
        });
        if (!any) ctypes.appendChild(el('p', {class: 'hint'}, 'No own types yet. Make one with Edit tags > ⚙ Types in Video or Manga: it shows up here by itself.'));
      });
    }
    loadTypes();
    animShared.tiles = tiles; animShared.gcols = gcols;   // (these two live in the Animations section now)
    return [
      grp('Colours'),
      row('Theme', 'Auto follows your phone / computer. Also in the menu (☰) of every page.', seg([['auto', 'Auto'], ['dark', 'Dark'], ['light', 'Light']], T.get, T.set)),
      row('Accent colour', 'Buttons, highlights, progress bars. Very dark colours are lightened so text stays readable.', swatch),
      grp('Glass'),
      row('Blur', 'How much the header, menu, drawers and dialogs blur what is behind them. 0 = off (fastest).', range(0, 40, 1, BL.get, BL.set, function (v) { return v + ' px'; })),
      row('Panel opacity', 'Lower = more see-through. It applies to every panel, including the player settings and the play queue. Text always stays on a tinted panel, so it stays readable.', range(30, 100, 1, GL.get, GL.set, function (v) { return v + '%'; })),
      grp('Cards'),
      row('Card size', 'How big the thumbnails and covers are in the lists.', seg([['compact', 'Compact'], ['normal', 'Normal'], ['large', 'Large']], DE.get, DE.set)),
      row('Toolbar follows you', 'In Video and Manga the whole toolbar (views, Edit, Select, sorting, filters, collections and the tags) hides while you scroll down and comes back as soon as you scroll up a little, so everything is at hand in a long list.', toggle(hubKey('stickyTags').get, hubKey('stickyTags').set)),
      row('Spacing', 'The gap between cards.', seg([['tight', 'Tight'], ['normal', 'Normal'], ['airy', 'Airy']], GA.get, GA.set)),
      row('Titles under cards', 'How many lines of the name show under a card.', seg([[0, 'Hidden'], [1, '1 line'], [2, '2 lines'], [3, '3 lines']], TI.get, function (v) { TI.set(+v); })),
      grp('Tags'),
      row('Tag look', 'How the tag pills are drawn in Video and Manga.', seg([['glass', 'Glass'], ['solid', 'Solid'], ['outline', 'Outline']], TL.get, TL.set)),
      row('Show counts', 'The little number on each tag (how many items have it).', toggle(TCn.get, TCn.set)),
      row('Tag colours', 'One colour per kind of tag. The same kinds look the same in both sections.', [prev]),
      el('div', {class: 'setrow wide'}, [cols, el('div', {class: 'ctl'}, resetCols)]),
      grp('Your own tag types'),
      row('Colours of your own types', 'Types you made with ⚙ Types (Video and Manga) are listed here automatically, with their rule. A colour changed here changes everywhere, on every device, exactly like in the types dialog.', []),
      el('div', {class: 'setrow wide'}, [ctypes])
    ];
  }});

