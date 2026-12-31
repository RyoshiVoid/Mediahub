/* ---------- section helpers ---------- */
var SECT = {
    video: { name: 'Video', icon: 'film', dir: 'Video/', key: 1 },
    manga: { name: 'Manga', icon: 'book-open', dir: 'Manga/', key: 2 },
};
function section(at) {
    var p = (at || location.pathname).toLowerCase(),
        b = BP.toLowerCase();
    if (p.indexOf(b + 'video/') === 0) return 'video';
    if (p.indexOf(b + 'manga/') === 0) return 'manga';
    if (p.indexOf(b + 'bin.php') === 0) return 'bin';
    return /settings\.php$/.test(p) ? 'settings' : 'hub';
}
var sec = section();
function target(s) {
    if (s === 'hub') return BP + 'index.php?home=1';
    if (s === 'settings') return BP + 'settings.php';
    if (s === 'bin') return BP + 'bin.php';
    var root = BP + SECT[s].dir,
        last = cfg.restore ? ls('hub_last_' + s) : null;
    return last && last.toLowerCase().indexOf(root.toLowerCase()) === 0 ? last : root;
}
function remember() {
    // where you are in Video / Manga, so switching back puts you right there
    if (sec !== 'video' && sec !== 'manga') return;
    ls('hub_last_' + sec, location.pathname + location.search + location.hash);
    ls('hub_lastsec', sec);
}

/* ---------- theme ---------- */
var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : { matches: false };
function theme() {
    return cfg.theme === 'auto' ? (mq.matches ? 'light' : 'dark') : cfg.theme;
}
function palette() {
    // the chosen theme; the menu's Dark / Light button falls back to the plain one of that kind
    var t = theme(),
        find = function (id) {
            return THEMES.filter(function (p) {
                return p[0] === id;
            })[0];
        },
        p = find(cfg.palette);
    return p && p[2] === t ? p : find(t === 'light' ? 'light' : 'black');
}
function applyTheme() {
    var t = theme();
    if (H.dataset.theme !== t) H.dataset.theme = t;
    ls('vt', t);
    ls('manga_theme', t); // the keys Video and Manga read
    if (D.body) D.body.classList.toggle('light-mode', t === 'light');
    var m = D.querySelector('meta[name=theme-color]');
    if (m) m.content = palette()[4];
    applyStyle();
}
var lastLook = null;
function crossfade() {
    // a new theme, accent or font melts in
    var look = [cfg.palette, theme(), cfg.accent, cfg.font].join();
    if (lastLook && look !== lastLook && cfg.motion && !H.classList.contains('m-still')) {
        H.classList.add('m-theming');
        setTimeout(function () {
            H.classList.remove('m-theming');
        }, 450);
    }
    lastLook = look;
}

/* ---------- accent, card size ---------- */
function rgb2hsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    var mx = Math.max(r, g, b),
        mn = Math.min(r, g, b),
        l = (mx + mn) / 2,
        h = 0,
        s = 0,
        d = mx - mn;
    if (d) {
        s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
        h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
        h /= 6;
    }
    return { h: h, s: s, l: l };
}
function hsl2hex(h, s, l) {
    function f(p, q, t) {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
    }
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s,
        p = 2 * l - q,
        c = [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)];
    return (
        '#' +
        c
            .map(function (x) {
                var n = Math.round(x * 255).toString(16);
                return n.length < 2 ? '0' + n : n;
            })
            .join('')
    );
}
function accent(shift) {
    // dark colours are lightened: the sections print black text on the accent
    var m = /^#?([0-9a-f]{6})$/i.exec(cfg.accent || ''),
        n = parseInt(m ? m[1] : DEF.accent.slice(1), 16),
        o = rgb2hsl((n >> 16) & 255, (n >> 8) & 255, n & 255);
    if (o.l < 0.3) o.l = 0.42;
    return hsl2hex(o.h, o.s, Math.max(0, Math.min(1, o.l + (shift || 0))));
}
var DENS = {
    video: { compact: ['120px', '200px'], large: ['190px', '340px'] },
    manga: { compact: ['105px', '160px'], large: ['175px', '270px'] },
};
var GAPS = { tight: '8px', normal: '14px', airy: '22px' };
var style = D.createElement('style');
style.id = 'hub-style';
(D.head || H).appendChild(style);
function applyStyle() {
    if (!style) return;
    var a = accent(),
        css =
            ':root,html body,html body.light-mode{--acc:' +
            a +
            '!important;--accent:' +
            a +
            '!important;--accent-hover:' +
            accent(-0.08) +
            '!important;--hub-acc:' +
            a +
            '!important}';
    var d = DENS[sec] && DENS[sec][cfg.density];
    if (d) css += 'html{--min:' + d[0] + '!important}@media(min-width:700px){html{--min:' + d[1] + '!important}}';
    var v = [
        '--hub-gap:' + (GAPS[cfg.gap] || GAPS.normal),
        '--hub-clamp:' + num(cfg.titles, 0, 3, 2),
        '--hub-blur:' + num(cfg.blur, 0, 40, 16) + 'px',
        '--hub-glass:' + num(cfg.glass, 30, 100, 72) + '%',
        '--hub-bgc1:' + cfg.bgc1,
        '--hub-bgc2:' + cfg.bgc2,
    ];
    TAGK.forEach(function (k) {
        var c = cfg.tagColors[k[0]];
        v.push('--k-' + k[0] + ':' + (/^#[0-9a-f]{6}$/i.test(c || '') ? c : k[3]));
    });
    var p = palette(),
        c = ['bg', 'chrome', 'surface', 'panel', 'tile', 'hover', 'border'].map(function (n, i) {
            return '--claude-' + n + ':' + p[i + 3];
        });
    c.push(
        '--claude-panel-soft:' + p[5],
        '--claude-selected:' + p[7],
        '--claude-bubble:' + p[6],
        '--claude-control:' + p[4],
        '--claude-border-strong:' + p[7],
    );
    var font =
        FONTS.filter(function (f) {
            return f[0] === cfg.font;
        })[0] || FONTS[0];
    css +=
        'html:root[data-theme],html:root[data-theme] body{' +
        c.join(';') +
        '}html:root,html:root body{--font-ui:' +
        font[2] +
        '}html{font-size:' +
        cfg.fsize +
        '%}';
    style.textContent = css + 'html:root{' + v.join(';') + '}'; // html:root outranks the plain :root defaults of the stylesheets that load after this tag
}
function applyClasses() {
    H.classList.toggle('nofx', !cfg.motion);
    ['cards', 'tabs', 'caret', 'comment', 'title', 'open', 'press', 'dialog', 'menu', 'speed', 'pop', 'count'].forEach(function (k) {
        H.dataset['m' + k] = cfg['a' + k[0].toUpperCase() + k.slice(1)];
    });
    var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    H.classList.toggle('m-still', cfg.aMode === 'reduced' || (cfg.aMode === 'system' && calm));
    ['gradient', 'plain'].forEach(function (b) {
        H.classList.toggle('bg-' + b, cfg.bg === b);
    });
    ['glass', 'solid', 'outline'].forEach(function (t) {
        H.classList.toggle('tag-' + t, (cfg.tagLook || 'glass') === t);
    });
    H.classList.toggle('notitles', +cfg.titles === 0);
    H.classList.toggle('nocounts', !cfg.tagCounts);
    H.classList.toggle('noblur', +cfg.blur === 0);
    [
        ['anBg', 'bg'],
        ['anRing', 'ring'],
        ['anCardHl', 'cardhl'],
        ['anMq', 'mq'],
        ['anPage', 'page'],
        ['anZoom', 'zoom'],
        ['anSkel', 'skel'],
        ['anUi', 'ui'],
        ['anCards', 'cards'],
    ].forEach(function (p) {
        H.classList.toggle('an-' + p[1] + '-off', !cfg[p[0]]);
    });
    H.classList.remove('bg-moving'); // nothing moves behind the page any more
    ['full', 'smooth', 'eco'].forEach(function (q) {
        H.classList.toggle('bgq-' + q, cfg.bgq === q);
    });
}
function apply() {
    crossfade();
    applyTheme();
    applyStyle();
    applyClasses();
}
function fire() {
    try {
        dispatchEvent(new CustomEvent('hub:change', { detail: cfg }));
    } catch (e) {}
}
function set(patch) {
    Object.assign(cfg, patch);
    save();
    apply();
    fire();
}
function reset() {
    cfg = Object.assign({}, DEF, { tagColors: {} });
    window.Hub.cfg = cfg;
    ls(KEY, null);
    ls('hubfx', null);
    apply();
    fire();
}

if (/[?&]embed=1/.test(location.search)) H.classList.add('embed');
H.classList.add('hubjs');
apply();
/* Back / Forward: the browser may hand back the OLD page (bfcache) with the old look - and another tab may change the look: re-read what is saved */
function reread() {
    var s = null;
    try {
        s = JSON.parse(ls(KEY) || 'null');
    } catch (e) {}
    if (!s || typeof s !== 'object') return;
    cfg = Object.assign({}, DEF, s);
    norm();
    window.Hub.cfg = cfg;
    apply();
    fire();
}
addEventListener('pageshow', function (e) {
    if (e.persisted) reread();
});
addEventListener('storage', function (e) {
    if (e.key === KEY) reread();
});
if (!D.querySelector('link[rel~=icon]')) {
    var fi = D.createElement('link');
    fi.rel = 'icon';
    fi.href =
        'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 32 32%22%3E%3Cpath fill=%22%236f9bf5%22 fill-rule=%22evenodd%22 d=%22M10 3h12a7 7 0 0 1 7 7v12a7 7 0 0 1-7 7H10a7 7 0 0 1-7-7V10a7 7 0 0 1 7-7zm3 8.2v9.6c0 .9 1 1.5 1.8 1l7.7-4.8c.7-.5.7-1.5 0-2l-7.700-4.800c-.8-.500-1.800.100-1.800 1z%22/%3E%3C/svg%3E';
    (D.head || H).appendChild(fi);
}
if (mq.addEventListener)
    mq.addEventListener('change', function () {
        if (cfg.theme === 'auto') applyTheme();
    });

/* a theme button inside Video / Manga becomes the new global theme */
function fromSection(t) {
    if (t && t !== theme()) {
        cfg.theme = t;
        save();
        applyTheme();
        fire();
    }
}
new MutationObserver(function () {
    fromSection(H.dataset.theme);
}).observe(H, { attributes: true, attributeFilter: ['data-theme'] });
