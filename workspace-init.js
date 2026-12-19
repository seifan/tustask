// اتصال دکمه‌ها و راه‌اندازی فضای کار. این فایل باید آخرین فایل این مجموعه باشد.
(function () {
'use strict';
const V2 = window.ViraV2;
const {home, initShell, invites, launch, linkToken, notifications, openAssignments, openWorkspace,
  overview, personal, refreshAssigned, resetDashboard, scheduleDashboard, searchTasks,
  showDashboard, showNotifications, showPersonal, taskCalendar, teamManagement} = V2;
launch.onclick = openWorkspace('پروژه‌ها', () => linkToken() ? invites() : home());
function sessionChanged() {
  resetDashboard();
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
window.ViraDashboardRefresh=scheduleDashboard;
initShell();
sessionChanged();
})();
