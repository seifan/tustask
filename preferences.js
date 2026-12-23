(function(root){
'use strict';
const colors=['#00c9ae','#3b82f6','#8b5cf6','#10b981','#f59e0b','#ec7292','#94a3b8'];
const defaults=()=>({accent:'#00c9ae',font:'normal',home:'dashboard',reportRange:'all',reportTab:'personal',personalMetrics:[true,true,true,true],projectMetrics:[true,true,true,true],flows:{},projectLabels:{}});
const base=()=>[{id:'todo',name:'در انتظار شروع',type:'todo',color:'#94a3b8'},{id:'doing',name:'در حال انجام',type:'doing',color:'#3b82f6'},{id:'done',name:'تکمیل شده',type:'done',color:'#10b981'}];
const copy=o=>JSON.parse(JSON.stringify(o));
let owner='',storage=null,prefs=defaults();
function use(account,store){owner=String(account||'');storage=store; prefs=defaults();try{const raw=owner&&JSON.parse(storage.getItem('tustask-preferences:'+encodeURIComponent(owner)));if(raw&&typeof raw==='object'){for(const k of Object.keys(prefs))if(Object.hasOwn(raw,k))prefs[k]=raw[k];}}catch{}return read();}
function read(){return copy(prefs);}
function save(patch){const next={...prefs,...copy(patch)};if(owner&&!storage)throw Error('ذخیره‌سازی مرورگر در دسترس نیست.');if(owner&&storage)storage.setItem('tustask-preferences:'+encodeURIComponent(owner),JSON.stringify(next));prefs=next;return read();}
function flow(scope='personal'){return copy(prefs.flows[scope]||base());}
function item(scope,id,type){const options=flow(scope);return options.find(x=>x.id===id&&x.type===type)||options.find(x=>x.type===type);}
function apply(doc){const r=doc.documentElement;const c=colors.includes(prefs.accent)?prefs.accent:colors[0];if(c===colors[0]){r.style.removeProperty('--vt-accent');r.style.removeProperty('--vt-primary-ink');}else{r.style.setProperty('--vt-accent',c);r.style.setProperty('--vt-primary-ink','#08171e');}r.dataset.prefFont=['small','normal','large'].includes(prefs.font)?prefs.font:'normal';}
function projectItem(project,task){return item('project:'+project,prefs.projectLabels[project+':'+task.id],task.status);}
function setProjectItem(project,task,id){const labels={...prefs.projectLabels,[project+':'+task]:id};save({projectLabels:labels});}
root.TusTaskPreferences={use,read,save,flow,item,apply,projectItem,setProjectItem,base,colors};
if(typeof module==='object'&&module.exports)module.exports=root.TusTaskPreferences;
})(typeof globalThis!=='undefined'?globalThis:this);
