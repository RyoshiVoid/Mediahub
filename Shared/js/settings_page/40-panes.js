  /* ---------- 14 small panes -> 6 tabs. Every old pane becomes a section inside its tab (old links like #system still work) ---------- */
  var byId = {}, ALIAS = {};
  panes.forEach(function (p) { byId[p.id] = p; });
  var GROUPS = [
    {id: 'appearance', icon: 'palette', title: 'Appearance', sub: 'Theme, colour and the size of things, plus motion and speed.',
      parts: [['appearance', 'Look'], ['animations', 'Animations'], ['speed', 'Speed'], ['panels', 'Toolbar']]},
    {id: 'browsing', icon: 'film', title: 'Video & Manga', sub: 'How you move around, and the player and reader defaults.',
      parts: [['navigation', 'Moving around'], ['video', 'Video player'], ['conv', 'Conversion & copies'], ['manga', 'Manga reader']]},
    {id: 'slow', icon: 'upload', title: 'Connection', sub: 'Smaller files and lighter loading for a slow line.',
      parts: [['remote', 'Data saver'], ['loading', 'Loading (this device)']]},
    {id: 'protect', icon: 'shield-check', title: 'Security & Privacy', sub: 'Your account, everyone else\'s, and a blur for when people can see your screen.',
      parts: [['accounts', 'Accounts'], ['privacy', 'Privacy mode']]},
    {id: 'devices', icon: 'smartphone', title: 'This device & Sync', sub: 'What this browser remembers, backups, resets, and syncing between devices.',
      parts: [['device', 'This device'], ['sync', 'Sync between devices']]},
    {id: 'about', icon: 'info', title: 'About & System', sub: 'System check, shortcuts and version.',
      parts: [['system', 'System'], ['about', 'About']]}
  ];
  function ownOnly(e) { if (e && e.classList) e.classList.add('ownonly'); return e; }   // roles.css hides it from members and guests (the server refuses them too)
  var ROLE = (window.HubAU && HubAU.acct && HubAU.acct.role) || 'owner', OWNER_ONLY = {conv: 1, system: 1};   // panes about storage and how the server works: only the owner sees them (the data saver, loading and look settings are everybody's own)
  GROUPS.forEach(function (g) { g.parts = g.parts.filter(function (pt) { return byId[pt[0]] && (ROLE === 'owner' || !OWNER_ONLY[pt[0]]); }); g.parts.forEach(function (pt) { ALIAS[pt[0]] = [g.id, 'sec-' + pt[0]]; }); });
  GROUPS = GROUPS.filter(function (g) { return g.parts.length; });
  GROUPS.forEach(function (g) {
    g.raw = true;
    g.onopen = function () { g.parts.forEach(function (pt) { if (byId[pt[0]].onopen) byId[pt[0]].onopen(); }); };
    g.build = function () {
      var out = [];
      if (g.parts.length > 1) {
        var jump = el('div', {class: 'setjump'});
        g.parts.forEach(function (pt, i) {
          var jb = el('button', {type: 'button', class: i === 0 ? 'on' : ''}, pt[1]);
          jb.setAttribute('data-sec', 'sec-' + pt[0]);
          jb.onclick = function () {
            Array.prototype.forEach.call(jump.querySelectorAll('button'), function (b) { b.classList.toggle('on', b === jb); });
            Array.prototype.forEach.call(jump.parentNode.querySelectorAll('.setpart'), function (d, n) { d.classList.toggle('on', n === i); });
          };
          jump.appendChild(jb);
        });
        out.push(jump);
      }
      g.parts.forEach(function (pt) {
        var p = byId[pt[0]], items = p.build(), plain = items.length && items[0].className === 'panel';
        var part = el('div', {class: 'setpart' + (out.length && out[out.length - 1].className !== 'setjump' ? '' : ' on')}, [el('h3', {class: 'setsec', id: 'sec-' + p.id}, pt[1]), el('p', {class: 'setsecsub'}, p.sub)]);
        if (plain) items.forEach(function (n) { part.appendChild(n); });
        else { var w = el('div', {class: 'panel'}); items.forEach(function (n) { w.appendChild(n); }); part.appendChild(w); }
        out.push(part);
      });
      return out;
    };
  });
  panes = GROUPS;
