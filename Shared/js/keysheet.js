/* "?" = the keyboard shortcut cheat sheet. KeySheet.install({title, sections: () => [{h, rows: [[keys, what], ...]}]}). keys: "Space / K" -> two keycaps. */
(function () {
    var esc = function (s) {
        return String(s).replace(/[&<>"]/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    };
    var cfg = null,
        m = null;
    function caps(k) {
        return k
            .split(' / ')
            .map(function (x) {
                return x
                    .split('+')
                    .map(function (y) {
                        return '<kbd>' + esc(y.trim()) + '</kbd>';
                    })
                    .join('+');
            })
            .join(' or ');
    }
    function open() {
        if (!cfg) return;
        if (!m) {
            m = document.createElement('div');
            m.id = 'kshmodal';
            m.className = 'hmodal';
            m.hidden = true;
            m.setAttribute('role', 'dialog');
            m.setAttribute('aria-modal', 'true');
            m.setAttribute('aria-labelledby', 'kshT');
            m.innerHTML =
                '<div class="mbox glass"><h3 id="kshT">Keyboard shortcuts</h3><p class="kshs">Press <kbd>?</kbd> any time to see this. They work when you are not typing in a box.</p><div class="kshg" id="kshB"></div><div class="mrow"><button id="kshX" type="button" class="primary">Close</button></div></div>';
            document.body.appendChild(m);
            m.addEventListener('click', function (e) {
                if (e.target === m) close();
            });
            m.addEventListener('keydown', function (e) {
                e.stopPropagation();
                if (e.key === 'Escape' || e.key === '?') {
                    e.preventDefault();
                    close();
                }
            });
            m.querySelector('#kshX').onclick = close;
        }
        m.querySelector('#kshT').textContent = cfg.title || 'Keyboard shortcuts';
        m.querySelector('#kshB').innerHTML = cfg
            .sections()
            .map(function (s) {
                return (
                    '<h4>' +
                    esc(s.h) +
                    '</h4>' +
                    s.rows
                        .map(function (r) {
                            return '<div class="kshr"><span>' + esc(r[1]) + '</span><span class="kk">' + caps(r[0]) + '</span></div>';
                        })
                        .join('')
                );
            })
            .join('');
        m.hidden = false;
        m.querySelector('#kshX').focus();
    }
    function close() {
        if (m) m.hidden = true;
    }
    function install(c) {
        cfg = c;
        document.addEventListener('keydown', function (e) {
            if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
            var t = document.activeElement && document.activeElement.tagName;
            if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
            if (m && !m.hidden) return;
            if (document.querySelector('.hmodal:not([hidden]), .bp:not([hidden]), .hubmenu:not([hidden])')) return;
            e.preventDefault();
            open();
        });
    }
    window.KeySheet = { install: install, open: open, close: close };
})();
