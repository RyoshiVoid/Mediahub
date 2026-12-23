// Stops pinch-zoom and double-tap zoom on phones (Video + Manga)
(function () {
  var d = document;
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (t) { d.addEventListener(t, function (e) { e.preventDefault(); }, {passive: false}); });
  d.addEventListener('touchmove', function (e) { if (e.touches.length > 1 || (e.scale && e.scale !== 1)) e.preventDefault(); }, {passive: false});
  d.documentElement.style.touchAction = 'pan-x pan-y';
  var m = d.querySelector('meta[name=viewport]');
  if (m) m.content = 'width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover';
})();
