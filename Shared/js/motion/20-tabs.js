// Tabs: one pill slides from the old tab to the new one (also across a page change).
(function () {
  var SEL = '.hubsw,#views,#mviews,.settabs', root = document.documentElement, queued = false;
  function place(nav) {
    var on = nav.querySelector(':scope > .on, :scope > [aria-current=page]');
    var pill = nav.querySelector(':scope > .m-pill');
    if (getComputedStyle(nav).position === 'static') { nav.style.position = 'relative'; nav.style.top = '0'; }
    if (!nav.classList.contains('m-tabs')) nav.classList.add('m-tabs');   // re-adding would wake the observer every frame
    if (!on || !on.offsetWidth) { if (pill) pill.remove(); return; }
    var box = [on.offsetLeft, on.offsetTop, on.offsetWidth, on.offsetHeight].join(',');
    var store = 'mpill:' + (nav.id || nav.className.split(' ')[0]);
    function set(v) { var a = v.split(','); pill.style.transform = 'translate(' + a[0] + 'px,' + a[1] + 'px)'; pill.style.width = a[2] + 'px'; pill.style.height = a[3] + 'px'; }
    if (!pill) {
      pill = document.createElement('span'); pill.className = 'm-pill'; pill.setAttribute('aria-hidden', 'true');
      nav.appendChild(pill);
      var last = null; try { last = sessionStorage.getItem(store); } catch (e) {}
      set(last || box); pill.offsetWidth;
      if (!root.classList.contains('m-still') && !root.classList.contains('nofx')) pill.classList.add('go');
    }
    if (pill.dataset.box !== box) { pill.dataset.box = box; set(box); try { sessionStorage.setItem(store, box); } catch (e) {} }
  }
  function all() { queued = false; document.querySelectorAll(SEL).forEach(place); }
  function later() { if (!queued) { queued = true; requestAnimationFrame(all); } }
  new MutationObserver(later).observe(root, {childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-current', 'hidden']});
  addEventListener('resize', later); addEventListener('load', later); later();
})();

