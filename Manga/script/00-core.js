document.addEventListener('DOMContentLoaded', () => {
    const $ = id => document.getElementById(id), body = document.body;
    const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
    const q = encodeURIComponent, touch = matchMedia('(pointer:coarse)').matches;
    const getJSON = async u => { try { return await (await fetch(u)).json(); } catch (e) { return {error: 'Network error'}; } };
    const postJSON = async (u, o) => { try { return await (await fetch(u, {method: 'POST', body: new URLSearchParams(o)})).json(); } catch (e) { return {error: 'Network error'}; } };
    const store = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
    const get = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } };
    const icon = (el, n) => el.querySelector('use').setAttribute('href', '#i-' + n);
    const join = (p, n) => (p ? p + '/' : '') + n, parentOf = p => p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
    const slug = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    const clampN = (x, a, b) => Math.max(a, Math.min(b, isFinite(x) ? x : a));
    const ARC_EXT = /\.(cbz|zip)$/i, disp = n => n.replace(ARC_EXT, '');   // .cbz / .zip chapters show without the extension
    const nul = () => Object.create(null), mnl = o => Object.assign(nul(), o || {});   // plain {} breaks on a folder called "constructor" / "toString"
    const fold = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase();   // "pokemon" finds "Pokémon"
    const failed = r => { if (r.error) { toast(r.error === 'Network error' ? 'Could not save - network error.' : r.error); return true; } return false; };
    const MSTATUS = ['Already read', 'Read it now', 'Read it later', 'Dropped', 'Weekly drop', 'For a reread'];
    let toastT; const toast = m => { if (window.VIsland) { VIsland.notify(m); return; } const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 3200); };

