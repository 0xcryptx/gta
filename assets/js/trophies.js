/* Trophies page, set up like the card sets. Two screens on one page:
   trophies/              -> grade screen: big counter (earned / total + per-grade cups), an
                             "All trophies" button and a tile per grade (Platinum, Gold, Silver, Bronze).
   trophies/?grade=gold   -> one grade: its own counter, search, expand all, the trophies.
   trophies/?grade=all    -> every trophy, grouped by grade, with search and expand all.
   Trophies share progress with the 100% checklist through GC.toggleDone (see core.js links);
   trophies tick and untick their linked checklist items. */
(function () {
  "use strict";
  var GC = window.GC;
  var esc = GC.esc;
  var app = document.getElementById("trophyApp");
  var counterEl = document.getElementById("tcounter");
  if (!app) return;

  var GRADES = ["Platinum", "Gold", "Silver", "Bronze"];
  var trophies = [];
  var grade = "";
  try { grade = (new URLSearchParams(location.search).get("grade") || "").toLowerCase(); } catch (e) {}

  counterEl.innerHTML = '<div class="skeleton" style="height:7.5rem"></div>';
  app.innerHTML = '<div class="set-grid">' + new Array(5).join('<div class="skeleton" style="height:12rem"></div>') + "</div>";

  Promise.all([GC.loadItems("trophies"), GC.loadLinks()]).then(function (r) {
    trophies = r[0];
    if (!trophies.length) {
      counterEl.innerHTML = GC.counterHTML({ done: 0, total: 0 });
      app.innerHTML = GC.emptyHTML("Data coming soon", "The trophy list is still being researched. Check back soon.");
      return;
    }
    /* Old links (trophies/#id, e.g. from checklist badges) land on that trophy's grade page. */
    if (!grade && location.hash) {
      var hid = decodeURIComponent(location.hash.slice(1));
      var t = trophies.filter(function (x) { return x.id === hid; })[0];
      if (t) { location.replace(gradeUrl(t.grade, hid)); return; }
    }
    if (grade) showList(); else showGrades();
    GC.restoreScroll();
  });

  function ofGrade(g) { return trophies.filter(function (t) { return t.grade === g; }); }
  function gradeUrl(g, anchor) { return GC.ROOT + "trophies/?grade=" + encodeURIComponent(String(g).toLowerCase()) + (anchor ? "#" + encodeURIComponent(anchor) : ""); }
  function gradeSummary() {
    return '<p class="grade-summary" aria-label="Earned by grade">' + GRADES.map(function (g) {
      var list = ofGrade(g);
      if (!list.length) return "";
      return '<span><img src="' + GC.gradeIcon(g) + '" alt="" width="21" height="21"><b>' + GC.countDone("trophies", list) + "/" + list.length + "</b> " + g.toLowerCase() + "</span>";
    }).join("") + "</p>";
  }

  /* ---------- grade screen ---------- */
  function showGrades() {
    var grades = GRADES.filter(function (g) { return ofGrade(g).length; });
    app.innerHTML =
      '<a class="all-btn" href="' + gradeUrl("all") + '"><span>All trophies</span><span class="all-count" id="allCount"></span>' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></a>' +
      '<div class="set-grid grade-grid" id="setGrid">' + grades.map(function (g) {
        return '<a class="set-tile" href="' + gradeUrl(g) + '" data-grade="' + g + '">' +
          '<span class="set-cover grade-cover"><img src="' + GC.gradeIcon(g) + '" alt="" width="96" height="96"></span>' +
          '<span class="set-name">' + g + "</span>" +
          '<span class="set-count"></span><span class="set-bar"></span></a>';
      }).join("") + "</div>";
    document.addEventListener("progress:change", render);
    render();

    function render() {
      var done = GC.countDone("trophies", trophies), complete = 0;
      app.querySelectorAll(".set-tile").forEach(function (tile) {
        var list = ofGrade(tile.getAttribute("data-grade"));
        var d = GC.countDone("trophies", list);
        if (d === list.length) complete++;
        tile.querySelector(".set-count").textContent = d + " / " + list.length;
        tile.querySelector(".set-bar").innerHTML = GC.bar(GC.pct(d, list.length));
        tile.classList.toggle("is-complete", d === list.length);
      });
      document.getElementById("allCount").textContent = done + " / " + trophies.length;
      counterEl.innerHTML = GC.counterHTML({ done: done, total: trophies.length, label: "trophies earned", extra: gradeSummary() });
    }
  }

  /* ---------- one grade, or all of them ---------- */
  function showList() {
    var isAll = grade === "all";
    var g = GRADES.filter(function (x) { return x.toLowerCase() === grade; })[0];
    var back = document.querySelector(".page-head .hub-back");
    if (back) back.hidden = false;
    if (!isAll && !g) {
      counterEl.innerHTML = "";
      app.innerHTML = GC.emptyHTML("Not found", "That trophy grade isn't in the list. Go back to see them all.");
      return;
    }
    var items = isAll ? trophies : ofGrade(g);
    var title = isAll ? "All trophies" : g;
    var h1 = document.querySelector(".page-head h1");
    if (h1) h1.textContent = title;
    var eb = document.querySelector(".page-head .eyebrow");
    if (eb) eb.innerHTML = 'Trophies · <span class="hl">' + items.length + " trophies</span>";
    document.title = title + " | Trophies | " + GC.SITE.name;

    var groups = isAll ? GRADES.filter(function (x) { return ofGrade(x).length; }) : [g];
    app.innerHTML =
      '<div class="toolbar">' +
        '<div class="tb-row"><label class="search"><span class="sr-only">Search trophies</span>' + GC.ICON.search +
          '<input type="search" id="q" placeholder="Search ' + esc(isAll ? "trophies" : g.toLowerCase() + " trophies") + '…" autocomplete="off" enterkeyhint="search"></label>' +
          '<span class="mini-count" id="miniCount" aria-hidden="true"></span></div>' +
        '<div class="chips" role="group" aria-label="Trophy list tools">' +
          '<div class="seg-toggle" id="expandAll" role="group" aria-label="Expand or collapse all trophies" data-state="closed">' +
            '<button class="seg-opt" type="button" data-open="true" aria-pressed="false">Expand all</button>' +
            '<button class="seg-opt" type="button" data-open="false" aria-pressed="true">Collapse all</button></div>' +
        "</div>" +
      "</div>" +
      '<div id="entries">' + groups.map(function (gr) {
        var list = ofGrade(gr);
        var head = isAll ? '<h2 class="grade-head"><img src="' + GC.gradeIcon(gr) + '" alt="" width="28" height="28"><span>' + gr + "</span>" +
          '<span class="grade-count" data-grade-count="' + gr + '"></span></h2>' : "";
        return '<section class="grade-sec">' + head +
          '<ol class="entries">' + list.map(function (t) { return GC.entryHTML(t, "trophies"); }).join("") + "</ol></section>";
      }).join("") + "</div>" +
      '<div class="empty" id="noMatch" hidden><strong>No matches</strong>Try a different search.</div>';

    var list = document.getElementById("entries");
    GC.bindEntries(list, "trophies");
    document.addEventListener("progress:change", function () { GC.syncEntries(list); renderCounter(); });

    /* Expand all | Collapse all: one toggle showing both words. The highlighted half is the
       current state (all open / all closed). Opening or closing a single trophy makes it "mixed":
       the toggle greys out and either half can be tapped. */
    var seg = document.getElementById("expandAll");
    function visibleToggles() {
      return Array.prototype.filter.call(list.querySelectorAll(".entry .entry-toggle"), function (b) { return !b.closest(".entry").hidden; });
    }
    function syncSeg() {
      var t = visibleToggles(), open = t.filter(function (b) { return b.getAttribute("aria-expanded") === "true"; }).length;
      var state = open === 0 ? "closed" : open === t.length ? "open" : "mixed";
      seg.setAttribute("data-state", state);
      seg.querySelector('[data-open="true"]').setAttribute("aria-pressed", String(state === "open"));
      seg.querySelector('[data-open="false"]').setAttribute("aria-pressed", String(state === "closed"));
    }
    seg.addEventListener("click", function (e) {
      var half = e.target.closest(".seg-opt");
      if (!half) return;
      var open = half.getAttribute("data-open") === "true";
      visibleToggles().forEach(function (btn) {
        if ((btn.getAttribute("aria-expanded") === "true") !== open) btn.click();
      });
      syncSeg();
    });
    /* A single card opened/closed: re-check after core.js has toggled it. */
    list.addEventListener("click", function (e) {
      if (e.target.closest(".entry-toggle")) setTimeout(syncSeg, 0);
    });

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
        list.querySelectorAll(".grade-sec").forEach(function (sec) { sec.hidden = !sec.querySelector(".entry:not([hidden])"); });
        document.getElementById("noMatch").hidden = shown > 0;
        syncSeg();
      }, 120);
    });

    GC.bindMiniCounter(counterEl, app.querySelector(".toolbar"));
    renderCounter();
    fromHash();
    window.addEventListener("hashchange", fromHash);

    function renderCounter() {
      var done = GC.countDone("trophies", items);
      counterEl.innerHTML = GC.counterHTML({ done: done, total: items.length, label: "trophies earned", extra: isAll ? gradeSummary() : "" });
      GC.setMini(document.getElementById("miniCount"), done, items.length);
      list.querySelectorAll("[data-grade-count]").forEach(function (el) {
        var l = ofGrade(el.getAttribute("data-grade-count"));
        el.textContent = GC.countDone("trophies", l) + " / " + l.length;
      });
    }
    function fromHash() {
      var id = decodeURIComponent(location.hash.slice(1));
      if (!id) return;
      var li = list.querySelector('.entry[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
      if (li) { li.hidden = false; GC.openEntry(li, true); syncSeg(); }
    }
  }
})();
