/* Hover border gradient: see Shared/css/hbg.css (the two element lists must match).
   Puts <hbg-glow><hbg-ring><hbg-base><hbg-spin> inside an element: at once for the IDLE ones (a few toolbar buttons, the switcher, sort / filter
   controls; a MutationObserver re-adds it when the app redraws them), the first time you point at / focus any other one (nothing for hundreds of cards).
   Custom element names, so no existing rule like ".th span" can touch them; they hold no text. */
(function () {
    'use strict';
    var HOVER = [
            '#surprise',
            '#tags button',
            '#facets button',
            '#views button',
            '#mviews button',
            '#fstat button',
            '#mfstat button',
            '#cols button',
            '#cols a',
            '#sug button',
            '#msug button',
            '.chips button',
            'a.chip',
            '.hubsw a',
            '.vflt',
            '.vsort',
            '.roundbtn',
            'header.glass>a',
            'header.glass>button',
            'header.glass .hright button',
            '.mhead>button',
            '.mbox button',
            '.world',
        ].join(','),
        IDLE =
            '#tags button.on:not(.kmgr),#facets button.on,#views button.on,#mviews button.on,#fstat button.on,#mfstat button.on,#cols button.on,#cols a.on,.chips button.on,.hubsw a.on,.hubsw a[aria-current=page]',
        ALL = HOVER + ',.sw,' + IDLE, // (cards: the sliding highlight of fx.js carries the ring now)
        HTML = '<hbg-glow aria-hidden="true"></hbg-glow><hbg-ring aria-hidden="true"><hbg-base></hbg-base><hbg-spin></hbg-spin></hbg-ring>';
    var has = function (el) {
        return el.querySelector(':scope>hbg-ring');
    };
    var offNow = function () {
        var c = document.documentElement.classList;
        return c.contains('an-ring-off') || c.contains('nofx');
    }; // Settings > Animations > Control rings (master switch included)
    function attach(el, idle) {
        if (!el || el.nodeType !== 1 || has(el) || offNow()) return;
        try {
            if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
        } catch (e) {} // (a fixed / absolute button keeps its own position)
        el.insertAdjacentHTML('afterbegin', HTML);
    }
    function host(el) {
        return el;
    }
    function ensure(e) {
        var t = e.target;
        if (!t || !t.closest) return;
        var el = t.closest(ALL);
        if (!el) return;
        attach(host(el), el.matches(IDLE));
    }
    function scan(root) {
        if (!root || root.nodeType !== 1) return;
        if (root.matches && root.matches(IDLE)) attach(root, true);
        var l = root.querySelectorAll ? root.querySelectorAll(IDLE) : [];
        for (var i = 0; i < l.length; i++) attach(l[i], true);
    }
    document.addEventListener('pointerover', ensure, { passive: true });
    document.addEventListener('focusin', ensure);
    document.addEventListener('pointerdown', ensure, { passive: true });
    var queued = false,
        pend = [];
    function flush() {
        queued = false;
        var recs = pend;
        pend = [];
        for (var i = 0; i < recs.length; i++) {
            var r = recs[i],
                t = r.target.nodeType === 1 ? r.target : r.target.parentElement;
            if (t && t.closest) {
                var h = t.closest(IDLE);
                if (h) attach(h, true);
            } // the app rewrote the inside of an idle control
            for (var j = 0; j < r.addedNodes.length; j++) scan(r.addedNodes[j]);
        }
    }
    var wasOff = false;
    new MutationObserver(function () {
        // switched off: take the rings out of the page; switched on again: put the active ones back
        var o = offNow();
        if (o === wasOff) return;
        wasOff = o;
        if (o)
            document.querySelectorAll('hbg-glow,hbg-ring').forEach(function (n) {
                n.remove();
            });
        else scan(document.body);
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    function start() {
        wasOff = offNow();
        scan(document.body);
        new MutationObserver(function (recs) {
            for (var i = 0; i < recs.length; i++) {
                if (recs[i].type === 'attributes') {
                    if (recs[i].target.matches && recs[i].target.matches(IDLE)) attach(recs[i].target, true);
                    continue;
                }
                var a = recs[i].addedNodes;
                if (a.length === 1 && /^HBG-/.test(a[0].nodeName || '')) continue;
                pend.push(recs[i]);
            }
            if (pend.length && !queued) {
                queued = true;
                requestAnimationFrame(flush);
            }
        }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
