/* Profile page. Data: Shared/api/profile.php (needs accounts). profile.php?u=<account id>, nothing = yourself. */
(function () {
    'use strict';
    var API = 'Shared/api/profile.php',
        root = document.getElementById('pf');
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
    function post(body) {
        return fetch(API, { method: 'POST', body: body, credentials: 'same-origin' })
            .then(function (r) {
                return r.json();
            })
            .catch(function () {
                return { error: 'No connection' };
            });
    }
    function get(q) {
        return fetch(API + q, { credentials: 'same-origin', cache: 'no-store' })
            .then(function (r) {
                return r.json();
            })
            .catch(function () {
                return { error: 'No connection' };
            });
    }
    function av(id, v, name, big) {
        var b = h('span', { class: 'pf-av' + (big ? ' big' : '') }, (name || '?').trim().charAt(0).toUpperCase());
        if (v) {
            var i = h('img', { alt: '', src: 'Shared/api/avatar.php?u=' + id + '&v=' + v });
            i.onload = function () {
                b.textContent = '';
                b.appendChild(i);
            };
        }
        return b;
    }
    function date(t) {
        return t ? new Date(t * 1000).toLocaleDateString() : 'never';
    }
    function ago(ts) {
        var d = Math.max(0, Date.now() / 1000 - ts);
        if (d < 3600) return Math.max(1, Math.floor(d / 60)) + ' min ago';
        if (d < 86400) return Math.floor(d / 3600) + ' h ago';
        return date(ts);
    }
    var uid = new URLSearchParams(location.search).get('u') || '';
    var st = document.createElement('style');
    st.textContent =
        '.pf-ups{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));grid-auto-rows:max-content;align-content:start;gap:10px;max-height:320px;overflow-y:auto;overflow-x:hidden;padding:4px;scroll-behavior:smooth;scrollbar-width:thin;-webkit-overflow-scrolling:touch}.pf-ups a{color:inherit;text-decoration:none;min-width:0;transition:translate .2s}.pf-ups a:hover{translate:0 -3px}.pf-ups img{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:10px;display:block}.pf-ups span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.85em}@media (prefers-reduced-motion:reduce){.pf-ups{scroll-behavior:auto}.pf-ups a{transition:none}}';
    document.head.appendChild(st);
    function uploadBox(ups) {
        // two rows are on screen; more cards are made as you scroll, and each rises in when it comes into view
        var box = h('div', { class: 'pf-ups', tabindex: '0', role: 'region', 'aria-label': 'Uploaded videos' }),
            made = 0,
            R = document.documentElement;
        var still =
            !window.IntersectionObserver ||
            !box.animate ||
            R.classList.contains('nofx') ||
            R.classList.contains('m-still') ||
            matchMedia('(prefers-reduced-motion: reduce)').matches;
        var io =
            window.IntersectionObserver &&
            new IntersectionObserver(
                function (list) {
                    var n = 0;
                    list.forEach(function (en) {
                        if (!en.isIntersecting) return;
                        var c = en.target;
                        io.unobserve(c);
                        c.style.opacity = '';
                        if (!still)
                            c.animate(
                                [
                                    { opacity: 0, translate: '0 34px', scale: '.92' },
                                    { opacity: 1, translate: '0 0', scale: '1' },
                                ],
                                { duration: 700, delay: Math.min(n++, 12) * 60, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' },
                            );
                        if (+c.dataset.i >= made - 8 && made < ups.length) more();
                    });
                },
                { root: box },
            );
        function more() {
            ups.slice(made, made + 40).forEach(function (v) {
                var c = h('a', { href: 'Video/#v' + v.id, 'data-i': String(made++) }, [
                    h('img', { loading: 'lazy', alt: '', src: 'Video/thumb.php?id=' + v.id }),
                    h('span', {}, v.name),
                ]);
                box.appendChild(c);
                if (io) {
                    if (!still) c.style.opacity = '0';
                    io.observe(c);
                }
            });
        }
        more();
        if (!io) while (made < ups.length) more();
        if (window.ResizeObserver)
            new ResizeObserver(function () {
                // exactly two rows, whatever the card width is
                var c = box.firstElementChild;
                if (c && c.offsetHeight) box.style.maxHeight = c.offsetHeight * 2 + 18 + 'px'; // 10 gap + 4 + 4 padding
            }).observe(box.firstElementChild);
        return box;
    }
    function load() {
        Promise.all([get('?u=' + encodeURIComponent(uid)), get('?a=people')]).then(function (r) {
            var d = r[0],
                pe = r[1];
            if (d.error) {
                root.textContent = d.error;
                return;
            }
            if (d.anon) {
                drawAnon(d.anon);
                return;
            }
            draw(d.profile, d.can_avatar, pe.people || []);
        });
    }
    function drawAnon(a) {
        // a guest without an account, or this computer before the owner account exists
        root.innerHTML = '';
        var out = a.role === 'guest';
        root.appendChild(
            h('div', { class: 'pf-head' }, [
                av(0, 0, out ? 'Guest' : 'Owner', true),
                h('div', {}, [
                    h('h1', {}, out ? 'Guest' : 'Owner'),
                    h('p', { class: 'pf-sub' }, out ? 'You are using the hub without an account.' : 'This computer is the owner.'),
                ]),
            ]),
        );
        if (out) {
            var nm = h('input', { type: 'text', placeholder: 'Name', autocomplete: 'username', autocapitalize: 'none', class: 'pf-in' }),
                pw = h('input', { type: 'password', placeholder: 'Password', autocomplete: 'current-password', class: 'pf-in' }),
                msg = h('p', { class: 'pf-msg', role: 'status' });
            var go = function () {
                fetch(HubAU.api2, {
                    method: 'POST',
                    body: new URLSearchParams({ a: 'login', name: nm.value.trim(), pw: pw.value }),
                    credentials: 'same-origin',
                })
                    .then(function (r) {
                        return r.json();
                    })
                    .then(function (d) {
                        if (d.ok) location.href = 'index.php';
                        else msg.textContent = d.error || 'Could not sign in';
                    });
            };
            root.appendChild(h('h3', {}, 'Sign in'));
            root.appendChild(
                h('div', { class: 'pf-tools' }, [nm, pw, h('button', { type: 'button', class: 'pf-btn primary', onclick: go }, 'Sign in')]),
            );
            root.appendChild(msg);
            root.appendChild(
                h(
                    'p',
                    { class: 'pf-sub' },
                    'With an account your favourites and positions stay with your name on every device, and you can comment. Ask the owner for an invite link.',
                ),
            );
            root.appendChild(
                h('div', { class: 'pf-tools' }, [
                    h(
                        'button',
                        {
                            type: 'button',
                            class: 'pf-btn',
                            onclick: function () {
                                fetch(HubAU.api2, {
                                    method: 'POST',
                                    body: new URLSearchParams({ a: 'logout' }),
                                    credentials: 'same-origin',
                                }).then(function () {
                                    location.href = 'index.php';
                                });
                            },
                        },
                        'Stop being a guest',
                    ),
                ]),
            );
        } else if (a.can_create_owner) {
            root.appendChild(
                h(
                    'p',
                    {},
                    'Make your owner account to sign in from your phone and other computers, to invite friends and to write comments.',
                ),
            );
            root.appendChild(
                h('div', { class: 'pf-tools' }, [
                    h(
                        'a',
                        {
                            class: 'pf-btn primary',
                            href: 'settings.php#accounts',
                            onclick: function (e) {
                                if (window.HubOwnerForm) {
                                    e.preventDefault();
                                    window.HubOwnerForm();
                                }
                            },
                        },
                        'Create the owner account',
                    ),
                ]),
            );
        }
    }
    function draw(p, canAv, people) {
        root.innerHTML = '';
        var wrap = h('div', { class: 'pf-grid' }),
            side = h('aside', { class: 'pf-side' }, [h('h3', {}, 'People')]);
        people.forEach(function (x) {
            side.appendChild(
                h('a', { class: 'pf-person' + (x.id === p.id ? ' cur' : ''), href: 'profile.php?u=' + x.id }, [
                    av(x.id, x.av, x.display),
                    h('span', {}, x.display),
                    x.role === 'owner' ? h('small', {}, 'owner') : x.role === 'guest' ? h('small', {}, 'guest') : null,
                ]),
            );
        });
        var main = h('section', { class: 'pf-main' }),
            msg = h('p', { class: 'pf-msg', role: 'status' });
        var head = h('div', { class: 'pf-head' }, [
            av(p.id, p.av, p.display, true),
            h('div', {}, [
                h('h1', {}, p.display),
                h('p', { class: 'pf-sub' }, [
                    p.role +
                        ' · joined ' +
                        date(p.joined) +
                        (p.last !== undefined ? ' · last seen ' + (p.last ? ago(p.last) : 'never') : ''),
                ]),
            ]),
        ]);
        main.appendChild(head);
        if (p.self) {
            var file = h('input', { type: 'file', accept: 'image/*', hidden: 'hidden' });
            file.onchange = function () {
                if (!file.files[0]) return;
                var f = new FormData();
                f.append('a', 'avatar');
                f.append('avatar', file.files[0]);
                post(f).then(function (r) {
                    if (r.error) {
                        msg.textContent = r.error;
                        return;
                    }
                    load();
                });
            };
            var tools = [];
            if (canAv) {
                tools.push(
                    h(
                        'button',
                        {
                            type: 'button',
                            class: 'pf-btn',
                            onclick: function () {
                                file.click();
                            },
                        },
                        p.av ? 'Change picture' : 'Add a picture',
                    ),
                );
                if (p.av)
                    tools.push(
                        h(
                            'button',
                            {
                                type: 'button',
                                class: 'pf-btn',
                                onclick: function () {
                                    post(new URLSearchParams({ a: 'avatar_remove' })).then(load);
                                },
                            },
                            'Remove picture',
                        ),
                    );
            } else tools.push(h('span', { class: 'pf-sub' }, 'Pictures need the PHP GD extension, which this server does not have.'));
            main.appendChild(h('div', { class: 'pf-tools' }, tools.concat([file])));
            if (!(window.HubAU && HubAU.acct && HubAU.acct.via === 'loopback'))
                main.appendChild(
                    h('div', { class: 'pf-tools' }, [
                        h(
                            'button',
                            {
                                type: 'button',
                                class: 'pf-btn',
                                onclick: function () {
                                    fetch(HubAU.api2, {
                                        method: 'POST',
                                        body: new URLSearchParams({ a: 'logout' }),
                                        credentials: 'same-origin',
                                    }).then(function () {
                                        location.href = 'index.php';
                                    });
                                },
                            },
                            'Sign out',
                        ),
                    ]),
                );
        }
        var stats = h(
            'div',
            { class: 'pf-stats' },
            [
                ['comments', p.stats.comments],
                ['favourite videos', p.stats.fav_videos],
                ['favourite manga', p.stats.fav_manga],
            ].map(function (s) {
                return h('div', {}, [h('b', {}, String(s[1])), h('span', {}, s[0])]);
            }),
        );
        main.appendChild(stats);
        if (p.self) {
            var ta = h('textarea', { rows: 3, maxlength: 300, placeholder: 'A few words about you (shown to everybody here)' });
            ta.value = p.bio;
            main.appendChild(h('h3', {}, 'About me'));
            main.appendChild(ta);
            main.appendChild(
                h('div', { class: 'pf-tools' }, [
                    h(
                        'button',
                        {
                            type: 'button',
                            class: 'pf-btn primary',
                            onclick: function () {
                                post(new URLSearchParams({ a: 'bio', bio: ta.value })).then(function (r) {
                                    msg.textContent = r.error || 'Saved';
                                });
                            },
                        },
                        'Save',
                    ),
                    h(
                        'a',
                        {
                            class: 'pf-btn',
                            href: 'settings.php#accounts',
                            onclick: function (e) {
                                if (window.HubAccountForm && window.HubAccountForm(p.display, load)) e.preventDefault();
                            },
                        },
                        'Change name or password',
                    ),
                ]),
            );
        } else if (p.bio) {
            main.appendChild(h('h3', {}, 'About'));
            main.appendChild(h('p', { class: 'pf-bio' }, p.bio));
        }
        main.appendChild(msg);
        var ups = p.uploads || [];
        main.appendChild(h('h3', {}, 'Uploaded videos' + (ups.length ? ' (' + ups.length.toLocaleString() + ')' : '')));
        if (!ups.length) main.appendChild(h('p', { class: 'pf-sub' }, 'Nothing yet.'));
        else main.appendChild(uploadBox(ups));
        main.appendChild(h('h3', {}, 'Recent comments'));
        if (!p.recent.length) main.appendChild(h('p', { class: 'pf-sub' }, 'Nothing yet.'));
        p.recent.forEach(function (c) {
            var where =
                (c.scope === 'video' ? 'video' : c.scope === 'mseries' ? 'manga series' : 'manga chapter') +
                (c.on ? ' \u201c' + c.on + '\u201d' : '');
            var t = c.scope === 'video' ? h('a', { href: 'Video/#v' + c.target }, where) : h('span', {}, where);
            main.appendChild(
                h('div', { class: 'pf-rc' }, [h('div', { class: 'pf-sub' }, ['on ', t, ' · ' + ago(c.created)]), h('p', {}, c.body)]),
            );
        });
        wrap.appendChild(main);
        wrap.appendChild(side);
        root.appendChild(wrap);
    }
    window.HubProfile = function (e) {
        root = e;
        load();
    };
    if (root) load();
})();
