/* Upload (owner only): the section menu calls HubUpload.pick(). Sends files in 4 MB pieces. */
(function () {
    var inp = null,
        label = null,
        busy = false;
    addEventListener('beforeunload', function (e) {
        if (busy) e.preventDefault();
    });
    function note(text) {
        if (label) label.textContent = text;
        if (window.Hub && window.Hub.toast) window.Hub.toast(text);
    }
    function ensureInput() {
        if (inp) return inp;
        inp = document.createElement('input');
        inp.type = 'file';
        inp.multiple = true;
        inp.hidden = true;
        inp.onchange = async function () {
            if (!inp.files || !inp.files.length) return;
            busy = true;
            var bad = [];
            for (var f of inp.files)
                try {
                    note(f.name + '…');
                    await send(f);
                } catch (e) {
                    bad.push(f.name + ': ' + e.message);
                }
            busy = false;
            if (label) label.textContent = 'Upload';
            inp.value = '';
            if (bad.length) alert(bad.join('\n'));
            else location.reload();
        };
        document.body.appendChild(inp);
        return inp;
    }
    async function send(f) {
        var id = Array.from(crypto.getRandomValues(new Uint8Array(16)), function (b) {
                return b.toString(16).padStart(2, '0');
            }).join(''),
            off = 0;
        for (;;) {
            var q = new URLSearchParams({ id: id, name: f.name, off: off, total: f.size });
            var d = await (
                await fetch('../Shared/api/upload.php?' + q, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/octet-stream' },
                    body: f.slice(off, off + 4194304),
                })
            ).json();
            if (d.error) throw new Error(d.error);
            if (d.done) return;
            if (!(d.have > off)) throw new Error('The upload stopped');
            off = d.have;
            note(Math.floor((100 * off) / f.size) + '%');
        }
    }
    function pick(accept, lbl) {
        if (busy) return false;
        label = lbl || null;
        var i = ensureInput();
        i.accept = accept || '';
        i.value = '';
        i.click();
        return true;
    }
    window.HubUpload = {
        pick: pick,
        busy: function () {
            return busy;
        },
    };
})();
