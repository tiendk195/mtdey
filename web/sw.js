/* MTDEY service worker: cache the app shell, never the movie APIs or streams. */
const VERSION = '1.4.7';
const CACHE = 'mtdey-shell-v' + VERSION;
const SHELL = [
  './',
  'index.html',
  'style.css?v=' + VERSION,
  'app.js?v=' + VERSION,
  'favicon.svg',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // same-origin app shell only: leave the RoPhim proxy, APIs, posters and video segments alone
  if (url.origin !== location.origin || url.pathname.startsWith('/ro/')) return;

  if (req.mode === 'navigate') {
    // network first so a redeploy shows up immediately; cached shell when offline
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('index.html', copy));
          return res;
        })
        .catch(() => caches.match('index.html'))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    }))
  );
});
