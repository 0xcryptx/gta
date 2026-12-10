/* Home: "Save my progress" downloads every tick on this device as one JSON file.
   File: { app, version, name, exportedAt, counts: {type: n}, total, progress: {type: {id: 1}} }
   "progress" is the exact localStorage value, so it can be imported into accounts later. */
(function () {
  "use strict";
  var GC = window.GC;
  var form = document.getElementById("backupForm");
  if (!form) return;
  var nameEl = document.getElementById("backupName");
  var countEl = document.getElementById("backupCount");
  var statusEl = document.getElementById("backupStatus");

  function read() {
    try {
      var v = JSON.parse(localStorage.getItem(GC.SITE.storageKey) || "{}");
      return v && typeof v === "object" && !Array.isArray(v) ? v : {};
    } catch (e) { return {}; }
  }
  function summarise(progress) {
    var counts = {}, total = 0;
    Object.keys(progress).forEach(function (type) {
      var n = Object.keys(progress[type] || {}).length;
      if (n) { counts[type] = n; total += n; }
    });
    return { counts: counts, total: total };
  }
  function showCount() {
    var n = summarise(read()).total;
    countEl.textContent = n ? n + (n === 1 ? " tick" : " ticks") + " on this device" : "No ticks on this device yet";
  }
  function say(text, bad) {
    statusEl.textContent = text;
    statusEl.classList.toggle("is-bad", !!bad);
  }
  function download(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    say("Downloading " + filename + ". Keep this file safe.");
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var progress = read();
    var sum = summarise(progress);
    if (!sum.total) { say("There's nothing to save yet. Open this page in the same browser or app where you ticked things off.", true); return; }
    var name = nameEl.value.trim();
    if (!name) { say("Add your name first, so we know whose progress this is.", true); nameEl.focus(); return; }

    var now = new Date();
    var json = JSON.stringify({
      app: "gta6-companion", version: 1, name: name, exportedAt: now.toISOString(),
      total: sum.total, counts: sum.counts, progress: progress
    }, null, 2);
    var filename = "gta6-progress-" + (GC.slug(name) || "save") + "-" + now.toISOString().slice(0, 10) + ".json";
    var blob = new Blob([json], { type: "application/json" });

    /* iPhone home-screen app: downloads are unreliable there, so open the share sheet (Save to Files, WhatsApp...). */
    if (navigator.standalone === true && navigator.canShare) {
      var file = new File([blob], filename, { type: "application/json" });
      if (navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file] }).then(function () { say("Saved " + filename + "."); }, function (err) {
          if (err && err.name === "AbortError") say("Not saved. Tap the button to try again.", true);
          else download(blob, filename);
        });
        return;
      }
    }
    download(blob, filename);
  });

  document.addEventListener("progress:change", showCount);
  showCount();
})();
