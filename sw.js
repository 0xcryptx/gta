/* GTA 6 Companion - service worker (offline support).
   - Pages: network first, cached copy when offline (item/?type=..&id=.. falls back to the item/ shell).
   - data/*.json: network first so research updates show up, cached copy when offline.
   - assets/img/ (item photos): cache first, so they load instantly on repeat visits.
   - CSS/JS/icons/fonts: served from cache, refreshed in the background.
   When you bump ?v= on style.css / *.js in the HTML, bump ASSET_V below to match,
   and bump CACHE to drop old caches. */
var CACHE = "gta6c-v40";
var IMG_CACHE = "gta6c-img-v1";   /* images: cache first, kept across app updates */
var ASSET_V = "40";

var PAGES = ["./", "completion/", "trophies/", "watches/", "weapons/", "vehicles/", "cards/", "waink/", "meditation/", "other/", "collectibles/", "tips/", "item/"];
var ASSETS = [
  "assets/css/style.css?v=" + ASSET_V,
  "assets/js/core.js?v=" + ASSET_V,
  "assets/js/home.js?v=" + ASSET_V,
  "assets/js/backup.js?v=" + ASSET_V,
  "assets/js/list.js?v=" + ASSET_V,
  "assets/js/completion.js?v=" + ASSET_V,
  "assets/js/collectibles.js?v=" + ASSET_V,
  "assets/js/item.js?v=" + ASSET_V,
  "assets/js/lightbox.js?v=" + ASSET_V,
  "assets/js/trophies.js?v=" + ASSET_V,
  "assets/js/sets.js?v=" + ASSET_V,
  "assets/logo/favicon.png?v=" + ASSET_V,
  "assets/logo/favicon-32.png?v=" + ASSET_V,
  "assets/logo/apple-touch-icon.png?v=" + ASSET_V,
  "assets/logo/mark.png?v=" + ASSET_V,
  "assets/logo/icon-192.png",
  "assets/img/placeholder.svg",
  "assets/img/trophy-grades/platinum.svg",
  "assets/img/trophy-grades/gold.svg",
  "assets/img/trophy-grades/silver.svg",
  "assets/img/trophy-grades/bronze.svg",
  "assets/logo/icon-512.png",
  "manifest.webmanifest?v=" + ASSET_V,
  "favicon.ico?v=" + ASSET_V
];
var DATA = ["meta", "completion", "trophies", "watches", "weapons", "vehicles", "cards", "waink", "meditation", "collectibles-other", "tips"].map(function (n) { return "data/" + n + ".json"; });

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      /* add one by one so a missing data file doesn't break the install */
      return Promise.all(PAGES.concat(ASSETS, DATA).map(function (u) {
        return c.add(new Request(u, { cache: "reload" })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf("gta6c-") === 0 && k !== CACHE && k !== IMG_CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function networkFirst(req, fallbackUrl) {
  return fetch(req).then(function (res) {
    if (res && res.ok) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
    }
    return res;
  }).catch(function () {
    return caches.match(req).then(function (hit) {
      if (hit) return hit;
      return caches.match(req, { ignoreSearch: true }).then(function (hit2) {
        if (hit2) return hit2;
        return (fallbackUrl ? caches.match(fallbackUrl) : Promise.resolve(null)).then(function (hit3) { return hit3 || Response.error(); });
      });
    });
  });
}

function cacheFirst(req) {
  return caches.open(IMG_CACHE).then(function (c) {
    return c.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok) c.put(req, res.clone());
        return res;
      });
    });
  });
}

function staleWhileRevalidate(req) {
  return caches.open(CACHE).then(function (c) {
    return c.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && (res.ok || res.type === "opaque")) c.put(req, res.clone());
        return res;
      }).catch(function () { return hit || Response.error(); });
      return hit || net;
    });
  });
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  var scope = new URL(self.registration.scope);

  if (url.origin === location.origin) {
    if (!url.pathname.startsWith(scope.pathname)) return;
    if (req.mode === "navigate") { e.respondWith(networkFirst(req, scope.href)); return; }
    if (/\.json$/.test(url.pathname)) { e.respondWith(networkFirst(req)); return; }
    if (url.pathname.indexOf("/assets/img/") > -1 && url.pathname.indexOf("/trophy-grades/") === -1 && !/placeholder\.svg$/.test(url.pathname)) { e.respondWith(cacheFirst(req)); return; }
    e.respondWith(staleWhileRevalidate(req));
    return;
  }
  /* fonts + the lightbox library */
  if (/^(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net)$/.test(url.hostname)) {
    e.respondWith(staleWhileRevalidate(req));
  }
});
