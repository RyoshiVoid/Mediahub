/* Comment threads (Video: per video, optionally with a time stamp. Manga: per series and per chapter).
   HubComments.mount(hostElement, {scope: 'video'|'mseries'|'mchapter', target: id, title: 'Comments', time: () => seconds, seek: seconds => {}})
   Needs accounts (Settings > Accounts); with accounts off the host stays empty and hidden. Data: Shared/api/comments.php */
(function () {
    'use strict';
    var AU = window.HubAU || {},
        A = AU.acct || {};
    var ROOT = (AU.api2 || '').replace(/Shared\/api\/accounts\.php$/, '');
    var API = ROOT + 'Shared/api/comments.php';
    function h(tag, attrs, kids) {
        var e = document.createElement(tag),
            k;
        for (k in attrs || {}) {
            if (k === 'class') e.className = attrs[k];
            else if (k.slice(0, 2) === 'on') e[k] = attrs[k];
            else e.setAttribute(k, attrs[k]);
        }
        (kids === undefined ? [] : [].concat(kids)).forEach(function (c) {
            if (c != null) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
        });
        return e;
    }
    function fmt(t) {
        t = Math.max(0, Math.floor(t));
        var s = t % 60,
            m = Math.floor(t / 60) % 60,
            hh = Math.floor(t / 3600);
        return (hh ? hh + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s;
    }
    function ago(ts) {
        var d = Math.max(0, Date.now() / 1000 - ts);
        if (d < 60) return 'just now';
        if (d < 3600) return Math.floor(d / 60) + ' min ago';
        if (d < 86400) return Math.floor(d / 3600) + ' h ago';
        if (d < 86400 * 30) return Math.floor(d / 86400) + ' d ago';
        return new Date(ts * 1000).toLocaleDateString();
    }
    function post(o) {
        return fetch(API, { method: 'POST', body: new URLSearchParams(o), credentials: 'same-origin' })
            .then(function (r) {
                return r.json();
            })
            .catch(function () {
                return { error: 'No connection' };
            });
    }
    function avatar(uid, av, name) {
        var b = h('span', { class: 'hc-av' }, (name || '?').trim().charAt(0).toUpperCase());
        if (av) {
            var i = h('img', { alt: '', src: ROOT + 'Shared/api/avatar.php?u=' + uid + '&v=' + av });
            i.onload = function () {
                b.textContent = '';
                b.appendChild(i);
            };
        }
        return b;
    }

    function mount(host, o) {
        if (!host) return;
        var tok = (host._hcTok = (host._hcTok || 0) + 1),
            D = null,
            replyTo = 0,
            editing = 0,
            draft = '',
            busy = false;
        host.hidden = false;
        host.className = 'hc';
        host.innerHTML = '';
        function put(d) {
            if (d.error) {
                say(d.error);
                return;
            }
            D = d;
            draw();
        }
        var msg = h('p', { class: 'hc-msg', role: 'status' });
        function say(t) {
            msg.textContent = t || '';
            if (t)
                setTimeout(function () {
                    if (msg.textContent === t) msg.textContent = '';
                }, 5000);
        }
        function load() {
            return fetch(API + '?scope=' + o.scope + '&target=' + o.target, { credentials: 'same-origin', cache: 'no-store' })
                .then(function (r) {
                    return r.json();
                })
                .then(function (d) {
                    if (tok !== host._hcTok) return;
                    if (d.error) {
                        host.textContent = d.error;
                        return;
                    }
                    D = d;
                    draw();
                })
                .catch(function () {
                    host.textContent = 'Comments could not be loaded.';
                });
        }
        function composer(parent, onDone, initial, editId) {
            var ta = h('textarea', {
                rows: parent || editId ? 2 : 3,
                maxlength: 2000,
                placeholder: editId ? '' : parent ? 'Write an answer…' : 'Write a comment…',
                'aria-label': 'Comment',
            });
            ta.value = initial || (parent || editId ? '' : draft);
            if (!parent && !editId)
                ta.oninput = function () {
                    draft = ta.value;
                };
            var stamp = null,
                lab = null;
            if (o.scope === 'video' && !parent && !editId && o.time) {
                stamp = h('input', { type: 'checkbox', checked: 'checked' });
                lab = h('label', { class: 'hc-st' }, [stamp, ' at the current time ']);
                var tt = h('b', {}, fmt(o.time()));
                lab.appendChild(tt);
                ta.onfocus = function () {
                    tt.textContent = fmt(o.time());
                };
            }
            var go = h('button', { type: 'button', class: 'hc-btn primary' }, editId ? 'Save' : 'Post'),
                cancel = parent || editId ? h('button', { type: 'button', class: 'hc-btn' }, 'Cancel') : null;
            go.onclick = function () {
                if (busy || !ta.value.trim()) return;
                busy = true;
                go.disabled = true;
                var q = editId ? { a: 'edit', id: editId, body: ta.value } : { a: 'add', scope: o.scope, target: o.target, body: ta.value };
                if (parent) q.parent = parent;
                if (stamp && stamp.checked && o.time) q.t = o.time();
                post(q).then(function (d) {
                    busy = false;
                    if (!d.error) {
                        if (!parent && !editId) draft = '';
                        replyTo = 0;
                        editing = 0;
                    }
                    put(d);
                    go.disabled = false;
                });
            };
            if (cancel)
                cancel.onclick = function () {
                    replyTo = 0;
                    editing = 0;
                    draw();
                };
            ta.onkeydown = function (e) {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') go.click();
                e.stopPropagation();
            }; // typing here must not trigger the player's / reader's keys
            ta.onkeyup = ta.onkeypress = function (e) {
                e.stopPropagation();
            };
            return h('div', { class: 'hc-form' }, [ta, h('div', { class: 'hc-row' }, [lab, h('span', { class: 'grow' }), cancel, go])]);
        }
        function timed(text) {
            // "1:23" typed inside a comment jumps there
            if (!o.seek) return text;
            return String(text)
                .split(/(\b(?:\d{1,2}:)?\d{1,2}:[0-5]\d\b)/)
                .map(function (x, i) {
                    if (i % 2 === 0) return x;
                    var t = x.split(':').reduce(function (a, n) {
                        return a * 60 + +n;
                    }, 0);
                    return h(
                        'button',
                        {
                            type: 'button',
                            class: 'hc-time',
                            onclick: function () {
                                o.seek(t);
                            },
                        },
                        x,
                    );
                });
        }
        function item(c, kids, isReply) {
            var who = h('a', { class: 'hc-who', href: ROOT + 'profile.php?u=' + c.uid }, c.who);
            if (c.deleted)
                return h('div', { class: 'hc-c gone' + (isReply ? ' re' : '') }, [
                    h('p', { class: 'hc-body' }, 'This comment was deleted.'),
                    kids,
                ]);
            var meta = h('div', { class: 'hc-meta' }, [
                who,
                c.role === 'owner' ? h('span', { class: 'hc-tag' }, 'owner') : null,
                h('span', { class: 'hc-ago' }, ago(c.created) + (c.edited ? ' · edited' : '')),
                c.ch
                    ? h(
                          'button',
                          {
                              type: 'button',
                              class: 'hc-link',
                              title: 'Open this chapter',
                              onclick: function () {
                                  var p = c.chpath.split('/'),
                                      g = p.pop();
                                  location.hash = '#b=' + encodeURIComponent(p.join('/')) + '&g=' + encodeURIComponent(g);
                              },
                          },
                          'on ' + c.ch,
                      )
                    : null,
            ]);
            var body = editing === c.id ? composer(0, null, c.body, c.id) : h('p', { class: 'hc-body' }, timed(c.body));
            var acts = h('div', { class: 'hc-acts' });
            if (c.t != null && o.seek)
                acts.appendChild(
                    h(
                        'button',
                        {
                            type: 'button',
                            class: 'hc-time',
                            title: 'Jump to this moment',
                            onclick: function () {
                                o.seek(c.t);
                            },
                        },
                        '▶ ' + fmt(c.t),
                    ),
                );
            if (D.me.role !== 'guest' && editing !== c.id && !c.ch)
                acts.appendChild(
                    h(
                        'button',
                        {
                            type: 'button',
                            class: 'hc-link',
                            onclick: function () {
                                replyTo = c.parent || c.id;
                                editing = 0;
                                draw();
                            },
                        },
                        'Reply',
                    ),
                );
            if (c.mine && editing !== c.id && !c.ch)
                acts.appendChild(
                    h(
                        'button',
                        {
                            type: 'button',
                            class: 'hc-link',
                            onclick: function () {
                                editing = c.id;
                                replyTo = 0;
                                draw();
                            },
                        },
                        'Edit',
                    ),
                );
            if (c.can_delete)
                acts.appendChild(
                    h(
                        'button',
                        {
                            type: 'button',
                            class: 'hc-link danger',
                            onclick: function () {
                                if (confirm('Delete this comment?')) post({ a: 'delete', id: c.id }).then(put);
                            },
                        },
                        'Delete',
                    ),
                );
            return h('div', { class: 'hc-c' + (isReply ? ' re' : '') }, [
                avatar(c.uid, c.av, c.who),
                h('div', { class: 'hc-main' }, [meta, body, acts, kids]),
            ]);
        }
        function draw() {
            host.innerHTML = '';
            var items = D.items,
                tops = items.filter(function (c) {
                    return c.parent == null;
                }),
                by = {};
            items.forEach(function (c) {
                if (c.parent != null) (by[c.parent] = by[c.parent] || []).push(c);
            });
            host.appendChild(h('h3', { class: 'hc-h' }, [o.title || 'Comments', ' ', h('small', {}, String(D.total))]));
            if (D.me.role === 'guest') host.appendChild(h('p', { class: 'hc-note' }, 'Guests can read comments but not write them.'));
            else if (!D.me.id)
                host.appendChild(h('p', { class: 'hc-note' }, 'Make your owner account (Settings > Accounts) to write comments.'));
            else host.appendChild(composer(0));
            host.appendChild(msg);
            var list = h('div', { class: 'hc-list' });
            if (!tops.length) list.appendChild(h('p', { class: 'hc-note' }, 'No comments yet.'));
            tops.forEach(function (c) {
                var rs = (by[c.id] || []).map(function (r) {
                    return item(r, null, true);
                });
                if (replyTo === c.id) rs.push(composer(c.id));
                list.appendChild(item(c, rs.length ? h('div', { class: 'hc-re' }, rs) : null, false));
            });
            host.appendChild(list);
        }
        load();
        return { reload: load };
    }
    function unmount(host) {
        if (host) {
            host._hcTok = (host._hcTok || 0) + 1;
            host.innerHTML = '';
            host.hidden = true;
        }
    }
    window.HubComments = { mount: mount, unmount: unmount };
})();
