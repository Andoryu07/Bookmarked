// Service worker: keeps the app usable offline.
// App files are served stale-while-revalidate (updates show on next launch),
// covers are cached on first view, Open Library requests always go to the network.

const VERSION = 'v2';
const APP_CACHE = `app-${VERSION}`;
const IMG_CACHE = 'covers';
const IMG_CACHE_LIMIT = 800;

const APP_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/motion.css',
  './css/responsive.css',
  './css/style.css',
  './js/achievements.js',
  './js/api.js',
  './js/app.js',
  './js/backup.js',
  './js/books.js',
  './js/components/activity.js',
  './js/components/badge.js',
  './js/components/barchart.js',
  './js/components/cover.js',
  './js/components/detail.js',
  './js/components/libaside.js',
  './js/components/libfilters.js',
  './js/components/log.js',
  './js/components/progress.js',
  './js/components/quick.js',
  './js/components/quotes.js',
  './js/components/rating.js',
  './js/components/related.js',
  './js/components/scanner.js',
  './js/components/shelf.js',
  './js/components/unlock.js',
  './js/db.js',
  './js/genres.js',
  './js/goal.js',
  './js/goodreads.js',
  './js/motion.js',
  './js/stats.js',
  './js/theme.js',
  './js/ui.js',
  './js/utils.js',
  './js/views/achievements.js',
  './js/views/author.js',
  './js/views/book.js',
  './js/views/diary.js',
  './js/views/import.js',
  './js/views/library.js',
  './js/views/quotes.js',
  './js/views/search.js',
  './js/views/settings.js',
  './js/views/stats.js',
  './js/views/subject.js',
  './js/views/toread.js',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon.svg',
  './icons/maskable-512.png',
  './icons/maskable.svg',
  './fonts/barlow-condensed-600-latin-ext.woff2',
  './fonts/barlow-condensed-600-latin.woff2',
  './fonts/barlow-condensed-800-latin-ext.woff2',
  './fonts/barlow-condensed-800-latin.woff2',
];

const IMAGE_HOSTS = ['covers.openlibrary.org'];
self.addEventListener('install', (event) => {
  // cache: 'reload' bypasses the HTTP cache so a new version is fetched fresh.
  event.waitUntil(
    caches.open(APP_CACHE)
      .then((c) => c.addAll(APP_FILES.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('app-') && k !== APP_CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function trimCache(name, limit) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - limit; i++) await cache.delete(keys[i]);
}

async function cacheFirstImage(request) {
  const cache = await caches.open(IMG_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok || res.type === 'opaque') {
    cache.put(request, res.clone()).then(() => trimCache(IMG_CACHE, IMG_CACHE_LIMIT));
  }
  return res;
}

async function staleWhileRevalidate(event) {
  const cache = await caches.open(APP_CACHE);
  const hit = await cache.match(event.request, { ignoreSearch: true });
  const network = fetch(event.request)
    .then((res) => {
      if (res.ok) cache.put(event.request, res.clone());
      return res;
    })
    .catch(() => null);
  if (hit) {
    event.waitUntil(network);
    return hit;
  }
  const res = await network;
  if (res) return res;
  // Offline navigation to an unknown URL: fall back to the shell.
  if (event.request.mode === 'navigate') return cache.match('./index.html');
  return Response.error();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (IMAGE_HOSTS.includes(url.hostname)) {
    event.respondWith(cacheFirstImage(request));
  } else if (url.origin === self.location.origin) {
    event.respondWith(staleWhileRevalidate(event));
  }
  // Everything else (Open Library searches and details) goes straight to the network.
});
