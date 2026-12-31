/* Smart collections: a search you saved (words + tags + view + filters) becomes a chip you can tap. Used by Video and Manga.
   Collections.create({section: 'video'|'manga', host: element, state: () => {...}, active: () => bool, apply: st => {...}}) -> {refresh()}
   The list lives on the server (Shared/api/collections.php), so every device has the same chips. */
(function () {
    var esc = function (s) {
        return String(s).replace(/[&<>"]/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    };
    var SRC = (document.currentScript && document.currentScript.src) || '',
        API = SRC.replace(/js\/collections\.js.*$/, '') + 'api/collections.php';
    function canon(st) {
        return JSON.stringify({
            q: String(st.q || '')
                .trim()
                .toLowerCase(),
            tags: (st.tags || []).slice().sort(),
            view: st.view || '',
            status: st.status || '',
            sort: st.sort || '',
            minlen: +st.minlen || 0,
            minh: +st.minh || 0,
            cant: !!st.cant,
            path: st.path || '',
        });
    }
    var same = function (a, b) {
        return canon(a) === canon(b);
    };
    function create(cfg) {
        var items = [],
            sig = '',
            api = {};
        var post = function (body) {
            body.s = cfg.section;
            return fetch(API, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain' } })
                .then(function (r) {
                    return r.json();
                })
                .catch(function () {
                    return { error: 'Network error' };
                });
        };
        var take = function (r) {
            if (r && r.items) {
                items = r.items;
                sig = '';
                api.refresh();
            }
            return r;
        };
        function load() {
            fetch(API + '?s=' + cfg.section, { cache: 'no-store' })
                .then(function (r) {
                    return r.json();
                })
                .then(take)
                .catch(function () {});
        }
        // dialog (made once): name a new collection / manage the list
        var m = document.createElement('div');
        m.id = 'colmodal';
        m.className = 'hmodal';
        m.hidden = true;
        m.setAttribute('role', 'dialog');
        m.setAttribute('aria-modal', 'true');
        m.innerHTML =
            '<div class="mbox glass"><h3 id="colT"></h3><div id="colB"></div><p id="colErr" class="kerr"></p><div class="mrow"><button id="colOk" type="button" class="primary">Done</button></div></div>';
        document.body.appendChild(m);
        var $ = function (id) {
                return m.querySelector('#' + id);
            },
            close = function () {
                m.hidden = true;
            };
        m.addEventListener('click', function (e) {
            if (e.target === m) close();
        });
        m.addEventListener('keydown', function (e) {
            e.stopPropagation();
            if (e.key === 'Escape') close();
        });
        function describe(st) {
            var p = [];
            if (st.path) p.push('in ' + st.path);
            if (st.q) p.push('“' + st.q + '”');
            (st.tags || []).forEach(function (t) {
                p.push('#' + t);
            });
            if (st.view && st.view !== 'all' && st.view !== 'lib') p.push(st.view);
            if (st.status) p.push(st.status);
            if (st.minlen) p.push('≥ ' + Math.round(st.minlen / 60) + ' min');
            if (st.minh) p.push('≥ ' + st.minh + 'p');
            if (st.cant) p.push('can’t play here');
            return p.join(' · ') || 'everything';
        }
        function openAdd() {
            var st = cfg.state(),
                guess = st.q || (st.tags && st.tags[0]) || '';
            $('colT').textContent = 'Save this search';
            $('colErr').textContent = '';
            $('colB').innerHTML =
                '<p class="cdesc">' +
                esc(describe(st)) +
                '</p><div class="crow"><input id="colName" maxlength="30" placeholder="Name, e.g. Long 1080p anime" autocomplete="off" spellcheck="false" value="' +
                esc(guess) +
                '"><button id="colSave" type="button" class="primary">Save</button></div>';
            $('colOk').textContent = 'Cancel';
            m.hidden = false;
            var inp = $('colName');
            inp.focus();
            inp.select();
            var go = function () {
                post({ op: 'add', name: inp.value, st: st }).then(function (r) {
                    if (r.error) {
                        $('colErr').textContent = r.error;
                        return;
                    }
                    take(r);
                    close();
                });
            };
            $('colSave').onclick = go;
            inp.onkeydown = function (e) {
                if (e.key === 'Enter' && !e.isComposing) {
                    e.preventDefault();
                    go();
                }
            };
        }
        function openManage() {
            $('colT').textContent = 'Collections';
            $('colErr').textContent = '';
            $('colOk').textContent = 'Done';
            var paint = function () {
                $('colB').innerHTML = items.length
                    ? items
                          .map(function (c, i) {
                              return (
                                  '<div data-id="' +
                                  esc(c.id) +
                                  '"><div class="crow"><input class="cn" value="' +
                                  esc(c.name) +
                                  '" maxlength="30" spellcheck="false"><button class="cup" type="button" title="Move left"' +
                                  (i ? '' : ' disabled') +
                                  '>◀</button><button class="cdn" type="button" title="Move right"' +
                                  (i < items.length - 1 ? '' : ' disabled') +
                                  '>▶</button><button class="cdel" type="button" title="Delete">✕</button></div><div class="cdesc">' +
                                  esc(describe(c.st)) +
                                  '</div></div>'
                              );
                          })
                          .join('')
                    : '<p class="cdesc">No collections yet. Search for something, then tap “Save this search”.</p>';
            };
            paint();
            m.hidden = false;
            $('colB').onchange = function (e) {
                var r = e.target.closest('[data-id]');
                if (r && e.target.classList.contains('cn'))
                    post({ op: 'rename', id: r.dataset.id, name: e.target.value }).then(function (x) {
                        if (x.error) $('colErr').textContent = x.error;
                        take(x);
                        paint();
                    });
            };
            $('colB').onclick = function (e) {
                var r = e.target.closest('[data-id]'),
                    b = e.target.closest('button');
                if (!r || !b) return;
                var body = b.classList.contains('cdel')
                    ? { op: 'delete', id: r.dataset.id }
                    : b.classList.contains('cup')
                      ? { op: 'move', id: r.dataset.id, dir: -1 }
                      : b.classList.contains('cdn')
                        ? { op: 'move', id: r.dataset.id, dir: 1 }
                        : null;
                if (body)
                    post(body).then(function (x) {
                        take(x);
                        paint();
                    });
            };
        }
        $('colOk').onclick = close;
        cfg.host.addEventListener('click', function (e) {
            var b = e.target.closest('button');
            if (!b) return;
            if (b.classList.contains('add')) openAdd();
            else if (b.classList.contains('mgr')) openManage();
            else if (b.dataset.id) {
                var c = items.filter(function (x) {
                    return x.id === b.dataset.id;
                })[0];
                if (c) cfg.apply(c.st);
            }
        });
        api.refresh = function () {
            // cheap: repaints only when the list or the current search changed
            var st = cfg.state(),
                act = cfg.active(),
                s = JSON.stringify([items, st, act]);
            if (s === sig) return;
            sig = s;
            var cur = items.filter(function (c) {
                return same(c.st, st);
            })[0];
            cfg.host.hidden = !items.length && !act;
            cfg.host.innerHTML =
                '<b class="clab">Collections</b>' +
                items
                    .map(function (c) {
                        return (
                            '<button type="button" class="col' +
                            (cur === c ? ' on' : '') +
                            '" data-id="' +
                            esc(c.id) +
                            '" title="' +
                            esc(describe(c.st)) +
                            '">' +
                            esc(c.name) +
                            '</button>'
                        );
                    })
                    .join('') +
                (act && !cur ? '<button type="button" class="col add">＋ Save this search</button>' : '') +
                (items.length ? '<button type="button" class="col mgr" title="Rename, reorder, delete">⋯</button>' : '');
        };
        load();
        setInterval(function () {
            if (!document.hidden) api.refresh();
        }, 600);
        document.addEventListener('visibilitychange', function () {
            if (!document.hidden) load();
        });
        return api;
    }
    window.Collections = { create: create };
})();
