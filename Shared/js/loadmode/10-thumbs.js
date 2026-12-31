/* ---------------- card pictures (covers, video thumbnails) ---------------- */
var PH = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
var canHover = !!(window.matchMedia && matchMedia('(hover:hover)').matches);
function tmode() {
    var m = cfg().thumbs;
    return m === 'hover' && !canHover ? 'view' : m;
}
function src(url) {
    if (cfg().thumbs === 'normal') return 'src="' + url + '"';
    return 'src="' + PH + '" data-hsrc="' + String(url).replace(/"/g, '%22') + '"';
}
var T = { q: new Set(), act: 0, io: null };
function begin(img) {
    // really start loading this one
    if (!img.isConnected || img._hs) return;
    var u = img.getAttribute('data-hsrc');
    if (!u) return;
    img._hs = 1;
    T.act++;
    img.classList.add('hbusy');
    function done(ok) {
        if (img._hd) return;
        img._hd = 1;
        T.act--;
        img.classList.remove('hbusy');
        img.classList.add(ok ? 'hok' : 'hfail');
        if (!ok) img.classList.add('x');
        pump();
    }
    img.onload = function () {
        if (/^data:/.test(img.currentSrc || img.src)) return;
        done(true);
    };
    img.onerror = function () {
        if (/^data:/.test(img.currentSrc || img.src)) return;
        done(false);
    };
    img.loading = 'eager';
    img.decoding = 'async';
    img.src = u;
}
function pump() {
    var par = cfg().thumbPar || 2;
    while (T.act < par) {
        var best = null,
            bt = 1e9,
            bl = 1e9;
        T.q.forEach(function (im) {
            if (!im.isConnected || im._hs) {
                T.q.delete(im);
                return;
            }
            if (!im._vis) return;
            var r = im.getBoundingClientRect(),
                t = Math.round(r.top / 8); // rows from top to bottom, inside a row from left to right
            if (t < bt || (t === bt && r.left < bl)) {
                best = im;
                bt = t;
                bl = r.left;
            }
        });
        if (!best) break;
        T.q.delete(best);
        begin(best);
    }
}
function reg(img) {
    if (img._hr) return;
    img._hr = 1;
    var m = tmode();
    if (m === 'off' || m === 'hover') return; // hover: started by the mouse (below)
    if (!T.io)
        T.io = new IntersectionObserver(
            function (es) {
                es.forEach(function (e) {
                    var im = e.target;
                    im._vis = e.isIntersecting;
                    if (e.isIntersecting && !im._hs) T.q.add(im);
                });
                pump();
            },
            { rootMargin: '120px' },
        );
    T.io.observe(img);
}
function scan(n) {
    if (n.matches && n.matches('img[data-hsrc]')) reg(n);
    if (n.querySelectorAll) {
        var l = n.querySelectorAll('img[data-hsrc]');
        for (var i = 0; i < l.length; i++) reg(l[i]);
    }
}
if (cfg().thumbs !== 'normal' && window.IntersectionObserver && window.MutationObserver) {
    new MutationObserver(function (ms) {
        for (var i = 0; i < ms.length; i++)
            for (var j = 0; j < ms[i].addedNodes.length; j++) if (ms[i].addedNodes[j].nodeType === 1) scan(ms[i].addedNodes[j]);
    }).observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener(
        'mouseover',
        function (e) {
            if (tmode() !== 'hover') return;
            var c = e.target.closest && e.target.closest('.card');
            var im = c && c.querySelector('img[data-hsrc]');
            if (im && !im._hs) begin(im);
        },
        true,
    );
}
