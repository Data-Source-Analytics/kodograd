/* КодоГрад — service worker: офлайн-режим для PWA.
   Все пути относительные, поэтому приложение работает и в подпапке
   GitHub Pages (https://логин.github.io/репозиторий/). */

var CACHE = 'kodograd-static-v3'

var PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/app.js',
  './js/data.js',
  './js/highlight.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
  './images/mascot-hero.png',
  './images/mascot-gamedev.png',
  './images/mascot-webdev.png',
  './images/mascot-think.png',
  './images/mascot-celebrate.png'
]

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(function (cache) {
        return Promise.allSettled(PRECACHE.map(function (url) { return cache.add(url) }))
      })
      .then(function () { return self.skipWaiting() })
  )
})

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k !== CACHE }).map(function (k) { return caches.delete(k) }))
      })
      .then(function () { return self.clients.claim() })
  )
})

self.addEventListener('fetch', function (event) {
  var req = event.request
  if (req.method !== 'GET') return

  var url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname === new URL('sw.js', self.location.href).pathname) return

  /* Открытие страницы: сначала сеть, при офлайне — кэш */
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(function (res) {
          var copy = res.clone()
          caches.open(CACHE).then(function (c) { c.put('./index.html', copy) }).catch(function () {})
          return res
        })
        .catch(function () {
          return caches.match('./index.html').then(function (cached) { return cached || caches.match(req) })
        })
    )
    return
  }

  /* Остальные файлы: сначала кэш, потом сеть */
  event.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) return cached
      return fetch(req).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone()
          caches.open(CACHE).then(function (c) { c.put(req, copy) }).catch(function () {})
        }
        return res
      })
    })
  )
})
