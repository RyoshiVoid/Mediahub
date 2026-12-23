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
