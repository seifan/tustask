import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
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
await api('save',token,{rev:0,data:[
  {id:'personal_open',title:'وظیفهٔ شخصی در انتظار',status:'todo',pri:0,steps:[]},
  {id:'personal_done',title:'وظیفهٔ شخصی تکمیل‌شده',status:'done',pri:0,steps:[]}
]});
const {id}=await api('v2_create_project',token,{title:'بازطراحی وب‌سایت سازمانی',description:'آزمون محلی'});
const project_id=id;
async function create(entity,data) {
  const snapshot=await api('project_structure_get',token,{project_id});
  return api('project_structure_save',token,{project_id,revision:snapshot.project.schedule_revision,entity,data});
}
const parent=await create('task',{title:'وظیفه نمونه'});
await create('subtask',{title:'زیرکار نمونه',parent_id:parent.id,start_date:'2027-01-03',end_date:'2027-01-06'});
const completedChild=await create('subtask',{title:'زیرکار تکمیل‌شده',parent_id:parent.id,start_date:'2027-01-03',end_date:'2027-01-06'});
const snapshot=await api('project_structure_get',token,{project_id});
await api('project_task_progress',token,{project_id,revision:snapshot.project.schedule_revision,task_id:completedChild.id,status:'done'});
await create('task',{title:'مرحلهٔ میانی',start_date:'2027-01-03',end_date:'2027-01-10'});
const second=await create('task',{title:'مرحله دوم',start_date:'2027-01-07',end_date:'2027-01-10'});
await create('task',{title:'بازهٔ مرجع محور زمان',start_date:'2026-12-10',end_date:'2027-02-01'});
const milestone=await create('task',{title:'انتشار آزمایشی',start_date:'2027-01-15',end_date:'2027-01-15',is_milestone:true,priority:'urgent'});
const phase=await create('phase',{title:'فاز آزمایشی'});
const phasedStage=await create('task',{title:'مرحلهٔ داخل فاز',phase_id:phase.id});
await create('subtask',{title:'زیرکار داخل فاز',parent_id:phasedStage.id,start_date:'2027-01-18',end_date:'2027-01-21'});
const scheduled=await api('project_structure_get',token,{project_id});
await api('project_dependency_save',token,{project_id,revision:scheduled.project.schedule_revision,task_id:second.id,prerequisite_id:completedChild.id});
const linked=await api('project_structure_get',token,{project_id});
await api('project_dependency_save',token,{project_id,revision:linked.project.schedule_revision,task_id:milestone.id,prerequisite_id:completedChild.id});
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
async function reload() {
  const previousNavigation = await evaluate('performance.timeOrigin');
  await send('Page.reload');
  await until(() => evaluate('performance.timeOrigin !== ' + previousNavigation + ' && document.readyState === "complete"'), 'fresh document');
}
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
  await reload();
  await wait('.vt-nav [data-vt-route="projects"]');
  await click('.vt-nav [data-vt-route="projects"]');await wait('.project-card');await click('.project-card');
  await wait('.project-stage-subtask-toggle');
  assert.equal(await evaluate('[...document.querySelectorAll(".project-detail-tabs button")].some(b=>b.textContent.trim()==="ساختار پروژه")'),false);
  async function checkDependencyRoute() {
    await wait('.project-gantt-dependencies path[data-dependency-type="FS"]');
    await until(() => evaluate(`(() => {
      const layer = document.querySelector('.project-gantt-dependencies');
      const path = layer.querySelector('path');
      const origin = layer.getBoundingClientRect();
      const source = layer.bars.get(${JSON.stringify(String(completedChild.id))}).getBoundingClientRect();
      const target = layer.bars.get(${JSON.stringify(String(second.id))}).getBoundingClientRect();
      const blocker = [...layer.parentElement.querySelectorAll('.project-gantt-bar')]
        .find(bar => bar.getAttribute('aria-label').startsWith('مرحلهٔ میانی')).getBoundingClientRect();
      const start = path.getPointAtLength(0);
      if (Math.abs(origin.left + start.x - source.left) > 1) return false;
      const sourceBar = layer.bars.get(${JSON.stringify(String(completedChild.id))});
      const node = path.parentElement.querySelector('circle');
      if (!node || Math.abs(node.cx.baseVal.value - start.x) > 1
        || path.parentElement.style.getPropertyValue('--dependency-hue')
          !== sourceBar.closest('.project-gantt-row').style.getPropertyValue('--gantt-hue')) return false;
      let touchesTarget = false;
      for (let distance = 0; distance <= path.getTotalLength(); distance += 0.5) {
        const point = path.getPointAtLength(distance);
        if (point.x <= 24 || point.x >= origin.width - 24) return false;
        const x = point.x + origin.left, y = point.y + origin.top;
        if (x > blocker.left && x < blocker.right && y > blocker.top && y < blocker.bottom) return false;
        if (Math.abs(x - target.right) < 1 && Math.abs(y - (target.top + target.height / 2)) < 1) touchesTarget = true;
      }
      return touchesTarget;
    })()`), 'FS arrow uses the source hue and clears the intervening bar without a gutter detour');
  }
  for(const width of [1440,1024,390]) {
    await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
    assert.equal(await evaluate('document.querySelector(".project-stage-subtasks").hidden'),true);
    assert.equal(await evaluate('document.querySelector(".project-stage-subtask-toggle").textContent.trim()'),'‹۲');
    await click('.project-stage-subtask-toggle');
    assert.equal(await evaluate('document.querySelector(".project-stage-subtasks").hidden'),false);
    assert.match(await evaluate('document.querySelector(".project-stage-subtasks").textContent'),/زیرکار نمونه.*در انتظار/);
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('[data-timeline-task="${parent.id}"] .project-stage-subtask-check')].map(e=>e.textContent).sort()`),['','✓']);
    await click('.project-stage-subtask-toggle');
    if(width===1440) {
      await evaluate(`(() => {
        const search = document.querySelector('.project-stage-tools input[type="search"]');
        search.value = 'وظیفه نمونه';
        search.dispatchEvent(new Event('input'));
      })()`);
    }
    await textClick('.project-detail-tabs button','نمای کلی');
    const desktop=width>=901;
    const labels=()=>evaluate('[...document.querySelectorAll(".project-detail-tabs .vt-label")].map(e=>e.textContent)');
    if (desktop) {
      assert.deepEqual((await labels()).slice(0,2),['نمای کلی','مراحل پروژه']);
      assert.ok((await labels()).every(label=>!['گزارشات','نقاط عطف'].includes(label)));
      await wait('.vt-header .project-detail-breadcrumb');
      assert.equal(await exists('.project-detail-identity .project-desktop-description'),false);
      assert.equal(await exists('.project-desktop-summary'),false);
      assert.equal(await evaluate('document.querySelector(".project-gantt-host").hidden'),true);
      await wait('.project-timeline-chart .project-gantt-bar');
      assert.equal(await evaluate('document.querySelector(".project-timeline-metrics").children.length'),5);
      if(width===1440){
        const expanded=key=>evaluate(`document.querySelector('[data-timeline-key="${key}"]').getAttribute('aria-expanded')`);
        const phaseToggle=`[data-timeline-key="phase:${phase.id}"]`;
        const stageToggle=`[data-timeline-key="task:${phasedStage.id}"]`;
        assert.equal(await expanded('phase:'+phase.id),'false');
        assert.equal(await exists(stageToggle),false);
        assert.ok(await exists(`[data-timeline-key="task:${parent.id}"]`));
        await click(phaseToggle);
        assert.equal(await expanded('phase:'+phase.id),'true');
        assert.equal(await expanded('task:'+phasedStage.id),'false');
        assert.equal(await exists('.project-timeline-chart .project-gantt-subtask'),false);
        await click(stageToggle);
        assert.equal(await expanded('task:'+phasedStage.id),'true');
        assert.ok(await exists('.project-timeline-chart .project-gantt-subtask'));
      }
      await click('[data-timeline-action="close"]');
      assert.equal(await exists('.project-timeline-chart .project-gantt-subtask'),false);
      await click('[data-timeline-action="open"]');
      await checkDependencyRoute();
      assert.ok(await evaluate(`(() => {
        const chart=document.querySelector('.project-timeline-chart');
        const links=chart.querySelector('.project-gantt-dependencies g');
        const parent=chart.querySelector('[data-timeline-key="task:${phasedStage.id}"]').closest('.project-gantt-row');
        const child=parent.nextElementSibling;
        return links.querySelectorAll('path').length===2 && links.querySelectorAll('circle').length===1
          && parent.style.getPropertyValue('--gantt-hue')===child.style.getPropertyValue('--gantt-hue')
          && getComputedStyle(child).getPropertyValue('--gantt-fill')!==getComputedStyle(parent).getPropertyValue('--gantt-fill')
          && getComputedStyle(child.querySelector('.project-gantt-track')).backgroundImage.includes('repeating-linear-gradient');
      })()`));
      await click('[data-timeline-action="dependencies"]');
      assert.equal(await exists('.project-timeline-chart .project-gantt-dependencies'),false);
      await click('[data-timeline-action="dependencies"]');
      await click('.project-timeline-chart .is-milestone');
      assert.equal(await evaluate('document.querySelector(".project-timeline-details").open'),true);
      assert.equal(await evaluate('document.querySelector("#project-timeline-detail-title").textContent'),'انتشار آزمایشی');
      assert.match(await evaluate('document.querySelector(".project-timeline-details dl").textContent'),/اولویتضروری/);
      if(width===1440){
        await textClick('.project-timeline-details button','ویرایش مرحله');
        assert.ok(await evaluate('[...document.querySelectorAll(".project-edit")].some(form=>!form.hidden)'));
        await textClick('.project-detail-tabs button','فازها');
        assert.match(await evaluate('document.querySelector("#projectWorkspace").textContent'),/مراحل بدون فاز/);
        await textClick('.project-detail-tabs button','نمای کلی');
      } else await textClick('.project-timeline-details button','بستن');
      if(width===1440){
        const sizes=await evaluate(`(() => {
          const empty = {project:{}, phases:[],tasks:[],dependencies:[]};
          const missing = ViraProjectGantt.renderTimeline(empty,[]);
          const large = ViraProjectGantt.renderTimeline({...empty,tasks:Array.from({length:500},(_,id)=>({
            id,title:'مرحله '+id,parent_id:null,effective_status:'todo',effective_progress:0
          }))},[]);
          const longSpan = ViraProjectGantt.renderTimeline({...empty,tasks:[{
            id:1,title:'بازهٔ طولانی',parent_id:null,effective_status:'todo',effective_start:'2000-01-01',effective_end:'2090-01-01'
          }]},[]);
          return [missing.querySelectorAll('.project-gantt-bar').length,large.querySelectorAll('.project-gantt-undated').length,
            longSpan.querySelectorAll('.project-gantt-tick').length <= 120];
        })()`);
        assert.deepEqual(sizes,[0,500,true]);
      }
    } else {
      await wait('.project-gantt-host:not([hidden]) .project-gantt-bar');
      assert.equal(await evaluate('document.querySelector(".project-gantt-host").hidden'),false);
      await until(async()=>JSON.stringify(await labels())===JSON.stringify(['مراحل پروژه','نمای کلی','پیوست‌ها','اعضا','فعالیت‌ها']),'mobile keeps its original tabs');
      await wait('#projectWorkspace .project-detail-breadcrumb');
      assert.equal(await evaluate('getComputedStyle(document.querySelector(".project-detail-progress")).display !== "none"'),true);
      assert.equal(await evaluate('getComputedStyle(document.querySelector(".project-gantt-host .project-gantt-dependencies")).display'),'none');
    }
    assert.ok(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1'));
    if(desktop){
      await click('.project-gantt-zoom [data-unit="7"]');
      assert.equal(await exists('.project-gantt-zoom [data-unit="7"][aria-pressed="true"]'),true);
      await checkDependencyRoute();
    }
    if(width===1440){
      await reload();
      await wait('.project-timeline-chart .project-gantt-bar');
      assert.equal(await evaluate('document.querySelector(".project-detail-tabs [aria-pressed=true]").textContent.trim()'),'نمای کلی');
      assert.equal(await exists(`[data-timeline-key="phase:${phase.id}"][aria-expanded="false"]`),true);
      await click(`[data-timeline-key="task:${parent.id}"]`);
    }
    if(process.env.VIRATASK_SCREENSHOTS && width!==1024){
      for (const theme of ['dark','light']) {
        await evaluate(`document.documentElement.dataset.theme = "${theme}"`);
        const shot=await send('Page.captureScreenshot',{format:'png'});
        await writeFile(join(process.env.VIRATASK_SCREENSHOTS,'timeline-'+width+'-'+theme+'.png'),Buffer.from(shot.data,'base64'));
      }
      await evaluate('delete document.documentElement.dataset.theme');
    }
    await textClick('.project-detail-tabs button','اعضا');
    assert.equal(await evaluate('document.querySelector(".project-detail-members").hidden'),false);
    if(width===1440){
      assert.equal(await exists('.project-detail-members .project-demo-portrait'),false);
      await evaluate(`(() => {
        const marker=document.createElement('meta');
        marker.name='viratask-local-demo-project';
        marker.content=${JSON.stringify(String(project_id))};
        document.head.append(marker);
      })()`);
      await click('.vt-header .project-detail-back');
      await wait('.project-card');
      assert.equal(await exists('.vt-header .project-detail-breadcrumb'),false);
      await click('.project-card');
      await wait('.project-detail-tabs');
      await textClick('.project-detail-tabs button','اعضا');
      await wait('.project-detail-members .project-demo-portrait');
      assert.match(await evaluate('getComputedStyle(document.querySelector(".project-detail-members .project-demo-portrait")).backgroundImage'),/demo-member-portraits\.png/);
    }
    if(width===390){
      await reload();
      await wait('.project-detail-members');
      assert.equal(await evaluate('document.querySelector(".project-detail-tabs [aria-pressed=true]").textContent.trim()'),'اعضا');
    }
    await textClick('.project-detail-tabs button','مراحل پروژه');
  }
  await click('.vt-nav [data-vt-route="tasks"]');
  for (const width of [1440,390]) {
    await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
    await reload();
    await wait('.vt-nav [data-vt-route="tasks"][aria-current="page"]');
    await wait('.task-group-toggle[aria-expanded="false"]');
    assert.equal(await exists('#completedTaskGroup[hidden]'),true);
    assert.equal(await exists('#board .col:not([hidden]) .card'),true);
    await click('.task-group-toggle');
    assert.equal(await exists('.task-group-toggle[aria-expanded="true"]'),true);
    assert.equal(await exists('#completedTaskGroup:not([hidden]) .card'),true);
    await click('.task-group-toggle');
    assert.equal(await exists('#completedTaskGroup[hidden]'),true);
    await click('#tabs .s-done');
    assert.equal(await exists('#tabs .s-done[aria-pressed="true"]'),true);
    assert.equal(await exists('.task-group-toggle[aria-expanded="true"]'),true);
    assert.equal(await exists('#completedTaskGroup:not([hidden]) .card'),true);
  }
  await evaluate(`sessionStorage.setItem('viratask-workspace', JSON.stringify({
    account: ${JSON.stringify(email)}, route: 'projects', projectId: -1, tab: 1
  }))`);
  await reload();
  await wait('#projectWorkspace[data-project-view="list"] .project-card');
  console.log('Project tabs, desktop Gantt, and completed task disclosure on desktop and mobile passed.');
} finally {
  if(ws)ws.close();
  chrome.kill();
  await delay(300);
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
