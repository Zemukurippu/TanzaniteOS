const CACHE_NAME = 'Tanzanite-1';

const urlsToCache = [
  './'
];

// インストール
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(urlsToCache))
      .then(() => self.skipWaiting())
  );
});

// アクティベート
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys
          .filter(key =>
            key.startsWith('Tanzanite-') &&
            key !== CACHE_NAME
          )
          .map(key => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch
self.addEventListener('fetch', (event) => {
  const request = event.request;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // 外部APIなどはService Workerで処理しない
  if (url.origin !== self.location.origin) return;

  // HTMLはネットワーク優先
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
      .then(response => {
        if (!response.ok) {
          throw new Error('HTTP ' + response.status);
        }
        return response;
      })
      .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // その他のファイルはキャッシュ優先
  event.respondWith(
    caches.match(request).then(cached => {
      return cached || fetch(request);
    })
  );
});