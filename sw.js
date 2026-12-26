// اگر فایل‌های برنامه را تغییر دادی، عدد نسخه را بالا ببر تا کش قدیمی پاک شود.
var CACHE = 'my-tasks-v2-tustask-glass-90';
var FILES = ['./', './index.html', './assets/css/ui-v2.css', './assets/css/project-gantt.css', './assets/js/project-gantt.js', './assets/css/focus-ui.css', './assets/js/focus-core.js', './assets/js/focus-ui.js', './assets/js/personal-sync.js', './assets/js/projects-ui.js', './assets/js/support-ui.js', './manifest.json', './icons/pomodoro-icon-192.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];
FILES.push('./assets/js/project-drag.js','./assets/js/project-tree.js','./assets/css/project-tree.css','./assets/js/project-draft.js','./assets/css/project-draft.css');
FILES.push('./icons/tustask-wordmark.svg','./icons/tustask-wordmark-on-dark.svg','./icons/tustask-icon.svg','./icons/login-astrolabe.svg');
FILES.push('./assets/js/email-auth.js','./assets/css/email-auth.css','./assets/css/login.css','./demo-avatars.webp','./assets/js/reports-ui.js','./assets/css/reports-ui.css','./assets/js/calendar-ui.js','./assets/css/calendar-ui.css','./assets/js/settings-ui.js','./assets/js/settings-tabs.js','./assets/css/settings-tabs.css','./assets/js/preferences.js','./assets/js/profile-avatar.js','./assets/css/settings-ui.css','./assets/js/personal-backup.js');
FILES.push('./assets/js/chat-core.js','./assets/js/chat-files.js','./assets/js/chat-demo.js','./assets/js/chat-ui.js','./assets/css/chat-ui.css','./assets/js/assigned-tasks.js','./assets/css/assigned-tasks.css','./assets/js/project-activity.js','./assets/css/project-activity.css','./assets/js/project-members.js','./assets/css/project-members.css','./assets/js/task-schedule.js','./assets/js/task-form.js','./assets/css/task-form.css');
FILES.push('./assets/js/app.js','./assets/js/task-approval-ui.js','./assets/css/glass.css','./assets/js/glass-color.js',
  './assets/js/motion.js','./assets/js/windows-motion.js','./assets/js/dashboard-sequence.js','./icons/tustask-wordmark-project.svg',
  ...['Light','Regular','Medium','SemiBold','Bold','ExtraBold'].map(w=>'./assets/fonts/PeydaFaNumWeb-'+w+'.woff'));
// Old addresses that now lead to index.html. Installed apps may still start from them.
FILES.push('./glass.html','./classic.html');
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
    e.respondWith(fetch(e.request).catch(function () { return caches.match(url.href).then(function (hit) { return hit || caches.match('./index.html'); }); }));
  } else if (/\.(css|js)$/.test(url.pathname)) {
    // Styles and scripts must match the page, which also comes from the network first.
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(function (res) {
      return res.ok ? res : caches.match(url.href).then(function (hit) { return hit || res; });
    }, function (error) {
      return caches.match(url.href).then(function (hit) { if (hit) return hit; throw error; });
    }));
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
