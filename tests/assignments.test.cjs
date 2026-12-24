const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../assets/js/projects-ui.js'),'utf8');
class Element{
 constructor(tag,attrs={},children=[]){this.tag=tag;this.attrs=attrs;this.children=children;this.value='';this.textContent=attrs.text||'';this.isConnected=true;}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 get lastChild(){return this.children.at(-1)}
 set title(v){this.attrs.title=v}
 setAttribute(k,v){this.attrs[k]=v}
 removeAttribute(k){delete this.attrs[k]}
 addEventListener(k,v){this.attrs['on'+k]=v}
 find(fn){return [this,...this.children.flatMap(n=>n instanceof Element?n.find(fn):[])].filter(fn)}
 click(){return this.attrs.onclick?.()}
}
const el=(...args)=>new Element(...args),node=(tag,text)=>el(tag,{text}),byClass=(root,cls)=>root.find(n=>n.attrs.class===cls);
function setup(){
 const panel=el('section'),calls=[],received=[
  {id:1,title:'بررسی طرح',project_title:'پروژه',creator_name:'سارا',status:'todo',due_at:'2030-01-01',assigned_at:10},
  {id:2,title:'رفع خطا',project_title:'پروژه',creator_name:'علی',status:'todo',due_at:'2020-01-01',blocked:1}
 ],sent=[{id:3,title:'گزارش',project_title:'پروژه',recipient_name:'مریم',recipient_id:5,status:'done'}];
 const ctx={el,node,panel,token:'a',view:1,desktopProject:{addEventListener(){}},currentShellRoute:'assigned',
  document:{createTextNode:t=>t},shellIcon:()=>el('svg'),shellButton:(label,icon,action,cls)=>el('button',{class:cls,text:label,onclick:action}),
  select:(label,opts)=>el('select',{'aria-label':label},opts.map(([value,text])=>el('option',{value,text}))),
  key:s=>s.trim(),fa:n=>String(n),localTime:s=>new Date(s).getTime(),projectDateLabel:s=>s,statusNames:{todo:'در انتظار',doing:'در حال انجام',done:'انجام شده'},
  statusControl:task=>el('div',{class:'existing-status',blocked:task.blocked}),button:(text,onclick)=>el('button',{text,onclick}),
  refreshAssigned:async()=>{},call:async action=>{calls.push(action);return {received,sent}},projectHome:async()=>{},alert:()=>{}};
 vm.createContext(ctx);
 vm.runInContext(source.slice(source.indexOf('let desktopAssignments;'),source.indexOf('let assignedRequest = 0;'))+'\nmountDesktopAssignments();',ctx);
 return {ctx,panel,calls,refresh:()=>vm.runInContext('desktopAssignments.refresh()',ctx)};
}
test('desktop overview separates received and sent, filters, and preserves existing status control',async()=>{
 const {panel,refresh,calls}=setup();await refresh();
 const rows=()=>byClass(panel,'tt-assign-row');
 assert.equal(rows().length,2);assert.equal(calls[0],'assignment_overview');
 const search=panel.find(n=>n.attrs.type==='search')[0];
 search.value='طرح';search.attrs.oninput();assert.equal(rows().length,1);
 search.value='';search.attrs.oninput();
 const filter=panel.find(n=>n.attrs['aria-label']==='وضعیت')[0];filter.value='late';filter.attrs.onchange();assert.equal(rows().length,1);
 rows()[0].click();assert.equal(byClass(panel,'existing-status')[0].attrs.blocked,1);
 const tabs=byClass(panel,'tt-assign-tabs')[0];tabs.children[1].click();assert.equal(rows().length,1);
 rows()[0].click();assert.equal(byClass(panel,'existing-status').length,0);
 assert.match(byClass(panel,'tt-assign-note')[0].textContent,/ایجادشده/);
 await refresh();assert.equal(rows().length,1,'refresh preserves selected tab');
});
test('desktop route stays isolated from the original assignment list and cache invalidates',()=>{
 assert.match(source,/if\(desktopProject\.matches\) mountDesktopAssignments\(\);\s*else panel\.append\(\$\('assignedTasks'\)\)/);
 assert.match(source,/if\(currentShellRoute==='assigned'&&token&&!previewMode/);
 const css=fs.readFileSync(require.resolve('../assets/css/ui-v2.css'),'utf8');
 assert.match(css,/@media\(min-width:901px\)\{\s*\.vt-extra button\[data-vt-route=assigned\]/);
 const sw=fs.readFileSync(require.resolve('../sw.js'),'utf8');assert.ok(Number(sw.match(/var CACHE = '[^']+-(\d+)'/)?.[1])>=55);
});
