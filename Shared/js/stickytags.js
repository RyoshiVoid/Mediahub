/* The toolbar (views, sort and filter controls, collections, folder path, tag rows: everything inside #stk)
   stays full-size and fixed under the page header while the list scrolls. It never hides or compacts. */
(function () {
    'use strict';
    var D = document,
        T = D.getElementById('stk'),
        H = D.querySelector('header.glass, .mhead');
    if (!T || !H) return;
    var tick = false;
    var hh = function () {
        return H.getBoundingClientRect().height;
    };
    function place() {
        T.style.setProperty('--sth', Math.round(hh() - 1) + 'px');
    }
    function on() {
        tick = false;
        place();
        var y = scrollY;
        var stuck = y > 0 && T.getBoundingClientRect().top <= hh() + 2;
        T.classList.toggle('stuck', stuck);
    }
    addEventListener(
        'scroll',
        function () {
            if (!tick) {
                tick = true;
                requestAnimationFrame(on);
            }
        },
        { passive: true },
    );
    addEventListener('resize', function () {
        place();
        on();
    });
    place();
    on();
    window.StickyTags = {
        mode: function () {
            return 'full';
        },
        set: function () {},
    };
})();
