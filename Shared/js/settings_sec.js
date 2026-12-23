/* Settings panes: Privacy, Speed, Data saver, Loading, Accounts. Loaded by settings.php; HubSecPanes(helpers) returns the pane list. */
window.HubSecPanes = function (h) {
  'use strict';
  var el = h.el, row = h.row, grp = h.grp, say = h.say, seg = h.seg, ls = h.ls, lsSet = h.lsSet, API = 'Shared/api/auth.php';
  function post(o) { return fetch(API, {method: 'POST', body: new URLSearchParams(o), credentials: 'same-origin'}).then(function (r) { return r.json(); }).catch(function () { return {error: 'Network error'}; }); }
  function get() { return fetch(API + '?a=status', {cache: 'no-store', credentials: 'same-origin'}).then(function (r) { return r.json(); }).catch(function () { return {}; }); }
  function field(ph, type) { var i = el('input', {type: type || 'password', placeholder: ph, autocomplete: 'off', class: 'setsel', style: 'min-width:150px'}); return i; }
  function btn(t, fn, cls) { return el('button', {type: 'button', class: 'btn small' + (cls ? ' ' + cls : ''), onclick: fn}, t); }
  function toggle(on, fn) { var b = el('button', {type: 'button', class: 'tog' + (on ? ' on' : ''), role: 'switch', 'aria-checked': on ? 'true' : 'false'}); b.onclick = function () { on = !on; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); fn(on); }; return b; }
  function sel(opts, val, fn) { var s = el('select', {class: 'setsel'}); opts.forEach(function (o) { s.appendChild(el('option', {value: o[0]}, o[1])); }); s.value = String(val); s.onchange = function () { fn(s.value); }; return s; }

  var panes = [];
  panes.push({id: 'privacy', icon: 'shield-check', title: 'Privacy', sub: 'Blur pictures when other people can see your screen. Saved in this browser.', build: function () {
    var P = window.HubPrivacy || {get: function () { return false; }, set: function () {}};
    var bl = el('input', {type: 'range', min: 4, max: 40, step: 2}); bl.value = +ls('hub_privblur', 18) || 18; bl.oninput = function () { lsSet('hub_privblur', bl.value); P.apply && P.apply(); }; bl.onchange = function () { say('Saved'); };
    return [el('div', {class: 'panel'}, [
      row('Privacy mode', 'Covers, thumbnails and manga pages stay blurred until you hover (or tap) them. Shortcut: Alt + P.', toggle(P.get(), function (v) { P.set(v); say('Saved'); })),
      row('Blur strength', '', bl),
      row('Show the two small buttons', 'The eye (privacy) and the X (hide everything) at the bottom-left of every page.', toggle(ls('hub_privbtn', '1') !== '0', function (v) { lsSet('hub_privbtn', v ? '1' : '0'); say('Saved - reload the page'); })),
      row('Hide everything at once', 'Press the ` key (the one under Esc) on any page: videos pause, the screen goes blank, the tab is called "New Tab". Double-click the blank screen (or press any key) to come back.', null)
    ])];
  }});

  panes.push({id: 'speed', icon: 'zap', title: 'Speed', sub: 'Trade looks for speed, or let a strong PC use more of its CPU and graphics card.', build: function () {
    var MODES = {lite: [1, false], balanced: [2, false], max: [4, true]};
    var box = el('div', {class: 'panel'}), mode = ls('hub_perf', 'balanced'), jobs = el('div'), hw = el('div');
    function push(m, j, w) { return post({a: 'perf', mode: m, jobs: j, hw: w ? 1 : 0}).then(function (d) { say(d.error || 'Saved'); return d; }); }
    var state = {m: mode, j: MODES[mode] ? MODES[mode][0] : 2, w: MODES[mode] ? MODES[mode][1] : false};
    function applyClient(m) { lsSet('hub_perf', m); var R = document.documentElement; ['lite', 'balanced', 'max'].forEach(function (x) { R.classList.toggle('perf-' + x, x === m); }); R.classList.toggle('nofx', m === 'lite' || ls('hubfx') === '0'); }
    function drawSub() {
      jobs.innerHTML = ''; hw.innerHTML = '';
      jobs.appendChild(sel([[1, '1 (gentle)'], [2, '2'], [3, '3'], [4, '4'], [6, '6 (all cores)']], state.j, function (v) { state.j = +v; push(state.m, state.j, state.w); }));
      hw.appendChild(toggle(state.w, function (v) { state.w = v; push(state.m, state.j, state.w); }));
    }
    var s = seg([['lite', 'Lite'], ['balanced', 'Balanced'], ['max', 'Max']], function () { return state.m; }, function (v) { state.m = v; state.j = MODES[v][0]; state.w = MODES[v][1]; applyClient(v); push(v, state.j, state.w); drawSub(); });
    setTimeout(function () { s.querySelectorAll('button').forEach(function (b, i) { b.classList.toggle('on', ['lite', 'balanced', 'max'][i] === state.m); b.addEventListener('click', function () { s.querySelectorAll('button').forEach(function (x, k) { x.classList.toggle('on', k === i); }); }); }); }, 0);
    get().then(function (st) { if (st.perf) { state.m = st.perf.mode; state.j = st.perf.jobs; state.w = st.perf.hw; drawSub(); s.querySelectorAll('button').forEach(function (b, i) { b.classList.toggle('on', ['lite', 'balanced', 'max'][i] === state.m); }); } });
    drawSub();
    box.appendChild(row('Speed profile', 'Lite = no blur / animations, for phones and old devices (this device). Balanced = the normal look. Max = everything on, and the server uses more of the PC. The profile changes this device\'s look and the server\'s thumbnail work.', s));
    var OWN = !(window.HubAU && HubAU.acct && HubAU.acct.role && HubAU.acct.role !== 'owner');   // how many ffmpeg runs / hardware decoding = how the SERVER works: the owner's
    if (OWN) box.appendChild(row('Thumbnails at the same time', 'How many ffmpeg runs may work in parallel when thumbnails / seek-bar previews are made. Your Core i5-8600 has 6 cores: 3-4 is a good value.', jobs));
    if (OWN) box.appendChild(row('Use the graphics card for ffmpeg', 'Lets ffmpeg decode video on the graphics card when making thumbnails and previews. The right decoder is picked automatically (NVIDIA CUDA, AMD / Intel VAAPI or QSV, Apple VideoToolbox, Windows auto). Every thumbnail also tries the CPU, so a file or card that cannot decode it still gets its picture.', hw));
    return [box, el('p', {class: 'note', html: 'For the biggest PHP speed-up on XAMPP (Windows) open <code>php.ini</code> and set <code>opcache.enable=1</code>, <code>opcache.memory_consumption=256</code>, <code>realpath_cache_size=4096K</code>, <code>realpath_cache_ttl=600</code>, then restart Apache.'})];
  }});
  panes.push({id: 'remote', icon: 'upload', title: 'Data saver', sub: 'Your own choice (it is saved with your account): the server sends YOU smaller pictures on a slow connection: manga pages, covers and video thumbnails. Your original files are never changed.', build: function () {
    var box = el('div', {class: 'panel'}), rem = null, cs = {files: 0, bytes: 0, max: 0, stats: {n: 0, orig: 0, out: 0, since: 0}};
    function mb(b) { return b >= 1073741824 ? (b / 1073741824).toFixed(2) + ' GB' : b >= 1048576 ? Math.round(b / 1048576) + ' MB' : Math.max(0, Math.round(b / 1024)) + ' KB'; }
    function put(o) { return post(Object.assign({a: 'remote'}, o)).then(function (d) { say(d.error || 'Saved'); if (d.remote) { rem = d.remote; draw(); stat(); } return d; }); }
    function stat() { fetch(API + '?a=remote_stat', {cache: 'no-store', credentials: 'same-origin'}).then(function (r) { return r.json(); }).then(function (d) { if (d && d.stats) { cs = d; draw(); } }).catch(function () {}); }
    function slider(min, max, step, val, fmt, fn) {
      var out = el('span', {style: 'min-width:70px;display:inline-block;text-align:right'}, fmt(val)), r = el('input', {type: 'range', min: min, max: max, step: step, value: val});
      r.oninput = function () { out.textContent = fmt(+r.value); }; r.onchange = function () { fn(+r.value); };
      return el('div', {style: 'display:flex;gap:10px;align-items:center'}, [r, out]);
    }
    function devCookie() { var m = document.cookie.match(/(?:^|; )hub_ds=([01])/); return m ? m[1] : ''; }
    function setDev(v) { if (v === '') document.cookie = 'hub_ds=; max-age=0; path=/'; else document.cookie = 'hub_ds=' + v + '; max-age=31536000; path=/; samesite=lax'; say('Saved. Reopen the chapter'); draw(); }
    function why() {
      if (rem.mode === 'all') return 'the server sends smaller files to everybody';
      if (devCookie() === '1') return 'you chose "Always data saver" for this device below';
      if (rem.mode === 'off') return 'the data saver is switched off';
      if (devCookie() === '0') return 'you chose "Always full quality" for this device below';
      return rem.lan ? 'you are on your own network' : 'you are outside your own network (like your friends)';
    }
    function draw() {
      box.innerHTML = ''; if (!rem) return;
      var kv = el('div', {class: 'kv'}); function kvr(a, b) { kv.appendChild(el('div', {}, a)); kv.appendChild(el('div', {}, b)); }
      kvr('This device now', (rem.active ? 'Smaller files: ON' : 'Original files: data saver OFF') + ' (' + why() + ')');
      kvr('The server sees you as', rem.ip + (rem.lan ? ' - inside your own network' : ' - outside your own network'));
      kvr('Picture tools on the server', !rem.gd ? 'GD is missing: the data saver cannot work (turn on the gd extension in php.ini)' : rem.webp ? 'GD with WebP: ready' : 'GD without WebP: pictures are saved as JPEG instead (a bit larger)');
      kvr('Manga pages are made', rem.wq[0] + ' px wide, quality ' + rem.wq[1] + (rem.thumbs ? ', plus small covers and video thumbnails' : ', covers and video thumbnails stay as they are'));
      box.appendChild(kv);
      box.appendChild(row('Who gets the smaller files', 'Automatic = only people outside your own network (your friends), so you keep the original quality. Behind a Cloudflare tunnel or a local proxy the visitor address is read from CF-Connecting-IP / X-Forwarded-For.',
        sel([['off', 'Nobody (everybody gets the originals)'], ['auto', 'Automatic (people outside my network)'], ['all', 'Everybody, also me']], rem.mode, function (v) { put({mode: v}); })));
      var P = rem.profiles || {};
      box.appendChild(row('Page quality', 'Balanced ' + (P.balanced || [1100, 62])[0] + ' px / Saver ' + (P.saver || [900, 50])[0] + ' px / Ultra ' + (P.ultra || [700, 38])[0] + ' px wide. Smaller = faster but softer. Double pages get 1.6 times the width. Custom lets you choose both numbers.',
        sel([['balanced', 'Balanced'], ['saver', 'Saver (recommended)'], ['ultra', 'Ultra (smallest)'], ['custom', 'Custom']], rem.profile, function (v) { put({profile: v}); })));
      if (rem.profile === 'custom') {
        box.appendChild(row('Page width', 'Pages wider than this are scaled down. Sharp text needs about 800 px on a phone, 1100 px or more on a big screen.', slider(500, 1600, 50, rem.width, function (x) { return x + ' px'; }, function (x) { put({width: x}); })));
        box.appendChild(row('Picture quality', 'Higher = sharper and larger. 40-55 is usually fine for manga, 60+ for colour pages.', slider(20, 90, 5, rem.quality, function (x) { return String(x); }, function (x) { put({quality: x}); })));
      }
      box.appendChild(row('Covers and video thumbnails', 'Also send small versions of the covers (about 220 px) and the video thumbnails (about 260 px). These are the pictures that fill the lists, so they matter most when you open a page.', toggle(!!rem.thumbs, function (v) { put({thumbs: v ? '1' : '0'}); })));
      box.appendChild(row('This device only', 'Each person chooses this for himself. "Always full quality" is ignored when the server says Everybody.',
        sel([['', 'Follow the server'], ['1', 'Always data saver'], ['0', 'Always full quality']], devCookie(), setDev)));
      var OWN2 = !(window.HubAU && HubAU.acct && HubAU.acct.role && HubAU.acct.role !== 'owner');
      if (OWN2) box.appendChild(row('Space for the small copies', cs.files + ' pictures use ' + mb(cs.bytes) + ' in storage/mvar. The oldest ones are removed when the limit is reached; they are made again when someone opens that page.',
        [sel([[0.5, '0.5 GB'], [1.5, '1.5 GB'], [3, '3 GB'], [6, '6 GB'], [10, '10 GB'], [25, '25 GB']], rem.cache, function (v) { put({cache: v}); }), ' ', btn('Delete them', function () { post({a: 'remote_clear'}).then(function (d) { say(d.error || 'Deleted'); stat(); }); })]));
      var t = cs.stats;
      if (OWN2) box.appendChild(row('Saved so far', t.n ? t.n + ' pictures converted: ' + mb(t.orig) + ' became ' + mb(t.out) + ' (' + Math.round((1 - t.out / Math.max(1, t.orig)) * 100) + '% smaller)' + (t.since ? ', counted since ' + new Date(t.since * 1000).toLocaleDateString() : '') + '. Every later view of a converted picture is served from the cache.' : 'Nothing converted yet. Open a chapter as a visitor outside your network, or choose "Everybody" to try it yourself.',
        t.n ? btn('Reset the counter', function () { post({a: 'remote_reset'}).then(function () { say('Reset'); stat(); }); }) : null));
    }
    get().then(function (st) { if (st.remote) { rem = st.remote; draw(); } });
    stat();
    return [box, el('p', {class: 'note', html: 'Only pictures are converted. Videos are not (a normal video needs far more than 50-100 KB/s); for video use the <b>Loading</b> section below.'})];
  }});

  panes.push({id: 'loading', icon: 'activity', title: 'Loading', sub: 'How thumbnails, manga pages and video previews load on THIS device. For slow connections. Saved in this browser only, every device picks its own.', build: function () {
    var HL = window.HubLoad;
    if (!HL) return [el('p', {class: 'note'}, 'Shared/js/loadmode.js did not load.')];
    var box = el('div', {class: 'panel'}), info = el('p', {class: 'note'}), st = HL.state(), preset = st.preset, vals = Object.assign({}, st.effective); delete vals.preset;
    function base(p) { return p === 'auto' ? HL.PRESETS[HL.hint() ? 'slow' : 'normal'] : HL.PRESETS[p]; }
    function persist(note) { HL.save(preset, preset === 'custom' ? vals : null); say(note || 'Saved. Pages that are already open need a reload'); }
    // fix() turns on whatever the chosen option needs, so no dropdown is ever dead (it returns a sentence for the toast)
    function set(k, conv, fix) { return function (v) { vals[k] = conv ? conv(v) : v; var note = fix ? fix() : ''; preset = 'custom'; persist(note); draw(); }; }
    function needSeq() { if (vals.pages !== 'seq') { vals.pages = 'seq'; return 'Saved. "One after another" was turned on too, this needs it'; } return ''; }
    function nums(a, b) { var o = []; for (var i = a; i <= b; i++) o.push([i, i === 1 ? '1 (gentlest)' : String(i)]); return o; }
    function draw() {
      box.innerHTML = '';
      box.appendChild(row('Profile', 'Automatic = normal, except when the server\'s Data saver is on for this device (your friends) or the browser asks to save data. Changing any detail below turns the profile into Custom.',
        sel([['auto', 'Automatic'], ['normal', 'Normal'], ['slow', 'Slow connection'], ['veryslow', 'Very slow'], ['custom', 'Custom']], preset, function (v) {
          if (v !== 'custom') vals = Object.assign({}, base(v)); preset = v; persist(); draw();
        })));
      box.appendChild(row('Thumbnails', 'Covers and video thumbnails. "Only what I see" waits until a card is on screen and then loads them in order, top to bottom, instead of everything at once. "Mouse over" keeps a grey box until you point at the card (a touch screen has no mouse, so it works like the option above).',
        sel([['normal', 'Normal (the browser decides)'], ['view', 'Only what I see, a few at a time'], ['hover', 'Only when the mouse is over the card'], ['off', 'Never (titles only)']], vals.thumbs, set('thumbs'))));
      var tp = sel(nums(1, 4), vals.thumbPar, set('thumbPar', Number, function () { if (vals.thumbs === 'normal') { vals.thumbs = 'view'; return 'Saved. Thumbnails switched to "Only what I see", that is what this number controls'; } return ''; }));
      box.appendChild(row('Thumbnails downloaded at once', 'How many pictures this browser asks for together (not the same as the ffmpeg setting under Speed). On a 50-100 KB/s line 1 or 2 is best: the first covers appear sooner and nothing fights for the line.', tp));
      box.appendChild(row('Manga pages', '"One after another" downloads the pages of a chapter in order, starting at the page you are on and going to the end. Each page shows whether it is waiting, loading or failed (tap a failed page to try again), and a small bar at the bottom counts them. Pages are kept compressed, so memory use stays as it is.',
        sel([['normal', 'Normal (the browser decides)'], ['seq', 'One after another']], vals.pages, set('pages', null, function () { if (vals.pages !== 'seq' && vals.gate) { vals.gate = 0; return 'Saved. The loading screen was turned off too, it needs "One after another"'; } return ''; }))));
      var pp = sel(nums(1, 5), vals.pagePar, set('pagePar', Number, needSeq));
      var gt = sel([[1, 'On'], [0, 'Off']], vals.gate ? 1 : 0, set('gate', Number, function () { return vals.gate ? needSeq() : ''; }));
      box.appendChild(row('Pages downloaded at once', 'Several downloads share the same line, so more is not faster on a slow connection. 1-2 shows the first page soonest; 3-5 only helps when the line is fast but far away.', pp));
      box.appendChild(row('Loading screen when a chapter opens', 'Shows "Loading", how many pages are in (for example 0 / 24 pages) and a "Skip loading" button, and goes away by itself when every page is there. Skipping keeps loading in the background, and each page that is still coming shows its own progress. Choosing On also turns on "One after another" (it needs it).', gt));
      box.appendChild(row('Video hover preview', 'Pointing at (or holding) a video thumbnail plays the WHOLE video muted. On a slow line that downloads the video before you even decide to watch it.',
        sel([[1, 'On'], [0, 'Off (recommended on slow lines)']], vals.vprev ? 1 : 0, set('vprev', Number))));
      box.appendChild(row('Video seek-bar preview', 'Moving over the seek bar normally shows the picture at that moment (one large preview image, or a second copy of the video). "Time only" skips both.',
        sel([['frames', 'Picture and time'], ['time', 'Time only']], vals.vseek, set('vseek'))));
      box.appendChild(row('Video compression', 'Which file the player uses. "Light copy when there is one" plays a 720p copy of about 3 Mbit/s whenever the server has made one for that video (you make it from the player settings, under Quality); videos without a copy play as the original. Each video can still be switched in its own player settings (Compression).',
        sel([['orig', 'Original file'], ['lite', 'Light copy when there is one']], vals.vq, set('vq'))));
      box.appendChild(row('Video loading panel', 'A panel over the player that says "Loading" or "Buffering", how many seconds are buffered and how much of the video is downloaded. It only appears when playback really waits for data.',
        sel([[1, 'On'], [0, 'Off']], vals.vload ? 1 : 0, set('vload', Number))));
      box.appendChild(row('Wait before playing', 'Press play (or run out of data while playing) and the video waits until this many seconds are buffered, then continues by itself, so it does not stutter. "Play now" skips the wait. Off = start at once like a normal player.',
        sel([[0, 'Off'], [10, '10 seconds'], [15, '15 seconds'], [20, '20 seconds'], [30, '30 seconds'], [60, '1 minute'], [120, '2 minutes']], vals.vbuf, set('vbuf', Number))));
      box.appendChild(row('Preview', 'See the loading screens right now, however fast your connection is: the chapter loading screen with a page that is still coming, and the video panel that waits for the buffer.', [btn('Chapter loading', function () { HL.preview('chapter'); }), ' ', btn('Video buffering', function () { HL.preview('video'); })]));
      var h = HL.hint(); info.textContent = preset === 'auto' ? (h ? 'Automatic: this device is treated as slow because ' + h + '.' : 'Automatic: nothing says this device is slow, so everything loads normally.') : '';
    }
    draw();
    return [box, info, el('p', {class: 'note', html: 'Tip for a slow upload: also open <b>Data saver</b> (smaller pictures from the server). These two work together: the Data saver makes each file smaller, Loading decides when and in what order the files are fetched.'})];
  }});
  panes.push({id: 'panels', icon: 'palette', title: 'Toolbar', sub: 'How the bar with the views, filters and tags behaves while you scroll a long list. Saved in this browser. (How see-through the panels are, including the player settings, is "Panel opacity" under Look.)', build: function () {
    var box = el('div', {class: 'panel'}), cur = 'compact'; try { cur = localStorage.getItem('hub_tagbar') || 'compact'; } catch (e) {}
    box.appendChild(row('Toolbar while scrolling', 'The bar with the views, filters and tags follows you down a long list. "Slim" brings it back as one thin row only after a real scroll up (not a finger slip), with an arrow to open the rest. "Full" brings the whole toolbar back. "Stay at the top" never follows. (The Sticky toolbar switch under Look still turns following off for everybody.)',
      sel([['compact', 'Slim bar after a real scroll up'], ['full', 'Full toolbar after a real scroll up'], ['top', 'Stay at the top']], cur, function (v) { try { localStorage.setItem('hub_tagbar', v); } catch (e) {} say('Saved. Open lists pick it up after a reload'); })));
    return [box];
  }});
  panes.push({id: 'conv', icon: 'film', title: 'Conversion', sub: 'Copies the player can make for a video: one that plays on a device that cannot play the original, other sizes (4K, 2K, 1080p, 720p, 480p) and a fix for videos that were stored with too few bits. A small program in bin/ does the work.', build: function () {
    var box = el('div', {class: 'panel'}), VAPI = 'Video/api.php', cfg = {level: 'balanced', strength: 'medium', hw: 'off'}, tool = null, ds = null, low = null;
    function mbx(b) { return b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : b >= 1048576 ? Math.round(b / 1048576) + ' MB' : Math.max(0, Math.round(b / 1024)) + ' KB'; }
    function vget(q) { return fetch(VAPI + '?' + q, {cache: 'no-store', credentials: 'same-origin'}).then(function (r) { return r.json(); }); }
    function vpost(a, o) { return fetch(VAPI + '?a=' + a, {method: 'POST', credentials: 'same-origin', body: new URLSearchParams(o || {})}).then(function (r) { return r.json(); }); }
    function save(k, v) { var o = {}; o[k] = v; cfg[k] = v; vpost('convcfg', o).then(function (d) { say(d.ok ? 'Saved' : (d.error || 'Not saved')); }); }
    function sure(label, fn) { var b = btn(label, function () { if (b._armed) { b._armed = false; b.textContent = label; fn(); } else { b._armed = true; b.textContent = 'Click again to delete'; setTimeout(function () { b._armed = false; b.textContent = label; }, 4000); } }); return b; }
    function load() { vget('a=derived').then(function (d) { ds = d; draw(); }).catch(function () {}); }
    function kind(label, text, key, what) { var k = ds ? ds[key] : null; return row(label, text, [el('span', {}, k ? k.n + ' files, ' + mbx(k.bytes) : '…'), ' ', sure('Delete', function () { vpost('cleanup', {what: what}).then(function (d) { say(d.error || ('Deleted ' + (d.removed || 0) + ' files (' + mbx(d.bytes || 0) + ')')); load(); }); })]); }
    function draw() {
      box.innerHTML = '';
      box.appendChild(row('Conversion tool', tool ? 'Found: ' + tool + '. It needs ffmpeg (set in Video/config.php).' : 'NOT FOUND. Copy the file for your system from the package into bin/ next to its place and make sure antivirus lets it run. Without it the player cannot make copies.', el('span', {}, tool ? 'Ready' : 'Missing')));
      box.appendChild(row('Quality of the copies', 'Balanced is quick and looks good. High and Max take clearly longer and make bigger files; use them for videos you care about. A 4K copy at Max can take many times the length of the video on a normal PC.', sel([['balanced', 'Balanced'], ['high', 'High'], ['max', 'Max']], cfg.level, function (v) { save('level', v); })));
      box.appendChild(row('Cleaning strength', 'Used when a video is made bigger or fixed: how much blockiness, noise and banding is smoothed away before it is sharpened. Strong cleans more but can look waxy.', sel([['light', 'Light'], ['medium', 'Medium'], ['strong', 'Strong']], cfg.strength, function (v) { save('strength', v); })));
      box.appendChild(row('Use the graphics card', 'Much faster, but the files come out a bit bigger or softer than with the processor. If the card cannot do it the processor is used automatically. Automatic tries NVIDIA, then AMD / Intel through VAAPI (Linux), then Intel QSV, then AMD AMF (Windows). On Linux with an AMD card pick VAAPI; the user that runs the web server must be in the group "render".', sel([['off', 'No, use the processor (best quality)'], ['auto', 'Automatic'], ['vaapi', 'AMD / Intel on Linux (VAAPI)'], ['nvenc', 'NVIDIA'], ['amf', 'AMD on Windows (AMF)'], ['qsv', 'Intel (QSV)']], cfg.hw, function (v) { save('hw', v); })));
      box.appendChild(el('h3', {class: 'setgrp'}, 'Space used by copies'));
      box.appendChild(kind('Converted copies', 'Made so a video plays on a device that cannot play the original. They live in storage/web with the same name as the original.', 'converted', 'converted'));
      box.appendChild(kind('Enhanced copies', 'The low-bitrate fix, also in storage/web, named "... [enhanced]". Your originals are never touched.', 'enhanced', 'enhanced'));
      box.appendChild(kind('Resized videos', 'The 4K / 2K / 1080p / 720p / 480p versions that sit next to their originals in your video folder. Only the ones made here are deleted.', 'resized', 'resized'));
      box.appendChild(kind('Light copies', 'The small copies for slow connections (player settings > Compression).', 'light', 'light'));
      box.appendChild(el('h3', {class: 'setgrp'}, 'Videos that look starved of bitrate'));
      var out = el('div', {class: 'note'}, low ? (low.total + ' of your videos are stored with too few bits for their size.' + (low.items.length ? ' The worst: ' + low.items.slice(0, 6).map(function (x) { return x.path + ' (' + x.w + '×' + x.h + ', ' + x.kbit + ' kbit/s)'; }).join('; ') + '.' : '')) : '');
      box.appendChild(row('Find them', 'A 1080p video stored at a very low bitrate looks like a blurry 480p one. A fix cannot bring back the lost detail, but it removes the blocks and banding so it looks cleaner. Open such a video, player settings > Quality > "Make an enhanced copy", or fix many at once by running Video/tools/enhance.php (see Video/tools/README.txt).', btn('Look for them', function () { vget('a=lowbitrate').then(function (d) { low = d; draw(); }); })));
      if (low) box.appendChild(out);
    }
    vget('a=convcfg').then(function (d) { cfg = d.cfg || cfg; tool = d.tool; draw(); }); load(); draw();
    return [box];
  }});

  /* accounts: name + password sign-in, guests, invite links, roles (Shared/acctlib.php, Shared/api/accounts.php) */
  panes.push({id: 'accounts', icon: 'user', title: 'Accounts', sub: 'Everybody is the owner (this computer), a member or guest with an account, or a guest without one. Every account keeps its own favourites, recently watched, bookmarks and positions.', build: function () {
    var box = el('div', {class: 'panel'}), S = null, AAPI = 'Shared/api/accounts.php';
    function api(o) { return fetch(AAPI, {method: 'POST', body: new URLSearchParams(o), credentials: 'same-origin'}).then(function (r) { return r.json(); }).catch(function () { return {error: 'Network error'}; }); }
    function load() { return fetch(AAPI + '?a=status', {cache: 'no-store', credentials: 'same-origin'}).then(function (r) { return r.json(); }).then(function (d) { S = d; draw(); }).catch(function () { box.textContent = 'Could not load the accounts.'; }); }
    function merge(d) { if (d.error) return say(d.error); ['users', 'invites', 'public_url', 'guest_access', 'trust_proxy'].forEach(function (k) { if (k in d) S[k] = d[k]; }); draw(); }
    function when(t) { if (!t) return 'never'; var d = new Date(t * 1000); return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}); }
    function base() {
      if (S.public_url) return S.public_url;
      var h = location.hostname; if (h !== 'localhost' && h !== '127.0.0.1' && h !== '[::1]' && h !== '::1') return location.origin;
      return S.guess ? location.protocol + '//' + S.guess + (location.port ? ':' + location.port : '') : location.origin;
    }
    function linkFor(path) { var dir = location.pathname.replace(/[^\/]*$/, ''); return base().replace(/\/$/, '') + dir + path; }
    function toggle(on, fn) { var b = el('button', {type: 'button', class: 'btn small' + (on ? ' primary' : ''), onclick: fn}, on ? 'On' : 'Off'); return b; }
    function draw() {
      box.innerHTML = ''; if (!S) return;
      var me = S.me, owner = me && me.role === 'owner', real = me && me.real;
      if (me) box.appendChild(el('div', {class: 'kv'}, [el('div', {}, 'You'), el('div', {}, me.display + (real ? '  (' + me.name + ', ' + me.role + ')' : me.via === 'loopback' ? '  \u2014 the owner: this computer needs no sign-in' : '  \u2014 a guest without an account') )]));
      if (S.warn_http) box.appendChild(el('p', {class: 'dnote', style: 'color:#f59e0b;margin:8px 0'}, 'You are using plain http from outside your own network: passwords and the sign-in cookie can be read on the way. ' + (owner ? 'Put the hub behind HTTPS (see the advice below).' : 'Ask the owner to put the hub behind HTTPS.')));
      if (!real) {
        if (S.can_enable) {   // this computer, no owner account yet
          var nm = field('Your sign-in name', 'text'), dn = field('Your name (shown)', 'text'), p1 = field('Password (8 or more)'), p2 = field('Password again');
          nm.autocomplete = 'username'; p1.autocomplete = p2.autocomplete = 'new-password';
          box.appendChild(el('p', {class: 'dnote', style: 'margin:10px 0'}, 'This computer is the owner already. Make your own account to be the owner on your phone and other computers too, and to invite friends. Everything you already have stays yours.'));
          box.appendChild(row('Create your owner account', 'Name: letters, digits . - _  \u00b7  password: 8 or more characters.', el('div', {style: 'display:flex;flex-direction:column;gap:8px'}, [dn, nm, p1, p2])));
          box.appendChild(btn('Create the account', function () {
            if (p1.value !== p2.value) return say('The two passwords are different');
            api({a: 'enable', name: nm.value.trim(), display: dn.value.trim(), pw: p1.value}).then(function (d) { if (d.error) return say(d.error); say('Account made'); load(); });
          }, 'primary'));
        } else if (me && me.role === 'guest') {
          var ln = field('Name', 'text'), lp = field('Password'); ln.autocomplete = 'username'; lp.autocomplete = 'current-password';
          box.appendChild(row('Sign in', 'You are a guest. With an account your favourites and positions stay with your name on every device. Ask the owner for an invite link to make one.', el('div', {style: 'display:flex;gap:8px;flex-wrap:wrap'}, [ln, lp, btn('Sign in', function () { api({a: 'login', name: ln.value.trim(), pw: lp.value}).then(function (d) { if (d.error) return say(d.error); location.reload(); }); })])));
        }
        if (me && me.role === 'guest') box.appendChild(btn('Stop being a guest', function () { api({a: 'logout'}).then(function () { location.href = 'index.php'; }); }));
        if (!owner) return;
      }
      if (real) {
        var dn2 = el('input', {type: 'text', class: 'setsel', value: me.display, maxlength: 40});
        box.appendChild(row('Your displayed name', '', el('div', {style: 'display:flex;gap:8px;flex-wrap:wrap'}, [dn2, btn('Save', function () { api({a: 'me_display', display: dn2.value}).then(function (d) { if (d.error) return say(d.error); say('Saved'); load(); }); })])));
        var cur = field('Current password'), n1 = field('New password'), n2 = field('New password again');
        box.appendChild(row('Change password', 'Every other device of yours has to sign in again afterwards.', el('div', {style: 'display:flex;gap:8px;flex-wrap:wrap'}, [cur, n1, n2, btn('Change', function () {
          if (n1.value !== n2.value) return say('The two passwords are different');
          api({a: 'me_password', cur: cur.value, pw: n1.value}).then(function (d) { if (d.error) return say(d.error); cur.value = n1.value = n2.value = ''; say('Password changed'); });
        })])));
        if (me.via !== 'loopback') box.appendChild(btn('Sign out', function () { api({a: 'logout'}).then(function () { location.href = 'index.php'; }); }));
      }
      if (!owner) { box.appendChild(el('p', {class: 'dnote', style: 'margin-top:10px'}, me.role === 'guest' ? 'You are a guest: you can watch and read, and keep your own favourites and positions.' : 'You are a member: you can watch, read, tag, comment and download, and suggest dictionary entries. Deleting, renaming, sorting and the server\u2019s settings are for the owner.')); return; }

      box.appendChild(el('h4', {style: 'margin:18px 0 6px'}, 'People'));
      (S.users || []).forEach(function (u) {
        var tools = [];
        if (u.role !== 'owner') {
          tools.push(sel([['member', 'Member'], ['guest', 'Guest']], u.role, function (v) { api({a: 'user_role', id: u.id, role: v}).then(merge); }));
          tools.push(btn(u.disabled ? 'Allow again' : 'Block', function () { api({a: u.disabled ? 'user_enable' : 'user_disable', id: u.id}).then(merge); }));
          tools.push(btn('Remove', function () { if (confirm('Remove ' + u.display + '? Their favourites and positions stay on disk in storage/s/' + u.sid + '/.')) api({a: 'user_delete', id: u.id}).then(merge); }, 'danger'));
        }
        tools.push(btn('New password', function () { var v = prompt('New password for ' + u.display + ' (8 or more characters):'); if (v) api({a: 'user_password', id: u.id, pw: v}).then(function (d) { say(d.error || 'Password set'); }); }));
        box.appendChild(row(u.display + (u.disabled ? '  (blocked)' : ''), u.name + '  \u00b7  ' + u.role + '  \u00b7  last seen ' + when(u.last), el('div', {style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center'}, tools)));
      });
      box.appendChild(el('h4', {style: 'margin:18px 0 6px'}, 'Invite someone'));
      var role = sel([['member', 'Member: watch, read, tag, comment, download'], ['guest', 'Guest: watch and read only']], 'member', function () {}), note = el('input', {type: 'text', class: 'setsel', placeholder: 'Who is it for? (a note for you)', maxlength: 60});
      var days = sel([['1', '1 day'], ['7', '7 days'], ['30', '30 days']], '7', function () {});
      box.appendChild(row('New invite', 'The link works once. Send it to the person; he picks his own name and password.', el('div', {style: 'display:flex;flex-direction:column;gap:8px'}, [role, note, days, btn('Make invite link', function () {
        api({a: 'invite_create', role: role.value, note: note.value, days: days.value}).then(function (d) {
          if (d.error) return say(d.error); merge(d);
          var url = linkFor(d.path), inp = el('input', {type: 'text', class: 'setsel', readonly: 'readonly', value: url, style: 'width:100%'}); inp.onfocus = function () { inp.select(); };
          box.appendChild(el('div', {class: 'panel', style: 'margin-top:10px'}, [el('p', {class: 'dnote'}, 'Copy this link now; it cannot be shown again.'), inp, btn('Copy', function () { inp.select(); try { navigator.clipboard.writeText(url).then(function () { say('Copied'); }, function () { document.execCommand('copy'); say('Copied'); }); } catch (e) { document.execCommand('copy'); say('Copied'); } })]));
        });
      }, 'primary')])));
      (S.invites || []).forEach(function (i) {
        box.appendChild(row('Open invite: ' + (i.note || i.role), i.role + '  \u00b7  valid until ' + when(i.expires), btn('Take back', function () { api({a: 'invite_revoke', id: i.id}).then(merge); }, 'danger')));
      });
      box.appendChild(el('h4', {style: 'margin:18px 0 6px'}, 'Access'));
      box.appendChild(row('Guests without an account', 'The sign-in page shows a \u201cContinue as guest\u201d button. Guests can watch and read, with favourites and positions of their own on that device. Switch it off to let only people with an invite in.', toggle(S.guest_access, function () { api({a: 'guest_access', on: S.guest_access ? '0' : '1'}).then(merge); })));
      var pu = el('input', {type: 'text', class: 'setsel', value: S.public_url || '', placeholder: base(), style: 'min-width:240px'});
      box.appendChild(row('Address your friends use', 'Used to build invite links. Leave empty to use the address in this browser\u2019s bar (\u201clocalhost\u201d does not work for friends: then the computer\u2019s network address is guessed). Example: http://192.168.1.20:8099 or https://hub.example.com', el('div', {style: 'display:flex;gap:8px;flex-wrap:wrap'}, [pu, btn('Save', function () { api({a: 'public_url', url: pu.value}).then(merge); })])));
      box.appendChild(row('Library folders', 'Add videos or manga from other folders of this computer.', btn('Open', function () { location.href = 'folders.php'; })));
      box.appendChild(row('A proxy or tunnel runs on this computer', 'Turn this on when Caddy, a Cloudflare Tunnel or similar runs on the SAME computer and passes visitors to the hub. Then the hub reads the visitor\u2019s real address from it. Off is right for everything else: with it off, a visitor who comes through such a proxy is never mistaken for this computer (the owner).', toggle(S.trust_proxy, function () { api({a: 'trust_proxy', on: S.trust_proxy ? '0' : '1'}).then(merge); })));
      box.appendChild(el('p', {class: 'dnote', style: 'margin-top:14px'}, 'On the internet: use HTTPS. Without it passwords and sign-in cookies travel as readable text. The easy ways: a Cloudflare Tunnel or Tailscale Funnel (they add HTTPS for you), or Caddy in front of the hub (one line: caddy reverse-proxy --from hub.example.com --to 127.0.0.1:8099). Do not open the plain http port of your router to the internet.'));
    }
    load();
    return [box];
  }});

  return panes;
};
