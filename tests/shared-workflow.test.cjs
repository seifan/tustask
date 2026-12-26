const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),prefs=require('../assets/js/preferences.js');
class N{constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.parent=null;this.attrs={};this.dataset={};this.style={};this.className='';this.textContent='';this.hidden=false;this.value='';}
 append(...nodes){for(const n of nodes){n.remove();n.parent=this;this.children.push(n);}}
 prepend(n){n.remove();n.parent=this;this.children.unshift(n)}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null}}
 replaceChildren(...nodes){for(const c of this.children)c.parent=null;this.children=[];this.append(...nodes)}
 setAttribute(k,v){this.attrs[k]=v}addEventListener(){}
 all(fn){return [...(fn(this)?[this]:[]),...this.children.flatMap(c=>c.all(fn))]}
 querySelector(q){return this.all(n=>n.className.split(' ').includes(q.slice(1)))[0]||null}}
async function setup(canManage=true,saved={}){
 const d={createElement:t=>new N(t,d)};d.documentElement=d.createElement('html');
 const p=d.createElement('main'),grid=d.createElement('div'),profile=d.createElement('section'),notice=d.createElement('p');
 grid.className='ts-settings-grid';profile.className='ts-settings-profile';notice.className='ts-settings-notice';
 for(let i=0;i<5;i++)grid.append(d.createElement('section'));p.append(profile,notice,grid);
 const window={TusTaskSettings:{mount:()=>p},TusTaskPreferences:prefs};prefs.use('',null);prefs.saveLocal(saved);
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../assets/js/settings-tabs.js'),'utf8'),{window});
 let project=prefs.base(),revision=10,updates=0,reject=false,patches=[];
 const ctx={icon:()=>d.createElement('svg'),active:()=>true,signedIn:true,preferences:()=>prefs.read(),savePreferences:async patch=>{patches.push(patch);},confirm:()=>true,replaceStatus:()=>{},projects:async()=>[{id:12,title:'Site'}],projectWorkflow:async()=>({workflow:project,revision,can_manage:canManage}),saveProjectWorkflow:async(id,workflow,rev)=>{assert.equal(id,'12');assert.equal(rev,revision);if(reject)throw Error('conflict');updates++;project=workflow;return {workflow,revision:++revision};}};
 window.TusTaskSettings.mount(ctx);await Promise.resolve();await Promise.resolve();
 return {p,patches,state:()=>({project,revision,updates}),reject:()=>reject=true,get:text=>p.all(n=>n.textContent===text&&n.tagName==='button')[0],tab:id=>p.all(n=>n.id==='pref-tab-'+id)[0],input:()=>p.all(n=>n.placeholder==='مثلاً در انتظار تأیید')[0]};
}
test('seven exclusive settings tabs and personal status saved via account callback',async()=>{const t=await setup();const tabs=t.p.all(n=>n.attrs.role==='tab'),panels=t.p.all(n=>n.attrs.role==='tabpanel');assert.equal(tabs.length,7);for(const tab of tabs){await tab.onclick();assert.equal(panels.filter(n=>!n.hidden).length,1);}await t.tab('workflow').onclick();t.input().value='Review';await t.get('ذخیره وضعیت').onclick();assert.equal(t.patches[0].flows.personal.at(-1).name,'Review');assert.equal(t.state().updates,0);});
test('project workflow writes server with revision, rejects stale save without updating UI',async()=>{const t=await setup();await t.tab('workflow').onclick();await t.get('وظایف پروژه‌ای').onclick();t.input().value='Review';await t.get('ذخیره وضعیت').onclick();assert.equal(t.state().updates,1);assert.equal(t.state().project.at(-1).name,'Review');t.input().value='Rejected';t.reject();await t.get('ذخیره وضعیت').onclick();assert.equal(t.state().updates,1);assert.ok(t.p.all(n=>n.textContent==='conflict').length);assert.equal(t.p.all(n=>n.className==='pref-status-row').length,4);});
test('read-only project workflow has no edit actions',async()=>{const t=await setup(false);await t.tab('workflow').onclick();await t.get('وظایف پروژه‌ای').onclick();assert.equal(t.p.all(n=>n.className==='pref-status-row').length,3);assert.equal(t.get('حذف'),undefined);assert.equal(t.p.all(n=>n.className.includes('tab-card')&&n.hidden).length,1);});
test('default login page lives in the appearance tab, keeps the saved choice and saves only home',async()=>{const t=await setup(true,{home:'projects'});assert.equal(t.tab('start'),undefined);const panel=t.p.all(n=>n.id==='pref-appearance')[0];assert.ok(panel.all(n=>n.textContent==='صفحه پیش‌فرض هنگام ورود').length);const choices=()=>panel.all(n=>n.className.includes('pref-home-choice')),pressed=()=>choices().map(n=>n.attrs['aria-pressed']);assert.deepEqual(pressed(),['false','false','true']);await choices()[1].onclick();assert.deepEqual(pressed(),['false','true','false']);await t.get('ذخیره صفحه پیش‌فرض').onclick();assert.deepEqual(t.patches.map(p=>({...p})),[{home:'tasks'}]);});
