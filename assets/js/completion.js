/* 100% Checklist: collapsible groups from completion.json, inline item details,
   checkboxes in localStorage, per-group and overall progress. */
(function () {
  "use strict";
  var GC = window.GC;
  var root = document.getElementById("checklist");
  var meterEl = document.getElementById("meter");
  if (!root) return;

  var OPEN_KEY = "gta6companion.openGroups.v1";
  var data = null;
  var trackerStats = {};

  /* Collectible groups link to their own tracker page, found from the group id/name. */
  var TRACKERS = [
    { re: /watch/i, type: "watches" },
    { re: /weapon|gun/i, type: "weapons" },
    { re: /card/i, type: "cards" },
    { re: /waink|landmark|curiosit|sculpture|billboard|flusher/i, type: "waink" },
    { re: /meditat/i, type: "meditation" },
    { re: /trophy|trophies/i, type: "trophies" }
  ];
  function trackerFor(g) {
    var key = (g.id || "") + " " + (g.name || "");
    for (var i = 0; i < TRACKERS.length; i++) if (TRACKERS[i].re.test(key)) return TRACKERS[i].type;
    return null;
  }

  function readOpen() { try { return JSON.parse(localStorage.getItem(OPEN_KEY) || "null"); } catch (e) { return null; } }
  function saveOpen() {
    var ids = [];
    root.querySelectorAll(".group.is-open").forEach(function (g) { ids.push(g.getAttribute("data-group")); });
    root.querySelectorAll(".subgroup.is-open").forEach(function (g) { ids.push(g.getAttribute("data-sub")); });
    try { localStorage.setItem(OPEN_KEY, JSON.stringify(ids)); } catch (e) {}
  }

  meterEl.innerHTML = GC.meterHTML(0, "Checklist", "Loading…", false);
  root.innerHTML = new Array(5).join('<div class="skeleton" style="height:6rem;margin-bottom:.85rem"></div>');

  Promise.all([GC.loadJSON("completion"), GC.loadItems("watches"), GC.loadItems("weapons"), GC.loadItems("cards"), GC.loadItems("trophies"), GC.loadLinks()]).then(function (r) {
    data = r[0];
    ["watches", "weapons", "cards", "trophies"].forEach(function (t, i) { trackerStats[t] = r[i + 1]; });
    var groups = (data && data.groups) || [];
    var any = groups.some(function (g) { return (g.items || []).length; });
    if (!any) {
      meterEl.innerHTML = GC.meterHTML(0, "Checklist", "Data coming soon", false);
      root.innerHTML = GC.emptyHTML("Data coming soon", "The 100% checklist is still being researched. Check back soon.");
      return;
    }
    build(groups);
  });

  function build(groups) {
    var saved = readOpen();
    var html = groups.filter(function (g) { return (g.items || []).length || trackerFor(g); }).map(function (g, gi) {
      var gid = g.id || GC.slug(g.name) || "group-" + gi;
      var open = saved ? saved.indexOf(gid) > -1 : gi === 0;
      var tracker = trackerFor(g);
      var link = "";
      if (tracker && GC.TYPES[tracker].page) {
        link = '<a class="group-link" href="' + GC.listUrl(tracker) + '" data-tracker="' + tracker + '"><span><b>' + GC.esc(GC.TYPES[tracker].label) + ' tracker</b><span class="tracker-count">Every ' + GC.esc(GC.TYPES[tracker].singular.toLowerCase()) + ", with locations</span></span>" + GC.ICON.right + "</a>";
      }
      var items = (g.items || []).filter(function (it) { return it && it.id; });
      return (
        '<section class="group' + (open ? " is-open" : "") + '" data-group="' + GC.esc(gid) + '">' +
          '<button class="group-head" type="button" aria-expanded="' + open + '" aria-controls="g-' + GC.esc(gid) + '">' +
            '<span class="g-row"><span class="g-name" role="heading" aria-level="2">' + GC.esc(g.name || gid) + '</span><span class="g-count"></span><span class="g-pct"></span><span class="chev">' + GC.ICON.chev + '</span></span>' +
            (g.needed ? '<span class="g-need"><b>Needed:</b> ' + GC.esc(g.needed) + "</span>" : "") +
            '<span class="g-bar" style="grid-column:1/-1"></span>' +
          "</button>" +
          '<div class="group-body" id="g-' + GC.esc(gid) + '"' + (open ? "" : " hidden") + ">" +
            (g.summary ? '<p class="group-summary">' + GC.esc(g.summary) + "</p>" : "") +
            link +
            (items.length ? (g.subgroupBy ? subgroupsHTML(gid, g, items, saved) : '<ol class="entries">' + items.map(function (it) { return GC.entryHTML(it, "completion"); }).join("") + "</ol>") : "") +
          "</div>" +
        "</section>"
      );
    }).join("");
    root.innerHTML =
      '<div class="toolbar">' +
        '<label class="search"><span class="sr-only">Search the checklist</span>' + GC.ICON.search +
          '<input type="search" id="q" placeholder="Search missions, activities, places…" autocomplete="off" enterkeyhint="search"></label>' +
        '<div class="chips" role="group" aria-label="Checklist tools">' +
          '<button class="chip toggle" type="button" id="hideDone" aria-pressed="false">Hide done</button>' +
          '<button class="chip toggle" type="button" id="missOnly" aria-pressed="false">Missable only</button>' +
          '<span class="chip-sep" aria-hidden="true"></span>' +
          '<button class="chip" type="button" id="expandAll" aria-pressed="false">Open all</button>' +
          '<button class="chip" type="button" id="collapseAll" aria-pressed="false">Close all</button>' +
        "</div>" +
      "</div>" +
      '<div class="groups">' + html + '<div class="empty" id="noMatch" hidden><strong>No matches</strong>Try a different search or clear the filters.</div></div>';

    var groupsEl = root.querySelector(".groups");
    GC.bindEntries(groupsEl, "completion");
    groupsEl.addEventListener("click", function (e) {
      var sh = e.target.closest(".sub-head");
      if (sh) { setSub(sh.closest(".subgroup"), sh.getAttribute("aria-expanded") !== "true"); saveOpen(); return; }
      var head = e.target.closest(".group-head");
      if (!head) return;
      setGroup(head.closest(".group"), head.getAttribute("aria-expanded") !== "true");
      saveOpen();
    });

    var state = { q: "", hideDone: false, miss: false };
    var q = document.getElementById("q"), timer;
    q.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () { state.q = q.value.trim().toLowerCase(); filter(state); }, 120);
    });
    document.getElementById("hideDone").addEventListener("click", function () { state.hideDone = !state.hideDone; this.setAttribute("aria-pressed", String(state.hideDone)); filter(state); });
    document.getElementById("missOnly").addEventListener("click", function () { state.miss = !state.miss; this.setAttribute("aria-pressed", String(state.miss)); filter(state); });
    document.getElementById("expandAll").addEventListener("click", function () { root.querySelectorAll(".group").forEach(function (g) { setGroup(g, true); }); root.querySelectorAll(".subgroup").forEach(function (sg) { setSub(sg, true); }); saveOpen(); });
    document.getElementById("collapseAll").addEventListener("click", function () { root.querySelectorAll(".group").forEach(function (g) { setGroup(g, false); }); root.querySelectorAll(".subgroup").forEach(function (sg) { setSub(sg, false); }); saveOpen(); });
    document.addEventListener("progress:change", function () { GC.syncEntries(root); refresh(); });
    root._state = state;

    refresh(true);
    openFromHash();
    GC.restoreScroll();
    window.addEventListener("hashchange", openFromHash);
  }

  /* A group with "subgroupBy" (e.g. Story Missions by "category" = Chapter 1..5) shows its items
     in collapsible sub-sections inside the group. Saved/ticked state stays per item id. */
  function subgroupsHTML(gid, g, items, saved) {
    var key = g.subgroupBy, order = [], by = {};
    items.forEach(function (it) {
      var k = it[key] || "Other";
      if (!by[k]) { by[k] = []; order.push(k); }
      by[k].push(it);
    });
    return '<div class="subgroups">' + order.map(function (k, i) {
      var sid = gid + "::" + GC.slug(k);
      var open = saved ? saved.indexOf(sid) > -1 : i === 0;
      return '<section class="subgroup' + (open ? " is-open" : "") + '" data-sub="' + GC.esc(sid) + '">' +
        '<button class="sub-head" type="button" aria-expanded="' + open + '" aria-controls="s-' + GC.esc(sid) + '">' +
          '<span class="s-name" role="heading" aria-level="3">' + GC.esc(k) + '</span><span class="s-count"></span><span class="chev">' + GC.ICON.chev + "</span>" +
          '<span class="s-bar"></span>' +
        "</button>" +
        '<ol class="entries" id="s-' + GC.esc(sid) + '"' + (open ? "" : " hidden") + ">" + by[k].map(function (it) { return GC.entryHTML(it, "completion"); }).join("") + "</ol>" +
      "</section>";
    }).join("") + "</div>";
  }
  function setSub(sg, open) {
    sg.querySelector(".sub-head").setAttribute("aria-expanded", String(open));
    sg.querySelector(".entries").hidden = !open;
    sg.classList.toggle("is-open", open);
  }

  function setGroup(g, open) {
    var head = g.querySelector(".group-head");
    head.setAttribute("aria-expanded", String(open));
    g.querySelector(".group-body").hidden = !open;
    g.classList.toggle("is-open", open);
  }

  var itemIndex = null;
  function indexItems() {
    if (itemIndex) return itemIndex;
    itemIndex = {};
    (data.groups || []).forEach(function (g) {
      (g.items || []).forEach(function (it) {
        if (!it || !it.id) return;
        itemIndex[it.id] = [it.name, it.summary, it.location, it.requirements, it.category, g.name].concat(it.tags || []).concat(it.how || []).join(" ").toLowerCase();
      });
    });
    return itemIndex;
  }

  function filter(state) {
    var idx = indexItems();
    var words = state.q ? state.q.split(/\s+/) : [];
    var active = words.length || state.hideDone || state.miss;
    var anyShown = false;
    var missSet = {};
    (data.groups || []).forEach(function (g) { (g.items || []).forEach(function (it) { if (it && it.missable) missSet[it.id] = 1; }); });
    root.querySelectorAll(".group").forEach(function (g) {
      var shown = 0;
      var groupMatch = words.length && words.every(function (w) { return (g.querySelector(".g-name").textContent || "").toLowerCase().indexOf(w) > -1; });
      g.querySelectorAll(".entry").forEach(function (li) {
        var id = li.getAttribute("data-id");
        var ok = true;
        if (words.length && !groupMatch) ok = words.every(function (w) { return (idx[id] || "").indexOf(w) > -1; });
        if (ok && state.hideDone && GC.isDone("completion", id)) ok = false;
        if (ok && state.miss && !missSet[id]) ok = false;
        li.hidden = !ok;
        if (ok) shown++;
      });
      g.querySelectorAll(".subgroup").forEach(function (sg) {
        var n = sg.querySelectorAll(".entry:not([hidden])").length;
        sg.hidden = active && n === 0;
        if (active && n && (words.length || state.miss)) setSub(sg, true);
      });
      var hasItems = g.querySelectorAll(".entry").length > 0;
      var visible = !active || shown > 0 || (groupMatch && !hasItems);
      g.hidden = !visible;
      if (visible) anyShown = true;
      if (active && visible && (words.length || state.miss)) setGroup(g, true);
    });
    document.getElementById("noMatch").hidden = anyShown;
  }

  function syncTicks() {
    root.querySelectorAll(".entry").forEach(function (li) {
      var on = GC.isDone("completion", li.getAttribute("data-id"));
      li.classList.toggle("is-done", on);
      var cb = li.querySelector("[data-tick]");
      if (cb) cb.checked = on;
    });
  }

  function refresh(first) {
    var stats = GC.completionStats(data);
    var byId = {};
    stats.groups.forEach(function (s) { byId[s.group.id || GC.slug(s.group.name)] = s; });
    root.querySelectorAll(".group").forEach(function (g) {
      var s = byId[g.getAttribute("data-group")];
      var tracker = g.querySelector("[data-tracker]");
      if (tracker) {
        var t = tracker.getAttribute("data-tracker");
        var list = trackerStats[t] || [];
        var cnt = tracker.querySelector(".tracker-count");
        if (list.length) cnt.textContent = GC.countDone(t, list) + " of " + list.length + " " + GC.TYPES[t].mark.toLowerCase() + " on the tracker";
      }
      if (!s) {
        g.querySelector(".g-count").textContent = "";
        g.querySelector(".g-pct").textContent = "";
        return;
      }
      g.querySelector(".g-count").textContent = s.done + "/" + s.total;
      g.querySelector(".g-pct").textContent = GC.fmtPct(s.pct) + "%";
      g.querySelector(".g-bar").innerHTML = GC.bar(s.pct);
      g.classList.toggle("done", s.pct >= 100);
    });
    root.querySelectorAll(".subgroup").forEach(function (sg) {
      var ids = Array.prototype.map.call(sg.querySelectorAll(".entry"), function (li) { return li.getAttribute("data-id"); });
      var d = ids.filter(function (id) { return GC.isDone("completion", id); }).length;
      sg.querySelector(".s-count").textContent = d + "/" + ids.length;
      sg.querySelector(".s-bar").innerHTML = GC.bar(GC.pct(d, ids.length));
      sg.classList.toggle("done", d === ids.length);
    });
    meterEl.innerHTML = GC.meterHTML(stats.overall, stats.weighted ? "Weighted by in-game %" : "Items done", stats.done + " of " + stats.total + " ticked", first === true && !matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (root._state && root._state.hideDone && first !== true) filter(root._state);
  }

  function openFromHash() {
    var id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    var sel = window.CSS && CSS.escape ? CSS.escape(id) : id;
    var li = root.querySelector('.entry[data-id="' + sel + '"]');
    var g = li ? li.closest(".group") : root.querySelector('.group[data-group="' + sel + '"]');
    if (!g) return;
    setGroup(g, true);
    var sg = li && li.closest(".subgroup");
    if (sg) setSub(sg, true);
    if (li) { li.hidden = false; GC.openEntry(li, true); }
    else g.scrollIntoView({ block: "start" });
  }
})();
