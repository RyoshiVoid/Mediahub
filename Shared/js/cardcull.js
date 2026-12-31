/* Speed for long lists: cards that are far from the screen (about 1400 px) get the class "cull" and the browser skips their layout and paint
   (content-visibility:hidden keeps their height, so the scroll bar does not jump). Cards near the screen are untouched, so hover shadows,
   selection outlines and the like are never clipped. Browsers without content-visibility just ignore it. CardCull.attach(gridElement). */
(function () {
    if (!('contentVisibility' in document.documentElement.style) || !window.IntersectionObserver || !window.MutationObserver) {
        window.CardCull = { attach: function () {} };
        return;
    }
    function attach(grid, opt) {
        if (!grid || grid.__cull) return;
        grid.__cull = 1;
        opt = opt || {};
        var io = new IntersectionObserver(
            function (es) {
                for (var i = 0; i < es.length; i++) es[i].target.classList.toggle('cull', !es[i].isIntersecting);
            },
            { rootMargin: (opt.margin || 1400) + 'px 0px' },
        );
        var add = function (n) {
            if (n.nodeType === 1 && n.classList.contains('card')) io.observe(n);
        };
        Array.prototype.forEach.call(grid.children, add);
        new MutationObserver(function (ms) {
            for (var i = 0; i < ms.length; i++) {
                ms[i].addedNodes.forEach(add);
                ms[i].removedNodes.forEach(function (n) {
                    if (n.nodeType === 1) io.unobserve(n);
                });
            }
        }).observe(grid, { childList: true });
    }
    window.CardCull = { attach: attach };
})();
