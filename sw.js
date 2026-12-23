/* كاش البرنامج: هيكل الصفحة والمكتبات عشان الفتح والرفع يبقوا أسرع */
var CACHE = "exam-app-v23";
var SHELL = ["./", "./index.html", "./style.css?v=44", "./app.js?v=4",
  "./logic.js?v=36", "./parser.js?v=19", "./common.js?v=20",
  "./student.js?v=50", "./firebase-config.js?v=3",
  "./library.js?v=1", "./parser-extra.js?v=4", "./manifest.webmanifest",
  "./icon.svg", "./intro-poster.jpg"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.allSettled(SHELL.map(function (u) { return c.add(u); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  /* Firebase وPollinations وWikipedia: شبكة دايمًا، ما تتكاشش */
  if (/firestore|firebase|googleapis|pollinations|wikipedia/.test(url.hostname)) return;
  var cacheable = url.origin === location.origin ||
    /cdn\.jsdelivr\.net|gstatic\.com/.test(url.hostname);
  if (!cacheable) return;
  e.respondWith(caches.open(CACHE).then(function (cache) {
    return cache.match(e.request).then(function (hit) {
      var network = fetch(e.request).then(function (res) {
        if (res && res.status === 200) cache.put(e.request, res.clone());
        return res;
      }).catch(function () { return hit; });
      /* HTML: شبكة أولًا عشان التحديثات توصل، والكاش احتياطي دون اتصال */
      if (e.request.mode === "navigate") return network.then(function (r) { return r || hit; });
      return hit || network;
    });
  }));
});
