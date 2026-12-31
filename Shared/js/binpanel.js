/* The recycle bin UI - one code path, two places:
   - a panel that slides in over Video / Manga (you never leave the page): any [data-binsection] button opens it
   - the full page bin.php: BinPanel.mount(element)
   Shared/bin.php does the work. After a restore it fires  window 'bin:changed'  {section, paths} so the section can reload.
   window.BinPanel = {open(section), close(), mount(el, opts), refresh(), counts()} */
(function () {
    'use strict';
    var D = document,
        H = D.documentElement;
    var BASE =
        (window.Hub && window.Hub.base) ||
        (function () {
            // the folder that holds index.php, so the API is found from Video/ and Manga/ too
            var s = D.currentScript && D.currentScript.src;
            try {
                return new URL(s.replace(/Shared\/js\/binpanel\.js.*$/i, ''), location.href).pathname;
            } catch (e) {
                return '/';
            }
        })();
    var API = BASE + 'Shared/bin.php',
        PAGE = BASE + 'bin.php',
        CHUNK = 150;
    var counts = {},
        tabsCache = [];

    /* ---------- helpers ---------- */
    function el(tag, a, kids) {
        var e = D.createElement(tag);
        for (var k in a || {}) {
            if (a[k] == null || a[k] === false) continue;
            if (k === 'class') e.className = a[k];
            else if (k === 'html') e.innerHTML = a[k];
            else if (k.slice(0, 2) === 'on') e[k] = a[k];
            else e.setAttribute(k, a[k] === true ? '' : a[k]);
        }
        [].concat(kids || []).forEach(function (c) {
            if (c != null) e.appendChild(typeof c === 'string' ? D.createTextNode(c) : c);
        });
        return e;
    }
    var ico = function (n) {
        return '<svg class="ic" aria-hidden="true"><use href="#i-' + n + '"/></svg>';
    };
    var gb = function (b) {
        return !b
            ? ''
            : b >= 1e12
              ? (b / 1e12).toFixed(2) + ' TB'
              : b >= 1e9
                ? (b / 1e9).toFixed(1) + ' GB'
                : b >= 1e6
                  ? Math.round(b / 1e6) + ' MB'
                  : b >= 1e3
                    ? Math.round(b / 1e3) + ' KB'
                    : b + ' B';
    };
    var when = function (t) {
        return new Date(t * 1000).toLocaleString(undefined, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };
    var plural = function (n, w) {
        return n + ' ' + w + (n === 1 ? '' : 's');
    };
    var KIND = {
        folder: ['layers', 'Folder'],
        archive: ['database', 'Chapter archive'],
        video: ['film', 'Video'],
        sub: ['copy', 'Subtitle'],
        file: ['hard-drive', 'File'],
    };

    function toast(m, long) {
        if (window.VIsland) {
            VIsland.notify(m, { long: !!long });
            return;
        }
        var t = D.getElementById('toast');
        if (!t) {
            t = el('div', { id: 'toast', class: 'toast', role: 'status', 'aria-live': 'polite' });
            D.body.appendChild(t);
        }
        t.textContent = m;
        t.hidden = false;
        clearTimeout(toast.t);
        toast.t = setTimeout(
            function () {
                t.hidden = true;
            },
            long ? 6000 : 2800,
        );
    }
    function getJSON(u, opt) {
        return fetch(u, opt || { cache: 'no-store' }).then(function (r) {
            return r.json();
        });
    }
    function paintBadges() {
        D.querySelectorAll('[data-binsection] .bcount').forEach(function (b) {
            var k = b.closest('[data-binsection]').dataset.binsection,
                n = counts[k] || 0;
            if (k === 'manga') n += counts.trash || 0; // the "Older" manga bin belongs to Manga too
            b.textContent = n > 99 ? '99+' : n;
            b.classList.toggle('on', n > 0);
        });
    }

    /* ---------- the ask-first dialog (erase / empty) ---------- */
    var dlg = null;
    function confirmBox(o) {
        return new Promise(function (res) {
            if (!dlg) {
                dlg = el(
                    'div',
                    { class: 'hmodal bconfirm', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'bcT', hidden: true },
                    [
                        el('div', { class: 'mbox' }, [
                            el('h3', { id: 'bcT' }),
                            el('p', { class: 'bcname' }),
                            el('p', { class: 'hint bctext' }),
                            el('div', { class: 'mrow' }, [
                                el('button', { type: 'button', class: 'bcno' }, 'Cancel'),
                                el('button', { type: 'button', class: 'primary danger bcyes' }),
                            ]),
                        ]),
                    ],
                );
                D.body.appendChild(dlg);
            }
            dlg.querySelector('h3').textContent = o.title;
            dlg.querySelector('.bcname').textContent = o.name || '';
            dlg.querySelector('.bctext').textContent = o.text || '';
            var y = dlg.querySelector('.bcyes'),
                n = dlg.querySelector('.bcno'),
                back = D.activeElement;
            y.textContent = o.yes;
            var end = function (v) {
                dlg.hidden = true;
                D.removeEventListener('keydown', key, true);
                y.onclick = n.onclick = dlg.onclick = null;
                if (back && back.focus) back.focus();
                res(v);
            };
            var key = function (e) {
                if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    end(false);
                }
            };
            y.onclick = function () {
                end(true);
            };
            n.onclick = function () {
                end(false);
            };
            dlg.onclick = function (e) {
                if (e.target === dlg) end(false);
            };
            D.addEventListener('keydown', key, true);
            dlg.hidden = false;
            setTimeout(function () {
                n.focus();
            }, 30);
        });
    }

    /* ---------- one bin view (the panel and the page each own one) ---------- */
    function View(root, opt) {
        var st = { sec: opt.section || 'videos', path: '', items: [], busy: false, sel: new Set(), shown: CHUNK, loadTok: 0 };
        var tabsEl = el('div', { class: 'bin-tabs', role: 'tablist', 'aria-label': 'Bins' });
        var crumbs = el('nav', { class: 'bin-crumbs', 'aria-label': 'Folder' });
        var q = el('input', {
            type: 'search',
            placeholder: 'Filter by name…',
            autocomplete: 'off',
            spellcheck: 'false',
            'aria-label': 'Filter by name',
        });
        var all = el('input', { type: 'checkbox', 'aria-label': 'Select everything shown' });
        var selbar = el('div', { class: 'bin-selbar', hidden: true });
        var list = el('div', { class: 'bin-list', 'aria-live': 'polite' });
        var note = el('p', { class: 'bin-note' });
        var emptyBtn = el('button', { type: 'button', class: 'btn small danger' }, 'Empty');
        var tools = el('div', { class: 'bin-tools' }, [
            el('label', { class: 'bin-all', title: 'Select everything shown' }, [all]),
            crumbs,
            el('label', { class: 'bin-search' }, [el('span', { html: ico('search') }), q]),
        ]);
        root.classList.add('binview');
        [tabsEl, tools, selbar, list, note, el('div', { class: 'bin-foot' }, [opt.foot || null, emptyBtn])].forEach(function (x) {
            root.appendChild(x);
        });

        function tabOf(k) {
            for (var i = 0; i < tabsCache.length; i++) if (tabsCache[i].key === k) return tabsCache[i];
            return { key: k, label: 'Recycle bin', icon: 'trash-2' };
        }
        function visible() {
            var t = q.value.trim().toLowerCase();
            return t
                ? st.items.filter(function (i) {
                      return (i.name + ' ' + (i.from || '')).toLowerCase().indexOf(t) >= 0;
                  })
                : st.items;
        }
        function describe(it) {
            var b = [];
            if (it.kind === 'folder' && it.legacy) b.push('Deleted by an older version' + (it.kids ? ' · ' + plural(it.kids, 'item') : ''));
            else if (it.kind === 'folder') b.push(it.kids ? plural(it.kids, 'item') : 'Empty folder');
            else if (it.size) b.push(gb(it.size));
            if (it.subs) b.push(plural(it.subs, 'subtitle'));
            if (it.del) b.push('deleted ' + when(it.del));
            return b.join(' · ') || KIND[it.kind][1];
        }
        function row(it, i) {
            var k = KIND[it.kind] || KIND.file,
                browse = it.kind === 'folder' && (it.legacy || st.path);
            var chk = el('input', { type: 'checkbox', 'aria-label': 'Select ' + it.name, checked: st.sel.has(it.key) || null });
            chk.onchange = function () {
                chk.checked ? st.sel.add(it.key) : st.sel.delete(it.key);
                paintSel();
                r.classList.toggle('pick', chk.checked);
            };
            var meta = el('span', { class: 'bmeta' }, [el('b', { title: it.name }, it.name), el('small', {}, describe(it))]);
            if (it.from !== undefined && st.path === '')
                meta.appendChild(
                    el('small', { class: 'bfrom', title: 'Goes back to: ' + (it.from || 'the top of the library') }, [
                        el('span', { html: ico('arrow-left') }),
                        (it.from || 'top of the library') + (it.bin && it.bin !== it.name ? ' · kept here as “' + it.bin + '”' : ''),
                    ]),
                );
            var main = el(
                browse ? 'button' : 'div',
                {
                    type: browse ? 'button' : null,
                    class: 'brow-main',
                    title: browse ? 'Open this folder' : null,
                    onclick: browse
                        ? function () {
                              go(st.sec, it.key);
                          }
                        : null,
                },
                [el('span', { class: 'bic ' + it.kind, html: ico(k[0]) }), meta],
            );
            if (browse) main.appendChild(el('span', { class: 'bgo', html: ico('chevron-right') }));
            var r = el(
                'div',
                { class: 'brow' + (st.sel.has(it.key) ? ' pick' : ''), 'data-k': it.key, style: i < 16 ? '--i:' + i : null },
                [
                    el('label', { class: 'bchk' }, [chk]),
                    main,
                    el('span', { class: 'bact' }, [
                        el(
                            'button',
                            {
                                type: 'button',
                                class: 'btn small',
                                title: 'Put it back where it came from',
                                onclick: function () {
                                    act('restore', [it.key], [r]);
                                },
                            },
                            [el('span', { html: ico('rotate-ccw') }), 'Restore'],
                        ),
                        el(
                            'button',
                            {
                                type: 'button',
                                class: 'btn small danger',
                                title: 'Erase it from the disk',
                                onclick: function () {
                                    erase([it]);
                                },
                            },
                            'Erase',
                        ),
                    ]),
                ],
            );
            return r;
        }
        function paintSel() {
            var vis = visible(),
                n = 0;
            vis.forEach(function (i) {
                if (st.sel.has(i.key)) n++;
            });
            all.checked = !!vis.length && n === vis.length;
            all.indeterminate = n > 0 && n < vis.length;
            all.disabled = !vis.length;
            selbar.hidden = !st.sel.size;
            selbar.innerHTML = '';
            if (!st.sel.size) return;
            selbar.appendChild(el('b', {}, plural(st.sel.size, 'item') + ' selected'));
            selbar.appendChild(el('span', { class: 'grow' }));
            selbar.appendChild(
                el(
                    'button',
                    {
                        type: 'button',
                        class: 'btn small',
                        onclick: function () {
                            act('restore', [].concat(Array.from(st.sel)));
                        },
                    },
                    [el('span', { html: ico('rotate-ccw') }), 'Restore'],
                ),
            );
            selbar.appendChild(
                el(
                    'button',
                    {
                        type: 'button',
                        class: 'btn small danger',
                        onclick: function () {
                            erase(
                                st.items.filter(function (i) {
                                    return st.sel.has(i.key);
                                }),
                            );
                        },
                    },
                    'Erase',
                ),
            );
            selbar.appendChild(
                el(
                    'button',
                    {
                        type: 'button',
                        class: 'btn small',
                        onclick: function () {
                            st.sel.clear();
                            paint();
                        },
                    },
                    'Clear',
                ),
            );
        }
        function paint() {
            tabsEl.innerHTML = '';
            tabsCache.forEach(function (t) {
                var n = counts[t.key] || 0;
                if (!n && t.key !== st.sec && t.key === 'trash') return; // the "Older" bin only shows when it holds something
                tabsEl.appendChild(
                    el(
                        'button',
                        {
                            type: 'button',
                            role: 'tab',
                            'aria-selected': String(t.key === st.sec),
                            class: t.key === st.sec ? 'on' : '',
                            onclick: function () {
                                go(t.key, '');
                            },
                        },
                        [el('span', { class: 'bi', html: ico(t.icon) }), el('span', {}, t.label), el('b', {}, String(n))],
                    ),
                );
            });
            var me = tabOf(st.sec),
                parts = st.path ? st.path.split('/') : [],
                acc = '';
            crumbs.innerHTML = '';
            var push = function (label, to, on, icon) {
                crumbs.appendChild(
                    el(
                        'button',
                        {
                            type: 'button',
                            class: 'crumb' + (on ? ' on' : ''),
                            'aria-current': on ? 'location' : null,
                            onclick: function () {
                                go(st.sec, to);
                            },
                        },
                        [icon ? el('span', { class: 'bi', html: ico(icon) }) : null, el('span', {}, label)],
                    ),
                );
            };
            push(me.label, '', !parts.length, me.icon);
            parts.forEach(function (p, i) {
                crumbs.appendChild(el('span', { class: 'csep', html: ico('chevron-right') }));
                acc = acc ? acc + '/' + p : p;
                push(p, acc, i === parts.length - 1);
            });

            var vis = visible(),
                total = 0;
            for (var k in counts) total += counts[k] || 0;
            list.innerHTML = '';
            if (!st.items.length) {
                list.appendChild(
                    el('div', { class: 'bin-empty' }, [
                        el('span', { class: 'bin-empty-i', html: ico('trash-2') }),
                        el(
                            'b',
                            {},
                            st.path ? 'This folder is empty' : total ? 'Nothing deleted in ' + me.label : 'The recycle bin is empty',
                        ),
                        el(
                            'small',
                            {},
                            st.path
                                ? 'Go back up with the path above.'
                                : 'What you delete in Video or Manga is moved here, never erased right away.',
                        ),
                    ]),
                );
            } else if (!vis.length) {
                list.appendChild(
                    el('div', { class: 'bin-empty' }, [
                        el('span', { class: 'bin-empty-i', html: ico('search') }),
                        el('b', {}, 'Nothing here matches “' + q.value.trim() + '”'),
                    ]),
                );
            } else {
                vis.slice(0, st.shown).forEach(function (it, i) {
                    list.appendChild(row(it, i));
                });
                if (vis.length > st.shown)
                    list.appendChild(
                        el(
                            'button',
                            {
                                type: 'button',
                                class: 'btn small bin-more',
                                onclick: function () {
                                    st.shown += CHUNK * 2;
                                    paint();
                                },
                            },
                            'Show ' + Math.min(CHUNK * 2, vis.length - st.shown) + ' more of ' + vis.length,
                        ),
                    );
            }
            emptyBtn.hidden = !st.items.length;
            emptyBtn.textContent = st.path ? 'Empty this folder' : 'Empty ' + me.label + ' bin';
            note.textContent =
                st.items.length && !st.path
                    ? 'Restore puts an item back where it came from, with its tags and favourite. A name that is taken by now gets “(2)”.'
                    : '';
            paintSel();
            paintBadges();
        }
        function go(s, p) {
            st.sec = s;
            st.path = p || '';
            st.sel.clear();
            st.shown = CHUNK;
            q.value = '';
            return load();
        }
        function load(quiet) {
            var tok = ++st.loadTok;
            if (!quiet) list.innerHTML = '<div class="bin-empty"><span class="bin-spin"></span><b>Loading…</b></div>';
            return getJSON(API + '?a=list&section=' + encodeURIComponent(st.sec) + '&path=' + encodeURIComponent(st.path))
                .then(function (d) {
                    if (tok !== st.loadTok) return;
                    if (d.error) throw new Error(d.error);
                    if (d.gone) toast('That folder is not in the recycle bin any more.');
                    st.sec = d.section;
                    st.path = d.path;
                    st.items = d.items || [];
                    counts = d.counts || {};
                    tabsCache = d.tabs || tabsCache;
                    var keys = new Set(
                        st.items.map(function (i) {
                            return i.key;
                        }),
                    );
                    st.sel.forEach(function (k) {
                        if (!keys.has(k)) st.sel.delete(k);
                    }); // nothing stays ticked that is gone
                    paint();
                    if (opt.onload) opt.onload(st);
                })
                .catch(function (e) {
                    if (tok !== st.loadTok) return;
                    list.innerHTML = '';
                    list.appendChild(
                        el('div', { class: 'bin-empty' }, [
                            el('span', { class: 'bin-empty-i', html: ico('info') }),
                            el('b', {}, 'Could not reach the recycle bin'),
                            el('small', {}, (e && e.message) || 'Check that the web server is running.'),
                            el(
                                'button',
                                {
                                    type: 'button',
                                    class: 'btn small',
                                    onclick: function () {
                                        load();
                                    },
                                },
                                'Try again',
                            ),
                        ]),
                    );
                });
        }
        function post(a, extra) {
            var body = new URLSearchParams({ a: a, section: st.sec });
            for (var k in extra) body.set(k, extra[k]);
            return getJSON(API, { method: 'POST', body: body }).catch(function () {
                return { error: 'Network error - is the server running?' };
            });
        }
        function report(d, okWord, n) {
            var f = d.failed ? Object.keys(d.failed) : [];
            if (d.error) {
                toast('⚠ ' + d.error, true);
                return;
            }
            var msg = okWord + ' ' + plural(d.done != null ? d.done : n, 'item');
            if (f.length) msg += ' · ' + f.length + ' failed: ' + d.failed[f[0]];
            toast(msg, !!f.length);
        }
        function act(a, keys, rows) {
            // restore / purge a list of keys
            if (st.busy || !keys.length) return Promise.resolve();
            st.busy = true;
            root.classList.add('busy');
            (rows || []).forEach(function (r) {
                r.classList.add('going');
            });
            return post(a, { paths: JSON.stringify(keys) })
                .then(function (d) {
                    counts = d.counts || counts;
                    report(d, a === 'restore' ? 'Restored' : 'Erased', keys.length);
                    var okp = d.okPaths || (d.error ? [] : keys);
                    okp.forEach(function (k) {
                        st.sel.delete(k);
                    });
                    if (a === 'restore' && okp.length)
                        try {
                            dispatchEvent(new CustomEvent('bin:changed', { detail: { section: st.sec, paths: okp, to: d.to || {} } }));
                        } catch (e) {}
                })
                .then(function () {
                    st.busy = false;
                    root.classList.remove('busy');
                    return load(true);
                });
        }
        function erase(items) {
            if (!items.length || st.busy) return;
            var one = items.length === 1;
            confirmBox({
                title: one ? 'Erase for good?' : 'Erase ' + items.length + ' items for good?',
                name:
                    items
                        .slice(0, 3)
                        .map(function (i) {
                            return i.name;
                        })
                        .join(', ') + (items.length > 3 ? '…' : ''),
                text: 'They are deleted from your disk right now. This cannot be undone.',
                yes: 'Erase for good',
            }).then(function (ok) {
                if (ok)
                    act(
                        'purge',
                        items.map(function (i) {
                            return i.key;
                        }),
                        items
                            .map(function (i) {
                                return list.querySelector('.brow[data-k="' + CSS.escape(i.key) + '"]');
                            })
                            .filter(Boolean),
                    );
            });
        }
        emptyBtn.onclick = function () {
            var n = st.items.length;
            if (!n || st.busy) return;
            confirmBox({
                title: st.path ? 'Empty this folder?' : 'Empty the ' + tabOf(st.sec).label + ' bin?',
                name: plural(n, 'item'),
                text: 'Everything listed here is deleted from your disk right now. This cannot be undone.',
                yes: 'Erase all',
            }).then(function (ok) {
                if (!ok) return;
                st.busy = true;
                post('empty', { path: st.path }).then(function (d) {
                    counts = d.counts || counts;
                    if (d.error) toast('⚠ ' + d.error, true);
                    else
                        toast(
                            'Erased ' +
                                plural(d.removed || 0, 'item') +
                                (d.failed && Object.keys(d.failed).length ? ' · some files were in use' : ''),
                            true,
                        );
                    st.busy = false;
                    st.sel.clear();
                    return load(true);
                });
            });
        };
        all.onchange = function () {
            visible().forEach(function (i) {
                all.checked ? st.sel.add(i.key) : st.sel.delete(i.key);
            });
            paint();
        };
        var qt;
        q.oninput = function () {
            clearTimeout(qt);
            qt = setTimeout(function () {
                st.shown = CHUNK;
                paint();
            }, 120);
        };
        return {
            go: go,
            load: load,
            st: st,
            focus: function () {
                q.focus();
            },
        };
    }

    /* ---------- the panel over Video / Manga ---------- */
    var panel = null,
        pview = null,
        opener = null;
    function build() {
        if (panel) return;
        var body = el('div', { class: 'bp-body' });
        panel = el('div', { class: 'bp', id: 'bp', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Recycle bin', hidden: true }, [
            el('div', { class: 'bp-scrim', onclick: close }),
            el('aside', { class: 'bp-panel hdrawer' }, [
                el('div', { class: 'hd-head' }, [
                    el('span', { class: 'hd-ic', html: ico('trash-2') }),
                    el('span', { class: 'hd-t' }, [el('b', {}, 'Recycle bin'), el('small', {}, 'Nothing you delete is erased right away')]),
                    el('button', { class: 'hd-x', type: 'button', 'aria-label': 'Close', html: ico('x'), onclick: close }),
                ]),
                body,
            ]),
        ]);
        D.body.appendChild(panel);
        pview = View(body, { foot: el('a', { class: 'bp-openall', href: PAGE, html: 'Open full page' + ico('external-link') }) });
        D.addEventListener(
            'keydown',
            function (e) {
                if (e.key === 'Escape' && !panel.hidden && (!dlg || dlg.hidden)) {
                    e.stopPropagation();
                    close();
                }
            },
            true,
        );
    }
    function open(section) {
        build();
        opener = D.activeElement;
        panel.querySelector('.bp-openall').href = PAGE + '#' + (section || 'videos');
        panel.hidden = false;
        H.classList.add('bp-on');
        setTimeout(function () {
            var f = panel.querySelector('.hd-x');
            f && f.focus();
        }, 40);
        pview.go(section || pview.st.sec || 'videos');
    }
    function close() {
        if (!panel || panel.hidden) return;
        panel.hidden = true;
        H.classList.remove('bp-on');
        if (opener && opener.focus) opener.focus();
    }
    function refresh() {
        // just the numbers on the buttons (after something was deleted)
        return getJSON(API + '?a=list&section=videos')
            .then(function (d) {
                if (d.counts) {
                    counts = d.counts;
                    tabsCache = d.tabs || tabsCache;
                    paintBadges();
                }
            })
            .catch(function () {});
    }
    addEventListener('pagehide', function () {
        if (panel) {
            panel.hidden = true;
            H.classList.remove('bp-on');
        }
    }); // never leave the page locked
    addEventListener('pageshow', function (e) {
        if (e.persisted && panel) {
            panel.hidden = true;
            H.classList.remove('bp-on');
        }
    });
    D.addEventListener('DOMContentLoaded', function () {
        var bs = D.querySelectorAll('[data-binsection]');
        bs.forEach(function (b) {
            b.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                open(b.dataset.binsection);
            });
        });
        if (bs.length) setTimeout(refresh, 1200); // the badge, without slowing down the first paint
    });
    window.BinPanel = {
        open: open,
        close: close,
        refresh: refresh,
        counts: function () {
            return counts;
        },
        mount: function (elm, o) {
            return View(elm, o || {});
        },
    };
})();
