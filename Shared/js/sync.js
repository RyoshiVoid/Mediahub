/* Settings sync: the settings of the hub, Video and Manga are kept the same on every device that uses this server (Shared/api/sync.php).
   It watches localStorage writes of a fixed list of keys (so no page needs to change how it saves), sends what changed and takes over what another device changed later.
   Left out on purpose: volume, positions (own sync), caches. KEEP THE LIST IN STEP WITH Shared/api/sync.php. This device can opt out (key "sync_off" = 1, switch in Settings). */
(function () {
    if (window.__settingsSync) return;
    var ALLOW =
        /^(hub:v1|vt|manga_theme|hubfx|vrem|vspd|vspdr|vrep|vshuf|vauto|vwide|vcc|vfon|ms_goff|ms_next|ms_nextn|ms_scale|ms_size|ms_spd)$/;
    var SRC = (document.currentScript && document.currentScript.src) || '',
        API = SRC.replace(/js\/sync\.js.*$/, '') + 'api/sync.php';
    var LS;
    try {
        LS = window.localStorage;
        LS.length;
    } catch (e) {
        return;
    }
    var P = Storage.prototype,
        nSet = P.setItem,
        nRem = P.removeItem,
        applying = false,
        busy = false,
        again = false,
        timer = 0;
    var get = function (k) {
        try {
            return LS.getItem(k);
        } catch (e) {
            return null;
        }
    };
    var off = function () {
        return get('sync_off') === '1';
    };
    var stamp = function (k, rem) {
        try {
            nSet.call(LS, 'ssu:' + k, String(Date.now()));
            if (rem) nSet.call(LS, 'ssx:' + k, '1');
            else nRem.call(LS, 'ssx:' + k);
        } catch (e) {}
    };
    P.setItem = function (k, v) {
        var same = this === LS && ALLOW.test(k) && get(k) === String(v);
        nSet.call(this, k, v);
        if (this === LS && !applying && !same && ALLOW.test(k)) {
            stamp(k, false);
            sched(2500);
        }
    }; // writing the value it already has is not a change (pages re-save their defaults on load)
    P.removeItem = function (k) {
        var had = this === LS && get(k) !== null;
        nRem.call(this, k);
        if (this === LS && !applying && had && ALLOW.test(k)) {
            stamp(k, true);
            sched(2500);
        }
    };
    function sched(ms) {
        if (off()) return;
        clearTimeout(timer);
        timer = setTimeout(sync, ms);
    }
    function items(last) {
        // what changed on this device since the last good sync (the first sync sends everything it has)
        var o = [],
            seen = {},
            i,
            k;
        for (i = 0; i < LS.length; i++) {
            k = LS.key(i);
            if (ALLOW.test(k)) seen[k] = 1;
            else if (/^ssx:/.test(k)) seen[k.slice(4)] = 1;
        }
        for (k in seen) {
            var u = +get('ssu:' + k) || 1;
            if (u <= last && last) continue;
            if (get('ssx:' + k) === '1' && get(k) === null) o.push({ k: k, x: 1, u: u });
            else if (get(k) !== null) o.push({ k: k, v: get(k), u: u });
        }
        return o;
    }
    async function sync() {
        if (off()) return;
        if (busy) {
            again = true;
            return;
        }
        busy = true;
        try {
            var last = +get('sslast') || 0,
                t0 = Date.now();
            var r = await fetch(API, {
                    method: 'POST',
                    body: JSON.stringify({ now: t0, items: items(last) }),
                    headers: { 'Content-Type': 'text/plain' },
                    keepalive: true,
                }),
                d = await r.json();
            if (!d || !d.items) throw 0;
            var t1 = Date.now(),
                changed = [];
            for (var k in d.items) {
                if (!ALLOW.test(k)) continue;
                var e = d.items[k],
                    su = t1 - e.a,
                    lu = +get('ssu:' + k) || (get(k) !== null ? 1 : 0);
                if (su <= lu + 2000) continue; // ours is the same or newer
                if (e.x ? get(k) === null : get(k) === e.v) {
                    try {
                        nSet.call(LS, 'ssu:' + k, String(su));
                    } catch (x) {}
                    continue;
                }
                applying = true;
                try {
                    if (e.x) nRem.call(LS, k);
                    else nSet.call(LS, k, e.v);
                    nSet.call(LS, 'ssu:' + k, String(su));
                    if (e.x) nSet.call(LS, 'ssx:' + k, '1');
                    else nRem.call(LS, 'ssx:' + k);
                } catch (x) {}
                applying = false;
                changed.push(k);
            }
            nSet.call(LS, 'sslast', String(t0));
            nSet.call(LS, 'sstime', String(Date.now()));
            if (changed.length) {
                // another device changed something: reload once (not while a video plays) so the page uses it
                var vids = document.querySelectorAll('video'),
                    playing = false;
                for (var i = 0; i < vids.length; i++) if (!vids[i].paused) playing = true;
                var lastR = +(sessionStorage.getItem('ssreload') || 0);
                if (!playing && Date.now() - lastR > 30000) {
                    try {
                        sessionStorage.setItem('ssreload', String(Date.now()));
                    } catch (x) {}
                    location.reload();
                }
            }
        } catch (e) {
        } finally {
            busy = false;
            if (again) {
                again = false;
                sched(500);
            }
        }
    }
    document.addEventListener('visibilitychange', function () {
        if (!document.hidden) sched(300);
    });
    addEventListener('pagehide', function () {
        try {
            if (!off() && navigator.sendBeacon) {
                var it = items(+get('sslast') || 0);
                if (it.length) navigator.sendBeacon(API, JSON.stringify({ now: Date.now(), items: it }));
            }
        } catch (e) {}
    });
    window.__settingsSync = {
        sync: sync,
        off: off,
        allow: ALLOW,
        last: function () {
            return +get('sstime') || 0;
        },
    };
    if (document.readyState === 'loading')
        document.addEventListener('DOMContentLoaded', function () {
            sched(400);
        });
    else sched(400);
})();
