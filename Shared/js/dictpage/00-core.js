/* Dictionary page. Data: Shared/api/dict.php.  Changing things is for the owner; members see the list read-only and can SUGGEST entries (tab Suggestions); guests only look. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const API = 'Shared/api/dict.php';
  let D = {entries: [], priority: ['character', 'franchise', 'artist'], owner: false}, query = '', scopeF = '';
  const picked = new Set();
  const tick = e => `<input type="checkbox" class="dppick owneronly" ${picked.has(e.id) ? 'checked' : ''} aria-label="Select ${esc(e.name)}">`;
  const toast = (m) => { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 3200); };
  async function api(a, data) {
    try {
      const r = data ? await fetch(API + '?a=' + a, {method: 'POST', body: new URLSearchParams(data)}) : await fetch(API + '?a=' + a);
      return await r.json();
    } catch (e) { return {error: 'The server did not answer'}; }
  }
  const ROLE = () => (window.HubAU && HubAU.acct && HubAU.acct.role) || 'guest';
  const byId = id => D.entries.find(e => e.id === id);
  const kids = id => D.entries.filter(e => e.parent_id === id && e.type === 'character');
  const franchisesOf = id => D.entries.filter(e => e.parent_id === id && e.type === 'franchise');

