  panes.push({id: 'panels', icon: 'palette', title: 'Toolbar', sub: 'How the bar with the views, filters and tags behaves while you scroll a long list. Saved in this browser. (How see-through the panels are, including the player settings, is "Panel opacity" under Look.)', build: function () {
    var box = el('div', {class: 'panel'}), cur = 'compact'; try { cur = localStorage.getItem('hub_tagbar') || 'compact'; } catch (e) {}
    box.appendChild(row('Toolbar while scrolling', 'The bar with the views, filters and tags follows you down a long list. "Slim" brings it back as one thin row only after a real scroll up (not a finger slip), with an arrow to open the rest. "Full" brings the whole toolbar back. "Stay at the top" never follows. (The Sticky toolbar switch under Look still turns following off for everybody.)',
      sel([['compact', 'Slim bar after a real scroll up'], ['full', 'Full toolbar after a real scroll up'], ['top', 'Stay at the top']], cur, function (v) { try { localStorage.setItem('hub_tagbar', v); } catch (e) {} say('Saved. Open lists pick it up after a reload'); })));
    return [box];
  }});
