import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,dirname,basename} from 'node:path';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';

const root=new URL(process.env.VIRATASK_TEST_URL||'http://127.0.0.1:8082');
assert.equal(root.hostname,'127.0.0.1');
const base=root.origin;
const port=await new Promise((resolve,reject)=>{
  const server=createServer();
  server.once('error',reject);
  server.listen(0,'127.0.0.1',()=>{const p=server.address().port;server.close(()=>resolve(p));});
});
const debug='http://127.0.0.1:'+port;
const profile=await mkdtemp(join(tmpdir(),'viratask-team-ui-'));
const out=resolve(process.env.VIRATASK_SCREENSHOTS||'team-review');
await mkdir(out,{recursive:true});
const chrome=spawn(process.env.VIRATASK_CHROME_PATH||(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'google-chrome'),[
  '--headless=new','--disable-gpu','--no-first-run','--disable-background-networking',
  '--remote-debugging-address=127.0.0.1','--remote-debugging-port='+port,
  '--user-data-dir='+profile,'about:blank'
],{windowsHide:true,stdio:'ignore'});
let ws,seq=0;
const pending=new Map();
async function until(fn,label) {
  for(let i=0;i<120;i++){try{const result=await fn();if(result)return result;}catch{}await delay(100);}
  throw Error('Timed out: '+label);
}
async function api(action,token,data={}) {
  const r=await fetch(base+'/api.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...(token?{token}:{}),...data})});
  const j=await r.json();assert.equal(r.status,200,action+' '+(j.error||''));return j;
}
async function send(method,params={}) {
  const id=++seq;
  return new Promise((resolve,reject)=>{
    pending.set(id,{resolve,reject});
    ws.send(JSON.stringify({id,method,params}));
  });
}
async function evaluate(expression) {
  const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.text);
  return r.result.value;
}
const waitFor=(expression,label)=>until(()=>evaluate(expression),label);
async function viewport(width,height,mobile) {
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
}
async function screenshot(name) {
  await evaluate('document.fonts.ready');
  await delay(350);
  const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(join(out,name+'.png'),Buffer.from(r.data,'base64'));
}
async function click(expression) {
  assert.ok(await evaluate('(()=>{const e='+expression+';if(!e)return false;e.click();return true})()'),'element missing');
}
try {
  const target=await until(async()=> (await (await fetch(debug+'/json/list')).json()).find(x=>x.type==='page'),'Chrome');
  ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(resolve=>ws.addEventListener('open',resolve,{once:true}));
  ws.addEventListener('message',e=>{
    const m=JSON.parse(e.data),p=pending.get(m.id);
    if(p){pending.delete(m.id);if(m.error)p.reject(Error(m.error.message));else p.resolve(m.result);}
  });
  const users=[];
  for(const name of ['mehdi','ali','reza','hossein','sara']) {
    const suffix=randomBytes(4).toString('hex');
    const {token}=await api('register',null,{email:name+'_'+suffix,password:randomBytes(24).toString('hex')});
    let username=name;
    for(let n=1;n<100;n++){
      username=name+(n===1?'':n);
      try {await api('v2_profile',token,{username});break;}
      catch(error){if(n===99)throw error;}
    }
    const {current_user_id}=await api('v2_team_directory',token);
    users.push({token,username,id:Number(current_user_id)});
  }
  const owner=users[0];
  const names=['تیم طراحی سایت','تیم فنی و توسعه','تیم محتوا و رسانه'];
  const colors=['#5269b3','#00a987','#a34e70'],icons=['people','code','design'];
  const teams=[];
  for(let i=0;i<names.length;i++){
    const members=users.slice(1,3+i);
    const {id}=await api('v2_create_project',owner.token,{
      kind:'team',title:names[i],description:'طراحی، توسعه و بهبود محصولات شرکت',color:colors[i],icon:icons[i],
      members:members.map(u=>({user_id:u.id,role:'Member'}))
    });
    teams.push(id);
    for(const user of members) {
      const {invitations}=await api('v2_invitations',user.token);
      const invite=invitations.find(item=>item.kind==='team'&&item.title===names[i]);
      assert.ok(invite);
      await api('v2_accept',user.token,{invitation_id:invite.id});
    }
  }
  for(const title of ['طراحی سایت شرکت','سامانه خدمات مشتریان']) {
    const {id}=await api('v2_create_project',owner.token,{title});
    await api('v2_team_link',owner.token,{team_id:teams[0],project_id:id});
    for(let i=0;i<3;i++){
      const {id:task_id}=await api('v2_create_task',owner.token,{project_id:id,title:'بررسی طراحی '+i,assignee_ids:[users[1].id]});
      if(i<2)await api('v2_status',owner.token,{task_id,status:'done'});
    }
  }
  await send('Page.enable');await send('Runtime.enable');
  await viewport(1440,900,false);
  await send('Page.navigate',{url:base});
  await waitFor('location.origin==='+JSON.stringify(base)+' && document.readyState==="complete"','origin');
  await evaluate('localStorage.setItem("my-tasks-token",'+JSON.stringify(owner.token)+');localStorage.setItem("my-tasks-email",'+JSON.stringify(owner.username)+')');
  await send('Page.reload');
  await waitFor('document.querySelector("#teamOpen") && !document.querySelector("#app").hidden','app');
  await click('document.querySelector("#teamOpen")');
  await waitFor('document.querySelectorAll("[data-team-view=main] .team-card").length===3','desktop teams');
  await screenshot('desktop-teams');
  await viewport(390,844,true);
  await screenshot('mobile-teams');
  await click('Array.from(document.querySelectorAll(".team-card-open")).find(e=>e.textContent.includes("تیم طراحی سایت"))');
  await waitFor('document.querySelector("[data-team-view=detail] .team-member-grid")','mobile detail');
  await screenshot('mobile-details');
  await click('document.querySelector(".team-heading button")');
  await waitFor('document.querySelectorAll("[data-team-view=main] .team-card").length===3','mobile return');
  await viewport(1440,900,false);
  await click('Array.from(document.querySelectorAll(".team-card-open")).find(e=>e.textContent.includes("تیم طراحی سایت"))');
  await waitFor('document.querySelector("[data-team-view=detail] .team-member-grid")','desktop detail');
  await screenshot('desktop-details');
  await click('Array.from(document.querySelectorAll(".team-tabs button")).find(e=>e.textContent==="اعضا")');
  await waitFor('Array.from(document.querySelectorAll(".team-section h3")).some(e=>e.textContent==="اعضای تیم") && document.querySelectorAll(".team-row").length>0','members');
  await click('Array.from(document.querySelectorAll(".team-section button")).find(e=>e.textContent==="دعوت عضو")');
  await waitFor('document.querySelector("dialog.team-sheet[open]")','add member dialog');
  await click('Array.from(document.querySelectorAll("dialog.team-sheet .team-picker-list button")).find(e=>e.textContent==='+JSON.stringify(users[4].username)+')');
  await evaluate('(()=>{const e=document.querySelector("dialog.team-sheet .team-picked select");e.value="Viewer";e.dispatchEvent(new Event("change",{bubbles:true}));})()');
  await evaluate('document.querySelector("dialog.team-sheet button[type=submit]").click()');
  await waitFor('!document.querySelector("dialog.team-sheet[open]")','invitation sent');
  const added=users[4];
  const targetTeam=teams[0];
  const before=await api('v2_team_detail',owner.token,{team_id:targetTeam});
  assert.ok(!before.members.some(member=>Number(member.user_id)===added.id));
  const {invitations}=await api('v2_invitations',added.token);
  const invite=invitations.find(item=>item.kind==='team'&&item.title===names[0]);
  assert.ok(invite);
  await api('v2_accept',added.token,{invitation_id:invite.id});
  await click('Array.from(document.querySelectorAll(".team-tabs button")).find(e=>e.textContent==="اعضا")');
  await waitFor('Array.from(document.querySelectorAll(".team-section")).some(section=>section.querySelector("h3")?.textContent==="اعضای تیم" && section.textContent.includes('+JSON.stringify(added.username)+'))','member after acceptance');
  await click('Array.from(document.querySelectorAll(".team-tabs button")).find(e=>e.textContent==="بازگشت به تیم‌ها") || document.querySelector(".team-heading button")');
  await waitFor('document.querySelectorAll("[data-team-view=main] .team-card").length===3','return teams');
  await click('Array.from(document.querySelectorAll(".team-heading button")).find(e=>e.textContent==="ایجاد تیم")');
  await waitFor('document.querySelector("dialog.team-sheet[open]")','create dialog');
  await evaluate('(()=>{const e=document.querySelector("dialog.team-sheet input[type=text]");e.value="تیم آزمون رابط";e.dispatchEvent(new Event("input",{bubbles:true}));})()');
  await evaluate('document.querySelector("dialog.team-sheet button[type=submit]").click()');
  await waitFor('!document.querySelector("dialog.team-sheet[open]") && document.querySelectorAll("[data-team-view=main] .team-card").length===4','created team');
  await viewport(390,844,true);
  assert.ok(await evaluate('document.documentElement.scrollWidth<=window.innerWidth'),'mobile horizontal overflow');
  await click('Array.from(document.querySelectorAll(".team-card-open")).find(e=>e.textContent.includes("تیم طراحی سایت"))');
  await waitFor('document.querySelector("[data-team-view=detail] .team-member-grid")','mobile detail');
  await click('document.querySelector(".team-heading button")');
  await waitFor('document.querySelector("[data-team-view=main] .team-card")','mobile return');
  await click('Array.from(document.querySelectorAll(".team-heading button")).find(e=>e.textContent==="ایجاد تیم")');
  await waitFor('document.querySelector("dialog.team-sheet[open]")','mobile create');
  await screenshot('mobile-create');
  await evaluate('(()=>{const e=document.querySelector("dialog.team-sheet input[type=text]");e.value="تیم آزمون موبایل";e.dispatchEvent(new Event("input",{bubbles:true}));})()');
  await evaluate('document.querySelector("dialog.team-sheet button[type=submit]").click()');
  await waitFor('!document.querySelector("dialog.team-sheet[open]") && Array.from(document.querySelectorAll(".team-card-open")).some(e=>e.textContent.includes("تیم آزمون موبایل"))','mobile creation');
  await click('Array.from(document.querySelectorAll(".team-card-open")).find(e=>e.textContent.includes("تیم آزمون موبایل"))');
  await waitFor('document.querySelector("[data-team-view=detail] .team-member-grid")','new team detail');
  await click('Array.from(document.querySelectorAll(".team-tabs button")).find(e=>e.textContent==="تنظیمات")');
  await waitFor('Array.from(document.querySelectorAll(".team-section button")).some(e=>e.textContent==="ویرایش تیم")','settings');
  await click('Array.from(document.querySelectorAll(".team-section button")).find(e=>e.textContent==="ویرایش تیم")');
  await waitFor('document.querySelector("dialog.team-sheet[open]")','edit dialog');
  await evaluate('(()=>{const e=document.querySelector("dialog.team-sheet input[type=text]");e.value="تیم ویرایش موبایل";e.dispatchEvent(new Event("input",{bubbles:true}));})()');
  await evaluate('document.querySelector("dialog.team-sheet button[type=submit]").click()');
  await waitFor('!document.querySelector("dialog.team-sheet[open]") && document.querySelector(".team-heading").textContent.includes("ویرایش موبایل")','mobile edit');
  await click('Array.from(document.querySelectorAll(".team-section button")).find(e=>e.textContent==="حذف تیم")');
  await waitFor('document.querySelector("dialog.team-sheet[open]")','delete confirmation');
  await evaluate('document.querySelector("dialog.team-sheet button[type=submit]").click()');
  await waitFor('document.querySelector("[data-team-view=main] .team-card") && !document.querySelector("dialog.team-sheet[open]")','mobile deletion');
  await click('document.querySelector("#projectsOpen")');
  await waitFor('!document.querySelector("#projectWorkspace[data-team-view]")','adjacent projects');
  assert.ok(await evaluate('document.documentElement.scrollWidth<=window.innerWidth'),'adjacent mobile overflow');
  await viewport(1440,900,false);
  assert.ok(await evaluate('!document.querySelector("#projectWorkspace[data-team-view]")'),'adjacent desktop scope');
  console.log('Desktop and mobile team UI checks passed. Screenshots saved to team-review.');
} finally {
  if(ws)ws.close();
  if(chrome.exitCode===null){chrome.kill();await Promise.race([new Promise(resolve=>chrome.once('exit',resolve)),delay(2000)]);}
  if(dirname(resolve(profile))===resolve(tmpdir())&&basename(profile).startsWith('viratask-team-ui-'))
    await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200}).catch(()=>{});
}
