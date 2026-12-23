const SHELL_CACHE = 'zpy-mechanics-studio-shell-v33';
const RUNTIME_CACHE = 'zpy-mechanics-studio-runtime-v33';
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
  // Activate fresh deploys immediately so returning tabs never stay pinned on stale UI shells
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting()),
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

  // Navigation requests: revalidate against GitHub Pages bypassing 10-min browser HTTP cache
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(new Request(req, { cache: 'no-cache' }))
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put(BASE + 'index.html', copy)).catch(() => undefined);
          return res;
        })
        .catch(() => caches.match(BASE + 'index.html').then((r) => r || caches.match(BASE))),
    );
    return;
  }

  // JSON datasets: network-first with no-cache so returning browsers get fresh banks
  if (/\.json$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then((cache) =>
        fetch(new Request(req, { cache: 'no-cache' }))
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

  // Static hashed JS/CSS/fonts/SVGs/PNGs: stale-while-revalidate (skip PDFs so 206 Range stays native)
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
