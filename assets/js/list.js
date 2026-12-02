/* List pages (trophies, watches, weapons, cards, tips): search, filter chips, counts,
   collected checkboxes, accordion cards. <body data-type="watches"> picks the data file. */
(function () {
  "use strict";
  var GC = window.GC;
  var type = document.body.getAttribute("data-type");
  var T = GC.TYPES[type];
  var root = document.getElementById("list");
  if (!T || !root) return;

  var GRADES = ["Platinum", "Gold", "Silver", "Bronze"];
  var state = { q: "", cat: "", grade: "", missable: false, hideDone: false };
  /* Big counter: only on pages that have a #tcounter slot (watches, weapons) */
  var counterEl = document.getElementById("tcounter");
  var items = [];

  root.innerHTML = '<div class="entries">' + new Array(6).join('<div class="skeleton"></div>') + "</div>";

  /* Landmarks / meditation: use the confirmed in-game name once the data has it. */
  var label = T.label;
  if (T.dynamicName) GC.displayName(type).then(function (name) {
    if (!name || name === T.label) return;
    label = name;
    var h1 = document.querySelector(".page-head h1");
    if (h1) h1.textContent = name;
    document.title = document.title.replace(T.label, name);
    if (items.length) update();
  });

  GC.loadItems(type).then(function (list) {
    items = list;
    if (!items.length) {
      if (counterEl) counterEl.innerHTML = GC.counterHTML({ done: 0, total: 0 });
      root.innerHTML = GC.emptyHTML("Data coming soon", "The " + T.label.toLowerCase() + " list is still being researched. Check back soon.");
      return;
    }
    build();
  });

  function catOf(it) { return type === "cards" ? (it.set || it.category || "Other") : (it.category || "Other"); }

  function build() {
    var cats = [], catCount = {};
    items.forEach(function (it) {
      var c = catOf(it);
      if (!(c in catCount)) { cats.push(c); catCount[c] = 0; }
      catCount[c]++;
    });
    var hasMissable = items.some(function (it) { return it.missable; });

    var chips = '<button class="chip" type="button" data-cat="" aria-pressed="true">All <em>' + items.length + "</em></button>";
    /* category chips only help when categories group several items (not one per item) */
    if (cats.length > 1 && items.length / cats.length >= 2.5) chips += cats.map(function (c) {
      return '<button class="chip" type="button" data-cat="' + GC.esc(c) + '" aria-pressed="false">' + GC.esc(c) + " <em>" + catCount[c] + "</em></button>";
    }).join("");

    var row2 = "";
    if (type === "trophies") {
      var present = GRADES.filter(function (g) { return items.some(function (it) { return it.grade === g; }); });
      row2 += present.map(function (g) {
        var n = items.filter(function (it) { return it.grade === g; }).length;
        return '<button class="chip grade-chip" type="button" data-grade="' + g + '" aria-pressed="false"><img class="g-ico" src="' + GC.gradeIcon(g) + '" alt="" width="18" height="18">' + g + " <em>" + n + "</em></button>";
      }).join("");
      if (row2) row2 += '<span class="chip-sep" aria-hidden="true"></span>';
    }
    if (hasMissable) row2 += '<button class="chip toggle" type="button" data-toggle="missable" aria-pressed="false">Missable only <em>' + items.filter(function (it) { return it.missable; }).length + "</em></button>";
    row2 += '<button class="chip toggle" type="button" data-toggle="hideDone" aria-pressed="false">Hide ' + T.mark.toLowerCase() + "</button>";

    root.innerHTML =
      '<div class="toolbar">' +
        '<div class="tb-row"><label class="search"><span class="sr-only">Search ' + GC.esc(T.label.toLowerCase()) + "</span>" + GC.ICON.search +
          '<input type="search" id="q" placeholder="Search ' + GC.esc(T.label.toLowerCase()) + ', places, steps…" autocomplete="off" enterkeyhint="search"></label>' +
          (counterEl ? '<span class="mini-count" id="miniCount" aria-hidden="true"></span>' : "") + "</div>" +
        '<div class="chips" role="group" aria-label="Filters">' + chips + '<span class="chip-sep" aria-hidden="true"></span>' + row2 + "</div>" +
        '<div class="status-row" aria-live="polite"><span id="status"></span><span class="bar-wrap" id="statusBar"></span></div>' +
      "</div>" +
      '<ol class="entries" id="entries"></ol>';

    if (type === "trophies") {
      var head = document.querySelector(".page-head");
      var sum = GRADES.map(function (g) {
        var n = items.filter(function (it) { return it.grade === g; }).length;
        return n ? '<span><img src="' + GC.gradeIcon(g) + '" alt="" width="21" height="21"><b>' + n + "</b> " + g.toLowerCase() + "</span>" : "";
      }).join("");
      if (head && sum) head.insertAdjacentHTML("beforeend", '<p class="grade-summary" aria-label="Trophies by grade">' + sum + "</p>");
    }

    var list = document.getElementById("entries");
    list.innerHTML = items.map(function (it) { return GC.entryHTML(it, type); }).join("") +
      '<li class="empty" id="noMatch" hidden><strong>No matches</strong>Try a different search or clear the filters.</li>';
    GC.bindEntries(list, type, update);

    var qInput = document.getElementById("q");
    var timer;
    qInput.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () { state.q = qInput.value.trim().toLowerCase(); apply(); }, 120);
    });
    root.addEventListener("click", function (e) {
      var chip = e.target.closest(".chip");
      if (!chip) return;
      if (chip.hasAttribute("data-cat")) {
        state.cat = chip.getAttribute("data-cat");
        root.querySelectorAll("[data-cat]").forEach(function (c) { c.setAttribute("aria-pressed", String(c === chip)); });
      } else if (chip.hasAttribute("data-grade")) {
        var g = chip.getAttribute("data-grade");
        state.grade = state.grade === g ? "" : g;
        root.querySelectorAll("[data-grade]").forEach(function (c) { c.setAttribute("aria-pressed", String(c.getAttribute("data-grade") === state.grade)); });
      } else if (chip.hasAttribute("data-toggle")) {
        var k = chip.getAttribute("data-toggle");
        state[k] = !state[k];
        chip.setAttribute("aria-pressed", String(state[k]));
      }
      apply();
    });
    document.addEventListener("progress:change", function () { GC.syncEntries(list); update(); });

    if (counterEl) GC.bindMiniCounter(counterEl, root.querySelector(".toolbar"));
    apply();
    openFromHash();
    GC.restoreScroll();
    window.addEventListener("hashchange", openFromHash);
  }

  function haystack(it) {
    return [it.name, it.summary, it.category, it.location, it.requirements, it.description, it.set, it.baseWeapon, it.variantType, it.grade]
      .concat(it.tags || []).concat(it.how || []).join(" ").toLowerCase();
  }

  function apply() {
    var shown = 0;
    var byId = {};
    items.forEach(function (it) { byId[it.id] = it; });
    document.querySelectorAll("#entries .entry").forEach(function (li) {
      var it = byId[li.getAttribute("data-id")];
      var ok = true;
      if (state.cat && catOf(it) !== state.cat) ok = false;
      if (ok && state.grade && it.grade !== state.grade) ok = false;
      if (ok && state.missable && !it.missable) ok = false;
      if (ok && state.hideDone && GC.isDone(type, it.id)) ok = false;
      if (ok && state.q) {
        var hs = haystack(it);
        ok = state.q.split(/\s+/).every(function (w) { return hs.indexOf(w) > -1; });
      }
      li.hidden = !ok;
      if (ok) shown++;
    });
    document.getElementById("noMatch").hidden = shown > 0;
    update(shown);
  }

  var lastShown = null;
  function update(shown) {
    if (typeof shown === "number") lastShown = shown;
    if (state.hideDone && typeof shown !== "number") { apply(); return; }
    var done = GC.countDone(type, items);
    var p = GC.pct(done, items.length);
    document.getElementById("status").innerHTML =
      (lastShown === items.length ? "All <b>" + items.length + "</b>" : "<b>" + lastShown + "</b> of " + items.length) + " shown · <b>" + done + "/" + items.length + "</b> " + GC.esc(T.mark.toLowerCase());
    document.getElementById("statusBar").innerHTML = GC.bar(p);
    if (counterEl) {
      var note = "";
      if (state.cat) {
        var inCat = items.filter(function (it) { return catOf(it) === state.cat; });
        note = state.cat + ": " + GC.countDone(type, inCat) + "/" + inCat.length;
      }
      counterEl.innerHTML = GC.counterHTML({ done: done, total: items.length, label: label.toLowerCase() + " " + T.mark.toLowerCase(), note: note });
      GC.setMini(document.getElementById("miniCount"), done, items.length);
    }
  }

  function syncTicks() {
    document.querySelectorAll("#entries .entry").forEach(function (li) {
      var on = GC.isDone(type, li.getAttribute("data-id"));
      li.classList.toggle("is-done", on);
      var cb = li.querySelector("[data-tick]");
      if (cb) cb.checked = on;
    });
    update();
  }

  function openFromHash() {
    var id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    var li = document.querySelector('#entries .entry[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
    if (!li) return;
    li.hidden = false;
    GC.openEntry(li, true);
  }
})();
