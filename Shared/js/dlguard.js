/* Before a download starts, ask whether a slot is free, so a full server says so instead of saving an error page. */
(function () {
    var pass = false;
    document.addEventListener(
        'click',
        async function (e) {
            var a = e.target.closest && e.target.closest('a#dl,a#idl,a#zipBtn,a.si-dl');
            if (!a || pass || a.classList.contains('disabled')) return;
            e.preventDefault();
            e.stopPropagation();
            var d = {};
            try {
                d = await (await fetch('../Shared/api/dlstate.php', { cache: 'no-store' })).json();
            } catch (x) {}
            if (d.busy) {
                window.VIsland ? VIsland.notify(d.busy) : alert(d.busy);
                return;
            }
            pass = true;
            a.click();
            pass = false;
        },
        true,
    );
})();
