/* GTA 6 Companion - shared core: config, data loading, progress storage, nav, render helpers.
   Every page loads this first. Pages set <body data-root="../"> when they live one folder deep. */
(function () {
  "use strict";

  /* ======================================================================
     SITE CONFIG
     BASE_URL is the live address of the site. It is only used for share/canonical
     links. Change it here AND in the HTML <head> tags, sitemap.xml and robots.txt
     (run: python3 tools/set_base_url.py https://your-name.github.io/gta/).
     ====================================================================== */
  var SITE = {
    name: "GTA 6 Companion",
    baseUrl: "https://www.yassinamin.com/gta/",
    storageKey: "gta6companion.progress.v1"
  };

  var ROOT = document.body.getAttribute("data-root") || "";

  /* Every list type the site knows. `file` is the JSON file in data/. */
  var TYPES = {
    completion: { file: "completion", label: "100% Checklist", singular: "Checklist item", page: "completion/", mark: "Done", markVerb: "Mark as done" },
    trophies: { file: "trophies", label: "Trophies", singular: "Trophy", page: "trophies/", mark: "Earned", markVerb: "Mark as earned" },
    watches: { file: "watches", label: "Watches", singular: "Watch", page: "watches/", mark: "Collected", markVerb: "Mark as collected" },
    weapons: { file: "weapons", label: "Weapons", singular: "Weapon", page: "weapons/", mark: "Collected", markVerb: "Mark as collected" },
    cards: { file: "cards", label: "Cards", singular: "Card", page: "cards/", mark: "Collected", markVerb: "Mark as collected", sets: true },
    tips: { file: "tips", label: "Tips", singular: "Tip", page: "tips/", mark: "Tried", markVerb: "Mark as tried" },
    waink: { file: "waink", label: "WAiNK Locations", short: "WAiNK", noun: "WAiNK locations", singular: "WAiNK location", page: "waink/", mark: "Scanned", markVerb: "Mark as scanned", sets: true, setWord: "groups" },
    meditation: { file: "meditation", label: "Meditation", singular: "Meditation spot", page: "meditation/", mark: "Visited", markVerb: "Mark as visited", dynamicName: true },
    "collectibles-other": { file: "collectibles-other", label: "Other collectibles", singular: "Collectible type", page: "other/", mark: "Done", markVerb: "Mark as reached the required amount" }
  };

  /* ---------- Data location ----------
     Default: data/. For testing, ?data=some/folder/ (relative to the site root, no "..")
     points every page at another folder for this browser tab; ?data= with no value resets. */
  function dataBase() {
    var fromQuery = null;
    try {
      var q = new URLSearchParams(location.search);
      if (q.has("data")) {
        fromQuery = q.get("data") || "";
        if (fromQuery && /^[\w\-\/.]+\/?$/.test(fromQuery) && fromQuery.indexOf("..") === -1 && fromQuery.charAt(0) !== "/") {
          if (fromQuery.slice(-1) !== "/") fromQuery += "/";
          sessionStorage.setItem("gta6companion.data", fromQuery);
        } else {
          sessionStorage.removeItem("gta6companion.data");
          fromQuery = null;
        }
      }
    } catch (e) {}
    var saved = null;
    try { saved = sessionStorage.getItem("gta6companion.data"); } catch (e) {}
    return ROOT + (fromQuery || saved || "data/");
  }
  var DATA = dataBase();

  var cache = {};
  /* Resolves to the parsed JSON, or null if the file is missing or broken. */
  function loadJSON(name) {
    if (!cache[name]) {
      cache[name] = fetch(DATA + name + ".json", { cache: "no-cache" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; });
    }
    return cache[name];
  }

  /* Resolves to an array of items for a type ([] when missing). Completion groups are
     flattened; each item gets _group (group id) and a category fallback. */
  function loadItems(type) {
    var t = TYPES[type];
    if (!t) return Promise.resolve([]);
    return loadJSON(t.file).then(function (d) {
      if (!d) return [];
      if (type === "completion") {
        var out = [];
        (d.groups || []).forEach(function (g) {
          (g.items || []).forEach(function (it) {
            if (!it || !it.id) return;
            var c = Object.assign({}, it);
            c._group = g.id;
            c._groupName = g.name;
            if (!c.category) c.category = g.name;
            out.push(c);
          });
        });
        return out;
      }
      var items = (d.items || []).filter(function (it) { return it && it.id && it.name; });
      if (type === "collectibles-other") items = items.filter(function (it) { return !hasOwnGroup(it); });
      if (TYPES[type].sets) {
        /* sets stay in data order ("sets" array first); inside a set, sort by number */
        var setKey = function (it) { return slug(it.set || it.category || "Other"); };
        var setOrder = {};
        (d.sets || []).forEach(function (st, i) { var k = slug(st.id || st.name); if (!(k in setOrder)) setOrder[k] = -1000 + i; });
        items.forEach(function (it, i) { var s = setKey(it); if (!(s in setOrder)) setOrder[s] = i; it._i = i; });
        items.sort(function (a, b) {
          return (setOrder[setKey(a)] - setOrder[setKey(b)]) ||
            ((a.number != null ? +a.number : 1e9) - (b.number != null ? +b.number : 1e9)) || (a._i - b._i);
        });
      }
      return items;
    });
  }

  /* Sets (cards, WAiNK): from the "sets" array ({id?, name}) plus anything only seen on items.
     An item's "set" may be the set id or the set name; both resolve to slug(id || name). */
  function buildSets(raw, items) {
    var out = [], byId = {};
    function add(id, name) {
      if (byId[id]) return byId[id];
      var st = { id: id, name: name || id, items: [] };
      byId[id] = st; out.push(st); return st;
    }
    ((raw && raw.sets) || []).forEach(function (st) { if (st && (st.id || st.name)) add(slug(st.id || st.name), st.name); });
    var byName = {};
    out.forEach(function (st) { byName[slug(st.name)] = st; });
    items.forEach(function (it) {
      var key = slug(it.set || it.category || "Other");
      (byId[key] || byName[key] || add(key, it.set || it.category || "Other")).items.push(it);
    });
    return out.filter(function (st) { return st.items.length; });
  }
  function setOfItem(sets, it) {
    for (var i = 0; i < sets.length; i++) if (sets[i].items.indexOf(it) > -1) return sets[i];
    return null;
  }

  /* Collectible types with their own page never appear under "Other collectibles"
     (e.g. "waink-locations", "meditation-spots"), even if the data lists them there. */
  /* Exact ids only: a word match would also hide real 100% requirements such as
     "standard-weapons" (66 base weapons), which is not the same list as the weapon variants page. */
  var OWN_GROUP_IDS = ["watches", "luxury-watches", "weapons", "weapon-variants", "cards", "collectible-cards",
    "landmarks", "waink-landmarks", "waink", "waink-locations", "meditation", "meditations", "meditation-spots"];
  function hasOwnGroup(it) {
    return OWN_GROUP_IDS.indexOf(String(it.id || "").toLowerCase()) > -1;
  }

  /* ---------- Progress storage (localStorage, every access guarded) ---------- */
  var memory = {};
  function readStore() {
    try {
      var raw = localStorage.getItem(SITE.storageKey);
      var v = raw ? JSON.parse(raw) : {};
      return v && typeof v === "object" ? v : {};
    } catch (e) { return memory; }
  }
  function writeStore(v) {
    memory = v;
    try { localStorage.setItem(SITE.storageKey, JSON.stringify(v)); } catch (e) {}
  }
  function isDone(type, id) {
    var s = readStore();
    return !!(s[type] && s[type][id]);
  }
  function setDone(type, id, on) {
    var s = readStore();
    s[type] = s[type] || {};
    if (on) s[type][id] = 1; else delete s[type][id];
    writeStore(s);
    document.dispatchEvent(new CustomEvent("progress:change", { detail: { type: type, id: id, on: on } }));
  }
  function countDone(type, items) {
    var s = readStore()[type] || {};
    var n = 0;
    items.forEach(function (it) { if (s[it.id]) n++; });
    return n;
  }
  function resetAll() { writeStore({}); document.dispatchEvent(new CustomEvent("progress:change", { detail: {} })); }
  /* Keep tabs in sync */
  window.addEventListener("storage", function (e) {
    if (e.key === SITE.storageKey) document.dispatchEvent(new CustomEvent("progress:change", { detail: { external: true } }));
  });

  /* ---------- Helpers ---------- */
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function safeUrl(u) {
    u = String(u || "").trim();
    return /^https?:\/\//i.test(u) ? u : "";
  }
  /* Image paths: local files are relative to the site root (assets/img/...), so prefix ROOT.
     Remote http(s) URLs pass through. Anything else is rejected. */
  function imgSrc(u) {
    u = String(u || "").trim();
    if (/^https?:\/\//i.test(u)) return u;
    if (/^[\w\-.\/]+$/.test(u) && u.indexOf("..") === -1 && u.charAt(0) !== "/") return ROOT + u;
    return "";
  }
  function thumbOf(src) {
    /* assets/img/watches/x.webp -> assets/img/watches/thumb/x.webp (local files only) */
    if (/^https?:/i.test(src)) return src;
    return src.replace(/\/([^\/]+)$/, "/thumb/$1");
  }
  var PLACEHOLDER = ROOT + "assets/img/placeholder.svg";
  var IMAGE_TYPES = { watches: 1, weapons: 1, cards: 1, waink: 1, meditation: 1, "collectibles-other": 1 };
  /* Collectible types shown on the hub, home tiles and under the "Collect" tab. */
  var COLLECTIBLES = ["watches", "weapons", "cards", "waink", "meditation", "collectibles-other"];
  var GRADES = ["platinum", "gold", "silver", "bronze"];
  function gradeIcon(grade) {
    var g = slug(grade);
    return ROOT + "assets/img/trophy-grades/" + (GRADES.indexOf(g) > -1 ? g : "bronze") + ".svg";
  }
  /* All usable images of an item, resolved. */
  function itemImages(it) {
    return (it.images || []).map(function (im) {
      var src = im && imgSrc(im.url);
      if (!src) return null;
      return { src: src, thumb: thumbOf(src), caption: im.caption || "", credit: im.credit || "", sourceUrl: safeUrl(im.sourceUrl) };
    }).filter(Boolean);
  }
  /* <img> that falls back thumb -> main -> placeholder when a local file is missing. */
  function fallbackImg(src, main, attrs) {
    return '<img src="' + esc(src) + '"' + (main && main !== src ? ' data-main="' + esc(main) + '"' : "") + ' data-ph ' + (attrs || "") + ">";
  }
  document.addEventListener("error", function (e) {
    var img = e.target;
    if (!img || img.tagName !== "IMG" || !img.hasAttribute("data-ph")) return;
    var main = img.getAttribute("data-main");
    if (main) { img.removeAttribute("data-main"); img.src = main; return; }
    if (img.src.indexOf("placeholder.svg") > -1) return;
    img.src = PLACEHOLDER;
    img.classList.add("is-placeholder");
    var zoom = img.closest(".is-zoom");
    if (zoom) {
      zoom.classList.remove("is-zoom");
      zoom.removeAttribute("role");
      zoom.removeAttribute("tabindex");
      zoom.removeAttribute("aria-label");
      zoom.setAttribute("data-no-zoom", "");
    }
  }, true);

  function paragraphs(text) {
    return String(text || "").split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean)
      .map(function (p) { return "<p>" + esc(p).replace(/\n/g, "<br>") + "</p>"; }).join("");
  }
  function pct(done, total) { return total ? (done / total) * 100 : 0; }
  function fmtPct(p) {
    if (p >= 100) return "100";
    if (p <= 0) return "0";
    return p < 10 ? p.toFixed(1) : String(Math.floor(p * 10) / 10);
  }
  function slug(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
  function itemUrl(type, id) { return ROOT + "item/?type=" + encodeURIComponent(type) + "&id=" + encodeURIComponent(id); }
  function listUrl(type, id) {
    var t = TYPES[type];
    if (!t || !t.page) return ROOT;
    return ROOT + t.page + (id ? "#" + encodeURIComponent(id) : "");
  }
  function bar(p) { return '<span class="bar' + (p >= 100 ? " is-full" : "") + '"><i style="--w:' + Math.min(100, p).toFixed(2) + '%"></i></span>'; }

  var ICON = {
    chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>',
    right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>'
  };

  function badgeHTML(it, type) {
    var b = [];
    if (type === "trophies" && it.grade) b.push('<span class="badge grade-' + esc(slug(it.grade)) + '">' + esc(it.grade) + "</span>");
    if (it.missable) b.push('<span class="badge missable">Missable</span>');
    if (type === "trophies" && it.hidden) b.push('<span class="badge hidden-t plain">Hidden</span>');
    return b.join("");
  }
  function confBadge(c) {
    c = String(c || "").toLowerCase();
    if (!c) return "";
    var label = { confirmed: "Confirmed", likely: "Likely", unverified: "Unverified" }[c] || c;
    return '<span class="badge conf-' + esc(slug(c)) + '" title="How well-sourced this entry is">' + esc(label) + "</span>";
  }
  /* Secondary line under the name: type-specific facts. */
  function subParts(it, type) {
    var p = [];
    if (type === "waink") {
      if (it.number != null && it.number !== "") p.push("#" + it.number);
      if (it.location) p.push(it.location);
    } else if (type === "cards") {
      if (it.set) p.push(it.set);
      if (it.number != null && it.number !== "") p.push("#" + it.number);
      if (!it.set && it.category) p.unshift(it.category);
    } else if (type === "weapons") {
      if (it.category) p.push(it.category);
      if (it.baseWeapon && it.baseWeapon !== it.name) p.push(it.baseWeapon);
      if (it.variantType) p.push(it.variantType);
    } else if (type === "completion") {
      if (it.location) p.push(it.location);
    } else if (type === "collectibles-other") {
      if (it.location) p.push(it.location);
    } else {
      if (it.category) p.push(it.category);
      if (type === "trophies" && it.description) p.push(it.description);
    }
    return p;
  }

  /* Other collectibles: how many of the type 100% needs. "Need 100 of 125" / "Need all 31". */
  function needText(it) {
    var total = +(it.total != null ? it.total : it.count) || 0;
    var req = +(it.required != null ? it.required : total) || 0;
    if (!total && !req) return "";
    if (!total || req === total) return "Need all " + (req || total);
    return "Need " + req + " of " + total;
  }

  function factsHTML(it, opts) {
    var rows = [];
    if (it.location) rows.push(["Location", it.location]);
    if (it.requirements) rows.push(["Requires", it.requirements]);
    if (opts && opts.extra) rows = rows.concat(opts.extra);
    if (!rows.length) return "";
    return '<dl class="facts">' + rows.map(function (r) { return "<div><dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd></div>"; }).join("") + "</dl>";
  }
  function stepsHTML(how) {
    if (!how || !how.length) return "";
    return '<ol class="steps">' + how.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ol>";
  }

  /* Accordion card used on every list page and in the checklist groups. */
  var uid = 0;
  function entryHTML(it, type) {
    var t = TYPES[type];
    var bodyId = "e" + (++uid) + "-" + slug(it.id);
    var done = isDone(type, it.id);
    var sub = subParts(it, type).map(esc).join('<span class="sep">/</span>');
    var images = itemImages(it);
    var imgs = images.length;
    var thumb = "", media = "";
    if (type === "trophies") {
      thumb = '<span class="entry-thumb is-icon"><img src="' + gradeIcon(it.grade) + '" alt="" width="56" height="56" loading="lazy" decoding="async"></span>';
      media = '<div class="entry-media is-icon"><img src="' + gradeIcon(it.grade) + '" alt="' + esc((it.grade || "Bronze") + " trophy") + '" width="72" height="72" loading="lazy" decoding="async"><span>' + esc(it.grade || "Trophy") + (it.hidden ? " · hidden trophy" : "") + "</span></div>";
    } else if (IMAGE_TYPES[type]) {
      thumb = '<span class="entry-thumb">' + (images[0]
        ? fallbackImg(images[0].thumb, images[0].src, 'alt="" width="56" height="56" loading="lazy" decoding="async"')
        : '<img src="' + PLACEHOLDER + '" alt="" width="56" height="56" loading="lazy" class="is-placeholder">') + "</span>";
      if (images[0]) media = '<figure class="entry-media">' + fallbackImg(images[0].src, "", 'alt="' + esc(images[0].caption || it.name) + '" width="1200" height="750" loading="lazy" decoding="async"') + "</figure>";
    }
    var vids = (it.videos || []).filter(function (v) { return safeUrl(v && v.url); }).length;
    var counts = [];
    if (imgs) counts.push(imgs + (imgs === 1 ? " image" : " images"));
    if (vids) counts.push(vids + (vids === 1 ? " video" : " videos"));
    var srcN = (it.sources || []).length;
    if (srcN) counts.push(srcN + (srcN === 1 ? " source" : " sources"));
    return (
      '<li class="entry' + (done ? " is-done" : "") + '" id="' + esc(it.id) + '" data-id="' + esc(it.id) + '" data-type="' + esc(type) + '">' +
        '<div class="entry-head">' +
          '<label class="tick"><input type="checkbox" data-tick' + (done ? " checked" : "") + '><span class="tick-box">' + ICON.check + '</span><span class="sr-only">' + esc(t.markVerb) + ": " + esc(it.name) + "</span></label>" +
          '<button class="entry-toggle' + (thumb ? " has-thumb" : "") + '" type="button" aria-expanded="false" aria-controls="' + bodyId + '">' +
            thumb +
            '<span class="entry-name">' + esc(it.name) + "</span>" +
            (type === "collectibles-other" && needText(it) ? '<span class="entry-need">' + esc(needText(it)) + "</span>" : "") +
            (sub ? '<span class="entry-sub">' + sub + "</span>" : "") +
            '<span class="entry-badges">' + badgeHTML(it, type) + "</span>" +
            '<span class="chev">' + ICON.chev + "</span>" +
          "</button>" +
        "</div>" +
        '<div class="entry-links">' + linkBadgesHTML(type, it.id) + "</div>" +
        '<div class="entry-body" id="' + bodyId + '" hidden>' +
          media +
          (it.summary ? '<p class="summary">' + esc(it.summary) + "</p>" : "") +
          (type === "trophies" && it.description ? '<p class="trophy-desc">"' + esc(it.description) + '"</p>' : "") +
          factsHTML(it) +
          stepsHTML(it.how) +
          '<div class="entry-foot"><span class="media-count">' + esc(counts.join(" · ")) + " " + confBadge(it.confidence) + "</span>" +
            '<a class="btn small" href="' + itemUrl(type, it.id) + '">Open full page ' + ICON.right + "</a></div>" +
        "</div>" +
      "</li>"
    );
  }

  /* One delegated handler per container: accordion + checkbox. */
  function bindEntries(container, type, onChange) {
    container.addEventListener("click", function (e) {
      var btn = e.target.closest(".entry-toggle");
      if (!btn || !container.contains(btn)) return;
      var li = btn.closest(".entry");
      var body = li.querySelector(".entry-body");
      var open = btn.getAttribute("aria-expanded") !== "true";
      btn.setAttribute("aria-expanded", String(open));
      body.hidden = !open;
      li.classList.toggle("is-open", open);
    });
    container.addEventListener("change", function (e) {
      var cb = e.target.closest("[data-tick]");
      if (!cb) return;
      var li = cb.closest(".entry");
      var itemType = li.getAttribute("data-type") || type;
      var id = li.getAttribute("data-id");
      if (!confirmLinkedUntick(itemType, id, cb.checked)) { cb.checked = true; return; }
      li.classList.toggle("is-done", cb.checked);
      toggleDone(itemType, id, cb.checked).then(function () { if (onChange) onChange(); });
    });
  }
  function openEntry(li, scroll) {
    if (!li) return;
    var btn = li.querySelector(".entry-toggle");
    if (btn && btn.getAttribute("aria-expanded") !== "true") btn.click();
    if (scroll) {
      li.scrollIntoView({ block: "start" });
      li.classList.add("flash");
      setTimeout(function () { li.classList.remove("flash"); }, 1700);
    }
  }

  function emptyHTML(title, text) {
    return '<div class="empty"><strong>' + esc(title || "Data coming soon") + "</strong>" + esc(text || "This section is still being researched. Check back soon.") + "</div>";
  }

  /* ---------- YouTube ---------- */
  function parseTime(s) {
    if (s == null) return 0;
    s = String(s).trim();
    if (/^\d+$/.test(s)) return +s;
    if (/^\d+s$/.test(s)) return parseInt(s, 10);
    var hms = s.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
    if (hms && (hms[1] || hms[2] || hms[3])) return (+hms[1] || 0) * 3600 + (+hms[2] || 0) * 60 + (+hms[3] || 0);
    var parts = s.split(":").map(Number);
    if (parts.every(function (n) { return !isNaN(n); }) && parts.length > 1) return parts.reduce(function (a, n) { return a * 60 + n; }, 0);
    return 0;
  }
  function fmtTime(sec) {
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    var pad = function (n) { return (n < 10 ? "0" : "") + n; };
    return h ? h + ":" + pad(m) + ":" + pad(s) : m + ":" + pad(s);
  }
  function youtube(v) {
    var url = safeUrl(v && v.url);
    if (!url) return null;
    var m = url.match(/(?:[?&]v=|youtu\.be\/|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/);
    var id = m ? m[1] : null;
    var t = 0;
    try {
      var u = new URL(url);
      t = parseTime(u.searchParams.get("t") || u.searchParams.get("start"));
    } catch (e) {}
    if (!t && v.timestamp) t = parseTime(v.timestamp);
    var link = url;
    if (id && t && !/[?&](t|start)=/.test(url)) link = url + (url.indexOf("?") > -1 ? "&" : "?") + "t=" + t + "s";
    return { id: id, start: t, link: link, label: v.timestamp || (t ? fmtTime(t) : "") };
  }

  /* ---------- Navbar (from the website kit, launchyourbusiness) ---------- */
  function initNav() {
    var page = document.body.getAttribute("data-page");
    document.querySelectorAll("[data-page-link]").forEach(function (link) {
      var on = link.getAttribute("data-page-link") === page;
      link.classList.toggle("active", on);
      if (on) link.setAttribute("aria-current", "page");
    });
    /* bottom tab bar (phones): a tab can stand for several pages, e.g. Collectibles */
    var tabPage = page;
    if (page === "item") {
      var t = new URLSearchParams(location.search).get("type");
      tabPage = { completion: "completion", trophies: "trophies", tips: "tips" }[t] || (t ? "collectibles" : "home");
    }
    document.querySelectorAll("[data-tab]").forEach(function (tab) {
      var on = (" " + tab.getAttribute("data-tab") + " ").indexOf(" " + tabPage + " ") > -1;
      tab.classList.toggle("active", on);
      if (on && page !== "item") tab.setAttribute("aria-current", "page");
    });
    /* Side rail (big touch screens, e.g. a foldable opened up): a pill sits behind the active tab.
       It has its own view-transition-name, so going to another page slides it to the new tab. */
    var bar = document.querySelector(".tabbar");
    if (bar && !bar.querySelector(".tab-pill")) {
      var pill = document.createElement("span");
      pill.className = "tab-pill";
      pill.setAttribute("aria-hidden", "true");
      bar.insertBefore(pill, bar.firstChild);
      var placePill = function () {
        var a = bar.querySelector("a.active");
        if (!a) { pill.style.opacity = "0"; return; }
        pill.style.opacity = "";
        pill.style.transform = "translate(" + a.offsetLeft + "px," + a.offsetTop + "px)";
        pill.style.width = a.offsetWidth + "px";
        pill.style.height = a.offsetHeight + "px";
      };
      /* The sidebar has no top bar above it, so the light/dark toggle moves into it
         (and back when the screen gets narrow again, e.g. the foldable is closed). */
      var themeBtn = document.querySelector(".site-header .theme-toggle");
      var themeHome = themeBtn && themeBtn.parentNode, themeNext = themeBtn && themeBtn.nextSibling;
      var railMq = window.matchMedia && matchMedia("(pointer: coarse) and (min-width: 640px) and (min-height: 600px)");
      var placeTheme = function () {
        if (!themeBtn || !railMq) return;
        if (railMq.matches && themeBtn.parentNode !== bar) bar.appendChild(themeBtn);
        else if (!railMq.matches && themeBtn.parentNode === bar) themeHome.insertBefore(themeBtn, themeNext);
      };
      placeTheme();
      if (railMq) (railMq.addEventListener ? railMq.addEventListener("change", placeTheme) : railMq.addListener(placeTheme));
      placePill();
      window.addEventListener("resize", placePill, { passive: true });
    }
    var toggle = document.querySelector(".menu-toggle");
    var setMenu = function (open) {
      if (!toggle) return;
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      document.body.classList.toggle("nav-open", open);
    };
    var menuScrollStart = 0;
    if (toggle) toggle.addEventListener("click", function () {
      menuScrollStart = window.scrollY;
      setMenu(toggle.getAttribute("aria-expanded") !== "true");
    });
    document.querySelectorAll("#site-nav a").forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
    document.addEventListener("click", function (e) {
      if (!document.body.classList.contains("nav-open")) return;
      if (e.target.closest("#site-nav") || e.target.closest(".menu-toggle")) return;
      setMenu(false);
    });
    window.addEventListener("scroll", function () {
      if (document.body.classList.contains("nav-open") && Math.abs(window.scrollY - menuScrollStart) > 60) setMenu(false);
    }, { passive: true });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && document.body.classList.contains("nav-open")) { setMenu(false); if (toggle) toggle.focus(); }
    });
    window.matchMedia("(min-width: 861px)").addEventListener("change", function (e) { if (e.matches) setMenu(false); });

    var header = document.querySelector(".site-header");
    var onScroll = function () {
      var y = window.scrollY;
      if (!header) return;
      header.classList.toggle("is-scrolled", y > 10);
      var max = document.documentElement.scrollHeight - window.innerHeight;
      header.style.setProperty("--p", max > 0 ? Math.min(1, Math.max(0, y / max)).toFixed(4) : "0");
    };
    window.addEventListener("scroll", function () { requestAnimationFrame(onScroll); }, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    onScroll();

    /* "‹ Collectibles" on group pages: go back in history when we came from the hub,
       so the hub keeps its scroll position; otherwise it's a normal link. */
    document.querySelectorAll("[data-hub-back]").forEach(function (a) {
      a.addEventListener("click", function (e) {
        try {
          var ref = new URL(document.referrer);
          if (ref.origin === location.origin && ref.pathname + ref.search === new URL(a.href).pathname + new URL(a.href).search && history.length > 1) { e.preventDefault(); history.back(); }
        } catch (err) {}
      });
    });

    document.querySelectorAll("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });
  }

  /* ---------- Trophy <-> checklist links (one shared progress store) ----------
     trophies.json items carry linkedCompletion: ["groupId/itemId", ...].
     - completion item ticked/unticked: every trophy linked to it is recomputed
       (done only when ALL its linked items are done)
     - trophy ticked/unticked by hand: all its linked items follow */
  var LINKS = { t2i: {}, i2t: {}, trophies: {}, comp: {} };
  var linksPromise = null;
  function loadLinks() {
    if (!linksPromise) {
      linksPromise = Promise.all([loadItems("trophies"), loadItems("completion")]).then(function (r) {
        var L = { t2i: {}, i2t: {}, trophies: {}, comp: {} };
        r[1].forEach(function (c) { L.comp[c.id] = c; });
        r[0].forEach(function (t) {
          L.trophies[t.id] = t;
          var ids = [];
          (t.linkedCompletion || []).forEach(function (ref) {
            var parts = String(ref).split("/");
            var iid = parts.pop(), gid = parts.join("/");
            var c = L.comp[iid];
            if (!c || (gid && c._group && c._group !== gid && !L.comp[iid])) return;
            if (ids.indexOf(iid) === -1) ids.push(iid);
          });
          if (!ids.length) return;
          L.t2i[t.id] = ids;
          ids.forEach(function (iid) { (L.i2t[iid] = L.i2t[iid] || []).push(t.id); });
        });
        LINKS = L;
        reconcile();
        return L;
      });
    }
    return linksPromise;
  }
  function setFlag(s, type, id, on) {
    s[type] = s[type] || {};
    if (on) s[type][id] = 1; else delete s[type][id];
  }
  function allLinkedDone(s, tid) {
    var c = s.completion || {};
    return LINKS.t2i[tid].every(function (iid) { return !!c[iid]; });
  }
  /* Bring trophy flags in line with their linked items (e.g. after the data changed). */
  function reconcile() {
    var s = readStore(), changed = false;
    Object.keys(LINKS.t2i).forEach(function (tid) {
      var want = allLinkedDone(s, tid), has = !!(s.trophies && s.trophies[tid]);
      if (want !== has) { setFlag(s, "trophies", tid, want); changed = true; }
    });
    if (changed) writeStore(s);
  }
  function toggleDone(type, id, on) {
    return loadLinks().then(function () {
      var s = readStore();
      setFlag(s, type, id, on);
      var touched = [];
      if (type === "trophies" && LINKS.t2i[id]) {
        LINKS.t2i[id].forEach(function (iid) { setFlag(s, "completion", iid, on); touched.push(iid); });
      } else if (type === "completion") touched.push(id);
      touched.forEach(function (iid) {
        (LINKS.i2t[iid] || []).forEach(function (tid) { setFlag(s, "trophies", tid, allLinkedDone(s, tid)); });
      });
      writeStore(s);
      document.dispatchEvent(new CustomEvent("progress:change", { detail: { type: type, id: id, on: on } }));
    });
  }
  /* Unticking a trophy that covers several checklist items unticks them all: ask first. */
  function confirmLinkedUntick(type, id, on) {
    if (on || type !== "trophies" || !LINKS.t2i[id] || LINKS.t2i[id].length < 2) return true;
    try { return window.confirm("Untick this trophy and all " + LINKS.t2i[id].length + " linked checklist items?"); } catch (e) { return true; }
  }
  function linkProgress(tid) {
    var ids = LINKS.t2i[tid];
    if (!ids) return null;
    var c = readStore().completion || {};
    var done = ids.filter(function (iid) { return c[iid]; }).length;
    return { done: done, total: ids.length, ids: ids, next: ids.filter(function (iid) { return !c[iid]; })[0] || ids[0] };
  }
  /* No trophy badges anywhere: trophies and checklist items still tick each other (toggleDone),
     but the cards don't show "counts toward 100%" or trophy-name badges. */
  function linkBadgesHTML() { return ""; }
  /* Re-sync every rendered card (ticks, done style, link badges) with the store. */
  function syncEntries(container) {
    (container || document).querySelectorAll(".entry[data-type]").forEach(function (li) {
      var type = li.getAttribute("data-type"), id = li.getAttribute("data-id");
      var on = isDone(type, id);
      li.classList.toggle("is-done", on);
      var cb = li.querySelector("[data-tick]");
      if (cb && cb.checked !== on) cb.checked = on;
      var row = li.querySelector(".entry-links");
      if (row) { var h = linkBadgesHTML(type, id); if (row.innerHTML !== h) row.innerHTML = h; }
    });
  }

  /* ---------- Big progress counter (trophies, watches, weapons) ----------
     counterHTML({done, total, label, note, extra}); bindMiniCounter() shows a small
     "x/total" in the sticky bar once the big counter scrolls out of view. */
  function counterHTML(o) {
    if (!o.total) return '<div class="tcount"><div class="tc-top"><div class="tc-num">0 <span>/ 0</span></div></div><p class="tc-label">Data coming soon</p></div>';
    var p = pct(o.done, o.total), left = o.total - o.done;
    return '<div class="tcount">' +
      '<div class="tc-top"><div class="tc-num" aria-label="' + o.done + " of " + o.total + " " + esc(o.label) + '">' + o.done + " <span>/ " + o.total + "</span></div>" +
      '<div class="tc-side"><b>' + fmtPct(p) + "%</b><span>" + (left ? left + " left" : "All done") + "</span></div></div>" +
      bar(p) +
      '<p class="tc-label">' + esc(o.label) + (o.note ? ' <span class="tc-note">' + esc(o.note) + "</span>" : "") + "</p>" +
      (o.extra || "") +
    "</div>";
  }
  function setMini(miniEl, done, total) { if (miniEl) miniEl.textContent = total ? done + "/" + total : ""; }
  function bindMiniCounter(counterEl, toolbarEl) {
    if (!counterEl || !toolbarEl || !("IntersectionObserver" in window)) return;
    new IntersectionObserver(function (en) {
      toolbarEl.classList.toggle("show-mini", !en[0].isIntersecting);
    }, { rootMargin: "-130px 0px 0px 0px" }).observe(counterEl);
  }

  /* Display name for types whose in-game name is still being confirmed (meditation):
     meta.json "titles": {"meditation": "..."} or "<type>Title" wins; otherwise the items' shared
     category (when every item has the same one); otherwise the default label. */
  function displayName(type) {
    var T = TYPES[type];
    if (!T || !T.dynamicName) return Promise.resolve(T ? T.label : "");
    return Promise.all([loadJSON("meta"), loadItems(type)]).then(function (r) {
      var meta = r[0] || {}, items = r[1];
      var fromMeta = (meta.titles && meta.titles[type]) || meta[type + "Title"];
      if (fromMeta) return String(fromMeta);
      var cats = {};
      items.forEach(function (it) { if (it.category) cats[it.category] = 1; });
      var keys = Object.keys(cats);
      return keys.length === 1 ? keys[0] : T.label;
    });
  }

  /* Back/forward keeps your place even though lists render after their data loads:
     remember scrollY on leave, and pages call restoreScroll() once their content is in.
     Opened cards don't stay open: when you come back to a list they're collapsed again, and
     the page lines up on the card you had open (its top stays where it was on screen). */
  var SCROLL_KEY = "gta6companion.scroll:" + location.pathname + location.search;
  function openEntries() { return Array.prototype.slice.call(document.querySelectorAll(".entry.is-open")); }
  window.addEventListener("pagehide", function () {
    var li = openEntries()[0];
    var rec = { y: window.scrollY };
    if (li && li.getAttribute("data-id")) { rec.id = li.getAttribute("data-id"); rec.top = li.getBoundingClientRect().top; }
    try { sessionStorage.setItem(SCROLL_KEY, JSON.stringify(rec)); } catch (e) {}
  });
  function readScroll() {
    try { var v = sessionStorage.getItem(SCROLL_KEY); return v ? (v.charAt(0) === "{" ? JSON.parse(v) : { y: +v }) : null; } catch (e) { return null; }
  }
  function alignTo(rec) {
    var el = rec && rec.id && document.querySelector('.entry[data-id="' + (window.CSS && CSS.escape ? CSS.escape(rec.id) : rec.id) + '"]');
    /* Keep the (now collapsed) card on screen, below the sticky header and toolbar. */
    var minTop = 150, maxTop = Math.max(minTop, window.innerHeight - 200);
    var top = el ? Math.min(Math.max(rec.top, minTop), maxTop) : 0;
    var y = el ? window.scrollY + el.getBoundingClientRect().top - top : rec && rec.y;
    if (y > 0 && Math.abs(window.scrollY - y) > 4) window.scrollTo({ top: y, behavior: "instant" });
  }
  function collapseOpen() {
    openEntries().forEach(function (li) {
      var btn = li.querySelector(".entry-toggle");
      if (btn && btn.getAttribute("aria-expanded") === "true") btn.click();
    });
  }
  /* Page restored from the back/forward cache: its DOM comes back as you left it. */
  window.addEventListener("pageshow", function (e) {
    if (!e.persisted || location.hash) return;
    var rec = readScroll();
    collapseOpen();
    requestAnimationFrame(function () { alignTo(rec); });
  });
  function restoreScroll() {
    var nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
    if (!nav || nav.type !== "back_forward" || location.hash) return;
    var rec = readScroll();
    if (rec) requestAnimationFrame(function () { alignTo(rec); });
  }

  /* Checklist progress. Uses group percentWeight when the data gives weights,
     otherwise every item counts the same. */
  function completionStats(data) {
    var groups = ((data && data.groups) || []).map(function (g) {
      var items = (g.items || []).filter(function (it) { return it && it.id; });
      var done = countDone("completion", items);
      return { group: g, items: items, total: items.length, done: done, pct: pct(done, items.length) };
    }).filter(function (s) { return s.total; });
    var weighted = groups.some(function (s) { return typeof s.group.percentWeight === "number" && s.group.percentWeight > 0; });
    var overall = 0, total = 0, done = 0;
    groups.forEach(function (s) { total += s.total; done += s.done; });
    if (weighted) {
      var wsum = 0, acc = 0;
      groups.forEach(function (s) { var w = +s.group.percentWeight || 0; wsum += w; acc += w * (s.done / s.total); });
      overall = wsum ? (acc / wsum) * 100 : 0;
    } else {
      overall = pct(done, total);
    }
    return { groups: groups, overall: overall, total: total, done: done, weighted: weighted };
  }

  /* The 100-tick meter (signature element on home + checklist). */
  function meterHTML(p, sideLabel, sideValue, animate) {
    var on = Math.floor(p + 1e-9);
    if (p > 0 && on === 0) on = 1;
    var ticks = "";
    for (var i = 0; i < 100; i++) ticks += "<i" + (i < on ? ' class="on"' : "") + ' style="--k:' + i + '"></i>';
    return (
      '<div class="meter">' +
        '<div class="meter-top">' +
          '<div class="meter-num" aria-label="' + fmtPct(p) + ' percent complete">' + fmtPct(p) + "<sup>%</sup></div>" +
          '<div class="meter-side"><span class="eyebrow">' + esc(sideLabel) + "</span><b>" + esc(sideValue) + "</b></div>" +
        "</div>" +
        '<div class="ticks' + (p >= 100 ? " is-full" : "") + (animate ? " animate" : "") + '" aria-hidden="true">' + ticks + "</div>" +
        '<div class="meter-scale" aria-hidden="true"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>' +
      "</div>"
    );
  }

  /* ---------- Light / dark theme ----------
     The <head> snippet sets data-theme before paint; this wires the toggle button. */
  var THEME_KEY = "gta6companion.theme";
  var THEME_COLOURS = { light: "#fffaf6", dark: "#0b0c17" };
  function applyTheme(t, save) {
    document.documentElement.setAttribute("data-theme", t);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", THEME_COLOURS[t]);
    document.querySelectorAll(".theme-toggle").forEach(function (b) {
      b.setAttribute("aria-pressed", String(t === "dark"));
      b.setAttribute("title", t === "dark" ? "Switch to light mode" : "Switch to dark mode");
    });
    if (save) { try { localStorage.setItem(THEME_KEY, t); } catch (e) {} }
  }
  function storedTheme() { try { var t = localStorage.getItem(THEME_KEY); return t === "light" || t === "dark" ? t : null; } catch (e) { return null; } }
  applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light", false);
  document.querySelectorAll(".theme-toggle").forEach(function (b) {
    b.addEventListener("click", function () {
      applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark", true);
    });
  });
  try {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function (e) {
      if (!storedTheme()) applyTheme(e.matches ? "dark" : "light", false);
    });
  } catch (e) {}

  document.documentElement.classList.add("js");
  initNav();

  /* Offline support: service worker at the site root (relative path, works under /gta/). */
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register(ROOT + "sw.js").catch(function () {});
    });
  }

  window.GC = {
    SITE: SITE, ROOT: ROOT, TYPES: TYPES, ICON: ICON,
    loadJSON: loadJSON, loadItems: loadItems,
    isDone: isDone, setDone: setDone, countDone: countDone, resetAll: resetAll,
    esc: esc, safeUrl: safeUrl, imgSrc: imgSrc, itemImages: itemImages, fallbackImg: fallbackImg, gradeIcon: gradeIcon,
    PLACEHOLDER: PLACEHOLDER, IMAGE_TYPES: IMAGE_TYPES, GRADES: GRADES, COLLECTIBLES: COLLECTIBLES, displayName: displayName, paragraphs: paragraphs, pct: pct, fmtPct: fmtPct, slug: slug, bar: bar,
    itemUrl: itemUrl, listUrl: listUrl,
    badgeHTML: badgeHTML, confBadge: confBadge, subParts: subParts, factsHTML: factsHTML, stepsHTML: stepsHTML,
    entryHTML: entryHTML, bindEntries: bindEntries, openEntry: openEntry, emptyHTML: emptyHTML,
    loadLinks: loadLinks, toggleDone: toggleDone, confirmLinkedUntick: confirmLinkedUntick, linkProgress: linkProgress,
    linkBadgesHTML: linkBadgesHTML, syncEntries: syncEntries, links: function () { return LINKS; },
    counterHTML: counterHTML, setMini: setMini, bindMiniCounter: bindMiniCounter,
    needText: needText, restoreScroll: restoreScroll, buildSets: buildSets, setOfItem: setOfItem,
    youtube: youtube, completionStats: completionStats, meterHTML: meterHTML
  };
})();
