// Every window, menu and panel fades in when it shows up, however it was made. Panels inside player settings glide.
(function () {
  var R = document.documentElement, WIN = '[role=dialog],[role=alertdialog],[role=menu],.hmodal,.bmodal,.cmenu';
  function fade(e) {
    if (R.classList.contains('nofx') || R.classList.contains('m-still') || !e.animate || !e.isConnected || e.hidden || e.matches('#player,#reader,.hubmenu')) return;
    if (e.parentElement && e.parentElement.closest('#pset')) return e.animate([{opacity: 0, translate: '48px 0'}, {opacity: 1, translate: '0 0'}], {duration: 280, easing: 'cubic-bezier(.22,1,.36,1)'});
    e.animate([{opacity: 0}, {opacity: 1}], {duration: 300, easing: 'ease-out'});
    var box = e.querySelector(':scope > .mbox');
    if (box) box.animate([{opacity: 0, scale: .9, translate: '0 16px'}, {opacity: 1, scale: 1, translate: '0 0'}], {duration: 340, easing: 'cubic-bezier(.22,1,.36,1)'});
  }
  new MutationObserver(function (list) {
    list.forEach(function (m) {
      if (m.type === 'attributes') { if (m.oldValue !== null && m.target.matches(WIN + ',#pset *')) fade(m.target); return; }
      m.addedNodes.forEach(function (n) {
        if (n.nodeType !== 1) return;
        if (n.matches(WIN)) fade(n);
        else if (n.parentElement && n.parentElement.closest('#pset')) n.parentElement.id !== 'pset' || fade(n);
      });
    });
  }).observe(R, {subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'], attributeOldValue: true});
})();

// The Dictionary and Recycle bin frames are as tall as their content, so the wheel over them scrolls the Settings page.
if (window.frameElement && window.frameElement.classList.contains('m-dict')) {
  addEventListener('wheel', function (e) {
    if (e.ctrlKey || e.defaultPrevented) return;
    for (var n = e.target; n && n !== document.body && n !== document.documentElement; n = n.parentElement)   // a list with its own scrollbar keeps the wheel
      if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return;
    e.preventDefault();
    parent.scrollBy(0, e.deltaY * (e.deltaMode === 1 ? 32 : 1));
  }, {passive: false});
}

// Closing: every window, menu and panel fades out. Done here, not in CSS, because not every browser can fade something being hidden.
(function () {
  var R = document.documentElement, WIN = '[role=dialog],[role=alertdialog],[role=menu],.hmodal,.bmodal,.cmenu,dialog,#pset,#player,#reader,.hubmenu';
  var busy = new Map(), mo;
  function off() { return R.classList.contains('nofx') || R.classList.contains('m-still'); }
  function anim(e, done) {
    var a = e.animate([{opacity: 1}, {opacity: 0}], {duration: 240, easing: 'ease-out', fill: 'forwards'});
    var box = e.querySelector(':scope > .mbox');
    var b = box && box.animate([{scale: 1}, {scale: .92}], {duration: 240, easing: 'ease-in', fill: 'forwards'});
    var end = function () { if (!busy.has(e)) return; busy.delete(e); done(); a.cancel(); if (b) b.cancel(); };
    busy.set(e, end); a.onfinish = end;
  }
  // hidden="" or a closed <dialog>: the attribute stays as the page set it, only the picture lingers
  function hiddenNow(e, shown, hide) {
    shown();
    var cs = getComputedStyle(e), display = cs.display, float = /fixed|absolute/.test(cs.position), w = e.offsetWidth;
    hide(); mo.takeRecords();
    if (display === 'none' || w < 40 || !(float || e.matches(WIN))) return;
    var was = e.style.display, pri = e.style.getPropertyPriority('display'), pe = e.style.pointerEvents;
    e.style.setProperty('display', display, 'important'); e.style.pointerEvents = 'none';
    mo.takeRecords();
    anim(e, function () { e.style.setProperty('display', was, pri); e.style.pointerEvents = pe; });
  }
  mo = new MutationObserver(function (list) {
    list.forEach(function (m) {
      var e = m.target;
      if (m.type === 'attributes') {
        var gone = m.attributeName === 'hidden' ? e.hasAttribute('hidden') : e.tagName === 'DIALOG' && !e.open;
        if (!gone) { if (busy.has(e)) busy.get(e)(); return; }
        if (off() || busy.has(e) || !e.animate || !e.isConnected) return;
        if (m.attributeName === 'hidden' && m.oldValue === null) hiddenNow(e, function () { e.removeAttribute('hidden'); }, function () { e.setAttribute('hidden', ''); });
        else if (m.attributeName === 'open') hiddenNow(e, function () { e.setAttribute('open', ''); }, function () { e.removeAttribute('open'); });
        return;
      }
      m.removedNodes.forEach(function (n) {   // taken off the page: put it back for the length of the fade
        if (off() || n.nodeType !== 1 || n.isConnected || n.classList.contains('m-ghost') || !n.matches('.cmenu,.hmodal:not([hidden]),.bmodal:not([hidden]),[role=menu]:not([hidden])') || !e.isConnected) return;
        n.classList.add('m-ghost'); n.style.pointerEvents = 'none'; n.setAttribute('inert', '');
        e.appendChild(n); mo.takeRecords();
        anim(n, function () { n.remove(); });
      });
    });
  });
  mo.observe(R, {subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'open'], attributeOldValue: true});
})();
