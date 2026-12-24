  /* ---------- play queue ---------- */
  var Q = []; try { Q = JSON.parse(ls('vp_q', '[]')) || []; } catch (e) { Q = []; }
  var qsave = function () { lw('vp_q', JSON.stringify(Q)); var n = D.getElementById('qn'); n.textContent = Q.length; n.hidden = !Q.length; qB.classList.toggle('hasq', !!Q.length); };
  var qname = function (q) { return (V[q.id] && V[q.id].name) || q.name || ('Video ' + q.id); };
  function qadd(id, name, front) {
    id = +id; if (!id) return; Q = Q.filter(function (q) { return q.id !== id; });
    var item = {id: id, name: name}; if (front) Q.unshift(item); else Q.push(item); qsave(); qdraw();
    toast(front ? 'Plays next: ' + name : 'Added to the queue (' + Q.length + '): ' + name);
  }
  var qp = el('div', 'qpanel'); qp.hidden = true; qp.setAttribute('role', 'dialog'); qp.setAttribute('aria-label', 'Play queue'); (player.querySelector('#stage') || player).appendChild(qp);
  function qdraw() {
    if (qp.hidden) return;
    qp.innerHTML = '<div class="psh"><b>Play queue</b><span>' + (Q.length ? '<button type="button" data-q="clear">Clear</button>' : '') + '<button type="button" data-q="x" aria-label="Close">×</button></span></div>' +
      (Q.length ? '<ol>' + Q.map(function (q, i) { return '<li draggable="true" data-i="' + i + '"><span class="qgrip" aria-hidden="true">⋮⋮</span><button type="button" class="qn" data-q="play" title="Play now">' + esc2(qname(q)) + '</button><button type="button" data-q="up" aria-label="Move up">▲</button><button type="button" data-q="dn" aria-label="Move down">▼</button><button type="button" data-q="rm" aria-label="Remove">×</button></li>'; }).join('') + '</ol>'
        : '<p class="qe">Nothing queued. Use the <b>+</b> on a video card ("Play next" with Shift, otherwise at the end).</p>');
  }
  qB.onclick = function () { qp.hidden = !qp.hidden; pset.hidden = true; qdraw(); };
  qp.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; var li = b.closest('li'), i = li ? +li.dataset.i : -1, a = b.dataset.q;
    if (a === 'x') qp.hidden = true; else if (a === 'clear') { Q = []; } else if (a === 'rm') Q.splice(i, 1);
    else if (a === 'up' && i > 0) Q.splice(i - 1, 0, Q.splice(i, 1)[0]); else if (a === 'dn' && i < Q.length - 1) Q.splice(i + 1, 0, Q.splice(i, 1)[0]);
    else if (a === 'play') { var q = Q.splice(i, 1)[0]; qsave(); qdraw(); if (q) openPlayer(q.id, 'replace', true); return; }
    qsave(); qdraw();
  });
  var dragI = -1;
  qp.addEventListener('dragstart', function (e) { var li = e.target.closest('li'); if (li) { dragI = +li.dataset.i; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', String(dragI)); } catch (x) {} } });
  qp.addEventListener('dragover', function (e) { if (dragI >= 0 && e.target.closest('li')) e.preventDefault(); });
  qp.addEventListener('drop', function (e) { var li = e.target.closest('li'); if (!li || dragI < 0) return; e.preventDefault(); var to = +li.dataset.i; if (to !== dragI) { Q.splice(to, 0, Q.splice(dragI, 1)[0]); qsave(); qdraw(); } dragI = -1; });
  function qnext() {   // the queue goes first; returns true when it took over
    if (!Q.length || !cur) return false; var q = Q.shift(); qsave(); qdraw(); openPlayer(q.id, 'replace', true); return true;
  }
  addEventListener('ended', function (e) { if (e.target === v && typeof rep !== 'undefined' && rep != 2 && Q.length && cur) { e.stopImmediatePropagation(); var q0 = Q[0]; if (typeof countdownNext === 'function') countdownNext(qnext, q0 && q0.name); else qnext(); } }, true);
  D.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#next') && Q.length) { e.stopImmediatePropagation(); e.preventDefault(); qnext(); } }, true);
  /* the "+" on every card */
  function decorate(c) {
    return;   // the "+" on the card moved into the ⋯ drawer (Video/cardx.js)
    if (!c || c.classList.contains('sk') || c.querySelector('.qb')) return; var th = c.querySelector('.th'); if (!th || !c.dataset.id) return;
    var b = el('button', 'qb', ic('<path d="M12 5v14M5 12h14"/>')); b.type = 'button'; b.title = 'Add to the play queue (Shift: play next)'; b.setAttribute('aria-label', 'Add to the play queue'); (c.querySelector('.cact') || th).appendChild(b);   // beside the edit / favourite buttons (the hover preview ignores them)
  }
  function scan(root) { (root.querySelectorAll ? root.querySelectorAll('a.card') : []).forEach(decorate); if (root.matches && root.matches('a.card')) decorate(root); }
  var mo = new MutationObserver(function (recs) { recs.forEach(function (r) { r.addedNodes.forEach(function (n) { if (n.nodeType === 1) scan(n); }); }); });
  ['grid', 'rel', 'eps'].forEach(function (id) { var g2 = D.getElementById(id); if (g2) { scan(g2); mo.observe(g2, {childList: true, subtree: true}); } });
  D.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.qb'); if (!b) return; e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    var c = b.closest('a.card'), nm = ''; if (c) { var id = c.dataset.id; nm = (V[id] && V[id].name) || (c.querySelector('.nm,.t,h3,strong') || {}).textContent || c.textContent.trim().slice(0, 60); qadd(id, String(nm).trim(), e.shiftKey); }
  }, true);
  qsave();
  window.VQueueAdd = function (id, name, next) { qadd(id, String(name || ''), !!next); };

  /* surprise me: moved next to the search bar of both sections (Shared/js/surprise.js) */

  /* ---------- keys: I pip · , . frame · G/H subtitle delay · Q queue ---------- */
  addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || player.hidden) return;
    var t = e.target; if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName) && t.type !== 'range') return; if (t && t.isContentEditable) return;
    var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === 'i') { e.preventDefault(); pip(); } else if (k === ',') { e.preventDefault(); step(-1); } else if (k === '.') { e.preventDefault(); step(1); }
    else if (k === 'g' && !cc.hidden) { setDelay(delay - .1); flash(-1, 'Subtitles ' + dLab.textContent); } else if (k === 'h' && !cc.hidden) { setDelay(delay + .1); flash(1, 'Subtitles ' + dLab.textContent); }
    else if (k === 'q') { qB.click(); }
  }, true);
})();
