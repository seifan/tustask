(function () {
  const key = 'tustask-app-template';
  const colorKey = 'tustask-glass-accent';
  const pages = {modern:'index.html', classic:'classic.html', glass:'glass.html'};
  const defaultTemplate = 'glass';
  const filename = location.pathname.split('/').pop();
  const current = filename === 'classic.html' ? 'classic' : filename === 'glass.html' ? 'glass' : 'modern';
  function read() {
    try { const value=localStorage.getItem(key);return Object.hasOwn(pages,value) ? value : defaultTemplate; }
    catch { return defaultTemplate; }
  }
  function apply(value) { document.documentElement.dataset.appTemplate=value; }
  function navigate(value, keepQuery) {
    if (value !== current) {
      const target=new URL(pages[value],location.href);
      if (keepQuery) target.search=location.search;
      target.hash=location.hash;
      location.replace(target.href);
    }
  }
  function save(value) {
    if (!Object.hasOwn(pages,value)) throw Error('قالب معتبر نیست.');
    localStorage.setItem(key,value);
    navigate(value,false);
  }
  function getColor() {
    try { const c=localStorage.getItem(colorKey);return /^#[0-9a-f]{6}$/i.test(c||'') ? c : '#008c65'; }
    catch { return '#008c65'; }
  }
  function paintColor(c) {
    const rgb=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255)
      .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    const light=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
    document.documentElement.style.setProperty('--glass-accent',c);
    document.documentElement.style.setProperty('--glass-on-accent',light>.211?'#10232e':'#fff');
  }
  function setColor(c) {
    if (!/^#[0-9a-f]{6}$/i.test(c)) return;
    localStorage.setItem(colorKey,c);paintColor(c);
  }
  apply(current);
  if(current==='glass') paintColor(getColor());
  window.TusTaskTemplate={read,save,apply,current:()=>current,getColor,setColor};
  navigate(read(),true);
})();
