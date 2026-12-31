/* ---------- opening videos (every click is a history step, so Back returns to the previous video) ---------- */
let openTok = 0,
    pushed = 0,
    vstack = [],
    ctx = 'list'; // vstack = the videos you watched before this one (the Back button, mouse button 4); ctx = where this video was opened from: 'list' (the search / folder list), 'rel' (Related), 'eps' (Episodes)
const stopNextCd = () => {
    if (window.VIsland && VIsland.cancelCountdown) VIsland.cancelCountdown();
};
const vposter = document.getElementById('vposter');
function showPoster(url) {
    if (!vposter) return;
    vposter._tbusy = 0;
    if (url) {
        vposter.src = url;
        vposter.hidden = false;
    } else {
        vposter.removeAttribute('src');
        vposter.hidden = true;
    }
}
v.addEventListener('playing', () => {
    stopNextCd();
    if (vposter) vposter.hidden = true;
}); // pushed = history steps made by opening videos from the list
async function fullOf(id) {
    // a card of the list is the slim version of a video; whoever needs the play address and the rest asks for the full one here
    const x = V[id];
    if (x && !x.slim) return x;
    try {
        const d = await (await fetch('api.php?a=video&id=' + id)).json();
        if (d?.video) V[id] = d.video;
    } catch (e) {}
    return V[id];
}
async function openPlayer(id, mode = 'push', autoplay = false, startAt = 0) {
    const tok = ++openTok;
    stopNextCd();
    stopPrev();
    hideTip(true);
    sprReset();
    savePos();
    if (!V[id] || V[id].slim) {
        // not loaded yet, or only the small card version: the full one comes from the server
        let d = null,
            net = false;
        try {
            d = await (await fetch('api.php?a=video&id=' + id)).json();
        } catch (e) {
            net = true;
        }
        if (tok !== openTok) return; // a newer click took over while this one was loading
        if (!d?.video) {
            toast(net ? 'No connection. Try again.' : 'That video is not in the library any more.');
            history.replaceState(history.state, '', cur ? '#v' + cur.id : location.pathname + location.search);
            return;
        } // put the address bar back to what is really showing
        V[id] = d.video;
    }
    if (mode !== 'back' && cur && cur.id !== id) {
        vstack.push(cur.id);
        if (vstack.length > 60) vstack.shift();
    } // remember where we came from
    cur = V[id];
    seenId = 0;
    posId = 0;
    pendSeek = startAt || 0;
    lastSave = 0;
    $('#player').hidden = false;
    document.body.classList.add('lock');
    v.pause();
    v.src = srcOf(cur);
    v.defaultPlaybackRate = v.playbackRate = spd;
    showPoster(cur.thumb);
    resetUI(); // the previous video's time, seek position and play/pause icon must not survive the switch
    if (autoplay) v.play().catch(() => {}); // opening a video does not start it
    $('#title').textContent = cur.name;
    $('#vinfo').textContent = vinfoText(cur);
    $('#dl').href = cur.play + (cur.play.includes('?') ? '&dl=1' : '');
    $('#dl').download = cur.file;
    $('#newtag').value = '';
    stage.classList.remove('hide');
    $('#warn').textContent = ''; // no guessing before the player has tried
    if (window.convAfterOpen) convAfterOpen(); // Video/conv.js: offers to make a copy that plays here, and resumes a conversion that is already running
    clearTimeout(qPoll);
    qPoll = 0;
    paintQ();
    $('#player').scrollTop = 0;
    drawTags();
    paintHeart();
    related(id);
    episodes(id);
    loadSubs(id);
    updateSession();
    window.HubComments &&
        HubComments.mount($('#vcomments'), {
            scope: 'video',
            target: id,
            time: () => v.currentTime || 0,
            seek: (t) => {
                v.currentTime = t;
                v.play().catch(() => {});
                $('#stage').scrollIntoView({ behavior: 'smooth', block: 'center' });
            },
        }); // comments (Shared/js/comments.js, needs accounts)
    if (mode === 'push') {
        history.pushState({ p: 1 }, '', '#v' + id);
        pushed++;
    } else if (mode === 'replace' || mode === 'back') history.replaceState(history.state || { p: 1 }, '', '#v' + id);
}
function closePlayer() {
    openTok++;
    pushed = 0;
    vstack = [];
    ctx = 'list';
    stopNextCd(); // cancel an open that is still loading
    clearTimeout(qPoll);
    qPoll = 0;
    savePos();
    exitFS();
    v.pause();
    v.removeAttribute('src');
    v.load();
    showPoster('');
    hideTip(true);
    sprReset();
    pendSeek = 0;
    resetUI();
    clearTimeout(hideT);
    stage.classList.remove('hide');
    psetOpen(false);
    setLock(false, true);
    $('#player').hidden = true;
    document.body.classList.remove('lock');
    window.HubComments && HubComments.unmount($('#vcomments'));
    $('#rel').innerHTML = '';
    $('#eps').hidden = true;
    $('#player').classList.remove('haseps');
    EPS = [];
    REL = [];
    cur = null; // free the related cards too
    if (MS) {
        MS.metadata = null;
        MS.playbackState = 'none';
    }
    if (pending || S.view === 'resume') {
        pending = false;
        load(true, order.length || PER);
    } // the Continue list changes when you stop a video
    subTok++;
    v.querySelectorAll('track').forEach((t) => t.remove());
    SUBS = [];
    subI = -1;
}
$('#lockb').onclick = () => setLock(true);
{
    const ov = $('#lockov'),
        ub = $('#unlockb'),
        cancel = () => {
            clearTimeout(lockHoldT);
            ub.classList.remove('holding');
        };
    ov.addEventListener('pointerdown', (e) => {
        if (!e.target.closest('#unlockb')) {
            e.preventDefault();
            showLockHint();
        }
    }); // a tap anywhere only shows where the unlock button is
    ['click', 'dblclick', 'contextmenu', 'wheel', 'touchmove', 'touchstart', 'mousedown'].forEach((t) =>
        ov.addEventListener(
            t,
            (e) => {
                if (e.target.closest('#unlockb') && t !== 'contextmenu' && t !== 'wheel' && t !== 'touchmove') return;
                e.preventDefault();
                e.stopPropagation();
                if (t === 'click') showLockHint();
            },
            { passive: false },
        ),
    );
    ub.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        ub.classList.add('holding');
        clearTimeout(lockHoldT);
        lockHoldT = setTimeout(() => setLock(false), 900);
    }); // hold for about a second
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => ub.addEventListener(t, cancel));
}
$('#close').onclick = () => {
    // closes the player for good, however many videos were opened on the way
    const n = pushed;
    pushed = 0;
    if (n > 0 && history.state?.p === 1) {
        history.go(-n);
        setTimeout(() => {
            if (!$('#player').hidden) {
                history.replaceState(null, '', location.pathname + location.search);
                closePlayer();
            }
        }, 400);
        return;
    } // (popstate closes it; this only runs if the browser did not)
    history.replaceState(null, '', location.pathname + location.search);
    Smooth.close(closePlayer);
};
$('#backtop').onclick = () => {
    // the video you watched before this one (opened from Related / Episodes / Next), like the mouse's Back button; with none left it returns to the list. The X next to it closes everything at once.
    const id = vstack.pop();
    if (id != null) openPlayer(id, 'back', true);
    else $('#close').click();
};
$('#player').onclick = (e) => {
    if (e.target.id === 'player') $('#close').click();
}; // click the empty side space = go back
addEventListener('popstate', () => {
    const id = +location.hash.slice(2);
    if (!id && !$('#player').hidden && vstack.length) {
        const pid = vstack.pop();
        history.pushState({ p: 1 }, '', '#v' + pid);
        openPlayer(pid, 'back', true);
        return;
    } // mouse button 4 / swipe back = the previous video first, the list when there is none
    id ? openPlayer(id, 'none') : $('#player').hidden || Smooth.close(closePlayer);
});

const openCard = (e) => {
    const mb = e.target.closest('.cmore');
    if (mb) {
        e.preventDefault();
        e.stopPropagation();
        openCardMenu(mb);
        return;
    } // the ⋯ drawer (Video/cardx.js)
    if (lpFired) {
        lpFired = false;
        e.preventDefault();
        return;
    }
    const c = e.target.closest('.card');
    if (!c || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return; // ctrl/middle-click = new tab
    e.preventDefault();
    ctx = $('#player').hidden ? 'list' : 'rel';
    openPlayer(+c.dataset.id, $('#player').hidden ? 'push' : 'replace'); // a video opened from inside the player replaces the current one: Back / Close leave in ONE step
};
grid.onclick = $('#rel').onclick = openCard;

async function related(id) {
    $('#rel').innerHTML = '';
    let d;
    try {
        d = await (await fetch('api.php?a=related&id=' + id)).json();
    } catch (e) {
        return;
    }
    if (!cur || cur.id !== id || !Array.isArray(d?.videos)) return;
    d.videos.forEach((x) => (V[x.id] = x));
    REL = d.videos.map((x) => x.id);
    $('#rel').innerHTML =
        d.videos.map((x, i) => card(x, x.shared + ' shared tag' + (x.shared > 1 ? 's' : ''), i)).join('') ||
        '<p style="opacity:.5">Nothing related yet</p>';
}
