/* TusTask reports: account-scoped, read-only analytics; no external dependencies. */
(function(root){
'use strict';
const statusLabels={done:'تکمیل‌شده',doing:'در حال انجام',todo:'در انتظار'};
const statusKeys=['done','doing','todo'];
const personalPriorities=['پایین','متوسط','بالا','فوری'];
const priorityLabels={normal:'عادی',important:'متوسط',urgent:'بالا'};
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const fa=n=>Number(n).toLocaleString('fa-IR',{maximumFractionDigits:1});
const shift=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const valid=d=>d instanceof Date&&Number.isFinite(+d);
function date(value,utc=false){
  if(value===null||value===undefined||value==='')return null;
  let d;
  if(typeof value==='number')d=new Date(value);
  else if(/^\d{4}-\d{2}-\d{2}$/.test(value)){const [y,m,day]=value.split('-').map(Number);d=new Date(y,m-1,day);if(iso(d)!==value)return null;}
  else {let s=String(value).replace(' ','T');if(utc&&!/(Z|[+-]\d\d:\d\d)$/i.test(s))s+='Z';d=new Date(s);}
  return valid(d)?d:null;
}
const fmt=d=>d?d.toLocaleDateString('fa-IR-u-ca-persian',{year:'numeric',month:'2-digit',day:'2-digit'}):'—';
const pct=(x,n)=>n?Math.round(100*x/n):0;
const clamp=n=>Math.min(100,Math.max(0,Number(n)||0));
const category=t=>t.cat||'بدون دسته‌بندی';
const counts=items=>Object.fromEntries(statusKeys.map(k=>[k,items.filter(t=>t.status===k).length]));
const completed=t=>date(t.completedAt||t.completed_at,true);
const created=t=>date(t.createdAt||t.created_at,true);
const due=t=>date(t.due_at||t.reminderAt||t.occurrenceAt);
const start=t=>date(t.effective_start||t.start_on);
function overdue(t,now=new Date()){
  const d=due(t);return t.status!=='done'&&d&&iso(d)<iso(now);
}
function rangeFor(key,now=new Date(),customFrom='',customTo=''){
  const today=shift(now,0),end=shift(today,1);
  if(key==='all')return {from:null,to:null};
  if(key==='month'){
    const day=Number(new Intl.DateTimeFormat('en-US-u-ca-persian',{day:'numeric'}).format(today));
    return {from:shift(today,1-day),to:end};
  }
  if(key==='custom'){const from=date(customFrom),last=date(customTo);return {from,to:last?shift(last,1):null};}
  return {from:shift(today,-(Number(key)-1)),to:end};
}
function inRange(d,r){return !!d&&(!r.from||d>=r.from)&&(!r.to||d<r.to);}
function matchTask(t,r,project=false){
  if(!r.from&&!r.to)return true;
  if([created(t),completed(t),due(t),start(t)].some(d=>inRange(d,r)))return true;
  const from=start(t),to=due(t);
  return project&&from&&to&&(!r.to||from<r.to)&&(!r.from||to>=r.from);
}
function buckets(range,points,now=new Date()){
  const dates=points.filter(Boolean).sort((a,b)=>a-b);
  let from=range.from||shift(dates[0]||now,0),to=range.to||shift(dates.at(-1)||now,1);
  if(+to<=+from)return [];
  const days=Math.max(1,Math.round((to-from)/86400000)),step=Math.max(1,Math.ceil(days/7));
  const result=[];
  for(let d=from;d<to;d=shift(d,step)){
    let e=shift(d,step);if(e>to)e=to;
    result.push({from:d,to:e,label:step===1?d.toLocaleDateString('fa-IR',{weekday:'short'}):fmt(d).replace(/^.*?\//,'')});
  }
  return result;
}
function csv(rows){
  return '\uFEFF'+rows.map(row=>row.map(v=>{
    let s=String(v??'');if(/^[\s\u0000-\u001f]*[=+@-]/.test(s))s="'"+s;
    return '"'+s.replace(/"/g,'""')+'"';
  }).join(',')).join('\r\n');
}
function projectRows(structure,project){
  const ass=new Map();
  for(const a of structure.assignments||[]){const k=String(a.task_id);if(!ass.has(k))ass.set(k,new Set());ass.get(k).add(String(a.user_id));}
  return (structure.tasks||[]).map(t=>({...t,project,status:t.effective_status||t.status||'todo',progress:clamp(t.effective_progress??t.progress??(t.status==='done'?100:0)),owners:[...(ass.get(String(t.id))||[])],due_at:t.effective_end||t.due_at}));
}
const metrics={date,rangeFor,matchTask,counts,overdue,buckets,csv,projectRows};
if(typeof module!=='undefined'&&module.exports)module.exports=metrics;
if(!root.document)return;
const d=root.document;
const E=(tag,cls='',text)=>{const a=d.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=text;return a;};
const append=(a,...kids)=>{a.append(...kids.filter(Boolean));return a;};
const btn=(title,fn,cls='rp-button')=>{let b=E('button',cls,title);b.type='button';b.onclick=fn;return b;};
const icon=(ctx,n)=>ctx.icon(n);
function heading(ctx,title,name){return append(E('h3','rp-title'),icon(ctx,name),E('span','',title));}
function card(ctx,title,name,cls=''){return append(E('section','rp-card '+cls),heading(ctx,title,name));}
const empty=(text='اطلاعاتی برای نمایش وجود ندارد.')=>E('p','rp-empty',text);
function select(name,values,value,change){
  const s=E('select','rp-select');s.setAttribute('aria-label',name);
  for(const [k,v] of values){const o=E('option','',v);o.value=k;s.append(o);}s.value=value;s.onchange=()=>change(s.value);return s;
}
function stat(ctx,label,value,tone,name,action){
  const b=btn('',action,'rp-stat');b.dataset.tone=tone;b.setAttribute('aria-label',label+' '+value);
  return append(b,append(E('span','rp-stat-copy'),E('span','',label),E('strong','',value)),append(E('span','rp-stat-icon'),icon(ctx,name)));
}
function bar(n,tone='teal'){const b=E('span','rp-bar');b.dataset.tone=tone;const i=E('i');i.style.width=clamp(n)+'%';return append(b,i);}
function avatar(ctx,name){const a=E('span','rp-avatar',Array.from(name||'؟')[0]);a.title=name||'نامشخص';ctx.avatar?.(a,name);return a;}
function ring(ctx,items,drill,title){
  const p=card(ctx,title,'reports','rp-status'),c=counts(items),n=items.length;
  const r=E('div','rp-ring');r.style.setProperty('--first',pct(c.done,n)+'%');r.style.setProperty('--second',pct(c.done+c.doing,n)+'%');
  if(!n)r.classList.add('rp-no-data');
  r.setAttribute('role','img');r.setAttribute('aria-label',fa(pct(c.done,n))+' درصد تکمیل‌شده');
  r.append(append(E('div','rp-ring-inner'),E('strong','',fa(pct(c.done,n))+'٪'),E('span','','تکمیل‌شده')));
  const legend=E('div','rp-legend');
  statusKeys.forEach((s,i)=>{const b=btn('',()=>drill(statusLabels[s],items.filter(t=>t.status===s)),'rp-legend-row');const dot=E('i','rp-dot');dot.dataset.status=s;append(b,dot,E('span','',statusLabels[s]),E('b','',fa(c[s])+' ('+fa(pct(c[s],n))+'٪)'));legend.append(b);});
  return append(p,append(E('div','rp-ring-body'),r,legend));
}
function table(ctx,columns,rows,{emptyText='موردی برای نمایش نیست.',limit=8}={}){
  if(!rows.length)return empty(emptyText);
  let shown=limit;const wrapper=E('div','rp-table-wrap'),t=E('table','rp-table'),th=E('thead'),tr=E('tr');
  columns.forEach(c=>tr.append(E('th','',c)));th.append(tr);const body=E('tbody');t.append(th,body);wrapper.append(t);
  const more=btn('نمایش همه '+fa(rows.length)+' مورد',()=>{shown=rows.length;draw();},'rp-more');
  function draw(){body.replaceChildren(...rows.slice(0,shown).map(row=>{const tr=E('tr');row.forEach(cell=>{let td=E('td');if(cell instanceof root.Node)td.append(cell);else td.textContent=cell??'—';tr.append(td);});return tr;}));more.hidden=shown>=rows.length;}
  draw();return append(E('div','rp-table-container'),wrapper,more);
}
function pill(value,status){const b=E('span','rp-pill',value);b.dataset.status=status;return b;}
function nameButton(label,action){return btn(label,action,'rp-name');}
function taskTable(ctx,items,project=false,limit=8){
  return table(ctx,project?['عنوان وظیفه','پروژه','مهلت','اولویت','وضعیت']:['عنوان وظیفه','دسته‌بندی','تاریخ سررسید','اولویت','وضعیت'],items.map(t=>[
    nameButton(t.title,()=>project?ctx.openProject(t.project):ctx.openPersonal(t.id)),project?t.project.title:category(t),fmt(due(t)),pill(project?priorityLabels[t.priority]||'عادی':personalPriorities[Number(t.pri)||0],project?t.priority:['normal','important','high','urgent'][Number(t.pri)||0]),pill(t.custom_status_name||(!project?root.TusTaskPreferences?.item('personal',t.customStatus,t.status)?.name:null)||statusLabels[t.status]||'نامشخص',t.status)
  ]),{limit});
}
function columnChart(ctx,title,items,range,drill){
 const cardEl=card(ctx,title,'reports','rp-trend');
 const dated=items.flatMap(t=>[created(t),completed(t)]).filter(x=>inRange(x,range));
 const groups=buckets(range,dated).map(b=>({...b,created:items.filter(t=>inRange(created(t),b)),completed:items.filter(t=>t.status==='done'&&inRange(completed(t),b))}));
 if(!groups.length||!dated.length)return append(cardEl,empty('تاریخ ایجاد یا تکمیل وظایف در این بازه ثبت نشده است.'));
 const maximum=Math.max(1,...groups.flatMap(g=>[g.created.length,g.completed.length])),axisMax=Math.max(4,Math.ceil(maximum/4)*4);
 const axis=E('div','rp-chart-axis');for(let j=4;j>=0;j--)axis.append(E('span','',fa(axisMax*j/4)));
 const chart=E('div','rp-columns');
 for(const g of groups){
   const group=E('div','rp-col-group'),bars=E('div','rp-col-bars');
   for(const [key,label] of [['completed','تکمیل‌شده'],['created','ایجادشده']]){
     const b=btn('',()=>drill(label+' · '+fmt(g.from)+' تا '+fmt(shift(g.to,-1)),g[key]),'rp-column '+key);
     b.style.height=Math.max(1,g[key].length/axisMax*100)+'%';b.title=label+' '+fa(g[key].length);b.setAttribute('aria-label',b.title+'، '+g.label);b.append(E('span','',g[key].length?fa(g[key].length):''));bars.append(b);
   }group.append(bars,E('span','rp-col-label',g.label));chart.append(group);
 }
 const legend=append(E('div','rp-chart-legend'),append(E('span'),E('i','rp-swatch'),E('span','','تکمیل‌شده')),append(E('span'),E('i','rp-swatch light'),E('span','','ایجادشده')));
 return append(cardEl,append(E('div','rp-column-layout'),axis,chart),legend);
}
function categoryPanel(ctx,tasks,drill){
 const p=card(ctx,'عملکرد به تفکیک دسته‌بندی','tasks');
 const categories=Array.from(new Set(tasks.map(category))).map(name=>({name,items:tasks.filter(t=>category(t)===name)})).sort((a,b)=>b.items.length-a.items.length);
 for(const g of categories){const c=counts(g.items);const b=btn('',()=>drill(g.name,g.items),'rp-category-row');append(b,E('span','rp-category-name',g.name),bar(pct(c.done,g.items.length)),E('span','rp-small',fa(c.done)+' / '+fa(g.items.length)));p.append(b);}
 if(!categories.length)p.append(empty());return p;
}
function focusPanel(ctx,sessions,range,notice){
 const p=card(ctx,'زمان تمرکز','activity','rp-focus');
 const list=sessions.filter(s=>s.phase==='focus'&&s.context_kind!=='project'&&inRange(date(Number(s.ended_at)),range));
 const hours=list.reduce((s,x)=>s+Number(x.duration_seconds||0),0)/3600;
 p.firstChild.append(E('strong','rp-focus-total',fa(hours)+' ساعت'));
 if(!list.length){p.append(empty(notice||'جلسه تمرکز ثبت نشده است.'));return p;}
 const groups=buckets(range,list.map(x=>date(Number(x.ended_at)))).map(g=>({...g,h:list.filter(s=>inRange(date(Number(s.ended_at)),g)).reduce((sum,s)=>sum+Number(s.duration_seconds||0),0)/3600}));
 const max=Math.max(1,...groups.map(g=>g.h));
 const svg=d.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 560 132');svg.setAttribute('class','rp-line');svg.setAttribute('role','img');svg.setAttribute('aria-label','روند زمان تمرکز '+fa(hours)+' ساعت');svg.setAttribute('preserveAspectRatio','none');
 const ns=svg.namespaceURI;const line=(tag,attrs)=>{const x=d.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>x.setAttribute(k,v));return x;};
 for(let i=0;i<4;i++){const y=12+i*32;svg.append(line('line',{x1:14,x2:546,y1:y,y2:y,stroke:'var(--vt-border)','stroke-width':1}));}
 const coords=groups.map((g,i)=>[groups.length===1?280:546-i/(groups.length-1)*532,108-g.h/max*92]);
 if(coords.length){const points=coords.map(a=>a.join(',')).join(' ');svg.append(line('polygon',{points:coords[0][0]+',108 '+points+' '+coords.at(-1)[0]+',108',fill:'var(--vt-accent)',opacity:'.12'}),line('polyline',{points,fill:'none',stroke:'var(--vt-accent)','stroke-width':3,'stroke-linejoin':'round'}));coords.forEach(([x,y],i)=>{const dot=line('circle',{cx:x,cy:y,r:4,fill:'var(--vt-surface)',stroke:'var(--vt-accent)','stroke-width':2});const title=line('title',{});title.textContent=groups[i].label+' · '+fa(groups[i].h)+' ساعت';dot.append(title);svg.append(dot);});}
 const labels=E('div','rp-line-labels');groups.forEach(g=>labels.append(E('span','',g.label)));
 return append(p,svg,labels,E('p','rp-foot',notice||fa(list.length)+' جلسه تمرکز شخصی و آزاد'));
}
async function loadProjects(ctx){
 const {projects}=await ctx.call('projects');
 const ps=projects.filter(p=>p.kind==='project'&&['admin','member','viewer'].includes(p.role));
 const teams=projects.filter(p=>p.kind==='team'&&!Number(p.team_archived));
 const warnings=[],out=[],teamList=[];
 async function workers(items,fn){let i=0;await Promise.all(Array.from({length:Math.min(4,items.length)},async()=>{while(i<items.length&&ctx.active()){const x=items[i++];await fn(x);}}));}
 await Promise.all([workers(ps,async p=>{
   try{
     const [structure,members]=await Promise.all([ctx.api('project_structure_get',{project_id:p.id}),ctx.call('members',{project_id:p.id}).catch(()=>null)]);
     if(!structure.ok)throw Error('structure');
     if(!members)warnings.push('فهرست اعضای '+p.title+' در دسترس نیست.');
     const s=structure.j,project={...p,...s.project,progress:clamp(s.project.progress),archived:!!Number(p.project_archived)};
     const memberList=members?.members||[];
     out.push({project,structure:s,items:projectRows(s,project),members:memberList});
   }catch{warnings.push('دریافت اطلاعات '+p.title+' ممکن نشد.');}
 }),workers(teams,async t=>{try{const x=await ctx.call('team_detail',{team_id:t.id});teamList.push({id:String(t.id),title:t.title,projectIds:new Set((x.projects||[]).map(p=>String(p.id)))});}catch{warnings.push('ارتباط پروژه‌های تیم '+t.title+' دریافت نشد.');}})]);
 out.sort((a,b)=>String(b.project.id).localeCompare(String(a.project.id),undefined,{numeric:true}));
 return {out,teamList,warnings};
}
function projectPanels(ctx,groups,items,drill){
 const p=card(ctx,'پیشرفت پروژه‌ها','reports','rp-project-progress');
 for(const g of groups){const {project:q, members}=g;const people=E('span','rp-avatar-stack');members.slice(0,4).forEach(m=>people.append(avatar(ctx,m.username)));if(members.length>4)people.append(E('span','rp-avatar-more','+'+fa(members.length-4)));
  const row=append(E('div','rp-project-row'),nameButton(q.title,()=>ctx.openProject(q)),bar(q.progress,groups.indexOf(g)%2?'blue':'teal'),E('b','',fa(q.progress)+'٪'),E('span','rp-small',fmt(date(q.start_on||q.created_at))+' — '+fmt(date(q.due_at))),people);p.append(row);
 }
 if(!groups.length)p.append(empty('پروژه‌ای با فیلترهای انتخابی وجود ندارد.'));
 const phases=card(ctx,'پیشرفت فازها','projects','rp-phase-panel');
 const phaseGrid=E('div','rp-phase-grid');
 for(const [idx,g] of groups.entries()){
  const col=E('div','rp-phase-group');col.append(E('h4','',g.project.title));
  for(const phase of g.structure.phases||[]){
   const members=g.items.filter(t=>String(t.phase_id)===String(phase.id));
   const b=btn('',()=>drill(phase.title,items.filter(t=>members.includes(t))),'rp-phase-row');
   append(b,E('span','',phase.title),append(E('span','rp-phase-meter'),bar(phase.progress,idx%2?'blue':'teal'),E('b','',fa(clamp(phase.progress))+'٪')));col.append(b);
  }if(!(g.structure.phases||[]).length)col.append(empty('فازی ثبت نشده است.'));phaseGrid.append(col);
 }phases.append(groups.length?phaseGrid:empty());
 const persons=card(ctx,'عملکرد اعضای تیم','team','rp-people');
 const membersById=new Map(groups.flatMap(g=>g.members).map(m=>[String(m.user_id),m.username||'کاربر '+fa(m.user_id)]));
 const byPerson=new Map();
 for(const t of items)for(const id of t.owners)if(membersById.has(id)){if(!byPerson.has(id))byPerson.set(id,[]);byPerson.get(id).push(t);}
 const memberRows=[...byPerson].map(([id,ts])=>({name:membersById.get(id),items:ts,completed:ts.filter(t=>t.status==='done').length})).sort((a,b)=>b.items.length-a.items.length||b.completed-a.completed);
 persons.append(table(ctx,['عضو تیم','تکمیل / کل','پیشرفت'],memberRows.map(m=>[append(nameButton('',()=>drill(m.name,m.items)),avatar(ctx,m.name),E('span','',m.name)),fa(m.completed)+' / '+fa(m.items.length),append(E('span','rp-member-meter'),E('b','',fa(pct(m.completed,m.items.length))+'٪'),bar(pct(m.completed,m.items.length)))]),{limit:4}));
 const overview=card(ctx,'وضعیت پروژه‌ها','projects','rp-project-table');
 overview.append(table(ctx,['نام پروژه','مدیر پروژه','پیشرفت','مهلت','وظایف با تأخیر','وضعیت'],groups.map(g=>{
   const q=g.project,rows=items.filter(t=>t.project===q),late=rows.filter(t=>overdue(t)),manager=g.members.find(m=>String(m.user_id)===String(q.owner_id)),name=manager?.username||'نامشخص';
   const status=q.archived?'بایگانی‌شده':q.progress===100?'تکمیل‌شده':date(q.due_at)&&iso(date(q.due_at))<iso(new Date())?'با تأخیر':'فعال';
   return [nameButton(q.title,()=>ctx.openProject(q)),append(E('span','rp-manager'),avatar(ctx,name),E('span','',name)),append(E('span','rp-member-meter'),E('b','',fa(q.progress)+'٪'),bar(q.progress)),fmt(date(q.due_at)),nameButton(fa(late.length),()=>drill('وظایف عقب‌افتاده · '+q.title,late)),pill(status,status==='با تأخیر'?'urgent':status==='تکمیل‌شده'?'done':'todo')];
 })));
 return {p,phases,persons,overview};
}
function mount(ctx){
 const originalOpenPersonal=ctx.openPersonal,originalOpenProject=ctx.openProject;
 ctx={...ctx,openPersonal:id=>{if(drawer.open)drawer.close();originalOpenPersonal(id);},openProject:p=>{if(drawer.open)drawer.close();originalOpenProject(p);}};
 const wrap=E('div','reports-page');ctx.panel.append(wrap);
 const prefs=ctx.preferences?.()||{},pm=prefs.personalMetrics||[true,true,true,true],qm=prefs.projectMetrics||[true,true,true,true];
 const state={tab:prefs.reportTab==='project'?'project':'personal',range:{personal:prefs.reportRange||'all',project:prefs.reportRange||'all'},from:{personal:'',project:''},to:{personal:'',project:''},category:'',project:'',team:''};
 let remote=null,loading=false,error='',focusData=[],focusNotice='',focusRequest=0,lastRows=[],lastSummary=[];
 const drawer=E('dialog','rp-detail-dialog');drawer.setAttribute('aria-label','جزئیات گزارش');wrap.append(drawer);
 function drill(title,items){if(!ctx.active())return;drawer.replaceChildren(append(E('header'),E('h3','',title+' · '+fa(items.length)+' مورد'),btn('بستن',()=>drawer.close())),taskTable(ctx,items,state.tab==='project',30));drawer.showModal();}
 function saveCsv(){
   const project=state.tab==='project';
   const r=range();const rows=[['گزارش توس‌تسک',project?'پروژه‌ها':'وظایف شخصی'],['از',fmt(r.from),'تا',fmt(r.to?shift(r.to,-1):null)],...lastSummary,[],['عنوان',project?'پروژه':'دسته‌بندی','وضعیت','موعد','اولویت','تاریخ تکمیل'],...lastRows.map(t=>[t.title,project?t.project.title:category(t),t.custom_status_name||(!project?root.TusTaskPreferences?.item('personal',t.customStatus,t.status)?.name:null)||statusLabels[t.status],fmt(due(t)),project?priorityLabels[t.priority]:personalPriorities[Number(t.pri)||0],fmt(completed(t))])];
   const u=URL.createObjectURL(new Blob([csv(rows)],{type:'text/csv;charset=utf-8'}));const a=E('a');a.href=u;a.download='TusTask-'+state.tab+'-report-'+iso(new Date())+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
 }
 function range(){return rangeFor(state.range[state.tab],new Date(),state.from[state.tab],state.to[state.tab]);}
 async function fetchFocus(){
   if(!ctx.signedIn())return;
   const request=++focusRequest,r=rangeFor(state.range.personal,new Date(),state.from.personal,state.to.personal);
   focusNotice='در حال دریافت جلسات تمرکز…';focusData=[];draw();
   try{
     let response=await ctx.api('focus_report',{from:r.from?+r.from:null,to:r.to?+r.to:null});
     if(!response.ok)throw Error('focus');
     if(!ctx.active()||request!==focusRequest)return;
     focusData=response.j.sessions||[];focusNotice=response.j.truncated?'بیش از ۵۰۰۰ جلسه؛ برای نتیجه دقیق‌تر بازه را محدود کنید.':'';
   }catch{if(!ctx.active()||request!==focusRequest)return;focusNotice='دریافت زمان تمرکز ممکن نشد. دوباره تلاش کنید.';}
   if(state.tab==='personal')draw();
 }
 async function fetchProjects(){
   if(!ctx.signedIn()||loading)return;
   loading=true;error='';draw();
   try{remote=await loadProjects(ctx);}catch{error='دریافت پروژه‌ها ممکن نشد.';}
   if(!ctx.active())return;loading=false;draw();
 }
 function draw(){
   if(!ctx.active())return;
   if(drawer.open){drawer.addEventListener('close',draw,{once:true});return;}
   const focused=d.activeElement,focusLabel=wrap.contains(focused)?focused.getAttribute('aria-label'):null;
   const tab=state.tab,r=range(),isProject=tab==='project';
   const top=E('div','rp-toolbar'),tabs=E('div','rp-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','نوع گزارش');
   for(const [k,label] of [['personal','وظایف شخصی'],['project','پروژه‌ها']]){
     const b=btn(label,()=>{if(state.tab===k)return;state.tab=k;draw();if(k==='project'&&!remote&&!loading)void fetchProjects();},'rp-tab');b.setAttribute('aria-pressed',String(tab===k));tabs.append(b);
   }
   const filters=E('div','rp-filters');
   if(isProject){
     filters.append(select('انتخاب پروژه',[['','همه پروژه‌ها'],...(remote?.out||[]).map(g=>[String(g.project.id),g.project.title])],state.project,v=>{state.project=v;draw();}),select('انتخاب تیم',[['','همه تیم‌ها'],...(remote?.teamList||[]).map(t=>[t.id,t.title])],state.team,v=>{state.team=v;draw();}));
   }else filters.append(select('دسته‌بندی',[['','همه دسته‌بندی‌ها'],...Array.from(new Set(ctx.personal().map(category))).sort().map(c=>[c,c])],state.category,v=>{state.category=v;draw();}));
   const periodChanged=()=>{draw();if(!isProject)void fetchFocus();};
   filters.append(select('بازه گزارش',[['all','همه زمان‌ها'],['7','۷ روز اخیر'],['month','ماه جاری'],['30','۳۰ روز اخیر'],['90','سه ماه اخیر'],['365','یک سال اخیر'],['custom','بازه دلخواه']],state.range[tab],v=>{state.range[tab]=v;periodChanged();}));
   if(state.range[tab]==='custom'){
     for(const [key,label] of [['from','از تاریخ میلادی'],['to','تا تاریخ میلادی']]){const field=E('label','rp-date-label',label),input=E('input');input.type='date';input.setAttribute('aria-label',label);input.value=state[key][tab];input.onchange=()=>{state[key][tab]=input.value;periodChanged();};field.append(input);filters.append(field);}
   }
   const exp=E('details','rp-export'),sum=E('summary','rp-export-button');sum.append(icon(ctx,'reports'),E('span','','خروجی گزارش'));exp.append(sum,append(E('div','rp-export-menu'),btn('Excel / CSV',()=>{exp.open=false;saveCsv();}),btn('چاپ / ذخیره PDF',()=>{exp.open=false;wrap.querySelectorAll('.rp-more:not([hidden])').forEach(b=>b.click());window.print();})));
   const refresh=btn('',()=>isProject?void fetchProjects():void fetchFocus(),'rp-refresh');refresh.title='به‌روزرسانی گزارش';refresh.setAttribute('aria-label',refresh.title);refresh.append(icon(ctx,'activity'));filters.append(refresh,exp);top.append(tabs,filters);
   const main=E('div','rp-body');
    const title=E('p','rp-print-title',(isProject?'گزارش پروژه‌ها':'گزارش وظایف شخصی')+' · '+(r.from?fmt(r.from):'ابتدا')+' تا '+(r.to?fmt(shift(r.to,-1)):'همه زمان‌ها'));
    const oldTop=wrap.querySelector(':scope > .rp-toolbar');
    if(window.TusTaskGlassMotion?.enabled && oldTop){
      const oldTabs=oldTop.querySelector('.rp-tabs');
      [...oldTabs.children].forEach((button,i)=>button.setAttribute('aria-pressed',tabs.children[i].getAttribute('aria-pressed')));
      oldTop.querySelector('.rp-filters').replaceWith(filters);
      for(const child of [...wrap.children])if(child!==oldTop&&child!==drawer)child.remove();
      oldTop.after(title,main);
      if(drawer.parentElement!==wrap)wrap.append(drawer);
    }else wrap.replaceChildren(top,title,main,drawer);
   if(focusLabel)Array.from(wrap.querySelectorAll('[aria-label]')).find(e=>e.getAttribute('aria-label')===focusLabel)?.focus({preventScroll:true});
   if(r.from&&r.to&&r.from>=r.to){main.append(empty('تاریخ پایان باید بعد از تاریخ شروع باشد.'));exp.hidden=true;return;}
   if(isProject&&!ctx.signedIn()){main.append(empty('برای گزارش پروژه‌ها وارد حساب کاربری شوید.'));exp.hidden=true;return;}
   if(isProject&&(loading||!remote)){main.append(empty(error||'در حال دریافت گزارش پروژه‌ها…'));if(error)main.append(btn('تلاش دوباره',fetchProjects));exp.hidden=true;return;}
   const stats=E('div','rp-stats');
   if(!isProject){
    const raw=ctx.personal(),items=raw.filter(t=>(!state.category||category(t)===state.category)&&matchTask(t,r)),c=counts(items);
    lastRows=items;lastSummary=[['بازه',state.range.personal],['دسته‌بندی',state.category||'همه'],['کل وظایف',items.length],...statusKeys.map(k=>[statusLabels[k],c[k]]),['زمان تمرکز (ساعت)',(focusData.filter(s=>s.phase==='focus'&&s.context_kind!=='project'&&inRange(date(Number(s.ended_at)),r)).reduce((sum,x)=>sum+Number(x.duration_seconds||0),0)/3600).toFixed(2)],['وضعیت دریافت تمرکز',focusNotice],...Array.from(new Set(items.map(category))).map(name=>{const group=items.filter(t=>category(t)===name);return ['دسته',name,'کل',group.length,'تکمیل',counts(group).done];})];
    [['کل وظایف',items.length,'teal','tasks',items],['تکمیل‌شده',c.done,'green','tasks',items.filter(t=>t.status==='done')],['در حال انجام',c.doing,'blue','activity',items.filter(t=>t.status==='doing')],['در انتظار',c.todo,'purple','calendar',items.filter(t=>t.status==='todo')]].forEach(([l,v,t,i,rows])=>stats.append(stat(ctx,l,fa(v),t,i,()=>drill(l,rows))));
    main.append(stats);if(pm[3]||pm[0])main.append(append(E('div','rp-grid rp-grid-wide'),...(pm[3]?[columnChart(ctx,'روند انجام وظایف',items,r,drill)]:[]),...(pm[0]?[ring(ctx,items,drill,'وضعیت وظایف')]:[])));main.append(append(E('div','rp-grid rp-grid-equal'),categoryPanel(ctx,items,drill),...(pm[2]?[focusPanel(ctx,focusData,r,focusNotice)]:[])));
    const late=items.filter(t=>overdue(t)).sort((a,b)=>due(a)-due(b));
    if(pm[1])main.append(append(card(ctx,'وظایف سررسید گذشته','calendar'),taskTable(ctx,late,false,5)));
    const missing=raw.filter(t=>!created(t)&&!completed(t)&&!due(t)).length;
    main.append(E('p','rp-foot','تاریخ‌ها بر اساس ایجاد، تکمیل یا موعد وظیفه هستند؛ وضعیت، وضعیت فعلی است. زمان تمرکز شخصی و آزاد مستقل از فیلتر دسته‌بندی است.'+(missing?' '+fa(missing)+' وظیفه بدون تاریخ فقط در «همه زمان‌ها» دیده می‌شود.':'')));
   }else {
    const team=remote.teamList.find(t=>t.id===state.team);
    const groups=remote.out.filter(g=>(!state.project||String(g.project.id)===state.project)&&(!state.team||team?.projectIds.has(String(g.project.id)))&&(!r.from&&!r.to||matchTask(g.project,r,true)||g.items.some(t=>matchTask(t,r,true))));
    const items=groups.flatMap(g=>g.items.filter(t=>matchTask(t,r,true))),c=counts(items),active=groups.filter(g=>!g.project.archived&&g.project.progress<100),progress=groups.length?Math.round(groups.reduce((a,g)=>a+g.project.progress,0)/groups.length):0;
    lastRows=items;lastSummary=[['بازه',state.range.project],['پروژه‌های فعال',active.length],['میانگین پیشرفت پروژه‌ها',progress+'%'],['وظایف پروژه',items.length],['تکمیل‌شده',c.done],...groups.map(g=>[g.project.title,g.project.progress+'%']),...groups.flatMap(g=>(g.structure.phases||[]).map(p=>['فاز',g.project.title,p.title,clamp(p.progress)+'%'])),...groups.flatMap(g=>g.members.map(m=>{const assigned=items.filter(t=>t.project===g.project&&t.owners.includes(String(m.user_id)));return ['عضو تیم',g.project.title,m.username||m.user_id,'کل',assigned.length,'تکمیل',counts(assigned).done];}))];
    [['پروژه‌های فعال',fa(active.length),'teal','projects',()=>{main.querySelector('.rp-project-progress')?.scrollIntoView({block:'center'});}],['پیشرفت کل',fa(progress)+'٪','green','reports',()=>{main.querySelector('.rp-project-progress')?.scrollIntoView({block:'center'});}],['وظایف پروژه',fa(items.length),'blue','tasks',()=>drill('وظایف پروژه',items)],['تکمیل‌شده',fa(c.done),'purple','tasks',()=>drill('تکمیل‌شده',items.filter(t=>t.status==='done'))]].forEach(([l,v,t,i,a])=>stats.append(stat(ctx,l,v,t,i,a)));
    const parts=projectPanels(ctx,groups,items,drill);main.append(stats,append(E('div','rp-grid rp-grid-wide'),...(qm[0]?[parts.p]:[]),ring(ctx,items,drill,'وضعیت وظایف پروژه')));if(qm[1]||qm[2])main.append(append(E('div','rp-grid rp-grid-equal rp-project-secondary'),...(qm[1]?[parts.phases]:[]),...(qm[2]?[parts.persons]:[])));if(qm[3])main.append(parts.overview);
    if(remote.warnings.length)main.prepend(append(E('div','rp-warning'),E('span','',remote.warnings.join(' ')),btn('تلاش دوباره',fetchProjects)));
    main.append(E('p','rp-foot','پیشرفت پروژه و فاز، مقدار فعلی محاسبه‌شده توسط سرور است؛ کارت «پیشرفت کل» میانگین پروژه‌های انتخابی است. شمار وظایف شامل مراحل و زیرمرحله‌هاست و چک‌لیست در محاسبه پیشرفت اثر دارد. عملکرد اعضا براساس وظایف تخصیص‌یافته است.'));
   }
 }
 root.ViraReportsRefresh=()=>{if(ctx.active()&&state.tab==='personal')draw();};draw();void fetchFocus();if(state.tab==='project')void fetchProjects();
}
root.TusTaskReports={mount,metrics};
})(typeof window!=='undefined'?window:globalThis);
