/* Media Hub - guard layer (sign-in redirect, privacy blur, panic key). Loaded in <head> of every page by au_head() in Shared/authlib.php.
   - fetch wrapper: when the server says "Sign in first" (session ended) the page is reloaded, which shows the sign-in page.
   - privacy blur: pictures blur until pointed at / tapped (per device, Settings > Privacy mode).
   - panic: the ` key (backquote) or the round button blanks everything at once: videos pause, the tab title changes. Any key / tap brings it back.*/
(function () {
    'use strict';
    var D = document,
        R = D.documentElement,
        AU = window.HubAU || { on: false, api: 'Shared/api/auth.php' };
    function ls(k, v) {
        try {
            if (v === undefined) return localStorage.getItem(k);
            localStorage.setItem(k, v);
        } catch (e) {}
        return null;
    }
    function el(t, c, h) {
        var e = D.createElement(t);
        if (c) e.className = c;
        if (h != null) e.innerHTML = h;
        return e;
    }
    var esc = function (s) {
        return String(s).replace(/[&<>"]/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    };

    function sameOrigin(u) {
        try {
            return new URL(u, location.href).origin === location.origin;
        } catch (e) {
            return false;
        }
    }
    var _fetch = window.fetch ? window.fetch.bind(window) : null;
    if (_fetch)
        window.fetch = function (input, init) {
            var url = typeof input === 'string' ? input : (input && input.url) || '';
            return _fetch(input, init).then(function (r) {
                if (r.status !== 401 || !sameOrigin(url)) return r;
                return r
                    .clone()
                    .json()
                    .then(function (d) {
                        if (d && d.locked) {
                            location.reload();
                        }
                        return r;
                    })
                    .catch(function () {
                        return r;
                    });
            });
        };
    window.HubGuard = {};

    /* ---------- privacy blur ---------- */
    function privOn() {
        var v = ls('hub_priv');
        return v === '1';
    }
    function applyPriv() {
        R.classList.toggle('hub-priv', privOn());
        var b = +ls('hub_privblur');
        R.style.setProperty('--priv-blur', (b >= 4 && b <= 40 ? b : 18) + 'px');
        if (btnEye) btnEye.classList.toggle('on', privOn());
    }
    function setPriv(on) {
        ls('hub_priv', on ? '1' : '0');
        applyPriv();
    }
    window.HubPrivacy = { get: privOn, set: setPriv, apply: applyPriv };
    /* touch screens have no hover: a tap shows a picture for a few seconds */
    D.addEventListener(
        'click',
        function (e) {
            if (!privOn()) return;
            var t = e.target && e.target.closest ? e.target.closest('img,video,.th,.cover,.im') : null;
            if (!t) return;
            t.classList.add('priv-show');
            clearTimeout(t._ps);
            t._ps = setTimeout(function () {
                t.classList.remove('priv-show');
            }, 4000);
        },
        true,
    );

    /* ---------- panic ---------- */
    var cover = null,
        title0 = '',
        btnEye = null;
    function panic() {
        if (cover) return unpanic();
        D.querySelectorAll('video,audio').forEach(function (m) {
            try {
                m.pause();
                m.muted = true;
            } catch (e) {}
        });
        title0 = D.title;
        D.title = 'New Tab';
        cover = el('div', 'au-panic');
        cover.tabIndex = 0;
        (D.body || R).appendChild(cover);
        cover.focus();
        cover.addEventListener('dblclick', unpanic);
    }
    function unpanic() {
        if (!cover) return;
        cover.remove();
        cover = null;
        D.title = title0 || D.title;
    }
    window.HubPanic = panic;
    addEventListener(
        'keydown',
        function (e) {
            var t = e.target,
                typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
            if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyP') {
                e.preventDefault();
                setPriv(!privOn());
                return;
            }
            if (e.code === 'Backquote' && !e.altKey && !e.ctrlKey && !e.metaKey && !typing) {
                e.preventDefault();
                e.stopPropagation();
                panic();
            }
        },
        true,
    );

    /* ---------- the two small buttons ---------- */
    function ui() {
        applyPriv();
        if (ls('hub_privbtn') !== '0' && !D.querySelector('.au-quick')) {
            var q = el('div', 'au-quick');
            btnEye = el(
                'button',
                'au-q',
                '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>',
            );
            btnEye.title = 'Privacy mode: blur pictures (Alt+P)';
            btnEye.setAttribute('aria-label', 'Privacy mode');
            btnEye.onclick = function () {
                setPriv(!privOn());
            };
            var bp = el(
                'button',
                'au-q',
                '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
            );
            bp.title = 'Hide everything now ( ` key )';
            bp.setAttribute('aria-label', 'Hide everything');
            bp.onclick = panic;
            q.appendChild(btnEye);
            q.appendChild(bp);
            (D.body || R).appendChild(q);
            applyPriv();
        }
    }
    /* nobody touching the page: the moving background stops (Background quality: Smooth after 60 s, Eco after 15 s, Full never) and starts again on the next move / key / scroll */
    var lastIn = Date.now(),
        idle = false;
    ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(function (t) {
        addEventListener(
            t,
            function () {
                lastIn = Date.now();
                if (idle) {
                    idle = false;
                    R.classList.remove('hub-idle');
                }
            },
            { passive: true, capture: true },
        );
    });
    setInterval(function () {
        var q = window.Hub && window.Hub.cfg && window.Hub.cfg.bgq,
            lim = q === 'eco' ? 15000 : q === 'full' ? 0 : 60000;
        if (lim && !idle && Date.now() - lastIn > lim) {
            idle = true;
            R.classList.add('hub-idle');
        }
    }, 3000);
    /* window hidden or not focused: keep background work paused (guard.css) */
    function away() {
        R.classList.toggle('hub-away', D.hidden || !D.hasFocus());
    }
    D.addEventListener('visibilitychange', away);
    addEventListener('blur', away);
    addEventListener('focus', away);
    away();
    var pm = ls('hub_perf');
    if (pm === 'lite' || pm === 'max') {
        R.classList.add('perf-' + pm);
        if (pm === 'lite') R.classList.add('nofx');
    }
    applyPriv();
    if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', ui);
    else ui();
})();
