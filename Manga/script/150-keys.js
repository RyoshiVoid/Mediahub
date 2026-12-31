/* ---------- keyboard ---------- */
KeySheet.install({
    title: 'Manga shortcuts',
    sections: () => [
        {
            h: 'Reader',
            rows: [
                ['Space', 'Start / stop the auto-scroll'],
                ['Q', 'Reader settings'],
                ['G (or C)', 'Chapter / library drawer'],
                ['PageDown', 'Next screen'],
                ['Shift+Space / PageUp', 'Previous screen'],
                ['↑ / ↓', 'Scroll'],
                ['Ctrl+↑ / Ctrl+↓', 'Auto-scroll faster / slower'],
                ['Home / End', 'Top / bottom of the chapter'],
                ['+ / −', 'Zoom in / out'],
                ['0', 'Reset zoom'],
                ['Shift+← / Shift+→', 'Previous / next chapter'],
                ['B', 'Bookmark this page'],
                ['F', 'Fullscreen'],
                ['Esc', 'Close the reader'],
            ],
        },
        {
            h: 'Library',
            rows: [
                ['/', 'Search'],
                ['?', 'This list'],
                ['S', 'Select several (inside Edit mode)'],
                ['Ctrl+A', 'Select all (in Select mode)'],
                ['Esc', 'Leave Edit / Select, close a dialog'],
            ],
        },
        {
            h: 'Anywhere in the hub',
            rows: [
                ['Alt+1', 'Video'],
                ['Alt+2', 'Manga'],
                ['Alt+3', 'Recycle bin'],
                ['Alt+0', 'Hub home'],
                ['Alt+,', 'Settings'],
            ],
        },
    ],
});
document.addEventListener('keydown', (e) => {
    if (document.querySelector('.bp:not([hidden]), .hubmenu:not([hidden]), .bconfirm:not([hidden])')) return; // the recycle bin / menu own the keyboard while open
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
    if (e.key === 'Escape') {
        if (!modal.hidden) return closeEditor();
        if (!$('smodal').hidden) return closeFavPick();
        if (!$('rsettings').hidden) return ($('rsettings').hidden = true);
        if (drawer.classList.contains('open')) return closeDrawer();
        if (reading()) return $('rclose').click();
        if (typing && document.activeElement.id === 'msearch') {
            document.activeElement.blur();
            msug.hidden = true;
            return;
        }
        if (selOn) return setSel(false);
    }
    if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('.hmodal:not([hidden])')) {
        // the library: / search · S select · C chapters (reader)
        const k1 = e.key.toLowerCase();
        const paged = !!($('pgv') && !$('pgv').hidden); // the paged view (rplus.js) owns its own keys
        if ((k1 === 'c' || k1 === 'g') && reading()) {
            e.preventDefault();
            return drawer.classList.contains('open') ? closeDrawer() : openDrawer();
        } // G (or C): the chapter / library drawer
        if (k1 === 'q' && reading() && !paged) {
            e.preventDefault();
            return $('setBtn').click();
        } // Q: the reader settings
        if (!reading() && e.key === '/') {
            e.preventDefault();
            $('msearch').focus();
            $('msearch').select();
            return;
        }
        if (!reading() && k1 === 's') {
            e.preventDefault();
            if (S.tagEdit) setSel(!selOn);
            return;
        } // (Select only exists inside edit mode)
    }
    if (!reading() && selOn && !typing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        return selectAll();
    }
    if (typing || !reading() || !modal.hidden) return;
    const k = e.key;
    if (e.ctrlKey && (k === 'ArrowUp' || k === 'ArrowDown')) {
        e.preventDefault();
        setSpd(RS.spd + (k === 'ArrowUp' ? 1 : -1));
        toast(`Auto-scroll ${RS.spd}x`);
        return;
    }
    if (k === 'ArrowDown' || k === 'ArrowUp') {
        e.preventDefault();
        if (k === 'ArrowDown' && atEnd()) countEnd();
        else scrollStep(k === 'ArrowDown' ? 1 : -1);
        return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return; // leave the browser's own shortcuts alone
    const onBtn = ['BUTTON', 'A', 'SUMMARY'].includes(document.activeElement.tagName); // Space on a focused button keeps clicking it
    if (k === ' ' && !onBtn && !e.shiftKey && !($('pgv') && !$('pgv').hidden)) {
        e.preventDefault();
        setAuto(!autoOn);
        toast(autoOn ? 'Auto-scroll on' : 'Auto-scroll off');
        return;
    } // Space: start / stop the auto-scroll
    if (k === 'PageDown' || k === 'PageUp' || (k === ' ' && !onBtn)) {
        e.preventDefault();
        const dir = k === 'PageUp' || (k === ' ' && e.shiftKey) ? -1 : 1;
        if (dir > 0 && atEnd()) countEnd();
        else reader.scrollBy({ top: reader.clientHeight * 0.9 * dir, behavior: 'smooth' });
        return;
    }
    if (k === 'Home') {
        e.preventDefault();
        reader.scrollTo({ top: 0, behavior: 'smooth' });
        return;
    }
    if (k === 'End') {
        e.preventDefault();
        if (atEnd()) countEnd();
        else reader.scrollTo({ top: reader.scrollHeight, behavior: 'smooth' });
        return;
    }
    if (k === '+' || k === '=') {
        e.preventDefault();
        updateScale(scale + 5);
    } else if (k === '-' || k === '_') {
        e.preventDefault();
        updateScale(scale - 5);
    } else if (k === '0') {
        e.preventDefault();
        updateScale(60);
    } else if (k === 'ArrowLeft' && e.shiftKey) step(-1);
    else if (k === 'ArrowRight' && e.shiftKey) step(1);
    else if (k === 'f' || k === 'F') {
        try {
            Promise.resolve(document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(
                () => {},
            );
        } catch (x) {}
    }
});
