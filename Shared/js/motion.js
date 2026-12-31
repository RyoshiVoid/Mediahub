// New cards rise in once; pictures and manga pages fade in as they arrive.
(function () {
    var R = document.documentElement;
    function off() {
        return R.classList.contains('m-still') || R.classList.contains('nofx') || !Element.prototype.animate;
    }
    function speed(n) {
        return n * ({ fast: 0.65, relaxed: 1.6 }[R.dataset.mspeed] || 1);
    }
    // Cards are often drawn below the screen, so each one fades in when you can actually see it.
    var seen = new Map(),
        io = null; // key -> when it was shown
    function key(c) {
        var i = c.querySelector('img');
        return (
            c.getAttribute('href') ||
            c.getAttribute('data-p') ||
            (i && (i.getAttribute('data-src') || i.getAttribute('src'))) ||
            c.textContent
        );
    }
    window.HubReveal = function () {
        seen.clear();
    }; // call before redrawing a list the person just changed: its cards rise in again
    if (window.IntersectionObserver)
        io = new IntersectionObserver(
            function (list) {
                var n = 0;
                list.forEach(function (en) {
                    if (!en.isIntersecting) return;
                    var c = en.target;
                    io.unobserve(c);
                    c.style.opacity = '';
                    seen.set(key(c), Date.now());
                    var style = R.dataset.mcards || 'rise';
                    if (style === 'off') return;
                    var start = {
                        rise: { opacity: 0, translate: '0 34px', scale: '.93' },
                        glide: { opacity: 0, translate: '0 72px' },
                        fade: { opacity: 0 },
                        grow: { opacity: 0, scale: '.85' },
                        flip: { opacity: 0, transform: 'perspective(700px) rotateY(70deg)' },
                    }[style];
                    var end = { opacity: 1, translate: '0 0' };
                    if (start.scale) end.scale = '1';
                    if (style === 'flip') end.transform = 'perspective(700px) rotateY(0deg)';
                    c.animate([start, end], {
                        duration: speed(style === 'glide' ? 820 : 700),
                        delay: speed(Math.min(n++, 12) * (style === 'glide' ? 70 : 60)),
                        easing: 'cubic-bezier(.22,1,.36,1)',
                        fill: 'backwards',
                    });
                });
            },
            { rootMargin: '0px 0px -20px 0px' },
        );
    function watch(c) {
        if (off() || !io || c.classList.contains('sk')) return;
        var at = seen.get(key(c));
        if (at && Date.now() - at > 700) return; // already seen: a later redraw stays still
        c.style.opacity = '0';
        io.observe(c);
    }
    new MutationObserver(function (list) {
        list.forEach(function (m) {
            m.addedNodes.forEach(function (e) {
                if (e.nodeType !== 1) return;
                if (e.matches('.card')) watch(e);
                else e.querySelectorAll('.card').forEach(watch);
            });
            m.removedNodes.forEach(function (e) {
                if (!io || e.nodeType !== 1 || e.isConnected) return;
                if (e.matches('.card')) io.unobserve(e);
                else
                    e.querySelectorAll('.card').forEach(function (c) {
                        io.unobserve(c);
                    });
            });
        });
    }).observe(document.documentElement, { childList: true, subtree: true });
    document.querySelectorAll('.card').forEach(watch); // drawn before this file ran (fast server, slow scripts)
    addEventListener('hashchange', function () {
        seen.clear();
    });
    document.addEventListener(
        'click',
        function (e) {
            // another view tab = its cards glide in again
            if (e.target.closest && e.target.closest('#views button:not(.on), #mviews button:not(.on)')) {
                seen.clear();
            }
        },
        true,
    );
    var shown = new Set();
    document.addEventListener(
        'load',
        function (e) {
            var i = e.target;
            if (off() || i.tagName !== 'IMG' || !i.closest('#reader,.th,.fth') || shown.has(i.src)) return;
            shown.add(i.src);
            i.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' });
        },
        true,
    );
})();

// Typed headings, a send flight for comments, and a loader for videos.
(function () {
    var root = document.documentElement;
    function off() {
        return root.classList.contains('m-still') || root.classList.contains('nofx') || !Element.prototype.animate;
    }

    // typing: each plain-text page heading, once per visit to the page
    document.querySelectorAll('h1').forEach(function (h) {
        var text = h.textContent;
        if (off() || h.children.length || !text.trim() || text.length > 60 || root.dataset.mtitle === 'off') return;
        if (root.dataset.mtitle === 'fade') {
            h.animate(
                [
                    { opacity: 0, translate: '0 10px' },
                    { opacity: 1, translate: '0 0' },
                ],
                { duration: 500, easing: 'ease-out' },
            );
            return;
        }
        var chars = Array.from(text),
            n = 0;
        h.setAttribute('aria-label', text);
        h.style.minHeight = h.offsetHeight + 'px';
        h.textContent = '';
        h.classList.add('m-caret');
        var t = setInterval(function () {
            h.textContent = chars.slice(0, ++n).join('');
            if (n >= chars.length) {
                clearInterval(t);
                h.classList.remove('m-caret');
                h.style.minHeight = '';
            }
        }, 35);
    });

    // comments: the sent one flies from the box to its row, other new ones rise in
    var sent = null,
        seen = new Set(),
        queued = false;
    document.addEventListener(
        'click',
        function (e) {
            var b = e.target.closest && e.target.closest('.hc-form button');
            if (!b) return;
            var ta = b.closest('.hc-form').querySelector('textarea');
            if (ta && ta.value.trim()) sent = { text: ta.value.trim(), rect: ta.getBoundingClientRect(), at: Date.now() };
        },
        true,
    );
    function comments() {
        queued = false;
        var n = 0;
        document.querySelectorAll('.hc-c').forEach(function (c) {
            var p = c.querySelector('.hc-body'),
                text = p ? p.textContent.trim() : '';
            var meta = c.querySelector('.hc-meta'),
                k = (meta ? meta.textContent.slice(0, 20) : '') + '|' + text;
            var mine = sent && sent.text === text && Date.now() - sent.at < 8000;
            if (seen.has(k) && !mine) return;
            seen.add(k);
            if (off() || root.dataset.mcomment === 'off') return;
            if (mine && root.dataset.mcomment !== 'rise') {
                var r = c.getBoundingClientRect(),
                    from = sent.rect;
                sent = null;
                c.animate(
                    [
                        { opacity: 0.4, transform: 'translate(' + (from.left - r.left) + 'px,' + (from.top - r.top) + 'px) scale(.97)' },
                        { opacity: 1, transform: 'none' },
                    ],
                    { duration: 400, easing: 'cubic-bezier(.34,1.3,.64,1)' },
                );
            } else
                c.animate(
                    [
                        { opacity: 0, transform: 'translateY(8px)' },
                        { opacity: 1, transform: 'none' },
                    ],
                    { duration: 250, delay: Math.min(n++, 5) * 40, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' },
                );
        });
    }
    new MutationObserver(function () {
        if (!queued) {
            queued = true;
            requestAnimationFrame(comments);
        }
    }).observe(root, { childList: true, subtree: true });

    // video: only a soft fade in (the player already has its own loader)
    document.addEventListener(
        'loadeddata',
        function (e) {
            var v = e.target;
            if (v.tagName === 'VIDEO' && v.closest('#player') && !off())
                v.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
        },
        true,
    );
})();

// A caret that glides to each new letter, in every text box.
(function () {
    var root = document.documentElement;
    var el = null,
        bar = null,
        mirror = null,
        idle = 0;
    var props = [
        'boxSizing',
        'width',
        'height',
        'paddingTop',
        'paddingRight',
        'paddingBottom',
        'paddingLeft',
        'borderTopWidth',
        'borderRightWidth',
        'borderBottomWidth',
        'borderLeftWidth',
        'borderStyle',
        'fontFamily',
        'fontSize',
        'fontWeight',
        'fontStyle',
        'letterSpacing',
        'wordSpacing',
        'lineHeight',
        'textTransform',
        'textIndent',
        'textAlign',
        'fontStretch',
        'fontVariant',
        'fontFeatureSettings',
        'fontVariationSettings',
        'fontKerning',
        'textRendering',
        'tabSize',
        'wordBreak',
        'overflowWrap',
    ];
    function fits(t) {
        return (
            t &&
            !t.readOnly &&
            getComputedStyle(t).direction === 'ltr' &&
            (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && /^(text|search|url|tel)$/.test(t.type)))
        );
    }
    function place(glide) {
        if (!el) return;
        if (!el.isConnected) return leave();
        if (el.selectionStart !== el.selectionEnd) {
            bar.style.visibility = 'hidden';
            return;
        }
        var cs = getComputedStyle(el),
            area = el.tagName === 'TEXTAREA';
        props.forEach(function (p) {
            mirror.style[p] = cs[p];
        });
        mirror.style.whiteSpace = area ? 'pre-wrap' : 'pre';
        // Chrome keeps room for the search box's clear button, which moves centred words to the left
        if (el.type === 'search' && el.value && cs.textAlign === 'center' && !/Firefox/.test(navigator.userAgent))
            mirror.style.paddingRight = parseFloat(cs.paddingRight) + 22 + 'px';
        mirror.style.overflow = 'hidden';
        mirror.textContent = el.value.slice(0, el.selectionStart);
        var mark = document.createElement('span');
        mark.textContent = '\u200b';
        mirror.appendChild(mark);
        mirror.appendChild(document.createTextNode(el.value.slice(el.selectionStart))); // the rest too, or centred text is measured wrong
        var r = el.getBoundingClientRect(),
            size = parseFloat(cs.fontSize) * 1.2;
        var z = el.offsetWidth ? r.width / el.offsetWidth : 1; // a box inside a window that is still growing is drawn smaller
        var x = r.left + (mark.getBoundingClientRect().left - mirror.getBoundingClientRect().left - el.scrollLeft) * z;
        var y = area
            ? r.top + mark.offsetTop + el.clientTop - el.scrollTop + (mark.offsetHeight - size) / 2
            : r.top + (r.height - size) / 2;
        var inside = x >= r.left && x <= r.right - 1 && y >= r.top - 2 && y + size <= r.bottom + 2;
        bar.style.transition =
            glide && root.dataset.mcaret !== 'snappy'
                ? 'transform ' + (root.dataset.mcaret === 'smooth' ? '160ms' : '80ms') + ' ease-out'
                : 'none';
        // an empty box keeps the browser's own caret: it always sits right, also next to the placeholder
        var own = !!el.value; // centred boxes too: only the browser knows exactly where their letters are
        el.style.caretColor = own ? 'transparent' : '';
        bar.style.visibility = inside && own ? 'visible' : 'hidden';
        bar.style.height = size + 'px';
        bar.style.background = cs.color;
        bar.style.transform = 'translate(' + x + 'px,' + y + 'px)';
        bar.style.animation = 'none';
        clearTimeout(idle); // solid while typing, blinks when resting
        idle = setTimeout(function () {
            if (bar) bar.style.animation = 'm-blink 1s step-end infinite';
        }, 500);
    }
    function leave() {
        if (!el) return;
        el.style.caretColor = '';
        el = null;
        clearTimeout(idle);
        bar.remove();
        mirror.remove();
    }
    document.addEventListener('focusin', function (e) {
        leave();
        if (root.classList.contains('m-still') || root.classList.contains('nofx') || root.dataset.mcaret === 'off' || !fits(e.target))
            return;
        el = e.target;
        bar = document.createElement('div');
        mirror = document.createElement('div');
        bar.style.cssText = 'position:fixed;left:0;top:0;width:2px;border-radius:1px;pointer-events:none;z-index:99999';
        mirror.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden';
        bar.setAttribute('aria-hidden', 'true');
        mirror.setAttribute('aria-hidden', 'true');
        document.body.appendChild(mirror);
        document.body.appendChild(bar);
        requestAnimationFrame(function () {
            place(false);
        });
    });
    document.addEventListener('focusout', leave);
    ['animationend', 'transitionend'].forEach(function (n) {
        document.addEventListener(n, function (e) {
            if (el && e.target.contains && e.target.contains(el)) place(false);
        });
    });
    ['input', 'keyup', 'click', 'selectionchange'].forEach(function (n) {
        document.addEventListener(n, function () {
            if (el)
                requestAnimationFrame(function () {
                    place(true);
                });
        });
    });
    document.addEventListener(
        'scroll',
        function () {
            place(false);
        },
        true,
    );
    addEventListener('resize', function () {
        place(false);
    });
})();

// Tabs: one pill slides from the old tab to the new one (also across a page change).
(function () {
    var SEL = '.hubsw,#views,#mviews,.settabs',
        root = document.documentElement,
        queued = false;
    function place(nav) {
        var on = nav.querySelector(':scope > .on, :scope > [aria-current=page]');
        var pill = nav.querySelector(':scope > .m-pill');
        if (getComputedStyle(nav).position === 'static') {
            nav.style.position = 'relative';
            nav.style.top = '0';
        }
        if (!nav.classList.contains('m-tabs')) nav.classList.add('m-tabs'); // re-adding would wake the observer every frame
        if (!on || !on.offsetWidth) {
            if (pill) pill.remove();
            return;
        }
        var box = [on.offsetLeft, on.offsetTop, on.offsetWidth, on.offsetHeight].join(',');
        var store = 'mpill:' + (nav.id || nav.className.split(' ')[0]);
        function set(v) {
            var a = v.split(',');
            pill.style.transform = 'translate(' + a[0] + 'px,' + a[1] + 'px)';
            pill.style.width = a[2] + 'px';
            pill.style.height = a[3] + 'px';
        }
        if (!pill) {
            pill = document.createElement('span');
            pill.className = 'm-pill';
            pill.setAttribute('aria-hidden', 'true');
            nav.appendChild(pill);
            var last = null;
            try {
                last = sessionStorage.getItem(store);
            } catch (e) {}
            set(last || box);
            pill.offsetWidth;
            if (!root.classList.contains('m-still') && !root.classList.contains('nofx')) pill.classList.add('go');
        }
        if (pill.dataset.box !== box) {
            pill.dataset.box = box;
            set(box);
            try {
                sessionStorage.setItem(store, box);
            } catch (e) {}
        }
    }
    function all() {
        queued = false;
        document.querySelectorAll(SEL).forEach(place);
    }
    function later() {
        if (!queued) {
            queued = true;
            requestAnimationFrame(all);
        }
    }
    new MutationObserver(function (list) {
        if (
            list.some(function (m) {
                var t = m.target;
                if (t.closest && t.closest(SEL)) return true;
                return m.type === 'childList'
                    ? Array.prototype.some.call(m.addedNodes, function (n) {
                          return n.nodeType === 1 && (n.matches(SEL) || n.querySelector(SEL));
                      })
                    : m.attributeName === 'hidden' && !!t.querySelector(SEL);
            })
        )
            later();
    }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-current', 'hidden'] });
    addEventListener('resize', later);
    addEventListener('load', later);
    later();
})();

// The privacy buttons live in the menu (the side panel on the hub) instead of floating over the page.
(function () {
    var kept = null,
        queued = false;
    function move() {
        queued = false;
        kept = document.querySelector('.au-quick') || kept;
        var bar = document.querySelector('body.hub:not(.settings):not(.dictpage):not(.profilepage):not(.binpage) > .hubbar');
        var home = bar && matchMedia('(min-width:900px)').matches ? bar : document.querySelector('#hubmenu .hdrawer');
        if (kept && home && kept.parentNode !== home) home.insertBefore(kept, home.querySelector(':scope > #hubmenuBtn, :scope > .hd-x'));
    }
    new MutationObserver(function () {
        if (!queued) {
            queued = true;
            requestAnimationFrame(move);
        }
    }).observe(document.documentElement, { childList: true, subtree: true });
    addEventListener('resize', move);
})();

// iOS Safari only shows :active while something listens for touches.
document.addEventListener('touchstart', function () {}, { passive: true });

// Style choice (Settings > Appearance).
(function () {
    window.HubLook = function () {
        try {
            document.documentElement.dataset.look = localStorage.getItem('hub_look') || '';
        } catch (e) {}
    };
    addEventListener('storage', window.HubLook);
    window.HubLook();
})();

// Settings: what you switch to glides up, for the tabs and the small tabs inside them.
document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#tabs button, .setjump button'),
        R = document.documentElement;
    if (!b || R.classList.contains('nofx') || R.classList.contains('m-still')) return;
    requestAnimationFrame(function () {
        var el = document.querySelector(b.closest('.setjump') ? '.pane.on .setpart.on' : '.pane.on');
        if (el && el.animate)
            el.animate(
                [
                    { opacity: 0, translate: '0 22px' },
                    { opacity: 1, translate: '0 0' },
                ],
                { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' },
            );
    });
});

// Somebody else's profile opens on top of the page, to look at only.
(function () {
    // only the pages shown inside another page; the Settings window is also "embed=1" and must stay as it is
    if (/[?&]embed=1/.test(location.search) && /(profile|dictionary|bin)\.php$/.test(location.pathname)) {
        document.documentElement.classList.add('m-page');
        var base = document.createElement('base');
        base.target = '_top';
        document.head.appendChild(base);
        return;
    }
    document.addEventListener(
        'click',
        function (e) {
            var a = e.target.closest && e.target.closest('a[href*="profile.php?u="]');
            if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
            e.preventDefault();
            e.stopPropagation();
            var box = document.createElement('dialog');
            box.className = 'm-prof';
            box.innerHTML = '<button type="button" aria-label="Close">\u00d7</button><iframe title="Profile"></iframe>';
            box.querySelector('iframe').src = a.href + '&embed=1';
            box.addEventListener('click', function (ev) {
                if (ev.target === box || ev.target.tagName === 'BUTTON') box.close();
            });
            box.addEventListener('close', function () {
                setTimeout(function () {
                    box.remove();
                }, 260);
            });
            document.body.appendChild(box);
            box.showModal();
        },
        true,
    );
})();

// Video <-> Manga: the browser keeps the old page on screen until the new one is drawn (no blank), then they glide.
addEventListener('pagereveal', function (e) {
    if (!e.viewTransition || !window.navigation || !navigation.activation || !navigation.activation.from) return;
    var was = navigation.activation.from.url,
        R = document.documentElement;
    if (/\/Video\//.test(was) && /\/Manga\//.test(location.pathname)) R.dataset.vt = 'next';
    else if (/\/Manga\//.test(was) && /\/Video\//.test(location.pathname)) R.dataset.vt = 'back';
    e.viewTransition.finished.finally(function () {
        delete R.dataset.vt;
    });
});

// Anything that is un-hidden without an animation of its own pops in; the timeline fills with the accent colour.
(function () {
    var R = document.documentElement;
    function still() {
        return R.classList.contains('nofx') || R.classList.contains('m-still');
    }
    new MutationObserver(function (list) {
        if (still()) return;
        list.forEach(function (m) {
            var e = m.target;
            if (m.oldValue === null || e.hidden || !e.animate || e.matches('#player,#reader,.hmodal,.bmodal,.hubmenu,video,img,.card'))
                return;
            requestAnimationFrame(function () {
                if (e.offsetWidth > 60 && e.offsetHeight > 24 && !e.getAnimations().length)
                    e.animate(
                        [
                            { opacity: 0, scale: 0.9, translate: '0 10px' },
                            { opacity: 1, scale: 1, translate: '0 0' },
                        ],
                        { duration: 300, easing: 'cubic-bezier(.34,1.4,.64,1)' },
                    );
            });
        });
    }).observe(R, { subtree: true, attributes: true, attributeFilter: ['hidden'], attributeOldValue: true });
    function fill() {
        var s = document.getElementById('seek'),
            v = document.getElementById('v');
        if (s && v && v.duration) s.style.setProperty('--p', (s.value / s.max) * 100 + '%');
    }
    ['timeupdate', 'seeked', 'input', 'loadedmetadata'].forEach(function (n) {
        document.addEventListener(
            n,
            function () {
                requestAnimationFrame(fill);
            },
            true,
        );
    });
    document.addEventListener(
        'leavepictureinpicture',
        function (e) {
            // back from the little window
            if (!still())
                e.target.animate(
                    [
                        { opacity: 0, scale: 0.8 },
                        { opacity: 1, scale: 1 },
                    ],
                    { duration: 350, easing: 'cubic-bezier(.22,1,.36,1)' },
                );
        },
        true,
    );
})();

// Every window, menu and panel fades in when it shows up, however it was made. Panels inside player settings glide.
(function () {
    var R = document.documentElement,
        WIN = '[role=dialog],[role=alertdialog],[role=menu],.hmodal,.bmodal,.cmenu';
    function fade(e) {
        if (
            R.classList.contains('nofx') ||
            R.classList.contains('m-still') ||
            !e.animate ||
            !e.isConnected ||
            e.hidden ||
            e.matches('#player,#reader,.hubmenu')
        )
            return;
        if (e.parentElement && e.parentElement.closest('#pset'))
            return e.animate(
                [
                    { opacity: 0, translate: '48px 0' },
                    { opacity: 1, translate: '0 0' },
                ],
                { duration: 280, easing: 'cubic-bezier(.22,1,.36,1)' },
            );
        e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
        var box = e.querySelector(':scope > .mbox');
        if (box)
            box.animate(
                [
                    { opacity: 0, scale: 0.9, translate: '0 16px' },
                    { opacity: 1, scale: 1, translate: '0 0' },
                ],
                { duration: 340, easing: 'cubic-bezier(.22,1,.36,1)' },
            );
    }
    new MutationObserver(function (list) {
        list.forEach(function (m) {
            if (m.type === 'attributes') {
                if (m.oldValue !== null && m.target.matches(WIN + ',#pset *')) fade(m.target);
                return;
            }
            m.addedNodes.forEach(function (n) {
                if (n.nodeType !== 1) return;
                if (n.matches(WIN)) fade(n);
                else if (n.parentElement && n.parentElement.closest('#pset')) n.parentElement.id !== 'pset' || fade(n);
            });
        });
    }).observe(R, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'], attributeOldValue: true });
})();

// The Dictionary and Recycle bin frames are as tall as their content, so the wheel over them scrolls the Settings page.
if (window.frameElement && window.frameElement.classList.contains('m-dict')) {
    addEventListener(
        'wheel',
        function (e) {
            if (e.ctrlKey || e.defaultPrevented) return;
            for (
                var n = e.target;
                n && n !== document.body && n !== document.documentElement;
                n = n.parentElement // a list with its own scrollbar keeps the wheel
            )
                if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return;
            e.preventDefault();
            parent.scrollBy(0, e.deltaY * (e.deltaMode === 1 ? 32 : 1));
        },
        { passive: false },
    );
}

// Closing: every window, menu and panel fades out. Done here, not in CSS, because not every browser can fade something being hidden.
(function () {
    var R = document.documentElement,
        WIN = '[role=dialog],[role=alertdialog],[role=menu],.hmodal,.bmodal,.cmenu,dialog,#pset,.hubmenu';
    var busy = new Map(),
        mo;
    function off() {
        return R.classList.contains('nofx') || R.classList.contains('m-still') || R.classList.contains('sm-closing');
    }
    function anim(e, done) {
        var a = e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'ease-out', fill: 'forwards' });
        var box = e.querySelector(':scope > .mbox');
        var b = box && box.animate([{ scale: 1 }, { scale: 0.92 }], { duration: 240, easing: 'ease-in', fill: 'forwards' });
        var end = function () {
            if (!busy.has(e)) return;
            busy.delete(e);
            done();
            a.cancel();
            if (b) b.cancel();
        };
        busy.set(e, end);
        a.onfinish = end;
    }
    // hidden="" or a closed <dialog>: the attribute stays as the page set it, only the picture lingers
    function hiddenNow(e, shown, hide) {
        shown();
        var cs = getComputedStyle(e),
            display = cs.display,
            float = /fixed|absolute/.test(cs.position),
            w = e.offsetWidth;
        hide();
        mo.takeRecords();
        if (e.id === 'player' || e.id === 'reader' || display === 'none' || w < 40 || !(float || e.matches(WIN))) return;
        var was = e.style.display,
            pri = e.style.getPropertyPriority('display'),
            pe = e.style.pointerEvents;
        e.style.setProperty('display', display, 'important');
        e.style.pointerEvents = 'none';
        mo.takeRecords();
        anim(e, function () {
            e.style.setProperty('display', was, pri);
            e.style.pointerEvents = pe;
        });
    }
    mo = new MutationObserver(function (list) {
        list.forEach(function (m) {
            var e = m.target;
            if (m.type === 'attributes') {
                var gone = m.attributeName === 'hidden' ? e.hasAttribute('hidden') : e.tagName === 'DIALOG' && !e.open;
                if (!gone) {
                    if (busy.has(e)) busy.get(e)();
                    return;
                }
                if (off() || busy.has(e) || !e.animate || !e.isConnected) return;
                if (m.attributeName === 'hidden' && m.oldValue === null)
                    hiddenNow(
                        e,
                        function () {
                            e.removeAttribute('hidden');
                        },
                        function () {
                            e.setAttribute('hidden', '');
                        },
                    );
                else if (m.attributeName === 'open')
                    hiddenNow(
                        e,
                        function () {
                            e.setAttribute('open', '');
                        },
                        function () {
                            e.removeAttribute('open');
                        },
                    );
                return;
            }
            m.removedNodes.forEach(function (n) {
                // taken off the page: put it back for the length of the fade
                if (
                    off() ||
                    n.nodeType !== 1 ||
                    n.isConnected ||
                    n.classList.contains('m-ghost') ||
                    !n.matches('.cmenu,.hmodal:not([hidden]),.bmodal:not([hidden]),[role=menu]:not([hidden])') ||
                    !e.isConnected
                )
                    return;
                n.classList.add('m-ghost');
                n.style.pointerEvents = 'none';
                n.setAttribute('inert', '');
                e.appendChild(n);
                mo.takeRecords();
                anim(n, function () {
                    n.remove();
                });
            });
        });
    });
    mo.observe(R, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'open'], attributeOldValue: true });
})();

// Select part of a title, then add it to the dictionary.
(function () {
    var at = location.pathname.match(/^(.*\/)(Video|Manga)\//i);
    if (!at) return;
    var box = null,
        timer = 0;
    function close() {
        if (box) box.remove();
        box = null;
    }
    function show() {
        var s = getSelection(),
            text = String(s).trim();
        var el = s.anchorNode && s.anchorNode.parentElement;
        if (!el || text.length < 2 || text.length > 80 || text.indexOf('\n') >= 0 || el.closest('input,textarea,.hc-c,.m-add'))
            return close();
        close();
        var r = s.getRangeAt(0).getBoundingClientRect();
        box = document.createElement('div');
        box.className = 'm-add';
        [
            ['artist', 'Artist'],
            ['franchise', 'Franchise'],
            ['character', 'Character'],
        ].forEach(function (t) {
            var b = document.createElement('button');
            b.type = 'button';
            b.textContent = 'Add as ' + t[1].toLowerCase();
            b.onpointerdown = function (e) {
                e.preventDefault();
            };
            b.onclick = function () {
                fetch(at[1] + 'Shared/api/dict.php?a=add', { method: 'POST', body: new URLSearchParams({ type: t[0], name: text }) })
                    .then(function (x) {
                        return x.json();
                    })
                    .then(function (d) {
                        box.textContent = d.error || 'Added ' + text;
                        setTimeout(close, 1800);
                    })
                    .catch(function () {
                        box.textContent = 'Could not add it';
                    });
            };
            box.appendChild(b);
        });
        document.body.appendChild(box);
        box.style.left = Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, r.left)) + 'px';
        box.style.top = (r.bottom + box.offsetHeight + 12 < innerHeight ? r.bottom + 8 : r.top - box.offsetHeight - 8) + 'px';
    }
    document.addEventListener('selectionchange', function () {
        clearTimeout(timer);
        timer = setTimeout(function () {
            if (!box || !box.contains(document.activeElement)) show();
        }, 350);
    });
    document.addEventListener(
        'click',
        function (e) {
            // selecting text on a card must not open it
            if (String(getSelection()).trim() && e.target.closest && e.target.closest('.card')) {
                e.preventDefault();
                e.stopPropagation();
            }
        },
        true,
    );
})();
