/* The toolbar (views, sort and filter controls, collections, folder path, tag rows: everything inside #stk) follows you down a long list like the header.
   It slides away while you scroll DOWN. It used to come back after only 8 px of scrolling UP, so every little finger slip or bounce popped a big bar over the list.
   Now it comes back only when you really scroll up, and then as a SLIM one-row bar with a small arrow to open the rest.
   Every change of its height (slim <-> full, the arrow, reaching the top of the page) glides instead of jumping: morph() below.
   Settings > Appearance > Panels & menus, "Toolbar while scrolling":  compact (default) | full | top (it stays where it is, no following).
   The old "Sticky toolbar" switch in Look still works: when it is off, the toolbar never follows. It never hides in Edit or Select mode. */
(function () {
  'use strict';
  var D = document, T = D.getElementById('stk'), H = D.querySelector('header.glass, .mhead'); if (!T || !H) return;
  var R = D.documentElement, last = scrollY, prev = scrollY, hidden = false, tick = false, mini = false, upRun = 0, downRun = 0, upT = 0, upStart = 0;
  var REVEAL = 150, FLICK_PX = 60, FLICK_SPEED = 1.4, HIDE = 16;   // px up before it returns / px and px-per-ms of a quick flick up / px down before it leaves
  var hh = function () { return H.getBoundingClientRect().height; };
  function mode() { try { var m = localStorage.getItem('hub_tagbar'); if (m === 'full' || m === 'top' || m === 'compact') return m; } catch (e) {} return R.classList.contains('sticky-tags-off') ? 'top' : 'compact'; }
  function place() { T.style.setProperty('--sth', Math.round(hh() - 1) + 'px'); }
  function setHidden(h) { if (h === hidden) return; hidden = h; T.classList.toggle('tg-hide', h); if (h) open(false); }
  /* morph(fn): fn changes classes; the toolbar's height then glides from the old value to the new one (the list below moves with it) instead of jumping.
     Not while it is slid away (nobody sees it then) and not with animations off. */
  var morphT = 0;
  function morph(fn) {
    if (hidden || R.classList.contains('nofx') || R.classList.contains('an-ui-off')) { fn(); return; }
    var h0 = T.offsetHeight; fn(); var h1 = T.offsetHeight; if (h0 === h1) return;
    var st = T.style; clearTimeout(morphT);
    st.transition = 'none'; st.maxHeight = 'none'; st.overflow = 'hidden'; st.height = h0 + 'px'; void T.offsetHeight;
    st.transition = 'height .34s cubic-bezier(.2,.8,.2,1),transform .26s cubic-bezier(.2,.8,.2,1),box-shadow .2s,background-color .25s,border-radius .25s'; st.height = h1 + 'px';
    morphT = setTimeout(function () { st.transition = st.maxHeight = st.overflow = st.height = ''; }, 380);
  }
  function open(o) { morph(function () { T.classList.toggle('tg-open', !!o); }); if (more) { more.setAttribute('aria-expanded', o ? 'true' : 'false'); more.title = o ? 'Show less' : 'Show everything'; } }
  var more = null;
  function setMini(m) {
    if (m === mini) return; mini = m;
    if (m && !more) { more = D.createElement('button'); more.type = 'button'; more.className = 'tg-more'; more.setAttribute('aria-label', 'Show all filters'); more.textContent = '\u2304'; more.onclick = function (e) { e.stopPropagation(); open(!T.classList.contains('tg-open')); }; T.appendChild(more); }
    morph(function () { T.classList.toggle('tg-mini', m); if (!m) T.classList.remove('tg-open'); });
    if (!m && more) { more.setAttribute('aria-expanded', 'false'); more.title = 'Show everything'; }
  }
  function on() {
    tick = false; var y = scrollY, d = y - prev, now = performance.now(); prev = y; place();
    var stuck = y > 0 && T.getBoundingClientRect().top <= hh() + 2; T.classList.toggle('stuck', stuck);
    if (R.classList.contains('sticky-tags-off') || D.body.classList.contains('lock') || D.body.classList.contains('reading') || D.body.classList.contains('selecting') || D.body.classList.contains('tedit') || T.contains(D.activeElement) && /INPUT|SELECT|TEXTAREA/.test(D.activeElement.tagName)) { setMini(false); setHidden(false); last = y; return; }
    var m = mode();
    if (m === 'top' || !stuck || y < 80) { setMini(false); setHidden(false); upRun = downRun = 0; last = y; return; }   // at the top, or not following: stay where it is
    if (d > 0) { upRun = 0; downRun += d; if (downRun > HIDE) setHidden(true); }                                                  // scrolling down: away it goes
    else if (d < 0) {
      if (upRun === 0) { upT = now; upStart = y - d; } downRun = 0; upRun += -d;
      var speed = (upStart - y) / Math.max(16, now - upT);                                                                          // px per ms since this upward run began
      if (upRun >= REVEAL || (upRun >= FLICK_PX && speed >= FLICK_SPEED)) { setMini(m === 'compact'); setHidden(false); }          // a real scroll up, or a quick flick: it may come back (slim first, while it is still away, then it slides in)
    }
    last = y;
  }
  addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(on); } }, {passive: true});
  addEventListener('resize', place); place();
  /* touching the toolbar keeps it visible */
  T.addEventListener('pointerdown', function () { downRun = 0; setHidden(false); }, true);
  window.addEventListener('storage', function (e) { if (e.key === 'hub_tagbar') { setMini(false); setHidden(false); } });
  window.StickyTags = { mode: mode, set: function (m) { try { localStorage.setItem('hub_tagbar', m); } catch (e) {} setMini(false); setHidden(false); } };
})();
