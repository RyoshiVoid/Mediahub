/* Upload button (owner only, the pages add it): sends files in 4 MB pieces. */
(function () {
  var btn = document.getElementById('upbtn'); if (!btn) return;
  var inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = btn.dataset.accept; inp.hidden = true; document.body.appendChild(inp);
  var label = btn.querySelector('span'), busy = false;
  btn.onclick = function () { if (!busy) inp.click(); };
  addEventListener('beforeunload', function (e) { if (busy) e.preventDefault(); });
  async function send(f) {
    var id = Array.from(crypto.getRandomValues(new Uint8Array(16)), function (b) { return b.toString(16).padStart(2, '0'); }).join(''), off = 0;
    for (;;) {
      var q = new URLSearchParams({id: id, name: f.name, off: off, total: f.size});
      var d = await (await fetch('../Shared/api/upload.php?' + q, {method: 'POST', headers: {'Content-Type': 'application/octet-stream'}, body: f.slice(off, off + 4194304)})).json();
      if (d.error) throw new Error(d.error);
      if (d.done) return;
      if (!(d.have > off)) throw new Error('The upload stopped');
      off = d.have; label.textContent = Math.floor(100 * off / f.size) + '%';
    }
  }
  inp.onchange = async function () {
    busy = true; var bad = [];
    for (var f of inp.files) try { await send(f); } catch (e) { bad.push(f.name + ': ' + e.message); }
    busy = false; label.textContent = 'Upload'; inp.value = '';
    if (bad.length) alert(bad.join('\n')); else location.reload();
  };
})();
