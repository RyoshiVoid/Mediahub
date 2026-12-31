/* ---------- switcher in the header ---------- */
function ico(n) {
    return '<svg class="ic"><use href="#i-' + n + '"/></svg>';
}
function buildSwitcher() {
    var old = D.querySelector('.hubl');
    if (!old || !cfg.switcher || D.querySelector('.hubsw')) return;
    var w = D.createElement('div');
    w.className = 'hubsw';
    w.setAttribute('role', 'navigation');
    w.setAttribute('aria-label', 'Sections');
    w.innerHTML =
        '<a class="hubsw-me" href="' +
        BP +
        'settings.php#profile" title="Your profile" aria-label="Your profile">' +
        ico('user') +
        '</a>' +
        ['video', 'manga']
            .map(function (s) {
                var on = sec === s;
                return (
                    '<a href="' +
                    (on ? BP + SECT[s].dir : target(s)) +
                    '" data-s="' +
                    s +
                    '" class="' +
                    (on ? 'on' : '') +
                    '" title="' +
                    SECT[s].name +
                    ' (Alt+' +
                    SECT[s].key +
                    ')"' +
                    (on ? ' aria-current="page"' : '') +
                    '>' +
                    ico(SECT[s].icon) +
                    '<span>' +
                    SECT[s].name +
                    '</span></a>'
                );
            })
            .join('');
    old.replaceWith(w);
    var home = D.querySelector('#home, #homeBtn'); // the Hub button takes the old home button's place
    if (home) {
        var a = D.createElement('a');
        a.className = 'hub-first';
        a.href = target('hub');
        a.title = 'Hub (Alt+0)';
        a.setAttribute('aria-label', 'Hub');
        a.innerHTML = ico('layout-grid');
        home.style.display = 'none';
        home.parentNode.insertBefore(a, home);
    }
    if (window.HubAU && HubAU.acct && HubAU.acct.real)
        fetch(BP + 'Shared/api/profile.php?a=people', { credentials: 'same-origin' })
            .then(function (r) {
                return r.json();
            })
            .then(function (d) {
                var me = (d.people || []).filter(function (p) {
                    return p.id === d.me;
                })[0];
                if (me && me.av)
                    w.querySelector('.hubsw-me').innerHTML =
                        '<img alt="" src="' + BP + 'Shared/api/avatar.php?u=' + me.id + '&v=' + me.av + '">';
            })
            .catch(function () {});
}

/* ---------- the menu drawer: navigation, theme, refresh and the section's own actions, in one place ----------
     It is a side sheet on <body> (not inside the header: the header's backdrop-filter would trap a fixed child).
     Sections add their actions with Hub.menu([{icon, label, hint, run}]). "Refresh" fires a cancelable
     'hub:refresh' event: a section that can refresh in place (Video rescans, Manga re-reads the folder) calls preventDefault. */
var menuItems = [],
    menu = null,
    menuBtn = null,
    menuBack = null;
function toast(m) {
    if (window.VIsland) {
        VIsland.notify(m);
        return;
    }
    var t = D.getElementById('toast');
    if (!t) {
        t = D.createElement('div');
        t.id = 'toast';
        t.className = 'toast';
        t.setAttribute('role', 'status');
        D.body.appendChild(t);
    }
    t.textContent = m;
    t.hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(function () {
        t.hidden = true;
    }, 2600);
}
function paintMenu() {
    if (!menu) return;
    var box = menu.querySelector('.hd-own'),
        lbl = menu.querySelector('.hd-ownlbl');
    box.innerHTML = '';
    lbl.hidden = box.hidden = !menuItems.length;
    menuItems.forEach(function (it, i) {
        var b = D.createElement('button');
        b.type = 'button';
        b.className = 'hm-act' + (it.on && it.on() ? ' on' : '');
        b.dataset.i = i;
        b.innerHTML = ico(it.icon || 'sparkle') + '<span></span>' + (it.hint ? '<em></em>' : '');
        b.querySelector('span').textContent = it.label;
        if (it.hint) b.querySelector('em').textContent = it.hint;
        box.appendChild(b);
    });
    var t = theme();
    menu.querySelectorAll('.hd-theme button').forEach(function (b) {
        b.classList.toggle('on', b.dataset.t === cfg.theme);
        b.setAttribute('aria-pressed', String(b.dataset.t === cfg.theme));
    });
    var fx = menu.querySelector('.hd-fx');
    fx.classList.toggle('on', !!cfg.motion);
    fx.setAttribute('aria-checked', String(!!cfg.motion));
    menu.querySelector('.hd-theme').title = 'Showing: ' + t;
}
function closeMenu(keepFocus) {
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    H.classList.remove('hm-on');
    menuBtn && menuBtn.setAttribute('aria-expanded', 'false');
    if (!keepFocus && menuBack && menuBack.focus) {
        try {
            menuBack.focus({ preventScroll: true });
        } catch (x) {
            menuBack.focus();
        }
    }
}
function openMenu() {
    if (!menu) return;
    menuBack = D.activeElement;
    paintMenu();
    menu.hidden = false;
    H.classList.add('hm-on');
    menuBtn && menuBtn.setAttribute('aria-expanded', 'true');
    var body = menu.querySelector('.hd-body');
    if (body) body.scrollTop = 0;
    setTimeout(function () {
        var f = menu.querySelector('.hm-go.on') || menu.querySelector('.hm-go');
        if (f) {
            try {
                f.focus({ preventScroll: true });
            } catch (x) {
                f.focus();
            }
        }
    }, 40);
}
function buildDrawer() {
    var head = D.querySelector('header.glass, .mhead, .hubbar');
    if (!head || D.getElementById('hubmenu')) return;
    var right = head.querySelector('.hright') || head;
    menuBtn = D.createElement('button');
    menuBtn.id = 'hubmenuBtn';
    menuBtn.type = 'button';
    menuBtn.className = 'hubmenu-btn';
    menuBtn.title = 'Menu';
    menuBtn.setAttribute('aria-label', 'Menu');
    menuBtn.setAttribute('aria-haspopup', 'dialog');
    menuBtn.setAttribute('aria-expanded', 'false');
    menuBtn.setAttribute('aria-controls', 'hubmenu');
    menuBtn.innerHTML = ico('menu');
    right.appendChild(menuBtn);

    var here =
        sec === 'video' || sec === 'manga'
            ? SECT[sec]
            : {
                  name: sec === 'settings' ? 'Settings' : sec === 'bin' ? 'Recycle bin' : 'Media Hub',
                  icon: sec === 'settings' ? 'settings' : sec === 'bin' ? 'trash-2' : 'layout-grid',
              };
    var go = function (href, icon, label, key, on) {
        return (
            '<a class="hm-go' +
            (on ? ' on' : '') +
            '" href="' +
            href +
            '"' +
            (on ? ' aria-current="page"' : '') +
            '>' +
            ico(icon) +
            '<span>' +
            label +
            '</span>' +
            (key ? '<em>' + key + '</em>' : '') +
            '</a>'
        );
    };
    var binSec = sec === 'manga' ? 'manga' : 'videos';
    menu = D.createElement('div');
    menu.id = 'hubmenu';
    menu.className = 'hubmenu';
    menu.hidden = true;
    menu.innerHTML =
        '<div class="hm-scrim"></div>' +
        '<aside class="hdrawer" role="dialog" aria-modal="true" aria-label="Menu">' +
        '<div class="hd-head"><span class="hd-logo">' +
        ico('play') +
        '</span><b>Media Hub</b></div>' +
        '<div class="hd-body">' +
        '<nav class="hd-list" aria-label="Sections">' +
        go(target('hub'), 'layout-grid', 'Hub', '', sec === 'hub') +
        ['video', 'manga']
            .map(function (s) {
                return (
                    go(sec === s ? BP + SECT[s].dir : target(s), SECT[s].icon, SECT[s].name, '', sec === s) +
                    '<button type="button" class="hm-go hm-up ownonly" data-accept="' +
                    (s === 'manga' ? '.cbz,.zip' : 'video/*,.mkv,.ts') +
                    '">' +
                    ico('upload') +
                    '<span>Upload</span><em>' +
                    SECT[s].name +
                    '</em></button>'
                );
            })
            .join('') +
        '<span class="hd-sep" aria-hidden="true"></span>' +
        go(BP + 'settings.php#dictionary', 'book-open', 'Dictionary', '', false) +
        (sec === 'video' || sec === 'manga'
            ? '<button type="button" class="hm-go hm-bin ownonly" data-bin="' +
              binSec +
              '">' +
              ico('trash-2') +
              '<span>Recycle bin</span></button>'
            : go(BP + 'settings.php#bin', 'trash-2', 'Recycle bin', '', false)) +
        go(BP + 'settings.php#profile', 'user', 'Profile', '', false) +
        go(target('settings'), 'settings', 'Settings', '', sec === 'settings') +
        '</nav>' +
        '<p class="hd-lbl hd-ownlbl" hidden>' +
        (sec === 'video' || sec === 'manga' ? 'In ' + here.name : 'This page') +
        '</p><div class="hd-list hd-own" hidden></div>' +
        '<p class="hd-lbl">Look</p>' +
        '<div class="hd-row"><span>' +
        ico('sun-moon') +
        'Theme</span><span class="hd-seg hd-theme" role="group" aria-label="Theme"><button type="button" data-t="dark">Dark</button><button type="button" data-t="light">Light</button><button type="button" data-t="auto">Auto</button></span></div>' +
        '<div class="hd-row"><span>' +
        ico('sparkles') +
        'Animations</span><button type="button" class="tog hd-fx" role="switch" aria-label="Animations"></button></div>' +
        '<div class="hd-list"><button type="button" class="hm-act hm-reload">' +
        ico('refresh-cw') +
        '<span>Refresh</span><em>' +
        (sec === 'video' ? 'looks for new videos' : sec === 'manga' ? 'reads the folder again' : 'reloads the page') +
        '</em></button></div>' +
        '</div><button type="button" class="hd-x" aria-label="Close menu">' +
        ico('menu') +
        '<span>Menu</span></button></aside>';
    D.body.appendChild(menu);

    // on the hub (computer) the side panel IS the menu: its Menu button tucks it away and brings it back
    var panel = D.body.matches('.hub:not(.settings):not(.dictpage):not(.profilepage):not(.binpage)') && head.classList.contains('hubbar');
    var wide = window.matchMedia && matchMedia('(min-width:900px)');
    if (panel && ls('hub_tucked') === '1') H.classList.add('hub-tucked');
    menuBtn.onclick = function () {
        if (!(panel && wide && wide.matches)) {
            menu.hidden ? openMenu() : closeMenu();
            return;
        }
        var tuck = !H.classList.contains('hub-tucked'),
            still = H.classList.contains('nofx') || H.classList.contains('m-still') || !head.animate;
        var flip = function () {
            H.classList.toggle('hub-tucked', tuck);
            ls('hub_tucked', tuck ? '1' : null);
            if (!still)
                head.animate([{ translate: '110% 0' }, { translate: '0 0' }], { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' });
        };
        if (still) flip();
        else head.animate([{ translate: '0 0' }, { translate: '110% 0' }], { duration: 180, easing: 'ease-in' }).onfinish = flip;
    };
    menu.querySelector('.hm-scrim').onclick = function () {
        closeMenu();
    };
    menu.querySelector('.hd-x').onclick = function () {
        closeMenu();
    };
    menu.addEventListener('click', function (e) {
        var t = e.target.closest('button,a');
        if (!t) return;
        if (t.dataset.t) {
            set({ theme: t.dataset.t });
            paintMenu();
            return;
        }
        if (t.classList.contains('hd-fx')) {
            set({ motion: !cfg.motion });
            paintMenu();
            return;
        }
        if (t.classList.contains('hm-reload')) {
            closeMenu(true);
            var ev;
            try {
                ev = new CustomEvent('hub:refresh', { cancelable: true });
            } catch (x) {
                ev = null;
            }
            if (!ev || dispatchEvent(ev)) location.reload(); // nobody refreshed in place: reload the page
            return;
        }
        if (t.classList.contains('hm-bin')) {
            closeMenu(true);
            e.preventDefault();
            if (window.HubSettings) window.HubSettings.open('#bin');
            else location.href = target('settings') + '#bin';
            return;
        }
        if (t.classList.contains('hm-up')) {
            e.preventDefault();
            closeMenu(true);
            if (window.HubUpload) window.HubUpload.pick(t.dataset.accept || '', t.querySelector('span'));
            return;
        }
        if (t.dataset.i != null) {
            var it = menuItems[+t.dataset.i];
            closeMenu(true);
            if (it && it.run) it.run();
            return;
        }
        if (t.classList.contains('hm-go')) closeMenu(true);
    });
    menu.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            closeMenu();
            return;
        }
        var it = [].slice.call(menu.querySelectorAll('.hdrawer a,.hdrawer button')).filter(function (x) {
            return x.offsetParent !== null;
        });
        if (e.key === 'Tab' && it.length) {
            // keep the keyboard inside the open drawer
            var i0 = it.indexOf(D.activeElement);
            if (e.shiftKey && i0 <= 0) {
                it[it.length - 1].focus();
                e.preventDefault();
            } else if (!e.shiftKey && i0 === it.length - 1) {
                it[0].focus();
                e.preventDefault();
            }
            return;
        }
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        var i = it.indexOf(D.activeElement),
            n = i < 0 ? 0 : e.key === 'ArrowDown' ? (i + 1) % it.length : (i - 1 + it.length) % it.length;
        it[n] && it[n].focus();
        e.preventDefault();
    });
    addEventListener('hub:change', paintMenu);
    paintMenu();
}
function addMenu(items) {
    menuItems = menuItems.concat(items || []);
    paintMenu();
}

D.addEventListener('DOMContentLoaded', function () {
    applyTheme();
    buildSwitcher();
    buildDrawer();
    if (D.body)
        new MutationObserver(function () {
            fromSection(D.body.classList.contains('light-mode') ? 'light' : 'dark');
        }).observe(D.body, { attributes: true, attributeFilter: ['class'] });
});
