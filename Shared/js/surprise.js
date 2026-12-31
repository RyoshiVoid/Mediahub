/* "Surprise me": a button right after the search bar of Video and Manga. It opens a random card of the list you are looking at
   (the cards on screen: search, filters, category all count). Same size and look as the other header buttons. */
(function () {
    'use strict';
    var D = document,
        sw = D.querySelector('header .sw');
    if (!sw || D.getElementById('surprise')) return;
    var b = D.createElement('button');
    b.id = 'surprise';
    b.type = 'button';
    b.title = 'Surprise me: open a random one from the list you are looking at';
    b.setAttribute('aria-label', 'Surprise me');
    b.innerHTML = '<svg class="ic"><use href="#i-shuffle"/></svg>';
    sw.insertAdjacentElement('afterend', b);
    var last = null;
    b.addEventListener('click', function () {
        var grid = D.getElementById('grid') || D.getElementById('mgrid');
        if (!grid) return;
        var cards = [].filter.call(grid.querySelectorAll('.card:not(.sk)'), function (c) {
            return c.offsetParent !== null && !c.hidden;
        });
        if (!cards.length) {
            var t = D.getElementById('toast');
            if (t) {
                t.textContent = 'Nothing to pick from yet';
                t.hidden = false;
                setTimeout(function () {
                    t.hidden = true;
                }, 1800);
            }
            return;
        }
        var c;
        for (var i = 0; i < 4; i++) {
            c = cards[Math.floor(Math.random() * cards.length)];
            if (c !== last || cards.length < 2) break;
        } // not the same one twice in a row
        last = c;
        try {
            c.scrollIntoView({ block: 'center' });
        } catch (e) {}
        c.click();
    });
})();
