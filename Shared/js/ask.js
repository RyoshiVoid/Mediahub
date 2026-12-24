/* One question dialog for Manga and Video. Both pages already carry the #qmodal markup;
   this only keeps the open / close / focus behaviour in one place. Resolves true or false. */
window.HubAsk = function ({title, name, text, yes, red}) {
  return new Promise(res => {
    const m = document.getElementById('qmodal'), y = document.getElementById('qyes'), n = document.getElementById('qno'), back = document.activeElement;
    document.getElementById('qtitle').textContent = title;
    document.getElementById('qname').textContent = name || '';
    document.getElementById('qtext').textContent = text || '';
    y.textContent = yes; y.classList.toggle('red', !!red);
    const end = v => { m.hidden = true; y.onclick = n.onclick = m.onclick = null; m.removeEventListener('keydown', key, true); back?.focus?.(); res(v); };
    const key = e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); end(false); } };
    y.onclick = () => end(true); n.onclick = () => end(false); m.onclick = e => { if (e.target === m) end(false); };
    m.addEventListener('keydown', key, true); m.hidden = false; setTimeout(() => n.focus(), 30);
  });
};
