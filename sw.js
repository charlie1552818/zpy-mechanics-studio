const SHELL_CACHE = 'zpy-mechanics-studio-shell-v23b';
const RUNTIME_CACHE = 'zpy-mechanics-studio-runtime-v23b';
const MAX_RUNTIME_ENTRIES = 56;

const BASE = self.registration.scope;
const PRECACHE_URLS = [
  BASE,
  BASE + 'index.html',
  BASE + 'manifest.webmanifest',
  BASE + 'favicon.svg',
  BASE + 'mindmaps/overview-mindmap.svg',
];

self.addEventListener('install', (event) => {
  // Prompt-type update: precache new shell, then wait until user clicks 「发现新版本 · 点击刷新」
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined)),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('zpy-mechanics-studio-') && k !== SHELL_CACHE && k !== RUNTIME_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function trimCache(cacheName, maxItems) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxItems) {
    await Promise.all(keys.slice(0, keys.length - maxItems).map((k) => cache.delete(k)));
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navigation requests: network-first with cached shell fallback for offline use
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put(BASE + 'index.html', copy)).catch(() => undefined);
          return res;
        })
        .catch(() => caches.match(BASE + 'index.html').then((r) => r || caches.match(BASE))),
    );
    return;
  }

  // JSON datasets: network-first so returning browsers never poison IndexedDB with stale JSON
  if (/\.json$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then((cache) =>
        fetch(req)
          .then((res) => {
            if (res && res.ok && res.status === 200) {
              cache.put(req, res.clone()).then(() => trimCache(RUNTIME_CACHE, MAX_RUNTIME_ENTRIES));
            }
            return res;
          })
          .catch(() => cache.match(req)),
      ),
    );
    return;
  }

  // Static JS/CSS/fonts/SVGs/PNGs: stale-while-revalidate (skip PDFs so 206 Range streaming stays native)
  const isCacheableAsset =
    /\.(?:js|css|woff2?|ttf|svg|png|webmanifest|wasm|wav)$/i.test(url.pathname);
  if (!isCacheableAsset) return;

  event.respondWith(
    caches.open(RUNTIME_CACHE).then(async (cache) => {
      const cached = await cache.match(req);
      const netPromise = fetch(req)
        .then((res) => {
          if (res && res.ok && res.status === 200) {
            cache.put(req, res.clone()).then(() => trimCache(RUNTIME_CACHE, MAX_RUNTIME_ENTRIES));
          }
          return res;
        })
        .catch(() => cached);
      return cached || netPromise;
    }),
  );
});
