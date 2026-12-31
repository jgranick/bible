// Keeps what has been read, so it can be read again with no connection.
//
// The page and its scripts are asked of the network first, so a new version is taken when
// there is one. Everything else is kept the first time it is fetched and answered from
// what was kept after that. Data files carry the build they belong to (?v=...); when a
// newer build's copy of a file arrives it replaces the older one, and with no connection
// an older build's copy is better than none.
const KEPT = 'reader';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

async function answer(request) {
  const cache = await caches.open(KEPT);
  const page = request.mode === 'navigate';
  if (!page) {
    // The same file is asked for with different headers by a script tag and by fetch().
    const kept = await cache.match(request, { ignoreVary: true });
    if (kept) return kept;
  }
  try {
    const fresh = await fetch(request);
    if (fresh.ok) {
      await cache.delete(request, { ignoreSearch: true });
      await cache.put(request, fresh.clone());
    }
    return fresh;
  } catch (error) {
    const old = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
    if (old) return old;
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(answer(request));
});
