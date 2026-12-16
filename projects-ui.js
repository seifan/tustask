(function () {
'use strict';
const node = (tag, text) => el(tag, {text: text || ''});
const panel = $('projectWorkspace');
const launch = $('projectsOpen');
const personal = $('personalOpen');
const notifications = $('notificationsOpen');
const roles = {admin: 'مدیر', member: 'عضو', viewer: 'فقط مشاهده'};
const workspaceNames = {project: 'پروژه‌ها', team: 'مدیریت تیم', workflow: 'گردش کار'};
const statusNames = Object.fromEntries(STAT.map(status => [status.k, status.l]));
const messages = {blocked: 'ابتدا وضعیت پیش‌نیازها را بررسی کنید', cycle: 'این وابستگی چرخه ایجاد می‌کند', forbidden: 'دسترسی ندارید', invalid_invite: 'دعوت‌نامه معتبر نیست', invalid_team:'تیم در دسترس نیست.', invalid_assignee:'فهرست اعضای تیم تغییر کرده است. اعضا را دوباره انتخاب کنید.',invalid_attachment:'پیوست باید نام معتبر داشته باشد و اندازهٔ آن بین ۱ بایت و ۲ مگابایت باشد.'};
const url = new URL(location.href);
if (url.searchParams.has('invite')) {
  url.hash = new URLSearchParams({invite: url.searchParams.get('invite')});
  url.searchParams.delete('invite');
  history.replaceState(null, '', url);
}
const linkToken = () => new URLSearchParams(location.hash.slice(1)).get('invite');

function button(text, action) {
  const control = node('button', text);
  control.className = 'alt';
  control.style.margin = '4px';
  control.onclick = async () => {
    control.disabled = true;
    try { await action(); }
    catch (error) { alert(error.message); }
    finally { control.disabled = false; }
  };
  return control;
}
function select(label, options) {
  return el('select', {'aria-label': label}, options.map(([value, name]) => el('option', {value, text: name})));
}
async function call(action, data) {
  const session = token;
  const result = await api('v2_' + action, data);
  if (token !== session || previewMode) throw Error('نشست کاربری تغییر کرد');
  if (result.j.error === 'invalid_invitee') throw Error('شناسهٔ دعوت را بررسی کنید: ' + result.j.username);
  if (!result.ok) throw Error(messages[result.j.error] || 'خطا در انجام عملیات');
  return result.j;
}
let view = 0;
let dashboardRequest=0, dashboardTimer=0;
const shellIcons={
  home:'<path d="m3 10 9-7 9 7v11h-7v-7h-4v7H3z"/>',
  tasks:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m7 12 3 3 7-7"/>',
  projects:'<path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v10H3z"/>',
  team:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/>',
  reports:'<path d="M4 20v-7h4v7m3 0V4h4v16m3 0v-11h4v11"/>',
  settings:'<circle cx="12" cy="12" r="4"/><path d="m9 3 1 3h4l1-3 3 2-1 3 2 3 3 1-1 4-3 1-2 2-1 3h-5l-1-3-3-2-3-1-1-4 3-1 2-3-1-3z"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 11h18"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  activity:'<path d="m13 2-9 12h7l-1 8 10-13h-7z"/>',
  more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
};
function shellIcon(name){
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
  icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
  icon.innerHTML=shellIcons[name]||'';return icon;
}
function shellButton(label,icon,action,cls=''){
  const b=el('button',{type:'button',class:cls,'aria-label':label,title:label});
  b.append(shellIcon(icon),el('span',{class:'vt-label',text:label}));
  b.onclick=action;return b;
}
let shellNav, currentShellRoute='dashboard';
function activateShell(route){
  if(route)currentShellRoute=route;
  for(const item of shellNav?.querySelectorAll('[data-vt-route]')||[]){
    if(item.dataset.vtRoute===currentShellRoute)item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  }
}
function initShell(){
  const app=$('app');
  const side=el('aside',{class:'vt-sidebar','aria-label':'ناوبری اصلی'});
  const brand=el('div',{class:'vt-brand'},[
    el('img',{class:'vt-brand-full',src:'icons/viratask-logo.png',alt:'ViraTask'}),
    el('img',{class:'vt-brand-mark',src:'icons/icon-192.png',alt:'ViraTask'})
  ]);
  shellNav=el('nav',{class:'vt-nav','aria-label':'بخش‌های اصلی'});
  const extras=el('nav',{class:'vt-extra','aria-label':'ابزارهای دیگر'});
  const routes=[
    ['dashboard','داشبورد','home','dashboardBack'],['tasks','وظایف من','tasks','personalOpen'],
    ['projects','پروژه‌ها','projects','projectsOpen'],['teams','مدیریت تیم','team','teamOpen'],
    ['reports','گزارشات','reports','reportsOpen'],['settings','تنظیمات','settings','accountOpen']
  ];
  for(const [route,label,icon,target] of routes){
    const b=shellButton(label,icon,()=>$(target).click());
    b.dataset.vtRoute=route;shellNav.append(b);
  }
  const extraRoutes=[['تقویم','calendar','taskCalendar'],['گردش کار','activity','workflowOpen'],['ارجاع‌های من','tasks','assignedOpen']];
  for(const [label,icon,target] of extraRoutes)extras.append(shellButton(label,icon,()=>$(target).click()));
  const quick=shellButton('ایجاد سریع','plus',()=>{$('personalOpen').click();$('fab').click()},'vt-quick');
  quick.setAttribute('aria-label','ایجاد وظیفه شخصی');
  const collapse=shellButton('جمع‌کردن نوار','more',()=>{
    const collapsed=document.body.classList.toggle('vt-collapsed');
    collapse.setAttribute('aria-expanded',String(!collapsed));
    collapse.querySelector('.vt-label').textContent=collapsed?'بازکردن نوار':'جمع‌کردن نوار';
  },'vt-collapse');
  collapse.setAttribute('aria-expanded','true');
  side.append(brand,shellNav,extras,quick,collapse);
  const header=el('header',{class:'vt-header'});
  const search=shellButton('جست‌وجوی وظایف…','search',()=>$('taskSearch').click(),'vt-search');
  const mobileBrand=el('div',{class:'vt-mobile-brand'},[el('img',{src:'icons/viratask-logo.png',alt:'ViraTask'})]);
  const actions=el('div',{class:'vt-header-actions'});
  const more=el('details',{class:'vt-more'});
  const summary=el('summary',{'aria-label':'ابزارهای بیشتر'},[shellIcon('more')]);
  const menu=el('div',{class:'vt-more-menu'});
  menu.append(shellButton('جست‌وجوی وظایف','search',()=>{$('taskSearch').click();more.open=false}));
  for(const [label,icon,target] of extraRoutes)menu.append(shellButton(label,icon,()=>{$(target).click();more.open=false}));
  $('bOut').append(el('span',{text:'خروج'}));
  menu.append($('bOut'));more.append(summary,menu);
  actions.append($('supportDashboard'),$('notificationsOpen'),more);
  const account=$('accountOpen');account.append($('who'));
  header.append(search,mobileBrand,actions,account);
  app.prepend(side,header);
  const dashboard=$('dashboard');
  const oldNav=dashboard.querySelector('.dashboard-grid');
  oldNav.hidden=true;app.append(oldNav);
  dashboard.classList.add('vt-dash');
  dashboard.replaceChildren();
  activateShell('dashboard');
}
function routeForTitle(title){
  return ({'مدیریت تیم':'teams','پروژه‌ها':'projects','وظایف من':'tasks','گزارش‌ها':'reports',
    'گزارش هفتگی':'reports','تنظیمات':'settings','حساب کاربری':'settings','گردش کار':'workflow','ارجاع‌های من':'assigned','تقویم وظایف':'calendar'})[title];
}
function scheduleDashboard(){
  if(!$('dashboard')||$('dashboard').hidden||$('app').hidden)return;
  clearTimeout(dashboardTimer);
  dashboardTimer=setTimeout(()=>void drawDashboard(),100);
}
window.ViraDashboardRefresh=scheduleDashboard;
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
function stampDate(value){
  if(!value)return null;
  const s=String(value),d=new Date(s.includes('T')?s:s.replace(' ','T')+(s.length>10?'Z':''));
  return Number.isFinite(+d)?d:null;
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
  const todayList=dueToday.slice().sort((a,b)=>Number(a.status==='done')-Number(b.status==='done')).slice(0,3);
  if(!todayList.length)dashboardEmpty(todayPanel,remoteOK?'برای امروز وظیفه‌ای ثبت نشده است.':'دریافت همه اطلاعات ممکن نشد.');
  for(const t of todayList){
    const check=el('input',{type:'checkbox','aria-label':'تکمیل '+t.title});check.checked=t.status==='done';
    check.onchange=async()=>{
      check.disabled=true;
      try{
        if(t.personal){const original=tasks.find(x=>x.id===t.id);if(original)setStatus(original,check.checked?'done':'todo')}
        else await call('status',{task_id:t.id,status:check.checked?'done':'todo'});
        scheduleDashboard();refreshAssigned();
      }catch(error){check.checked=!check.checked;alert(error.message)}
      finally{check.disabled=false}
    };
    const open=()=>{
      if(t.personal){showPersonal();openId=t.id;render();return}
      const p=projects.find(x=>x.id==t.project_id);
      if(p)void showProject(p).catch(error=>alert(error.message));
    };
    const priority=t.priority||(Number(t.pri)===2?'urgent':Number(t.pri)===1?'important':'normal');
    const row=el('div',{class:'vt-row'},[check,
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
      el('div',{class:'vt-row-title'},[el('button',{type:'button',text:p.title,onclick:()=>void showProject(p).catch(error=>alert(error.message))})]),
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
function workspace(open) {
  $('dashboard').hidden = open;
  $('workspaceHeader').hidden = !open;
}
function restoreAssignments() {
  $('personalWorkspace').append($('assignedTasks'));
}
function showDashboard() {
  ++view;
  restoreAssignments();
  workspace(false);
  panel.hidden = true;
  $('personalWorkspace').hidden = true;
  $('fab').hidden = true;
  activateShell('dashboard');
  scheduleDashboard();
}
function reset(title) {
  workspace(true);
  restoreAssignments();
  $('personalWorkspace').hidden = true;
  $('fab').hidden = true;
  panel.hidden = false;
  panel.classList.add('vt-workspace');
  delete panel.dataset.projectView;
  panel.replaceChildren(node('h2', title));
  const route=routeForTitle(title);if(route)activateShell(route);
  return ++view;
}
function showPersonal() {
  ++view;
  restoreAssignments();
  workspace(true);
  panel.hidden = true;
  $('personalWorkspace').hidden = false;
  $('fab').hidden = $('app').hidden;
  activateShell('tasks');
}
function openAssignments() {
  filter = '';
  assignedFilter = true;
  reset('ارجاع‌های من');
  panel.append($('assignedTasks'));
  render();
  return refreshAssigned();
}
function openWorkspace(title, action) {
  return () => {
    if (token && !previewMode) return action().catch(error => alert(error.message));
    reset(title);
    panel.append(node('p', 'برای دسترسی به این بخش وارد حساب کاربری شوید.'), button('ورود', () => logout(false)));
  };
}
const taskDeadline = task => task.due_at || task.reminderAt || task.occurrenceAt || '';
const localTime = value => value ? new Date(value.replace(' ', 'T')).getTime() : NaN;
function dayOffset(date,days) {
  return new Date(date.getFullYear(),date.getMonth(),date.getDate()+days);
}
async function taskIndex(withMembers = false) {
  const personal = tasks.map(task => ({...task, owners:[], personal:true}));
  if (!token || previewMode) return {items:personal, projects:[], members:new Map()};
  const {projects} = await call('projects');
  const members = new Map();
  const unavailable=[];
  const readable=projects.filter(project=>project.kind!=='team'&&['admin','member','viewer'].includes(project.role));
  const groups = await Promise.all(readable.map(async project => {
    const [tasksResult, membersResult] = await Promise.allSettled([
      call('tasks',{project_id:project.id}),
      withMembers ? call('members',{project_id:project.id}) : Promise.resolve(null)
    ]);
    if(tasksResult.status!=='fulfilled'){unavailable.push(project.title);return []}
    if(membersResult.status!=='fulfilled')unavailable.push(project.title);
    const data=tasksResult.value, directory=membersResult.status==='fulfilled'?membersResult.value:null;
    for (const member of directory?.members || []) members.set(String(member.user_id),member.username || 'کاربر '+fa(member.user_id));
    const owners = new Map();
    for (const assignment of data.assignments) {
      if (!owners.has(assignment.task_id)) owners.set(assignment.task_id,[]);
      owners.get(assignment.task_id).push(String(assignment.user_id));
    }
    // Assigned tasks are already part of the readable project task lists.
    return data.tasks.map(task => ({...task,project,owners:owners.get(task.id)||[]}));
  }));
  return {items:personal.concat(groups.flat()),projects:readable,members,unavailable};
}
function indexWarning(unavailable){
  return unavailable?.length?el('p',{class:'vt-error',role:'status',text:'دریافت اطلاعات برخی پروژه‌ها ممکن نشد. نتایج ممکن است ناقص باشند.'}):null;
}
function taskResults(target,items) {
  target.replaceChildren();
  if (!items.length) target.append(node('p','وظیفه‌ای پیدا نشد.'));
  for (const task of items) {
    const open = task.personal ? () => {showPersonal();openId=task.id;render()} : () => showProject(task.project);
    const due = task.due_at||'';
    const reminder = task.reminderAt||'';
    const row = node('article');
    row.className='card workspace-result';
    row.append(button(task.title,open),node('p',[
      task.project?.title,statusNames[task.status],due?'مهلت · '+jalaliLabel(due.slice(0,10)):reminder?'یادآوری · '+jalaliLabel(reminder.slice(0,10)):''
    ].filter(Boolean).join(' · ')));
    if (task.description) row.append(node('p',task.description));
    target.append(row);
  }
}
async function searchTasks() {
  const current=reset('جست‌وجوی وظایف');
  const query=el('input',{type:'search',placeholder:'عنوان یا توضیحات','aria-label':'جست‌وجوی وظایف'});
  const results=el('div',{'aria-live':'polite'},[node('p','در حال دریافت وظایف…')]);
  panel.append(query,results);
  query.focus();
  const {items,projects,members,unavailable}=await taskIndex(true);
  if(current!==view)return;
  const warning=indexWarning(unavailable);if(warning)results.before(warning);
  const status=select('وضعیت',[['','همهٔ وضعیت‌ها'],...Object.entries(statusNames)]);
  const assignee=select('مسئول',[['','همهٔ مسئولان'],['personal','وظایف شخصی'],...members]);
  const project=select('پروژه',[['','همهٔ فضاها'],...projects.map(item=>[item.id,item.title])]);
  const due=select('مهلت',[['','همهٔ مهلت‌ها'],['today','امروز'],['overdue','عقب‌افتاده'],['dated','دارای مهلت'],['none','بدون مهلت']]);
  const controls=[status,assignee,project,due];
  results.before(el('details',{},[node('summary','فیلترها'),...controls.map(control=>el('label',{},[
    document.createTextNode(control.getAttribute('aria-label')+' '),control
  ]))]));
  function draw(){
    const term=key(query.value);
    taskResults(results,items.filter(task=>{
      const deadline=task.due_at||'';
      const matchDate=!due.value||
        due.value==='today'&&deadline.slice(0,10)===localISO(new Date())||
        due.value==='overdue'&&task.status!=='done'&&localTime(deadline)<Date.now()||
        due.value==='dated'&&deadline||due.value==='none'&&!deadline;
      return (!term||key(task.title||'').includes(term)||key(task.description||'').includes(term))&&
        (!status.value||task.status===status.value)&&(!project.value||String(task.project?.id)===project.value)&&
        (!assignee.value||(assignee.value==='personal'?task.personal:task.owners.includes(assignee.value)))&&matchDate;
    }));
  }
  query.addEventListener('input',draw);
  controls.forEach(control=>control.addEventListener('change',draw));
  draw();
}
async function taskCalendar() {
  const current=reset('تقویم وظایف');
  const calendar=el('section',{class:'calendar'},[node('p','در حال دریافت وظایف…')]);
  const list=el('section',{'aria-live':'polite'});
  panel.append(calendar,list);
  const {items,unavailable}=await taskIndex();
  if(current!==view)return;
  const warning=indexWarning(unavailable);if(warning)calendar.before(warning);
  let selected=localISO(new Date()),month=jalaliMonthStart(new Date());
  function draw(){
    const parts=jalaliParts(month),days=new Map();
    for(const task of items){
      const date=taskDeadline(task).slice(0,10);
      if(!days.has(date))days.set(date,[]);
      days.get(date).push(task);
    }
    const previous=el('button',{text:'‹','aria-label':'ماه قبل',onclick:()=>changeMonth(-1)});
    const next=el('button',{text:'›','aria-label':'ماه بعد',onclick:()=>changeMonth(35)});
    const grid=el('div',{class:'cal-grid'},['ش','ی','د','س','چ','پ','ج'].map(day=>node('span',day)));
    for(let i=0;i<(month.getDay()+1)%7;i++)grid.append(node('span'));
    for(let offset=0;offset<32;offset++){
      const date=dayOffset(month,offset),p=jalaliParts(date),iso=localISO(date);
      if(p.month!==parts.month)break;
      const label=jalaliLabel(iso)+' · '+fa(days.get(iso)?.length||0)+' وظیفه';
      grid.append(el('button',{text:fa(p.day),class:iso===selected?'selected':'','aria-pressed':String(iso===selected),
        'aria-label':label,onclick:()=>{selected=iso;draw();gridFocus(label)}}));
    }
    function gridFocus(label){[...calendar.querySelectorAll('button')].find(item=>item.getAttribute('aria-label')===label)?.focus()}
    function changeMonth(offset){month=jalaliMonthStart(dayOffset(month,offset));selected=localISO(month);draw();gridFocus(offset<0?'ماه قبل':'ماه بعد')}
    calendar.replaceChildren(el('div',{class:'cal-head'},[previous,node('strong',month.toLocaleDateString('fa-IR-u-ca-persian',{year:'numeric',month:'long'})),next]),grid);
    list.replaceChildren(node('h3',jalaliLabel(selected)));
    const results=node('div');
    list.append(results);
    taskResults(results,days.get(selected)||[]);
  }
  draw();
}
async function overview() {
  const current=reset('گزارش‌ها');
  const {items,unavailable}=await taskIndex();
  if(current!==view)return;
  const warning=indexWarning(unavailable);if(warning)panel.append(warning);
  const now=new Date(),start=dayOffset(now,-((now.getDay()+1)%7)),next=dayOffset(start,7),end=dayOffset(next,7);
  const completed=items.filter(task=>{
    const stamp=task.completedAt||(task.completed_at ? task.completed_at.replace(' ','T')+'Z' : '');
    const timestamp=+new Date(stamp);
    return task.status==='done'&&timestamp>=+start&&timestamp<+next;
  }).length;
  const overdue=items.filter(task=>task.status!=='done'&&localTime(task.due_at)<+now).length;
  const upcoming=items.filter(task=>{
    const timestamp=localTime(task.due_at);
    return task.status!=='done'&&timestamp>=+next&&timestamp<+end;
  }).length;
  panel.append(node('p','نمای کلی عملکرد وظایف در هفتهٔ جاری'));
  panel.append(workspaceStats([['تکمیل‌شده این هفته',completed],['عقب‌افتاده',overdue],['موعد هفتهٔ آینده',upcoming]]));
  const days=Array.from({length:7},(_,i)=>{
    const day=dayOffset(start,i), key=localISO(day);
    const count=items.filter(task=>{
      if(task.status!=='done')return false;
      const stamp=stampDate(task.completedAt||(task.completed_at?task.completed_at.replace(' ','T')+'Z':''));
      return stamp&&localISO(stamp)===key;
    }).length;
    return {day,count};
  });
  const max=Math.max(1,...days.map(d=>d.count));
  const chart=el('div',{class:'vt-week-chart',role:'list','aria-label':'تکمیل وظایف در روزهای هفته'});
  for(const d of days){
    const bar=el('i');bar.style.setProperty('--pct',Math.max(2,d.count/max*90)+'%');
    chart.append(el('div',{class:'vt-week-day',role:'listitem','aria-label':d.day.toLocaleDateString('fa-IR',{weekday:'long'})+'، '+fa(d.count)},[
      bar,el('span',{text:d.day.toLocaleDateString('fa-IR',{weekday:'short'})})
    ]));
  }
  panel.append(el('section',{class:'workspace-section'},[node('h3','عملکرد هفتگی'),chart]));
}
function workspaceStats(values){
  return el('div',{class:'workspace-stats'},values.map(([label,value])=>
    el('div',{class:'workspace-stat'},[node('strong',fa(value)),node('span',label)])
  ));
}
const teamPermissions = ['مدیریت اعضا','تغییر نقش','ایجاد پروژه','ویرایش پروژه','بایگانی پروژه','ارجاع وظایف','ویرایش وظایف دیگران','تکمیل وظایف','ثبت نظر','افزودن پیوست','مشاهده'];
async function teamManagement() {
  const current=reset('مدیریت تیم');
  const {projects}=await call('projects');
  if(current!==view)return;
  const teams=projects.filter(p=>p.kind==='team');
  const actions=el('div',{class:'project-actions'});
  actions.append(button('ایجاد تیم',async()=>{
    const title=prompt('نام تیم');
    if(!title?.trim())return;
    const {id}=await call('create_project',{title,kind:'team'});
    await teamPage({id,title},'overview');
  }),button('کاربران',async()=>{
    const {users,workspace_role,accounts,activity}=await call('team_users');
    reset('کاربران');
    panel.append(button('بازگشت',teamManagement),node('p','نقش فضای کاری: '+workspace_role));
    const search=el('input',{'aria-label':'جست‌وجوی کاربران',placeholder:'جست‌وجو'});
    const list=node('div');
    const teamFilter=select('فیلتر تیم',[['','همه تیم‌ها'],...teams.map(t=>[String(t.id),t.title])]);
    const statusFilter=select('وضعیت',[['','همه وضعیت‌ها'],['1','فعال'],['0','تعلیق']]);
    const draw=()=>list.replaceChildren(...users.filter(x=>(x.username||String(x.user_id)).toLowerCase().includes(search.value.toLowerCase())&&(!teamFilter.value||String(x.team_id)===teamFilter.value)&&(!statusFilter.value||String(x.active)===statusFilter.value)).map(x=>node('p',(x.username||x.user_id)+' · '+x.role_name+' · تیم '+x.team_id+(Number(x.active)?'':' · تعلیق'))));
    search.oninput=teamFilter.onchange=statusFilter.onchange=draw;panel.append(search,teamFilter,statusFilter,list);draw();
    if(workspace_role==='Owner')for(const account of accounts.filter(a=>a.role_name!=='Owner')){
      const choice=select('نقش فضای کاری',[['User','User'],['Admin','Admin']]);choice.value=account.role_name;
      panel.append(node('p',account.username||account.user_id),choice,button('ثبت نقش',async()=>{await call('team_workspace_role',{user_id:account.user_id,role:choice.value});}));
    }
    if(activity.length){panel.append(node('h3','تاریخچه فضای کاری'));for(const a of activity)panel.append(node('p',a.created_at+' · '+a.actor_id+' · '+a.action+' · '+a.entity_id));}
  }),button('نقش‌ها و دسترسی‌ها',()=>teamRolesHome(teams)),button('تاریخچه فعالیت‌ها',()=>teamRolesHome(teams,true)));
  panel.append(actions);
  panel.append(node('h3','تیم‌ها'));
  if(!teams.length)panel.append(node('p','تیمی ثبت نشده است.'));
  const list=el('div',{class:'workspace-list'});
  for(const team of teams){
    const item=button(team.title+(Number(team.team_archived)?' · بایگانی‌شده':''),()=>teamPage(team,'overview'));
    item.prepend(projectIcon(['people','code','design','briefcase','star'].includes(team.team_icon)?team.team_icon:'people'));
    if(/^#[0-9a-f]{6}$/i.test(team.team_color||''))item.style.borderColor=team.team_color;
    list.append(item);
  }
  panel.append(list);
}
async function teamRolesHome(teams,log=false) {
  reset(log?'تاریخچه فعالیت‌ها':'نقش‌ها و دسترسی‌ها');
  panel.append(button('بازگشت',teamManagement));
  for(const team of teams)panel.append(button(team.title,()=>teamPage(team,log?'activity':'roles')));
}
async function teamPage(team,section) {
  const current=reset(team.title);
  const data=await call('team_detail',{team_id:team.id});
  if(current!==view)return;
  const id=team.id, go=s=>teamPage(team,s);
  const navigation=el('div',{class:'project-actions workspace-tabs'});
  navigation.append(button('بازگشت به مدیریت تیم',teamManagement));
  for(const [key,label] of [['overview','نمای کلی'],['members','اعضا'],['projects','پروژه‌ها'],['settings','تنظیمات'],['roles','نقش‌ها'],['activity','تاریخچه']]){
    const tab=button(label,()=>go(key));
    tab.setAttribute('aria-current',key===section?'page':'false');
    navigation.append(tab);
  }
  panel.append(navigation);
  if(section==='overview'){
    const manager=data.members.find(member=>String(member.user_id)===String(data.team.manager_id));
    panel.append(
      workspaceStats([['اعضا',data.members.length],['پروژه‌ها',data.projects.length]]),
      el('section',{class:'workspace-section'},[node('h3','نمای کلی تیم'),
        node('p','مدیر: '+(manager?.username||fa(data.team.manager_id))),
        node('p',Number(data.team.archived)?'بایگانی‌شده':'فعال')])
    );
  }
  if(section==='members'){
    const role=select('نقش',data.roles.filter(r=>r.role_name!=='Team Manager').map(r=>[r.role_name,r.role_name]));
    if(Number(data.permissions)&1)panel.append(role,button('افزودن عضو',async()=>{
      const username=prompt('شناسه کاربری');
      if(username){await call('team_member',{team_id:id,username,role:role.value});await go(section);}
    }));
    for(const m of data.members){
      panel.append(node('p',(m.username||m.user_id)+' · '+m.role_name+(Number(m.active)?'':' · تعلیق')));
      if(Number(m.user_id)===Number(data.team.manager_id))continue;
      const change=async(role,active)=>{await call('team_member',{team_id:id,user_id:m.user_id,role,active});await go(section);};
      if(Number(data.permissions)&2)panel.append(button('تغییر نقش',()=>change(role.value,true)));
      if(Number(data.permissions)&1)panel.append(button(Number(m.active)?'تعلیق':'فعال‌سازی',()=>change(m.role_name,!Number(m.active))),button('حذف عضو',()=>change('remove',false)));
      if(Number(data.team.manager_id)===Number(data.current_user_id))panel.append(button('انتقال مدیریت',async()=>{if(confirm('مدیریت تیم منتقل شود؟')){await call('team_transfer',{team_id:id,user_id:m.user_id});await go(section);}}));
    }
  }
  if(section==='projects'){
    for(const p of data.projects){
      panel.append(node('p',p.title));
      if(p.can_unlink)panel.append(button('قطع ارتباط',async()=>{await call('team_link',{team_id:id,project_id:p.id,remove:true});await go(section);}));
    }
    if(Number(data.permissions)&4)panel.append(button('ارجاع پروژه',async()=>{const p=prompt('شناسه پروژه');if(p){await call('team_link',{team_id:id,project_id:Number(p)});await go(section);}}));
    if(Number(data.permissions)&4)panel.append(button('ایجاد پروژه برای تیم',async()=>{
      const title=prompt('نام پروژه');if(title?.trim()){await call('team_create_project',{team_id:id,title});await go(section);}
    }));
  }
  if(section==='settings'){
    if(Number(data.team.manager_id)===Number(data.current_user_id))panel.append(button('ویرایش تنظیمات',async()=>{
      const title=prompt('نام تیم',team.title);if(!title)return;
      const description=prompt('توضیحات',data.team.description||'')??data.team.description??'';
      const color=prompt('رنگ',data.team.color)??data.team.color;
      const icon=prompt('آیکون (people, code, design, briefcase, star)',data.team.icon)??data.team.icon;
      await call('team_update',{team_id:id,title,description,color,icon,archived:Number(data.team.archived)});await go(section);
    }),button(Number(data.team.archived)?'بازگردانی تیم':'بایگانی تیم',async()=>{
      await call('team_update',{team_id:id,title:team.title,description:data.team.description||'',color:data.team.color,icon:data.team.icon,archived:!Number(data.team.archived)});await teamManagement();
    }));
  }
  if(section==='roles'){
    for(const r of data.roles)panel.append(node('p',r.role_name+' · '+teamPermissions.filter((_,i)=>Number(r.permissions)&(1<<i)).join('، ')));
    const checks=teamPermissions.map((label,i)=>{const input=el('input',{type:'checkbox'});panel.append(el('label',{},[input,node('span',label)]));return input;});
    if(Number(data.permissions)&2)panel.append(button('ثبت نقش سفارشی',async()=>{const role_name=prompt('نام نقش');if(role_name){await call('team_role',{team_id:id,role_name,permissions:checks.reduce((n,c,i)=>n+(c.checked?(1<<i):0),0)});await go(section);}}));
  }
  if(section==='activity')for(const a of data.activity)panel.append(node('p',a.created_at+' · '+a.actor_id+' · '+a.action+' · '+a.entity_id));
}
async function home(kind = 'project') {
  if(kind==='team')return teamManagement();
  if (kind === 'project') return projectHome();
  const current = reset(workspaceNames[kind]);
  panel.append(button('دعوت‌نامه‌ها', invites));
  const {projects} = await call('projects');
  if (current !== view) return;
  const newLabel = {project:'پروژهٔ جدید',team:'فضای کار تیمی جدید',workflow:'فرایند جدید'}[kind];
  panel.append(button(newLabel, async () => {
    const title = prompt('عنوان');
    if (!title?.trim()) return;
    const {id} = await call('create_project', {title, kind});
    await showProject({id, title, kind, role:'admin'});
  }), button('شناسهٔ کاربری برای دعوت', async () => {
    const username = prompt('شناسهٔ انگلیسی، ۳ تا ۳۲ حرف، عدد یا زیرخط');
    if (username?.trim()) await call('profile', {username});
  }));
  const visible = projects.filter(project => project.kind === kind);
  if (!visible.length) panel.append(node('p', 'هنوز موردی در این بخش ثبت نشده است.'));
  for (const project of visible) panel.append(node('hr'), button(project.title + ' · ' + roles[project.role], () => showProject(project)));
}
function projectButton(text, action, primary = false) {
  const control = button(text, action);
  control.className = primary ? 'add' : 'ghost';
  control.type = 'button';
  return control;
}
const projectPriorities = {normal:'عادی',important:'مهم',urgent:'ضروری'};
function priorityDot(priority){
  const label='اولویت '+projectPriorities[priority];
  return el('span',{class:'project-stage-priority','data-priority':priority,role:'img','aria-label':label,title:label});
}
const projectIcons = {
  code:'<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18"/>',
  design:'<path d="m4 20 4-1L21 6l-3-3L5 16Z"/>',
  briefcase:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 13h18"/>',
  star:'<path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z"/>',
  edit:'<path d="m14 5 5 5M4 20l5-1L21 7l-4-4L5 15Z"/>',
  comment:'<path d="M4 4h16v13H9l-5 4Z"/><path d="M8 9h8m-8 4h5"/>',
  category:'<path d="M3 4h8l10 10-7 7L4 11Z"/><circle cx="8" cy="8" r="1"/>',
  priority:'<path d="M5 22V3h14l-3 5 3 5H5"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v2"/>',
  trash:'<path d="M3 6h18M8 6V3h8v3m3 0-1 15H6L5 6m5 4v7m4-7v7"/>'
};
function projectIconButton(icon,label,action){
  const control=projectButton('',action);
  control.classList.add('project-icon-button');
  control.setAttribute('aria-label',label);
  control.title=label;
  control.append(projectIcon(icon));
  return control;
}
function projectIcon(icon){
  const shell=el('span',{class:'project-icon','aria-hidden':'true'});
  shell.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+projectIcons[icon]+'</svg>';
  return shell;
}
const projectDateLabel = iso => new Intl.DateTimeFormat('fa-IR-u-ca-persian',{dateStyle:'long'}).format(parseLocalDate(iso.slice(0,10)));
function projectField(label, control, icon) {
  return el('label',{},[icon?el('span',{class:'project-icon-label'},[projectIcon(icon),node('span',label)]):node('span',label),control]);
}
function projectDue(initial = '', label = 'مهلت', icon = false, change, visibleLabel = false) {
  let value = initial?.slice(0,10) || '';
  let month = value ? parseLocalDate(value) : new Date();
  const summary = node('summary','');
  const field = el('details',{class:'project-date'},[summary]);
  const feedback=el('span',{class:'msg',role:'status'});
  let saving=false;
  async function choose(date) {
    if(saving)return;
    if(change&&date!==value){
      saving=true;field.setAttribute('aria-busy','true');feedback.textContent='در حال ذخیره…';
      try{await change(date)}
      catch(error){feedback.textContent=error.message;return}
      finally{saving=false;field.removeAttribute('aria-busy')}
      feedback.textContent='';
    }
    value = date;
    field.open = false;
    draw();
    summary.focus({preventScroll:true});
  }
  function draw() {
    const date= value ? projectDateLabel(value) : '';
    if(icon){
      summary.className='project-date-icon';
      summary.setAttribute('aria-label',date ? label + ' · ' + date : label);
      summary.title=label;
      summary.replaceChildren(projectIcon('calendar'));
      if(visibleLabel)summary.prepend(node('span',label));
      if(date)summary.append(node('span',date));
    }else summary.textContent = label + ' · ' + (date || 'انتخاب تاریخ');
    const calendar = jalaliCalendar(month,value,next=>{
      const direction=next<month?'ماه قبل':'ماه بعد';
      month=next;
      draw();
      field.querySelector('[aria-label="'+direction+'"]').focus({preventScroll:true});
    },choose);
    field.replaceChildren(summary,calendar);
    if(value)field.append(projectButton('پاک کردن تاریخ',()=>choose('')));
    if(change)field.append(feedback);
  }
  draw();
  return {field, value:()=>value};
}
function projectOptions(prefix = '', icon = false) {
  const due = projectDue('', 'مهلت انجام کل پروژه', icon, null, true);
  const category = el('input',{type:'text',maxlength:'100'});
  const priority = select('اولویت' + prefix,Object.entries(projectPriorities));
  return {
    fields:[projectField('دسته‌بندی' + prefix,category,'category'),projectField('اولویت' + prefix,priority,'priority')],
    due,
    values:()=>({category:category.value.trim(),priority:priority.value,due_date:due.value()})
  };
}
function projectStage(label, options, initialTitle = '', editable = false) {
  const title = el('input',{type:'text',maxlength:'190',required:'',value:initialTitle});
  const due = projectDue('', 'مهلت مرحله',true);
  let priority='normal';
  const selected = new Set();
  const owners = el('div',{class:'project-chips',role:'group','aria-label':'ارجاع به ' + label});
  const item = el('fieldset',{class:'project-stage'},[node('legend',initialTitle||label)]);
  if(editable)item.append(projectField('عنوان مرحله',title));
  item.append(el('div',{class:'project-stage-controls'},[owners,due.field]));
  const priorities=el('div',{class:'project-actions project-stage-priority-picker',role:'group','aria-label':'اولویت مرحله'});
  for(const [value,name] of Object.entries(projectPriorities)){
    const option=projectButton('',()=>{
      priority=value;
      for(const chip of priorities.children)chip.setAttribute('aria-pressed',String(chip===option));
      item.dispatchEvent(new Event('project-stage-change'));
    });
    option.dataset.priority=value;
    option.setAttribute('aria-label',name);
    option.title=name;
    option.setAttribute('aria-pressed',String(priority===value));
    option.append(el('span',{class:'project-stage-priority','data-priority':value,'aria-hidden':'true'}));
    priorities.append(option);
  }
  item.append(priorities);
  function refreshOwners() {
    const choices = options();
    const offered = new Set(choices.map(([id])=>id));
    for (const id of selected) if (!offered.has(id)) selected.delete(id);
    owners.replaceChildren(...choices.map(([id,name])=>projectChip(name,selected.has(id),chip=>{
      if(selected.has(id))selected.delete(id);else selected.add(id);
      chip.setAttribute('aria-pressed',String(selected.has(id)));
      item.dispatchEvent(new Event('project-stage-change'));
    })));
    if(!choices.length)owners.append(node('p','عضوی برای ارجاع در دسترس نیست.'));
    item.dispatchEvent(new Event('project-stage-change'));
  }
  refreshOwners();
  return {item,title,refreshOwners,values:()=>({title:title.value.trim(),due_date:due.value(),priority}),selected};
}
function projectChip(name, pressed, action) {
  const chip=el('button',{class:'ghost project-chip',type:'button',text:name,'aria-pressed':String(pressed)});
  chip.onclick=()=>action(chip);
  return chip;
}
function projectDialog(title, label, fields, submit) {
  const dialog = el('dialog',{class:'project-sheet','aria-label':title});
  const status = el('p',{class:'msg',role:'status'});
  const save = el('button',{class:'add',type:'submit',text:label});
  const form = el('form',{},[
    el('header',{},[node('h2',title),el('button',{class:'ghost',type:'button',text:'×','aria-label':'بستن',onclick:()=>{if(!save.disabled)dialog.close()}})]),
    el('div',{class:'project-sheet-body'},[...fields,status]),
    ...(label?[el('footer',{},[save])]:[])
  ]);
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(save.disabled)return;
    save.disabled=true;
    status.textContent='';
    try { await submit(); dialog.close(); }
    catch(error) { status.textContent=error.message; status.scrollIntoView({block:'nearest'}); }
    finally { save.disabled=false; }
  });
  dialog.addEventListener('cancel',event=>{if(save.disabled)event.preventDefault()});
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  dialog.append(form);
  document.body.append(dialog);
  dialog.showModal();
}
function stageElapsed(clock){
  const minutes=Math.max(0,Math.floor((Date.now()/1000-Number(clock.dataset.stageStart))/60));
  const [amount,unit,label]=minutes>=1440?[Math.floor(minutes/1440),'d','روز']:
    minutes>=60?[Math.floor(minutes/60),'h','ساعت']:[minutes,'m','دقیقه'];
  clock.textContent=amount+unit;
  clock.title=fa(amount)+' '+label;
  clock.setAttribute('aria-label',clock.title);
}
setInterval(()=>panel.querySelectorAll('[data-stage-start]').forEach(stageElapsed),30000);
async function openStageComments(project, task) {
  const current=view;
  const scope={project_id:project.id,task_id:task.id};
  const {comments}=await call('stage_comments',scope);
  if(current!==view)return;
  const list=el('div',{class:'project-stage-comments'},comments.length?comments.map(item=>
    el('article',{},[node('strong',item.username),el('p',{class:'project-description',text:item.body})])
  ):[node('p','هنوز کامنتی ثبت نشده است.')]);
  const note=descriptionInput();
  const writable=project.permissions===undefined?project.role!=='viewer':Boolean(Number(project.permissions)&256)&&!project.archived;
  projectDialog('کامنت‌های مرحلهٔ '+task.title,writable?'ثبت کامنت':null,writable?[list,projectField('کامنت',note)]:[list],async()=>{
    if(!note.value.trim()){note.focus();throw Error('متن کامنت را وارد کنید.')}
    await call('stage_comment',{...scope,body:note.value.trim()});
  });
}
function encodeProjectFile(file){
  if(!file.size||file.size>2097152)throw Error(messages.invalid_attachment);
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve({name:file.name,data:String(reader.result).split(',',2)[1]});
    reader.onerror=()=>reject(Error('خواندن فایل انجام نشد.'));
    reader.readAsDataURL(file);
  });
}
async function downloadProjectFile(project_id){
  const file=await call('project_attachment',{project_id});
  const bytes=Uint8Array.from(atob(file.data),character=>character.charCodeAt(0));
  const href=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
  const anchor=el('a',{href,download:file.name});
  document.body.append(anchor);
  anchor.click();anchor.remove();
  setTimeout(()=>URL.revokeObjectURL(href),1000);
}
function projectDelete(project){
  const control=projectButton('',()=>projectDialog('حذف پروژه','حذف پروژه',[
    node('p','پروژهٔ «'+project.title+'» و مراحل آن حذف شوند؟')
  ],async()=>{
    await call('delete_project',{project_id:project.id});
    void projectHome().catch(error=>alert(error.message));
  }));
  control.classList.add('project-delete');
  control.title='حذف پروژه';
  control.setAttribute('aria-label','حذف پروژهٔ '+project.title);
  control.append(projectIcon('trash'));
  return control;
}
function newProject(current, teams) {
  const title = el('input',{type:'text',maxlength:'190',required:'',autofocus:''});
  const metadata = projectOptions(' پروژه',true);
  const selected = new Set();
  const people = new Map();
  const rosters = new Map();
  const openedTeams = new Set();
  let activeTeam = null;
  const stages = [];
  let nextStage = 1;
  const draft = el('div',{class:'project-stage-list'});
  const teamChips = el('div',{class:'project-chips',role:'group','aria-label':'تیم‌ها'});
  const memberChips = el('div',{class:'project-chips',role:'group','aria-label':'اعضا'});
  const rosterStatus = el('p',{class:'msg',role:'status'});
  const assignment = el('fieldset',{class:'project-stage'},[el('legend',{class:'project-icon-label'},[projectIcon('people'),node('span','ارجاع به')]),teamChips,memberChips,rosterStatus]);
  const description=descriptionInput();
  const attachment=el('input',{type:'file','aria-describedby':'projectFileLimit'});
  attachment.hidden=true;
  const filename=el('span',{role:'status'});
  const attach=projectButton('پیوست',()=>attachment.click());
  attachment.addEventListener('change',()=>{filename.textContent=attachment.files[0]?.name||''});

  function drawMembers() {
    const ids=rosters.get(activeTeam)||[];
    memberChips.hidden=activeTeam===null;
    memberChips.replaceChildren(...ids.map(id=>projectChip(people.get(id).name,selected.has(id),chip=>{
      if(selected.has(id))selected.delete(id);else selected.add(id);
      chip.setAttribute('aria-pressed',String(selected.has(id)));
      syncTeams();
      stages.forEach(stage=>stage.refreshOwners());
    })));
  }
  function syncTeams() {
    for(const chip of teamChips.querySelectorAll('[data-team]')){
      const ids=rosters.get(Number(chip.dataset.team));
      const count=ids.filter(id=>selected.has(id)).length;
      chip.setAttribute('aria-pressed',count===ids.length?'true':count?'mixed':'false');
      chip.setAttribute('aria-expanded',String(Number(chip.dataset.team)===activeTeam));
    }
  }
  function drawTeams() {
    const chips=teams.filter(team=>rosters.get(Number(team.id))?.length).map(team=>{
      const id=Number(team.id);
      const chip=projectChip(team.title,false,()=>{
        const members=rosters.get(id);
        if(activeTeam!==id){
          activeTeam=id;
          if(!openedTeams.has(id)&&!members.some(member=>selected.has(member)))members.forEach(member=>selected.add(member));
          openedTeams.add(id);
        }else{
          const clear=members.every(member=>selected.has(member));
          members.forEach(member=>clear?selected.delete(member):selected.add(member));
        }
        drawMembers();
        syncTeams();
        stages.forEach(stage=>stage.refreshOwners());
      });
      chip.dataset.team=String(id);
      return chip;
    });
    teamChips.replaceChildren(...chips);
    syncTeams();drawMembers();
  }
  async function loadTeams() {
    rosterStatus.textContent=teams.length?'در حال دریافت اعضای تیم‌ها…':'تیمی با عضو قابل ارجاع در «کارهای تیمی» ندارید.';
    const responses=await Promise.allSettled(teams.map(async team=>({team,...await call('members',{project_id:team.id})})));
    for(const result of responses){
      if(result.status!=='fulfilled')continue;
      const {team,members}=result.value;
      const ids=[];
      for(const member of members){
        if(!['admin','member'].includes(member.role)||Number(member.user_id)===Number(team.current_user_id))continue;
        const id=String(member.user_id);
        if(!people.has(id))people.set(id,{name:member.username||'کاربر '+fa(id),team:Number(team.id)});
        ids.push(id);
      }
      rosters.set(Number(team.id),ids);
    }
    drawTeams();
    rosterStatus.textContent=responses.some(result=>result.status==='rejected')?'اعضای بعضی تیم‌ها بارگیری نشدند.':
      people.size?'اعضای انتخاب‌شده دعوت‌نامهٔ پروژه می‌گیرند.':'عضوی برای ارجاع در تیم‌های شما پیدا نشد.';
  }
  const add=stageEntry(stageTitle=>{
    if(stages.length>=50)return false;
    const stage=projectStage('مرحلهٔ '+fa(nextStage++),()=>[[':self','خودم'],...[...selected].map(id=>[id,people.get(id).name])],stageTitle);
    stages.push(stage);
    const summary=node('summary','');
    const row=el('details',{class:'project-draft-stage',open:''},[summary,stage.item]);
    function updateSummary(){
      const {due_date,priority}=stage.values();
      const names=[...stage.selected].map(id=>id===':self'?'خودم':people.get(id)?.name).filter(Boolean);
      summary.replaceChildren(el('span',{class:'project-draft-summary'},[
        node('strong',stageTitle),priorityDot(priority),
        node('span',names.join('، ')||'بدون مسئول'),
        node('span',due_date?projectDateLabel(due_date):'بدون مهلت')
      ]));
    }
    stage.item.addEventListener('project-stage-change',updateSummary);
    row.addEventListener('toggle',updateSummary);
    const remove=projectButton('حذف مرحله',()=>{
      stages.splice(stages.indexOf(stage),1);row.remove();add.querySelector('input').focus();
    });
    remove.classList.add('project-stage-remove');
    const create=projectButton('ایجاد',()=>{updateSummary();row.open=false;summary.focus({preventScroll:true})},true);
    stage.item.append(el('div',{class:'project-actions'},[create,remove]));updateSummary();draft.append(row);
  },190);
  projectDialog('پروژهٔ جدید','ایجاد پروژه',[
    projectField('نام پروژه',title),...metadata.fields,metadata.due.field,assignment,
    node('h3','مراحل پروژه'),draft,add,projectField('توضیحات',description),
    el('div',{class:'project-actions'},[attach,filename,attachment]),el('small',{id:'projectFileLimit',text:'حداکثر ۲ مگابایت'})
  ],async()=>{
    if(!title.value.trim()){title.focus();throw Error('نام پروژه را وارد کنید.')}
    if(selected.size>100)throw Error('حداکثر ۱۰۰ نفر را برای یک پروژه انتخاب کنید.');
    const groups=new Map();
    for(const id of selected){
      const team=people.get(id).team;
      if(!groups.has(team))groups.set(team,[]);
      groups.get(team).push(id);
    }
    if(add.querySelector('input').value.trim())throw Error('برای ثبت عنوان مرحله، «افزودن» را بزنید یا آن را پاک کنید.');
    const file=attachment.files[0];
    const payload={title:title.value.trim(),kind:'project',...metadata.values(),description:description.value.trim(),
      attachment:file?await encodeProjectFile(file):null,
      team_members:[...groups].map(([team_id,member_ids])=>({team_id,member_ids})),
      stages:stages.map(stage=>({...stage.values(),assign_self:stage.selected.has(':self'),
        team_assignee_ids:[...stage.selected].filter(id=>id!==':self')}))
    };
    if(payload.stages.some(stage=>!stage.title))throw Error('عنوان همهٔ مراحل را وارد کنید.');
    const {id}=await call('create_project',payload);
    if(current===view)void showProject({id,title:payload.title,kind:'project',role:'admin',due_at:payload.due_date,category:payload.category,priority:payload.priority,
      description:payload.description,attachment_name:file?.name}).catch(error=>alert(error.message));
  });
  void loadTeams();
}
async function projectHome() {
  const current = reset(workspaceNames.project);
  panel.dataset.projectView = 'list';
  let teams=[];
  const create = projectButton('پروژهٔ جدید',()=>newProject(current,teams),true);
  create.disabled=true;
  const list = el('div', {class:'project-list','aria-busy':'true'}, [el('p', {role:'status',text:'در حال بارگیری پروژه‌ها…'})]);
  panel.append(create, list);
  try {
    const {projects} = await call('projects');
    if (current !== view) return;
    teams=projects.filter(item=>item.kind==='team'&&['admin','member'].includes(item.role));
    create.disabled=false;
    const visible = projects.filter(project => project.kind === 'project');
    const cards = visible.map(project => {
      const card = projectButton('', () => showProject(project));
      card.classList.add('project-card');
      const priority=project.priority||'normal';
      const date=project.due_at?projectDateLabel(project.due_at):'';
      card.dataset.priority=priority;
      card.title='اولویت '+projectPriorities[priority];
      card.setAttribute('aria-label',[project.title,date,card.title].filter(Boolean).join('، '));
      const details=el('span',{class:'workspace-card-details'},[node('strong',project.title)]);
      const meta=[project.category,date].filter(Boolean).join(' · ');
      if(meta)details.append(node('small',meta));
      card.append(el('span',{class:'workspace-icon','aria-hidden':'true'},[shellIcon('projects')]),details,priorityDot(priority));
      return card;
    });
    list.replaceChildren(...(cards.length ? cards : [node('p','هنوز پروژه‌ای ندارید.')]));
  } catch (error) {
    if (current !== view) return;
    list.replaceChildren(el('p', {role:'status',text:error.message}), projectButton('تلاش دوباره', projectHome));
  } finally { list.removeAttribute('aria-busy'); }
}
function statusControl(task, refresh) {
  const control = select('وضعیت وظیفه', Object.entries(statusNames));
  control.value = task.status;
  const row = node('div');
  row.append(control, button('ثبت وضعیت', async () => {
    await call('status', {task_id: task.id, status: control.value});
    await refresh();
  }));
  if (Number(task.blocked)) {
    control.disabled = true;
    row.lastChild.disabled = true;
    row.prepend(node('p', 'در انتظار تکمیل پیش‌نیازها'));
  }
  return row;
}
async function showProject(project) {
  if(project.kind==='project')activateShell('projects');
  const current = reset(project.title);
  const isProject = project.kind === 'project';
  if (isProject) panel.dataset.projectView = 'detail';
  const project_id = project.id;
  let admin = project.role === 'admin';
  const [{tasks, dependencies, assignments, pending_assignments = [], declined_assignments = []}, {members}] = await Promise.all([
    call('tasks', {project_id}), call('members', {project_id})
  ]);
  const access=isProject?await call('project_access',{project_id}):null;
  if (current !== view) return;
  if(isProject){
    project={...project,permissions:access.permissions,archived:access.archived};
    admin=admin&&!access.archived;
  }
  const canEdit=isProject&&!access.archived&&Boolean(Number(access.permissions)&64);
  const canAssign=isProject&&!access.archived&&Boolean(Number(access.permissions)&32);
  const refresh = () => Promise.all([showProject(project), refreshAssigned()]);
  const name = member => member.username || 'کاربر ' + member.user_id;
  const assignees = members.filter(member => member.role !== 'viewer');
  function ownerControl(selected = []) {
    const control = el('fieldset', {}, [node('legend', 'مسئولان')]);
    for (const member of assignees) {
      const input = el('input', {type: 'checkbox', value: member.user_id});
      input.checked = selected.includes(member.user_id);
      control.append(el('label', {}, [input, document.createTextNode(name(member))]));
    }
    return control;
  }
  const selectedIds = control => Array.from(control.querySelectorAll('input:checked'), input => input.value);
  const dateInput = (label, current) => el('input', {type:'date','aria-label': label,value:current?.slice(0,10) || ''});
  const navigation = isProject ? el('div', {class:'project-actions'}) : panel;
  if (isProject) panel.append(navigation);
  const actionButton = isProject ? projectButton : button;
  navigation.append(actionButton('بازگشت به ' + workspaceNames[project.kind], () => home(project.kind)));
  if(isProject&&admin)navigation.append(projectButton('اعضا و دسترسی',()=>manage(project,members,name)));
  if(!isProject&&project.due_at)panel.append(node('p','مهلت: '+fa(project.due_at.slice(0,10))));
  if(isProject&&project.attachment_name)panel.append(projectButton('دریافت پیوست · '+project.attachment_name,()=>downloadProjectFile(project_id)));
  if(isProject&&access.archived)panel.append(node('p','پروژه بایگانی شده است.'));
  if(isProject&&(Number(access.permissions)&16))navigation.append(projectButton(access.archived?'بازگردانی پروژه':'بایگانی پروژه',async()=>{
    if(confirm(access.archived?'پروژه بازگردانی شود؟':'پروژه بایگانی شود؟')){
      await call('project_archive',{project_id,archived:!access.archived});await showProject(project);
    }
  }));
  if(isProject&&!access.archived&&!admin&&(Number(access.permissions)&8)){
    const description=descriptionInput(project.description);
    panel.append(el('details',{class:'project-settings'},[node('summary','تنظیمات پروژه'),
      projectField('توضیحات پروژه',description),projectButton('ذخیرهٔ توضیحات',async()=>{
        await call('project_description',{project_id,description:description.value.trim()});
        await showProject({...project,description:description.value.trim()});
      })]));
  }
  if(isProject&&!access.archived&&!project.attachment_name&&(Number(access.permissions)&512)){
    const file=el('input',{type:'file','aria-label':'پیوست پروژه'});
    file.hidden=true;
    const filename=el('span',{class:'vt-muted','aria-live':'polite',text:'فایلی انتخاب نشده است'});
    const choose=projectButton('انتخاب پیوست',()=>file.click());
    const upload=projectButton('افزودن پیوست',async()=>{
      if(!file.files[0])return;
      const attachment=await encodeProjectFile(file.files[0]);
      await call('project_upload',{project_id,attachment});
      await showProject({...project,attachment_name:attachment.name});
    });
    upload.disabled=true;
    file.onchange=()=>{filename.textContent=file.files[0]?.name||'فایلی انتخاب نشده است';upload.disabled=!file.files[0]};
    panel.append(el('div',{class:'project-actions'},[file,choose,filename,upload]));
  }
  if(canEdit&&!admin)navigation.append(projectButton('مرحلهٔ جدید',()=>{
    const title=el('input',{type:'text','aria-label':'عنوان مرحله',maxlength:'190'});
    const description=descriptionInput();
    projectDialog('مرحلهٔ جدید','ثبت',[projectField('عنوان',title),projectField('توضیحات',description)],async()=>{
      if(!title.value.trim())throw Error('عنوان مرحله را وارد کنید.');
      await call('create_task',{project_id,title:title.value.trim(),description:description.value.trim()});await refresh();
    });
  },true));
  if (admin) {
    const due = isProject ? projectDue(project.due_at,'مهلت پروژه',true,async date=>{
      await call('schedule',{project_id,due_date:date});
      project.due_at=date;
    }) : dateInput('مهلت فضای کاری', project.due_at);
    if(!isProject)navigation.append(actionButton('دعوت و دسترسی اعضا', () => manage(project, members, name)));
    const saveDue = actionButton('ثبت مهلت', async () => {
      const date = isProject ? due.value() : due.value;
      await call('schedule', {project_id,due_date:date});
      await showProject({...project,due_at:date});
    });
    if (isProject) {
      const description=descriptionInput(project.description);
      const settings=el('details',{},[node('summary','تنظیمات پروژه'),
        projectField('توضیحات پروژه',description),projectButton('ذخیرهٔ توضیحات',async()=>{
          const value=description.value.trim();
          await call('project_description',{project_id,description:value});
          await showProject({...project,description:value});
        })]);
      panel.append(el('section',{class:'project-create project-settings'},[settings,due.field]));
    }
    else panel.append(due,saveDue);
    if(isProject)navigation.append(projectButton('مرحلهٔ جدید',()=>{
      let stage;
      const draft=el('div',{});
      const entry=stageEntry(stageTitle=>{
        stage=projectStage('مرحلهٔ جدید',()=>assignees.map(member=>[String(member.user_id),name(member)]),stageTitle,true);
        draft.replaceChildren(stage.item);
        entry.hidden=true;
        stage.title.focus({preventScroll:true});
      },190);
      const note=descriptionInput();
      projectDialog('مرحلهٔ جدید','ثبت مرحله',[entry,draft,projectField('توضیحات',note)],async()=>{
        if(!stage||entry.querySelector('input').value.trim())throw Error('عنوان مرحله را وارد کنید و «افزودن» را بزنید.');
        const values=stage.values();
        if(!values.title){stage.title.focus();throw Error('عنوان مرحله را وارد کنید.')}
        await call('create_task',{project_id,...values,assignee_ids:[...stage.selected],description:note.value.trim()});
        if(current===view) void refresh().catch(error=>alert(error.message));
      });
    },true));
    else {
      const title=el('input',{placeholder:'عنوان وظیفه','aria-label':'عنوان وظیفه',maxlength:'190'});
      const note=descriptionInput();
      panel.append(el('details',{class:'panel'},[
        node('summary',project.kind==='workflow'?'مرحلهٔ جدید':'وظیفهٔ جدید'),title,note,
        button('ثبت',async()=>{
          if(!title.value.trim()){title.focus();return}
          await call('create_task',{project_id,title:title.value.trim(),description:note.value.trim()});
          await refresh();
        })
      ]));
    }
  }
  const completed = tasks.filter(task => task.status === 'done').length;
  const percentage = tasks.length ? Math.round(completed / tasks.length * 100) : 0;
  const progress = node('p', 'پیشرفت پروژه: ' + fa(percentage) + '٪ · ' + fa(completed) + ' از ' + fa(tasks.length));
  const stageList=el('section',{class:'project-stage-table','aria-label':'مراحل پروژه'});
  if (isProject) {
    const meter = el('progress',{value:percentage,max:100,'aria-label':'پیشرفت پروژه'});
    const ring=el('div',{class:'project-overview-ring','aria-hidden':'true'},[node('strong',fa(percentage)+'٪')]);
    ring.style.setProperty('--pct',percentage+'%');
    const details=el('div',{class:'project-overview-details'},[
      node('h3','نمای کلی پروژه'),node('p',access.archived?'بایگانی‌شده':'فعال'),
      ...(project.category?[node('p','دسته‌بندی · '+project.category)]:[]),
      ...(project.due_at?[node('p','مهلت · '+projectDateLabel(project.due_at))]:[])
    ]);
    panel.querySelector('h2').after(el('div',{class:'project-progress project-overview'},[ring,details,progress,meter]));
    stageList.append(node('h3','مراحل پروژه'));
    if(!tasks.length)stageList.append(node('p','هنوز مرحله‌ای برای این پروژه ثبت نشده است.'));
    else stageList.append(el('div',{class:'project-stage-columns project-stage-head'},['عنوان مرحله','مسئول','اولویت','پذیرش و زمان','ویرایش و کامنت'].map(text=>node('strong',text))));
    panel.append(stageList);
  } else panel.append(progress);
  for (const task of tasks) {
    const row = node('section');
    if (isProject) row.className = 'project-task';
    const task_id = task.id;
    const assigned = assignments.filter(item => item.task_id === task_id).map(item => item.user_id);
    const owners = members.filter(item => assigned.includes(item.user_id)).map(name);
    if (!isProject) row.append(node('hr'));
    const identity=isProject?node('div'):row;
    identity.append(node(isProject ? 'h4' : 'h3',task.title));
    if(!isProject)identity.append(node('p',statusNames[task.status]+' · '+(owners.join('، ')||'بدون مسئول')));
    if(!isProject&&task.due_at)identity.append(node('p','مهلت: '+fa(task.due_at.slice(0,10))));
    const actions=el('div',{class:'project-actions'});
    if (isProject) {
      if(task.status!=='done'&&window.ViraFocus)
        actions.append(window.ViraFocus.taskButton({kind:'project',id:task.id,projectId:project_id,title:task.title}));
      const priority=task.priority||'normal';
      const statuses=el('div',{class:'project-stage-statuses'});
      const pending=pending_assignments.filter(item=>item.task_id===task_id);
      const assigneeNames=[...new Set([...owners,...pending.map(item=>item.username)])];
      const assignees=el('div',{class:'project-stage-assignees',role:'group','aria-label':'مسئول'},[node('span',assigneeNames.join('، ')||'—')]);
      function badge(label,state,person,accepted){
        const description=label+(person?' · '+person:'');
        const status=el('span',{class:'project-stage-badge','data-state':state,role:'img','aria-label':description,title:description});
        const item=el('div',{class:'project-stage-status-item'},[status]);
        statuses.append(item);
        if(accepted){
          const clock=el('span',{dir:'ltr','data-stage-start':accepted});
          stageElapsed(clock);item.append(clock);
        }
      }
      for(const entry of assignments.filter(item=>item.task_id===task_id)){
        const member=members.find(person=>person.user_id===entry.user_id);
        badge('پذیرفته شده','accepted',member?name(member):'کاربر '+fa(entry.user_id),entry.accepted_at);
      }
      for(const item of pending)badge('در انتظار','pending',item.username);
      const shown=new Set();
      for(const item of declined_assignments.filter(item=>item.task_id===task_id)){
        if(assigned.includes(item.user_id)||pending.some(entry=>entry.user_id===item.user_id)||shown.has(item.user_id))continue;
        shown.add(item.user_id);badge('رد شده','declined',item.username);
      }
      if(!statuses.childElementCount)badge('بدون ارجاع','unassigned');
      actions.append(projectIconButton('comment','کامنت',()=>openStageComments(project,task)));
      if(task.due_at)actions.append(el('details',{class:'project-stage-deadline'},[
        el('summary',{'aria-label':'نمایش مهلت مرحله',title:'مهلت مرحله'},[projectIcon('calendar')]),
        el('span',{class:'project-stage-deadline-box',text:projectDateLabel(task.due_at)})
      ]));
      row.append(el('div',{class:'project-stage-columns'},[identity,assignees,priorityDot(priority),statuses,actions]));
    }
    if (task.description) identity.append(node('p',task.description));
    const edit = isProject && canEdit ? el('div',{class:'project-edit',hidden:''}) : row;
    if (isProject&&canEdit) {
      const toggle=projectIconButton('edit','ویرایش',()=>{edit.hidden=!edit.hidden;toggle.setAttribute('aria-expanded',String(!edit.hidden))});
      toggle.setAttribute('aria-expanded','false');actions.prepend(toggle);
      const title=el('input',{type:'text',value:task.title,maxlength:'190'});
      const note=descriptionInput(task.description);
      const priority=select('اولویت',Object.entries(projectPriorities));priority.value=task.priority||'normal';
      const due=projectDue(task.due_at,'مهلت مرحله',true);
      const owner=canAssign?ownerControl(assigned):null;
      edit.append(projectField('عنوان',title),projectField('اولویت',priority),projectField('توضیحات',note),due.field,...(owner?[owner]:[]),projectButton('ذخیرهٔ تغییرات',async()=>{
        await call('stage_edit',{project_id,task_id,title:title.value.trim(),description:note.value.trim(),priority:priority.value,due_date:due.value(),...(owner?{assignee_ids:selectedIds(owner)}:{})});
        await refresh();
      },true),statusControl(task,refresh));
    } else if(isProject&&canAssign) {
      const owner=ownerControl(assigned);
      actions.prepend(projectIconButton('people','تغییر مسئولان',()=>projectDialog('مسئولان مرحله','ثبت',[owner],async()=>{
        await call('assign',{project_id,task_id,assignee_ids:selectedIds(owner)});await refresh();
      })));
    } else if (admin) {
      const note=descriptionInput(task.description);
      edit.append(el('details',{class:'panel'},[node('summary','ویرایش توضیحات'),note,button('ذخیرهٔ توضیحات',async()=>{
        await call('task_note',{project_id,task_id,description:note.value.trim()});
        await refresh();
      })]));
      const owner = ownerControl(assigned);
      const due = isProject ? projectDue(task.due_at,'مهلت مرحله',true) : dateInput('مهلت وظیفه', task.due_at);
      edit.append(owner, button('ثبت مسئولان', async () => {
        await call('assign', {project_id, task_id, assignee_ids: selectedIds(owner)});
        await refresh();
      }), isProject ? due.field : due, button('ثبت مهلت وظیفه', async () => {
        await call('schedule', {project_id, task_id, due_date:isProject ? due.value() : due.value});
        await refresh();
      }), statusControl(task, refresh));
    }
    const before = dependencies.filter(edge => edge.task_id === task_id);
    for (const edge of before) {
      const prerequisite = tasks.find(candidate => candidate.id === edge.prerequisite_id);
      row.append(node('p', 'پیش‌نیاز: ' + prerequisite.title + ' · ' + statusNames[prerequisite.status]));
      if (admin) edit.append(button('حذف پیش‌نیاز ' + prerequisite.title, async () => {
        await call('remove_dependency', {project_id, ...edge});
        await refresh();
      }));
    }
    const options = tasks.filter(candidate => candidate.id !== task_id && !before.some(edge => edge.prerequisite_id === candidate.id));
    if (admin && options.length) {
      const prerequisite = select('وظیفهٔ پیش‌نیاز', options.map(option => [option.id, option.title]));
      edit.append(prerequisite, button('افزودن پیش‌نیاز', async () => {
        await call('dependency', {project_id, task_id, prerequisite_id: prerequisite.value});
        await refresh();
      }));
    }
    if (edit !== row) row.append(edit);
    (isProject?stageList:panel).append(row);
  }
  if(isProject&&project.description)panel.append(el('section',{class:'project-progress'},[node('h3','توضیحات'),el('p',{class:'project-description',text:project.description})]));
  if(isProject&&admin)panel.append(el('div',{class:'project-actions project-footer'},[projectDelete(project)]));
}
async function manage(project, members, name) {
  const current = reset('دعوت و دسترسی اعضا');
  if (project.kind === 'project') panel.dataset.projectView = 'members';
  const project_id = project.id;
  const {invitations} = await call('project_invitations', {project_id});
  if (current !== view) return;
  const role = select('سطح دسترسی دعوت', [['member', roles.member], ['viewer', roles.viewer]]);
  const refresh = async () => manage(project, (await call('members', {project_id})).members, name);
  panel.append(button('بازگشت به پروژه', () => showProject(project)), role, button('دعوت با شناسه', async () => {
    const username = prompt('شناسهٔ کاربر');
    if (username?.trim()) { await call('invite', {project_id, username, role: role.value}); await refresh(); }
  }), button('ساخت لینک دعوت یک‌بارمصرف', async () => {
    const result = await call('invite', {project_id, role: role.value});
    const link = new URL(location.href);
    link.hash = new URLSearchParams({invite: result.invite_token});
    prompt('لینک دعوت، معتبر تا ۷ روز', link.href);
    await refresh();
  }));
  for (const member of members) {
    panel.append(node('p', name(member) + ' · ' + roles[member.role]));
    if(member.inherited)continue;
    if (member.role === 'admin') continue;
    const nextRole = member.role === 'viewer' ? 'member' : 'viewer';
    const change = async role => {
      await call('member_access', {project_id, user_id: member.user_id, role});
      await refresh();
    };
    panel.append(button('تغییر به ' + roles[nextRole], () => change(nextRole)), button('حذف دسترسی', () => {
      if (confirm('دسترسی ' + name(member) + ' و ارجاع‌های او حذف شود؟')) return change('remove');
    }));
  }
  panel.append(node('h3', 'دعوت‌نامه‌های فعال'));
  for (const invite of invitations) {
    panel.append(node('p', (invite.username || 'لینک دعوت') + ' · ' + roles[invite.role]), button('لغو دعوت', async () => {
      await call('revoke', {project_id, invitation_id: invite.id});
      await refresh();
    }));
  }
}
async function invites() {
  const current = reset('دعوت‌نامه‌ها');
  if (linkToken()) panel.append(button('پذیرش لینک دعوت', async () => {
    const {kind} = await call('accept', {invite_token: linkToken()});
    const clean = new URL(location.href);
    clean.hash = '';
    history.replaceState(null, '', clean);
    await home(kind);
  }));
  const {invitations} = await call('invitations');
  if (current !== view) return;
  if (!invitations.length && !linkToken()) panel.append(node('p', 'دعوت‌نامه‌ای ندارید.'));
  for (const invite of invitations) {
    panel.append(node('p', invite.title + ' · ' + roles[invite.role]), button('پذیرش', async () => {
      const {kind} = await call('accept', {invitation_id: invite.id});
      await home(kind);
    }), button('رد دعوت', async () => {
      await call('reject', {invitation_id: invite.id});
      await invites();
    }));
  }
}
let assignedRequest = 0;
async function refreshAssigned() {
  const request = ++assignedRequest;
  const eligible = Boolean(token && !previewMode && !$('app').hidden);
  const list = $('assignedList');
  if (!eligible) {
    list.replaceChildren();
    assignedFilter = false;
    assignedCount = 0;
    $('assignedTasks').hidden = true;
    return;
  }
  try {
    const {tasks} = await call('my_tasks');
    if (request !== assignedRequest) return;
    assignedCount = tasks.length;
    render();
    list.replaceChildren();
    if (!tasks.length) list.append(node('p', 'وظیفهٔ ارجاعی ندارید.'));
    for (const task of tasks) {
      const row = node('article');
      row.className = 'card';
      row.append(node('strong', task.title), node('p', task.project_title + ' · ' + statusNames[task.status]), statusControl(task, refreshAssigned));
      list.append(row);
    }
  } catch {
    if (request === assignedRequest) list.replaceChildren(node('p', 'دریافت وظایف ارجاعی ممکن نشد.'), button('تلاش دوباره', refreshAssigned));
  }
}
launch.onclick = openWorkspace('پروژه‌ها', () => linkToken() ? invites() : home());
async function showNotifications() {
  const current = reset('اعلان‌ها');
  const result = await call('notifications');
  if (current !== view) return;
  updateNotificationBadge(result.notifications);
  const labels = {
    project_invite: 'دعوت‌نامهٔ جدید پروژه',
    task_assigned: 'وظیفهٔ جدید به شما ارجاع شد',
    task_ready: 'پیش‌نیازها تکمیل شدند و وظیفه آمادهٔ شروع است'
  };
  if (!result.notifications.length) panel.append(node('p', 'اعلانی ندارید.'));
  for (const notification of result.notifications) {
    const row = node('article');
    row.className = 'card';
    row.append(node('strong', labels[notification.kind] || 'اعلان پروژه'));
    row.append(button(notification.kind === 'project_invite' ? 'دعوت‌نامه‌ها' : 'وظایف ارجاعی', async () => {
      if (!notification.read_at) await call('read_notification', {id: notification.id});
      if (notification.kind === 'project_invite') return invites();
      return openAssignments();
    }));
    panel.append(row);
  }
}
function sessionChanged() {
  ++dashboardRequest;
  $('dashboard').replaceChildren();
  updateNotificationBadge([]);
  showDashboard();
  refreshAssigned();
  if (linkToken() && token && !previewMode) launch.click();
}
personal.onclick = () => {
  assignedFilter = false;
  showPersonal();
  render();
};
$('dashboardBack').onclick = showDashboard;
$('accountOpen').onclick = () => {
  reset('تنظیمات');
  panel.append(node('p','مدیریت حساب کاربری و ظاهر برنامه'));
  const profile=el('section',{class:'workspace-section'},[
    node('h3','حساب کاربری'),node('p',email||'پیش‌نمایش')
  ]);
  const theme = select('پوسته', [['','پیش‌فرض دستگاه'],['dark','تاریک'],['light','روشن']]);
  theme.value = document.documentElement.dataset.theme || '';
  theme.onchange = () => {
    if (theme.value) document.documentElement.dataset.theme = theme.value;
    else delete document.documentElement.dataset.theme;
    lset('viratask-theme', theme.value);
  };
  const appearance=el('section',{class:'workspace-section'},[
    node('h3','ظاهر و نمایش'),el('label',{},[node('span','پوسته'),theme])
  ]);
  const session=el('section',{class:'workspace-section'},[
    node('h3','نشست کاربری'),button('خروج از حساب',()=>$('bOut').click())
  ]);
  panel.append(profile,appearance,session);
};
const savedTheme = lget('viratask-theme');
if (savedTheme === 'dark' || savedTheme === 'light') document.documentElement.dataset.theme = savedTheme;
$('assignedOpen').onclick = openWorkspace('ارجاع‌های من', openAssignments);
$('teamOpen').onclick = openWorkspace('مدیریت تیم', teamManagement);
$('workflowOpen').onclick = openWorkspace('گردش کار', () => home('workflow'));
$('reportsOpen').onclick = () => overview().catch(error=>alert(error.message));
$('taskSearch').onclick = () => searchTasks().catch(error=>alert(error.message));
$('taskCalendar').onclick = () => taskCalendar().catch(error=>alert(error.message));
notifications.onclick = openWorkspace('اعلان‌ها', showNotifications);
document.addEventListener('viratask-session', sessionChanged);
window.addEventListener('online', refreshAssigned);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshAssigned(); });
initShell();
sessionChanged();
})();
