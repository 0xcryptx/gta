/* Collectibles hub: one progress tile (x / total + bar) per collectible type. */
(function () {
  "use strict";
  var GC = window.GC;
  var el = document.getElementById("hubTiles");
  if (!el) return;
  var TYPES = GC.COLLECTIBLES;
  var names = {};
  var ICONS = {
    watches: '<svg class="t-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5.5"/><path d="M12 9.5V12l1.6 1.2M9 6.8 9.6 2.5h4.8l.6 4.3M9 17.2l.6 4.3h4.8l.6-4.3"/></svg>',
    weapons: '<svg class="t-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>',
    vehicles: '<svg class="t-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 17H3.5a1 1 0 0 1-1-1v-3.2a1.5 1.5 0 0 1 1-1.4L6 10.5l2.2-3.4A2 2 0 0 1 9.9 6.2h4.6a2 2 0 0 1 1.5.7l3 3.6 1.5.5a1.5 1.5 0 0 1 1 1.4V16a1 1 0 0 1-1 1H19M9.5 17h5M6 10.5h13"/><circle cx="7.2" cy="17" r="2.2"/><circle cx="16.8" cy="17" r="2.2"/></svg>',
    waink: '<svg class="t-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><circle cx="12" cy="12" r="3.2"/></svg>',
    meditation: '<svg class="t-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="5" r="2"/><path d="M12 8v5M7 11c1.5 1 3 2 5 2s3.5-1 5-2M4 19c2-2 4.5-3 8-3s6 1 8 3M8.5 16.5 6 19M15.5 16.5 18 19"/></svg>',
    "collectibles-other": '<svg class="t-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><path d="M17 14v6M14 17h6"/></svg>',
    cards: '<svg class="t-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6.5" y="3.5" width="11" height="16" rx="2" transform="rotate(8 12 11.5)"/><path d="M4.6 6.2 3.5 17.4a2 2 0 0 0 1.8 2.2l2.4.3"/></svg>'
  };
  var lists = {};
  Promise.all(TYPES.map(GC.loadItems).concat(TYPES.map(GC.displayName))).then(function (r) {
    TYPES.forEach(function (t, i) { lists[t] = r[i]; names[t] = r[i + TYPES.length]; });
    render();
    GC.restoreScroll();
  });
  document.addEventListener("progress:change", render);
  function render() {
    el.innerHTML = TYPES.map(function (t) {
      var T = GC.TYPES[t], list = lists[t] || [], count, b = "";
      if (!list.length) count = "Data coming soon";
      else {
        var d = GC.countDone(t, list);
        count = d + " / " + list.length + " " + T.mark.toLowerCase();
        b = GC.bar(GC.pct(d, list.length));
      }
      return '<a class="tile" href="' + GC.ROOT + T.page + '">' + ICONS[t] + "<h3>" + GC.esc(names[t] || T.label) + '</h3><span class="t-count">' + GC.esc(count) + "</span>" + b + "</a>";
    }).join("");
  }
})();
