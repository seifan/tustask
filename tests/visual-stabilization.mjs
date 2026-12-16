// Capture the real application against an explicitly supplied local test server.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';

const root = new URL(process.env.VIRATASK_TEST_URL || 'http://127.0.0.1:8082');
assert.equal(root.hostname, '127.0.0.1');
const phase = process.argv[2] || 'check';
assert.ok(['before', 'after', 'check'].includes(phase));
const out = resolve(process.env.VIRATASK_SCREENSHOT_DIR ||
  join(import.meta.dirname, '..', 'vira-design', 'audit-evidence', 'stabilization'));
async function api(action, token, data = {}) {
  const response = await fetch(new URL('/api.php', root), {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action, token, ...data}), signal:AbortSignal.timeout(10000)
  });
  const result = await response.json();
  assert.equal(response.status, 200, action + ' ' + (result.error || ''));
  return result;
}
async function account(name) {
  const email = randomBytes(10).toString('hex') + '@example.test';
  const {token} = await api('register', null, {email, password:randomBytes(24).toString('hex')});
  const username = name + '_' + randomBytes(5).toString('hex');
  await api('v2_profile', token, {username});
  return {email, token, username};
}
const owner = await account('visual_owner'), member = await account('visual_member');
const {current_user_id:memberId} = await api('v2_team_directory', member.token);
const {id:team} = await api('v2_create_project', owner.token, {
  kind:'team', title:'تیم عملیات محصول', description:'هماهنگی انتشار و پشتیبانی',
  color:'#5269b3', icon:'people', members:[{user_id:memberId, role:'Member'}]
});
const today = new Date();
const date = new Date(today.getFullYear(), today.getMonth(), today.getDate());
const iso = d => d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
const due = new Date(date); due.setDate(due.getDate()+5);
const {id:project} = await api('v2_create_project', owner.token, {
  title:'بازبینی سامانه پشتیبانی', description:'بررسی مسیرهای پاسخگویی',
  category:'محصول', priority:'important', due_date:iso(due)
});
await api('v2_team_link', owner.token, {team_id:team, project_id:project});
for (const [title,status] of [['بررسی درخواست‌ها','done'],['مرور مستندات','doing'],['آزمون پاسخگویی','todo']]) {
  const {id} = await api('v2_create_task', owner.token, {project_id:project,title,assignee_ids:[memberId]});
  if (status !== 'todo') await api('v2_status', owner.token, {task_id:id,status});
}
const tasks = [
  {id:'visual_a',title:'مرور گزارش پشتیبانی',cat:'محصول',status:'todo',pri:2,steps:[],reminderAt:iso(date)+'T23:50'},
  {id:'visual_b',title:'آماده‌سازی جلسه',cat:'هماهنگی',status:'doing',pri:1,steps:[],reminderAt:iso(due)+'T10:00'},
  {id:'visual_c',title:'مرور بازخوردها',cat:'محصول',status:'done',pri:0,steps:[],completedAt:today.toISOString()}
];
await api('save', owner.token, {rev:0,data:[...tasks,{_viratasksMeta:true,categories:['محصول','هماهنگی']}]});
const end=Date.now()-60000;
await api('focus_record',owner.token,{
  session_id:randomBytes(16).toString('hex'),phase:'focus',started_at:end-1500000,
  ended_at:end,duration_seconds:1500,context_kind:'personal',personal_task_id:'visual_a'
});

const port = await new Promise((resolve,reject) => {
  const server=createServer();server.once('error',reject);
  server.listen(0,'127.0.0.1',()=>{const p=server.address().port;server.close(()=>resolve(p));});
});
const profile=await mkdtemp(join(tmpdir(),'viratask-visual-'));
const chrome=spawn(process.env.VIRATASK_CHROME_PATH ||
  (process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'google-chrome'),[
  '--headless=new','--disable-gpu','--no-first-run','--disable-background-networking',
  '--remote-debugging-address=127.0.0.1','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'
],{windowsHide:true,stdio:'ignore'});
let ws,seq=0;const pending=new Map();
async function until(fn,label) {
  for(let i=0;i<200;i++){try{const result=await fn();if(result)return result;}catch{}await delay(100);}
  throw Error('Timed out: '+label);
}
function send(method,params={}) {
  const id=++seq;return new Promise((resolve,reject)=>{
    pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));
  });
}
async function evaluate(expression) {
  const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.text);
  return r.result.value;
}
const wait = (selector,label=selector) => until(()=>evaluate('Boolean(document.querySelector('+JSON.stringify(selector)+'))'),label);
const click = selector => evaluate('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');if(!e)throw Error("missing control");e.click();})()');
async function capture(name,width) {
  const dimensions=await evaluate('({width:innerWidth,scroll:document.documentElement.scrollWidth})');
  if(phase==='after'||phase==='check')assert.ok(dimensions.scroll<=dimensions.width+1,name+' horizontal overflow at '+width);
  if(phase==='check'||![390,1440].includes(width))return;
  const dir=join(out,phase);await mkdir(dir,{recursive:true});
  await evaluate('document.fonts.ready');await delay(250);
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(join(dir,name+'-'+width+'.png'),Buffer.from(shot.data,'base64'),{flag:'wx'});
}
async function route(name) {
  await click('[data-vt-route="'+name+'"]');
  const selectors={dashboard:'#dashboard:not([hidden]) .vt-stat',tasks:'#personalWorkspace:not([hidden]) .task-group',
    projects:'#projectWorkspace[data-project-view="list"] .project-card',teams:'#projectWorkspace[data-team-view="main"] .team-card-open',
    reports:'#projectWorkspace:not([hidden]) .workspace-stats',settings:'#projectWorkspace:not([hidden]) .workspace-section'};
  await wait(selectors[name],name);
}
try {
  const target=await until(async()=> (await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'),'Chrome');
  ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(resolve=>ws.addEventListener('open',resolve,{once:true}));
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);if(m.error)p.reject(Error(m.error.message));else p.resolve(m.result);}});
  await send('Page.enable');await send('Runtime.enable');
  await send('Page.navigate',{url:root.origin});
  await until(()=>evaluate('location.origin==='+JSON.stringify(root.origin)+' && document.readyState==="complete"'),'origin');
  await evaluate('localStorage.setItem("my-tasks-token",'+JSON.stringify(owner.token)+');localStorage.setItem("my-tasks-email",'+JSON.stringify(owner.email)+')');
  await send('Page.reload');
  await wait('.vt-nav [data-vt-route="dashboard"]','shell');
  for(const width of [360,390,430,768,1024,1440,1920]) {
    const height=width<=430?844:900;
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<=430});
    for(const page of ['dashboard','tasks','projects','teams','reports','settings']) {
      await route(page);await capture(page,width);
      if(page==='projects'){
        await click('.project-card');await wait('#projectWorkspace[data-project-view="detail"] .project-detail-stats','project detail');await capture('project-detail',width);
      }
      if(page==='teams'){
        await click('.team-card-open');await wait('.team-overview-section','team detail');await capture('team-detail',width);
      }
      if(page==='dashboard'){
        await evaluate('window.ViraFocus.open()');await wait('.focus-dialog[open]','focus dialog');
        await capture('pomodoro',width);await click('.focus-dialog .focus-close');
      }
    }
    console.log('Viewport '+width+' passed');
  }
} finally {
  ws?.close();if(chrome.exitCode===null){chrome.kill();await Promise.race([new Promise(r=>chrome.once('exit',r)),delay(2000)]);}
  if(profile.startsWith(join(tmpdir(),'viratask-visual-')))await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200}).catch(()=>{});
}
