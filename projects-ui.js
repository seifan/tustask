(function () {
'use strict';
const node = (tag, text) => el(tag, {text: text || ''});
const panel = $('projectWorkspace');
const launch = $('projectsOpen');
const personal = $('personalOpen');
const notifications = $('notificationsOpen');
const roles = {admin: 'مدیر', member: 'عضو', viewer: 'فقط مشاهده'};
const workspaceNames = {project: 'پروژه‌ها', team: 'کارهای تیمی', workflow: 'گردش کار'};
const statusNames = Object.fromEntries(STAT.map(status => [status.k, status.l]));
const messages = {blocked: 'ابتدا وضعیت پیش‌نیازها را بررسی کنید', cycle: 'این وابستگی چرخه ایجاد می‌کند', forbidden: 'دسترسی ندارید', invalid_invite: 'دعوت‌نامه معتبر نیست'};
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
  if (!result.ok) throw Error(messages[result.j.error] || 'خطا در انجام عملیات');
  return result.j;
}
let view = 0;
function workspace(open) {
  $('dashboard').hidden = open;
  $('workspaceHeader').hidden = !open;
  $('st').hidden = !open;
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
}
function reset(title) {
  workspace(true);
  restoreAssignments();
  $('personalWorkspace').hidden = true;
  $('fab').hidden = true;
  panel.hidden = false;
  panel.replaceChildren(node('h2', title));
  return ++view;
}
function showPersonal() {
  ++view;
  restoreAssignments();
  workspace(true);
  panel.hidden = true;
  $('personalWorkspace').hidden = false;
  $('fab').hidden = $('app').hidden;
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
  const groups = await Promise.all(projects.map(async project => {
    const [data, directory] = await Promise.all([
      call('tasks',{project_id:project.id}),
      withMembers ? call('members',{project_id:project.id}) : null
    ]);
    for (const member of directory?.members || []) members.set(String(member.user_id),member.username || 'کاربر '+fa(member.user_id));
    const owners = new Map();
    for (const assignment of data.assignments) {
      if (!owners.has(assignment.task_id)) owners.set(assignment.task_id,[]);
      owners.get(assignment.task_id).push(String(assignment.user_id));
    }
    // Assigned tasks are already part of the readable project task lists.
    return data.tasks.map(task => ({...task,project,owners:owners.get(task.id)||[]}));
  }));
  return {items:personal.concat(groups.flat()),projects,members};
}
function taskResults(target,items) {
  target.replaceChildren();
  if (!items.length) target.append(node('p','وظیفه‌ای پیدا نشد.'));
  for (const task of items) {
    const open = task.personal ? () => {showPersonal();openId=task.id;render()} : () => showProject(task.project);
    const due = taskDeadline(task);
    const row = node('article');
    row.className='card';
    row.append(button(task.title,open),node('p',[
      task.project?.title,statusNames[task.status],due&&jalaliLabel(due.slice(0,10))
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
  const {items,projects,members}=await taskIndex(true);
  if(current!==view)return;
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
      const deadline=taskDeadline(task);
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
  const {items}=await taskIndex();
  if(current!==view)return;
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
  const current=reset('گزارش هفتگی');
  const {items}=await taskIndex();
  if(current!==view)return;
  const now=new Date(),start=dayOffset(now,-((now.getDay()+1)%7)),next=dayOffset(start,7),end=dayOffset(next,7);
  const completed=items.filter(task=>{
    const stamp=task.completedAt||(task.completed_at ? task.completed_at.replace(' ','T')+'Z' : '');
    const timestamp=+new Date(stamp);
    return task.status==='done'&&timestamp>=+start&&timestamp<+next;
  }).length;
  const overdue=items.filter(task=>task.status!=='done'&&localTime(taskDeadline(task))<+now).length;
  const upcoming=items.filter(task=>{
    const timestamp=localTime(taskDeadline(task));
    return task.status!=='done'&&timestamp>=+next&&timestamp<+end;
  }).length;
  panel.append(node('p','تکمیل‌شده در این هفته: '+fa(completed)),node('p','عقب‌افتاده: '+fa(overdue)),node('p','موعد هفتهٔ آینده: '+fa(upcoming)));
}
async function home(kind = 'project') {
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
  const current = reset(project.title);
  const project_id = project.id;
  const admin = project.role === 'admin';
  const [{tasks, dependencies, assignments}, {members}] = await Promise.all([
    call('tasks', {project_id}), call('members', {project_id})
  ]);
  if (current !== view) return;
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
  panel.append(button('بازگشت به ' + workspaceNames[project.kind], () => home(project.kind)));
  if (project.due_at) panel.append(node('p', 'مهلت: ' + fa(project.due_at.slice(0,10))));
  if (admin) {
    const due = dateInput('مهلت فضای کاری', project.due_at);
    panel.append(button('دعوت و دسترسی اعضا', () => manage(project, members, name)), due, button('ثبت مهلت', async () => {
      await call('schedule', {project_id,due_date:due.value});
      await showProject({...project,due_at:due.value});
    }));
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
  const completed = tasks.filter(task => task.status === 'done').length;
  const percentage = tasks.length ? Math.round(completed / tasks.length * 100) : 0;
  panel.append(node('p', 'پیشرفت پروژه: ' + fa(percentage) + '٪ · ' + fa(completed) + ' از ' + fa(tasks.length)));
  for (const task of tasks) {
    const row = node('section');
    const task_id = task.id;
    const assigned = assignments.filter(item => item.task_id === task_id).map(item => item.user_id);
    const owners = members.filter(item => assigned.includes(item.user_id)).map(name);
    row.append(node('hr'), node('h3', task.title), node('p', statusNames[task.status] + ' · ' + (owners.join('، ') || 'بدون مسئول')));
    if (task.due_at) row.append(node('p', 'مهلت: ' + fa(task.due_at.slice(0,10))));
    if (task.description) row.append(node('p',task.description));
    if (admin) {
      const note=descriptionInput(task.description);
      row.append(el('details',{class:'panel'},[node('summary','ویرایش توضیحات'),note,button('ذخیرهٔ توضیحات',async()=>{
        await call('task_note',{project_id,task_id,description:note.value.trim()});
        await refresh();
      })]));
      const owner = ownerControl(assigned);
      const due = dateInput('مهلت وظیفه', task.due_at);
      row.append(owner, button('ثبت مسئولان', async () => {
        await call('assign', {project_id, task_id, assignee_ids: selectedIds(owner)});
        await refresh();
      }), due, button('ثبت مهلت وظیفه', async () => {
        await call('schedule', {project_id, task_id, due_date:due.value});
        await refresh();
      }), statusControl(task, refresh));
    }
    const before = dependencies.filter(edge => edge.task_id === task_id);
    for (const edge of before) {
      const prerequisite = tasks.find(candidate => candidate.id === edge.prerequisite_id);
      row.append(node('p', 'پیش‌نیاز: ' + prerequisite.title + ' · ' + statusNames[prerequisite.status]));
      if (admin) row.append(button('حذف پیش‌نیاز ' + prerequisite.title, async () => {
        await call('remove_dependency', {project_id, ...edge});
        await refresh();
      }));
    }
    const options = tasks.filter(candidate => candidate.id !== task_id && !before.some(edge => edge.prerequisite_id === candidate.id));
    if (admin && options.length) {
      const prerequisite = select('وظیفهٔ پیش‌نیاز', options.map(option => [option.id, option.title]));
      row.append(prerequisite, button('افزودن پیش‌نیاز', async () => {
        await call('dependency', {project_id, task_id, prerequisite_id: prerequisite.value});
        await refresh();
      }));
    }
    panel.append(row);
  }
}
async function manage(project, members, name) {
  const current = reset('دعوت و دسترسی اعضا');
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
  reset('حساب کاربری');
  panel.append(node('p', email || 'پیش‌نمایش'));
  const theme = select('پوسته', [['','پیش‌فرض دستگاه'],['dark','تاریک'],['light','روشن']]);
  theme.value = document.documentElement.dataset.theme || '';
  theme.onchange = () => {
    if (theme.value) document.documentElement.dataset.theme = theme.value;
    else delete document.documentElement.dataset.theme;
    lset('viratask-theme', theme.value);
  };
  panel.append(theme);
};
const savedTheme = lget('viratask-theme');
if (savedTheme === 'dark' || savedTheme === 'light') document.documentElement.dataset.theme = savedTheme;
$('assignedOpen').onclick = openWorkspace('ارجاع‌های من', openAssignments);
$('teamOpen').onclick = openWorkspace('کارهای تیمی', () => home('team'));
$('workflowOpen').onclick = openWorkspace('گردش کار', () => home('workflow'));
$('reportsOpen').onclick = () => overview().catch(error=>alert(error.message));
$('taskSearch').onclick = () => searchTasks().catch(error=>alert(error.message));
$('taskCalendar').onclick = () => taskCalendar().catch(error=>alert(error.message));
notifications.onclick = openWorkspace('اعلان‌ها', showNotifications);
document.addEventListener('viratask-session', sessionChanged);
window.addEventListener('online', refreshAssigned);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshAssigned(); });
sessionChanged();
})();
