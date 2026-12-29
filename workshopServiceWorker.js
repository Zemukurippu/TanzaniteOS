/* Tanzanite WorkShop virtual file server. Place beside desktop.html. */
const CACHE = 'Tanzanite_WorkShop_Files_v1';
const PREFIX = new URL(self.registration.scope).pathname + '__tanzanite_files__/';
self.addEventListener('install', event => { self.skipWaiting(); });
self.addEventListener('activate', event => { event.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(PREFIX)) return;
  event.respondWith((async () => {
    if (event.request.method !== 'GET') return new Response('Method not allowed', {status:405});
    const segments = url.pathname.slice(PREFIX.length).split('/');
    if (segments.length < 2 || !/^[a-z0-9-]{1,64}$/.test(segments[0]) || segments.slice(1).some(x => !x || x === '.' || x === '..')) return new Response('Invalid path', {status:400});
    const cache = await caches.open(CACHE);
    const result = await cache.match(url.origin + PREFIX + url.pathname.slice(PREFIX.length));
    if (!result) return new Response('Not installed', {status:404});
    const headers = new Headers(result.headers);
    headers.set('X-Content-Type-Options','nosniff');
    headers.set('Content-Security-Policy', "default-src 'self' blob: data: https: wss:; script-src 'self' " + self.location.origin + " blob: https: 'unsafe-inline'; style-src 'self' " + self.location.origin + " 'unsafe-inline' https:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'");
    return new Response(result.body,{status:200,headers});
  })());
});
