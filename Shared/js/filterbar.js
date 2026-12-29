/* The filter bar + panel used by BOTH Video and Manga. The hidden list is one per account and shared by the two.
   cfg: after (element), tags {key: label}, radios {key: [label, fixedOptions|null]}, options() -> {key: [[value, count]]}, pre {key: prefix}, only (Set), radio () -> object, changed() */
window.FilterBar = function (cfg) {
  'use strict';
  const API = '../Video/api.php?a=hidden', R = document.documentElement;
  const still = () => R.classList.contains('nofx') || R.classList.contains('m-still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const anim = (el, frames, ms = 260) => { if (el && !still()) el.animate(frames, {duration: ms, easing: 'cubic-bezier(.2,.8,.2,1)'}); };
  const E = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  let HID = [], FO = null, open = '', mode = 'only', find = '';
  const bar = document.createElement('div'); bar.id = 'fbar';
  const panel = document.createElement('div'); panel.id = 'fpanel'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Filters');
  cfg.after.after(bar); document.body.appendChild(panel);
  const only = cfg.only, radio = cfg.radio, pre = k => (cfg.pre || {})[k] || '', name = t => t.replace(/^artist:/, '');
  const keys = () => open === 'all' ? [...Object.keys(cfg.tags), ...Object.keys(cfg.radios)] : [open];
  const count = () => only.size + HID.length + Object.values(radio()).filter(Boolean).length;
  function paintBar() {   // buttons are kept and only updated, so their colours can glide
    const n = count();
    const list = [['all', 'All filters' + (n ? ` <i>${n}</i>` : ''), n], ...Object.entries(cfg.tags).map(([k, l]) => [k, l, FO && (FO[k] || []).some(([t]) => only.has(pre(k) + t) || HID.includes(pre(k) + t))]), ...Object.entries(cfg.radios).map(([k, [l]]) => [k, l, radio()[k]]), ['reset', 'Reset', 0]];
    for (const [k, label, on] of list) {
      let b = bar.querySelector(`[data-p="${k}"]`); if (!b) { b = document.createElement('button'); b.type = 'button'; b.dataset.p = k; bar.appendChild(b); }
      if (b._h !== label) b.innerHTML = b._h = label;
      b.classList.toggle('on', !!on); b.classList.toggle('open', open === k); b.setAttribute('aria-expanded', open === k);
      if (k === 'reset') b.classList.toggle('gone', !n);
    }
  }
  function sec(k) {
    if (cfg.tags[k]) {
      const list = (FO[k] || []).filter(([t]) => t.toLowerCase().includes(find)).slice(0, 200);
      return `<section><h4>${cfg.tags[k]}</h4><div class="flist">${list.map(([t, c]) => { const v = pre(k) + t; return `<button type="button" data-t="${E(v)}" class="${only.has(v) ? 'only' : HID.includes(v) ? 'hide' : ''}">${E(t)}<i>${c}</i></button>`; }).join('') || '<small>Nothing here</small>'}</div></section>`;
    }
    const [label, fixed] = cfg.radios[k], opts = fixed || [['', 'Any'], ...(FO[k] || []).map(([v, c]) => [v, v + ' (' + c + ')'])];
    return `<section><h4>${label}</h4><div class="flist">${opts.map(([v, l]) => `<button type="button" data-r="${k}" data-v="${E(v)}" class="${(radio()[k] || '') === v ? 'only' : ''}">${E(l)}</button>`).join('')}</div></section>`;
  }
  const chips = () => [['Only showing', [...only], 'only'], ['Hidden', HID, 'hide']].map(([title, list, kind]) => `<div class="fchosen ${kind}"><b>${title}</b>${list.map(t => `<button type="button" data-un="${E(t)}" title="Remove">${E(name(t))} ×</button>`).join('') || '<small>none</small>'}</div>`).join('');
  function build() {   // a new panel: everything slides in
    const tagged = keys().some(k => cfg.tags[k]);
    panel.innerHTML = `${tagged ? `<div class="fhead"><div class="fmode ${mode}"><button type="button" data-m="only" aria-pressed="${mode === 'only'}">Only show</button><button type="button" data-m="hide" aria-pressed="${mode === 'hide'}">Hide</button></div><div class="fch">${chips()}</div><input type="search" id="ffind" placeholder="Find a tag or artist"></div>` : ''}<div class="fbody">${keys().map(sec).join('')}</div><div class="fhead"><button type="button" data-done>Done</button></div>`;
    anim(panel.querySelector('.fbody'), [{opacity: 0, translate: '0 8px'}, {opacity: 1, translate: '0 0'}]);
  }
  function update() {   // a choice changed: patch the buttons in place (colours glide), chips pop in, the panel grows or shrinks
    if (!open || !FO || !panel.querySelector('.fbody')) return;
    const h = panel.offsetHeight;
    panel.querySelectorAll('[data-t]').forEach(b => b.className = only.has(b.dataset.t) ? 'only' : HID.includes(b.dataset.t) ? 'hide' : '');
    panel.querySelectorAll('[data-r]').forEach(b => b.className = (radio()[b.dataset.r] || '') === b.dataset.v ? 'only' : '');
    const c = panel.querySelector('.fch');
    if (c) { const old = new Set([...c.querySelectorAll('[data-un]')].map(b => b.dataset.un)); c.innerHTML = chips(); c.querySelectorAll('[data-un]').forEach(b => { if (!old.has(b.dataset.un)) anim(b, [{scale: .6, opacity: 0}, {scale: 1, opacity: 1}]); }); }
    if (panel.offsetHeight !== h) anim(panel, [{height: h + 'px'}, {height: panel.offsetHeight + 'px'}]);
  }
  async function show(k) {
    open = open === k ? '' : k; find = ''; paintBar();
    if (!open) { panel.hidden = true; return; }   // (Shared/js/motion.js fades it out)
    try { FO = await cfg.options(); } catch (e) { FO = FO || {}; }
    if (open !== k) return;
    const was = !panel.hidden; panel.hidden = false; const h = was ? panel.offsetHeight : 0; build(); paintBar();
    panel.style.top = Math.min(bar.getBoundingClientRect().bottom + 6, innerHeight * .4) + 'px';
    if (was) anim(panel, [{height: h + 'px'}, {height: panel.offsetHeight + 'px'}]); else anim(panel, [{opacity: 0, scale: .94, translate: '-50% -10px'}, {opacity: 1, scale: 1, translate: '-50% 0'}]);
  }
  const close = () => { if (!open) return; open = ''; panel.hidden = true; paintBar(); };
  const apply = () => { paintBar(); update(); cfg.changed(); };
  async function save() {
    apply();
    try { const d = await (await fetch(API, {method: 'POST', body: new URLSearchParams({tags: JSON.stringify(HID)})})).json(); HID = d.hidden || HID; } catch (e) {}
    apply();
  }
  function reset() { only.clear(); Object.keys(radio()).forEach(k => delete radio()[k]); close(); if (HID.length) { HID = []; save(); } else apply(); }
  bar.onclick = e => { const b = e.target.closest('button'); if (b) b.dataset.p === 'reset' ? reset() : show(b.dataset.p); };
  panel.onclick = e => {
    e.stopPropagation(); const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.m) { mode = d.m; const m = panel.querySelector('.fmode'); m.className = 'fmode ' + mode; m.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.m === mode)); }
    else if (d.t) {
      const t = d.t;
      if (mode === 'only') { only.has(t) ? only.delete(t) : only.add(t); if (HID.includes(t)) { HID = HID.filter(x => x !== t); save(); } else apply(); }
      else { only.delete(t); HID = HID.includes(t) ? HID.filter(x => x !== t) : [...HID, t]; save(); }
    } else if (d.un) { if (only.delete(d.un)) apply(); else { HID = HID.filter(x => x !== d.un); save(); } }
    else if (d.r) { radio()[d.r] = d.v; apply(); }
    else if ('done' in d) close();
  };
  panel.oninput = e => { if (e.target.id !== 'ffind') return; find = e.target.value.trim().toLowerCase(); const h = panel.offsetHeight; panel.querySelector('.fbody').innerHTML = keys().map(sec).join(''); if (panel.offsetHeight !== h) anim(panel, [{height: h + 'px'}, {height: panel.offsetHeight + 'px'}], 180); };
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#fpanel,#fbar')) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && open) { e.stopPropagation(); close(); } }, true);
  paintBar();
  const ready = fetch(API, {cache: 'no-store'}).then(r => r.json()).then(d => { HID = d.hidden || []; paintBar(); }).catch(() => {});
  return {paint: paintBar, close, ready, hidden: () => HID, fade: el => anim(el, [{opacity: 0, translate: '0 10px'}, {opacity: 1, translate: '0 0'}], 300)};
};
