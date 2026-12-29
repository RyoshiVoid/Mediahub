/* ---------- Video side of the shared filter bar (Shared/js/filterbar.js) ---------- */
const FB = FilterBar({
  after: $('#views'), only: S.tags, radio: () => S.f, pre: {artist: 'artist:'},
  tags: {tags: 'Tags', cat: 'Categories', char: 'Characters', artist: 'Artists'},
  radios: {
    dur: ['Duration', [['', 'Any'], ['0-600', 'Under 10 min'], ['600-1800', '10–30 min'], ['1800-3600', '30–60 min'], ['3600-0', 'Over 1 hour']]],
    days: ['Date added', [['', 'Any time'], ['1', 'Last 24 hours'], ['7', 'Last week'], ['30', 'Last month'], ['365', 'Last year']]],
    minh: ['Quality', [['', 'Any'], ['720', '720p and up'], ['1080', '1080p and up'], ['2160', '4K']]],
    ext: ['Type', null], by: ['Uploaded by', null],
  },
  options: async () => (await fetch('api.php?a=filteropts', {cache: 'no-store'})).json(),
  changed: () => { renderTags(); scrollTo(0, 0); load(true).then(() => FB.fade(grid)); },
});
