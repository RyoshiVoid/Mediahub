// Video <-> Manga: the browser keeps the old page on screen until the new one is drawn (no blank), then they glide.
addEventListener('pagereveal', function (e) {
  if (!e.viewTransition || !window.navigation || !navigation.activation || !navigation.activation.from) return;
  var was = navigation.activation.from.url, R = document.documentElement;
  if (/\/Video\//.test(was) && /\/Manga\//.test(location.pathname)) R.dataset.vt = 'next';
  else if (/\/Manga\//.test(was) && /\/Video\//.test(location.pathname)) R.dataset.vt = 'back';
  e.viewTransition.finished.finally(function () { delete R.dataset.vt; });
});

// Anything that is un-hidden without an animation of its own pops in; the timeline fills with the accent colour.
(function () {
  var R = document.documentElement;
  function still() { return R.classList.contains('nofx') || R.classList.contains('m-still'); }
  new MutationObserver(function (list) {
    if (still()) return;
    list.forEach(function (m) {
      var e = m.target;
      if (m.oldValue === null || e.hidden || !e.animate || e.matches('#player,#reader,.hmodal,.bmodal,.hubmenu,video,img,.card')) return;
      requestAnimationFrame(function () {
        if (e.offsetWidth > 60 && e.offsetHeight > 24 && !e.getAnimations().length)
          e.animate([{opacity: 0, scale: .9, translate: '0 10px'}, {opacity: 1, scale: 1, translate: '0 0'}], {duration: 300, easing: 'cubic-bezier(.34,1.4,.64,1)'});
      });
    });
  }).observe(R, {subtree: true, attributes: true, attributeFilter: ['hidden'], attributeOldValue: true});
  function fill() {
    var s = document.getElementById('seek'), v = document.getElementById('v');
    if (s && v && v.duration) s.style.setProperty('--p', (s.value / s.max * 100) + '%');
  }
  ['timeupdate', 'seeked', 'input', 'loadedmetadata'].forEach(function (n) { document.addEventListener(n, function () { requestAnimationFrame(fill); }, true); });
  document.addEventListener('leavepictureinpicture', function (e) {   // back from the little window
    if (!still()) e.target.animate([{opacity: 0, scale: .8}, {opacity: 1, scale: 1}], {duration: 350, easing: 'cubic-bezier(.22,1,.36,1)'});
  }, true);
})();

