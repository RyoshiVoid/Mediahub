/* ---------- 14 small panes -> 6 tabs. Every old pane becomes a section inside its tab (old links like #system still work) ---------- */
var byId = {},
    ALIAS = {};
panes.push({
    id: 'library',
    icon: 'film',
    title: 'Library folders',
    sub: 'Show videos or manga from any folder of this computer, not only storage/.',
    build: function () {
        var b = el('button', { type: 'button', class: 'btn' }, 'Add or remove folders');
        b.onclick = function () {
            location.href = 'folders.php' + (document.documentElement.classList.contains('embed') ? '?embed=1' : '');
        };
        var list = el('div', {});
        var line = function (text) {
            var d = document.createElement('div');
            d.textContent = text;
            return d;
        };
        fetch('folders.php?list=1')
            .then(function (r) {
                return r.json();
            })
            .then(async function (all) {
                var sizes = [];
                all.forEach(function (f) {
                    var row = line(f.name + ' · ' + f.kind);
                    row.style.cssText = 'padding:10px 0;border-bottom:1px solid rgba(128,128,128,.25);overflow-wrap:anywhere';
                    var sm = document.createElement('small');
                    sm.style.cssText = 'display:block;opacity:.65';
                    sm.textContent = f.path + (f.added ? '' : ' · in storage/');
                    row.appendChild(sm);
                    list.appendChild(row);
                    sizes.push([sm, f.path]);
                });
                if (!all.length) list.appendChild(line('No folders yet.'));
                for (var i = 0; i < sizes.length; i++) {
                    // one at a time, so the server stays free
                    var d = await (await fetch('folders.php?size=' + encodeURIComponent(sizes[i][1]))).json();
                    if (d.error) continue;
                    var n = d.bytes,
                        u = 0;
                    while (n >= 1024 && u < 4) {
                        n /= 1024;
                        u++;
                    }
                    sizes[i][0].textContent +=
                        ' · ' + (d.more ? 'over ' : '') + n.toFixed(u ? 1 : 0) + ' ' + ['B', 'KB', 'MB', 'GB', 'TB'][u];
                }
            })
            .catch(function () {
                list.appendChild(line('Could not load the folder list.'));
            });
        return [el('div', {}, [list, b])];
    },
});
panes.forEach(function (p) {
    byId[p.id] = p;
});
var GROUPS = [
    {
        id: 'appearance',
        icon: 'palette',
        title: 'Appearance',
        sub: 'Theme, colour and the size of things, plus motion and speed.',
        parts: [
            ['appearance', 'Look'],
            ['animations', 'Animations'],
            ['speed', 'Speed'],
        ],
    },
    {
        id: 'browsing',
        icon: 'film',
        title: 'Video & Manga',
        sub: 'How you move around, and the player and reader defaults.',
        parts: [
            ['navigation', 'Moving around'],
            ['video', 'Video player'],
            ['conv', 'Conversion & copies'],
            ['manga', 'Manga reader'],
        ],
    },
    {
        id: 'slow',
        icon: 'upload',
        title: 'Connection',
        sub: 'Smaller files and lighter loading for a slow line.',
        parts: [
            ['remote', 'Data saver'],
            ['loading', 'Loading (this device)'],
        ],
    },
    {
        id: 'protect',
        icon: 'shield-check',
        title: 'Security & Privacy',
        sub: "Your account, everyone else's, and a blur for when people can see your screen.",
        parts: [
            ['accounts', 'Accounts'],
            ['privacy', 'Privacy mode'],
        ],
    },
    {
        id: 'devices',
        icon: 'smartphone',
        title: 'Library',
        sub: 'Your library folders, what this browser remembers, backups, resets, and syncing between devices.',
        parts: [
            ['library', 'Library folders'],
            ['device', 'This device'],
            ['sync', 'Sync between devices'],
        ],
    },
    {
        id: 'about',
        icon: 'info',
        title: 'About & System',
        sub: 'System check, shortcuts and version.',
        parts: [
            ['system', 'System'],
            ['about', 'About'],
        ],
    },
];
function ownOnly(e) {
    if (e && e.classList) e.classList.add('ownonly');
    return e;
} // roles.css hides it from members and guests (the server refuses them too)
var ROLE = (window.HubAU && HubAU.acct && HubAU.acct.role) || 'owner',
    OWNER_ONLY = { conv: 1, system: 1, library: 1 }; // panes about storage and how the server works: only the owner sees them (the data saver, loading and look settings are everybody's own)
GROUPS.forEach(function (g) {
    g.parts = g.parts.filter(function (pt) {
        return byId[pt[0]] && (ROLE === 'owner' || !OWNER_ONLY[pt[0]]);
    });
    g.parts.forEach(function (pt) {
        ALIAS[pt[0]] = [g.id, 'sec-' + pt[0]];
    });
});
GROUPS = GROUPS.filter(function (g) {
    return g.parts.length;
});
GROUPS.forEach(function (g) {
    g.raw = true;
    g.onopen = function () {
        g.parts.forEach(function (pt) {
            if (byId[pt[0]].onopen) byId[pt[0]].onopen();
        });
    };
    g.build = function () {
        var out = [];
        if (g.parts.length > 1) {
            var jump = el('div', { class: 'setjump' });
            g.parts.forEach(function (pt, i) {
                var jb = el('button', { type: 'button', class: i === 0 ? 'on' : '' }, pt[1]);
                jb.setAttribute('data-sec', 'sec-' + pt[0]);
                jb.onclick = function () {
                    Array.prototype.forEach.call(jump.querySelectorAll('button'), function (b) {
                        b.classList.toggle('on', b === jb);
                    });
                    Array.prototype.forEach.call(jump.parentNode.querySelectorAll('.setpart'), function (d, n) {
                        d.classList.toggle('on', n === i);
                    });
                };
                jump.appendChild(jb);
            });
            out.push(jump);
        }
        g.parts.forEach(function (pt) {
            var p = byId[pt[0]],
                items = p.build(),
                plain = items.length && items[0].className === 'panel';
            var part = el('div', { class: 'setpart' + (out.length && out[out.length - 1].className !== 'setjump' ? '' : ' on') }, [
                el('h3', { class: 'setsec', id: 'sec-' + p.id }, pt[1]),
                el('p', { class: 'setsecsub' }, p.sub),
            ]);
            if (plain)
                items.forEach(function (n) {
                    part.appendChild(n);
                });
            else {
                var w = el('div', { class: 'panel' });
                items.forEach(function (n) {
                    w.appendChild(n);
                });
                part.appendChild(w);
            }
            out.push(part);
        });
        return out;
    };
});
panes = GROUPS;
