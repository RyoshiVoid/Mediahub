// The privacy buttons live in the menu (the side panel on the hub) instead of floating over the page.
(function () {
  var kept = null, queued = false;
  function move() {
    queued = false;
    kept = document.querySelector('.au-quick') || kept;
    var bar = document.querySelector('body.hub:not(.settings):not(.dictpage):not(.profilepage):not(.binpage) > .hubbar');
    var home = bar && matchMedia('(min-width:900px)').matches ? bar : document.querySelector('#hubmenu .hdrawer');
    if (kept && home && kept.parentNode !== home) home.insertBefore(kept, home.querySelector(':scope > #hubmenuBtn, :scope > .hd-x'));
  }
  new MutationObserver(function () { if (!queued) { queued = true; requestAnimationFrame(move); } })
    .observe(document.documentElement, {childList: true, subtree: true});
  addEventListener('resize', move);
})();

// iOS Safari only shows :active while something listens for touches.
document.addEventListener('touchstart', function () {}, {passive: true});

// Style choice (Settings > Appearance).
(function () {
  window.HubLook = function () { try { document.documentElement.dataset.look = localStorage.getItem('hub_look') || ''; } catch (e) {} };
  addEventListener('storage', window.HubLook); window.HubLook();
})();

// Settings: what you switch to glides up, for the tabs and the small tabs inside them.
document.addEventListener('click', function (e) {
  var b = e.target.closest && e.target.closest('#tabs button, .setjump button'), R = document.documentElement;
  if (!b || R.classList.contains('nofx') || R.classList.contains('m-still')) return;
  requestAnimationFrame(function () {
    var el = document.querySelector(b.closest('.setjump') ? '.pane.on .setpart.on' : '.pane.on');
    if (el && el.animate) el.animate([{opacity: 0, translate: '0 22px'}, {opacity: 1, translate: '0 0'}], {duration: 320, easing: 'cubic-bezier(.22,1,.36,1)'});
  });
});

// Somebody else's profile opens on top of the page, to look at only.
(function () {
  // only the pages shown inside another page; the Settings window is also "embed=1" and must stay as it is
  if (/[?&]embed=1/.test(location.search) && /(profile|dictionary|bin)\.php$/.test(location.pathname)) {
    document.documentElement.classList.add('m-page');
    var base = document.createElement('base'); base.target = '_top'; document.head.appendChild(base); return;
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href*="profile.php?u="]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); e.stopPropagation();
    var box = document.createElement('dialog'); box.className = 'm-prof';
    box.innerHTML = '<button type="button" aria-label="Close">\u00d7</button><iframe title="Profile"></iframe>';
    box.querySelector('iframe').src = a.href + '&embed=1';
    box.addEventListener('click', function (ev) { if (ev.target === box || ev.target.tagName === 'BUTTON') box.close(); });
    box.addEventListener('close', function () { setTimeout(function () { box.remove(); }, 260); });
    document.body.appendChild(box); box.showModal();
  }, true);
})();

