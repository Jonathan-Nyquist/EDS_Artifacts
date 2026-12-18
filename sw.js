// Service worker for the EDS Artifacts site.
// - Pages and files from this site: network first (so edits pushed to GitHub show up
//   right away when online), falling back to the cached copy when offline.
// - Libraries and fonts from CDNs: cache first (they are versioned and never change).
// Bump VERSION when you add a new page to PRECACHE.
const VERSION = 'v1';
const CACHE = `eds-${VERSION}`;

const PRECACHE = [
  './',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './causality/',
  './jeopardy/',
  './jeopardy/banks/default.md',
  './pull-the-line/',
  './tables/',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // cache what we can; one missing file should not block installation
      .then((cache) => Promise.allSettled(PRECACHE.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('eds-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    event.respondWith(networkFirst(req));
  } else if (/(^|\.)(cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com)$/.test(url.hostname)) {
    event.respondWith(cacheFirst(req));
  }
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    // the request is rebuilt without cache:'no-store' etc. so its response can be stored
    const res = await fetch(req.url, { credentials: 'same-origin', cache: 'no-cache' });
    if (res.ok) cache.put(req.url, res.clone());
    return res;
  } catch (err) {
    const hit = (await cache.match(req.url)) ||
      // e.g. jeopardy/?bank=x offline: fall back to the page itself
      (req.mode === 'navigate' && await cache.match(req.url, { ignoreSearch: true }));
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  // opaque (no-cors) responses have status 0 but are still usable by <script>/<link>
  if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
  return res;
}
