// جست‌وجو، تقویم و گزارش هفتگی وظایف.
(function () {
'use strict';
const V2 = window.ViraV2;
const {button, call, currentView, dayOffset, localTime, node, panel, reset, select, showPersonal,
  stampDate, statusNames, taskDeadline} = V2;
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
    const open = task.personal ? () => {showPersonal();openId=task.id;render()} : () => V2.showProject(task.project);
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
  if(current!==currentView())return;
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
  if(current!==currentView())return;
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
  if(current!==currentView())return;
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
Object.assign(V2, {overview, searchTasks, taskCalendar});
})();
