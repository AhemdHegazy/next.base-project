/**
 * Service Worker for Rigid ERP PWA
 *
 * The CACHE_VERSION token below is replaced at build time by the
 * `rigderp-build-version` Vite plugin (see vite.config.ts). Every production
 * build emits a unique version string (e.g. "1.0.0-202604201830") so old
 * caches are automatically purged on the next activation.
 */

const CACHE_VERSION = '%BUILD_VERSION%';
const APP_SHELL_CACHE = `app-shell-${CACHE_VERSION}`;
// Runtime cache for same-origin, non-API GETs. API responses are never
// cached — see the fetch handler for why.
const RUNTIME_CACHE = `runtime-${CACHE_VERSION}`;

// App shell assets to precache
const APP_SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
];

/**
 * Install event: Precache app shell
 */
self.addEventListener('install', (event) => {
  console.log('[SW] Installing service worker v' + CACHE_VERSION);
  
  event.waitUntil(
    caches.open(APP_SHELL_CACHE)
      .then((cache) => {
        console.log('[SW] Precaching app shell');
        return cache.addAll(APP_SHELL_ASSETS);
      })
      .then(() => {
        return self.skipWaiting();
      })
      .catch((error) => {
        console.error('[SW] Failed to precache app shell:', error);
      })
  );
});

/**
 * Activate event: Clean up old caches
 */
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating service worker v' + CACHE_VERSION);
  
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((name) => {
              // Remove old caches. `listings-*` and `api-*` were written
              // by earlier versions that cached JWT-protected responses —
              // they are dropped unconditionally, whatever their version
              // suffix, so no stale per-user data survives this update.
              return name.startsWith('listings-') ||
                     name.startsWith('api-') ||
                     name.startsWith('app-shell-') ||
                     name.startsWith('runtime-');
            })
            .filter((name) => {
              return name !== APP_SHELL_CACHE &&
                     name !== RUNTIME_CACHE;
            })
            .map((name) => {
              console.log('[SW] Deleting old cache:', name);
              return caches.delete(name);
            })
        );
      })
      .then(() => {
        return self.clients.claim();
      })
  );
});

/**
 * Fetch event: Implement caching strategies
 */
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests (they go through offline queue)
  if (request.method !== 'GET') {
    return;
  }

  // Skip cross-origin requests (unless same origin)
  if (url.origin !== self.location.origin && !url.pathname.startsWith('/api/')) {
    return;
  }

  // App shell: Cache-first
  if (APP_SHELL_ASSETS.some(asset => url.pathname === asset || url.pathname.endsWith('.js') || url.pathname.endsWith('.css'))) {
    event.respondWith(cacheFirst(request, APP_SHELL_CACHE));
    return;
  }

  // API: network-only, never cached.
  //
  // Every /api/v1/ endpoint is JWT-protected and role-scoped — a manager
  // sees only projects they lead, an engineer only their own rows. The
  // Cache API keys entries by URL and ignores the Authorization header,
  // so caching these responses hands one account's data to whoever
  // requests the same URL next. That is exactly how an admin's full
  // project list ended up rendering for a manager: the network-first
  // fetch tripped its 5 s timeout and the admin's cached response was
  // served instead. Do not reintroduce caching here without keying the
  // cache by user id.
  if (url.pathname.startsWith('/api/v1/')) {
    event.respondWith(networkOnly(request));
    return;
  }

  // Default: Network-first
  event.respondWith(networkFirst(request, RUNTIME_CACHE));
});

/**
 * Cache-first strategy: Check cache first, fallback to network
 */
async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  
  if (cached) {
    return cached;
  }
  
  try {
    const response = await fetch(request);
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    console.error('[SW] Cache-first fetch failed:', error);
    throw error;
  }
}

/**
 * Network-first strategy: Try network, fallback to cache
 */
async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  
  try {
    const response = await fetch(request, {
      // 5 second timeout
      signal: AbortSignal.timeout(5000),
    });
    
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    console.log('[SW] Network failed, trying cache:', error);
    const cached = await cache.match(request);
    if (cached) {
      return cached;
    }
    throw error;
  }
}

/**
 * Network-only strategy: Always fetch from network
 */
async function networkOnly(request) {
  return fetch(request);
}

/**
 * Background sync: Process offline queue
 */
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-queue') {
    event.waitUntil(syncQueue());
  }
});

/**
 * Sync offline queue
 */
async function syncQueue() {
  try {
    // Notify main thread to process queue
    const clients = await self.clients.matchAll();
    clients.forEach((client) => {
      client.postMessage({
        type: 'SYNC_QUEUE',
        timestamp: Date.now(),
      });
    });
  } catch (error) {
    console.error('[SW] Background sync failed:', error);
    throw error; // Retry sync
  }
}

/**
 * Message handler
 */
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  
  if (event.data && event.data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      caches.delete(event.data.cacheName)
        .then(() => {
          return self.clients.matchAll().then((clients) => {
            clients.forEach((client) => {
              client.postMessage({
                type: 'CACHE_CLEARED',
                cacheName: event.data.cacheName,
              });
            });
          });
        })
    );
  }
});
