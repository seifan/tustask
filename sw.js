// اگر فایل‌های برنامه را تغییر دادی، عدد نسخه را بالا ببر تا کش قدیمی پاک شود.
var CACHE = 'my-tasks-v2-tustask-desktop-assignments-49';
var FILES = ['./', './index.html', './ui-v2.css', './project-gantt.css', './project-gantt.js', './focus-ui.css', './focus-core.js', './focus-ui.js', './personal-sync.js', './projects-ui.js', './support-ui.js', './manifest.json', './icons/pomodoro-icon-192.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];
FILES.push('./project-drag.js','./project-tree.js','./project-tree.css','./project-draft.js','./project-draft.css');
FILES.push('./icons/tustask-wordmark.svg','./icons/tustask-wordmark-on-dark.svg','./icons/tustask-icon.svg');
FILES.push('./email-auth.js','./email-auth.css','./demo-avatars.webp','./reports-ui.js','./reports-ui.css','./calendar-ui.js','./calendar-ui.css','./settings-ui.js','./settings-tabs.js','./settings-tabs.css','./preferences.js','./profile-avatar.js','./settings-ui.css','./personal-backup.js');
var PATHS = new Set(FILES.map(function (file) { return new URL(file, self.registration.scope).href; }));

self.addEventListener('install', function (e) {
    e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES.map(function (file) { return new Request(new URL(file, self.registration.scope), { cache: 'reload' }); })); }));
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
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(function () { return caches.match('./index.html'); }));
  } else {
    e.respondWith(caches.match(url.href).then(function (hit) { return hit || fetch(e.request); }));
  }
});
self.addEventListener('push', function (event) {
  event.waitUntil(self.registration.showNotification('یادآوری TusTask', {
    body: 'موعد یکی از وظایف شما رسیده است.',
    icon: './icons/icon-192.png'
  }));
});
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(new URL('./index.html', self.registration.scope).href));
});
