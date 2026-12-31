/* The player's gear panel as a short menu: Subtitles, Quality, Compression and Picture and sound open as their own page (with a back arrow), like other sites.
   Runs after app.js and pplus.js: it only MOVES the rows they built (so their buttons and sliders keep working) into the pages. */
(function () {
    'use strict';
    var ps = document.getElementById('pset');
    if (!ps) return;
    function el(tag, cls, txt) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (txt) e.textContent = txt;
        return e;
    }
    var subs = {},
        rows = {};
    function view(id) {
        ps.querySelectorAll('.pm-sub.on').forEach(function (s) {
            s.classList.remove('on');
        });
        if (id && subs[id]) {
            subs[id].classList.add('on');
            ps.setAttribute('data-view', id);
        } else ps.removeAttribute('data-view');
        ps.scrollTop = 0;
        if (id && PM.onopen[id]) PM.onopen[id]();
    }
    function addSub(id, title, nodes) {
        var d = el('div', 'pm-sub'),
            h = el('div', 'pm-head');
        d.setAttribute('data-sub', id), (b = el('button', 'pm-back', '‹'));
        b.type = 'button';
        b.setAttribute('aria-label', 'Back');
        b.onclick = function () {
            view('');
        };
        h.appendChild(b);
        h.appendChild(el('span', '', title));
        d.appendChild(h);
        nodes.forEach(function (n) {
            if (n) d.appendChild(n);
        });
        ps.appendChild(d);
        subs[id] = d;
        return d;
    }
    function addRow(id, label) {
        var r = el('button', 'psr pmr');
        r.type = 'button';
        r.id = 'pm-' + id;
        r.innerHTML = '<span></span><em></em><i aria-hidden="true">›</i>';
        r.firstChild.textContent = label;
        r.onclick = function () {
            view(id);
        };
        rows[id] = r;
        return r;
    }
    function byLabel(label) {
        var all = ps.querySelectorAll('.psr');
        for (var i = 0; i < all.length; i++) {
            var s = all[i].querySelector(':scope > span');
            if (s && s.textContent.trim() === label) return all[i];
        }
        return null;
    }

    var PM = (window.PM = {
        view: view,
        onopen: {},
        val: function (id, text) {
            if (rows[id]) rows[id].querySelector('em').textContent = text || '';
        },
    });

    // the pages
    var cc = document.getElementById('ccrow'),
        subRows = [].slice.call(ps.querySelectorAll('.ppsub'));
    function resetRow() {
        var bs = ps.querySelectorAll('.psr button');
        for (var i = 0; i < bs.length; i++) if (/^Reset/i.test(bs[i].textContent.trim())) return bs[i].closest('.psr');
        return null;
    } // its label is empty: the text is on the button
    var picRows = [resetRow(), byLabel('Brightness'), byLabel('Contrast'), byLabel('Volume boost')];
    var qual = el('div', 'psr qualbox');
    qual.id = 'qualbox';
    var anchor = ps.querySelector('.ppx') || null;
    var mains = [
        addRow('subs', 'Subtitles'),
        addRow('quality', 'Quality'),
        addRow('compress', 'Compression'),
        addRow('picture', 'Picture and sound'),
    ];
    mains.forEach(function (r) {
        ps.insertBefore(r, anchor);
    });
    addSub('subs', 'Subtitles', [cc].concat(subRows));
    addSub('quality', 'Quality', [qual]);
    addSub(
        'compress',
        'Compression',
        ['qrow', 'qinfo', 'qbtns'].map(function (i) {
            return document.getElementById(i);
        }),
    );
    addSub('picture', 'Picture and sound', picRows);
    // the reset button is the first thing on its page: that is where a wrong slider is noticed
    var rst = picRows[0];
    if (rst) {
        rst.classList.add('pm-reset');
        var b = rst.querySelector('button');
        if (b) b.textContent = 'Reset brightness, contrast and boost';
        var lab = rst.querySelector(':scope > span');
        if (lab) lab.textContent = '';
    }

    // closing the panel goes back to the first page
    new MutationObserver(function () {
        if (
            ps.hidden ||
            ps.getAttribute('aria-hidden') === 'true' ||
            (!ps.classList.contains('on') && getComputedStyle(ps).display === 'none')
        )
            view('');
    }).observe(ps, { attributes: true, attributeFilter: ['hidden', 'class', 'aria-hidden'] });
    document.addEventListener(
        'keydown',
        function (e) {
            if (e.key === 'Escape' && ps.getAttribute('data-view')) {
                view('');
                e.stopPropagation();
            }
        },
        true,
    );
    // summaries on the main page
    function refresh() {
        var on = document.querySelector('#qseg button.on');
        PM.val('compress', on ? on.textContent : '');
        var q = window.PMQ && window.PMQ.label ? window.PMQ.label() : '';
        PM.val('quality', q);
        var cs = document.getElementById('ccsel');
        PM.val('subs', cs && cs.options.length && cs.selectedIndex >= 0 ? cs.options[cs.selectedIndex].text : '');
    }
    PM.refresh = refresh;
    ps.addEventListener('click', function () {
        setTimeout(refresh, 0);
    });
    refresh();
})();
