(function () {
'use strict';
const node = (tag, text) => el(tag, {text: text || ''});
const panel = $('projectWorkspace');
const launch = $('projectsOpen');
const personal = $('personalOpen');
const notifications = $('notificationsOpen');
const roles = {admin: 'مدیر', member: 'عضو', viewer: 'فقط مشاهده'};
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
function reset(title) {
  $('personalWorkspace').hidden = true;
  $('fab').hidden = true;
  panel.hidden = false;
  panel.replaceChildren(node('h2', title));
  if (title !== 'پروژه‌ها') panel.append(button('بازگشت به پروژه‌ها', home));
  return ++view;
}
function showPersonal() {
  ++view;
  panel.hidden = true;
  $('personalWorkspace').hidden = false;
  $('fab').hidden = $('app').hidden;
}
async function home() {
  const current = reset('پروژه‌ها');
  panel.append(button('دعوت‌نامه‌ها', invites));
  const {projects} = await call('projects');
  if (current !== view) return;
  panel.append(button('پروژه جدید', async () => {
    const title = prompt('نام پروژه');
    if (title?.trim()) { await call('create_project', {title}); await home(); }
  }), button('شناسهٔ کاربری برای دعوت', async () => {
    const username = prompt('شناسهٔ انگلیسی، ۳ تا ۳۲ حرف، عدد یا زیرخط');
    if (username?.trim()) await call('profile', {username});
  }));
  for (const project of projects) panel.append(node('hr'), button(project.title + ' · ' + roles[project.role], () => showProject(project)));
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
  const assignees = [['0', 'بدون مسئول'], ...members.filter(member => member.role !== 'viewer').map(member => [member.user_id, name(member)])];
  if (admin) {
    const owner = select('مسئول وظیفهٔ جدید', assignees);
    panel.append(button('دعوت و دسترسی اعضا', () => manage(project, members, name)), owner, button('وظیفهٔ جدید', async () => {
      const title = prompt('عنوان وظیفه');
      if (title?.trim()) { await call('create_task', {project_id, title, assignee_id: owner.value}); await refresh(); }
    }));
  }
  const completed = tasks.filter(task => task.status === 'done').length;
  const percentage = tasks.length ? Math.round(completed / tasks.length * 100) : 0;
  panel.append(node('p', 'پیشرفت پروژه: ' + fa(percentage) + '٪ · ' + fa(completed) + ' از ' + fa(tasks.length)));
  for (const task of tasks) {
    const row = node('section');
    const task_id = task.id;
    const assigned = assignments.find(item => item.task_id === task_id);
    const member = members.find(item => item.user_id === assigned?.user_id);
    row.append(node('hr'), node('h3', task.title), node('p', statusNames[task.status] + ' · ' + (member ? name(member) : 'بدون مسئول')));
    if (admin) {
      const owner = select('مسئول وظیفه', assignees);
      owner.value = assigned?.user_id || '0';
      row.append(owner, button('ثبت مسئول', async () => {
        await call('assign', {project_id, task_id, assignee_id: owner.value});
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
    await call('accept', {invite_token: linkToken()});
    const clean = new URL(location.href);
    clean.hash = '';
    history.replaceState(null, '', clean);
    await home();
  }));
  const {invitations} = await call('invitations');
  if (current !== view) return;
  if (!invitations.length && !linkToken()) panel.append(node('p', 'دعوت‌نامه‌ای ندارید.'));
  for (const invite of invitations) {
    panel.append(node('p', invite.title + ' · ' + roles[invite.role]), button('پذیرش', async () => {
      await call('accept', {invitation_id: invite.id});
      await home();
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
  launch.hidden = personal.hidden = notifications.hidden = !eligible;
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
launch.onclick = () => {
  (linkToken() ? invites() : home()).catch(error => alert(error.message));
};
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
      assignedFilter = true;
      filter = '';
      showPersonal();
      render();
      return refreshAssigned();
    }));
    panel.append(row);
  }
}
function sessionChanged() {
  showPersonal();
  refreshAssigned();
  if (linkToken() && token && !previewMode) launch.click();
}
personal.onclick = showPersonal;
notifications.onclick = () => showNotifications().catch(error => alert(error.message));
document.addEventListener('viratask-session', sessionChanged);
window.addEventListener('online', refreshAssigned);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshAssigned(); });
sessionChanged();
})();
