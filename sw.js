// اگر فایل‌های برنامه را تغییر دادی، عدد نسخه را بالا ببر تا کش قدیمی پاک شود.
var CACHE = 'my-tasks-v2-db-17';
var FILES = ['./', './index.html', './ui-v2.css', './focus-ui.css', './focus-core.js', './focus-ui.js', './personal-sync.js', './personal-backup.js', './app.js', './workspace-core.js', './project-widgets.js', './dashboard-ui.js', './task-tools-ui.js', './teams-ui.js', './projects-ui.js', './project-detail-ui.js', './inbox-ui.js', './settings-ui.js', './workspace-init.js', './support-ui.js', './manifest.json', './icons/viratask-logo.png', './icons/pomodoro-icon-192.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];
var PATHS = new Set(FILES.map(function (file) { return new URL(file, self.registration.scope).href; }));

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.startsWith('my-tasks-') && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var url = new URL(e.request.url);
  url.search = '';
  if (!PATHS.has(url.href)) return;
  e.respondWith(fetch(e.request).then(function(response){
    if(response.ok){
      // Requests are confined to the same-origin list above; API and private files are never cached.
      var copy=response.clone();
      caches.open(CACHE).then(function(cache){return cache.put(url.href,copy);}).catch(function(){});
      return response;
    }
    if(response.status>=500)return caches.match(url.href).then(function(hit){return hit||response;});
    return response;
  }).catch(function(){
    return caches.match(url.href).then(function(hit){return hit||Response.error();});
  }));
});
self.addEventListener('push', function (event) {
  event.waitUntil(self.registration.showNotification('یادآوری ViraTask', {
    body: 'موعد یکی از وظایف شما رسیده است.',
    icon: './icons/icon-192.png'
  }));
});
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(new URL('./index.html', self.registration.scope).href));
});
