/* Flip Ledger offline support. Gets the newest version whenever there is signal
   and falls back to the saved copy when there isn't. No version number to bump. */
var CACHE = "flipledger-v5";
var SHELL = ["./", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: "reload" }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.map(function (k) { return k.indexOf("flipledger-") === 0 && k !== CACHE ? caches.delete(k) : null; }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;

  // fonts: keep a copy so the app looks right offline
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.open(CACHE).then(function (c) {
      return c.match(req).then(function (hit) {
        return hit || fetch(req).then(function (res) { c.put(req, res.clone()); return res; });
      });
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;

  var page = req.mode === "navigate", key = page ? "./" : req;
  var saved = function () { return caches.match(key); };
  var live = fetch(page ? url.href : req, { cache: "no-cache" }).then(function (res) {
    if (res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(key, copy); }); }
    return res;
  });
  // weak signal: after 2.5 seconds show the saved copy
  var slow = new Promise(function (ok) { setTimeout(ok, 2500); }).then(saved).then(function (hit) { return hit || live; });
  e.respondWith(Promise.race([live, slow]).catch(function () { return saved().then(function (hit) { return hit || Response.error(); }); }));
});
