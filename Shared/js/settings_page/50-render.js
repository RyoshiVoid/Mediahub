  /* ---------- render ---------- */
  var tabs = $('tabs'), host = $('panes'), tabBtn = {}, paneEl = {};
  panes.unshift({id: 'profile', icon: 'user', title: 'Profile', sub: 'Your picture and a few words about you.', raw: true, build: function () { var d = el('div', {id: 'pf'}); if (window.HubProfile) HubProfile(d); return [d]; }});
  panes.forEach(function (p) {
    var b = el('button', {type: 'button', html: ico(p.icon) + '<span>' + p.title + '</span>', onclick: function () { open(p.id); }}); tabs.appendChild(b); tabBtn[p.id] = b;
    var sec = el('section', {class: 'pane', id: 'pane-' + p.id}, [el('h2', {}, p.title), el('p', {class: 'sub'}, p.sub)]);
    var items = p.build(); var wrap = p.raw || (items.length && items[0].className === 'panel') ? null : el('div', {class: 'panel'});
    if (wrap) { items.forEach(function (i) { wrap.appendChild(i); }); sec.appendChild(wrap); } else items.forEach(function (i) { sec.appendChild(i); });
    if (p.id === 'appearance') {
      var box = el('div', {class: 'panel'});
      var looks = [['', 'Classic'], ['cinema', 'Cinema'], ['shelf', 'Manga shelf'], ['cursor', 'Cursor']];
      var s = seg(looks, function () { return ls('hub_look', '') || ''; }, function (v) { lsSet('hub_look', v); if (window.HubLook) HubLook(); mark(v); });
      function mark(v) { s.querySelectorAll('button').forEach(function (b, i) { b.classList.toggle('on', looks[i][0] === v); }); }
      mark(ls('hub_look', '') || ''); box.appendChild(row('Style', 'The overall look, on this device.', s));
      sec.insertBefore(box, sec.children[2] || null);
    }
    host.appendChild(sec); paneEl[p.id] = sec;
  });
  function open(id) {
    var secId = null;
    if (!paneEl[id] && ALIAS[id]) { secId = ALIAS[id][1]; id = ALIAS[id][0]; }   // an old address such as #system or #animations: open its tab and jump to its section
    if (!paneEl[id]) id = 'appearance';
    panes.forEach(function (p) { paneEl[p.id].classList.toggle('on', p.id === id); tabBtn[p.id].classList.toggle('on', p.id === id); });
    history.replaceState(null, '', '#' + id); var p = panes.filter(function (x) { return x.id === id; })[0]; if (p.onopen) p.onopen();
    var t = secId && document.getElementById(secId); var j = secId && document.querySelector('[data-sec="' + secId + '"]'); if (j) j.click(); scrollTo(0, 0);
  }
  refreshAll(); open(location.hash.slice(1));
  addEventListener('hashchange', function () { open(location.hash.slice(1)); });
  /* the Back button returns to the page you came from (a section keeps its place), otherwise to the Hub */
  $('back').onclick = function (e) { if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1 && !/settings\.php/.test(document.referrer)) { e.preventDefault(); history.back(); } };
})();
