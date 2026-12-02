/* Fullscreen image viewer: the Jana Travel lightbox (website-kit gallery/gallery.js),
   adapted to open any set of images: GCLightbox.open([{src, alt, caption}], index).
   Swiper 11 is lazy-loaded on first open. Markup: #lightboxOverlay (see item/index.html). */
(function () {
  "use strict";
  var SWIPER_CSS = "https://cdn.jsdelivr.net/npm/swiper@11.1.14/swiper-bundle.min.css";
  var SWIPER_JS = "https://cdn.jsdelivr.net/npm/swiper@11.1.14/swiper-bundle.min.js";

  var IMAGES = [], COUNT = 0, builtFor = null;
  var currentSlide = 0, lightboxOpen = false, lightboxScrollPosition = 0;
  var swiper = null, swiperPromise = null, suppressCloseUntil = 0;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function preload(urls) { urls.forEach(function (src) { if (!src) return; var im = new Image(); im.decoding = "async"; im.referrerPolicy = "no-referrer"; im.src = src; }); }
  function norm(i) { return ((i % COUNT) + COUNT) % COUNT; }

  function ensureSwiperLoaded() {
    if (window.Swiper) return Promise.resolve(window.Swiper);
    if (!swiperPromise) {
      swiperPromise = new Promise(function (resolve, reject) {
        var link = document.createElement("link");
        link.rel = "stylesheet"; link.href = SWIPER_CSS;
        document.head.appendChild(link);
        var s = document.createElement("script");
        s.src = SWIPER_JS; s.async = true;
        s.onload = function () { resolve(window.Swiper); };
        s.onerror = function () { swiperPromise = null; reject(new Error("Failed to load Swiper")); };
        document.head.appendChild(s);
      });
    }
    return swiperPromise;
  }

  function buildLightboxSwiper() {
    if (swiper) { swiper.destroy(true, true); swiper = null; }
    var container = $("lightboxSwipeContainer");
    container.classList.add("swiper");
    var wrapper = document.createElement("div");
    wrapper.className = "swiper-wrapper";
    wrapper.innerHTML = IMAGES.map(function (im, i) {
      var near = i === norm(currentSlide) || i === norm(currentSlide - 1) || i === norm(currentSlide + 1);
      return '<div class="swiper-slide lightbox-image-container"><img src="' + esc(im.src) + '" alt="' + esc(im.alt) + '" draggable="false" referrerpolicy="no-referrer" loading="' + (near ? "eager" : "lazy") + '" decoding="async"></div>';
    }).join("");
    container.innerHTML = "";
    container.appendChild(wrapper);

    swiper = new window.Swiper(container, {
      slidesPerView: 1, spaceBetween: 0, speed: 300, loop: false,
      watchSlidesProgress: true, resistanceRatio: 0.85, threshold: 8, roundLengths: true,
      allowTouchMove: COUNT > 1, simulateTouch: false, touchStartPreventDefault: false,
      passiveListeners: true, initialSlide: currentSlide,
      on: { slideChange: function (inst) { setSlide(inst.activeIndex, "lightbox"); } }
    });

    /* Swipe past the first/last image wraps around instantly. */
    var startIndex = 0;
    swiper.on("touchStart", function () { startIndex = swiper.activeIndex; });
    swiper.on("touchEnd", function () {
      if (COUNT < 2) return;
      var diff = (swiper.touches && swiper.touches.diff) || 0;
      var idx = swiper.activeIndex;
      if (diff < -40 && idx >= COUNT - 1 && idx === startIndex) wrapTo(0);
      else if (diff > 40 && idx <= 0 && idx === startIndex) wrapTo(COUNT - 1);
    });
  }
  function wrapTo(i) {
    swiper.slideTo(i, 0);
    setSlide(i, "lightbox");
    requestAnimationFrame(function () { if (swiper.activeIndex !== i) swiper.slideTo(i, 0); });
  }

  var syncLock = false;
  function setSlide(index, source) {
    if (syncLock) return;
    syncLock = true;
    currentSlide = norm(index);
    if (source !== "lightbox" && swiper && lightboxOpen) swiper.slideTo(currentSlide, source === "arrow" ? 300 : 0);
    if (lightboxOpen) {
      $("lightboxCounter").textContent = (currentSlide + 1) + " / " + COUNT;
      var cap = $("lightboxCaption");
      var im = IMAGES[currentSlide] || {};
      if (cap) cap.textContent = [im.caption, im.credit ? "Image: " + im.credit : ""].filter(Boolean).join(" · ");
      preload([IMAGES[norm(currentSlide - 1)].src, IMAGES[currentSlide].src, IMAGES[norm(currentSlide + 1)].src]);
    }
    syncLock = false;
  }
  function changeSlide(dir) {
    if (COUNT < 2) return;
    var next = currentSlide + dir;
    if (next < 0 || next >= COUNT) { if (swiper) swiper.slideTo(norm(next), 0); setSlide(next, "api"); }
    else setSlide(next, "arrow");
  }

  function open(images, index) {
    IMAGES = images || [];
    COUNT = IMAGES.length;
    if (!COUNT) return;
    currentSlide = norm(index || 0);
    var key = IMAGES.map(function (i) { return i.src; }).join("|");
    // Defer so Android's synthetic click after touchend doesn't land on the overlay and close it.
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        ensureSwiperLoaded().then(function () {
          if (builtFor !== key) { buildLightboxSwiper(); builtFor = key; }
          openLightbox();
        }).catch(function (e) { console.error("Lightbox failed:", e); });
      });
    });
  }

  function openLightbox() {
    var overlay = $("lightboxOverlay");
    lightboxScrollPosition = window.scrollY;
    suppressCloseUntil = Date.now() + 500;
    overlay.classList.toggle("single", COUNT < 2);
    overlay.classList.add("active");
    var b = document.body.style;
    b.overflow = "hidden"; b.position = "fixed"; b.width = "100%"; b.top = "-" + lightboxScrollPosition + "px";
    document.documentElement.style.overflow = "hidden";
    lightboxOpen = true;
    swiper.update();
    swiper.slideTo(currentSlide, 0);
    setSlide(currentSlide, "api");
    overlay.querySelector(".lightbox-close").focus({ preventScroll: true });
  }

  function closeLightbox() {
    var overlay = $("lightboxOverlay");
    if (!lightboxOpen) return;
    overlay.classList.remove("active");
    var b = document.body.style;
    b.overflow = ""; b.position = ""; b.width = ""; b.top = "";
    var html = document.documentElement;
    html.style.overflow = "";
    html.style.scrollBehavior = "auto";
    window.scrollTo(0, lightboxScrollPosition);
    html.style.scrollBehavior = "";
    lightboxOpen = false;
    var trigger = document.querySelector('[data-lb-index="' + currentSlide + '"]');
    if (trigger) trigger.focus({ preventScroll: true });
  }

  function init() {
    var overlay = $("lightboxOverlay");
    if (!overlay) return;
    $("lightboxSwipeContainer").addEventListener("click", function (e) {
      if (lightboxOpen && e.target.closest("img")) e.stopPropagation();
    });
    overlay.addEventListener("click", function (e) {
      if (Date.now() < suppressCloseUntil) return;
      if (e.target.closest(".lightbox-close, .lightbox-btn, .lightbox-counter")) return;
      closeLightbox();
    });
    overlay.querySelector(".lightbox-close").addEventListener("click", closeLightbox);
    overlay.querySelector(".lightbox-prev").addEventListener("click", function (e) { e.stopPropagation(); changeSlide(-1); });
    overlay.querySelector(".lightbox-next").addEventListener("click", function (e) { e.stopPropagation(); changeSlide(1); });
    document.addEventListener("keydown", function (e) {
      if (!lightboxOpen) return;
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") changeSlide(-1);
      if (e.key === "ArrowRight") changeSlide(1);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  window.GCLightbox = { open: open, close: closeLightbox };
})();
