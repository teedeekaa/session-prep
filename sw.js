const prefix = 'session-offline-'
const cacheName = prefix + 'v8'
const files = [
  './index.html',
  './manifest.webmanifest',
  './app/main.mjs',
  './app/math-format.mjs',
  './app/study.mjs',
  './app/styles.css',
  './app/data/analysis.json',
  './app/data/algebra.json',
  './app/data/english.json',
  './app/data/history.json',
  './app/data/history-practice.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
]
const index = new URL('./index.html', self.location).href
const assetUrls = new Set(files.map(path => new URL(path, self.location).href))

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(files.map(path => new Request(path, { cache: 'reload' })))))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName)
      .map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  if (request.mode !== 'navigate' && !assetUrls.has(request.url)) return
  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    const saved = await cache.match(request.mode === 'navigate' ? index : request)
    return saved ?? fetch(request)
  })())
})
