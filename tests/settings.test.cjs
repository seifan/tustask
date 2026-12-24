const test=require('node:test'),assert=require('node:assert/strict');
const {mount}=require('../assets/js/settings-ui.js');
class Element{
 constructor(tag,doc){this.tagName=tag.toUpperCase();this.ownerDocument=doc;this.children=[];this.dataset={};this.attrs={};this.className='';this.textContent='';this.disabled=false;this.hidden=false;this.classList={add:(c)=>{this.className+=' '+c}};}
 append(...children){this.children.push(...children);}
 setAttribute(k,v){this.attrs[k]=String(v);}
 click(){this.clicked=true;return this.onclick?.();}
 find(fn){if(fn(this))return this;for(const c of this.children){const v=c?.find?.(fn);if(v)return v;}}
 all(fn){return [ ...(fn(this)?[this]:[]), ...this.children.flatMap(c=>c?.all?.(fn)||[]) ];}
}
function setup(signedIn=true){
 const doc={createElement:t=>new Element(t,doc)},panel=doc.createElement('main');let theme='dark',loggedOut=false,exported=0,restored=0,synced=0,confirm=true;
 const ctx={panel,active:()=>true,account:'demo',signedIn,icon:()=>doc.createElement('svg'),avatar:()=>null,emailAccount:n=>n.append(doc.createElement('p')),getTheme:()=>theme,setTheme:t=>theme=t,resetPassword:()=>{},logout:()=>loggedOut=true,confirm:()=>confirm,notifications:()=>({description:'مجوز اعلان صادر نشده'}),enableAlerts:async()=>{},openFocus:()=>{},support:()=>{},syncState:()=>({state:'connected',label:'متصل'}),sync:async()=>synced++,exportBackup:()=>exported++,inspectBackup:()=>({added:2}),restoreBackup:()=>{restored++;return {added:2}}};
 const page=mount(ctx);
 return {page,ctx,state:()=>({theme,loggedOut,exported,restored,synced}),cancel:()=>confirm=false,button:text=>page.find(n=>n.tagName==='BUTTON'&&n.textContent===text)};
}
test('renders six sections and changes theme selection',async()=>{const t=setup();assert.equal(t.page.all(n=>n.tagName==='SECTION').length,6);const b=t.page.find(n=>n.dataset.themeChoice==='light');await b.click();assert.equal(t.state().theme,'light');assert.equal(b.attrs['aria-pressed'],'true');assert.equal(t.page.find(n=>n.dataset.themeChoice==='dark').attrs['aria-pressed'],'false');});
test('backup export, sync and logout invoke existing callbacks',async()=>{const t=setup();await t.button('دریافت فایل').click();await t.button('همگام‌سازی').click();await t.button('خروج از حساب').click();assert.deepEqual(t.state(),{theme:'dark',loggedOut:true,exported:1,restored:0,synced:1});});
test('backup restore requires consent and checks file size',async()=>{const t=setup();const f=t.page.find(n=>n.type==='file');f.files=[{size:3,text:async()=>'{}'}];t.cancel();await f.onchange();assert.equal(t.state().restored,0);const n=setup();const file=n.page.find(x=>x.type==='file');file.files=[{size:3,text:async()=>'{}'}];await file.onchange();assert.equal(n.state().restored,1);file.files=[{size:3000000,text:async()=>{throw Error('should not read')}}];await file.onchange();assert.equal(n.state().restored,1);});
test('signed-out backup and sync controls are disabled',()=>{const t=setup(false);for(const label of ['انتخاب فایل','دریافت فایل','همگام‌سازی'])assert.equal(t.button(label).disabled,true);});
