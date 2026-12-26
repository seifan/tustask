(function () {
  const key = 'tustask-app-template';
  const classicPage = location.pathname.endsWith('/classic.html');
  function read() {
    try { return localStorage.getItem(key) === 'classic' ? 'classic' : 'modern'; }
    catch { return classicPage ? 'classic' : 'modern'; }
  }
  function apply(value) {
    document.documentElement.dataset.appTemplate = value;
  }
  function save(value) {
    if (!['modern', 'classic'].includes(value)) throw Error('قالب معتبر نیست.');
    localStorage.setItem(key, value);
    apply(value);
    if ((value === 'classic') !== classicPage) {
      const target = new URL(value === 'classic' ? 'classic.html' : 'index.html', location.href);
      target.hash = location.hash;
      location.replace(target.href);
    }
  }
  apply(classicPage ? 'classic' : 'modern');
  window.TusTaskTemplate = {read, save, apply, current: () => classicPage ? 'classic' : 'modern'};
  if ((read() === 'classic') !== classicPage) save(read());
})();
