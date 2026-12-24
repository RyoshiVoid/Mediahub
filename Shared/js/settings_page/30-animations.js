  /* ---------- Animations: a small, quiet set of transitions ---------- */
  panes.push({id: 'animations', icon: 'zap', title: 'Animations', sub: 'Short transitions for menus, pages and loading. Turn them off for a still interface.', build: function () {
    var rows = [], gated = [];   // (own copies: the ones in Appearance are local to its build)
    var sw = function (label, desc, key) { var K = hubKey(key), r = row(label, desc, toggle(K.get, K.set)); gated.push(r); return r; };
    var add = function (r, g) { rows.push(r); if (g !== false) gated.push(r); return r; };
    add(row('All animations', 'The master switch. Off = nothing moves anywhere (Hub, Video, Manga) and the switches below are ignored. Best for slow phones and old PCs. Also in the ☰ menu of every page.', toggle(MO.get, MO.set)), false);
    var pick = function (label, desc, key, opts) { var K = hubKey(key), r = row(label, desc, seg(opts, K.get, K.set)); add(r); return r; };
    var M2 = hubKey('aMode');
    rows.push(row('Animation', 'Follow the device obeys its "reduce motion" or "remove animations" setting. Always moves anyway.', seg([['system', 'Follow the device'], ['reduced', 'Reduced'], ['always', 'Always']], M2.get, M2.set)));
    pick('Speed', 'How long everything takes.', 'aSpeed', [['fast', 'Fast'], ['normal', 'Normal'], ['relaxed', 'Relaxed']]);
    rows.push(grp('Cards'));
    var CA = hubKey('aCards'), demo = el('div', {class: 'm-themes'});
    [['rise', 'Rise'], ['glide', 'Glide'], ['fade', 'Fade'], ['grow', 'Grow'], ['flip', 'Flip'], ['off', 'Off']].forEach(function (o) {
      var anim = o[0] === 'off' ? '' : 'animation-name:d-' + o[0];
      var b = el('button', {type: 'button', onclick: function () { CA.set(o[0]); refreshAll(); say('Saved'); }}, [el('span', {class: 'm-demo'}, [el('u', {style: anim}), el('u', {style: anim}), el('u', {style: anim})]), o[1]]);
      demo.appendChild(b); refreshers.push(function () { b.classList.toggle('on', CA.get() === o[0]); });
    });
    add(row('Cards appearing', 'While scrolling and switching tabs. Glide slides cards smoothly to their new place.', []));
    add(el('div', {class: 'setrow wide'}, [demo]));
    rows.push(grp('Opening and closing'));
    pick('Opening a video or manga', 'Zoom grows the cover into the page and shrinks it back.', 'aOpen', [['zoom', 'Zoom'], ['up', 'Slide up'], ['fade', 'Fade'], ['off', 'Off']]);
    pick('Dialogs', 'Auto slides up on a phone and grows on a computer.', 'aDialog', [['auto', 'Auto'], ['sheet', 'Sheet'], ['grow', 'Grow'], ['fade', 'Fade'], ['off', 'Off']]);
    pick('Menu', 'The three-lines menu.', 'aMenu', [['slide', 'Slide'], ['fade', 'Fade'], ['off', 'Off']]);
    rows.push(grp('Touch and text'));
    pick('Press', 'What a card or button does under your finger or mouse.', 'aPress', [['sink', 'Sink'], ['bounce', 'Bounce'], ['off', 'Off']]);
    pick('Favourite and bookmark', 'When you tap the heart or the bookmark.', 'aPop', [['pop', 'Pop'], ['burst', 'Burst'], ['off', 'Off']]);
    pick('Tab highlight', 'The pill that marks the current tab.', 'aTabs', [['glide', 'Glide'], ['bounce', 'Bounce'], ['instant', 'Instant']]);
    pick('Text cursor', 'How it moves while you type.', 'aCaret', [['glide', 'Glide'], ['smooth', 'Extra smooth'], ['snappy', 'Snappy'], ['off', 'Normal cursor']]);
    pick('Sending a comment', '', 'aComment', [['fly', 'Fly up'], ['rise', 'Rise'], ['off', 'Off']]);
    pick('Page headings', '', 'aTitle', [['type', 'Typed'], ['fade', 'Fade'], ['off', 'Off']]);
    pick('Hub numbers and charts', 'Numbers count up and bars rise.', 'aCount', [['on', 'On'], ['off', 'Off']]);
    rows.push(grp('Moving around'));
    rows.push(sw('Between pages', 'A short fade between Hub, Video and Manga.', 'anPage'));
    rows.push(sw('Loading placeholders', 'Quiet placeholder cards while a list loads.', 'anSkel'));
    rows.push(sw('Menus, buttons and small motion', 'Dialogs, drawers, toasts and button presses appear without any transition.', 'anUi'));
    refreshers.push(function () { var on = !!MO.get(); gated.forEach(function (r) { r.classList.toggle('dim', !on); }); });
    return rows;
  }});

  panes.push({id: 'navigation', icon: 'compass', title: 'Navigation', sub: 'Moving between Hub, Video, Manga and the recycle bin.', build: function () {
    var SW = hubKey('switcher'), KE = hubKey('keys'), RE = hubKey('restore'), ST = hubKey('start');
    return [
      row('Section switcher in the headers', 'The Hub · Video · Manga switch in the header. Takes effect the next time a page opens.', toggle(SW.get, SW.set)),
      row('Keyboard shortcuts', 'Alt + 1 Video, Alt + 2 Manga, Alt + 3 Recycle bin, Alt + 0 Hub, Alt + , Settings - from any page.', toggle(KE.get, KE.set)),
      row('Remember where I was', 'Switching back to a section returns to the video / chapter you had open.', toggle(RE.get, RE.set)),
      row('Recycle bin', 'Everything Video and Manga deleted is moved there. You can put it back or erase it for good.', el('a', {class: 'btn small', href: 'settings.php#bin', 'data-nav': ''}, 'Open')),
      row('Open on startup', 'What opens when you visit the site address. The Hub button in a section always shows the Hub.', seg([['hub', 'Hub'], ['video', 'Video'], ['manga', 'Manga'], ['last', 'Last used']], ST.get, ST.set))
    ];
  }});

  panes.push({id: 'video', icon: 'film', title: 'Video', sub: 'Defaults for the player. They are the same switches you find inside Video.', build: function () {
    var rem = lsBool('vrem', false), vol = lsNum('vvol', 100), rep = lsNum('vrep', 0), shuf = lsBool('vshuf', false);
    var spd = {get: function () { return SP[(+ls('vspd', 0)) % SP.length]; }, set: function (v) { lsSet('vspd', SP.indexOf(+v)); }};
    return [
      row('Remember playback position', 'Resume a video where you stopped (a little bar shows on the card).', toggle(rem.get, rem.set)),
      row('Playback speed', 'The speed videos start with.', seg([[0.5, '0.5x'], [1, '1x'], [1.25, '1.25x'], [1.5, '1.5x'], [2, '2x']], spd.get, spd.set)),
      row('Volume', 'iPhone ignores this: use its side buttons.', range(0, 100, 1, vol.get, vol.set, function (v) { return v + '%'; })),
      row('Repeat', 'What happens when a video ends.', seg([[0, 'Off'], [1, 'All'], [2, 'One']], rep.get, rep.set)),
      row('Shuffle', 'Play random videos after the current one.', toggle(shuf.get, shuf.set)),
      row('Sort the library by', 'The order of All and Favorites. The sort button in Video changes the same setting.', select([['', 'Favourites first'], ['folder', 'Folder order'], ['name', 'Name A–Z'], ['name-desc', 'Name Z–A'], ['new', 'Newest added'], ['old', 'Oldest added'], ['size', 'Largest first']], hubKey('vsort').get, hubKey('vsort').set))
    ];
  }});

  panes.push({id: 'manga', icon: 'book-open', title: 'Manga', sub: 'Reader defaults. They are the same values you set in the reader (the gear button).', build: function () {
    var size = lsNum('ms_size', 25), spd = lsNum('ms_spd', 1), nx = lsBool('ms_next', true), nn = lsNum('ms_nextn', 3);
    var sc = {get: function () { var n = parseFloat(ls('ms_scale', 0)); return n >= 20 && n <= 100 ? n : (innerWidth <= 600 ? 100 : 60); }, set: function (v) { lsSet('ms_scale', Math.round(v)); }};
    return [
      row('Page width', 'How wide the pictures are, in % of the screen.', range(20, 100, 1, sc.get, sc.set, null, true).concat(el('span', {}, '%'))),
      row('Scroll size', 'How far arrow keys and auto-scroll move each step, in % of the screen (0 - 100).', range(0, 100, 1, size.get, size.set, null, true).concat(el('span', {}, '%'))),
      row('Auto-scroll speed', 'Steps per second (1 - 10). Auto-scroll itself always starts off.', range(1, 10, 0.5, spd.get, spd.set, function (v) { return v + 'x'; })),
      row('Next chapter automatically', 'Open the next chapter when you reach the end.', toggle(nx.get, nx.set)),
      row('Scrolls at the end', 'How many times you scroll past the last page first (0 = immediately).', range(0, 10, 1, nn.get, nn.set, null, true)),
      row('Sort folders by', 'The order of the library. The sort button in Manga changes the same setting.', select([['', 'Name A–Z'], ['name-desc', 'Name Z–A'], ['fav', 'Favourites first'], ['read', 'Recently read first'], ['unread', 'Unread first']], hubKey('msort').get, hubKey('msort').set))
    ];
  }});

