panes.push({
    id: 'privacy',
    icon: 'shield-check',
    title: 'Privacy',
    sub: 'Blur pictures when other people can see your screen. Saved in this browser.',
    build: function () {
        var P = window.HubPrivacy || {
            get: function () {
                return false;
            },
            set: function () {},
        };
        var bl = el('input', { type: 'range', min: 4, max: 40, step: 2 });
        bl.value = +ls('hub_privblur', 18) || 18;
        bl.oninput = function () {
            lsSet('hub_privblur', bl.value);
            P.apply && P.apply();
        };
        bl.onchange = function () {
            say('Saved');
        };
        return [
            el('div', { class: 'panel' }, [
                row(
                    'Privacy mode',
                    'Covers, thumbnails and manga pages stay blurred until you hover (or tap) them. Shortcut: Alt + P.',
                    toggle(P.get(), function (v) {
                        P.set(v);
                        say('Saved');
                    }),
                ),
                row('Blur strength', '', bl),
                row(
                    'Show the two small buttons',
                    'The eye (privacy) and the X (hide everything) in the lower-right corner of every page.',
                    toggle(ls('hub_privbtn', '1') !== '0', function (v) {
                        lsSet('hub_privbtn', v ? '1' : '0');
                        say('Saved - reload the page');
                    }),
                ),
                row(
                    'Hide everything at once',
                    'Press the ` key (the one under Esc) on any page: videos pause, the screen goes blank, the tab is called "New Tab". Double-click the blank screen (or press any key) to come back.',
                    null,
                ),
            ]),
        ];
    },
});
