// پایهٔ فضای کار پروژه‌ها و تیم‌ها: ابزارهای مشترک، فراخوانی API، پوستهٔ ناوبری و جابه‌جایی بین نماها.
// نام‌های مشترک از راه window.ViraV2 بین فایل‌های فضای کار جابه‌جا می‌شوند؛ ترتیب بارگذاری آن‌ها در index.html مهم است.
(function () {
'use strict';
const V2 = window.ViraV2 = {};
const node = (tag, text) => el(tag, {text: text || ''});
const panel = $('projectWorkspace');
const launch = $('projectsOpen');
const personal = $('personalOpen');
const notifications = $('notificationsOpen');
const roles = {admin: 'مدیر', member: 'عضو', viewer: 'فقط مشاهده'};
const workspaceNames = {project: 'پروژه‌ها', team: 'مدیریت تیم', workflow: 'گردش کار'};
const statusNames = Object.fromEntries(STAT.map(status => [status.k, status.l]));
const messages = {blocked: 'ابتدا وضعیت پیش‌نیازها را بررسی کنید', cycle: 'این وابستگی چرخه ایجاد می‌کند', forbidden: 'دسترسی ندارید', invalid_invite: 'دعوت‌نامه معتبر نیست', invalid_team:'تیم در دسترس نیست.', invalid_assignee:'فهرست اعضای تیم تغییر کرده است. اعضا را دوباره انتخاب کنید.',invalid_attachment:'پیوست باید نام معتبر داشته باشد و اندازهٔ آن بین ۱ بایت و ۲ مگابایت باشد.',already_invited:'برای این کاربر دعوت‌نامهٔ فعالی وجود دارد.',invite_role:'دعوت فقط با نقش سرپرست، عضو یا مشاهده‌گر ممکن است؛ پس از پیوستن می‌توانید نقش را تغییر دهید.',manager_invite:'مدیر تیم جدید باید خودتان باشید؛ پس از پیوستن اعضا می‌توانید مدیریت را منتقل کنید.'};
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
  if (!result.ok) throw Error(messages[result.j.error] || ERR[result.j.error] || 'خطا در انجام عملیات');
  return result.j;
}
let view = 0;
const currentView = () => view;
let dashboardTimer=0;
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
  sort:'<path d="M8 3v18m-4-4 4 4 4-4m4 4V3m-4 4 4-4 4 4"/>',
  priorityHigh:'<path d="m6 6 6 6-6 6m6-12 6 6-6 6"/>',
  priorityMedium:'<path d="M5 9h14M5 15h14"/>',
  priorityLow:'<path d="m6 6 6 6 6-6m-12 6 6 6 6-6"/>',
  filter:'<path d="M3 4h18l-7 8v6l-4 2v-8z"/>',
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
  dashboardTimer=setTimeout(()=>void V2.drawDashboard(),100);
}
function stampDate(value){
  if(!value)return null;
  const s=String(value),d=new Date(s.includes('T')?s:s.replace(' ','T')+(s.length>10?'Z':''));
  return Number.isFinite(+d)?d:null;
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
  delete panel.dataset.teamView;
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
Object.assign(V2, {activateShell, button, call, currentView, dayOffset, initShell, launch,
  linkToken, localTime, messages, node, notifications, openWorkspace, panel, personal, reset,
  roles, scheduleDashboard, select, shellButton, shellIcon, showDashboard, showPersonal, stampDate,
  statusNames, taskDeadline, workspaceNames});
})();
