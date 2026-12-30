'use strict';
/* Rede primeiro: versão nova aparece ao abrir; cache é só reserva offline. */
var CACHE = 'missoes-v11';
var ARQUIVOS = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'image.png'];
self.addEventListener('install', function (ev) {
  ev.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(ARQUIVOS.map(function (a) { return c.add(a).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (ev) {
  ev.waitUntil(caches.keys().then(function (chaves) {
    return Promise.all(chaves.map(function (ch) {
      return ch === CACHE ? null : caches.delete(ch);
    }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (ev) {
  if (ev.request.method !== 'GET') return;
  ev.respondWith(fetch(ev.request).then(function (resp) {
    if (resp && resp.ok && new URL(ev.request.url).origin === self.location.origin) {
      var copia = resp.clone();
      caches.open(CACHE).then(function (c) { c.put(ev.request, copia); });
    }
    return resp;
  }).catch(function () {
    return caches.open(CACHE).then(function (c) { return c.match(ev.request); });
  }));
});
