import {createServer} from 'node:http';
import {readFile, mkdtemp, mkdir, writeFile, rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';

// Serve only public application assets. Preview mode keeps all data in the test profile.
const root = resolve(import.meta.dirname, '..');
const assets = new Map([
  ['/', ['index.html', 'text/html']], ['/index.html', ['index.html', 'text/html']],
  ['/assets/css/ui-v2.css', ['assets/css/ui-v2.css', 'text/css']],
  ['/assets/css/focus-ui.css', ['assets/css/focus-ui.css', 'text/css']],
  ['/assets/js/focus-core.js', ['assets/js/focus-core.js', 'text/javascript']],
  ['/assets/js/focus-ui.js', ['assets/js/focus-ui.js', 'text/javascript']],
  ['/assets/js/personal-sync.js', ['assets/js/personal-sync.js', 'text/javascript']],
  ['/assets/js/personal-backup.js', ['assets/js/personal-backup.js', 'text/javascript']],
  ['/assets/js/assigned-tasks.js', ['assets/js/assigned-tasks.js', 'text/javascript']], ['/assets/css/assigned-tasks.css', ['assets/css/assigned-tasks.css', 'text/css']],
  ['/assets/js/project-activity.js', ['assets/js/project-activity.js', 'text/javascript']], ['/assets/css/project-activity.css', ['assets/css/project-activity.css', 'text/css']], ['/assets/js/project-members.js', ['assets/js/project-members.js', 'text/javascript']], ['/assets/css/project-members.css', ['assets/css/project-members.css', 'text/css']],
  ['/assets/js/projects-ui.js', ['assets/js/projects-ui.js', 'text/javascript']], ['/assets/js/support-ui.js', ['assets/js/support-ui.js', 'text/javascript']],
  ['/sw.js', ['sw.js', 'text/javascript']], ['/manifest.json', ['manifest.json', 'application/json']],
  ...['viratask-logo.png','pomodoro-icon-192.png','icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png']
    .map(name => ['/icons/'+name, ['icons/'+name, 'image/png']])
]);
// Read-only synthetic responses for checking workspace layouts without a database.
const project={id:1,title:'پروژه آزمایشی',kind:'project',role:'admin',priority:'normal',category:'طراحی'};
const team={id:2,title:'تیم آزمایشی',kind:'team',role:'viewer',team_icon:'people'};
const fixtureTask={id:10,title:'مرحله آزمایشی',status:'todo',priority:'normal',due_at:'2030-01-01 23:59:59'};
const fixtureMember={user_id:1,username:'مدیر آزمایشی',role:'admin',active:1};
let failProjectTasks=false;
const savedFocus=new Map();
const fixtures={
  v2_projects:{projects:[project,team]},
  v2_my_tasks:{tasks:[]},
  v2_notifications:{notifications:[]},
  v2_tasks:{tasks:[fixtureTask],dependencies:[],assignments:[],pending_assignments:[],declined_assignments:[]},
  v2_members:{members:[fixtureMember]},
  v2_project_access:{permissions:1023,archived:false},
  v2_project_invitations:{invitations:[]},
  v2_team_detail:{
    team:{team_id:team.id,title:team.title,manager_id:1,archived:0},
    members:[{...fixtureMember,role_name:'Team Manager'}],
    projects:[{...project,total:1,completed:0,archived:0}],
    roles:[],activity:[],permissions:0,current_user_id:1
  }
};
const server = createServer(async (req, res) => {
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/api.php'&&req.method==='POST'){
    try {
      let body='';
      for await(const chunk of req){body+=chunk;if(body.length>65536)throw Error('Request too large');}
      const input=JSON.parse(body), {action,project_id}=input;
      if(action==='focus_list'){
        res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({sessions:[...savedFocus.values()]}));return;
      }
      if(action==='focus_record'){
        savedFocus.set(input.session_id,input);
        res.writeHead(200,{'Content-Type':'application/json'}).end('{"ok":true}');return;
      }
      if((action==='v2_tasks'&&failProjectTasks)||(['v2_tasks','v2_members'].includes(action)&&project_id===2)){
        res.writeHead(403).end('{}');return;
      }
      if(!Object.hasOwn(fixtures,action)){res.writeHead(404).end('{}');return;}
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(fixtures[action]));
    } catch {res.writeHead(400).end('{}');}
    return;
  }
  const asset = assets.get(pathname);
  if (!asset || req.method !== 'GET') { res.writeHead(404).end(); return; }
  try { const body=await readFile(join(root, asset[0])); res.writeHead(200, {'Content-Type':asset[1]}); res.end(body); }
  catch { res.writeHead(404).end(); }
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/`;
const reviewOutput=process.env.UI_REVIEW_OUTPUT;
if(reviewOutput)await mkdir(reviewOutput,{recursive:true});
const profile = await mkdtemp(join(tmpdir(), 'viratask-review-'));
const browser = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new','--disable-gpu','--no-first-run','--disable-background-networking',
  '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'
], {windowsHide:true, stdio:'ignore'});
let ws, browserError;
browser.on('error', error => { browserError = error; });
async function until(fn, label) {
  for (let i=0; i<150; i++) {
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
    const message=JSON.parse(event.data);
    if(message.method==='Page.javascriptDialogOpening') {
      browserError=Error('Unexpected browser dialog: '+message.params.message);
      void command('Page.handleJavaScriptDialog',{accept:false},message.sessionId).catch(()=>{});
      return;
    }
    const item=pending.get(message.id);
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
  for (const [width,height,mobile] of [[1440,900,false],[1024,768,false],[768,1024,true],[390,844,true],[360,800,true]]) {
    savedFocus.clear();
    const {targetId}=await command('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await command('Target.attachToTarget',{targetId,flatten:true});
    const call=(method,params) => command(method,params,sessionId);
    const evaluate=async expression => {
      const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if (result.exceptionDetails) throw Error(result.exceptionDetails.text);
      return result.result.value;
    };
    const screenshot=async name=>{
      if(!reviewOutput||![1440,390].includes(width))return;
      const {data}=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
      await writeFile(join(reviewOutput,`${name}-${width}.png`),Buffer.from(data,'base64'));
    };
    await call('Page.enable'); await call('Runtime.enable'); await call('Network.enable');
    await call('Storage.clearDataForOrigin',{origin:new URL(url).origin,storageTypes:'all'});
    await call('Network.setBlockedURLs',{urls:['https://fonts.googleapis.com/*','https://fonts.gstatic.com/*']});
    await call('Network.setCacheDisabled',{cacheDisabled:true});
    await call('Network.setBypassServiceWorker',{bypass:true});
    await call('Emulation.setDeviceMetricsOverride',{width,height,mobile,deviceScaleFactor:1});
    await call('Page.addScriptToEvaluateOnNewDocument',{source:`
      window.reviewMetrics={lcp:0,cls:0};
      new PerformanceObserver(list=>{for(const e of list.getEntries())reviewMetrics.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});
      new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)reviewMetrics.cls+=e.value}).observe({type:'layout-shift',buffered:true});
    `});
    await call('Page.navigate',{url});
    const loaded=()=>evaluate("document.readyState==='complete' && !!document.querySelector('#bPreview')");
    try { await until(loaded,'page load'); }
    catch {
      await call('Page.navigate',{url:url+'?retry='+width});
      await until(loaded,'page load after retry');
    }
    await delay(300);
    const initial=await evaluate(`({lcp:Math.round(reviewMetrics.lcp),cls:+reviewMetrics.cls.toFixed(3),
      load:Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd),
      transfer:performance.getEntriesByType('resource').reduce((n,e)=>n+e.transferSize,0)})`);
    await evaluate("document.querySelector('#bPreview').click()");
    await until(() => evaluate("!document.querySelector('#app').hidden"), 'preview');
    await delay(350);
    const layout=await evaluate(`({width:innerWidth,scroll:document.documentElement.scrollWidth,dir:document.documentElement.dir})`);
    assert.equal(layout.dir,'rtl'); assert.ok(layout.scroll<=layout.width,JSON.stringify(layout));
    await screenshot('dashboard');
    await until(()=>evaluate("!!document.querySelector('.focus-dash button')"),'focus dashboard');
    if(width===1440||width===390) {
      await evaluate("document.querySelector('.focus-dash button').click()");
      await until(()=>evaluate("!!document.querySelector('.focus-dialog[open]')"),'focus dialog');
      await until(()=>evaluate("document.querySelector('.focus-dialog h2 .focus-logo')?.naturalWidth > 0"),'Pomodoro logo loads');
      await screenshot('focus-dialog');
      await evaluate(`(()=>{const settings=document.querySelector('.focus-settings');settings.open=true;
        settings.querySelector('input').value='1';settings.querySelector('button').click()})()`);
      await evaluate("document.querySelector('.focus-dialog [data-focus-primary]').click(); document.querySelector('.focus-dialog [data-focus-primary]').click()");
      assert.equal(await evaluate("document.querySelector('.focus-mini').dataset.status"),'paused');
      await evaluate("document.querySelector('.focus-dialog .focus-close').click()");
      await until(()=>evaluate("document.activeElement?.dataset.focusReturn==='dashboard'"),'focus returns to dashboard');
      assert.equal(await evaluate("document.querySelector('.focus-mini').getAttribute('aria-label')"),'باز کردن تایمر پومودورو');
      await call('Page.reload');
      await until(()=>evaluate("!!document.querySelector('#bPreview')&&!document.querySelector('#auth').hidden"),'preview reload');
      await evaluate("document.querySelector('#bPreview').click()");
      await until(()=>evaluate("!document.querySelector('.focus-mini').hidden"),'restored timer');
      assert.equal(await evaluate("document.querySelector('.focus-mini').dataset.status"),'paused');
      await evaluate("document.querySelector('.focus-mini').click(); document.querySelector('.focus-dialog [data-focus-primary]').click()");
      await evaluate(`(()=>{const key='viratask-focus-v1:preview', state=JSON.parse(localStorage.getItem(key));
        state.state.endsAt=Date.now()-1;state.state.startedAt=state.state.endsAt-state.state.durations.focus*1000;
        const value=JSON.stringify(state);localStorage.setItem(key,value);
        window.dispatchEvent(new StorageEvent('storage',{key,newValue:value}))})()`);
      await until(()=>evaluate("document.querySelector('.focus-mini').dataset.status==='completed'"),'background completion');
      assert.equal(await evaluate("JSON.parse(localStorage.getItem('viratask-focus-v1:preview')).history.length"),1);
      await evaluate("document.querySelector('.focus-dialog [data-focus-primary]').click(); document.querySelector('.focus-dialog .focus-close').click()");
    }
    await evaluate("document.querySelector('#personalOpen').click()");
    await until(() => evaluate("!document.querySelector('#personalWorkspace').hidden"), 'personal tasks');
    await delay(250);
    const tasks=await evaluate(`({tabs:document.querySelectorAll('#personalWorkspace .tab').length,
      groups:document.querySelectorAll('#personalWorkspace .task-group').length,
      checks:document.querySelectorAll('#personalWorkspace .task-check input').length,
      width:innerWidth,scroll:document.documentElement.scrollWidth})`);
    assert.equal(tasks.tabs,4); assert.equal(tasks.groups,3); assert.ok(tasks.checks>=6,JSON.stringify(tasks));
    assert.ok(tasks.scroll<=tasks.width,JSON.stringify(tasks));
    await screenshot('tasks');
    if(width===1440||width===390) {
      await evaluate("document.querySelector('#personalWorkspace .focus-start').click()");
      await until(()=>evaluate("!!document.querySelector('.focus-dialog[open]')"),'personal focus');
      assert.equal(await evaluate("JSON.parse(localStorage.getItem('viratask-focus-v1:preview')).state.context.kind"),'personal');
      await evaluate("document.querySelector('.focus-dialog .focus-close').click(); document.querySelectorAll('#personalWorkspace .focus-start')[1].click()");
      await until(()=>evaluate("document.querySelector('.focus-dialog').textContent.includes('برای شروع وظیفه جدید')"),'switch confirmation');
      await evaluate("window.confirm=()=>true; document.querySelector('.focus-controls .focus-secondary').click(); document.querySelector('.focus-dialog .focus-close').click()");
    }
    await evaluate("document.querySelector('#personalWorkspace .task-check input').click()");
    await evaluate("document.querySelector('#fab').click()");
    await until(() => evaluate("!document.querySelector('#sheet').hidden"), 'create task sheet');
    await evaluate("document.querySelector('#sheet .task-title-input').focus()");
    assert.equal(await evaluate("getComputedStyle(document.querySelector('#sheet .task-title-input')).outlineStyle"),'solid');
    await screenshot('task-sheet');
    await evaluate(`(()=>{const input=document.querySelector('#sheet .task-title-input');
      input.value='وظیفه آزمایشی';input.dispatchEvent(new Event('input',{bubbles:true}));
      document.querySelector('#sheet .sheet-header .primary').click()})()`);
    await until(() => evaluate("document.querySelector('#personalWorkspace .board').textContent.includes('وظیفه آزمایشی')"), 'created task');
    await evaluate("document.querySelector('#settingsOpen').click()");
    await until(() => evaluate("!!document.querySelector('#projectWorkspace .workspace-section')"), 'settings');
    await delay(250);
    const settings=await evaluate("({width:innerWidth,scroll:document.documentElement.scrollWidth})");
    assert.ok(settings.scroll<=settings.width,JSON.stringify(settings));
    await evaluate("(()=>{const s=document.querySelector('#projectWorkspace select');s.value='light';s.dispatchEvent(new Event('change'))})()");
    assert.equal(await evaluate("document.documentElement.dataset.theme"),'light');
    await evaluate("(()=>{const s=document.querySelector('#projectWorkspace select');s.value='';s.dispatchEvent(new Event('change'))})()");
    await screenshot('settings');
    await evaluate("document.querySelector('#reportsOpen').click()");
    await until(() => evaluate("!!document.querySelector('#projectWorkspace .workspace-stats')"), 'reports');
    await delay(250);
    await screenshot('reports');
    await evaluate("previewMode=false; token='synthetic-ui-fixture'; email='synthetic-ui-user'; document.dispatchEvent(new Event('viratask-session')); document.querySelector('#projectsOpen').click()");
    await until(() => evaluate("!!document.querySelector('#projectWorkspace .project-card')"), 'project list');
    await delay(250);
    await screenshot('projects');
    await evaluate("document.querySelector('#projectWorkspace .project-card').click()");
    await until(() => evaluate("!!document.querySelector('#projectWorkspace[data-project-view=detail] .project-detail-stats')"), 'project detail');
    await delay(250);
    await screenshot('project-detail');
    if(width===1440||width===390) {
      await evaluate("document.querySelector('#projectWorkspace .focus-start').click()");
      await until(()=>evaluate("!!document.querySelector('.focus-dialog[open]')"),'project focus');
      assert.equal(await evaluate("JSON.parse(localStorage.getItem('viratask-focus-v1:user%3Asynthetic-ui-user')).state.context.kind"),'project');
      await evaluate(`(()=>{const key='viratask-focus-v1:user%3Asynthetic-ui-user', state=JSON.parse(localStorage.getItem(key));
        state.state.endsAt=Date.now()-1;state.state.startedAt=state.state.endsAt-state.state.durations.focus*1000;
        const value=JSON.stringify(state);localStorage.setItem(key,value);window.dispatchEvent(new StorageEvent('storage',{key,newValue:value}))})()`);
      await until(()=>savedFocus.size===1,'focus sync');
      assert.equal([...savedFocus.values()][0].context_kind,'project');
      await evaluate("document.querySelector('.focus-dialog .focus-close').click()");
    }
    await evaluate("document.querySelector('#projectWorkspace .project-detail-header .project-detail-menu > summary').click()");
    await evaluate("[...document.querySelectorAll('#projectWorkspace .project-detail-actions button')].find(b=>b.textContent==='اعضا و دسترسی').click()");
    await until(() => evaluate("!!document.querySelector('#projectWorkspace .project-members .pm-row')?.offsetParent"), 'project members');
    await evaluate("document.querySelector('#teamOpen').click()");
    await until(() => evaluate("!!document.querySelector('#projectWorkspace[data-team-view=main] .team-card-open')"), 'team list');
    await delay(250);
    await screenshot('teams');
    await evaluate("document.querySelector('#projectWorkspace[data-team-view=main] .team-card-open').click()");
    await until(() => evaluate("!!document.querySelector('#projectWorkspace[data-team-view=detail] .team-overview-section')"), 'team overview');
    await delay(250);
    await screenshot('team-detail');
    const workspace=await evaluate("({width:innerWidth,scroll:document.documentElement.scrollWidth})");
    assert.ok(workspace.scroll<=workspace.width,JSON.stringify(workspace));
    await evaluate("document.querySelector('#taskSearch').click()");
    await until(() => evaluate("document.querySelector('#projectWorkspace').textContent.includes('مرحله آزمایشی')"), 'task search');
    assert.equal(await evaluate("!!document.querySelector('#projectWorkspace [role=status].vt-error')"),false);
    await evaluate("document.querySelector('#taskCalendar').click()");
    await until(() => evaluate("!!document.querySelector('#projectWorkspace .cal-grid')"), 'calendar');
    failProjectTasks=true;
    await evaluate("document.querySelector('#reportsOpen').click()");
    await until(() => evaluate("!!document.querySelector('#projectWorkspace [role=status].vt-error')"), 'partial results warning');
    failProjectTasks=false;
    console.log(JSON.stringify({viewport:width, ...initial, ...layout, tasks, settings}));
    await command('Target.closeTarget',{targetId});
  }
} finally {
  if (ws) ws.close();
  browser.kill(); server.close();
  // The unique directory was created above exclusively for this run.
  await delay(500); await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:200}).catch(()=>{});
}
