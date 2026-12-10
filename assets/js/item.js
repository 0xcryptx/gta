/* Generic detail page: item/?type=watches&id=xxx renders one entry from data/<type>.json. */
(function () {
  "use strict";
  var GC = window.GC;
  var esc = GC.esc;
  var el = document.getElementById("item");
  var q = new URLSearchParams(location.search);
  var type = q.get("type") || "";
  var id = q.get("id") || "";
  var T = GC.TYPES[type];

  var cardSet = null;
  function backHref(anchor) {
    if (!T) return GC.ROOT;
    if (cardSet) return GC.ROOT + T.page + "?set=" + encodeURIComponent(cardSet.id) + (anchor ? "#" + encodeURIComponent(anchor) : "");
    if (T.page) return GC.listUrl(type, anchor);
    return GC.ROOT;
  }
  function backLabel() { return T && T.page ? "Back to " + T.label : "Back to home"; }

  if (!T || !id) {
    el.innerHTML = '<div class="wrap narrow" style="padding:3rem var(--gutter)">' + GC.emptyHTML("Nothing to show", "This link is missing the item it should open. Pick one from a list instead.") +
      '<p style="margin-top:1.25rem;text-align:center"><a class="btn" href="' + GC.ROOT + '">Go to home</a></p></div>';
    return;
  }

  Promise.all([GC.loadItems(type), GC.loadLinks(), T && T.sets ? GC.loadJSON(T.file) : null]).then(function (r) {
    var items = r[0];
    var i = -1;
    items.some(function (it, k) { if (it.id === id) { i = k; return true; } return false; });
    if (i < 0) {
      el.innerHTML = '<div class="wrap narrow"><div class="crumbs"><a class="back" href="' + backHref() + '">' + GC.ICON.left + esc(backLabel()) + "</a></div>" +
        '<div style="padding:2.5rem 0 4rem">' + GC.emptyHTML(items.length ? "Not found" : "Data coming soon", items.length ? "This entry isn't in the list any more. It may have been renamed." : "This section is still being researched. Check back soon.") + "</div></div>";
      return;
    }
    /* set types (cards, WAiNK): prev/next and the back button stay inside the item's set */
    cardSet = null;
    if (T.sets) {
      var sets = GC.buildSets(r[2], items);
      var st = GC.setOfItem(sets, items[i]);
      if (st) {
        cardSet = { name: st.name, id: st.id };
        var inSet = st.items.slice().sort(function (a, b) { return ((a.number != null ? +a.number : 1e9) - (b.number != null ? +b.number : 1e9)); });
        i = inSet.indexOf(items[i]);
        items = inSet;
      }
    }
    render(items, i);
  });

  var current = null;
  /* Linked trophies / checklist items, shown under the title. */
  function linkSection() {
    var it = current, L = GC.links();
    if (type === "trophies" && L.t2i[it.id]) {
      var p = GC.linkProgress(it.id);
      return '<p class="eyebrow">What you need · <span class="hl">' + p.done + "/" + p.total + " done</span></p>" +
        '<ul class="link-list">' + p.ids.map(function (iid) {
          var c = L.comp[iid], on = GC.isDone("completion", iid);
          return '<li class="' + (on ? "is-done" : "") + '"><a href="' + GC.itemUrl("completion", iid) + '"><span class="ll-dot" aria-hidden="true"></span>' + esc(c.name) + "<small>" + esc(c._groupName || "") + (on ? " · done" : "") + "</small></a></li>";
        }).join("") + "</ul>";
    }
    return "";
  }

  function render(items, i) {
    var it = items[i];
    current = it;
    document.title = it.name + " | " + T.singular + " | " + GC.SITE.name;
    var md = document.querySelector('meta[name="description"]');
    if (md && it.summary) md.setAttribute("content", it.summary);

    var sub = type === "trophies" ? (it.category ? [it.category] : []) : type === "vehicles" ? GC.subParts(it, type).slice(0, 1) : GC.subParts(it, type);
    var eyebrow = esc(T.singular) + (sub.length ? ' · <span class="hl">' + esc(sub.join(" · ")) + "</span>" : "");
    if (type === "completion" && it._groupName) eyebrow = esc(it._groupName) + (it.location ? ' · <span class="hl">' + esc(it.location) + "</span>" : "");
    var done = GC.isDone(type, it.id);

    var extra = [];
    if (type === "weapons") {
      if (it.baseWeapon) extra.push(["Base weapon", it.baseWeapon]);
      if (it.variantType) extra.push(["Variant", it.variantType]);
    }
    if (type === "vehicles") {
      if (it.vehicleClass) extra.push(["Class", it.vehicleClass]);
      [["Style", it.style], ["Era", it.era], ["Mod shop", it.modShop]].forEach(function (f) { if (f[1]) extra.push(f); });
      var vs = it.stats || {};
      [["Speed", "speed"], ["Acceleration", "acceleration"], ["Handling", "handling"]].forEach(function (f) { if (vs[f[1]] != null) extra.push([f[0], vs[f[1]] + " / 10"]); });
      [["Road rating", "roadRating"], ["Off-road rating", "offRoadRating"], ["Security", "security"], ["Tracker", "tracker"], ["Cost to register", "registerCost"], ["Sell value", "sellValue"]].forEach(function (f) { if (vs[f[1]] != null) extra.push([f[0], vs[f[1]]]); });
    }
    if (type === "cards") {
      if (it.set) extra.push(["Set", it.set]);
      if (it.number != null && it.number !== "") extra.push(["Number", "#" + it.number]);
    }
    if (type === "trophies") {
      if (it.grade) extra.push(["Grade", it.grade]);
      extra.push(["Hidden", it.hidden ? "Yes" : "No"]);
    }
    if (it.category && type !== "completion" && type !== "collectibles-other") extra.unshift(["Category", it.category]);
    if (type === "collectibles-other" && GC.needText(it)) extra.unshift(["For 100%", GC.needText(it)]);
    if (type === "completion" && it._groupName) extra.unshift(["Group", it._groupName]);
    var facts = GC.factsHTML(it, { extra: extra });

    var images = type === "trophies" ? [] : GC.itemImages(it);   /* trophies show their grade cup instead */
    var HINT = '<span class="expand-hint"><span class="hint-desktop">Click to expand</span><span class="hint-phone">Tap to view</span></span>';
    var hero = "";
    if (type === "trophies") {
      hero = '<figure class="hero-shot is-icon"><div class="hero-frame is-icon"><img src="' + GC.gradeIcon(it.grade) + '" alt="' + esc((it.grade || "Bronze") + " trophy icon") + '" width="160" height="160"></div>' +
        "<figcaption>" + esc((it.grade || "Bronze") + " trophy") + "</figcaption></figure>";
    } else if (images[0]) {
      var h0 = images[0], alt0 = h0.caption || it.name;
      hero = '<figure class="hero-shot"><div class="hero-frame is-zoom" role="button" tabindex="0" data-lb-index="0" aria-label="View larger: ' + esc(alt0) + '">' +
        GC.fallbackImg(h0.src, "", 'alt="' + esc(alt0) + '" width="1200" height="900" decoding="async" fetchpriority="high"') + HINT + "</div>" +
        ((h0.caption || h0.credit || h0.sourceUrl) ? "<figcaption>" + (h0.caption ? "<span>" + esc(h0.caption) + "</span>" : "") +
          (h0.credit ? "<small>Image: " + esc(h0.credit) + "</small>" : "") +
          (h0.sourceUrl ? '<a href="' + esc(h0.sourceUrl) + '" target="_blank" rel="noopener">Image source&nbsp;&#8599;&#xFE0E;</a>' : "") + "</figcaption>" : "") +
        "</figure>";
    } else if (GC.IMAGE_TYPES[type]) {
      hero = '<figure class="hero-shot"><div class="hero-frame"><img src="' + GC.PLACEHOLDER + '" alt="No image available yet" width="400" height="400" class="is-placeholder"></div>' +
        "<figcaption><small>No image yet</small></figcaption></figure>";
    }
    var videos = (it.videos || []).map(function (v) { var y = GC.youtube(v); return y ? { v: v, y: y } : null; }).filter(Boolean);
    var sources = (it.sources || []).filter(function (s) { return s && GC.safeUrl(s.url); });

    var main = "";
    if (it.how && it.how.length) main += '<section><h2>How to get it</h2>' + GC.stepsHTML(it.how) + "</section>";
    if (it.details) main += '<section><h2>Details</h2><div class="prose">' + GC.paragraphs(it.details) + "</div></section>";
    if (images.length > 1) {
      main += '<section><h2>More images</h2><div class="shots">' + images.slice(1).map(function (im, j) {
        var k = j + 1, alt = im.caption || it.name + ", image " + (k + 1);
        return '<figure class="shot"><div class="shot-frame is-zoom" role="button" tabindex="0" data-lb-index="' + k + '" aria-label="View larger: ' + esc(alt) + '">' +
          '<img src="' + esc(im.thumb) + '" data-main="' + esc(im.src) + '" data-ph alt="' + esc(alt) + '" loading="lazy" decoding="async" referrerpolicy="no-referrer">' + HINT + "</div>" +
          ((im.caption || im.credit) ? "<figcaption>" + esc(im.caption || "") + (im.credit ? "<small>Image: " + esc(im.credit) + "</small>" : "") + "</figcaption>" : "") +
          "</figure>";
      }).join("") + "</div></section>";
    }
    if (videos.length) {
      main += '<section><h2>Videos</h2><div class="videos">' + videos.map(function (o, k) {
        var y = o.y, title = o.v.title || "Video guide";
        var frame = y.id
          ? '<div class="video-frame" data-video="' + k + '"><img src="https://i.ytimg.com/vi/' + esc(y.id) + '/hqdefault.jpg" alt="" loading="lazy" decoding="async">' +
            '<button class="video-play" type="button" aria-label="Play here' + (y.label ? " from " + esc(y.label) : "") + ": " + esc(title) + '"><span class="pbtn">' + GC.ICON.play + "</span></button>" +
            (y.label ? '<span class="video-ts">' + esc(y.label) + "</span>" : "") + "</div>"
          : "";
        return '<article class="video">' + frame + '<div class="video-meta"><a href="' + esc(y.link) + '" target="_blank" rel="noopener">' + esc(title) + "</a>" +
          "<small>" + (y.label ? "Watch from " + esc(y.label) + " on YouTube" : "Watch on YouTube") + "</small></div></article>";
      }).join("") + "</div></section>";
    }
    if (it.tags && it.tags.length) main += '<section><h2>Tags</h2><div class="tags">' + it.tags.map(function (t) { return "<span>" + esc(t) + "</span>"; }).join("") + "</div></section>";
    if (!main) main = '<section><h2>Guide</h2><p style="color:var(--muted)">No step-by-step guide for this one yet. Check the sources for more.</p></section>';

    var side = "";
    if (facts) side += '<div class="side-card side-glance"><h2>At a glance</h2>' + facts + "</div>";
    side += '<div class="side-card side-sources"><h2>Sources</h2>' + (sources.length
      ? '<ul class="sources">' + sources.map(function (s) {
          var host = "";
          try { host = new URL(s.url).hostname.replace(/^www\./, ""); } catch (e) {}
          return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener"><span class="site">' + esc(s.site || host) + '</span><span class="title">' + esc(s.title || host) + "</span>" + GC.ICON.arrow + "</a></li>";
        }).join("") + "</ul>"
      : '<p style="color:var(--muted);font-size:.9rem">No sources listed yet.</p>') +
      (it.confidence ? '<p style="margin-top:.9rem;font-size:.8rem;color:var(--faint)">' + GC.confBadge(it.confidence) + " &nbsp;how well this entry is backed up</p>" : "") + "</div>";

    var prev = items[i - 1], next = items[i + 1];
    var pager = '<nav class="pager" aria-label="More ' + esc(T.label.toLowerCase()) + '">' +
      (prev ? '<a class="prev" href="' + GC.itemUrl(type, prev.id) + '"><span>Previous</span><b>' + esc(prev.name) + "</b></a>" : "") +
      (next ? '<a class="next" href="' + GC.itemUrl(type, next.id) + '"><span>Next</span><b>' + esc(next.name) + "</b></a>" : "") + "</nav>";

    el.innerHTML =
      '<div class="wrap">' +
        '<div class="appbar"><a class="back" href="' + backHref(it.id) + '"><span class="round">' + GC.ICON.left + "</span>" + esc(cardSet ? cardSet.name : T.page ? T.label : "Home") + "</a>" +
          '<div class="stepper">' +
            (prev ? '<a href="' + GC.itemUrl(type, prev.id) + '" aria-label="Previous: ' + esc(prev.name) + '">' + GC.ICON.left + "</a>" : '<span class="off" aria-hidden="true">' + GC.ICON.left + "</span>") +
            '<span class="pos">' + (i + 1) + "/" + items.length + "</span>" +
            (next ? '<a href="' + GC.itemUrl(type, next.id) + '" aria-label="Next: ' + esc(next.name) + '">' + GC.ICON.right + "</a>" : '<span class="off" aria-hidden="true">' + GC.ICON.right + "</span>") +
          "</div></div>" +
        '<header class="item-head"><div class="item-top' + (hero ? "" : " no-hero") + '"><div>' +
          '<p class="eyebrow">' + eyebrow + "</p>" +
          '<h1 class="display">' + esc(it.name) + "</h1>" +
          (it.summary ? '<p class="summary">' + esc(it.summary) + "</p>" : "") +
          (type === "trophies" && it.description ? '<p class="trophy-desc">"' + esc(it.description) + '"</p>' : "") +
          (type === "collectibles-other" && GC.needText(it) ? '<p class="item-need">' + esc(GC.needText(it)) + "</p>" : "") +
          '<div class="item-badges">' + GC.badgeHTML(it, type) + GC.confBadge(it.confidence) + "</div>" +
          '<div class="link-row" id="linkRow">' + linkSection() + "</div>" +
          '<label class="item-mark"><span class="tick"><input type="checkbox" id="markDone"' + (done ? " checked" : "") + '><span class="tick-box">' + GC.ICON.check + "</span></span>" + esc(T.mark) + "</label>" +
        "</div>" + hero + "</div></header>" +
        '<div class="item-grid"><div class="item-main">' + main + '</div><aside class="item-side">' + side + "</aside></div>" +
        pager +
        (prev || next ? '<p class="swipe-hint">Swipe sideways for ' + (prev && next ? "previous / next" : next ? "next" : "previous") + "</p>" : "") +
      "</div>";
    bindSwipe(prev, next);
    if (T.dynamicName) GC.displayName(type).then(function (n) {
      var b = el.querySelector(".appbar .back");
      if (b && n && b.lastChild && b.lastChild.nodeType === 3) b.lastChild.nodeValue = n;
    });

    /* Back goes back in history when we came from the list, so its scroll position is kept. */
    var back = el.querySelector(".appbar .back");
    if (back) back.addEventListener("click", function (e) {
      try {
        var ref = new URL(document.referrer);
        var target = new URL(back.href);
        if (ref.origin === location.origin && ref.pathname === target.pathname && ref.search === target.search && history.length > 1) { e.preventDefault(); history.back(); }
      } catch (err) {}
    });

    var mark = document.getElementById("markDone");
    mark.addEventListener("change", function () {
      if (!GC.confirmLinkedUntick(type, it.id, mark.checked)) { mark.checked = true; return; }
      GC.toggleDone(type, it.id, mark.checked);
    });
    document.addEventListener("progress:change", function () {
      mark.checked = GC.isDone(type, it.id);
      var lr = document.getElementById("linkRow");
      if (lr) lr.innerHTML = linkSection();
    });

    /* images -> lightbox */
    var lbImages = images.map(function (im, k) { return { src: im.src, alt: im.caption || it.name + ", image " + (k + 1), caption: im.caption, credit: im.credit }; });
    el.querySelectorAll("[data-lb-index]").forEach(function (fr) {
      var k = +fr.getAttribute("data-lb-index");
      /* placeholders (missing files) are swapped in by core.js and marked data-no-zoom */
      var open = function (e) { if (fr.hasAttribute("data-no-zoom")) return; e.preventDefault(); window.GCLightbox.open(lbImages, k); };
      fr.addEventListener("click", open);
      fr.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") open(e); });
    });

    /* videos: lazy embed with start time */
    el.querySelectorAll("[data-video]").forEach(function (fr) {
      var o = videos[+fr.getAttribute("data-video")];
      fr.querySelector(".video-play").addEventListener("click", function () {
        var src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(o.y.id) + "?autoplay=1&rel=0" + (o.y.start ? "&start=" + o.y.start : "");
        fr.innerHTML = '<iframe src="' + src + '" title="' + esc(o.v.title || "Video") + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe>';
      });
    });
  }

  /* Swipe left/right on the page for next/previous (touch only, ignores media and sideways-scrolling rows). */
  var swipeBound = false;
  function bindSwipe(prev, next) {
    if (swipeBound) return;
    swipeBound = true;
    var x0 = 0, y0 = 0, t0 = 0, active = false;
    el.addEventListener("touchstart", function (e) {
      active = e.touches.length === 1 && !e.target.closest(".shots, .videos, .chips, iframe, input, .lightbox-overlay");
      if (!active) return;
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now();
    }, { passive: true });
    el.addEventListener("touchend", function (e) {
      if (!active) return;
      active = false;
      var t = e.changedTouches[0];
      var dx = t.clientX - x0, dy = t.clientY - y0;
      if (Date.now() - t0 > 700 || Math.abs(dx) < 80 || Math.abs(dy) > Math.abs(dx) * 0.5) return;
      var target = dx < 0 ? next : prev;
      if (target) location.href = GC.itemUrl(type, target.id);
    }, { passive: true });
  }
})();
