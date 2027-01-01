var CACHE="synesthesia-v4.3.0-37-1415";
var ASSETS=["./assets/esm-DFRKlzYj.js","./assets/fraunces-latin-400-italic-B7iDoVhm.woff","./assets/fraunces-latin-400-italic-ChpO6tcr.woff2","./assets/fraunces-latin-400-normal-6IfK1voy.woff2","./assets/fraunces-latin-400-normal-NUPT2cO8.woff","./assets/fraunces-latin-500-normal-BTR4KCeb.woff","./assets/fraunces-latin-500-normal-DnGCNyPD.woff2","./assets/fraunces-latin-600-normal-BFCDtZfi.woff2","./assets/fraunces-latin-600-normal-DL5QCzvS.woff","./assets/g-major-beams-CpFc_csJ.png","./assets/haydn-minuet-Cn112ube.png","./assets/ibm-plex-mono-latin-400-normal-B6RhGwqP.woff2","./assets/ibm-plex-mono-latin-400-normal-VQZwGNOI.woff","./assets/ibm-plex-mono-latin-500-normal-DCk7SIos.woff2","./assets/ibm-plex-mono-latin-500-normal-DRBRHyJt.woff","./assets/index-CVd1b01Q.js","./assets/index-RTz9Y5M7.css","./assets/mozart-k6-C8xW4fQh.png","./assets/outfit-latin-300-normal-AWLfuCom.woff","./assets/outfit-latin-300-normal-CRYTwY6m.woff2","./assets/outfit-latin-400-normal-BGsTXAXT.woff2","./assets/outfit-latin-400-normal-DMwTpYkH.woff","./assets/outfit-latin-500-normal-ClnHRwRh.woff","./assets/outfit-latin-500-normal-DKnIMDSk.woff2","./assets/outfit-latin-600-normal-B7SfZ07L.woff2","./assets/outfit-latin-600-normal-BEfTtDA7.woff","./assets/pdf-B2txVvy6.js","./assets/pdf.worker.min-yatZIOMy.mjs","./assets/twinkle-D8M-Qa7C.png","./favicon.svg","./icons/icon-192.png","./icons/icon-512.png","./index.html","./manifest.webmanifest","./schumann/meta.json","./schumann/shm.jpg","./version.json"];
self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) { return cache.addAll(ASSETS); }).then(function () {
    if (!self.registration.active) return self.skipWaiting();
  }));
});
self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) { return key !== CACHE; }).map(function (key) { return caches.delete(key); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  var navigate = event.request.mode === 'navigate' || (event.request.headers.get('accept') || '').indexOf('text/html') !== -1;
  if (navigate) {
    event.respondWith(fetch(event.request).then(function (response) {
      if (response && response.ok) {
        var copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
      }
      return response;
    }).catch(function () { return caches.match(event.request).then(function (cached) { return cached || caches.match('./index.html'); }); }));
    return;
  }
  event.respondWith(caches.match(event.request).then(function (cached) {
    var networked = fetch(event.request).then(function (response) {
      if (response && response.ok) {
        var copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
      }
      return response;
    }).catch(function () { return caches.match('./index.html'); });
    return cached || networked;
  }));
});
