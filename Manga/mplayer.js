/* The chapter page as a player: a small card with Chapters and comments beside it. Built over what script.js draws in #sinfo. */
(function () {
    'use strict';
    const info = document.getElementById('sinfo'),
        lay = document.getElementById('mlay');
    const make = (tag, props) => Object.assign(document.createElement(tag), props);
    const reading = () => !document.getElementById('reader').hidden;
    const hash = () => new URLSearchParams(location.hash.slice(1));
    const x = make('button', { type: 'button', className: 'mpx', textContent: '✕', title: 'Close (Esc)' });
    x.onclick = () => {
        const h = hash();
        let b = h.get('b') || '';
        if (!h.get('g') && !h.get('v')) b = b.split('/').slice(0, -1).join('/');
        location.hash = '#b=' + encodeURIComponent(b);
    };
    lay.prepend(x);
    const goBack = () => {
        if (history.length > 1) history.back();
        else x.click();
    };
    lay.prepend(make('button', { type: 'button', className: 'mpx mpback', textContent: '←', title: 'Back', onclick: goBack }));
    // the same Back button in the reader, next to its close button
    const rc = document.getElementById('rclose');
    const rb = make('button', { type: 'button', id: 'rback', className: rc.className, textContent: '←', title: 'Back' });
    rb.setAttribute('aria-label', 'Back');
    rb.onclick = () => {
        if (history.length > 1) history.back();
        else rc.click();
    };
    rc.after(rb);
    // a click on the see-through space around the card closes the chapter
    lay.addEventListener('click', (e) => {
        if (!document.body.classList.contains('mplay')) return;
        if (e.target === lay || e.target.matches('#mside, #mcom')) x.click();
    });
    const side = document.getElementById('mside'),
        com = document.getElementById('mcom');
    function build() {
        const on = !!(info.querySelector('.si-c') && !info.hidden);
        document.body.classList.toggle('mplay', on);
        // comments sit under Chapters on a chapter card, under the grid everywhere else
        if (on && com.parentNode !== side) side.append(com);
        else if (!on && com.parentNode === side) document.getElementById('mgrid').after(com);
    }
    info.addEventListener('click', (e) => {
        if (e.target.closest('.si-c')) {
            const b = document.getElementById('gread');
            if (b) b.click();
        }
    });
    new MutationObserver(build).observe(info, { childList: true, attributes: true, attributeFilter: ['hidden'] });
    window.addEventListener('hashchange', build);
    window.addEventListener('keydown', (e) => {
        if (
            e.key === 'Escape' &&
            document.body.classList.contains('mplay') &&
            !reading() &&
            !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
        )
            x.click();
    });
    build();
})();
