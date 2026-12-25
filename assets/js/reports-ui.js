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
const vars=(node,values)=>{for(const [k,v] of Object.entries(values))node.style.setProperty(k,v);return node;};
const tip=(node,text)=>{node.dataset.tip=text;return node;};
const DAY=864e5,road=()=>root.TusTaskRoadmap;
const dm=x=>x?road().dayMonth(iso(x)):'—';
const weekday=x=>x.toLocaleDateString('fa-IR',{weekday:'long'});
const days=(a,b)=>Math.round((shift(b,0)-shift(a,0))/DAY);
const sum=list=>list.reduce((a,b)=>a+b,0);
const statusHue={done:'var(--ok)',doing:'var(--go)',todo:'var(--rp-rest)'};
const priorityOf=(t,project)=>project?{normal:0,important:1,urgent:2}[t.priority]??0:Math.min(3,Number(t.pri)||0);
const priorityText=(t,project)=>project?priorityLabels[t.priority]||'عادی':personalPriorities[priorityOf(t)];
const empty=(text='اطلاعاتی برای نمایش وجود ندارد.')=>E('p','rp-empty',text);
const square=hue=>vars(E('i','rd-square'),{'--h':hue});
const bucketName=b=>{const last=shift(b.to,-1);return +last===+b.from?weekday(b.from)+' '+dm(b.from):dm(b.from)+' تا '+dm(last);};
function card(title,note,...body){return append(E('section','rp-card'),E('h3','',title),note?E('p','rp-note',note):null,...body);}
function select(name,values,value,change){
  const s=E('select','rp-select');s.setAttribute('aria-label',name);
  for(const [k,v] of values){const o=E('option','',v);o.value=k;s.append(o);}s.value=value;s.onchange=()=>change(s.value);return s;
}
function table(columns,rows,limit=0){
  let shown=limit||rows.length;const t=E('table','rp-table'),tr=E('tr'),body=E('tbody');
  columns.forEach(c=>{const th=E('th','',c);th.scope='col';tr.append(th);});t.append(append(E('thead'),tr),body);
  const more=btn('نمایش همه '+fa(rows.length)+' مورد',()=>{shown=rows.length;draw();},'rp-button rp-more');
  function draw(){body.replaceChildren(...rows.slice(0,shown).map(row=>{const tr=E('tr');row.forEach(cell=>{const td=E('td');if(cell instanceof root.Node)td.append(cell);else td.textContent=cell??'—';tr.append(td);});return tr;}));more.hidden=shown>=rows.length;}
  draw();return append(E('div'),append(E('div','rp-table-wrap'),t),more);
}
const legend=items=>append(E('div','rp-legend'),...items.map(([name,hue])=>append(E('span'),square(hue),d.createTextNode(name))));
const statusLegend=()=>legend(statusKeys.map(k=>[statusLabels[k],statusHue[k]]));
function status(t,project){const n=E('span','rd-status',t.custom_status_name||(!project?root.TusTaskPreferences?.item('personal',t.customStatus,t.status)?.name:null)||statusLabels[t.status]||'نامشخص');n.dataset.status=t.status;return n;}
function chip(text,hue){return vars(E('span','rd-chip',text),{'--h':hue});}
function face(ctx,name){const a=E('span','rp-avatar',Array.from(name||'؟')[0]);a.title=name||'نامشخص';ctx.avatar?.(a,name);return a;}
function taskTable(ctx,items,project,limit=8,late=false){
  if(!items.length)return empty('موردی برای نمایش نیست.');
  const now=new Date();
  return table(['عنوان',project?'پروژه':'دسته‌بندی','سررسید',...(late?['تأخیر']:[]),'اولویت','وضعیت'],items.map(t=>[
    btn(t.title,()=>project?ctx.openProject(t.project):ctx.openPersonal(t.id),'rp-name'),
    project?chip(t.project.title,road().projectHue(t.project.id)):chip(category(t),ctx.hue(t.cat)),dm(due(t)),
    ...(late?[E('b','rp-bad',fa(days(due(t),now))+' روز')]:[]),
    E('span',priorityOf(t,project)>=2?'rp-bad':'',priorityText(t,project)),status(t,project)
  ]),limit);
}
/* ---------- charts: each has the same numbers in the table view ---------- */
const scaleOf=max=>{const step=[1,2,5,10,20,25,50,100,250,500].find(x=>max/x<=4)||Math.ceil(max/4);return {top:Math.max(step,Math.ceil(max/step)*step),step};};
function grid(top,step,unit=''){return Array.from({length:Math.floor(top/step)},(_,i)=>(i+1)*step).map(v=>{const line=append(E('span','rp-grid-line'),E('span','',fa(v)+unit));line.style.bottom=v/top*100+'%';return line;});}
// groups: [{x,name,v:[...],items:[[...]]}], series: [[name,colour]]
function columns(groups,series,options={}){
  const {stack,average,unit='',caps,asTable,drill}=options;
  if(asTable)return table(['دوره',...series.map(s=>s[0])],groups.map(g=>[g.name,...g.v.map(fa)]));
  const {top,step}=scaleOf(Math.max(1,...groups.map(g=>stack?sum(g.v):Math.max(...g.v))));
  const chart=vars(E('div','rp-chart'),{'--n':groups.length});chart.append(...grid(top,step));
  if(average){const line=append(E('span','rp-average'),E('span','','میانگین '+fa(average)));line.style.bottom=average/top*100+'%';chart.append(line);}
  for(const g of groups){
    const group=E('div','rp-group'+(stack?' is-stack':''));
    g.v.forEach((v,i)=>{
      if(!v)return stack?null:group.append(E('span','rp-column is-zero'));
      const text=g.name+': '+fa(v)+' '+(series.length>1?series[i][0]:'')+unit,clickable=drill&&g.items;
      const mark=clickable?btn('',()=>drill(series[i][0]+'، '+g.name,g.items[i]),'rp-column'):E('span','rp-column');
      mark.setAttribute('aria-label',text);if(!clickable)mark.setAttribute('role','img');
      tip(vars(mark,{'--h':series[i][1]}),text).style.height=v/top*100+'%';
      if(caps)mark.append(E('small','',fa(v)));group.append(mark);
    });chart.append(group);
  }
  const labels=vars(E('div','rp-axis'),{'--n':groups.length});groups.forEach(g=>labels.append(E('span','',g.x)));
  return append(E('div'),chart,labels,series.length>1?legend(series):null);
}
const svgNode=(tag,attrs)=>{const n=d.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
// Lines run right to left. Points have x and y from 0 to 1.
const path=points=>points.map(([x,y],i)=>(i?'L':'M')+(100-x*100).toFixed(2)+' '+(100-y*100).toFixed(2)).join('');
function plot(shapes,hits,marks,from,to){
  const box=vars(E('div','rp-chart is-plot'),{'--n':hits.length}),svg=svgNode('svg',{viewBox:'0 0 100 100',preserveAspectRatio:'none','aria-hidden':'true'});
  svg.append(...shapes.map(attrs=>svgNode('path',attrs)));box.append(...marks,svg,...hits.map(([text,y])=>tip(vars(E('span','rp-hit'),{'--y':y*100+'%'}),text)));
  return append(E('div'),box,append(E('div','rp-ends'),E('span','',dm(from)),E('span','',dm(to))));
}
function ring(title,items,drill){
  const c=counts(items),n=items.length,done=pct(c.done,n),svg=svgNode('svg',{viewBox:'0 0 42 42',role:'img','aria-label':fa(done)+' درصد تکمیل‌شده'});let offset=0;
  if(!n)svg.append(svgNode('circle',{cx:21,cy:21,r:15.915,stroke:'var(--vt-elev)'}));
  for(const k of statusKeys){const v=c[k]/(n||1)*100;if(!v)continue;const size=Math.max(.5,v-.9);svg.append(svgNode('circle',{cx:21,cy:21,r:15.915,stroke:statusHue[k],'stroke-dasharray':size+' '+(100-size),'stroke-dashoffset':-offset}));offset+=v;}
  const rows=E('div','rp-ring-rows');
  for(const k of statusKeys)rows.append(append(btn('',()=>drill(statusLabels[k],items.filter(t=>t.status===k)),''),square(statusHue[k]),E('span','',statusLabels[k]),E('small','',fa(pct(c[k],n))+'٪'),E('b','',fa(c[k]))));
  return card(title,'',append(E('div','rp-ring'),append(E('div','rp-ring-chart'),svg,append(E('div'),E('b','',fa(done)+'٪'),E('small','','تکمیل‌شده'))),rows));
}
function split(items,name){
  const c=counts(items),text=name+': '+statusKeys.map(k=>fa(c[k])+' '+statusLabels[k]).join('، '),box=tip(E('span','rp-split'),text);box.setAttribute('role','img');box.setAttribute('aria-label',text);
  for(const k of statusKeys)if(c[k]){const part=E('i');part.style.flex=c[k];part.style.background=statusHue[k];box.append(part);}return box;
}
function meter(value,hue){const i=E('i');i.style.width=clamp(value)+'%';return append(vars(E('span','rp-meter'),{'--h':hue}),i);}
function kpi(label,value,note,hue,action){const n=action?btn('',action,''):E('div');if(hue)vars(n,{'--h':hue});if(action)n.setAttribute('aria-label',label+' '+value);return append(n,E('small','',label),E('b','',value),E('small','',note||''));}
function glance(items){return items.length?append(E('section','rp-card rp-glance'),E('h3','','در یک نگاه'),append(E('ul'),...items.map(([hue,text])=>append(E('li'),square(hue),E('span','',text))))):null;}
const pair=(cls,...cards)=>{const list=cards.filter(Boolean);return list.length?append(E('div','rp-row '+(list.length>1?cls:'')),...list):null;};

/* ---------- personal report ---------- */
function personalReport(ctx,{raw,range,sessions,notice,asTable,drill,show}){
  const now=new Date(),today=shift(now,0),items=raw.filter(t=>matchTask(t,range)),done=items.filter(t=>t.status==='done'),open=items.filter(t=>t.status!=='done');
  const late=raw.filter(t=>overdue(t,now)).sort((a,b)=>due(a)-due(b));
  const hoursOf=t=>{const a=created(t),b=completed(t);return a&&b&&b>a?(b-a)/36e5:null;},timed=done.map(hoursOf).filter(x=>x!==null);
  const focusAll=sessions.filter(x=>x.phase==='focus'&&x.context_kind!=='project').map(x=>({at:date(Number(x.ended_at)),m:Number(x.duration_seconds||0)/60})).filter(x=>x.at);
  const focus=focusAll.filter(x=>!range.from&&!range.to||inRange(x.at,range)),minutes=sum(focus.map(x=>x.m));
  // Compared with the period of the same length just before, when there is data for it.
  const end=range.to||shift(today,1),length=range.from?days(range.from,end):0,before=length?{from:shift(range.from,-length),to:range.from}:null;
  const first=raw.flatMap(t=>[created(t),completed(t)]).filter(Boolean).sort((a,b)=>a-b)[0],compare=before&&first&&first<=before.from;
  const delta=(value,was,unit)=>Math.abs(value-was)<.05?'برابر با دوره قبل':fa(Math.abs(value-was))+' '+unit+' '+(value>was?'بیشتر':'کمتر')+' از دوره قبل';
  const doneIn=r=>raw.filter(t=>t.status==='done'&&inRange(completed(t),r)),createdIn=r=>raw.filter(t=>inRange(created(t),r));

  const dates=raw.flatMap(t=>[created(t),completed(t)]).filter(x=>x&&x<=now&&(!range.from&&!range.to||inRange(x,range)));
  const periods=dates.length?buckets({from:range.from,to:range.to&&range.to<shift(today,1)?range.to:range.from?shift(today,1):null},dates,now):[];
  const axisName=b=>days(b.from,b.to)===1?weekday(b.from):dm(b.from);
  const trend=show[3]?card('روند انجام وظایف','برای دیدن وظایف هر دوره روی ستون آن بزنید',periods.length?columns(periods.map(b=>{const x=doneIn(b),y=createdIn(b);return {x:axisName(b),name:bucketName(b),v:[x.length,y.length],items:[x,y]};}),[['تکمیل‌شده','var(--ok)'],['ایجادشده','var(--rp-rest)']],{caps:true,asTable,drill}):empty('تاریخ ایجاد یا تکمیل وظایف در این بازه ثبت نشده است.')):null;

  const groups=Array.from(new Set(items.map(category))).map(name=>{const list=items.filter(t=>category(t)===name);return {name,cat:list[0].cat,items:list,done:list.filter(t=>t.status==='done')};}).sort((a,b)=>b.done.length/b.items.length-a.done.length/a.items.length);
  const byCategory=card('عملکرد دسته‌بندی‌ها','بیشترین پیشرفت اول است',groups.length?append(E('div'),append(E('div','rp-list'),...groups.map(g=>{
    const time=g.done.map(hoursOf).filter(x=>x!==null),over=g.items.filter(t=>overdue(t,now)).length,note=E('small','',time.length?'هر کار '+fa(sum(time)/time.length)+' ساعت':'');
    if(over){if(time.length)note.append('، ');note.append(E('span','rp-bad',fa(over)+' عقب‌افتاده'));}
    return append(btn('',()=>drill(g.name,g.items),'rp-line rp-by-category'),append(E('span'),square(ctx.hue(g.cat)),d.createTextNode(g.name)),split(g.items,g.name),E('b','',fa(g.done.length)+' از '+fa(g.items.length)),note);
  })),statusLegend()):empty('در این بازه وظیفه‌ای نیست.'));

  const allOpen=raw.filter(t=>t.status!=='done'),next=Array.from({length:14},(_,i)=>shift(today,i)),onDay=x=>allOpen.filter(t=>due(t)&&iso(due(t))===iso(x));
  const levels=[['بالا و فوری','var(--c1)',t=>priorityOf(t)>=2],['متوسط','var(--rp-mid)',t=>priorityOf(t)===1],['پایین','var(--rp-rest)',t=>!priorityOf(t)]];
  const load=card('بار کاری دو هفته آینده','وظایف باز هر روز، مستقل از بازه گزارش',next.some(x=>onDay(x).length)?columns(next.map((x,i)=>{const list=onDay(x),parts=levels.map(l=>list.filter(l[2]));return {x:road().jalali(iso(x),{day:'numeric'}),name:i?weekday(x)+' '+dm(x):'امروز',v:parts.map(p=>p.length),items:parts};}),levels,{stack:true,asTable,drill}):empty('برای دو هفته آینده موعدی ثبت نشده است.'));

  let focusCard=null,heatCard=null;
  if(show[2]){
    const parts=focus.length?buckets(range.from?{from:range.from,to:end}:{from:null,to:null},focus.map(x=>x.at),now):[],daily=parts.length&&days(parts[0].from,parts[0].to)===1;
    focusCard=card('زمان تمرکز',notice||(daily?'دقیقه در هر روز':'میانگین دقیقه در روز، برای هر دوره'),parts.length?columns(parts.map(b=>({x:axisName(b),name:bucketName(b),v:[sum(focus.filter(x=>inRange(x.at,b)).map(x=>x.m))/Math.max(1,days(b.from,b.to))]})),[['دقیقه','var(--rp-focus)']],{unit:'دقیقه',average:minutes/Math.max(1,sum(parts.map(b=>days(b.from,b.to)))),asTable}):empty('جلسه تمرکزی در این بازه ثبت نشده است.'));
    const byDay=new Map();for(const x of focusAll)byDay.set(iso(x.at),(byDay.get(iso(x.at))||0)+x.m);
    const start=shift(today,-((today.getDay()+1)%7)-84),names=Array.from({length:7},(_,i)=>weekday(shift(start,i)));
    if(asTable)heatCard=card('تقویم تمرکز','۱۳ هفته اخیر',table(['روز هفته','مجموع دقیقه'],names.map((name,i)=>[name,fa(sum(Array.from({length:13},(_,w)=>byDay.get(iso(shift(start,w*7+i)))||0)))])));
    else{
      const heat=E('div','rp-heat');
      names.forEach((name,i)=>{heat.append(E('small','',name));for(let w=0;w<13;w++){const x=shift(start,w*7+i),cell=E('i');if(x>today)cell.className='is-later';else{const m=byDay.get(iso(x))||0;tip(vars(cell,{'--k':(m?[28,48,74,100][Math.min(3,Math.floor(m/25))]:0)+'%'}),weekday(x)+' '+dm(x)+': '+(m?fa(Math.round(m))+' دقیقه':'بدون تمرکز'));}heat.append(cell);}});
      const key=append(E('div','rp-heat-key'),d.createTextNode('کمتر'),...[0,28,48,74,100].map(k=>vars(E('i'),{'--k':k+'%'})),d.createTextNode('بیشتر'));
      heatCard=card('تقویم تمرکز','۱۳ هفته اخیر، مستقل از بازه گزارش',heat,key);
    }
  }

  let backlog=null;
  if(show[3]&&dates.length){
    const from=range.from||shift([...dates].sort((a,b)=>a-b)[0],0),last=range.to&&range.to<=today?shift(range.to,-1):today,span=Math.max(1,days(from,last)),step=Math.max(1,Math.ceil(span/90));
    const points=[];for(let i=0;i<=span;i+=step)points.push(shift(from,i));if(+points.at(-1)!==+last)points.push(last);
    const openAt=x=>{const close=shift(x,1);return raw.filter(t=>created(t)&&created(t)<close&&!(t.status==='done'&&completed(t)&&completed(t)<close)).length;};
    const line=points.map(x=>({x,n:openAt(x)})),{top,step:tick}=scaleOf(Math.max(1,...line.map(p=>p.n))),xy=line.map(p=>[days(from,p.x)/span,p.n/top]);
    backlog=card('کارهای باز در طول زمان','تعداد وظایف تمام‌نشده در پایان هر روز',asTable?table(['پایان دوره','کار باز'],periods.map(b=>[dm(shift(b.to,-1)),fa(openAt(shift(b.to,-1)))])):plot([{d:path(xy)+'L0 100L100 100Z',fill:'var(--vt-accent)','fill-opacity':.1},{d:path(xy),class:'rp-path',stroke:'var(--vt-accent)'}],line.map((p,i)=>[dm(p.x)+': '+fa(p.n)+' کار باز',xy[i][1]]),grid(top,tick),from,last));
  }
  const byPriority=[3,2,1,0].map(p=>open.filter(t=>priorityOf(t)===p)),most=Math.max(1,...byPriority.map(x=>x.length));
  const priorities=card('کارهای باز بر اساس اولویت','',append(E('div','rp-list'),...byPriority.map((list,i)=>append(btn('',()=>drill('اولویت '+personalPriorities[3-i],list),'rp-line rp-by-priority'),E('span','',personalPriorities[3-i]),meter(list.length/most*100,i<2?'var(--c1)':i===2?'var(--rp-mid)':'var(--rp-rest)'),E('b','',fa(list.length))))));

  const tips=[],low=groups.at(-1),busy=next.map(x=>[x,onDay(x).filter(t=>priorityOf(t)>=2).length]).sort((a,b)=>b[1]-a[1])[0];
  if(late.length)tips.push(['var(--c1)',fa(late.length)+' وظیفه از موعد گذشته است؛ قدیمی‌ترین آن «'+late[0].title+'» با '+fa(days(due(late[0]),now))+' روز تأخیر']);
  if(low&&groups.length>1&&low.done.length<low.items.length)tips.push([ctx.hue(low.cat),'دسته «'+low.name+'» عقب‌تر از بقیه است: '+(low.done.length?fa(low.done.length)+' کار از '+fa(low.items.length)+' تمام شده':'هنوز هیچ‌یک از '+fa(low.items.length)+' کار تمام نشده')]);
  if(busy[1])tips.push(['var(--go)',(+busy[0]===+today?'امروز':weekday(busy[0])+' '+dm(busy[0]))+' بیشترین کار مهم را دارد: '+fa(busy[1])+' وظیفه با اولویت بالا']);
  const undated=raw.filter(t=>!created(t)&&!completed(t)&&!due(t)).length;
  return {items,summary:[['کل وظایف',items.length],...statusKeys.map(k=>[statusLabels[k],counts(items)[k]]),['سررسید گذشته',late.length],['زمان تمرکز (ساعت)',(minutes/60).toFixed(2)],['وضعیت دریافت تمرکز',notice],...groups.map(g=>['دسته',g.name,'کل',g.items.length,'تکمیل',g.done.length])],nodes:[
    append(E('div','rp-kpis'),
      kpi('کل وظایف',fa(items.length),fa(open.length)+' کار باز','',()=>drill('کل وظایف',items)),
      kpi('تکمیل‌شده',fa(done.length),compare?delta(doneIn(range).length,doneIn(before).length,'مورد'):fa(pct(done.length,items.length))+'٪ از کل','var(--c5)',()=>drill('تکمیل‌شده',done)),
      kpi('سررسید گذشته',fa(late.length),late.length?'تا '+fa(days(due(late[0]),now))+' روز تأخیر':'بدون تأخیر',late.length?'var(--c1)':'',()=>drill('سررسید گذشته',late)),
      kpi('میانگین زمان انجام',timed.length?fa(sum(timed)/timed.length):'—',timed.length?'ساعت از ثبت تا پایان':'داده‌ای نیست'),
      show[2]?kpi('زمان تمرکز',fa(minutes/60),compare?delta(minutes/60,sum(focusAll.filter(x=>inRange(x.at,before)).map(x=>x.m))/60,'ساعت'):'ساعت در '+fa(focus.length)+' جلسه','var(--c0)'):null),
    glance(tips),pair('is-wide',trend,show[0]?ring('وضعیت وظایف',items,drill):null),pair('is-equal',byCategory,load),
    show[1]?card('سررسید گذشته',late.length?'قدیمی‌ترین اول است، مستقل از بازه گزارش':'',late.length?taskTable(ctx,late,false,8,true):empty('هیچ وظیفه‌ای از موعد خود نگذشته است.')):null,
    pair('is-wide',focusCard,heatCard),pair('is-wide',backlog,priorities),
    E('p','rp-foot','بازه، وظایفی را نشان می‌دهد که تاریخ ایجاد، تکمیل یا سررسید آن‌ها در آن باشد. زمان تمرکز به دسته‌بندی وابسته نیست.'+(undated?' '+fa(undated)+' وظیفه بدون تاریخ فقط در «همه زمان‌ها» دیده می‌شود.':''))]};
}

/* ---------- project report ---------- */
function projectReport(ctx,{groups,range,asTable,drill,show,showAll,toggleAll}){
  const now=new Date(),today=shift(now,0),everything=groups.flatMap(g=>g.items),items=everything.filter(t=>matchTask(t,range,true)),done=items.filter(t=>t.status==='done'),late=items.filter(t=>overdue(t,now));
  const hue=g=>road().projectHue(g.project.id),active=groups.filter(g=>!g.project.archived&&g.project.progress<100),average=groups.length?Math.round(sum(groups.map(g=>g.project.progress))/groups.length):0;
  const stages=new Map(groups.map(g=>[g,g.items.filter(t=>!t.parent_id&&due(t)).sort((a,b)=>due(a)-due(b))]));
  const finishedOn=t=>t.status==='done'?completed(t)||due(t):null;
  const planned=(g,x)=>pct(stages.get(g).filter(t=>shift(due(t),0)<=x).length,stages.get(g).length),actual=(g,x)=>pct(stages.get(g).filter(t=>finishedOn(t)&&shift(finishedOn(t),0)<=x).length,stages.get(g).length);
  const nameOf=(g,id)=>g.members.find(m=>String(m.user_id)===String(id))?.username;
  const gapText=g=>{const a=actual(g,today),b=planned(g,today);return a===b?E('b','rp-good','مطابق برنامه'):a>b?E('b','rp-good',fa(a-b)+'٪ جلوتر'):E('b','rp-bad',fa(b-a)+'٪ عقب‌تر');};
  const none=()=>empty('پروژه‌ای با فیلترهای انتخابی وجود ندارد.');
  const overview=show[0]?card('پیشرفت پروژه‌ها','خط روی نوار، سهم مرحله‌هایی است که تا امروز باید تمام می‌شد',groups.length?append(E('div','rp-list'),...groups.map(g=>{
    const p=g.project,plan=stages.get(g).length?planned(g,today):null,last=date(p.due_at),people=E('span','rm-faces'),bar=E('span','rp-plan'),fill=E('i');fill.style.width=p.progress+'%';bar.append(fill);
    const text='پیشرفت '+fa(p.progress)+'٪'+(plan===null?'':'، برنامه تا امروز '+fa(plan)+'٪');tip(bar,text);bar.setAttribute('role','img');bar.setAttribute('aria-label',text);
    if(plan!==null){const mark=E('u');mark.style.insetInlineStart=plan+'%';bar.append(mark);}
    g.members.slice(0,4).forEach(m=>people.append(face(ctx,m.username)));
    const info=append(E('small'),plan===null?null:gapText(g),last?E('span','','مهلت '+dm(last)+(last>=today?'، '+fa(days(today,last))+' روز مانده':'')):null,people);
    return append(vars(E('div','rp-project'),{'--h':hue(g)}),append(E('div'),btn(p.title,()=>ctx.openProject(p),'rp-name'),E('b','rp-percent',fa(p.progress)+'٪')),bar,info);
  })):none()):null;
  const curves=show[0]?groups.filter(g=>stages.get(g).length>1).slice(0,4).map(g=>{
    const list=stages.get(g),starts=list.map(t=>start(t)||due(t)).concat(date(g.project.start_on)||[]).filter(Boolean).sort((a,b)=>a-b),from=shift(starts[0],0),to=shift(due(list.at(-1)),0),span=Math.max(1,days(from,to)),x=v=>Math.min(1,Math.max(0,days(from,v)/span));
    const finished=list.map(finishedOn).filter(Boolean).sort((a,b)=>a-b),plan=[[0,0],...list.map((t,i)=>[x(due(t)),(i+1)/list.length])],real=[[0,0],...finished.map((v,i)=>[x(v),(i+1)/list.length]),[x(today),actual(g,today)/100]];
    const count=Math.min(60,span),hits=Array.from({length:count},(_,i)=>{const v=shift(from,Math.round((i+.5)*span/count)),p=planned(g,v);return [dm(v)+': برنامه '+fa(p)+'٪'+(v<=today?'، انجام‌شده '+fa(actual(g,v))+'٪':''),p/100];});
    const marks=grid(100,25,'٪');if(today>=from&&today<=to){const line=append(E('span','rp-now'),E('span','','امروز'));line.style.insetInlineStart='calc(36px + (100% - 36px)*'+x(today)+')';marks.push(line);}
    const h=hue(g),phases=(g.structure.phases||[]).filter(p=>date(p.end_on));
    const body=asTable?table(['تا تاریخ','برنامه','انجام‌شده'],(phases.length?phases.map(p=>date(p.end_on)):list.map(due)).map(v=>[dm(v),fa(planned(g,shift(v,0)))+'٪',shift(v,0)<=today?fa(actual(g,shift(v,0)))+'٪':'هنوز نرسیده'])):plot([{d:path(real)+'L'+(100-real.at(-1)[0]*100)+' 100L100 100Z',fill:h,'fill-opacity':.12},{d:path(plan),class:'rp-path is-plan',stroke:'var(--rp-mid)'},{d:path(real),class:'rp-path',stroke:h}],hits,marks,from,to);
    return card('برنامه و واقعیت، '+(g.project.category||g.project.title),'درصد مرحله‌های تمام‌شده از ابتدای پروژه',body,legend([['انجام‌شده',h],['برنامه','var(--rp-mid)']]));
  }):[];
  const phases=show[1]?groups.map(g=>card('پیشرفت فازها، '+(g.project.category||g.project.title),'',(g.structure.phases||[]).length?append(E('div','rp-list'),...g.structure.phases.map(p=>{
    const list=items.filter(t=>g.items.includes(t)&&String(t.phase_id)===String(p.id)),a=date(p.start_on),b=date(p.end_on);
    return append(btn('',()=>drill(p.title,list),'rp-line rp-by-phase'),append(E('span'),d.createTextNode(p.title),E('small','',a&&b?dm(a)+' تا '+dm(b):'بدون تاریخ')),meter(p.progress,hue(g)),E('b','',fa(clamp(p.progress))+'٪'));
  })):empty('فازی ثبت نشده است.'))):[];
  const people=new Map();for(const g of groups)for(const m of g.members){const id=String(m.user_id);if(!people.has(id))people.set(id,{name:m.username||'کاربر '+fa(m.user_id),items:[]});}
  for(const t of items)for(const id of t.owners)people.get(String(id))?.items.push(t);
  const crew=[...people.values()].filter(p=>p.items.length).map(p=>({...p,open:p.items.filter(t=>t.status!=='done').length})).sort((a,b)=>b.open-a.open||b.items.length-a.items.length),widest=Math.max(1,...crew.map(p=>p.items.length));
  const team=show[2]?card('بار کاری اعضا','بیشترین کار باز اول است',crew.length?append(E('div'),append(E('div','rp-list'),...(showAll?crew:crew.slice(0,8)).map(p=>{const track=E('span');track.style.width=p.items.length/widest*100+'%';track.append(split(p.items,p.name));return append(btn('',()=>drill(p.name,p.items),'rp-line rp-by-person'),face(ctx,p.name),E('bdi','',p.name),track,E('b','',fa(p.open)+' باز'),E('small','',fa(p.items.length-p.open)+' از '+fa(p.items.length)+' تمام'));})),crew.length>8?btn(showAll?'نمایش کمتر':'نمایش همه '+fa(crew.length)+' نفر',toggleAll,'rp-button'):null,statusLegend()):empty('در این بازه کاری به اعضا ارجاع نشده است.')):null;
  const upcoming=groups.flatMap(g=>stages.get(g).filter(t=>t.status!=='done'&&due(t)>=today).map(t=>({t,g}))).sort((a,b)=>due(a.t)-due(b.t)),soon=upcoming.filter(x=>days(today,due(x.t))<=14).map(x=>x.t);
  const deadlines=card('مهلت‌های پیش رو','مرحله‌های بعدی پروژه‌ها',upcoming.length?append(E('ul','rp-next'),...upcoming.slice(0,7).map(({t,g})=>{
    const faces=E('span','rm-faces');t.owners.slice(0,3).forEach(id=>{const name=nameOf(g,id);if(name)faces.append(face(ctx,name));});
    return append(vars(E('li'),{'--h':hue(g)}),append(E('span','rp-days'),E('b','',fa(days(today,due(t)))),E('small','','روز')),append(E('div'),btn(t.title,()=>ctx.openProject(g.project),'rp-name'),E('small','',dm(due(t))+'، '+(g.project.category||g.project.title))),faces);
  })):empty('مهلت بازی پیش رو نیست.'));
  const summary=show[3]?card('جدول پروژه‌ها','',groups.length?table(['نام پروژه','مدیر پروژه','پیشرفت','مهلت','کارهای عقب‌افتاده','وضعیت'],groups.map(g=>{
    const p=g.project,over=items.filter(t=>t.project===p&&overdue(t,now)),name=nameOf(g,p.owner_id)||'نامشخص',late=date(p.due_at)&&iso(date(p.due_at))<iso(now);
    return [btn(p.title,()=>ctx.openProject(p),'rp-name'),append(E('span','rp-manager'),face(ctx,name),E('bdi','',name)),fa(p.progress)+'٪',dm(date(p.due_at)),over.length?btn(fa(over.length),()=>drill('کارهای عقب‌افتاده · '+p.title,over),'rp-name rp-bad'):fa(0),E('span',late&&p.progress<100?'rp-bad':'',p.archived?'بایگانی‌شده':p.progress===100?'تکمیل‌شده':late?'با تأخیر':'فعال')];
  }),8):none()):null;
  const tips=[],behind=groups.filter(g=>stages.get(g).length&&actual(g,today)<planned(g,today));
  if(groups.length)tips.push(behind.length?['var(--c1)',behind.map(g=>'«'+g.project.title+'»').join(' و ')+' از برنامه عقب است']:['var(--ok)',groups.length>1?'همه پروژه‌ها مطابق برنامه پیش می‌روند':'پروژه مطابق برنامه پیش می‌رود']);
  if(late.length)tips.push(['var(--c1)',fa(late.length)+' کار پروژه از مهلت خود گذشته است']);
  if(upcoming[0])tips.push(['var(--go)','نزدیک‌ترین مهلت «'+upcoming[0].t.title+'» است: '+dm(due(upcoming[0].t))+'، '+(days(today,due(upcoming[0].t))?fa(days(today,due(upcoming[0].t)))+' روز دیگر':'امروز')]);
  const measured=done.filter(t=>completed(t)&&due(t)),onTime=measured.filter(t=>iso(completed(t))<=iso(due(t))).length;
  const rows=(list,cls='is-equal')=>{const out=[];for(let i=0;i<list.length;i+=2)out.push(pair(cls,list[i],list[i+1]));return out;};
  return {items,summary:[['پروژه‌های فعال',active.length],['میانگین پیشرفت پروژه‌ها',average+'%'],['کارهای پروژه',items.length],['تکمیل‌شده',done.length],...groups.map(g=>[g.project.title,g.project.progress+'%']),...groups.flatMap(g=>(g.structure.phases||[]).map(p=>['فاز',g.project.title,p.title,clamp(p.progress)+'%'])),...crew.map(p=>['عضو تیم',p.name,'کل',p.items.length,'تکمیل',p.items.length-p.open])],nodes:[
    append(E('div','rp-kpis'),
      kpi('پروژه‌های فعال',fa(active.length),fa(crew.length)+' نفر درگیر'),
      kpi('پیشرفت کل',fa(average)+'٪',groups.length>1?'میانگین پروژه‌ها':'پیشرفت پروژه'),
      kpi('کارهای تمام‌شده',fa(done.length),'از '+fa(items.length)+' کار','var(--c5)',()=>drill('کارهای تمام‌شده',done)),
      kpi('تحویل به‌موقع',measured.length?fa(pct(onTime,measured.length))+'٪':'—',late.length?fa(late.length)+' کار عقب‌افتاده':'بدون کار عقب‌افتاده',late.length?'var(--c1)':'var(--c5)',()=>drill('کارهای عقب‌افتاده',late)),
      kpi('مهلت تا دو هفته',fa(soon.length),'مرحله پیش رو','var(--c6)',()=>drill('مهلت تا دو هفته آینده',soon))),
    glance(tips),pair('is-wide',overview,ring('وضعیت کارهای پروژه',items,drill)),...rows(curves),...rows(phases),pair('is-wide',team,deadlines),summary,
    E('p','rp-foot','شمار کارها شامل مرحله‌ها و زیرمرحله‌هاست. بازه روی شمار کارها، اعضا و وضعیت‌ها اثر دارد؛ پیشرفت پروژه، فازها و مهلت‌ها همیشه وضعیت امروز است.'+(groups.length>4&&show[0]?' نمودار برنامه برای چهار پروژه اول آمده است؛ برای بقیه، پروژه را از فیلتر انتخاب کنید.':''))]};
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
function mount(ctx){
 const originalOpenPersonal=ctx.openPersonal,originalOpenProject=ctx.openProject;
 ctx={hue:()=>'var(--vt-muted)',...ctx,openPersonal:id=>{if(drawer.open)drawer.close();originalOpenPersonal(id);},openProject:p=>{if(drawer.open)drawer.close();originalOpenProject(p);}};
 const wrap=E('div','reports-page');ctx.panel.append(wrap);
 const prefs=ctx.preferences?.()||{},pm=prefs.personalMetrics||[true,true,true,true],qm=prefs.projectMetrics||[true,true,true,true];
 const state={tab:prefs.reportTab==='project'?'project':'personal',range:{personal:prefs.reportRange||'all',project:prefs.reportRange||'all'},from:{personal:'',project:''},to:{personal:'',project:''},category:'',project:'',team:'',table:false,allPeople:false};
 let remote=null,loading=false,error='',focusData=[],focusNotice='',focusRequest=0,lastRows=[],lastSummary=[];
 const drawer=E('dialog','rp-detail-dialog');drawer.setAttribute('aria-label','جزئیات گزارش');
 const hint=E('div','rp-tip');hint.hidden=true;hint.setAttribute('aria-hidden','true');
 const showHint=event=>{
   const mark=event.target.closest?.('[data-tip]');if(!mark){hint.hidden=true;return;}
   hint.textContent=mark.dataset.tip;hint.hidden=false;
   const box=mark.getBoundingClientRect(),y=mark.style.getPropertyValue('--y'),top=y?box.bottom-box.height*parseFloat(y)/100:box.top;
   hint.style.left=Math.max(8,Math.min(root.innerWidth-hint.offsetWidth-8,box.left+box.width/2-hint.offsetWidth/2))+'px';hint.style.top=Math.max(8,top-hint.offsetHeight-10)+'px';
 };
 wrap.addEventListener('mouseover',showHint);wrap.addEventListener('focusin',showHint);wrap.addEventListener('mouseleave',()=>{hint.hidden=true;});wrap.addEventListener('focusout',()=>{hint.hidden=true;});
 wrap.append(drawer,hint);
 function drill(title,items){if(!ctx.active())return;hint.hidden=true;drawer.replaceChildren(append(E('header'),E('h3','',title+' · '+fa(items.length)+' مورد'),btn('بستن',()=>drawer.close())),taskTable(ctx,items,state.tab==='project',30));drawer.showModal();}
 function saveCsv(){
   const project=state.tab==='project',r=range();
   const rows=[['گزارش TusTask',project?'پروژه‌ها':'وظایف شخصی'],['از',fmt(r.from),'تا',fmt(r.to?shift(r.to,-1):null)],...lastSummary,[],['عنوان',project?'پروژه':'دسته‌بندی','وضعیت','موعد','اولویت','تاریخ تکمیل'],...lastRows.map(t=>[t.title,project?t.project.title:category(t),status(t,project).textContent,fmt(due(t)),priorityText(t,project),fmt(completed(t))])];
   const u=URL.createObjectURL(new Blob([csv(rows)],{type:'text/csv;charset=utf-8'}));const a=E('a');a.href=u;a.download='TusTask-'+state.tab+'-report-'+iso(new Date())+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
 }
 function range(){return rangeFor(state.range[state.tab],new Date(),state.from[state.tab],state.to[state.tab]);}
 async function fetchFocus(){
   if(!ctx.signedIn())return;
   // Also covers the previous period and the 13-week calendar.
   const request=++focusRequest,r=rangeFor(state.range.personal,new Date(),state.from.personal,state.to.personal),today=shift(new Date(),0);
   const from=r.from?new Date(Math.min(+shift(r.from,-days(r.from,r.to||shift(today,1))),+shift(today,-91))):null;
   focusNotice='در حال دریافت جلسات تمرکز…';focusData=[];draw();
   try{
     const response=await ctx.api('focus_report',{from:from?+from:null,to:null});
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
   hint.hidden=true;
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
   const asTable=btn('نمای جدول',()=>{state.table=!state.table;draw();});asTable.setAttribute('aria-pressed',String(state.table));asTable.setAttribute('aria-label','نمای جدول');
   const exp=E('details','rp-export'),toggle=E('summary','rp-button','خروجی');exp.append(toggle,append(E('div','rp-export-menu'),btn('فایل Excel یا CSV',()=>{exp.open=false;saveCsv();}),btn('چاپ یا ذخیره PDF',()=>{exp.open=false;wrap.querySelectorAll('.rp-more:not([hidden])').forEach(b=>b.click());window.print();})));
   const refresh=btn('به‌روزرسانی',()=>isProject?void fetchProjects():void fetchFocus());refresh.setAttribute('aria-label','به‌روزرسانی گزارش');
   filters.append(asTable,refresh,exp);top.append(tabs,filters);
   const main=E('div','rp-body');
   wrap.replaceChildren(top,E('p','rp-print-title',(isProject?'گزارش پروژه‌ها':'گزارش وظایف شخصی')+' · '+(r.from?fmt(r.from):'ابتدا')+' تا '+(r.to?fmt(shift(r.to,-1)):'همه زمان‌ها')),main,drawer,hint);
   if(focusLabel)Array.from(wrap.querySelectorAll('[aria-label]')).find(e=>e.getAttribute('aria-label')===focusLabel)?.focus({preventScroll:true});
   if(r.from&&r.to&&r.from>=r.to){main.append(empty('تاریخ پایان باید بعد از تاریخ شروع باشد.'));exp.hidden=true;return;}
   if(isProject&&!ctx.signedIn()){main.append(empty('برای گزارش پروژه‌ها وارد حساب کاربری شوید.'));exp.hidden=true;return;}
   if(isProject&&(loading||!remote)){main.append(empty(error||'در حال دریافت گزارش پروژه‌ها…'));if(error)main.append(btn('تلاش دوباره',fetchProjects));exp.hidden=true;return;}
   let report;
   if(isProject){
     const team=remote.teamList.find(t=>t.id===state.team);
     const groups=remote.out.filter(g=>(!state.project||String(g.project.id)===state.project)&&(!state.team||team?.projectIds.has(String(g.project.id)))&&(!r.from&&!r.to||matchTask(g.project,r,true)||g.items.some(t=>matchTask(t,r,true))));
     report=projectReport(ctx,{groups,range:r,asTable:state.table,drill,show:qm,showAll:state.allPeople,toggleAll:()=>{state.allPeople=!state.allPeople;draw();}});
     if(remote.warnings.length)main.append(append(E('div','rp-warning'),E('span','',remote.warnings.join(' ')),btn('تلاش دوباره',fetchProjects)));
   }else report=personalReport(ctx,{raw:ctx.personal().filter(t=>!state.category||category(t)===state.category),range:r,sessions:focusData,notice:focusNotice,asTable:state.table,drill,show:pm});
   lastRows=report.items;lastSummary=[['بازه',state.range[tab]],...(isProject?[]:[['دسته‌بندی',state.category||'همه']]),...report.summary];
   append(main,...report.nodes);
 }
 root.ViraReportsRefresh=()=>{if(ctx.active()&&state.tab==='personal')draw();};draw();void fetchFocus();if(state.tab==='project')void fetchProjects();
}
root.TusTaskReports={mount,metrics};
})(typeof window!=='undefined'?window:globalThis);
