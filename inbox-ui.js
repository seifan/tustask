// دعوت‌نامه‌ها، وظایف ارجاعی و فهرست اعلان‌ها.
(function () {
'use strict';
const V2 = window.ViraV2;
const {button, call, currentView, home, linkToken, node, panel, reset, roles, statusControl,
  statusNames, teamInviteRoles, teamRoleName, updateNotificationBadge} = V2;
function openAssignments() {
  filter = '';
  assignedFilter = true;
  reset('ارجاع‌های من');
  panel.append($('assignedTasks'));
  render();
  return refreshAssigned();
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
  if (current !== currentView()) return;
  if (!invitations.length && !linkToken()) panel.append(node('p', 'دعوت‌نامه‌ای ندارید.'));
  for (const invite of invitations) {
    const label = invite.kind === 'team'
      ? 'تیم ' + invite.title + ' · ' + teamRoleName(teamInviteRoles[invite.role] || 'Member')
      : invite.title + ' · ' + roles[invite.role];
    panel.append(node('p', label), button('پذیرش', async () => {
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
async function showNotifications() {
  const current = reset('اعلان‌ها');
  const result = await call('notifications');
  if (current !== currentView()) return;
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
Object.assign(V2, {invites, openAssignments, refreshAssigned, showNotifications});
})();
