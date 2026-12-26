(function(root){
'use strict';
const colors=['#00c9ae','#3b82f6','#8b5cf6','#10b981','#f59e0b','#ec7292','#94a3b8'];
const base=()=>[{id:'todo',name:'در انتظار شروع',type:'todo',color:'#94a3b8'},{id:'doing',name:'در حال انجام',type:'doing',color:'#3b82f6'},{id:'done',name:'تکمیل شده',type:'done',color:'#10b981'}];
const defaults=()=>({accent:'#00c9ae',theme:'',font:'normal',calendar:'jalali',home:'dashboard',reportRange:'all',reportTab:'personal',personalMetrics:[true,true,true,true],projectMetrics:[true,true,true,true],flows:{personal:base()}});
const copy=o=>JSON.parse(JSON.stringify(o));
const keys=['accent','theme','font','calendar','home','reportRange','reportTab','personalMetrics','projectMetrics'];
let owner='',storage=null,prefs=defaults(),cached=false,revision=null;
function cache(){if(owner&&storage)try{storage.setItem('tustask-preferences:'+encodeURIComponent(owner),JSON.stringify(prefs));}catch{/* Server remains authoritative. */}}
function use(account,store){owner=String(account||'');storage=store;prefs=defaults();cached=false;revision=null;try{const raw=owner&&JSON.parse(storage.getItem('tustask-preferences:'+encodeURIComponent(owner)));if(raw&&typeof raw==='object'){cached=true;for(const k of keys)if(Object.hasOwn(raw,k))prefs[k]=raw[k];if(Array.isArray(raw.flows?.personal))prefs.flows.personal=raw.flows.personal;if(Object.keys(raw.flows||{}).some(k=>k.startsWith('project:'))||Object.keys(raw.projectLabels||{}).length){try{storage.setItem('tustask-legacy-project-preferences:'+encodeURIComponent(owner),JSON.stringify({flows:raw.flows,projectLabels:raw.projectLabels}));}catch{}}}}catch{}return read();}
function read(){return copy(prefs);}
function payload(patch={}){const next={...prefs,...copy(patch)};const body=Object.fromEntries(keys.map(k=>[k,next[k]]));body.personalWorkflow=next.flows.personal;return body;}
function accept(body,rev){revision=rev;if(body){prefs={...defaults(),...Object.fromEntries(keys.filter(k=>body[k]!==undefined).map(k=>[k,body[k]])),flows:{personal:copy(body.personalWorkflow)}};cache();}return read();}
function saveLocal(patch){prefs={...prefs,...copy(patch)};return read();}
function flow(scope='personal'){return scope==='personal'?copy(prefs.flows.personal):base();}
function choice(options,id,type){return options.find(x=>x.id===id&&x.type===type)||options.find(x=>x.type===type);}
function item(scope,id,type){return choice(flow(scope),id,type);}
// The built-in status colours follow the theme; colours the user picked stay as they are.
const builtIn={'todo#94a3b8':'var(--vt-control)','doing#3b82f6':'var(--go)','done#10b981':'var(--ok)'};
function statusColor(type,color){return builtIn[type+color]||color||'';}
function apply(doc){const r=doc.documentElement;const c=colors.includes(prefs.accent)?prefs.accent:colors[0];if(c===colors[0]){r.style.removeProperty('--vt-accent');r.style.removeProperty('--vt-primary-ink');}else{r.style.setProperty('--vt-accent',c);r.style.setProperty('--vt-primary-ink','#08171e');}r.dataset.prefFont=['small','normal','large'].includes(prefs.font)?prefs.font:'normal';if(prefs.theme)r.dataset.theme=prefs.theme;else delete r.dataset.theme;doc.querySelector?.('meta[name="theme-color"]')?.setAttribute('content',prefs.theme==='light'?'#f3f4f4':'#121716');}
root.TusTaskPreferences={use,read,payload,accept,saveLocal,flow,choice,item,statusColor,apply,base,colors,revision:()=>revision,hasCache:()=>cached};
if(typeof module==='object'&&module.exports)module.exports=root.TusTaskPreferences;
})(typeof globalThis!=='undefined'?globalThis:this);
