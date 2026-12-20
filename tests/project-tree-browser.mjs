import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';

const root=new URL(process.env.VIRATASK_TEST_URL||'http://127.0.0.1:8082');
assert.equal(root.hostname,'127.0.0.1');
async function api(action,token,extra={}) {
  const response=await fetch(new URL('/api.php',root),{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action,token,...extra})});
  const body=await response.json();
  assert.equal(response.status,200,action+' '+(body.error||''));
  return body;
}
const email=randomBytes(10).toString('hex')+'@example.test';
const {token}=await api('register',null,{email,password:randomBytes(24).toString('hex')});
const {id}=await api('v2_create_project',token,{title:'پروژه آزمون درخت',description:'آزمون محلی'});
const port=await new Promise((ok,fail)=>{
  const server=createServer();server.once('error',fail);
  server.listen(0,'127.0.0.1',()=>{const p=server.address().port;server.close(()=>ok(p));});
});
const profile=await mkdtemp(join(tmpdir(),'viratask-tree-browser-'));
const chrome=spawn(process.env.VIRATASK_CHROME_PATH||(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'google-chrome'),[
  '--headless=new','--disable-gpu','--no-first-run','--disable-background-networking',
  '--remote-debugging-address=127.0.0.1','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'
],{windowsHide:true,stdio:'ignore'});
let ws,seq=0;const pending=new Map();
async function until(fn,label) {
  for(let i=0;i<150;i++){try{const result=await fn();if(result)return result;}catch{}await delay(100);}
  throw Error('Timed out: '+label);
}
function send(method,params={}) {
  const id=++seq;return new Promise((resolve,reject)=>{
    pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));
  });
}
async function evaluate(expression) {
  const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);
  return result.result.value;
}
const exists=selector=>evaluate('Boolean(document.querySelector('+JSON.stringify(selector)+'))');
const wait=selector=>until(()=>exists(selector),selector);
const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
const textClick=(selector,label)=>evaluate('(()=>{const e=[...document.querySelectorAll('+JSON.stringify(selector)+')].find(x=>x.textContent.trim()==='+JSON.stringify(label)+');if(!e)throw Error("missing "+'+JSON.stringify(label)+');e.click()})()');
const action=(title,label)=>evaluate('(()=>{const row=[...document.querySelectorAll(".project-tree-row")].find(x=>x.querySelector(".project-tree-identity strong")?.textContent==='+JSON.stringify(title)+');if(!row)throw Error("row missing");row.querySelector("summary").click();const b=[...row.querySelectorAll("button")].find(x=>x.textContent.trim()==='+JSON.stringify(label)+');if(!b)throw Error("action missing");b.click()})()');
async function submitTitle(title) {
  await wait('dialog.project-sheet[open] input[type=text]');
  await evaluate('document.querySelector("dialog.project-sheet input[type=text]").value='+JSON.stringify(title));
  await click('dialog.project-sheet button[type=submit]');
  await until(async()=>!await exists('dialog.project-sheet[open]'),'dialog close');
  await wait('.project-tree-root');
}
const hasTitle=title=>until(()=>evaluate('[...document.querySelectorAll(".project-tree-identity strong")].some(x=>x.textContent==='+JSON.stringify(title)+')'),title);
try {
  const target=await until(async()=>(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'Chrome');
  ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(resolve=>ws.addEventListener('open',resolve,{once:true}));
  ws.addEventListener('message',e=>{
    const m=JSON.parse(e.data),p=pending.get(m.id);
    if(p){pending.delete(m.id);if(m.error)p.reject(Error(m.error.message));else p.resolve(m.result);}
  });
  await send('Page.enable');await send('Runtime.enable');
  await send('Page.navigate',{url:root.origin});
  await until(()=>evaluate('document.readyState==="complete" && location.origin==='+JSON.stringify(root.origin)),'origin');
  await evaluate('localStorage.setItem("my-tasks-token",'+JSON.stringify(token)+');localStorage.setItem("my-tasks-email",'+JSON.stringify(email)+')');
  await send('Page.reload');
  await wait('.vt-nav [data-vt-route="projects"]');
  await click('.vt-nav [data-vt-route="projects"]');await wait('.project-card');await click('.project-card');
  await wait('.project-detail-tabs');await textClick('.project-detail-tabs button','ساختار پروژه');await wait('.project-tree-root');
  await textClick('.project-tree-tools button','افزودن فاز');await submitTitle('فاز طراحی');await hasTitle('فاز طراحی');
  await textClick('.project-tree-tools button','افزودن وظیفه');await submitTitle('وظیفه نمونه');await hasTitle('وظیفه نمونه');
  await action('وظیفه نمونه','انتقال به فاز');await wait('dialog.project-sheet[open] select');
  await evaluate('(()=>{const s=document.querySelector("dialog.project-sheet select");s.selectedIndex=1})()');
  await click('dialog.project-sheet button[type=submit]');await until(async()=>!await exists('dialog.project-sheet[open]'),'move');await hasTitle('وظیفه نمونه');
  await action('وظیفه نمونه','افزودن زیرکار');await submitTitle('زیرکار نمونه');await hasTitle('وظیفه نمونه');
  await action('وظیفه نمونه','افزودن مورد چک‌لیست');await submitTitle('بررسی نمونه');
  await evaluate('(()=>{const r=[...document.querySelectorAll(".project-tree-row")].find(x=>x.querySelector("strong")?.textContent==="وظیفه نمونه");if(r.querySelector("button[aria-expanded=false]"))r.querySelector("button[aria-expanded=false]").click()})()');
  await hasTitle('بررسی نمونه');await action('بررسی نمونه','تبدیل به زیرکار');
  await until(async()=>!await exists('.project-tree-check'),'promote');
  await action('وظیفه نمونه','تبدیل به فاز');await wait('dialog.project-sheet[open]');
  await click('dialog.project-sheet button[type=submit]');await until(async()=>!await exists('dialog.project-sheet[open]'),'convert');
  await hasTitle('وظیفه نمونه');
  await action('فاز طراحی','ویرایش فاز');await wait('dialog.project-sheet[open]');
  const structure=await api('project_structure_get',token,{project_id:id});
  const phase=structure.phases.find(p=>p.title==='فاز طراحی');
  await api('project_structure_save',token,{project_id:id,revision:structure.project.schedule_revision,entity:'phase',id:phase.id,data:{title:'فاز تازه'}});
  await evaluate('document.querySelector("dialog.project-sheet input[type=text]").value="تغییر قدیمی"');
  await click('dialog.project-sheet button[type=submit]');
  await until(()=>evaluate('document.querySelector("dialog.project-sheet .msg")?.textContent.includes("تغییر کرده")'),'conflict');
  await click('dialog.project-sheet [aria-label="بستن"]');await hasTitle('فاز تازه');
  for(const width of [360,390,768,1440]) {
    await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
    const dimensions=await evaluate('({width:innerWidth,scroll:document.documentElement.scrollWidth})');
    assert.ok(dimensions.scroll<=dimensions.width+1,'tree overflow '+width);
    await textClick('.project-detail-tabs button','نمای کلی');await wait('.project-detail-pane:not([hidden])');
    await textClick('.project-detail-tabs button','ساختار پروژه');await wait('.project-tree-root');
  }
  console.log('Project tree browser flows, conflict and responsive layout passed.');
} finally {
  if(ws)ws.close();
  chrome.kill();
  await delay(300);
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
