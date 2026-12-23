(function () {
  'use strict';
  var H = window.Hub, $ = function (id) { return document.getElementById(id); };
  var SP = [1, 1.25, 1.5, 2, 0.5];                                   // Video: the order its "vspd" index uses

  /* ---------- tiny helpers ---------- */
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    for (var k in (attrs || {})) { if (k === 'class') e.className = attrs[k]; else if (k === 'html') e.innerHTML = attrs[k]; else if (k.slice(0, 2) === 'on') e[k] = attrs[k]; else e.setAttribute(k, attrs[k]); }
    [].concat(kids || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  var ico = function (n) { return '<svg class="ic"><use href="#i-' + n + '"/></svg>'; };
  function ls(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var tt; function say(m) { if (window.VIsland) { VIsland.notify(m); return; } var t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(function () { t.hidden = true; }, 1800); }
  var refreshers = []; function refreshAll() { refreshers.forEach(function (f) { f(); }); }

