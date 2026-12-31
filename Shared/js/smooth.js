/* Opening grows from the card you tapped; closing fades the old view out over the list (View Transitions, so the content does not vanish first). */
(function () {
    var R = document.documentElement;
    function off() {
        return R.classList.contains('nofx') || R.classList.contains('m-still') || R.dataset.mopen === 'off';
    }
    document.addEventListener(
        'pointerdown',
        function (e) {
            R.style.setProperty('--ox', e.clientX + 'px');
            R.style.setProperty('--oy', e.clientY + 'px');
        },
        true,
    );
    window.Smooth = {
        close: function (fn) {
            if (off() || !document.startViewTransition) return Promise.resolve(fn());
            R.classList.add('sm-closing');
            var t = document.startViewTransition(fn);
            t.finished.finally(function () {
                R.classList.remove('sm-closing');
            });
            return t.updateCallbackDone;
        },
    };
})();
