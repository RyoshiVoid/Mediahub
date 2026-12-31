/* Small pills in the bottom-left corner for things the server does in the background (library scan, reading video info ...).
   Jobs.set(id, title, {sub, pct}) shows / updates one, Jobs.done(id, text, ms) turns it into a short "done" note, Jobs.clear(id) removes it. */
(function () {
    var box = null,
        timers = {};
    var esc = function (s) {
        return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    };
    function host() {
        if (!box) {
            box = document.createElement('div');
            box.id = 'jobs';
            box.setAttribute('aria-live', 'polite');
            document.body.appendChild(box);
        }
        return box;
    }
    function node(id) {
        var n = host().querySelector('[data-job="' + id + '"]');
        if (!n) {
            n = document.createElement('div');
            n.className = 'job';
            n.dataset.job = id;
            host().appendChild(n);
        }
        return n;
    }
    function set(id, title, o) {
        o = o || {};
        if (window.VIsland && VIsland.job) {
            VIsland.job(id, title, { sub: o.sub, pct: o.pct });
            return;
        } // the island's capsule shows it
        clearTimeout(timers[id]);
        var n = node(id);
        n.classList.remove('ok');
        n.innerHTML =
            '<b>' +
            esc(title) +
            '</b>' +
            (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') +
            (o.pct != null ? '<span class="jb"><i style="width:' + Math.max(2, Math.min(100, o.pct)) + '%"></i></span>' : '');
    }
    function clear(id) {
        if (window.VIsland && VIsland.jobClear) VIsland.jobClear(id);
        clearTimeout(timers[id]);
        var n = box && box.querySelector('[data-job="' + id + '"]');
        if (n) n.remove();
    }
    function done(id, text, ms) {
        if (window.VIsland && VIsland.jobDone) {
            VIsland.jobDone(id, text, ms);
            return;
        }
        clearTimeout(timers[id]);
        var n = node(id);
        n.classList.add('ok');
        n.innerHTML = '<b>' + esc(text) + '</b>';
        timers[id] = setTimeout(function () {
            clear(id);
        }, ms || 4500);
    }
    window.Jobs = { set: set, done: done, clear: clear };
})();
