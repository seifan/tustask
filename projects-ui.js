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
async function overview() {
  const current = reset('گزارش‌ها');
  const {projects} = await call('projects');
  if (current !== view) return;
  const personalDone = tasks.filter(task => task.status === 'done').length;
  const personalLate = tasks.filter(task => task.status !== 'done' && task.reminderAt && new Date(task.reminderAt) < new Date()).length;
  const mine = await call('my_tasks');
  if (current !== view) return;
  panel.append(node('p', 'وظایف شخصی تکمیل‌شده: ' + fa(personalDone) + ' از ' + fa(tasks.length) + ' · یادآوری‌های گذشته: ' + fa(personalLate)));
  panel.append(node('p', 'ارجاع‌های تکمیل‌شدهٔ من: ' + fa(mine.tasks.filter(task => task.status === 'done').length) + ' از ' + fa(mine.tasks.length)));
  const details = await Promise.all(projects.map(project => call('tasks', {project_id: project.id})));
  if (current !== view) return;
  projects.forEach((project, index) => {
    const {tasks, dependencies} = details[index];
    const card = node('article');
    card.className = 'card';
    card.append(node('h3', project.title));
    const done = tasks.filter(task => task.status === 'done').length;
    const late = tasks.filter(task => task.status !== 'done' && task.due_at && new Date(task.due_at.replace(' ', 'T')) < new Date()).length;
    const percent = tasks.length ? Math.round(done / tasks.length * 100) : 0;
    card.append(el('progress', {value: percent, max: 100, 'aria-label': 'پیشرفت ' + project.title}));
    card.append(node('p', fa(percent) + '٪ · ' + fa(done) + ' از ' + fa(tasks.length) + ' تکمیل‌شده · ' + fa(late) + ' عقب‌افتاده'));
    if (project.kind === 'workflow' || dependencies.length) {
      const completed = new Set(tasks.filter(task => task.status === 'done').map(task => task.id));
      const waiting = new Set(dependencies.filter(edge => !completed.has(edge.prerequisite_id)).map(edge => edge.task_id));
      card.append(node('p', 'مراحل در انتظار پیش‌نیاز: ' + fa(waiting.size)));
    }
    card.append(button('جزئیات پروژه', () => showProject(project)));
    panel.append(card);
  });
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
    }), button(project.kind === 'workflow' ? 'مرحلهٔ جدید' : 'وظیفهٔ جدید', async () => {
      const title = prompt('عنوان وظیفه');
      if (title?.trim()) { await call('create_task', {project_id, title}); await refresh(); }
    }));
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
    if (admin) {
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
$('reportsOpen').onclick = openWorkspace('گزارش‌ها', overview);
notifications.onclick = openWorkspace('اعلان‌ها', showNotifications);
document.addEventListener('viratask-session', sessionChanged);
window.addEventListener('online', refreshAssigned);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshAssigned(); });
sessionChanged();
})();
