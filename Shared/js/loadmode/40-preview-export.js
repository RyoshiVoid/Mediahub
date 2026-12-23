  /* ---------------- preview: see the loading screens on any device, however fast the connection ---------------- */
  function preview(kind) {
    var box = document.createElement('div'); box.className = 'hub-gate'; document.body.appendChild(box); var iv = 0, t0 = Date.now();
    function close() { clearInterval(iv); if (box.parentNode) box.parentNode.removeChild(box); }
    if (kind === 'video') {
      var goal = Math.max(10, +cfg().vbuf || 15);
      box.innerHTML = '<div class="gt">Video loading (preview)</div><div class="demo-video"><div class="hub-vload hold"><span class="sp"></span><div class="vt">Buffering</div><div class="vl"></div><div class="vb"><i></i></div><button type="button" class="vk">Play now</button></div></div><div class="gx" style="color:#aaa">This is what the player shows when playback runs out of data, or while it waits for the buffer you chose.</div><button type="button" class="gk">Close preview</button>';
      var vl = box.querySelector('.vl'), bar = box.querySelector('.vb i');
      iv = setInterval(function () { var p = Math.min(1, (Date.now() - t0) / 7000); vl.textContent = 'Buffered ' + Math.round(p * goal) + ' / ' + goal + ' s'; bar.style.width = Math.round(p * 100) + '%'; if (p >= 1) t0 = Date.now() + 600; }, 150);
      box.querySelector('.vk').onclick = box.querySelector('.gk').onclick = close;
    } else {
      box.innerHTML = '<div class="gs"></div><div class="gt">Loading</div><div class="gc"></div><div class="gb"><i></i></div><div class="demo-page"></div><div class="gx" style="color:#aaa">This is how a chapter looks while it opens, and how a page that is still coming shows its own progress.</div><button type="button" class="gk">Skip loading</button>';
      var gc = box.querySelector('.gc'), gi = box.querySelector('.gb i'), dp = box.querySelector('.demo-page'), N = 12;
      iv = setInterval(function () { var p = Math.min(1, (Date.now() - t0) / 8000), n = Math.floor(p * N), part = (p * N) % 1; gc.textContent = n + ' / ' + N + ' pages'; gi.style.width = Math.round(p * 100) + '%';
        dp.style.backgroundImage = badge(Math.min(n, N - 1), 'load', {hdr: true, total: 880000, got: Math.round(part * 880000), pct: part}); if (p >= 1) { t0 = Date.now() + 500; } }, 150);
      box.querySelector('.gk').onclick = close;
    }
    return close;
  }

  window.HubLoad = {preview: preview, PRESETS: PRESETS, cfg: cfg, state: function () { var s = read(); return {preset: s.preset || 'auto', custom: s.custom || null, effective: cfg(), hint: hint()}; },
    save: save, src: src, seq: seq, seqOK: seqOK, vload: vload, hint: hint, _badge: badge};
})();
