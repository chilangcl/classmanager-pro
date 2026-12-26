/* Sổ Chủ Nhiệm Số — ClassManager Pro Service Worker (Standalone PWA v2026) */
const CACHE_NAME = 'classmanager-pro-pwa-v2026-7';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './icon.svg',
  './css/base.css',
  './css/modules.css',
  './css/theme-25d.css',
  './css/pwa.css',
  './js/ui-helpers.js',
  './js/auth.js',
  './js/dashboard.js',
  './js/students.js',
  './js/attendance.js',
  './js/conduct.js',
  './js/reports.js',
  './js/users.js',
  './js/excel-settings.js',
  './js/ai.js',
  './js/classes-guest.js',
  './js/notifications-pwa.js',
  './js/vnedu-export.js',
  './js/parentmsg.js',
  './js/bulk-code-update.js',
  './js/theme-pwa-engine.js'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        STATIC_ASSETS.map((url) => cache.add(url).catch(() => null))
      );
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return null;
        })
      )
    ).then(() => self.clients.claim())
  );
});

/* Network-first strategy: luôn lấy dữ liệu & giao diện mới nhất từ mạng,
   tuyệt đối không can thiệp vào API Supabase (supabase.co) */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.hostname.includes('supabase.co') || url.protocol.startsWith('chrome-extension')) {
    return;
  }

  event.respondWith(
    fetch(req)
      .then((networkRes) => {
        if (networkRes && networkRes.status === 200 && url.origin === self.location.origin) {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return networkRes;
      })
      .catch(() => {
        return caches.match(req).then((cached) => cached || caches.match('./index.html'));
      })
  );
});
