// New cards rise in once; pictures and manga pages fade in as they arrive.
(function () {
  var R = document.documentElement;
  function off() { return R.classList.contains('m-still') || R.classList.contains('nofx') || !Element.prototype.animate; }
  function speed(n) { return n * ({fast: .65, relaxed: 1.6}[R.dataset.mspeed] || 1); }
  // Cards are often drawn below the screen, so each one fades in when you can actually see it.
  var seen = new Map(), io = null;   // key -> when it was shown
  function key(c) { var i = c.querySelector('img'); return c.getAttribute('href') || c.getAttribute('data-p') || (i && (i.getAttribute('data-src') || i.getAttribute('src'))) || c.textContent; }
  if (window.IntersectionObserver) io = new IntersectionObserver(function (list) {
    var n = 0;
    list.forEach(function (en) {
      if (!en.isIntersecting) return;
      var c = en.target; io.unobserve(c); c.style.opacity = '';
      seen.set(key(c), Date.now());
      var style = R.dataset.mcards || 'rise';
      if (style === 'off') return;
      var start = {rise: {opacity: 0, translate: '0 16px'}, glide: {opacity: 0, translate: '0 56px'}, fade: {opacity: 0}, grow: {opacity: 0, scale: '.85'}, flip: {opacity: 0, transform: 'perspective(700px) rotateY(70deg)'}}[style];
      var end = {opacity: 1, translate: '0 0'}; if (style === 'grow') end.scale = '1';
      if (style === 'flip') end.transform = 'perspective(700px) rotateY(0deg)';
      c.animate([start, end], {duration: speed(style === 'glide' ? 520 : 600), delay: speed(Math.min(n++, 10) * (style === 'glide' ? 25 : 45)),
        easing: style === 'glide' ? 'cubic-bezier(.16,1,.3,1)' : 'ease-out', fill: 'backwards'});
    });
  }, {rootMargin: '0px 0px -20px 0px'});
  function watch(c) {
    if (off() || !io || c.classList.contains('sk')) return;
    var at = seen.get(key(c));
    if (at && Date.now() - at > 700) return;   // already seen: a later redraw stays still
    c.style.opacity = '0'; io.observe(c);
  }
  new MutationObserver(function (list) {
    list.forEach(function (m) { m.addedNodes.forEach(function (e) {
      if (e.nodeType !== 1) return;
      if (e.matches('.card')) watch(e); else e.querySelectorAll('.card').forEach(watch);
    }); });
  }).observe(document.documentElement, {childList: true, subtree: true});
  document.querySelectorAll('.card').forEach(watch);   // drawn before this file ran (fast server, slow scripts)
  addEventListener('hashchange', function () { seen.clear(); });
  document.addEventListener('click', function (e) {   // another view tab = its cards glide in again
    if (e.target.closest && e.target.closest('#views button:not(.on), #mviews button:not(.on)')) {
      seen.clear();
    }
  }, true);
  var shown = new Set();
  document.addEventListener('load', function (e) {
    var i = e.target;
    if (off() || i.tagName !== 'IMG' || !i.closest('#reader,.th,.fth') || shown.has(i.src)) return;
    shown.add(i.src);
    i.animate([{opacity: 0}, {opacity: 1}], {duration: 250, easing: 'ease-out'});
  }, true);
})();

