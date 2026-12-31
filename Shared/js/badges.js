/* Badges on thumbnails: the tags that matter, visible BEFORE you press play / read.
   Which tags: the dictionary entries with "Show on thumbnails" ticked (Shared/dict.php dict_badges); the map tag -> label arrives in window.HubAU.badges.
   HubBadges.html(arrayOfTags) -> the markup to put inside a thumbnail ('' when none of the tags is a badge). */
(function () {
    'use strict';
    function esc(s) {
        return String(s).replace(/[&<>"]/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    }
    window.HubBadges = {
        html: function (tags) {
            var map = (window.HubAU && window.HubAU.badges) || null;
            if (!map || !tags || !tags.length) return '';
            var out = [],
                seen = {};
            for (var i = 0; i < tags.length; i++) {
                var t = tags[i];
                if (Object.prototype.hasOwnProperty.call(map, t) && !seen[t]) {
                    seen[t] = 1;
                    out.push(map[t]);
                }
            }
            if (!out.length) return '';
            var shown = out
                .slice(0, 3)
                .map(function (l) {
                    return '<i>' + esc(l) + '</i>';
                })
                .join('');
            return (
                '<span class="bdgs" aria-label="Important tags: ' +
                esc(out.join(', ')) +
                '">' +
                shown +
                (out.length > 3 ? '<i class="more">+' + (out.length - 3) + '</i>' : '') +
                '</span>'
            );
        },
    };
})();
