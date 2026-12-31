/* ---------- controls ---------- */
function seg(opts, get, set) {
    var w = el('div', { class: 'seg' }),
        bs = opts.map(function (o) {
            return el(
                'button',
                {
                    type: 'button',
                    onclick: function () {
                        set(o[0]);
                        refreshAll();
                        say('Saved');
                    },
                },
                o[1],
            );
        });
    bs.forEach(function (b) {
        w.appendChild(b);
    });
    refreshers.push(function () {
        var v = String(get());
        bs.forEach(function (b, i) {
            b.classList.toggle('on', String(opts[i][0]) === v);
        });
    });
    return w;
}
function toggle(get, set) {
    var b = el('button', {
        type: 'button',
        class: 'tog',
        role: 'switch',
        onclick: function () {
            set(!get());
            refreshAll();
            say('Saved');
        },
    });
    refreshers.push(function () {
        var on = !!get();
        b.classList.toggle('on', on);
        b.setAttribute('aria-checked', on);
    });
    return b;
}
function range(min, max, step, get, set, fmt, typeable) {
    var r = el('input', { type: 'range', min: min, max: max, step: step }),
        out = typeable ? el('input', { type: 'number', min: min, max: max, step: step }) : el('span', { class: 'val' });
    var clamp = function (x) {
        x = parseFloat(x);
        return isNaN(x) ? get() : Math.min(max, Math.max(min, x));
    };
    r.oninput = function () {
        set(clamp(r.value));
        refreshers.forEach(function (f) {
            if (f !== me) f();
        });
        me();
    };
    r.onchange = function () {
        say('Saved');
    };
    if (typeable)
        out.onchange = function () {
            set(clamp(out.value));
            refreshAll();
            say('Saved');
        };
    function me() {
        var v = get();
        r.value = v;
        if (typeable) {
            if (document.activeElement !== out) out.value = v;
        } else out.textContent = fmt ? fmt(v) : v;
    }
    refreshers.push(me);
    return [r, out];
}
function row(label, desc, ctl) {
    return el('div', { class: 'setrow' }, [
        el('div', { class: 'lab' }, [el('strong', {}, label), desc ? el('small', {}, desc) : null]),
        el('div', { class: 'ctl' }, ctl),
    ]);
}
function select(opts, get, set) {
    var s = el('select', { class: 'setsel' });
    opts.forEach(function (o) {
        s.appendChild(el('option', { value: o[0] }, o[1]));
    });
    s.onchange = function () {
        set(s.value);
        refreshAll();
        say('Saved');
    };
    refreshers.push(function () {
        s.value = String(get());
    });
    return s;
}
var grp = function (t) {
    return el('h3', { class: 'setgrp' }, t);
};

/* adapters: hub settings, and the values Video / Manga already keep in this browser */
function hubKey(k) {
    return {
        get: function () {
            return H.cfg[k];
        },
        set: function (v) {
            var p = {};
            p[k] = v;
            H.set(p);
        },
    };
}
function lsBool(k, d) {
    return {
        get: function () {
            return ls(k, d ? '1' : '0') === '1';
        },
        set: function (v) {
            lsSet(k, v ? '1' : '0');
        },
    };
}
function lsNum(k, d) {
    return {
        get: function () {
            var n = parseFloat(ls(k, d));
            return isNaN(n) ? d : n;
        },
        set: function (v) {
            lsSet(k, v);
        },
    };
}
