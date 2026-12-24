// Typed headings, a send flight for comments, and a loader for videos.
(function () {
  var root = document.documentElement;
  function off() { return root.classList.contains('m-still') || root.classList.contains('nofx') || !Element.prototype.animate; }

  // typing: each plain-text page heading, once per visit to the page
  document.querySelectorAll('h1').forEach(function (h) {
    var text = h.textContent;
    if (off() || h.children.length || !text.trim() || text.length > 60 || root.dataset.mtitle === 'off') return;
    if (root.dataset.mtitle === 'fade') { h.animate([{opacity: 0, translate: '0 10px'}, {opacity: 1, translate: '0 0'}], {duration: 500, easing: 'ease-out'}); return; }
    var chars = Array.from(text), n = 0;
    h.setAttribute('aria-label', text);
    h.style.minHeight = h.offsetHeight + 'px';
    h.textContent = ''; h.classList.add('m-caret');
    var t = setInterval(function () {
      h.textContent = chars.slice(0, ++n).join('');
      if (n >= chars.length) { clearInterval(t); h.classList.remove('m-caret'); h.style.minHeight = ''; }
    }, 35);
  });

  // comments: the sent one flies from the box to its row, other new ones rise in
  var sent = null, seen = new Set(), queued = false;
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.hc-form button'); if (!b) return;
    var ta = b.closest('.hc-form').querySelector('textarea');
    if (ta && ta.value.trim()) sent = {text: ta.value.trim(), rect: ta.getBoundingClientRect(), at: Date.now()};
  }, true);
  function comments() {
    queued = false;
    var n = 0;
    document.querySelectorAll('.hc-c').forEach(function (c) {
      var p = c.querySelector('.hc-body'), text = p ? p.textContent.trim() : '';
      var meta = c.querySelector('.hc-meta'), k = (meta ? meta.textContent.slice(0, 20) : '') + '|' + text;
      var mine = sent && sent.text === text && Date.now() - sent.at < 8000;
      if (seen.has(k) && !mine) return;
      seen.add(k);
      if (off() || root.dataset.mcomment === 'off') return;
      if (mine && root.dataset.mcomment !== 'rise') {
        var r = c.getBoundingClientRect(), from = sent.rect; sent = null;
        c.animate([{opacity: .4, transform: 'translate(' + (from.left - r.left) + 'px,' + (from.top - r.top) + 'px) scale(.97)'},
          {opacity: 1, transform: 'none'}], {duration: 400, easing: 'cubic-bezier(.34,1.3,.64,1)'});
      } else c.animate([{opacity: 0, transform: 'translateY(8px)'}, {opacity: 1, transform: 'none'}],
        {duration: 250, delay: Math.min(n++, 5) * 40, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards'});
    });
  }
  new MutationObserver(function () { if (!queued) { queued = true; requestAnimationFrame(comments); } })
    .observe(root, {childList: true, subtree: true});

  // video: only a soft fade in (the player already has its own loader)
  document.addEventListener('loadeddata', function (e) {
    var v = e.target;
    if (v.tagName === 'VIDEO' && v.closest('#player') && !off()) v.animate([{opacity: 0}, {opacity: 1}], {duration: 300, easing: 'ease-out'});
  }, true);
})();

// A caret that glides to each new letter, in every text box.
(function () {
  var root = document.documentElement;
  var el = null, bar = null, mirror = null, idle = 0;
  var props = ['boxSizing','width','height','paddingTop','paddingRight','paddingBottom','paddingLeft','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth','borderStyle',
    'fontFamily','fontSize','fontWeight','fontStyle','letterSpacing','wordSpacing','lineHeight','textTransform','textIndent','textAlign','fontStretch','fontVariant','fontFeatureSettings','fontVariationSettings','fontKerning','textRendering','tabSize','wordBreak','overflowWrap'];
  function fits(t) { return t && !t.readOnly && getComputedStyle(t).direction === 'ltr' && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && /^(text|search|url|tel)$/.test(t.type))); }
  function place(glide) {
    if (!el) return;
    if (!el.isConnected) return leave();
    if (el.selectionStart !== el.selectionEnd) { bar.style.visibility = 'hidden'; return; }
    var cs = getComputedStyle(el), area = el.tagName === 'TEXTAREA';
    props.forEach(function (p) { mirror.style[p] = cs[p]; });
    mirror.style.whiteSpace = area ? 'pre-wrap' : 'pre';
    // Chrome keeps room for the search box's clear button, which moves centred words to the left
    if (el.type === 'search' && el.value && cs.textAlign === 'center' && !/Firefox/.test(navigator.userAgent)) mirror.style.paddingRight = (parseFloat(cs.paddingRight) + 22) + 'px';
    mirror.style.overflow = 'hidden';
    mirror.textContent = el.value.slice(0, el.selectionStart);
    var mark = document.createElement('span'); mark.textContent = '\u200b'; mirror.appendChild(mark);
    mirror.appendChild(document.createTextNode(el.value.slice(el.selectionStart)));   // the rest too, or centred text is measured wrong
    var r = el.getBoundingClientRect(), size = parseFloat(cs.fontSize) * 1.2;
    var z = el.offsetWidth ? r.width / el.offsetWidth : 1;   // a box inside a window that is still growing is drawn smaller
    var x = r.left + (mark.getBoundingClientRect().left - mirror.getBoundingClientRect().left - el.scrollLeft) * z;
    var y = area ? r.top + mark.offsetTop + el.clientTop - el.scrollTop + (mark.offsetHeight - size) / 2 : r.top + (r.height - size) / 2;
    var inside = x >= r.left && x <= r.right - 1 && y >= r.top - 2 && y + size <= r.bottom + 2;
    bar.style.transition = glide && root.dataset.mcaret !== 'snappy' ? 'transform ' + (root.dataset.mcaret === 'smooth' ? '160ms' : '80ms') + ' ease-out' : 'none';
    // an empty box keeps the browser's own caret: it always sits right, also next to the placeholder
    var own = !!el.value;   // centred boxes too: only the browser knows exactly where their letters are
    el.style.caretColor = own ? 'transparent' : '';
    bar.style.visibility = inside && own ? 'visible' : 'hidden';
    bar.style.height = size + 'px';
    bar.style.background = cs.color;
    bar.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    bar.style.animation = 'none'; clearTimeout(idle);   // solid while typing, blinks when resting
    idle = setTimeout(function () { if (bar) bar.style.animation = 'm-blink 1s step-end infinite'; }, 500);
  }
  function leave() {
    if (!el) return;
    el.style.caretColor = ''; el = null; clearTimeout(idle);
    bar.remove(); mirror.remove();
  }
  document.addEventListener('focusin', function (e) {
    leave();
    if (root.classList.contains('m-still') || root.classList.contains('nofx') || root.dataset.mcaret === 'off' || !fits(e.target)) return;
    el = e.target;
    bar = document.createElement('div'); mirror = document.createElement('div');
    bar.style.cssText = 'position:fixed;left:0;top:0;width:2px;border-radius:1px;pointer-events:none;z-index:99999';
    mirror.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden';
    bar.setAttribute('aria-hidden', 'true'); mirror.setAttribute('aria-hidden', 'true');
    document.body.appendChild(mirror); document.body.appendChild(bar);
    requestAnimationFrame(function () { place(false); });
  });
  document.addEventListener('focusout', leave);
  ['animationend', 'transitionend'].forEach(function (n) { document.addEventListener(n, function (e) { if (el && e.target.contains && e.target.contains(el)) place(false); }); });
  ['input', 'keyup', 'click', 'selectionchange'].forEach(function (n) {
    document.addEventListener(n, function () { if (el) requestAnimationFrame(function () { place(true); }); });
  });
  document.addEventListener('scroll', function () { place(false); }, true);
  addEventListener('resize', function () { place(false); });
})();

