  /* the island (notifications, volume, brightness, speed): Shared/js/island.js + island.css, loaded on every page that has the hub script */
  (function () {
    var v = (((SCR && SCR.src) || '').match(/[?&]v=([^&]+)/) || [])[1] || '', q = v ? '?v=' + v : '';
    var l = D.createElement('link'); l.rel = 'stylesheet'; l.href = BP + 'Shared/css/island.css' + q; D.head.appendChild(l);
    var j = D.createElement('script'); j.src = BP + 'Shared/js/island.js' + q; j.async = false; D.head.appendChild(j);
  })();

  /* which way the page slides (the CSS is at the end of hub.css): Hub = 0, Video = 1, Manga = 2; any other page (settings, bin) just switches */
  (function () {
    var base = BP.toLowerCase();
    function idx(u) {
      var p; try { p = new URL(u, location.href).pathname.toLowerCase(); } catch (e) { return -1; }
      if (p.indexOf(base + 'video/') === 0 || p === base + 'video') return 1;
      if (p.indexOf(base + 'manga/') === 0 || p === base + 'manga') return 2;
      if (p === base || p === base + 'index.php') return 0;
      return -1;
    }
    function dir(from, to) {
      var f = from && idx(from.url), t = to && idx(to.url);
      return (f === null || t === null || f < 0 || t < 0 || f === t) ? '' : (t > f ? 'hub-right' : 'hub-left');
    }
    function tag(e, a) {
      var vt = e.viewTransition; if (!vt) return;
      var d = a && dir(a.from, a.entry);
      if (!d || !vt.types || !vt.types.add) { try { vt.skipTransition(); } catch (x) {} return; }
      vt.types.add(d);
    }
    addEventListener('pageswap', function (e) { tag(e, e.activation); });
    addEventListener('pagereveal', function (e) { tag(e, window.navigation && navigation.activation); });
  })();
})();
