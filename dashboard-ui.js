// داشبورد اصلی و نشان اعلان‌های خوانده‌نشده.
(function () {
'use strict';
const V2 = window.ViraV2;
const {call, dayOffset, scheduleDashboard, shellButton, shellIcon, showPersonal, stampDate,
  taskDeadline} = V2;
let dashboardRequest=0;
function dashboardPanel(title,icon,cls){
  const p=el('section',{class:'vt-panel '+cls});
  p.append(el('h2',{},[shellIcon(icon),document.createTextNode(title)]));return p;
}
function dashboardLink(label,action){
  return el('button',{type:'button',class:'vt-link',text:label,onclick:action});
}
function dashboardEmpty(p,message='موردی برای نمایش وجود ندارد.'){
  p.append(el('p',{class:'vt-empty',text:message}));
}
function updateNotificationBadge(items){
  const control=$('notificationsOpen');
  control.querySelector('.vt-notification-count')?.remove();
  const count=items.filter(n=>!n.read_at).length;
  control.setAttribute('aria-label',count?'اعلان‌ها، '+fa(count)+' خوانده‌نشده':'اعلان‌ها');
  if(count)control.append(el('span',{class:'vt-notification-count','aria-hidden':'true',text:fa(Math.min(count,99))+(count>99?'+':'')}));
}
async function dashboardProjects(projects,request){
  const result=new Array(projects.length);
  let next=0;
  async function worker(){
    while(next<projects.length&&request===dashboardRequest&&!$('dashboard').hidden){
      const i=next++,p=projects[i];
      try{
        const [data,access]=await Promise.all([call('tasks',{project_id:p.id}),call('project_access',{project_id:p.id})]);
        result[i]={...p,archived:access.archived,items:data.tasks};
      }catch{result[i]={...p,unknown:true,items:[]}}
    }
  }
  await Promise.all(Array.from({length:Math.min(4,projects.length)},worker));
  return result.filter(Boolean);
}
async function drawDashboard(){
  const target=$('dashboard'),request=++dashboardRequest;
  const now=new Date(),today=localISO(now),personal=tasks.map(t=>({...t,personal:true}));
  const title=el('div',{class:'vt-dash-heading'},[
    el('div',{},[el('h1',{id:'dashboardTitle',text:'داشبورد'}),el('p',{text:'نمای کلی از فعالیت‌ها، پروژه‌ها و تیم‌های شما'})]),
    el('div',{class:'vt-date'},[shellIcon('calendar'),document.createTextNode(now.toLocaleDateString('fa-IR-u-ca-persian',{weekday:'long',year:'numeric',month:'long',day:'numeric'}))])
  ]);
  if(!target.children.length)target.append(title,el('p',{class:'vt-muted',text:'در حال دریافت اطلاعات…'}));
  let projects=[],assigned=[],notifications=[],remoteOK=!token||previewMode,projectDetails=[];
  if(token&&!previewMode){
    const results=await Promise.allSettled([call('projects'),call('my_tasks'),call('notifications')]);
    if(request!==dashboardRequest||target.hidden)return;
    remoteOK=results[0].status==='fulfilled'&&results[1].status==='fulfilled';
    if(results[0].status==='fulfilled')projects=results[0].value.projects;
    if(results[1].status==='fulfilled')assigned=results[1].value.tasks;
    if(results[2].status==='fulfilled')notifications=results[2].value.notifications;
    projectDetails=await dashboardProjects(projects.filter(p=>p.kind==='project'),request);
  }
  if(request!==dashboardRequest||target.hidden||$('app').hidden)return;
  updateNotificationBadge(notifications);
  const taskDetails=new Map(projectDetails.flatMap(p=>p.items||[]).map(t=>[String(t.id),t]));
  assigned=assigned.map(t=>({...t,completed_at:taskDetails.get(String(t.id))?.completed_at}));
  const all=personal.concat(assigned);
  const deadline=t=>taskDeadline(t);
  const dueToday=all.filter(t=>String(deadline(t)||'').slice(0,10)===today);
  const soonEnd=localISO(new Date(now.getFullYear(),now.getMonth(),now.getDate()+7));
  const soon=all.filter(t=>t.status!=='done'&&t.due_at&&t.due_at.slice(0,10)>=today&&t.due_at.slice(0,10)<=soonEnd);
  const unknown=projectDetails.some(p=>p.unknown);
  const active=projectDetails.filter(p=>!p.unknown&&!p.archived);
  const teamCount=projects.filter(p=>p.kind==='team'&&!Number(p.team_archived)).length;
  const stats=el('div',{class:'vt-stats'});
  for(const [label,value,icon,tone,action] of [
    ['وظایف امروز',remoteOK?dueToday.length:null,'tasks','teal',()=>$('personalOpen').click()],
    ['پروژه‌های فعال',remoteOK&&!unknown?active.length:null,'projects','green',()=>$('projectsOpen').click()],
    ['تیم‌های فعال',remoteOK?teamCount:null,'team','blue',()=>$('teamOpen').click()],
    ['مهلت نزدیک',remoteOK?soon.length:null,'calendar','purple',()=>$('taskCalendar').click()]
  ]){
    const b=el('button',{type:'button',class:'vt-stat','data-tone':tone,onclick:action},[
      el('div',{},[el('strong',{text:value===null?'—':fa(value)}),el('span',{text:label})]),
      el('span',{class:'vt-stat-icon'},[shellIcon(icon)])
    ]);
    stats.append(b);
  }
  const grid=el('div',{class:'vt-dash-grid'});
  const todayPanel=dashboardPanel('وظایف امروز','tasks','vt-today');
  todayPanel.querySelector('h2').append(el('span',{class:'vt-muted',text:'('+fa(dueToday.length)+' مورد)'}));
  const todayList=dueToday.slice().sort((a,b)=>Number(a.status==='done')-Number(b.status==='done')).slice(0,5);
  if(!todayList.length)dashboardEmpty(todayPanel,remoteOK?'برای امروز وظیفه‌ای ثبت نشده است.':'دریافت همه اطلاعات ممکن نشد.');
  for(const [index,t] of todayList.entries()){
    const check=el('input',{type:'checkbox','aria-label':'تکمیل '+t.title});check.checked=t.status==='done';
    check.onchange=async()=>{
      check.disabled=true;
      try{
        if(t.personal){const original=tasks.find(x=>x.id===t.id);if(original)setStatus(original,check.checked?'done':'todo')}
        else await call('status',{task_id:t.id,status:check.checked?'done':'todo'});
        scheduleDashboard();V2.refreshAssigned();
      }catch(error){check.checked=!check.checked;alert(error.message)}
      finally{check.disabled=false}
    };
    const open=()=>{
      if(t.personal){showPersonal();openId=t.id;render();return}
      const p=projects.find(x=>x.id==t.project_id);
      if(p)void V2.showProject(p).catch(error=>alert(error.message));
    };
    const priority=t.priority||(Number(t.pri)===2?'urgent':Number(t.pri)===1?'important':'normal');
    const row=el('div',{class:index<3?'vt-row':'vt-row vt-today-desktop-only'},[check,
      el('div',{class:'vt-row-title'},[el('button',{type:'button',text:t.title,onclick:open})]),
      el('span',{class:'vt-pill',text:t.personal?(t.cat||'شخصی'):(t.project_title||'پروژه')}),
      el('span',{class:'vt-pill','data-priority':priority,text:({urgent:'بالا',important:'متوسط',normal:'عادی'})[priority]||'عادی'})
    ]);
    todayPanel.append(row);
  }
  todayPanel.append(el('div',{class:'vt-panel-actions'},[
    shellButton('ایجاد وظیفه','plus',()=>{$('personalOpen').click();$('fab').click()},'vt-primary'),
    dashboardLink('مشاهده همه وظایف ←',()=>$('personalOpen').click())
  ]));
  const progress=dashboardPanel('پیشرفت وظایف','reports','vt-progress');
  const counts=['done','doing','todo'].map(s=>all.filter(t=>t.status===s).length);
  const pct=all.length?Math.round(counts[0]/all.length*100):0;
  const ring=el('div',{class:'vt-ring',role:'img','aria-label':'پیشرفت '+fa(pct)+' درصد'},[
    el('div',{class:'vt-ring-inner'},[el('strong',{text:remoteOK?fa(pct)+'٪':'—'}),el('span',{class:'vt-muted',text:'پیشرفت کلی'})])
  ]);
  ring.style.setProperty('--pct',pct+'%');
  ring.style.setProperty('--end',(all.length?Math.round((counts[0]+counts[1])/all.length*100):0)+'%');
  const legend=el('div',{class:'vt-legend'});
  ['تکمیل شده','در حال انجام','در انتظار'].forEach((label,i)=>{
    const dot=el('span',{class:'vt-dot'});dot.style.setProperty('--dot',['var(--vt-success)','var(--vt-info)','var(--vt-warning)'][i]);
    legend.append(el('div',{},[dot,document.createTextNode(label),el('b',{text:remoteOK?fa(counts[i]):'—'})]));
  });
  progress.append(el('div',{class:'vt-progress-body'},[ring,legend]));
  const projectPanel=dashboardPanel('پروژه‌های فعال','projects','vt-projects');
  if(!active.length)dashboardEmpty(projectPanel,unknown||!remoteOK?'اطلاعات پروژه‌ها در دسترس نیست.':'پروژه فعالی وجود ندارد.');
  for(const p of active.slice(0,4)){
    const done=p.items.filter(t=>t.status==='done').length,percent=p.items.length?Math.round(done/p.items.length*100):0;
    const bar=el('span',{class:'vt-bar'},[el('i')]);bar.style.setProperty('--pct',percent+'%');
    projectPanel.append(el('div',{class:'vt-row'},[
      el('div',{class:'vt-row-title'},[el('button',{type:'button',text:p.title,onclick:()=>void V2.showProject(p).catch(error=>alert(error.message))})]),
      bar,el('span',{class:'vt-muted',text:fa(percent)+'٪'})
    ]));
  }
  projectPanel.append(dashboardLink('مشاهده همه پروژه‌ها ←',()=>$('projectsOpen').click()));
  const activity=dashboardPanel('فعالیت‌های اخیر','activity','vt-activity');
  const labels={project_invite:'دعوت به پروژه',task_assigned:'ارجاع وظیفه',task_ready:'آماده شدن وظیفه'};
  const events=notifications.map(n=>{
    let payload={};try{payload=JSON.parse(n.payload)||{}}catch{}
    const task=assigned.find(t=>String(t.id)===String(payload.task_id));
    return {label:task&&n.kind==='task_assigned'?'ارجاع «'+task.title+'»':labels[n.kind]||'اعلان پروژه',date:stampDate(n.created_at)};
  });
  for(const t of personal)if(t.completedAt)events.push({label:'تکمیل '+t.title,date:stampDate(t.completedAt)});
  for(const t of assigned)if(t.completed_at)events.push({label:'تکمیل '+t.title,date:stampDate(t.completed_at)});
  events.sort((a,b)=>(+b.date||0)-(+a.date||0));
  if(!events.length)dashboardEmpty(activity,'فعالیت ثبت‌شده‌ای برای نمایش نیست.');
  for(const event of events.slice(0,4))activity.append(el('div',{class:'vt-row'},[
    el('span',{class:'vt-row-title',text:event.label}),el('span',{class:'vt-muted',text:event.date?event.date.toLocaleDateString('fa-IR-u-ca-persian',{month:'short',day:'numeric'}):''})
  ]));
  activity.append(dashboardLink('مشاهده اعلان‌ها ←',()=>$('notificationsOpen').click()));
  const week=dashboardPanel('عملکرد هفتگی','reports','vt-week');
  const start=dayOffset(now,-((now.getDay()+1)%7));
  const completed=all.map(t=>stampDate(t.completedAt||t.completed_at)).filter(Boolean);
  const days=Array.from({length:7},(_,i)=>{
    const day=dayOffset(start,i),key=localISO(day);
    return {day,count:completed.filter(d=>localISO(d)===key).length};
  });
  const max=Math.max(...days.map(d=>d.count));
  if(!max)dashboardEmpty(week,'هنوز تکمیلی در این هفته ثبت نشده است.');
  else{
    const chart=el('div',{class:'vt-week-chart',role:'list','aria-label':'تعداد وظایف تکمیل‌شده در روزهای هفته'});
    for(const d of days){
      const bar=el('i');bar.style.setProperty('--pct',Math.max(2,d.count/max*90)+'%');
      chart.append(el('div',{class:'vt-week-day',role:'listitem','aria-label':d.day.toLocaleDateString('fa-IR',{weekday:'long'})+'، '+fa(d.count)},[
        bar,el('span',{text:d.day.toLocaleDateString('fa-IR',{weekday:'short'})})
      ]));
    }
    week.append(chart);
  }
  week.append(dashboardLink('مشاهده گزارش ←',()=>$('reportsOpen').click()));
  const focusPanel=window.ViraFocus?.dashboardCard();
  grid.append(todayPanel,progress,...(focusPanel?[focusPanel]:[]),projectPanel,activity,week);
  const focusedKey=target.contains(document.activeElement)?document.activeElement?.dataset.focusReturn:null;
  target.replaceChildren(title,stats,...(!remoteOK?[el('p',{class:'vt-error',role:'status',text:'برخی اطلاعات دریافت نشد. دوباره تلاش کنید.'}),dashboardLink('تلاش دوباره',scheduleDashboard)]:[]),grid);
  if(focusedKey)Array.from(target.querySelectorAll('[data-focus-return]')).find(el=>el.dataset.focusReturn===focusedKey)?.focus({preventScroll:true});
}
function resetDashboard(){
  ++dashboardRequest;
  $('dashboard').replaceChildren();
  updateNotificationBadge([]);
}
Object.assign(V2, {drawDashboard, resetDashboard, updateNotificationBadge});
})();
