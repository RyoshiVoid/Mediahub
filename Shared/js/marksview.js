/* Bookmarks overview: every bookmark (with its note) of every video / chapter in one list. Used by Video and Manga.
   MarksView.create({title, load: async () => ({items, total}), shape: item => ({key, title, sub, thumb, port, marks: [{i, label, note}]}),
                     open: (item, mark) => ..., remove: async (item, mark) => bool}) -> {open()} */
(function () {
    var esc = function (s) {
        return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    };
    function create(cfg) {
        var m = document.getElementById('bmvmodal');
        if (!m) {
            m = document.createElement('div');
            m.id = 'bmvmodal';
            m.className = 'hmodal';
            m.hidden = true;
            m.setAttribute('role', 'dialog');
            m.setAttribute('aria-modal', 'true');
            m.innerHTML =
                '<div class="mbox glass"><div class="bmvh"><h3 id="bmvT">Bookmarks</h3><button id="bmvX" type="button" aria-label="Close">✕</button></div><input id="bmvQ" class="bmvs" type="search" placeholder="Search notes and names" autocomplete="off" spellcheck="false"><p id="bmvS" class="bmvsum"></p><div id="bmvlist"></div></div>';
            document.body.appendChild(m);
        }
        var $ = function (id) {
                return m.querySelector('#' + id);
            },
            data = [],
            api = {},
            pend = null;
        var close = function () {
            m.hidden = true;
        };
        $('bmvX').onclick = close;
        m.addEventListener('click', function (e) {
            if (e.target === m) close();
        });
        m.addEventListener('keydown', function (e) {
            e.stopPropagation();
            if (e.key === 'Escape') close();
        });
        function paint() {
            var f = $('bmvQ').value.trim().toLowerCase(),
                n = 0,
                html = '';
            data.forEach(function (it, ii) {
                var sh = cfg.shape(it),
                    ms = sh.marks.filter(function (x) {
                        return !f || (sh.title + ' ' + (sh.sub || '') + ' ' + x.note + ' ' + x.label).toLowerCase().indexOf(f) >= 0;
                    });
                if (!ms.length) return;
                n += ms.length;
                html +=
                    '<div class="bmvi' +
                    (sh.port ? ' port' : '') +
                    '" data-ii="' +
                    ii +
                    '"><div class="bmvt">' +
                    (sh.thumb ? '<img loading="lazy" alt="" src="' + esc(sh.thumb) + '">' : '') +
                    '</div><div class="bmvb"><div class="bmvn">' +
                    esc(sh.title) +
                    '</div>' +
                    (sh.sub ? '<div class="bmvd">' + esc(sh.sub) + '</div>' : '') +
                    ms
                        .map(function (x) {
                            return (
                                '<div class="bmvr" role="button" tabindex="0" data-i="' +
                                esc(x.i) +
                                '"><b>' +
                                esc(x.label) +
                                '</b><span' +
                                (x.note ? '' : ' class="none"') +
                                '>' +
                                esc(x.note || 'no note') +
                                '</span><i title="Delete this bookmark" data-del="1">✕</i></div>'
                            );
                        })
                        .join('') +
                    '</div></div>';
            });
            $('bmvS').textContent = data.length
                ? f
                    ? n + ' match' + (n === 1 ? '' : 'es')
                    : n +
                      ' bookmark' +
                      (n === 1 ? '' : 's') +
                      ' in ' +
                      data.length +
                      (data.length === 1 ? ' item' : ' items') +
                      ' · newest first'
                : '';
            $('bmvlist').innerHTML =
                html || '<div class="bmvempty">' + (data.length ? 'Nothing matches.' : esc(cfg.empty || 'No bookmarks yet.')) + '</div>';
        }
        $('bmvQ').oninput = paint;
        function act(row) {
            var it = data[+row.closest('.bmvi').dataset.ii],
                mk = cfg.shape(it).marks.filter(function (x) {
                    return x.i === row.dataset.i;
                })[0];
            return [it, mk];
        }
        $('bmvlist').onclick = function (e) {
            var row = e.target.closest('.bmvr');
            if (!row) return;
            var a = act(row);
            if (e.target.closest('[data-del]')) {
                var d = e.target.closest('[data-del]');
                e.stopPropagation();
                if (!d.classList.contains('sure')) {
                    d.classList.add('sure');
                    d.textContent = 'Delete?';
                    clearTimeout(pend);
                    pend = setTimeout(function () {
                        d.classList.remove('sure');
                        d.textContent = '✕';
                    }, 3000);
                    return;
                }
                cfg.remove(a[0], a[1]).then(function (ok) {
                    if (ok) {
                        api.open(true);
                    }
                });
                return;
            }
            close();
            cfg.open(a[0], a[1]);
        };
        $('bmvlist').onkeydown = function (e) {
            if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('bmvr')) {
                e.preventDefault();
                e.target.click();
            }
        };
        api.open = function (keep) {
            $('bmvT').textContent = cfg.title || 'Bookmarks';
            if (!keep) {
                $('bmvQ').value = '';
            }
            m.hidden = false;
            if (!keep) $('bmvlist').innerHTML = '<div class="bmvempty">Loading…</div>';
            return cfg
                .load()
                .then(function (r) {
                    data = (r && r.items) || [];
                    paint();
                    if (!keep) $('bmvQ').focus();
                })
                .catch(function () {
                    $('bmvlist').innerHTML = '<div class="bmvempty">Could not load the bookmarks.</div>';
                });
        };
        return api;
    }
    window.MarksView = { create: create };
})();
