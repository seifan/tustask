import {createServer} from 'node:http';
import {readFile, mkdtemp, rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';

// Serve only public application assets. Preview mode keeps all data in the test profile.
const root = resolve(import.meta.dirname, '..');
const assets = new Map([
  ['/', ['index.html', 'text/html']], ['/index.html', ['index.html', 'text/html']],
  ['/projects-ui.js', ['projects-ui.js', 'text/javascript']], ['/support-ui.js', ['support-ui.js', 'text/javascript']],
  ['/sw.js', ['sw.js', 'text/javascript']], ['/manifest.json', ['manifest.json', 'application/json']],
  ...['viratask-logo.png','icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png']
    .map(name => ['/icons/'+name, ['icons/'+name, 'image/png']])
]);
const server = createServer(async (req, res) => {
  const asset = assets.get(new URL(req.url, 'http://localhost').pathname);
  if (!asset || req.method !== 'GET') { res.writeHead(404).end(); return; }
  try { res.writeHead(200, {'Content-Type':asset[1]}); res.end(await readFile(join(root, asset[0]))); }
  catch { res.writeHead(404).end(); }
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/`;
const profile = await mkdtemp(join(tmpdir(), 'viratask-review-'));
const browser = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new','--disable-gpu','--no-first-run','--disable-background-networking',
  '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'
], {windowsHide:true, stdio:'ignore'});
let ws, browserError;
browser.on('error', error => { browserError = error; });
async function until(fn, label) {
  for (let i=0; i<100; i++) {
    if (browserError) throw browserError;
    try { const result=await fn(); if (result) return result; } catch {}
    await delay(100);
  }
  throw Error('Timed out: '+label);
}
try {
  const port = await until(async () => Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]), 'Chrome');
  const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.onopen=ok; ws.onerror=fail; });
  let sequence=0;
  const pending=new Map();
  ws.onmessage = event => {
    const message=JSON.parse(event.data), item=pending.get(message.id);
    if (!item) return;
    pending.delete(message.id); clearTimeout(item.timer);
    if (message.error) item.fail(Error(message.error.message)); else item.ok(message.result);
  };
  function command(method, params={}, sessionId) {
    const id=++sequence;
    return new Promise((ok, fail) => {
      const timer=setTimeout(() => { pending.delete(id); fail(Error('Timeout: '+method)); }, 8000);
      pending.set(id,{ok,fail,timer}); ws.send(JSON.stringify({id,method,params,sessionId}));
    });
  }
  for (const [width,height,mobile] of [[1440,900,false],[390,844,true]]) {
    const {targetId}=await command('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await command('Target.attachToTarget',{targetId,flatten:true});
    const call=(method,params) => command(method,params,sessionId);
    const evaluate=async expression => {
      const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if (result.exceptionDetails) throw Error(result.exceptionDetails.text);
      return result.result.value;
    };
    await call('Page.enable'); await call('Runtime.enable'); await call('Network.enable');
    await call('Network.setCacheDisabled',{cacheDisabled:true});
    await call('Network.setBypassServiceWorker',{bypass:true});
    await call('Emulation.setDeviceMetricsOverride',{width,height,mobile,deviceScaleFactor:1});
    await call('Page.addScriptToEvaluateOnNewDocument',{source:`
      window.reviewMetrics={lcp:0,cls:0};
      new PerformanceObserver(list=>{for(const e of list.getEntries())reviewMetrics.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});
      new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)reviewMetrics.cls+=e.value}).observe({type:'layout-shift',buffered:true});
    `});
    await call('Page.navigate',{url});
    await until(() => evaluate("document.readyState==='complete' && !!document.querySelector('#bPreview')"), 'page load');
    await delay(300);
    const initial=await evaluate(`({lcp:Math.round(reviewMetrics.lcp),cls:+reviewMetrics.cls.toFixed(3),
      load:Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd),
      transfer:performance.getEntriesByType('resource').reduce((n,e)=>n+e.transferSize,0)})`);
    await evaluate("document.querySelector('#bPreview').click()");
    await until(() => evaluate("!document.querySelector('#app').hidden"), 'preview');
    await delay(350);
    const layout=await evaluate(`({width:innerWidth,scroll:document.documentElement.scrollWidth,dir:document.documentElement.dir})`);
    assert.equal(layout.dir,'rtl'); assert.ok(layout.scroll<=layout.width,JSON.stringify(layout));
    console.log(JSON.stringify({viewport:width, ...initial, ...layout}));
    await command('Target.closeTarget',{targetId});
  }
} finally {
  if (ws) ws.close();
  browser.kill(); server.close();
  // The unique directory was created above exclusively for this run.
  await delay(500); await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:200}).catch(()=>{});
}
