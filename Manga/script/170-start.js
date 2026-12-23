    /* ---------- start (remember where you were) ---------- */
    loadState(); loadTypes().then(() => { if (L.ready) { derive(); renderMain(); } });
    if (!location.hash || location.hash === '#') { const last = get('mlast', ''); if (last && last !== '#') { selfNav = true; location.replace(last); } else route(); }
    else route();
});

