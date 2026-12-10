/* Shared "sets" component (cards, WAiNK): two screens on one page, picked by <body data-type>.
   <page>/              -> sets screen: big counter for everything, "N sets complete", a tile per set
                           (cover, x / total, bar). Search looks across all items, grouped by set.
   <page>/?set=<set-id> -> one set: big counter for the set, search within it, items in number order.
   Data: a top-level "sets" array ({id?, name, ...}) and each item's "set" (set id or set name).
   Optional extra level (vehicles): a top-level "groups" array ({id, name, summary?, optional?}) with
   each set naming its "group". Then <page>/ shows the groups, <page>/?group=<id> shows that group's
   sets, and a group whose only set has the same id opens that set's list directly. */
(function () {
  "use strict";
  var GC = window.GC;
  var esc = GC.esc;
  var type = document.body.getAttribute("data-type");
  var T = GC.TYPES[type];
  var app = document.getElementById("setsApp");
  var counterEl = document.getElementById("tcounter");
  if (!app || !T) return;
  var noun = T.noun || T.label.toLowerCase();

  var setId = "", groupId = "";
  try {
    var params = new URLSearchParams(location.search);
    setId = params.get("set") || "";
    groupId = params.get("group") || "";
  } catch (e) {}
  var cards = [], sets = [], groups = [], raw = null;

  counterEl.innerHTML = '<div class="skeleton" style="height:7rem"></div>';
  app.innerHTML = '<div class="set-grid">' + new Array(7).join('<div class="skeleton" style="height:12rem"></div>') + "</div>";

  Promise.all([GC.loadJSON(T.file), GC.loadItems(type)]).then(function (r) {
    raw = r[0];
    cards = r[1];
    sets = GC.buildSets(raw, cards);
    if (!cards.length) {
      counterEl.innerHTML = GC.counterHTML({ done: 0, total: 0 });
      app.innerHTML = GC.emptyHTML("Data coming soon", "This list is still being researched. Check back soon.");
      return;
    }
    buildGroups();
    if (setId) showSet();
    else if (groupId && groups.length) showGroup();
    else showSets();
    GC.restoreScroll();
  });

  function setUrl(s, anchor) { return GC.ROOT + T.page + "?set=" + encodeURIComponent(s.id) + (anchor ? "#" + encodeURIComponent(anchor) : ""); }
  function tileUrl(s) {
    if (!s.sets) return setUrl(s);
    return s.sets.length === 1 && s.sets[0].id === s.id ? setUrl(s.sets[0]) : GC.ROOT + T.page + "?group=" + encodeURIComponent(s.id);
  }
  /* groups: [{id, name, summary, optional, sets: [...], items: [...]}], only those that have items */
  function buildGroups() {
    var byId = {};
    ((raw && raw.sets) || []).forEach(function (st) { byId[GC.slug(st.id || st.name)] = st; });
    sets.forEach(function (s) { var d = byId[s.id]; s.summary = (d && d.summary) || ""; s.group = (d && d.group) || ""; });
    groups = ((raw && raw.groups) || []).map(function (g) {
      var own = sets.filter(function (s) { return s.group === g.id; });
      return { id: g.id, name: g.name, summary: g.summary || "", optional: !!g.optional, sets: own,
        items: own.reduce(function (a, s) { return a.concat(s.items); }, []) };
    }).filter(function (g) { return g.items.length; });
  }
  function groupOf(s) { return groups.filter(function (g) { return g.sets.indexOf(s) > -1; })[0] || null; }
  function cover(s) {
    for (var i = 0; i < s.items.length; i++) {
      var im = GC.itemImages(s.items[i])[0];
      if (im) return GC.fallbackImg(im.thumb, im.src, 'alt="" width="240" height="320" loading="lazy" decoding="async"');
    }
    return '<img src="' + GC.PLACEHOLDER + '" alt="" width="240" height="320" loading="lazy" class="is-placeholder">';
  }

  /* ---------- sets screen ----------
     "scope" is what the screen covers: everything, or one group's sets and items. */
  var scope = null;
  function showGroup() {
    var g = groups.filter(function (x) { return x.id === groupId; })[0];
    setBack(GC.ROOT + T.page, T.short || T.label);
    if (!g) return notFound();
    setHead(g.name, T.short || T.label, g.items.length, g.summary);
    showSets({ tiles: g.sets, sets: g.sets, items: g.items, group: g });
  }
  function setBack(href, label) {
    var back = document.querySelector(".page-head .hub-back");
    if (!back) return;
    back.setAttribute("href", href);
    back.lastChild.nodeValue = label;
  }
  function setHead(name, parent, count, summary) {
    var h1 = document.querySelector(".page-head h1");
    if (h1) h1.textContent = name;
    var eb = document.querySelector(".page-head .eyebrow");
    if (eb) eb.innerHTML = esc(parent) + ' · <span class="hl">' + count + " " + esc(noun) + "</span>";
    var lede = document.querySelector(".page-head .lede");
    if (lede && summary) lede.textContent = summary;
    document.title = name + " | " + (T.short || T.label) + " | " + GC.SITE.name;
  }
  function notFound() {
    counterEl.innerHTML = "";
    app.innerHTML = GC.emptyHTML("Not found", "This group isn't in the list. Go back to see them all.");
  }
  function showSets(sc) {
    scope = sc || { tiles: groups.length ? groups : sets, sets: sets, items: cards, group: null };
    app.innerHTML =
      '<div class="toolbar">' +
        '<div class="tb-row"><label class="search"><span class="sr-only">Search all</span>' + GC.ICON.search +
          '<input type="search" id="q" placeholder="Search all ' + scope.items.length + " " + esc(noun) + '…" autocomplete="off" enterkeyhint="search"></label>' +
          '<span class="mini-count" id="miniCount" aria-hidden="true"></span></div>' +
      "</div>" +
      '<div class="set-grid" id="setGrid">' + scope.tiles.map(function (s) {
        return '<a class="set-tile" href="' + tileUrl(s) + '" data-set="' + esc(s.id) + '">' +
          '<span class="set-cover">' + cover(s) + "</span>" +
          '<span class="set-name">' + esc(s.name) + "</span>" +
          '<span class="set-count"></span><span class="set-bar"></span></a>';
      }).join("") + "</div>" +
      '<div id="results" hidden></div>';

    var input = document.getElementById("q"), timer;
    input.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () { search(input.value.trim().toLowerCase()); }, 150);
    });
    var results = document.getElementById("results");
    GC.bindEntries(results, type);
    document.addEventListener("progress:change", function () { GC.syncEntries(results); setsCounter(); });
    GC.bindMiniCounter(counterEl, app.querySelector(".toolbar"));
    setsCounter();
  }

  function setsCounter() {
    var done = GC.countDone(type, scope.items), complete = 0;
    app.querySelectorAll(".set-tile").forEach(function (tile) {
      var s = scope.tiles.filter(function (x) { return x.id === tile.getAttribute("data-set"); })[0];
      var d = GC.countDone(type, s.items), p = GC.pct(d, s.items.length);
      if (d === s.items.length) complete++;
      tile.querySelector(".set-count").textContent = d + " / " + s.items.length;
      tile.querySelector(".set-bar").innerHTML = GC.bar(p);
      tile.classList.toggle("is-complete", d === s.items.length);
    });
    counterEl.innerHTML = GC.counterHTML({
      done: done, total: scope.items.length, label: noun + " " + T.mark.toLowerCase(),
      note: scope.group ? (scope.group.optional ? "Not needed for 100%" : "")
        : raw && raw.required && raw.required < cards.length ? raw.required + " needed for 100%" : "",
      extra: baseHTML() + '<p class="tc-sets"><b>' + complete + "</b> of " + scope.tiles.length + " " + (T.setWord || "sets") + " complete</p>"
    });
    GC.setMini(document.getElementById("miniCount"), done, scope.items.length);
  }

  /* Only the non-optional groups count for 100% (vehicles: any 200 of the 277 base models). */
  function baseHTML() {
    if (!raw || !raw.baseRequired || !groups.length || (scope.group && scope.group.optional)) return "";
    var base = groups.filter(function (g) { return !g.optional; }).reduce(function (a, g) { return a.concat(g.items); }, []);
    var d = GC.countDone(type, base);
    return '<p class="tc-sets">For 100%: <b>' + Math.min(d, raw.baseRequired) + " / " + raw.baseRequired + "</b> base models (any " + raw.baseRequired + " of " + base.length + ")</p>";
  }

  function search(q) {
    var grid = document.getElementById("setGrid"), results = document.getElementById("results");
    if (!q) { grid.hidden = false; results.hidden = true; results.innerHTML = ""; return; }
    var words = q.split(/\s+/);
    var html = "", n = 0;
    scope.sets.forEach(function (s) {
      var hits = s.items.filter(function (it) {
        var hs = [it.name, it.summary, it.location, s.name, it.number != null ? "#" + it.number : "", it.vehicleClass, it.style, it.era].concat(it.tags || []).join(" ").toLowerCase();
        return words.every(function (w) { return hs.indexOf(w) > -1; });
      });
      if (!hits.length) return;
      n += hits.length;
      html += '<section class="tgroup"><h2 class="tgroup-head"><a href="' + setUrl(s) + '">' + esc(s.name) + '</a><span class="tg-count">' + hits.length + "</span></h2>" +
        '<ol class="entries">' + hits.map(function (it) { return GC.entryHTML(it, type); }).join("") + "</ol></section>";
    });
    grid.hidden = true;
    results.hidden = false;
    results.innerHTML = n ? html : '<div class="empty" style="margin-top:1.25rem"><strong>No matches</strong>Try a different search.</div>';
  }

  /* ---------- one set ---------- */
  function showSet() {
    var s = sets.filter(function (x) { return x.id === setId; })[0];
    var g = s && groupOf(s), direct = g && tileUrl(g) === setUrl(s);
    if (g && !direct) setBack(tileUrl(g), g.name);
    else setBack(GC.ROOT + T.page, T.short || T.label);
    if (!s) return notFound();
    setHead(s.name, g && !direct ? g.name : T.short || T.label, s.items.length, groups.length ? s.summary || g && g.summary : "");

    var items = s.items.slice().sort(function (a, b) {
      return ((a.number != null ? +a.number : 1e9) - (b.number != null ? +b.number : 1e9));
    });
    app.innerHTML =
      '<div class="toolbar">' +
        '<div class="tb-row"><label class="search"><span class="sr-only">Search this set</span>' + GC.ICON.search +
          '<input type="search" id="q" placeholder="Search ' + esc(s.name) + '…" autocomplete="off" enterkeyhint="search"></label>' +
          '<span class="mini-count" id="miniCount" aria-hidden="true"></span></div>' +
      "</div>" +
      '<ol class="entries" id="entries">' + items.map(function (it) { return GC.entryHTML(it, type); }).join("") + "</ol>" +
      '<div class="empty" id="noMatch" hidden><strong>No matches</strong>Try a different search.</div>';

    var list = document.getElementById("entries");
    GC.bindEntries(list, type);
    document.addEventListener("progress:change", function () { GC.syncEntries(list); setCounter(); });
    var input = document.getElementById("q"), timer;
    input.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        var words = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean), shown = 0;
        list.querySelectorAll(".entry").forEach(function (li) {
          var hs = (li.textContent || "").toLowerCase();
          li.hidden = !words.every(function (w) { return hs.indexOf(w) > -1; });
          if (!li.hidden) shown++;
        });
        document.getElementById("noMatch").hidden = shown > 0;
      }, 120);
    });
    GC.bindMiniCounter(counterEl, app.querySelector(".toolbar"));
    setCounter();

    function setCounter() {
      var done = GC.countDone(type, items);
      counterEl.innerHTML = GC.counterHTML({ done: done, total: items.length, label: noun + " " + T.mark.toLowerCase() + " here", note: g && g.optional ? "Not needed for 100%" : "" });
      GC.setMini(document.getElementById("miniCount"), done, items.length);
    }
    var id = decodeURIComponent(location.hash.slice(1));
    if (id) {
      var li = list.querySelector('.entry[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
      if (li) GC.openEntry(li, true);
    }
  }
})();
