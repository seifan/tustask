// The accent colour of the interface. It is chosen in settings and stays on this device.
(function () {
  const key = 'tustask-glass-accent', fallback = '#008c65';
  function get() {
    try { const c=localStorage.getItem(key);return /^#[0-9a-f]{6}$/i.test(c||'') ? c : fallback; }
    catch { return fallback; }
  }
  function paint(c) {
    const rgb=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255)
      .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    const light=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
    document.documentElement.style.setProperty('--glass-accent',c);
    document.documentElement.style.setProperty('--glass-on-accent',light>.211?'#10232e':'#fff');
  }
  function set(c) {
    if (!/^#[0-9a-f]{6}$/i.test(c)) return;
    localStorage.setItem(key,c);paint(c);
  }
  paint(get());
  window.TusTaskGlassColor={get,set};
})();
