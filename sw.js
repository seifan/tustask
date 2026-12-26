// اگر فایل‌های برنامه را تغییر دادی، عدد نسخه را بالا ببر تا کش قدیمی پاک شود.
var CACHE = 'my-tasks-v2-tustask-approval-89';
var FILES = ['./', './index.html', './assets/css/ui-v2.css', './assets/css/project-gantt.css', './assets/js/project-gantt.js', './assets/css/focus-ui.css', './assets/js/focus-core.js', './assets/js/focus-ui.js', './assets/js/personal-sync.js', './assets/js/projects-ui.js', './assets/js/support-ui.js', './manifest.json', './icons/pomodoro-icon-192.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];
FILES.push('./assets/js/project-drag.js','./assets/js/project-tree.js','./assets/css/project-tree.css','./assets/js/project-draft.js','./assets/css/project-draft.css');
FILES.push('./icons/tustask-wordmark.svg','./icons/tustask-wordmark-on-dark.svg','./icons/tustask-icon.svg','./icons/login-astrolabe.svg');
FILES.push('./assets/js/email-auth.js','./assets/css/email-auth.css','./assets/css/login.css','./demo-avatars.webp','./assets/js/reports-ui.js','./assets/css/reports-ui.css','./assets/js/calendar-ui.js','./assets/css/calendar-ui.css','./assets/js/settings-ui.js','./assets/js/settings-tabs.js','./assets/css/settings-tabs.css','./assets/js/preferences.js','./assets/js/profile-avatar.js','./assets/css/settings-ui.css','./assets/js/personal-backup.js');
FILES.push('./assets/js/chat-core.js','./assets/js/chat-files.js','./assets/js/chat-demo.js','./assets/js/chat-ui.js','./assets/css/chat-ui.css','./assets/js/assigned-tasks.js','./assets/css/assigned-tasks.css','./assets/js/project-activity.js','./assets/css/project-activity.css','./assets/js/project-members.js','./assets/css/project-members.css','./assets/js/task-schedule.js','./assets/js/task-form.js','./assets/css/task-form.css','./assets/js/roadmap-ui.js','./assets/css/roadmap-ui.css');
FILES.push('./classic.html','./assets/js/app-template.js','./assets/css/template-options.css');
FILES.push(...["./classic-assets/css/assigned-tasks.css", "./classic-assets/css/calendar-ui.css", "./classic-assets/css/chat-ui.css", "./classic-assets/css/email-auth.css", "./classic-assets/css/focus-ui.css", "./classic-assets/css/login.css", "./classic-assets/css/project-activity.css", "./classic-assets/css/project-draft.css", "./classic-assets/css/project-gantt.css", "./classic-assets/css/project-members.css", "./classic-assets/css/project-tree.css", "./classic-assets/css/reports-ui.css", "./classic-assets/css/settings-tabs.css", "./classic-assets/css/settings-ui.css", "./classic-assets/css/task-form.css", "./classic-assets/css/ui-v2.css", "./classic-assets/js/assigned-tasks.js", "./classic-assets/js/calendar-ui.js", "./classic-assets/js/chat-core.js", "./classic-assets/js/chat-demo.js", "./classic-assets/js/chat-files.js", "./classic-assets/js/chat-ui.js", "./classic-assets/js/email-auth.js", "./classic-assets/js/focus-core.js", "./classic-assets/js/focus-ui.js", "./classic-assets/js/personal-backup.js", "./classic-assets/js/personal-sync.js", "./classic-assets/js/preferences.js", "./classic-assets/js/profile-avatar.js", "./classic-assets/js/project-activity.js", "./classic-assets/js/project-draft.js", "./classic-assets/js/project-drag.js", "./classic-assets/js/project-gantt.js", "./classic-assets/js/project-members.js", "./classic-assets/js/project-tree.js", "./classic-assets/js/projects-ui.js", "./classic-assets/js/reports-ui.js", "./classic-assets/js/settings-tabs.js", "./classic-assets/js/settings-ui.js", "./classic-assets/js/support-ui.js", "./classic-assets/js/task-form.js", "./classic-assets/js/task-schedule.js"]);
FILES.push('./glass.html','./icons/tustask-wordmark-project.svg','./glass-assets/glass.css','./glass-assets/motion.js',
  './glass-assets/windows-motion.js','./glass-assets/projects-ui.js','./glass-assets/reports-ui.js',
  './glass-assets/dashboard-sequence.js',
  ...['Light','Regular','Medium','SemiBold','Bold','ExtraBold'].map(w=>'./glass-assets/fonts/PeydaFaNumWeb-'+w+'.woff'));
FILES.push('./assets/js/app.js','./assets/js/task-approval-ui.js');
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
    e.respondWith(fetch(e.request).catch(function () { return caches.match(url.href).then(function (hit) { return hit || caches.match('./glass.html'); }); }));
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
  event.waitUntil(self.clients.openWindow(new URL('./glass.html', self.registration.scope).href));
});
