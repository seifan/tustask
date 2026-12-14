const CACHE = 'viratask-v2';
const FILES = ['./index.html', './app.css', './app.js', './manifest.json'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE && (key.startsWith('viratask-') || key.startsWith('my-tasks-'))).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const scope = new URL(self.registration.scope);
  const allowed = FILES.some(file => new URL(file, scope).pathname === url.pathname);
  const navigation = request.mode === 'navigate' && (url.pathname === scope.pathname || url.pathname === new URL('./index.html', scope).pathname);
  if (!allowed && !navigation) return;
  event.respondWith(fetch(request, {cache:'no-cache'}).then(async response => {
    if (response.ok && response.type === 'basic') {
      const cache = await caches.open(CACHE);
      await cache.put(navigation ? new URL('./index.html', scope).href : request, response.clone());
    }
    return response;
  }).catch(async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(navigation ? new URL('./index.html', scope).href : request, {ignoreSearch:true})) || Response.error();
  }));
});
