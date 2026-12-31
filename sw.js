'use strict';
/* ポケポケデッキ検索 Service Worker
   - 静的ファイル: network-first。ただし fetch の既定はブラウザのHTTPキャッシュ
     （GitHub Pages は max-age=600）を使うため、更新直後10分間は古い
     index.html / app.js が返ってしまう。cache:'no-cache' で必ず再検証する
     （変わっていなければ304で済む）。
   - data/*.json: network-first（失敗時はキャッシュ）
   - カード画像（外部）: cache-first のランタイムキャッシュ */
const CACHE_VERSION = 'v47';
const STATIC_CACHE = 'pokepoke-static-' + CACHE_VERSION;
const DATA_CACHE = 'pokepoke-data-' + CACHE_VERSION;
const IMAGE_CACHE = 'pokepoke-images-' + CACHE_VERSION;
const STATIC_FILES = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.webmanifest',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/energy-grass.png',
  './assets/energy-fire.png',
  './assets/energy-water.png',
  './assets/energy-lightning.png',
  './assets/energy-psychic.png',
  './assets/energy-fighting.png',
  './assets/energy-darkness.png',
  './assets/energy-metal.png',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then(cache => cache.addAll(STATIC_FILES.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => ![STATIC_CACHE, DATA_CACHE, IMAGE_CACHE].includes(k))
          .map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isData = url.origin === self.location.origin && /\/data\/[^/]+\.json$/.test(url.pathname);

  if (isData) {
    // network-first: 最新の集計を優先し、オフライン時はキャッシュ
    event.respondWith(
      fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then(res => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(DATA_CACHE).then(cache => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  if (url.origin !== self.location.origin) {
    // カード画像など外部リソース: cache-first
    if (req.destination === 'image') {
      event.respondWith(
        caches.open(IMAGE_CACHE).then(cache =>
          cache.match(req).then(hit => hit || fetch(req).then(res => {
            if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
            return res;
          }))
        )
      );
    }
    return;
  }

  // 同一オリジンの静的ファイル: network-first（更新をすぐ反映）、失敗時はキャッシュ
  event.respondWith(
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(STATIC_CACHE).then(cache => cache.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      if (req.mode === 'navigate') return caches.match('./index.html');
      throw new Error('offline');
    }))
  );
});
