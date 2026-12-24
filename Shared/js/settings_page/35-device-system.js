  /* this device */
  function keysWhere(f) { var o = []; try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (f(k)) o.push(k); } } catch (e) {} return o; }
  var isVidPos = function (k) { return /^pos\d+$/.test(k) || k === 'vposidx'; }, isMangaPos = function (k) { return /^mp:/.test(k) || k === 'mp_idx'; }, isCache = function (k) { return /^tagCache/.test(k) || k === 'vfon'; };
  var isPlace = function (k) { return /^hub_last/.test(k) || k === 'mlast'; }, isPrefs = function (k) { return /^(vrem|vspd|vvol|vrep|vshuf|ms_size|ms_spd|ms_next|ms_nextn|ms_scale)$/.test(k); };
  panes.push({id: 'device', icon: 'smartphone', title: 'This device', sub: 'Everything here is saved in this browser. Your videos, tags and favourites on the server are never touched. (Look and player settings are also shared with your other devices: see Sync.)', build: function () {
    function act(label, desc, f, btn, danger) {
      var b = el('button', {type: 'button', class: 'btn small' + (danger ? ' danger' : ''), onclick: function () { if (!confirm(label + '?\n\n' + desc)) return; var n = keysWhere(f).length; keysWhere(f).forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} }); say(n + ' item(s) cleared'); refreshAll(); }}, btn);
      var small = el('small'); refreshers.push(function () { small.textContent = desc + ' (' + keysWhere(f).length + ' saved)'; });
      return el('div', {class: 'setrow'}, [el('div', {class: 'lab'}, [el('strong', {}, label), small]), el('div', {class: 'ctl'}, b)]);
    }
    var ex = el('button', {type: 'button', class: 'btn small', onclick: function () {
      var data = {hub: H.cfg, local: {}}; keysWhere(isPrefs).forEach(function (k) { data.local[k] = ls(k, ''); });
      var txt = JSON.stringify(data); (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(txt).then(function () { say('Copied to clipboard'); }, function () { prompt('Copy this:', txt); }) : prompt('Copy this:', txt));
    }}, 'Copy'), im = el('button', {type: 'button', class: 'btn small', onclick: function () {
      var t = prompt('Paste settings you copied from another device:'); if (!t) return;
      try {
        var d = JSON.parse(t); if (!d || typeof d !== 'object') throw 0;
        if (d.hub && typeof d.hub === 'object') { var p = {}; for (var hk in d.hub) if (hk in H.DEF) p[hk] = d.hub[hk]; H.set(p); }   // only keys this version knows
        for (var k in (d.local || {})) if (isPrefs(k)) lsSet(k, String(d.local[k]));
        refreshAll(); say('Imported');
      } catch (e) { alert('That is not valid settings text.'); }
    }}, 'Paste');
    /* FULL backup: one file with settings, tags, favourites, tag types, collections, bookmarks, positions, stats (Shared/api/backup.php) */
    var fdl = el('a', {class: 'btn small', href: 'Shared/api/backup.php?a=export', download: ''}, 'Download'),
        fpick = el('input', {type: 'file', accept: '.json,application/json', style: 'display:none'}),
        frs = el('button', {type: 'button', class: 'btn small', onclick: function () { fpick.value = ''; fpick.click(); }}, 'Restore…');
    function sendRestore(text) {
      var fd = new FormData(); fd.append('data', text);
      return fetch('Shared/api/backup.php?a=import', {method: 'POST', body: fd}).then(function (r) { return r.json().catch(function () { return {error: 'The server did not answer'}; }); }).then(function (d) {
        return d;
      });
    }
    fpick.addEventListener('change', function () {
      var f = fpick.files && fpick.files[0]; if (!f) return;
      f.text().then(function (text) {
        var info; try { var j = JSON.parse(text); if (j.app !== 'media-hub-backup') throw 0; info = 'made ' + (j.created ? new Date(j.created).toLocaleString() : '?') + ', ' + Object.keys(j.files || {}).length + ' parts'; } catch (e) { alert('That is not a backup file made by this app.'); return null; }
        if (!confirm('Restore this backup (' + info + ')?\n\nSettings, collections, tag types and bookmarks of the backup replace the current ones; tags, favourites and positions are ADDED back (newer positions win). A safety copy of the current state is kept in storage/backups.')) return null;
        return sendRestore(text, '');
      }).then(function (d) {
        if (!d) return; if (d.error) { alert('Restore failed: ' + d.error); return; }
        alert('Restored ' + (d.restored || []).length + ' parts' + (d.videos_touched ? ', tags and favourites of ' + d.videos_touched + ' videos' : '') + (d.skipped && d.skipped.length ? '\nNot restored: ' + d.skipped.join(', ') : '') + '\nSafety copy: storage/backups/' + d.safety_copy); location.reload();
      });
    });
    return [
      act('Forget video resume positions', 'Videos start from the beginning again.', isVidPos, 'Clear'),
      act('Forget manga reading positions', 'Chapters open on their first page again.', isMangaPos, 'Clear'),
      act('Forget last places', 'Where Video, Manga and the switcher take you back to.', isPlace, 'Clear'),
      act('Clear cached tag lists', 'They are downloaded again on the next visit.', isCache, 'Clear'),
      act('Reset Video + Manga preferences', 'Speed, volume, scroll size, page width and similar.', isPrefs, 'Reset', true),
      ownOnly(row('Full backup', 'ONE file with your settings, tags, favourites, tag types, collections, bookmarks, watch positions and stats (not the videos or manga themselves, not the accounts). Restore it after a re-install or on another computer.', [fdl, frs, fpick])),
      row('Settings backup', 'Copy your settings to another phone or computer, and paste them there.', [ex, im]),
      row('Reset the look and navigation', 'Theme, accent, animations, cards, tag colours, sorting and the switcher.', el('button', {type: 'button', class: 'btn small danger', onclick: function () { if (confirm('Reset all hub settings?')) { H.reset(); refreshAll(); say('Reset'); } }}, 'Reset'))
    ];
  }});

  /* sync between devices */
  panes.push({id: 'sync', icon: 'refresh-cw', title: 'Sync', sub: 'Keep your settings the same on every phone and computer that uses this server.', build: function () {
    var SY = window.__settingsSync, st = el('small');
    function paint() { var t = SY ? SY.last() : 0; st.textContent = !SY ? 'Not available on this page.' : SY.off() ? 'This device does not sync.' : t ? 'Last sync: ' + new Date(t).toLocaleString() : 'Not synced yet.'; }
    refreshers.push(paint); paint();
    return [
      row('Sync my settings between devices', 'Look, theme, player options (speed, repeat, shuffle, subtitles, auto play, remember position, large player) and reader options. The newest change on any device wins. Volume and watch positions are not part of this (positions have their own sync).', toggle(function () { return ls('sync_off', '0') !== '1'; }, function (v) { lsSet('sync_off', v ? '0' : '1'); if (v && SY) SY.sync(); paint(); })),
      el('div', {class: 'setrow'}, [el('div', {class: 'lab'}, [el('strong', {}, 'Sync now'), st]), el('div', {class: 'ctl'}, el('button', {type: 'button', class: 'btn small', onclick: function () { if (!SY) return; SY.sync(); setTimeout(paint, 900); }}, 'Sync now'))])
    ];
  }});

  /* system (asks the server) */
  var gb = function (b) { return b == null ? '-' : b >= 1e12 ? (b / 1e12).toFixed(2) + ' TB' : b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : Math.round(b / 1e3) + ' KB'; };
  var sysBox = el('div', {class: 'panel'});
  function loadSystem() {
    sysBox.innerHTML = '<div class="setrow"><div class="lab"><strong>Checking…</strong><small>Measuring the cache folders can take a few seconds on big libraries.</small></div></div>';
    fetch('Shared/status.php?full=1', {cache: 'no-store'}).then(function (r) { return r.json(); }).then(function (s) {
      var yes = function (v, y, n, u) { return v === true ? '<span class="ok">' + (y || 'Yes') + '</span>' : v === false ? '<span class="no">' + (n || 'No') + '</span>' : '<span class="unk">' + (u || 'Not checked') + '</span>'; };
      var sz = function (k) { var o = (s.sizes || {})[k]; return o ? gb(o.bytes) + ' - ' + o.files.toLocaleString() + ' files' + (o.approx ? ' (at least)' : '') : '-'; };
      var when = function (t) { return t ? new Date(t * 1000).toLocaleString() : '-'; };
      var rows = [
        ['PHP', s.php + ' - ' + s.os], ['SQLite (video library)', yes(s.ext.sqlite, 'Ready', 'Missing: enable pdo_sqlite')],
        ['ffmpeg (video thumbnails)', yes(s.ffmpeg, 'Works', 'Not found: set the path in Video/config.php', 'Unknown')],
        ['PHP code cache (OPcache)', yes((s.perf || {}).opcache, 'On', 'Off: PHP re-reads and re-compiles every file on every request. In php.ini set zend_extension=opcache and opcache.enable=1, then restart Apache (makes every page and API call noticeably faster)')],
        ['Compression + caching (Apache)', (s.perf || {}).deflate == null ? '<span class="unk">Not known (PHP is not running as an Apache module)</span>' : ((s.perf.deflate && s.perf.expires) ? '<span class="ok">mod_deflate and mod_expires are on</span>' : '<span class="no">' + (s.perf.deflate ? '' : 'mod_deflate is off ') + (s.perf.expires ? '' : 'mod_expires is off ') + ': enable them in httpd.conf (LoadModule), the .htaccess files then make pages about 4 times smaller</span>')],
        ['GD (manga covers)', yes(s.ext.gd, 'Ready', 'Missing: covers use full pictures')], ['ZipArchive', yes(s.ext.zip, 'Ready', 'Missing')],
        ['Videos in the library', s.video.count == null ? '-' : s.video.count.toLocaleString() + ' (' + gb(s.video.bytes) + ')'], ['Video favourites', s.video.favs == null ? '-' : s.video.favs],
        ['Last video scan', when(s.video.lastScan)], ['Manga categories', s.manga.folders == null ? '-' : s.manga.folders], ['Manga favourites', s.manga.favs == null ? '-' : s.manga.favs],
        ['Disk free', s.disk.free ? gb(s.disk.free) + ' of ' + gb(s.disk.total) : '-'],
        ['Video thumbnails', sz('thumbs')], ['Converted videos', sz('web')], ['Light copies', sz('lite')], ['Manga covers', sz('mthumbs')], ['Manga folder cache', sz('mcache')], ['storage/videos', sz('videos')], ['storage/manga', sz('manga')],
        ['Failed thumbnail / cover markers', String(s.markers)]
      ];
      var kv = el('div', {class: 'kv'}); rows.forEach(function (r) { kv.appendChild(el('div', {}, r[0])); kv.appendChild(el('div', {html: r[1]})); });
      sysBox.innerHTML = ''; sysBox.appendChild(kv);
    }).catch(function () { sysBox.innerHTML = '<div class="setrow"><div class="lab"><strong>Could not read the server status</strong><small>Open this page through the web server (http://localhost/…), not as a file.</small></div></div>'; });
  }
  panes.push({id: 'system', icon: 'server', title: 'System', sub: 'Read-only check of the server, and a few safe maintenance buttons.', onopen: loadSystem, build: function () {
    return [sysBox, el('div', {class: 'panel', style: 'margin-top:16px'}, [
      row('Look for new videos now', 'Normally this happens by itself about once a minute while Video is open.', el('button', {type: 'button', class: 'btn small', onclick: function () { fetch('Video/api.php?a=scan').then(function (r) { return r.json(); }).then(function (d) { say((d.added || 0) + ' new video(s)'); loadSystem(); }, function () { say('Could not reach Video'); }); }}, 'Rescan')),
      row('Try failed thumbnails again', 'Deletes only the small "failed" marker files, so covers that failed once (for example before ffmpeg was set up) are made again.', el('button', {type: 'button', class: 'btn small', onclick: function () { fetch('Shared/status.php', {method: 'POST', body: new URLSearchParams({a: 'markers'})}).then(function (r) { return r.json(); }).then(function (d) { say((d.removed || 0) + ' marker(s) removed'); loadSystem(); }, function () { say('Failed'); }); }}, 'Retry'))
    ])];
  }});

  panes.push({id: 'about', icon: 'info', title: 'About', sub: 'Media Hub 2.0 - a private Video + Manga library that runs on your own PC.', build: function () {
    var k = function (t) { return el('span', {class: 'kbd'}, t); };
    var sc = el('div', {class: 'shortcuts'}); [['Alt + 1', 'Video'], ['Alt + 2', 'Manga'], ['Alt + 3', 'Recycle bin (opens over Video / Manga)'], ['Alt + 0', 'Hub'], ['Alt + ,', 'Settings'], ['/', 'Search (Video, Manga)'], ['S', 'Select mode on / off'], ['Ctrl + A', 'Select everything (in select mode)'], ['Shift + click', 'Select a whole range'], ['Esc', 'Close a dialog / leave select mode'], ['C', 'Chapter drawer (manga reader)']].forEach(function (p) { sc.appendChild(k(p[0])); sc.appendChild(el('span', {}, p[1])); });
    return [el('div', {class: 'panel'}, [sc]), el('p', {class: 'note', html: 'Inside Video press <span class="kbd">?</span> for its shortcuts. In the manga reader the arrow keys scroll, <span class="kbd">Ctrl</span> + <span class="kbd">↑ ↓</span> change the auto-scroll speed.'})];
  }});

  /* accounts / privacy / speed / data saver (Shared/js/settings_sec.php) */
  if (window.HubSecPanes) panes = panes.concat(HubSecPanes({el: el, row: row, grp: grp, say: say, seg: seg, ls: ls, lsSet: lsSet}));
