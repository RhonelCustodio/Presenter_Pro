/* ============================================================
   Presenter Pro — Offline Service Worker
   Caches app shell, scripts, styles, and CDN UI assets so
   worship presentations run reliably even without internet.
   ============================================================ */

const CACHE_NAME = 'presenter-pro-shell-v18';

const APP_ASSETS = [
  './',
  './index.html',
  './output.html',
  './stage.html',
  './stream.html',
  './remote.html',
  './css/styles.css?v=16',
  './js/config.js',
  './js/app.js?v=45',
  './js/store.js?v=16',
  './js/render.js?v=16',
  './js/live.js?v=16',
  './js/output.js?v=16',
  './js/stage.js?v=2',
  './js/cloud.js?v=12',
  './js/data.js',
  './js/bible.js?v=7',
  './js/bible-offline.js?v=1',
  './js/tools.js?v=2',
  './js/ai.js?v=1',
  './js/videos.js?v=6',
  './js/audio.js?v=1',
  './src/assets/P-logo.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Skip live APIs / Firestore / Bible API — handled by app offline fallback
  if (
    url.hostname.includes('firestore.googleapis.com') ||
    url.hostname.includes('identitytoolkit.googleapis.com') ||
    url.hostname.includes('securetoken.googleapis.com') ||
    url.hostname.includes('bible-api.com') ||
    url.hostname.includes('rest.api.bible')
  ) {
    return;
  }

  // Same-origin app files: network-first with cache fallback
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  // External CDN assets (Tailwind, Lucide, Google Fonts): cache-first with background refresh
  if (
    url.hostname === 'cdn.tailwindcss.com' ||
    url.hostname === 'unpkg.com' ||
    url.hostname.includes('fonts.googleapis.com') ||
    url.hostname.includes('fonts.gstatic.com')
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkFetch = fetch(req)
          .then((res) => {
            if (res && (res.status === 200 || res.type === 'opaque')) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
  }
});
