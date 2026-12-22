const CACHE_PREFIX = 'zenith-shell-runner-';
const CACHE_NAME = `${CACHE_PREFIX}v1`;
const appScope = self.registration.scope;
const appShell = [
  new URL('./', appScope).href,
  new URL('index.html', appScope).href,
  new URL('manifest.webmanifest', appScope).href,
  new URL('icons/icon-192.png', appScope).href,
  new URL('icons/icon-512.png', appScope).href,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        await cache.addAll(appShell);
        const indexUrl = new URL('index.html', appScope).href;
        const indexResponse = await cache.match(indexUrl);

        if (!indexResponse) {
          throw new Error('The app shell index could not be cached.');
        }

        const indexHtml = await indexResponse.text();
        const assetUrls = [...indexHtml.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css)(?:\?[^"']*)?)["']/gi)]
          .map(([, assetUrl]) => new URL(assetUrl, indexUrl))
          .filter((assetUrl) => assetUrl.origin === self.location.origin)
          .map((assetUrl) => assetUrl.href);

        await cache.addAll(assetUrls);
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((cacheName) => cacheName.startsWith(CACHE_PREFIX) && cacheName !== CACHE_NAME)
            .map((cacheName) => caches.delete(cacheName)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const requestUrl = new URL(request.url);

  if (request.method !== 'GET' || requestUrl.origin !== self.location.origin) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) ?? caches.match(new URL('index.html', appScope).href)),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(
      (cachedResponse) =>
        cachedResponse ??
        fetch(request).then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
          }
          return response;
        }),
    ),
  );
});
