(function () {
'use strict';
const node = (tag, text) => el(tag, {text: text || ''});
const panel = $('projectWorkspace');
const launch = $('projectsOpen');
const personal = $('personalOpen');
const notifications = $('notificationsOpen');
const roles = {admin: 'مدیر', member: 'عضو', viewer: 'فقط مشاهده'};
const workspaceNames = {project: 'پروژه‌ها', team: 'مدیریت تیم', workflow: 'فرایندها'};
const statusNames = Object.fromEntries(STAT.map(status => [status.k, status.l]));
const messages = {derived_progress: 'وضعیت این وظیفه از زیروظایف و چک‌لیست محاسبه می‌شود', blocked: 'ابتدا وضعیت پیش‌نیازها را بررسی کنید', cycle: 'این وابستگی چرخه ایجاد می‌کند', forbidden: 'دسترسی ندارید', invalid_invite: 'دعوت‌نامه معتبر نیست', invalid_team:'تیم در دسترس نیست.', invalid_assignee:'فهرست اعضای تیم تغییر کرده است. اعضا را دوباره انتخاب کنید.',invalid_attachment:'پیوست باید نام معتبر داشته باشد و اندازهٔ آن بین ۱ بایت و ۲ مگابایت باشد.',inherited_access:'دسترسی این عضو از تیم او می‌آید. آن را در مدیریت تیم تغییر دهید.',archived:'پروژه بایگانی شده است و تغییر نمی‌کند.',already_invited:'برای این کاربر دعوت‌نامهٔ فعالی وجود دارد.',invite_role:'دعوت فقط با نقش سرپرست، عضو یا مشاهده‌گر ممکن است؛ پس از پیوستن می‌توانید نقش را تغییر دهید.',manager_invite:'مدیر تیم جدید باید خودتان باشید؛ پس از پیوستن اعضا می‌توانید مدیریت را منتقل کنید.'};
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
  chat:'<path d="M4 4h16v12H9l-5 4z"/><path d="M8 9h8m-8 3h5"/>',
  back:'<path d="M5 12h14m-6-6 6 6-6 6"/>',
  down:'<path d="M12 5v14m-6-6 6 6 6-6"/>',
  reply:'<path d="m9 7-5 5 5 5M4 12h10a6 6 0 0 1 6 6v1"/>',
  forward:'<path d="m15 7 5 5-5 5m5-5H10a6 6 0 0 0-6 6v1"/>',
  copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  edit:'<path d="m4 20 1-5L16 4l4 4L9 19z"/>',
  trash:'<path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13"/>',
  pin:'<path d="M9 3h6l-1 7 4 4H6l4-4zM12 14v7"/>',
  bell:'<path d="M6 17V11a6 6 0 0 1 12 0v6l2 1H4zm4 4h4"/>',
  bellOff:'<path d="M6 17V11a6 6 0 0 1 12 0v6l2 1H4zm4 4h4M4 4l16 16"/>',
  clip:'<path d="m20 11-8 8a5 5 0 0 1-7-7l8-8a3.5 3.5 0 0 1 5 5l-8 8a2 2 0 0 1-3-3l7-7"/>',
  image:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.5"/><path d="m4 18 6-5 4 3 3-3 4 4"/>',
  file:'<path d="M6 3h8l5 5v13H6zM14 3v5h5"/>',
  smile:'<circle cx="12" cy="12" r="9"/><path d="M8 14a5 5 0 0 0 8 0M9 9v1m6-1v1"/>',
  at:'<circle cx="12" cy="12" r="4"/><path d="M16 8v5a2.5 2.5 0 0 0 5 0v-1a9 9 0 1 0-4 7"/>',
  download:'<path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/>',
  check:'<path d="m5 12 5 5 9-10"/>',
  checks:'<path d="m2 12 5 5 8-10m-4 9 1 1 9-10"/>',
  retry:'<path d="M20 11a8 8 0 1 0-2 6m2-11v5h-5"/>',
  expand:'<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6m0 6 7-7"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  send:'<path d="m3 12 18-9-5 18-4-7-9-2zm9 2 9-11"/>',
  home:'<path d="M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  tasks:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/>',
  assigned:'<path d="M3 13h5l2 3h4l2-3h5M5 5h14l2 8v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5z"/>',
  projects:'<path d="M3 6a2 2 0 0 1 2-2h4l3 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  team:'<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3"/>',
  reports:'<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  signOut:'<path d="M10 4H4v16h6m-2-8h12m-4-4 4 4-4 4"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',
  moon:'<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
  settings:'<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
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
let shellNav, currentShellRoute='dashboard', chatUi;
let headerProjectPath;
const desktopProject = matchMedia('(min-width:901px)');
const projectFormAvailable=()=>!(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||
  (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1))&&
  (matchMedia('(hover:hover) and (pointer:fine)').matches||(/Win/i.test(navigator.platform)&&innerWidth>600));
let syncProjectTabs;
desktopProject.addEventListener('change',()=>syncProjectTabs?.());
let lastProjectFormAvailable=projectFormAvailable();
window.addEventListener('resize',()=>{
  const available=projectFormAvailable();
  if(available!==lastProjectFormAvailable){lastProjectFormAvailable=available;syncProjectTabs?.();}
});
const workspaceStateKey = 'viratask-workspace';
function rememberWorkspace(route, projectId, tab) {
  if (!token || previewMode || !email || $('app').hidden) return;
  try {
    sessionStorage.setItem(workspaceStateKey, JSON.stringify({account: email, route, projectId, tab}));
  } catch { /* Navigation still works when storage is disabled. */ }
}
function savedWorkspace() {
  try {
    const state = JSON.parse(sessionStorage.getItem(workspaceStateKey));
    if (token && !previewMode && state?.account === email) return state;
  } catch { /* Start on the default page if saved navigation is unavailable. */ }
  return null;
}
function activateShell(route){
  if(route)currentShellRoute=route;
  chatUi?.route(currentShellRoute==='chat');
  for(const item of document.querySelectorAll('.vt-sidebar [data-vt-route],.vt-header [data-vt-route]')){
    if(item.dataset.vtRoute===currentShellRoute)item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  }
}
function initShell(){
  const app=$('app');
  const side=el('aside',{class:'vt-sidebar','aria-label':'ناوبری اصلی'});
  const brand=el('div',{class:'vt-brand'},[
    el('img',{class:'vt-brand-full tustask-wordmark',src:'icons/tustask-wordmark.svg',alt:'TusTask'}),
    el('img',{class:'vt-brand-mark',src:'icons/icon-192.png',alt:'TusTask'})
  ]);
  shellNav=el('nav',{class:'vt-nav','aria-label':'بخش‌های اصلی'});
  const extras=el('nav',{class:'vt-extra','aria-label':'ابزارهای دیگر'});
  const routes=[
    ['dashboard','داشبورد','home','dashboardBack'],['tasks','وظایف من','tasks','personalOpen'],
    ['projects','پروژه‌ها','projects','projectsOpen'],['teams','مدیریت تیم','team','teamOpen'],
    ['reports','گزارشات','reports','reportsOpen'],['settings','تنظیمات','settings','settingsOpen']
  ];
  for(const [route,label,icon,target] of routes){
    const b=shellButton(label,icon,()=>$(target).click());
    b.dataset.vtRoute=route;shellNav.append(b);
  }
  const extraRoutes=[['تقویم','calendar','taskCalendar'],['ارجاع‌های من','assigned','assignedOpen']];
  for(const [label,icon,target] of extraRoutes){const b=shellButton(label,icon,()=>$(target).click());b.dataset.vtRoute=target==='taskCalendar'?'calendar':'assigned';extras.append(b);}
  // The sidebar entry serves desktop. Phones open the same page from the header.
  const chatNav=shellButton('پیام‌ها','chat',()=>openChat(),'tt-chat-nav'),chatHeader=shellButton('پیام‌ها','chat',()=>openChat(),'tt-chat-header');
  chatHeader.querySelector('.vt-label').remove();
  const chatCounts=[chatNav,chatHeader].map(control=>{
    control.dataset.vtRoute='chat';const count=el('span',{class:'tt-chat-nav-count'});count.hidden=true;control.append(count);return [control,count];
  });
  extras.append(chatNav);
  chatUi=window.TusTaskChat.mount({app,panel,icon:shellIcon,desktop:()=>desktopProject.matches,preview:()=>previewMode,signedIn:()=>Boolean(token),api,openPage:openChat,
   immersive:on=>document.body.classList.toggle('tt-chat-open',on),
   badge:n=>{for(const [control,count] of chatCounts){count.hidden=!n;count.textContent=fa(Math.min(99,n));control.setAttribute('aria-label',n?'پیام‌ها، '+fa(n)+' خوانده‌نشده':'پیام‌ها');}}});
  desktopProject.addEventListener('change',()=>{chatUi.route(currentShellRoute==='chat');void chatUi.refresh();});
  const quick=shellButton('ایجاد سریع','plus',()=>{$('personalOpen').click();$('fab').click()},'vt-quick');
  quick.setAttribute('aria-label','ایجاد وظیفه شخصی');
  // Unpinned, the sidebar shows icons only. The choice stays on this device.
  const pinKey='viratask-sidebar-pinned';
  const pin=shellButton('سنجاق کردن منو','pin',()=>setPin(document.body.classList.contains('vt-collapsed'),true),'vt-collapse');
  function setPin(on,save){
    document.body.classList.toggle('vt-collapsed',!on);
    pin.setAttribute('aria-pressed',String(on));pin.title=on?'برداشتن سنجاق منو':'سنجاق کردن منو';
    if(save)try{localStorage.setItem(pinKey,on?'1':'0')}catch{ /* The choice lasts until reload. */ }
  }
  let pinned=true;try{pinned=localStorage.getItem(pinKey)!=='0'}catch{ /* Start pinned. */ }
  setPin(pinned);
  brand.append(pin);
  side.append(brand,shellNav,extras,quick);
  const header=el('header',{class:'vt-header'});
  headerProjectPath=el('div',{class:'vt-header-project-path'});
  const search=shellButton('جست‌وجوی وظایف…','search',()=>$('taskSearch').click(),'vt-search');
  const mobileBrand=el('div',{class:'vt-mobile-brand'},[el('img',{class:'tustask-wordmark',src:'icons/tustask-wordmark.svg',alt:'TusTask'})]);
  const actions=el('div',{class:'vt-header-actions'});
  const more=el('details',{class:'vt-more'});
  const summary=el('summary',{'aria-label':'ابزارهای بیشتر'},[shellIcon('more')]);
  const menu=el('div',{class:'vt-more-menu'});
  menu.append(shellButton('جست‌وجوی وظایف','search',()=>{$('taskSearch').click();more.open=false}));
  for(const [label,icon,target] of extraRoutes)menu.append(shellButton(label,icon,()=>{$(target).click();more.open=false}));
  $('bOut').append(el('span',{text:'خروج'}));
  menu.append($('bOut'));more.append(summary,menu);
  actions.append($('supportDashboard'),$('notificationsOpen'),chatHeader,more);
  $('accountOpen').append($('who'));
  const account=el('div',{class:'vt-account'},[$('accountOpen'),themeToggle]);
  // The account sits under the menu on desktop and in the header on phones.
  const placeAccount=()=>desktopProject.matches?side.append(account):header.append(account);
  desktopProject.addEventListener('change',placeAccount);
  header.append(headerProjectPath,search,mobileBrand,actions);placeAccount();
  app.prepend(side,header);app.append(accountMenu);
  const dashboard=$('dashboard');
  const oldNav=dashboard.querySelector('.dashboard-grid');
  oldNav.hidden=true;app.append(oldNav);
  dashboard.classList.add('vt-dash');
  dashboard.replaceChildren();
  activateShell('dashboard');
}
function openChat(){reset('پیام‌ها');}
// Everything except the light theme uses the dark colours, including the device default.
const themeToggle=el('button',{type:'button',class:'vt-theme-toggle',onclick:()=>void toggleTheme()});
let settingsTheme=null,themeSaving=false;
function applyPreferences(){
  TusTaskPreferences.apply(document);
  const light=TusTaskPreferences.read().theme==='light',label=light?'تغییر به پوسته تاریک':'تغییر به پوسته روشن';
  themeToggle.replaceChildren(shellIcon(light?'moon':'sun'));
  themeToggle.title=label;themeToggle.setAttribute('aria-label',label);
}
async function toggleTheme(){
  if(themeSaving)return;
  const session=token,before=TusTaskPreferences.read().theme,theme=before==='light'?'dark':'light';
  // An open settings page tracks the revision it was loaded with, so it has to do the saving.
  const page=settingsTheme?.active()?settingsTheme:null;
  themeSaving=true;
  TusTaskPreferences.saveLocal({theme});applyPreferences();
  try{
    if(page)await page.save({theme});
    else try{await saveSharedPreferences({theme});}
    catch{
      // Another device may have saved newer settings. Fetch them and try once more.
      if(token!==session)return;
      await loadSharedPreferences();
      if(token!==session)return;
      await saveSharedPreferences({theme});
    }
  }catch{
    if(token!==session)return;
    TusTaskPreferences.saveLocal({theme:before});applyPreferences();
    alert('تغییر پوسته ذخیره نشد. دوباره تلاش کنید.');
  }finally{themeSaving=false;if(page?.active())page.refresh();}
}
const accountRole=el('p',{class:'vt-account-role'});
const accountMenu=el('div',{class:'vt-account-menu',id:'accountMenu',role:'dialog','aria-label':'حساب کاربری',tabindex:'-1'},[
  accountRole,shellButton('خروج از حساب','signOut',()=>{closeAccountMenu();$('bOut').click();})
]);
accountMenu.hidden=true;
function closeAccountMenu(refocus){
  if(accountMenu.hidden)return;
  accountMenu.hidden=true;$('accountOpen').setAttribute('aria-expanded','false');
  if(refocus)$('accountOpen').focus();
}
function openAccountMenu(){
  accountMenu.hidden=false;$('accountOpen').setAttribute('aria-expanded','true');
  // The sidebar scrolls, so the menu is placed on the page instead of inside it.
  const at=$('accountOpen').getBoundingClientRect(),width=document.documentElement.clientWidth,style=accountMenu.style;
  const below=at.top<innerHeight/2,right=at.left+at.width/2>width/2;
  style.top=below?at.bottom+8+'px':'auto';style.bottom=below?'auto':innerHeight-at.top+8+'px';
  style.right=right?Math.max(8,width-at.right)+'px':'auto';style.left=right?'auto':Math.max(8,at.left)+'px';
  accountMenu.focus({preventScroll:true});
  void showAccountRole();
}
async function showAccountRole(){
  if(!token||previewMode){accountRole.textContent='نقش: پیش‌نمایش';return;}
  const session=token;
  if(accountRole.dataset.ready!=='true')accountRole.textContent='در حال دریافت نقش…';
  try{
    const {workspace_role:role,team_roles:teams}=await call('team_my_roles');
    if(token!==session)return;
    const names=role==='User'&&teams.length?teams:[role];
    accountRole.textContent='نقش: '+names.map(teamRoleName).join('، ');accountRole.dataset.ready='true';
  }catch{if(token===session&&accountRole.dataset.ready!=='true')accountRole.textContent='نقش دریافت نشد';}
}
document.addEventListener('pointerdown',event=>{
  if(!accountMenu.contains(event.target)&&!$('accountOpen').contains(event.target))closeAccountMenu();
});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!accountMenu.hidden)closeAccountMenu(true);});
accountMenu.addEventListener('focusout',event=>{
  if(event.relatedTarget&&!accountMenu.contains(event.relatedTarget)&&event.relatedTarget!==$('accountOpen'))closeAccountMenu();
});
window.addEventListener('resize',()=>closeAccountMenu());
function routeForTitle(title){
  return ({'پیام‌ها':'chat','مدیریت تیم':'teams','پروژه‌ها':'projects','وظایف من':'tasks','گزارش‌ها':'reports',
    'گزارش هفتگی':'reports','تنظیمات':'settings','حساب کاربری':'settings','ارجاع‌های من':'assigned','تقویم وظایف':'calendar','تقویم کاری':'calendar',
    'جست‌وجوی وظایف':'search','اعلان‌ها':'notifications','دعوت‌نامه‌ها':'invites'})[title];
}
function scheduleDashboard(){
  if(!$('dashboard')||$('dashboard').hidden||$('app').hidden)return;
  clearTimeout(dashboardTimer);
  dashboardTimer=setTimeout(()=>void drawDashboard(),100);
}
window.ViraDashboardRefresh=scheduleDashboard;
function dashboardPanel(title,cls){
  return el('section',{class:'rd-box '+cls},[el('h2',{text:title})]);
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
// Roadmaps come from the project structure. The last answer is kept, so a redraw does not flash.
const roadmapCache=new Map();let roadmapSession=null;
const cachedRoadmap=project=>roadmapSession===token?roadmapCache.get(String(project.id)):undefined;
async function loadRoadmaps(projects,current){
  const session=token;let next=0;
  if(roadmapSession!==session){roadmapCache.clear();roadmapSession=session;}
  async function worker(){
    while(next<projects.length&&current()&&token===session){
      const project=projects[next++];
      try{
        const result=await api('project_structure_get',{project_id:project.id});
        if(token!==session)return;
        roadmapCache.set(String(project.id),result.ok?window.TusTaskRoadmap.model({...result.j,project:{...result.j.project,id:project.id,title:project.title}}):null);
      }catch{if(token===session&&!roadmapCache.has(String(project.id)))roadmapCache.set(String(project.id),null);}
    }
  }
  await Promise.all(Array.from({length:Math.min(4,projects.length)},worker));
}
function openRoadmapProject(project,taskId){
  void showProject(project,0,null,taskId??null).catch(error=>alert(error.message));
}
function roadmapChart(projects,detail){
  const blank=project=>({id:project.id,title:project.title,progress:0,start:'',end:'',lanes:[],members:[]});
  return window.TusTaskRoadmap.chart(projects.map(project=>cachedRoadmap(project)||blank(project)),{
    detail,today:localISO(new Date()),hue:item=>window.TusTaskRoadmap.projectHue(item.id),avatar:teamAvatar,
    open:(item,taskId)=>openRoadmapProject(projects.find(project=>String(project.id)===String(item.id)),taskId),
    loading:item=>{const state=cachedRoadmap(item);return state===undefined?'در حال دریافت مرحله‌ها…':state===null?'مرحله‌های این پروژه دریافت نشد.':'';}
  });
}
const statusText={done:'تکمیل شده',doing:'در حال انجام',todo:'در انتظار'};
const statusMark=status=>el('span',{class:'rd-status','data-status':status,text:statusText[status]||statusText.todo});
function hueChip(text,hue){const chip=el('span',{class:'rd-chip',text});chip.style.setProperty('--h',hue);return chip;}
async function drawDashboard(){
  const target=$('dashboard'),request=++dashboardRequest,road=window.TusTaskRoadmap;
  const now=new Date(),today=localISO(now),personal=tasks.map(t=>({...t,personal:true}));
  const newTask=shellButton('ایجاد وظیفه','plus',()=>{$('personalOpen').click();$('fab').click()},'rd-primary');
  const title=el('div',{class:'rd-heading'},[
    el('h1',{id:'dashboardTitle',text:now.toLocaleDateString('fa-IR-u-ca-persian',{weekday:'long'})+' '+road.dayMonth(today)}),newTask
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
  const deadline=t=>String(taskDeadline(t)||'');
  const dueToday=all.filter(t=>deadline(t).slice(0,10)===today);
  const late=all.filter(t=>t.status!=='done'&&deadline(t)&&deadline(t).slice(0,10)<today).length;
  const unknown=projectDetails.some(p=>p.unknown);
  const active=projectDetails.filter(p=>!p.unknown&&!p.archived);

  const side=dashboardPanel('امروز','rd-today');
  const clock=t=>/[T ]\d\d:\d\d/.test(deadline(t))&&t.personal?deadline(t).slice(11,16):'';
  const order=dueToday.slice().sort((a,b)=>Number(a.status==='done')-Number(b.status==='done')||(clock(a)||'99').localeCompare(clock(b)||'99'));
  const list=el('ul',{class:'rd-tasks'});
  for(const t of order.slice(0,6)){
    const check=el('input',{type:'checkbox',class:'rd-check','data-status':t.status,'aria-label':'تکمیل '+t.title});check.checked=t.status==='done';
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
      if(p)openRoadmapProject(p,t.id);
    };
    const meta=el('div',{class:'rd-meta'});
    if(clock(t))meta.append(el('time',{text:fa(clock(t))}));
    if(t.personal){if(t.cat)meta.append(hueChip(t.cat,categoryHue(t.cat)));}
    else meta.append(hueChip(t.project_title||'پروژه',road.projectHue(t.project_id)));
    if((t.personal?Number(t.pri)>=2:t.priority==='urgent')&&t.status!=='done')meta.append(el('span',{class:'rd-flag',text:t.personal?TusTaskSchedule.priority(t.pri).label:'بالا'}));
    list.append(el('li',{'data-done':String(t.status==='done')},[check,el('div',{},[el('button',{type:'button',text:t.title,onclick:open}),meta])]));
  }
  if(order.length)side.append(list);
  else dashboardEmpty(side,remoteOK?'برای امروز وظیفه‌ای ثبت نشده است.':'دریافت همه اطلاعات ممکن نشد.');
  if(order.length>6)side.append(dashboardLink(fa(order.length-6)+' وظیفه دیگر برای امروز',()=>$('personalOpen').click()));
  if(late)side.append(el('button',{type:'button',class:'rd-late',text:fa(late)+' وظیفه عقب‌افتاده',onclick:()=>$('personalOpen').click()}));
  const focusPanel=window.ViraFocus?.dashboardCard();
  if(focusPanel)side.append(focusPanel);
  const counts=['done','doing','todo'].map(s=>all.filter(t=>t.status===s).length);
  const pct=all.length?Math.round(counts[0]/all.length*100):0;
  const tally=el('div',{class:'rd-tally'},[el('div',{text:!remoteOK?'پیشرفت کلی در دسترس نیست':all.length?fa(pct)+'٪ از '+fa(all.length)+' وظیفه تمام شده':'هنوز وظیفه‌ای ندارید'})]);
  if(remoteOK&&all.length){
    const stack=el('div',{class:'rd-stack','aria-hidden':'true'});
    counts.forEach((n,i)=>{if(!n)return;const part=el('i',{'data-status':['done','doing','todo'][i]});part.style.flex=n;stack.append(part);});
    tally.append(stack,el('div',{class:'rd-meta',text:fa(counts[0])+' تمام، '+fa(counts[1])+' در جریان، '+fa(counts[2])+' در انتظار'}));
  }
  side.append(tally);
  const start=dayOffset(now,-((now.getDay()+1)%7));
  const completed=all.map(t=>stampDate(t.completedAt||t.completed_at)).filter(Boolean);
  const days=Array.from({length:7},(_,i)=>{
    const day=dayOffset(start,i),key=localISO(day);
    return {day,key,count:completed.filter(d=>localISO(d)===key).length};
  });
  const finished=days.reduce((n,d)=>n+d.count,0),most=Math.max(...days.map(d=>d.count),1);
  const squares=el('div',{class:'rd-week',role:'list','aria-label':'وظایف تکمیل‌شده در روزهای این هفته'});
  for(const d of days){
    const mark=el('i');mark.style.setProperty('--k',d.count?40+Math.round(d.count/most*60)+'%':'0%');
    const name=d.day.toLocaleDateString('fa-IR',{weekday:'long'})+'، '+fa(d.count)+' وظیفه';
    squares.append(el('span',{role:'listitem','aria-label':name,title:name,...(d.key===today?{'data-today':'true'}:{})},[mark,document.createTextNode(d.day.toLocaleDateString('fa-IR',{weekday:'narrow'}))]));
  }
  side.append(el('div',{class:'rd-weekly'},[
    el('h2',{text:'عملکرد هفتگی'}),el('div',{class:'rd-meta',text:finished?fa(finished)+' وظیفه در این هفته تمام شد':'هنوز تکمیلی در این هفته ثبت نشده است.'}),
    squares,dashboardLink('مشاهده گزارش',()=>$('reportsOpen').click())
  ]));

  const main=el('div',{class:'rd-main'}),plan=el('section',{class:'rd-plan','aria-label':'نقشه راه پروژه‌ها'}),next=dashboardPanel('مهلت‌های پیش رو','rd-next');
  const shown=active.slice(0,4);
  const paint=()=>{
    if(!shown.length)plan.replaceChildren(el('div',{class:'rd-box rd-blank'},[
      el('h2',{text:'نقشه راه پروژه‌ها'}),
      el('p',{class:'vt-empty',text:unknown||!remoteOK?'اطلاعات پروژه‌ها در دسترس نیست.':'با ساخت اولین پروژه، فازها و زمان‌بندی آن اینجا دیده می‌شود.'}),
      dashboardLink('رفتن به پروژه‌ها',()=>$('projectsOpen').click())
    ]));
    else plan.replaceChildren(roadmapChart(shown,false),...(active.length>shown.length?[dashboardLink('مشاهده هر '+fa(active.length)+' پروژه',()=>$('projectsOpen').click())]:[]));
    const upcoming=active.flatMap(p=>(cachedRoadmap(p)?.lanes||[]).flatMap(lane=>lane.tasks.filter(t=>t.status!=='done').map(t=>({...t,project:p}))))
      .sort((a,b)=>a.end.localeCompare(b.end)).slice(0,5);
    next.replaceChildren(next.firstElementChild);
    for(const t of upcoming){
      const mark=el('i',{class:'rd-square','aria-hidden':'true'});mark.style.setProperty('--h',road.projectHue(t.project.id));
      next.append(el('div',{class:'rd-row'},[
        el('button',{type:'button',title:t.project.title,onclick:()=>openRoadmapProject(t.project,t.id)},[mark,el('span',{text:t.title})]),
        statusMark(t.status),el('span',{class:'rm-faces'},t.owners.slice(0,3).map(teamAvatar)),
        el('span',{class:'rd-date'+(t.end<today?' is-late':''),text:road.dayMonth(t.end)})
      ]));
    }
    next.hidden=!shown.length;
    if(!upcoming.length)dashboardEmpty(next,active.some(p=>cachedRoadmap(p)===undefined)?'در حال دریافت مهلت‌ها…':'مهلت بازی در پروژه‌ها نیست.');
  };
  paint();
  const activity=dashboardPanel('فعالیت‌های اخیر','rd-activity');
  const labels={project_invite:'دعوت به پروژه',task_assigned:'ارجاع وظیفه',task_ready:'آماده شدن وظیفه',tasks_unassigned:'حذف از فهرست مسئولان',chat_mention:'نام شما در یک گفت‌وگو',...approvalNotifications};
  const events=notifications.map(n=>{
    let payload={};try{payload=JSON.parse(n.payload)||{}}catch{}
    const task=assigned.find(t=>String(t.id)===String(payload.task_id));
    return {label:task&&n.kind==='task_assigned'?'ارجاع «'+task.title+'»':labels[n.kind]||'اعلان پروژه',date:stampDate(n.created_at)};
  });
  for(const t of all)if(t.completedAt||t.completed_at)events.push({label:'تکمیل «'+t.title+'»',date:stampDate(t.completedAt||t.completed_at)});
  events.sort((a,b)=>(+b.date||0)-(+a.date||0));
  if(!events.length)dashboardEmpty(activity,'فعالیت ثبت‌شده‌ای برای نمایش نیست.');
  for(const event of events.slice(0,5))activity.append(el('div',{class:'rd-row'},[
    el('span',{text:event.label}),el('span',{class:'rd-date',text:event.date?road.dayMonth(localISO(event.date)):''})
  ]));
  activity.append(dashboardLink('مشاهده اعلان‌ها',()=>$('notificationsOpen').click()));
  main.append(plan,el('div',{class:'rd-pair'},[next,activity]));
  const focusedKey=target.contains(document.activeElement)?document.activeElement?.dataset.focusReturn:null;
  target.replaceChildren(title,...(!remoteOK?[el('p',{class:'vt-error',role:'status',text:'برخی اطلاعات دریافت نشد. دوباره تلاش کنید.'}),dashboardLink('تلاش دوباره',scheduleDashboard)]:[]),el('div',{class:'rd-dash'},[side,main]));
  if(focusedKey)Array.from(target.querySelectorAll('[data-focus-return]')).find(el=>el.dataset.focusReturn===focusedKey)?.focus({preventScroll:true});
  if(active.length){
    const current=()=>request===dashboardRequest&&!target.hidden&&main.isConnected;
    await loadRoadmaps(active,current);
    if(current())paint();
  }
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
  headerProjectPath.replaceChildren();
  restoreAssignments();
  workspace(false);
  panel.hidden = true;
  $('personalWorkspace').hidden = true;
  $('fab').hidden = true;
  activateShell('dashboard');
  rememberWorkspace('dashboard');
  scheduleDashboard();
}
function reset(title, pendingProject) {
  headerProjectPath.replaceChildren();
  workspace(true);
  restoreAssignments();
  $('personalWorkspace').hidden = true;
  $('fab').hidden = true;
  panel.hidden = false;
  panel.classList.add('vt-workspace');
  delete panel.dataset.projectView;
  delete panel.dataset.teamView;
  panel.classList.remove('project-timeline-active');
  syncProjectTabs=null;
  panel.replaceChildren(node('h2', title));
  const route=routeForTitle(title);if(route)activateShell(route);
  rememberWorkspace(currentShellRoute, pendingProject?.projectId, pendingProject?.tab);
  return ++view;
}
function showPersonal() {
  ++view;
  headerProjectPath.replaceChildren();
  restoreAssignments();
  workspace(true);
  panel.hidden = true;
  $('personalWorkspace').hidden = false;
  $('fab').hidden = $('app').hidden;
  activateShell('tasks');
  rememberWorkspace('tasks');
}
function openAssignments() {
  filter = '';
  assignedFilter = true;
  reset('ارجاع‌های من');
  if(desktopProject.matches) mountDesktopAssignments();
  else panel.append($('assignedTasks'));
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
function taskResults(target,items,refreshReview) {
  target.replaceChildren();
  if (!items.length) target.append(node('p','وظیفه‌ای پیدا نشد.'));
  for (const task of items) {
    const open = task.personal ? () => {showPersonal();openId=task.id;render()} : task.review_id ? () => openTaskApproval(task.project.id,task.id,refreshReview) : () => showProject(task.project);
    const due = task.due_at||'';
    const reminder = task.reminderAt||'';
    const row = node('article');
    row.className='card workspace-result';
    row.append(button(task.title,open),node('p',[
      task.project?.title,task.approval_status?.name||statusNames[task.status],due?'مهلت · '+jalaliLabel(due.slice(0,10)):reminder?'یادآوری · '+jalaliLabel(reminder.slice(0,10)):''
    ].filter(Boolean).join(' · ')));
    if (task.description) row.append(node('p',task.description));
    target.append(row);
  }
}
async function searchTasks(reviewOnly=false) {
  const current=reset('جست‌وجوی وظایف');
  const query=el('input',{type:'search',placeholder:'عنوان یا توضیحات','aria-label':'جست‌وجوی وظایف'});
  const results=el('div',{'aria-live':'polite'},[node('p','در حال دریافت وظایف…')]);
  panel.append(query,results);
  query.focus();
  const [{items,projects,members,unavailable},queue]=await Promise.all([
    taskIndex(true),token&&!previewMode?approvalCall('queue',{}).catch(error=>({error:error.message})):null
  ]);
  if(current!==view)return;
  const warning=indexWarning(unavailable);if(warning)results.before(warning);
  const status=select('وضعیت',[['','همهٔ وضعیت‌ها'],...Object.entries(statusNames)]);
  const assignee=select('مسئول',[['','همهٔ مسئولان'],['personal','وظایف شخصی'],...members]);
  const project=select('پروژه',[['','همهٔ فضاها'],...projects.map(item=>[item.id,item.title])]);
  const due=select('مهلت',[['','همهٔ مهلت‌ها'],['today','امروز'],['overdue','عقب‌افتاده'],['dated','دارای مهلت'],['none','بدون مهلت']]);
  const controls=[status,assignee,project,due];
  const reviews=el('input',{type:'checkbox'});
  reviews.checked=reviewOnly;
  const reviewIds=new Map((queue?.tasks||[]).map(task=>[String(task.id),task.review_id]));
  if(queue)results.before(el('label',{},[reviews,document.createTextNode(' در انتظار تأیید من')]));
  if(queue?.error)results.before(el('p',{class:'vt-error',role:'status',text:queue.error}));
  results.before(el('details',{},[node('summary','فیلترها'),...controls.map(control=>el('label',{},[
    document.createTextNode(control.getAttribute('aria-label')+' '),control
  ]))]));
  function draw(){
    const term=key(query.value);
    taskResults(results,items.filter(task=>{
      if(reviews.checked&&(task.personal||!reviewIds.has(String(task.id))))return false;
      const deadline=task.due_at||'';
      const matchDate=!due.value||
        due.value==='today'&&deadline.slice(0,10)===localISO(new Date())||
        due.value==='overdue'&&(task.personal?TusTaskSchedule.isOverdue(task):task.status!=='done'&&localTime(deadline)<Date.now())||
        due.value==='dated'&&deadline||due.value==='none'&&!deadline;
      return (!term||key(task.title||'').includes(term)||key(task.description||'').includes(term))&&
        (!status.value||task.status===status.value)&&(!project.value||String(task.project?.id)===project.value)&&
        (!assignee.value||(assignee.value==='personal'?task.personal:task.owners.includes(assignee.value)))&&matchDate;
    }).map(task=>!task.personal&&reviewIds.has(String(task.id))?{...task,review_id:reviewIds.get(String(task.id))}:task),
      ()=>searchTasks(reviews.checked));
  }
  query.addEventListener('input',draw);
  reviews.addEventListener('change',draw);
  controls.forEach(control=>control.addEventListener('change',draw));
  draw();
}
async function taskCalendar() {
  const current=reset('تقویم کاری'),session=token,account=email;
  const active=()=>current===view&&token===session&&email===account&&!$('app').hidden;
  const personalItems=()=>tasks.map(task=>({...task,owners:[],personal:true}));
  let calendar,request=0,personalSignature='';
  const refresh=async()=>{
    const id=++request;calendar.setLoading();
    try{const result=await taskIndex();if(active()&&id===request)calendar.update(result);}
    catch{if(active()&&id===request)calendar.update({items:personalItems(),projects:[]},true);}
  };
  calendar=window.TusTaskCalendar.mount({
    panel,titleNode:panel.firstElementChild,icon:shellIcon,active,personal:personalItems,statusNames,
    personalStatus:t=>window.TusTaskPreferences?.item('personal',t.customStatus,t.status)?.name,
    hue:t=>t.personal?categoryHue(t.cat):window.TusTaskRoadmap.projectHue(t.project?.id),
    create:day=>{
      if(!active()||!window.TusTaskCalendar.parseDate(day))return;
      // The selected day becomes the due date of the new task.
      adding=true;openId=null;resetNewTask();newDue=prefilledDue=day;renderSheet();
    },
    open:t=>{
      if(!active())return;
      if(t.personal){const task=tasks.find(x=>String(x.id)===String(t.id));if(!task)return;adding=false;openId=task.id;renderSheet();}
      else if(t.project)void showProject(t.project,0,null,t.id).catch(error=>alert(error.message));
    },
    refresh
  });
  const fingerprint=()=>JSON.stringify(personalItems().map(t=>[t.id,t.title,t.status,t.customStatus,t.pri,t.due_at,t.reminderAt,t.occurrenceAt]));
  personalSignature=fingerprint();
  window.ViraCalendarRefresh=()=>{if(!active())return;const next=fingerprint();if(next!==personalSignature){personalSignature=next;calendar.draw();}};
  await refresh();
}

async function overview() {
  const current=reset('گزارش‌ها'), session=token, account=email;
  window.TusTaskReports.mount({
    panel, icon:shellIcon, call, api, personal:()=>tasks.slice(),hue:name=>categoryHue(name),preferences:()=>TusTaskPreferences.read(),
    active:()=>current===view && token===session && email===account && !$('app').hidden,
    signedIn:()=>Boolean(token&&!previewMode),
    avatar:applyDemoUserPortrait,
    openPersonal:id=>{assignedFilter=false;filter='';focus='all';showPersonal();openId=id;render();},
    openProject:project=>void showProject(project).catch(error=>alert(error.message))
  });
}
function workspaceStats(values){
  return el('div',{class:'workspace-stats'},values.map(([label,value])=>
    el('div',{class:'workspace-stat'},[node('strong',fa(value)),node('span',label)])
  ));
}
const teamPermissions = ['مدیریت اعضا','تغییر نقش','ایجاد پروژه','ویرایش پروژه','بایگانی پروژه','ارجاع وظایف','ویرایش وظایف دیگران','تکمیل وظایف','ثبت نظر','افزودن پیوست','مشاهده'];
const teamRoles=['Supervisor','Member','Viewer'];
const teamInviteRoles={admin:'Supervisor',member:'Member',viewer:'Viewer'};
const teamRoleLabels={ 'Team Manager':'مدیر تیم',Supervisor:'سرپرست',Member:'عضو',Viewer:'مشاهده‌گر',Owner:'مالک',Admin:'مدیر',User:'کاربر' };
const teamIcons={people:'گروه',code:'فنی',design:'طراحی',briefcase:'کیف',star:'ستاره'};
const teamActions={create:'ایجاد تیم',invite_member:'دعوت عضو',update:'ویرایش تیم',archive:'تغییر وضعیت تیم',add_member:'افزودن عضو',remove_member:'حذف عضو',change_member:'تغییر عضویت',change_permission:'تغییر دسترسی',change_role:'تغییر نقش کاربر',transfer:'انتقال مدیریت',link_project:'اتصال پروژه',unlink_project:'قطع ارتباط پروژه',create_project:'ایجاد پروژه'};
Object.assign(messages,{
  invalid_title:'نام تیم را وارد کنید.',invalid_members:'کاربران و نقش‌های انتخاب‌شده را بررسی کنید.',
  invalid_team:'اطلاعات تیم معتبر نیست.',archived:'تیم یا پروژه بایگانی شده است.',username:'شناسه کاربر معتبر نیست.'
});
let teamNotice='';
async function teamRequest(action,data) {
  try {return await call(action,data);}
  catch(error) {
    if(/[\u0600-\u06ff]/u.test(error.message))throw error;
    throw Error('ارتباط با سرور برقرار نشد. دوباره تلاش کنید.');
  }
}
const demoPortraitUsers = Object.freeze(["demotus", "arash_net", "nima_sys", "sara_storage", "reza_backup", "mina_ops", "ali_virtual", "narges_qa", "farhad_sec", "leila_soc", "pouya_log", "maryam_noc", "amir_fw", "roya_audit", "hamed_monitor"]);
function applyDemoUserPortrait(avatar, username) {
  const index = demoPortraitUsers.indexOf(String(username || '').trim().toLowerCase());
  if (index < 0) return false;
  avatar.classList.add('tustask-demo-user-photo');
  avatar.style.setProperty('--demo-portrait-x', (index % 5)*25+'%');
  avatar.style.setProperty('--demo-portrait-y', Math.floor(index/5)*50+'%');
  return true;
}
window.TusTaskDemoAvatar = applyDemoUserPortrait;
function currentDemoPortrait(className) {
  if (!token || previewMode) return null;
  const avatar = el('span',{class:className,'aria-hidden':'true'});
  return applyDemoUserPortrait(avatar,email) ? avatar : null;
}
let profileAvatar=null,profileAvatarRequest=0,profileAvatarSession=null;
function currentProfilePortrait(className) {
  const src=profileAvatarSession===token&&window.TusTaskProfileAvatar?.source(profileAvatar);
  if(src){return el('img',{class:className+' tus-custom-avatar',src,alt:'تصویر پروفایل'});}
  return currentDemoPortrait(className);
}
function refreshProfileAvatar() {
  refreshDemoAccountAvatar();
  window.ViraSettingsPortraitRefresh?.();
}
async function loadProfileAvatar() {
  const session=token,request=++profileAvatarRequest;
  if(profileAvatarSession!==session){profileAvatar=null;profileAvatarSession=session;}
  refreshProfileAvatar();
  if(!session||previewMode)return;
  try {
    const result=await api('avatar_get');
    if(request!==profileAvatarRequest||token!==session||!result.ok)return;
    profileAvatar=window.TusTaskProfileAvatar.source(result.j.avatar)?result.j.avatar:null;
    refreshProfileAvatar();
  } catch(_){}
}
async function setProfileAvatar(value) {
  if(!token||previewMode)throw Error('برای تغییر تصویر وارد حساب شوید.');
  const session=token,request=++profileAvatarRequest;
  const result=await api(value===null?'avatar_remove':'avatar_set',value===null?{}:{avatar:value});
  if(session!==token||request!==profileAvatarRequest)throw Error('نشست تغییر کرده است.');
  if(!result.ok)throw Error(result.j.error==='invalid_avatar'?'تصویر معتبر نیست.':'ذخیره تصویر انجام نشد؛ اتصال یا ساختار پایگاه داده را بررسی کنید.');
  if(value!==null&&!window.TusTaskProfileAvatar.source(result.j.avatar))throw Error('تصویر ذخیره‌شده قابل تأیید نیست.');
  profileAvatar=result.j.avatar||null;profileAvatarSession=session;refreshProfileAvatar();
}
function refreshDemoAccountAvatar() {
  const account=$('accountOpen');
  if (!account) return;
  account.querySelector('.demo-account-avatar')?.remove();
  const avatar=currentProfilePortrait('demo-account-avatar');
  account.classList.toggle('has-demo-account-avatar',Boolean(avatar));
  if (avatar) account.prepend(avatar);
}
const teamName=m=>m.username||('کاربر '+fa(m.user_id));
const teamRoleName=r=>teamRoleLabels[r]||r;
function teamAvatar(member) {
  const name=teamName(member);
  const tone=Array.from(name).reduce((n,c)=>n+c.codePointAt(0),0)%6;
  const avatar=el('span',{class:'team-avatar','data-tone':tone,title:name,'aria-label':name,text:Array.from(name)[0]?.toUpperCase()||'؟'});
  applyDemoUserPortrait(avatar,member.username || name);
  return avatar;
}
function teamAvatarStack(members) {
  return el('div',{class:'team-avatars','aria-label':'اعضای تیم'},members.slice(0,4).map(teamAvatar));
}
function teamBadge(archived) {
  return el('span',{class:'team-badge','data-archived':String(Boolean(Number(archived))),text:Number(archived)?'بایگانی‌شده':'فعال'});
}
function teamModal(title,label,fields,submit) {
  const dialog=projectDialog(title,label,fields,submit);
  dialog.classList.add('team-sheet');
  const cancel=el('button',{class:'ghost',type:'button',text:'انصراف',onclick:()=>{
    if(!dialog.querySelector('[type=submit]').disabled)dialog.close();
  }});
  dialog.querySelector('footer').append(cancel);
  return dialog;
}
function teamConfirm(title,message,label,submit) {
  return teamModal(title,label,[node('p',message)],submit);
}
function teamRefresh(fn) {
  Promise.resolve().then(fn).catch(error=>alert(error.message));
}
function teamRoleSelect(value='Member',roles=teamRoles) {
  const control=select('نقش عضو',roles.map(r=>[r,teamRoleName(r)]));
  control.value=value;
  return control;
}
function teamPicker(directory,{manager=false,excluded=[],single=false,roles=teamRoles}={}) {
  const selected=new Map(), known=new Map(directory.users.map(u=>[String(u.user_id),u]));
  const excludedIds=new Set(excluded.map(String));
  let managerId=String(directory.current_user_id), results=directory.users, sequence=0, timer;
  if(manager&&!known.has(managerId))known.set(managerId,{user_id:managerId});
  const search=el('input',{type:'search',placeholder:'جست‌وجوی شناسه کاربر','aria-label':'جست‌وجوی شناسه کاربر'});
  const list=el('div',{class:'team-picker-list'});
  const chosen=el('div',{class:'team-picker-chosen'});
  const managerControl=select('مدیر تیم',[]);
  const feedback=el('p',{class:'msg',role:'status'});
  function draw() {
    if(manager) {
      const current=known.get(managerId);
      const options=new Map(results.map(u=>[String(u.user_id),u]));
      if(current)options.set(managerId,current);
      managerControl.replaceChildren(...Array.from(options,([id,u])=>el('option',{value:id,text:teamName(u)})));
      managerControl.value=managerId;
    }
    list.replaceChildren(...results.filter(u=>!excludedIds.has(String(u.user_id))&&(!manager||String(u.user_id)!==managerId)).map(u=>{
      const id=String(u.user_id);
      const chip=projectChip(teamName(u),selected.has(id),()=>{
        if(selected.has(id))selected.delete(id);
        else {if(single)selected.clear();selected.set(id,{user_id:Number(id),role:roles.includes('Member')?'Member':roles[0]});}
        draw();
        list.querySelector('[data-user-id="'+id+'"]')?.focus();
      });
      chip.dataset.userId=id;
      return chip;
    }));
    if(!list.children.length)list.append(node('p','کاربری یافت نشد.'));
    chosen.replaceChildren(...Array.from(selected,([id,m])=>{
      const role=teamRoleSelect(m.role,roles);
      role.onchange=()=>{m.role=role.value;};
      return el('div',{class:'team-picked'},[teamAvatar(known.get(id)||m),node('span',teamName(known.get(id)||m)),role,
        projectIconButton('trash','حذف از انتخاب',()=>{selected.delete(id);draw();})]);
    }));
  }
  managerControl.onchange=()=>{managerId=managerControl.value;selected.delete(managerId);draw();};
  search.addEventListener('input',()=>{
    clearTimeout(timer);
    const request=++sequence, query=search.value.trim();
    timer=setTimeout(async()=>{
      try {
        const response=await teamRequest('team_directory',{query});
        if(request!==sequence)return;
        results=response.users;
        results.forEach(u=>known.set(String(u.user_id),u));
        feedback.textContent='';draw();
      } catch(error) {if(request===sequence)feedback.textContent=error.message;}
    },180);
  });
  const element=el('div',{class:'team-picker'},[
    ...(manager?[projectField('مدیر تیم',managerControl)]:[]),
    projectField('انتخاب اعضا',search),list,chosen,feedback
  ]);
  draw();
  return {element,manager:()=>Number(managerId),members:()=>Array.from(selected.values())};
}
async function teamEditor(team=null) {
  const directory=team?null:await teamRequest('team_directory',{});
  const name=el('input',{type:'text',maxlength:'190',placeholder:'نام تیم'});
  name.value=team?.title||'';
  const description=descriptionInput();
  description.value=team?.description||'';
  const color=el('input',{type:'color','aria-label':'رنگ تیم'});
  color.value=/^#[0-9a-f]{6}$/i.test(team?.color||'')?team.color:'#5477c4';
  let icon=team?.icon||'people';
  const icons=el('div',{class:'team-icon-options'});
  for(const [key,label] of Object.entries(teamIcons)) {
    const control=el('button',{type:'button',class:'team-icon-choice',title:label,'aria-label':label,'aria-pressed':String(key===icon)},[projectIcon(key)]);
    control.onclick=()=>{icon=key;for(const child of icons.children)child.setAttribute('aria-pressed',String(child===control));};
    icons.append(control);
  }
  // The creator is the manager; selected people receive invitations and join when they accept.
  const picker=directory?teamPicker(directory,{excluded:[directory.current_user_id]}):null;
  teamModal(team?'ویرایش تیم':'ایجاد تیم',team?'ذخیره تغییرات':'ایجاد تیم',[
    projectField('نام تیم',name),projectField('آیکون تیم',icons),projectField('رنگ تیم',color),
    projectField('توضیحات (اختیاری)',description),...(picker?[picker.element]:[])
  ],async()=>{
    const title=name.value.trim();
    if(!title){name.focus();throw Error('نام تیم را وارد کنید.');}
    const values={title,description:description.value.trim(),color:color.value,icon};
    if(team) {
      await teamRequest('team_update',{...values,team_id:team.team_id,archived:Number(team.archived)});
      teamNotice='تغییرات تیم ذخیره شد.';
      teamRefresh(()=>teamPage({id:team.team_id},'settings'));
    } else {
      const members=picker.members();
      await teamRequest('create_project',{...values,kind:'team',members});
      teamNotice=members.length?'تیم ایجاد شد و برای اعضای انتخاب‌شده دعوت‌نامه ارسال شد؛ پس از پذیرش به تیم می‌پیوندند.':'تیم با موفقیت ایجاد شد.';
      teamRefresh(()=>teamManagement());
    }
  });
}
function teamMainHeader(section) {
  const head=el('header',{class:'team-heading'},[
    el('div',{},[node('h2','مدیریت تیم'),node('p','مدیریت تیم‌ها، اعضا و نقش‌ها')]),
    ...(section==='teams'?[projectButton('ایجاد تیم',()=>teamEditor(),true)]:[])
  ]);
  const tabs=el('nav',{class:'team-tabs','aria-label':'بخش‌های مدیریت تیم'});
  for(const [key,label] of [['teams','تیم‌ها'],['users','کاربران'],['roles','نقش‌ها و دسترسی‌ها'],['activity','فعالیت‌ها']]) {
    const tab=projectButton(label,()=>teamManagement(key));
    tab.setAttribute('aria-current',key===section?'page':'false');tabs.append(tab);
  }
  panel.replaceChildren(head,tabs);
  if(teamNotice){panel.append(el('p',{class:'team-notice',role:'status',text:teamNotice}));teamNotice='';}
}
function teamCard(team) {
  const info=team.team_summary||{}, members=info.members||[], projects=info.projects||[];
  const icon=el('span',{class:'team-emblem'},[projectIcon(teamIcons[team.team_icon]?team.team_icon:'people')]);
  if(/^#[0-9a-f]{6}$/i.test(team.team_color||''))icon.style.setProperty('--team-color',team.team_color);
  const open=el('button',{type:'button',class:'team-card-open','aria-label':'جزئیات تیم '+team.title},[
    icon,el('span',{class:'team-card-copy'},[
      node('strong',team.title),
      node('small',fa(info.member_count||0)+' عضو · '+fa(projects.length)+' پروژه')
    ]),teamAvatarStack(members),el('span',{class:'team-chevron','aria-hidden':'true',text:'‹'})
  ]);
  open.onclick=()=>teamRefresh(()=>teamPage(team,'overview'));
  const projectNames=projects.length?projects.map(p=>p.title).join('، '):'بدون پروژه';
  const details=el('div',{class:'team-card-meta'},[
    node('span','مدیر · '+(info.manager_name||('کاربر '+fa(info.manager_id||0)))),
    el('span',{title:projectNames,text:projectNames}),teamBadge(team.team_archived)
  ]);
  const manage=projectIconButton('edit','مدیریت تیم',()=>teamPage(team,'settings'));
  const isManager=String(info.manager_id)===String(team.current_user_id);
  if(isManager)details.append(manage);
  return el('article',{class:'team-card'},[open,details]);
}
async function teamManagement(section='teams') {
  const current=reset('مدیریت تیم');panel.dataset.teamView='main';
  teamMainHeader(section);
  const {projects}=await call('projects');
  if(current!==view)return;
  const teams=projects.filter(p=>p.kind==='team');
  if(section==='teams') {
    const search=el('input',{type:'search',placeholder:'جست‌وجوی تیم','aria-label':'جست‌وجوی تیم'});
    const filter=select('وضعیت تیم',[['','همه وضعیت‌ها'],['0','فعال'],['1','بایگانی‌شده']]);
    const grid=el('div',{class:'team-grid'});
    const draw=()=>{
      const q=search.value.trim().toLocaleLowerCase('fa');
      const list=teams.filter(t=>(t.title+' '+(t.team_summary?.manager_name||'')).toLocaleLowerCase('fa').includes(q)&&(!filter.value||String(Number(t.team_archived))===filter.value));
      grid.replaceChildren(...(list.length?list.map(teamCard):[node('p','تیمی یافت نشد.')]));
    };
    search.oninput=filter.onchange=draw;
    panel.append(el('div',{class:'team-filters'},[search,filter]),grid);draw();return;
  }
  if(section==='users') {
    const data=await teamRequest('team_users');
    if(current!==view)return;
    const search=el('input',{type:'search',placeholder:'جست‌وجوی کاربران','aria-label':'جست‌وجوی کاربران'});
    const filter=select('فیلتر تیم',[['','همه تیم‌ها'],...teams.map(t=>[String(t.id),t.title])]);
    const list=el('div',{class:'team-stack'});
    const draw=()=>{
      const groups=new Map();
      for(const row of data.users) {
        const id=String(row.user_id);
        if(!groups.has(id))groups.set(id,{...row,teams:[]});
        groups.get(id).teams.push(row);
      }
      if(['Owner','Admin'].includes(data.workspace_role))for(const account of data.accounts) {
        const id=String(account.user_id);
        if(!groups.has(id))groups.set(id,{...account,teams:[]});
      }
      const accounts=new Map(data.accounts.map(a=>[String(a.user_id),a]));
      const q=search.value.trim().toLocaleLowerCase('fa');
      const rows=Array.from(groups.values()).filter(u=>teamName(u).toLocaleLowerCase('fa').includes(q)&&(!filter.value||u.teams.some(t=>String(t.team_id)===filter.value)));
      list.replaceChildren(...(rows.length?rows.map(u=>{
        const account=accounts.get(String(u.user_id));
        const actions=[];
        if(data.workspace_role==='Owner'&&account&&account.role_name!=='Owner') {
          const role=select('نقش فضای کاری',[['User','کاربر'],['Admin','مدیر']]);role.value=account.role_name;
          actions.push(role,projectButton('ثبت نقش',async()=>{await teamRequest('team_workspace_role',{user_id:Number(u.user_id),role:role.value});teamNotice='نقش کاربر ذخیره شد.';await teamManagement('users');}));
        }
        return el('article',{class:'team-row'},[teamAvatar(u),el('div',{class:'team-row-copy'},[
          node('strong',teamName(u)),node('small',u.teams.map(t=>t.team_title+' · '+teamRoleName(t.role_name)+(Number(t.active)?'':' · تعلیق')).join('، ')||'بدون عضویت تیمی')
        ]),...actions]);
      }):[node('p','کاربری یافت نشد.')]));
    };
    search.oninput=filter.onchange=draw;panel.append(el('div',{class:'team-filters'},[search,filter]),list);draw();return;
  }
  const details=await Promise.all(teams.map(t=>teamRequest('team_detail',{team_id:t.id})));
  if(current!==view)return;
  if(section==='roles') {
    panel.append(el('div',{class:'team-stack'},details.map(d=>el('article',{class:'team-row'},[
      node('strong',d.team.title),node('small',fa(d.roles.length)+' نقش'),
      projectButton('مشاهده نقش‌ها',()=>teamPage({id:d.team.team_id},'roles'))
    ]))));return;
  }
  const workspace=await teamRequest('team_users');
  if(current!==view)return;
  const activity=[...details.flatMap(d=>d.activity.map(a=>({...a,team_title:d.team.title}))),
    ...workspace.activity.map(a=>({...a,team_title:'فضای کاری'}))]
    .sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
  panel.append(teamActivityList(activity,true));
}
function teamActivityList(activity,withTeam=false) {
  return el('div',{class:'team-stack'},activity.length?activity.map(a=>el('article',{class:'team-row'},[
    projectIcon('calendar'),el('div',{class:'team-row-copy'},[
      node('strong',(teamActions[a.action]||a.action)+(withTeam?' · '+a.team_title:'')),
      node('small','کاربر '+fa(a.actor_id)+' · '+a.created_at)
    ])
  ])):[node('p','فعالیتی ثبت نشده است.')]);
}
function teamSection(title,children,action) {
  return el('section',{class:'team-section'},[
    el('header',{},[node('h3',title),...(action?[action]:[])]),...children
  ]);
}
function teamProjectRow(p) {
  const percent=Number(p.total)?Math.round(100*Number(p.completed)/Number(p.total)):0;
  const bar=el('progress',{max:'100',value:percent,'aria-label':'پیشرفت پروژه'});
  return el('div',{class:'team-project-row'},[
    projectIcon('briefcase'),el('div',{class:'team-row-copy'},[
      node('strong',p.title),el('div',{class:'team-progress'},[bar,node('small',fa(percent)+'٪')])
    ])
  ]);
}
async function teamPage(team,section='overview') {
  const current=reset('مدیریت تیم');panel.dataset.teamView='detail';
  const data=await teamRequest('team_detail',{team_id:team.id});
  if(current!==view)return;
  const t=data.team,id=t.team_id,go=s=>teamPage({id},s),mask=Number(data.permissions);
  const manager=String(t.manager_id)===String(data.current_user_id);
  const header=el('header',{class:'team-heading team-detail-heading'},[
    projectIconButton('back','بازگشت به تیم‌ها',()=>teamManagement()),
    el('div',{},[node('h2','تیم: '+t.title.replace(/^تیم\s+/u,'')),node('p','اطلاعات و مدیریت تیم')])
  ]);
  const tabs=el('nav',{class:'team-tabs','aria-label':'بخش‌های تیم'});
  for(const [key,label] of [['overview','نمای کلی'],['members','اعضا'],['projects','پروژه‌ها'],['roles','نقش‌ها'],['activity','فعالیت‌ها'],['settings','تنظیمات']]) {
    const tab=projectButton(label,()=>go(key));tab.setAttribute('aria-current',key===section?'page':'false');tabs.append(tab);
  }
  panel.replaceChildren(header,tabs);
  if(teamNotice){panel.append(el('p',{class:'team-notice',role:'status',text:teamNotice}));teamNotice='';}
  const owner=data.members.find(m=>String(m.user_id)===String(t.manager_id));
  const grantableRoles=data.roles.filter(r=>r.role_name!=='Team Manager'&&!(Number(r.permissions)&~mask)).map(r=>r.role_name);
  if(section==='overview') {
    const taskCount=data.projects.reduce((n,p)=>n+Number(p.total),0);
    const emblem=el('span',{class:'team-emblem'},[projectIcon(teamIcons[t.icon]?t.icon:'people')]);
    if(/^#[0-9a-f]{6}$/i.test(t.color||''))emblem.style.setProperty('--team-color',t.color);
    panel.append(el('section',{class:'team-section team-overview-section'},[
      el('div',{class:'team-overview'},[emblem,el('div',{class:'team-row-copy'},[node('strong',t.title),node('small',t.description||'بدون توضیحات')]),teamBadge(t.archived)]),
      el('p',{class:'team-muted',text:'مدیر تیم · '+(owner?teamName(owner):fa(t.manager_id))}),
      el('div',{class:'team-stats'},[['وظیفه',taskCount],['پروژه فعال',data.projects.filter(p=>!Number(p.archived)).length],['عضو',data.members.filter(m=>Number(m.active)).length]].map(([label,n])=>
        el('div',{},[node('strong',fa(n)),node('small',label)])))
    ]));
    panel.append(teamSection('اعضای تیم',[
      el('div',{class:'team-member-grid'},data.members.filter(m=>Number(m.active)).slice(0,6).map(m=>
        el('div',{class:'team-member-tile',title:teamName(m),'data-manager':String(m.user_id)===String(t.manager_id)},[teamAvatar(m),node('strong',teamName(m)),node('small',teamRoleName(m.role_name))])))
    ],projectButton('مشاهده همه',()=>go('members'))));
    panel.append(teamSection('پروژه‌های مرتبط',data.projects.length?data.projects.slice(0,4).map(teamProjectRow):[node('p','پروژه‌ای متصل نیست.')],projectButton('مشاهده همه',()=>go('projects'))));
  }
  if(section==='members') {
    const invitations=data.invitations||[];
    const invitableRoles=grantableRoles.filter(r=>teamRoles.includes(r));
    const add=(mask&1)&&invitableRoles.length?projectButton('دعوت عضو',async()=>{
      const directory=await teamRequest('team_directory');
      const picker=teamPicker(directory,{excluded:[...data.members.map(m=>m.user_id),...invitations.map(i=>i.user_id).filter(Boolean)],single:true,roles:invitableRoles});
      teamModal('دعوت عضو','ارسال دعوت',[picker.element],async()=>{
        const member=picker.members()[0];if(!member)throw Error('یک کاربر انتخاب کنید.');
        await teamRequest('team_member',{team_id:id,...member});teamNotice='دعوت‌نامه ارسال شد؛ کاربر پس از پذیرش به تیم می‌پیوندد.';teamRefresh(()=>go('members'));
      });
    },true):null;
    panel.append(teamSection('اعضای تیم',data.members.map(m=>{
      const fixed=String(m.user_id)===String(t.manager_id);
      const actions=[];
      if(!fixed&&(mask&2)&&grantableRoles.includes(m.role_name))actions.push(projectButton('تغییر نقش',()=>{
        const role=teamRoleSelect(m.role_name,grantableRoles);
        teamModal('تغییر نقش','ذخیره',[projectField('نقش',role)],async()=>{
          await teamRequest('team_member',{team_id:id,user_id:m.user_id,role:role.value,active:Number(m.active)});
          teamNotice='نقش ذخیره شد.';teamRefresh(()=>go('members'));
        });
      }));
      if(!fixed&&(mask&1)) {
        actions.push(projectButton(Number(m.active)?'تعلیق':'فعال‌سازی',async()=>{
          await teamRequest('team_member',{team_id:id,user_id:m.user_id,role:m.role_name,active:!Number(m.active)});
          teamNotice='وضعیت عضویت تغییر کرد.';await go('members');
        }));
        actions.push(projectButton('حذف عضو',()=>teamConfirm('حذف عضو','عضو از این تیم حذف شود؟','حذف',async()=>{
          await teamRequest('team_member',{team_id:id,user_id:m.user_id,role:'remove'});
          teamNotice='عضو حذف شد.';teamRefresh(()=>go('members'));
        })));
      }
      if(manager&&!fixed&&Number(m.active))actions.push(projectButton('انتقال مدیریت',()=>teamConfirm('انتقال مدیریت','مدیریت این تیم منتقل شود؟','انتقال',async()=>{
        await teamRequest('team_transfer',{team_id:id,user_id:m.user_id});teamNotice='مدیریت تیم منتقل شد.';teamRefresh(()=>go('members'));
      })));
      return el('article',{class:'team-row'},[teamAvatar(m),el('div',{class:'team-row-copy'},[
        node('strong',teamName(m)),node('small',teamRoleName(m.role_name)+(Number(m.active)?'':' · تعلیق'))
      ]),el('div',{class:'team-row-actions'},actions)]);
    }),add));
    if(invitations.length)panel.append(teamSection('دعوت‌های در انتظار',invitations.map(i=>{
      const who={user_id:i.user_id,username:i.username||(i.user_id?null:'لینک دعوت')};
      return el('article',{class:'team-row'},[teamAvatar(who),el('div',{class:'team-row-copy'},[
        node('strong',teamName(who)),node('small',teamRoleName(teamInviteRoles[i.role]||'Member')+' · در انتظار پذیرش')
      ]),el('div',{class:'team-row-actions'},[projectButton('لغو دعوت',()=>teamConfirm('لغو دعوت','این دعوت‌نامه لغو شود؟','لغو دعوت',async()=>{
        await teamRequest('revoke',{project_id:id,invitation_id:Number(i.id)});teamNotice='دعوت‌نامه لغو شد.';teamRefresh(()=>go('members'));
      }))])]);
    })));
  }
  if(section==='projects') {
    const assign=mask&4?projectButton('افزودن پروژه',async()=>{
      const {projects}=await call('projects');
      const eligible=projects.filter(p=>p.kind==='project'&&p.role==='admin'&&!Number(p.project_archived)&&!data.projects.some(x=>String(x.id)===String(p.id)&&Number(x.linked)));
      const choice=select('پروژه',[['','انتخاب پروژه'],...eligible.map(p=>[String(p.id),p.title])]);
      teamModal('انتخاب پروژه','اتصال',[projectField('پروژه واجد شرایط',choice)],async()=>{
        if(!choice.value)throw Error('پروژه را انتخاب کنید.');
        await teamRequest('team_link',{team_id:id,project_id:Number(choice.value)});teamNotice='پروژه متصل شد.';teamRefresh(()=>go('projects'));
      });
    },true):null;
    panel.append(teamSection('پروژه‌های مرتبط',data.projects.map(p=>el('article',{class:'team-linked'},[
      teamProjectRow(p),el('div',{class:'team-row-actions'},[
        projectButton('مشاهده پروژه',async()=>{
          const {projects}=await call('projects');
          const project=projects.find(x=>x.kind==='project'&&String(x.id)===String(p.id));
          if(!project)throw Error('پروژه در دسترس نیست.');
          await showProject(project);
        }),
        ...(p.can_unlink?[projectButton('قطع ارتباط',()=>teamConfirm('قطع ارتباط','ارتباط پروژه با تیم قطع شود؟','قطع ارتباط',async()=>{
          await teamRequest('team_link',{team_id:id,project_id:p.id,remove:true});teamNotice='ارتباط پروژه قطع شد.';teamRefresh(()=>go('projects'));
        }))]:[])
      ])
    ])),assign));
  }
  if(section==='roles') {
    const roleEditor=(existing=null)=>{
      const name=el('input',{type:'text',maxlength:'64'});
      if(existing){name.value=existing.role_name;name.readOnly=true;}
      const checks=teamPermissions.map((label,i)=>{
        const input=el('input',{type:'checkbox'});
        input.checked=Boolean(Number(existing?.permissions||0)&(1<<i));
        input.disabled=!(mask&(1<<i));
        return {input,field:el('label',{class:'team-check'},[input,node('span',label)])};
      });
      teamModal('ثبت نقش','ثبت نقش',[projectField('نام نقش',name),...checks.map(c=>c.field)],async()=>{
        if(!name.value.trim())throw Error('نام نقش را وارد کنید.');
        await teamRequest('team_role',{team_id:id,role_name:name.value.trim(),permissions:checks.reduce((n,c,i)=>n+(c.input.checked?1<<i:0),0)});
        teamNotice='نقش ذخیره شد.';teamRefresh(()=>go('roles'));
      });
    };
    const rows=data.roles.map(r=>el('article',{class:'team-role-row'},[
      node('strong',teamRoleName(r.role_name)),node('small',teamPermissions.filter((_,i)=>Number(r.permissions)&(1<<i)).join('، ')),
      ...(mask&2&&!['Team Manager',...teamRoles].includes(r.role_name)&&!(Number(r.permissions)&~mask)?[projectButton('ویرایش نقش',()=>roleEditor(r))]:[])
    ]));
    const edit=mask&2?projectButton('نقش سفارشی',()=>roleEditor()):null;
    panel.append(teamSection('نقش‌ها و دسترسی‌ها',rows,edit));
  }
  if(section==='activity')panel.append(teamSection('تاریخچه فعالیت', [teamActivityList(data.activity)]));
  if(section==='settings') {
    panel.append(teamSection('تنظیمات تیم',[
      node('p','نام تیم · '+t.title),node('p','مدیر · '+(owner?teamName(owner):fa(t.manager_id))),teamBadge(t.archived),
      ...(manager?[el('div',{class:'team-row-actions'},[
        projectButton('ویرایش تیم',()=>teamEditor(t),true),
        projectButton(Number(t.archived)?'بازگردانی تیم':'بایگانی تیم',()=>teamConfirm('تغییر وضعیت','وضعیت تیم تغییر کند؟','تأیید',async()=>{
          await teamRequest('team_update',{team_id:id,title:t.title,description:t.description||'',color:t.color,icon:t.icon,archived:!Number(t.archived)});
          teamNotice='وضعیت تیم تغییر کرد.';teamRefresh(()=>go('settings'));
        })),
        projectButton('حذف تیم',()=>teamConfirm('حذف تیم','تیم و عضویت‌های آن برای همیشه حذف می‌شوند. پروژه‌های مرتبط باقی می‌مانند.','حذف تیم',async()=>{
          await teamRequest('team_delete',{team_id:id});teamNotice='تیم حذف شد.';teamRefresh(()=>teamManagement());
        }))
      ])]:[])
    ]));
  }
}
async function home(kind = 'project') {
  if(kind==='team')return teamManagement();
  return projectHome(kind==='workflow'?{kind:'workflow'}:undefined);
}
function projectButton(text, action, primary = false) {
  const control = button(text, action);
  control.className = primary ? 'add' : 'ghost';
  control.type = 'button';
  return control;
}
const projectPriorities = {normal:'عادی',important:'مهم',urgent:'ضروری'};
const stagePriorityBadges = {
  normal:['پایین','priorityLow'],
  important:['متوسط','priorityMedium'],
  urgent:['بالا','priorityHigh']
};
function priorityDot(priority){
  const label='اولویت '+projectPriorities[priority];
  return el('span',{class:'project-stage-priority','data-priority':priority,role:'img','aria-label':label,title:label});
}
const projectIcons = {
  back:'<path d="m9 6 6 6-6 6M4 12h11"/>',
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
  return dialog;
}
const {approvalCall,approvalNotifications,openTaskApproval,openApprovalSettings}=window.TusTaskApproval({
  api,getToken:()=>token,isPreview:()=>previewMode,messages,node,el,select,projectButton,projectField,projectDialog,stampDate,statusNames,fa
});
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
let suspendedProjectDraft=null;
function newProject(current, teams) {
  if(projectFormAvailable()&&window.ViraProjectDraft){
    const state=suspendedProjectDraft;suspendedProjectDraft=null;
    window.ViraProjectDraft.open({el,node,field:projectField,dialog:projectDialog,due:projectDue,
      icon:projectIcon,button:projectButton,call,teams,createFile:encodeProjectFile,state,
      onTeam:draft=>{
        suspendedProjectDraft=draft;
        teamRefresh(async()=>{await teamManagement();await teamEditor();});
      },
      onCreated:(id,payload,file)=>{
        suspendedProjectDraft=null;
        if(current===view)void showProject({id,title:payload.title,kind:'project',role:'admin',due_at:payload.due_date,
          category:payload.category,priority:payload.priority,description:payload.description,attachment_name:file?.name})
          .catch(error=>alert(error.message));
      }
    });
    return;
  }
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
// One project at a time as a full roadmap; the button on each card chooses which one.
let roadmapPick=null;
function projectRoadmap(list,projects,cards,current) {
  if(!projects.length||!window.TusTaskRoadmap)return;
  const picks=projects.map((item,index)=>{
    const pick=el('button',{type:'button',class:'rd-pick',title:'نمایش نقشه راه «'+item.title+'» در همین صفحه',onclick:()=>{roadmapPick=item.id;paint();}},[document.createTextNode('نقشه راه')]);
    const wrap=el('div',{class:'rd-project-card'});cards[index].before(wrap);wrap.append(cards[index],pick);
    return pick;
  });
  const facts=el('dl',{class:'rd-facts'}),plan=el('div',{class:'rd-plan'});
  const paint=()=>{
    const project=projects.find(item=>String(item.id)===String(roadmapPick))||projects[0],model=cachedRoadmap(project),road=window.TusTaskRoadmap;
    picks.forEach((pick,index)=>pick.setAttribute('aria-pressed',String(projects[index]===project)));
    facts.style.setProperty('--h',road.projectHue(project.id));facts.hidden=!model;
    if(model){
      const now=model.lanes.find(lane=>lane.current)||model.lanes.find(lane=>lane.progress<100);
      facts.replaceChildren(...[['پیشرفت',fa(model.progress)+'٪'],['فاز جاری',now?now.title:model.lanes.length?'تمام شده':'—'],['تحویل',model.end?road.dayMonth(model.end):'—'],['اعضا',fa(model.members.length)]]
        .map(([label,value])=>el('div',{},[el('dt',{text:label}),el('dd',{text:value})])));
    }
    plan.replaceChildren(roadmapChart([project],true));
  };
  list.after(el('section',{class:'rd-project','aria-label':'نقشه راه پروژه'},[facts,plan]));
  paint();
  void loadRoadmaps(projects,current).then(()=>{if(current())paint();});
}
async function projectHome(restore) {
  const current = reset(workspaceNames.project, restore);
  panel.dataset.projectView = 'list';
  let teams=[];
  const create = projectButton(suspendedProjectDraft?'ادامه پیش‌نویس پروژه':'پروژهٔ جدید',()=>newProject(current,teams),true);
  create.disabled=true;
  const list = el('div', {class:'project-list','aria-busy':'true'}, [el('p', {role:'status',text:'در حال بارگیری پروژه‌ها…'})]);
  panel.append(create, list);
  try {
    const {projects} = await call('projects');
    if (current !== view) return;
    teams=projects.filter(item=>item.kind==='team'&&['admin','member'].includes(item.role));
    create.disabled=false;
    const visible = projects.filter(project => project.kind === 'project');
    const savedProject = restore && projects.find(project => ['project','workflow'].includes(project.kind) && String(project.id) === String(restore.projectId));
    if (savedProject) {
      try {
        await showProject(savedProject, restore.tab);
      } catch {
        if (view === current + 1) return projectHome();
      }
      return;
    }
    rememberWorkspace('projects');
    const cards = visible.map(project => {
      const card = projectButton('', () => showProject(project));
      card.classList.add('project-card');
      const priority=project.priority||'normal';
      const date=project.due_at?projectDateLabel(project.due_at):'';
      card.dataset.priority=priority;
      if(typeof projectRoadmap==='function')card.style.setProperty('--h',window.TusTaskRoadmap.projectHue(project.id));
      card.title='اولویت '+projectPriorities[priority];
      card.setAttribute('aria-label',[project.title,date,card.title].filter(Boolean).join('، '));
      const details=el('span',{class:'workspace-card-details'},[node('strong',project.title)]);
      const meta=[project.category,date].filter(Boolean).join(' · ');
      if(meta)details.append(node('small',meta));
      card.append(el('span',{class:'workspace-icon','aria-hidden':'true'},[shellIcon('projects')]),details,priorityDot(priority));
      return card;
    });
    list.replaceChildren(...(cards.length ? cards : [node('p','هنوز پروژه‌ای ندارید.')]));
    if(typeof projectRoadmap==='function')projectRoadmap(list,visible,cards,()=>current===view);
    // Preserve legacy process workspaces without a separate main-navigation page.
    const processes=projects.filter(project=>project.kind==='workflow');
    const flowList=el('div',{class:'workspace-list'});
    for(const process of processes)flowList.append(projectButton(process.title+' · '+roles[process.role],()=>showProject(process)));
    if(!processes.length)flowList.append(node('p','هنوز فرایندی ثبت نشده است.'));
    const flowActions=el('div',{class:'project-actions'},[
      projectButton('فرایند جدید',async()=>{
        const title=prompt('عنوان');
        if(!title?.trim())return;
        const {id}=await call('create_project',{title,kind:'workflow'});
        if(current===view)await showProject({id,title,kind:'workflow',role:'admin'});
      },true),
      projectButton('دعوت‌نامه‌ها',invites),
      projectButton('شناسهٔ کاربری برای دعوت',async()=>{
        const username=prompt('شناسهٔ انگلیسی، ۳ تا ۳۲ حرف، عدد یا زیرخط');
        if(username?.trim())await call('profile',{username});
      })
    ]);
    const flows=el('details',{class:'project-processes'},[node('summary','فرایندها'),flowActions,flowList]);
    flows.open=restore?.kind==='workflow';
    panel.append(flows);
  } catch (error) {
    if (current !== view) return;
    list.replaceChildren(el('p', {role:'status',text:error.message}), projectButton('تلاش دوباره', () => projectHome(restore)));
  } finally { list.removeAttribute('aria-busy'); }
}
function statusControl(task, refresh, workflow=task.workflow) {
  const options=Array.isArray(workflow)?workflow:null;
  const choice=options?TusTaskPreferences.choice(options,task.custom_status_id,task.status):null;
  const control = select('وضعیت وظیفه', options?options.filter(x=>x.type!=='done'||!task.approval_required||task.status==='done').map(x=>[x.id,x.name]):
    Object.entries(statusNames).filter(([status])=>status!=='done'||!task.approval_required||task.status==='done'));
  control.value = choice?.id||task.status;
  const row = node('div');
  row.append(control, button('ثبت وضعیت', async () => {
    const picked=options?.find(x=>x.id===control.value);
    await call('status', {task_id: task.id, status: picked?.type||control.value,...(picked?{custom_status_id:picked.id}:{})});
    await refresh();
  }));
  if (Number(task.blocked)||task.approval_pending) {
    control.disabled = true;
    row.lastChild.disabled = true;
    row.prepend(node('p',task.approval_pending?'در انتظار تأیید':'در انتظار تکمیل پیش‌نیازها'));
  }
  return row;
}
function projectPerson(member,name,portrait) {
  const fullName=name(member);
  const avatar=el('span',{class:'project-detail-avatar','aria-hidden':'true',text:Array.from(fullName.trim())[0]||'؟'});
  if(!applyDemoUserPortrait(avatar,member.username || fullName) && portrait!=null){
    avatar.classList.add('project-demo-portrait');
    avatar.style.setProperty('--portrait-x', (portrait%3)*50+'%');
    avatar.style.setProperty('--portrait-y', Math.floor(portrait/3)*50+'%');
  }
  return el('span',{class:'project-detail-person',title:fullName},[
    avatar,
    el('span',{class:'project-detail-person-name',text:fullName})
  ]);
}
function projectStageTable(table,members,name,addStage) {
  const rows=Array.from(table.children);
  const search=el('input',{type:'search',placeholder:'جست‌وجوی مراحل پروژه…','aria-label':'جست‌وجوی مراحل پروژه'});
  const status=select('وضعیت مرحله',[['','همهٔ وضعیت‌ها'],...Object.entries(statusNames)]);
  const priority=select('اولویت مرحله',[['','همهٔ اولویت‌ها'],...Object.entries(projectPriorities)]);
  const owner=select('مسئول مرحله',[['','همهٔ مسئولان'],...members.map(member=>[member.user_id,name(member)])]);
  const deadline=select('موعد مرحله',[['','همهٔ موعدها'],['overdue','عقب‌افتاده'],['dated','دارای موعد'],['undated','بدون موعد']]);
  const sort=select('مرتب‌سازی مراحل',[['due','نزدیک‌ترین موعد'],['original','ترتیب ثبت'],['title','عنوان مرحله']]);
  const filter=el('details',{class:'project-detail-menu'},[
    el('summary',{title:'فیلتر مراحل','aria-label':'فیلتر مراحل'},[shellIcon('filter'),node('span','فیلتر')]),
    el('div',{class:'project-detail-filters'},[status,priority,owner,deadline])
  ]);
  const head=el('div',{class:'project-stage-columns project-stage-head'},
    ['عنوان مرحله','مسئولان','وضعیت','اولویت','موعد انجام','پومودورو','عملیات'].map(label=>node('strong',label)));
  const empty=el('p',{class:'project-stage-empty',role:'status'});
  const footer=el('div',{class:'project-stage-footer'},[
    ...(addStage?[projectButton('افزودن مرحله',()=>addStage.click())]:[])
  ]);
  const count=node('span');
  footer.append(count);
  function update(){
    const query=search.value.trim().toLocaleLowerCase('fa');
    const today=localISO(new Date());
    const matching=rows.filter(row=>{
      const stage=row.dataset;
      return stage.stageSearch.toLocaleLowerCase('fa').includes(query)
        && (!status.value||stage.stageStatus===status.value)
        && (!priority.value||stage.stagePriority===priority.value)
        && (!owner.value||row.stageOwnerIds.includes(owner.value))
        && (!deadline.value|| (deadline.value==='undated'?!stage.stageDue
          :Boolean(stage.stageDue)&&(deadline.value==='dated'||(stage.stageStatus!=='done'&&stage.stageDue.slice(0,10)<today))));
    });
    if(sort.value==='due')matching.sort((a,b)=>(a.dataset.stageDue||'9999').localeCompare(b.dataset.stageDue||'9999'));
    if(sort.value==='title')matching.sort((a,b)=>a.querySelector('h4').textContent.localeCompare(b.querySelector('h4').textContent,'fa'));
    head.hidden=!matching.length;
    empty.hidden=Boolean(matching.length);
    empty.textContent=rows.length?'مرحله‌ای با این فیلترها پیدا نشد.':'هنوز مرحله‌ای برای این پروژه ثبت نشده است.';
    count.textContent=fa(matching.length)+' مرحله';
    table.replaceChildren(head,...matching,empty,footer);
  }
  search.oninput=update;
  for(const control of [status,priority,owner,deadline,sort])control.onchange=update;
  table.before(el('div',{class:'project-stage-tools'},[search,el('div',{class:'project-stage-sort'},[shellIcon('sort'),sort]),filter]));
  update();
  return id=>{
    const selector=`[data-timeline-task="${id}"]`;
    if (!table.querySelector(selector)) {
      for (const control of [search,status,priority,owner,deadline]) control.value='';
      update();
    }
    return table.querySelector(selector);
  };
}
let membersNotice=null;
async function showProject(project, initialTab=0, treeState=null, focusTaskId=null) {
  const current = reset(project.title);
  panel.style.setProperty('--rd-h',window.TusTaskRoadmap.projectHue(project.id));
  const isProject = project.kind === 'project';
  const mergedStructure=isProject&&projectFormAvailable();
  if (isProject) {
    activateShell('projects');
    panel.dataset.projectView = 'detail';
    rememberWorkspace('projects', project.id, initialTab);
  } else if(project.kind==='workflow') {
    activateShell('projects');
    rememberWorkspace('projects',project.id,0);
  }
  const project_id = project.id;
  let admin = project.role === 'admin';
  const [{tasks, dependencies, assignments, workflow:projectWorkflow, pending_assignments = [], declined_assignments = []}, {members}, structure] = await Promise.all([
    call('tasks', {project_id}), call('members', {project_id}),
    isProject ? api('project_structure_get',{project_id}).then(result=>result.ok ? result.j : null).catch(()=>null) : null
  ]);
  const access=isProject?await call('project_access',{project_id}):null;
  if (current !== view) return;
  const childTasks=new Map(), structureTasks=new Map();
  for(const item of structure?.tasks||[]){
    structureTasks.set(String(item.id),item);
    if(item.parent_id==null)continue;
    const key=String(item.parent_id);
    if(!childTasks.has(key))childTasks.set(key,[]);
    childTasks.get(key).push(item);
  }
  const stageTasks=tasks.filter(task=>!isProject||(task.parent_id==null&&
    (!mergedStructure||!Number(structureTasks.get(String(task.id))?.is_milestone??task.is_milestone))));
  const displayStructure=mergedStructure&&structure
    ?{...structure,tasks:structure.tasks.filter(task=>!Number(task.is_milestone))}:structure;
  if(isProject){
    project={...project,permissions:access.permissions,archived:access.archived,current_user_id:access.current_user_id};
    admin=admin&&!access.archived;
  }
  const canEdit=isProject&&!access.archived&&Boolean(Number(access.permissions)&64);
  const canAssign=isProject&&!access.archived&&Boolean(Number(access.permissions)&32);
  const canComplete=isProject&&!access.archived&&Boolean(Number(access.permissions)&128);
  const refresh = () => Promise.all([showProject(project), refreshAssigned()]);
  const name = member => member.display_name || member.username || 'کاربر ' + member.user_id;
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
  const navigation = isProject ? el('div', {class:'project-actions project-detail-actions'}) : panel;
  const menu = isProject ? el('details',{class:'project-detail-menu'},[
    el('summary',{'aria-label':'مدیریت پروژه',title:'مدیریت پروژه'},[shellIcon('more')]),navigation
  ]) : null;
  const attachments=el('div',{class:'project-detail-attachments'});
  const actionButton = isProject ? projectButton : button;
  const back=actionButton('بازگشت به '+workspaceNames[project.kind],()=>home(project.kind));
  let openMembers;
  if(isProject&&admin)navigation.append(projectButton('اعضا و دسترسی',()=>{menu.open=false;openMembers();}));
  if(isProject&&admin&&structure)navigation.append(projectButton('گردش تأیید',()=>openApprovalSettings(project,members,
    structure,()=>showProject(project,initialTab))));
  if(!isProject)panel.append(back);
  if(!isProject&&project.due_at)panel.append(node('p','مهلت: '+fa(project.due_at.slice(0,10))));
  if(isProject&&project.attachment_name)attachments.append(projectButton('دریافت پیوست · '+project.attachment_name,()=>downloadProjectFile(project_id)));
  if(isProject&&(Number(access.permissions)&16))navigation.append(projectButton(access.archived?'بازگردانی پروژه':'بایگانی پروژه',async()=>{
    if(confirm(access.archived?'پروژه بازگردانی شود؟':'پروژه بایگانی شود؟')){
      await call('project_archive',{project_id,archived:!access.archived});await showProject(project);
    }
  }));
  if(isProject&&!access.archived&&!admin&&(Number(access.permissions)&8)){
    const description=descriptionInput(project.description);
    navigation.append(el('details',{class:'project-settings'},[node('summary','ویرایش پروژه'),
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
    attachments.append(el('div',{class:'project-actions'},[file,choose,filename,upload]));
  }
  let addStage,openNewStage,projectTree;
  if(canEdit&&!admin)addStage=projectButton('مرحلهٔ جدید',()=>{
    const title=el('input',{type:'text','aria-label':'عنوان مرحله',maxlength:'190'});
    const description=descriptionInput();
    projectDialog('مرحلهٔ جدید','ثبت',[projectField('عنوان',title),projectField('توضیحات',description)],async()=>{
      if(!title.value.trim())throw Error('عنوان مرحله را وارد کنید.');
      await call('create_task',{project_id,title:title.value.trim(),description:description.value.trim()});await refresh();
    });
  },true);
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
      const settings=el('details',{},[node('summary','ویرایش پروژه'),
        projectField('توضیحات پروژه',description),projectButton('ذخیرهٔ توضیحات',async()=>{
          const value=description.value.trim();
          await call('project_description',{project_id,description:value});
          await showProject({...project,description:value});
        })]);
      navigation.append(settings,el('details',{class:'project-settings'},[node('summary','تنظیمات پروژه'),due.field]));
    }
    else panel.append(due,saveDue);
    if(isProject&&projectFormAvailable())addStage=projectButton('مرحلهٔ جدید',()=>openNewStage?.(),true);
    else if(isProject)addStage=projectButton('مرحلهٔ جدید',()=>{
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
    },true);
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
  const completed = stageTasks.filter(task => (structureTasks.get(String(task.id))?.effective_status||task.status) === 'done').length;
  const percentage = structure?.project.progress ?? (stageTasks.length ? Math.round(completed / stageTasks.length * 100) : 0);
  const progress = node('p', 'پیشرفت پروژه: ' + fa(percentage) + '٪ · ' + fa(completed) + ' از ' + fa(tasks.length));
  const stageList=el('section',{class:'project-stage-table','aria-label':'مراحل پروژه'});
  const demoPortraits=new Map();
  if (String(project_id)===document.querySelector('meta[name="viratask-local-demo-project"]')?.content
      && project.title==='بازطراحی وب‌سایت سازمانی') {
    [...members].sort((a,b)=>a.user_id-b.user_id).forEach((member,index)=>demoPortraits.set(String(member.user_id),index%9));
  }
  const person=member=>projectPerson(member,name,demoPortraits.get(String(member.user_id)));
  let revealStage;
  if (isProject) {
    const heading=panel.querySelector('h2');
    const status=el('span',{class:'project-detail-status',text:access.archived?'بایگانی‌شده':'فعال'});
    const identity=el('div',{class:'project-detail-identity'},[
      shellIcon('projects'),el('div',{},[heading,el('p',{},[
        ...(project.category?[node('span',project.category)]:[]),status
      ])])
    ]);
    back.classList.add('project-detail-back');
    back.textContent='پروژه‌ها';
    back.prepend(shellIcon('projects'));
    const breadcrumb=el('nav',{class:'project-detail-breadcrumb','aria-label':'مسیر پروژه'},[back,node('span',' / جزئیات پروژه')]);
    const toolbar=el('div',{class:'project-detail-header'},[identity,...(addStage?[addStage]:[]),...(navigation.childElementCount||admin?[menu]:[])]);
    if(admin){
      const remove=projectDelete(project);
      remove.append(node('span','حذف پروژه'));
      navigation.append(remove);
    }
    const stats=[
      ['پیشرفت پروژه',fa(percentage)+'٪','reports'],
        ['مراحل تکمیل‌شده',fa(completed)+' از '+fa(stageTasks.length),'tasks'],
      ['مهلت پروژه',project.due_at?projectDateLabel(project.due_at):'—','calendar'],
        ['مراحل باقی‌مانده',fa(stageTasks.length-completed),'projects']
    ];
    const ring=el('span',{class:'project-summary-ring','aria-hidden':'true'});
    ring.style.setProperty('--project-percent',percentage+'%');
    const summary=el('div',{class:'project-detail-stats'},stats.map(([label,value,icon],index)=>
      el('div',{},[shellIcon(icon),...(index===0?[ring]:[]),el('div',{},[node('span',label),node('strong',value)])])
    ));
    const meter=el('div',{class:'project-detail-progress'},[
      node('strong','پیشرفت کلی پروژه'),node('b',fa(percentage)+'٪'),
      el('progress',{value:percentage,max:100,'aria-label':'پیشرفت پروژه'})
    ]);
    const overview=el('div',{class:'project-detail-pane'},[
      el('h3',{class:'project-overview-description',text:'توضیحات پروژه'}),
      el('p',{class:'project-description project-overview-description',text:project.description||'توضیحی ثبت نشده است.'})
    ]);
    const ganttHost=el('div',{class:'project-gantt-host'});
    overview.append(ganttHost);
    if(!attachments.childElementCount)attachments.append(node('p','پیوستی ثبت نشده است.'));
    const memberChange=async(action,data,notice)=>{
      const result=await activityCall('v2_'+action,data);
      membersNotice={project_id,text:notice};
      void Promise.all([showProject(project,3),refreshAssigned()]).catch(error=>alert(error.message));
      return result;
    };
    const memberTab=window.TusTaskMembers.create({
      el,fa,members,name,roles,statusNames,canManage:admin,dateLabel:projectDateLabel,dialog:projectDialog,
      currentUserId:project.current_user_id,notice:membersNotice?.project_id===project_id?membersNotice.text:'',
      tasks:tasks.map(task=>{
        const item=structureTasks.get(String(task.id));
        return {id:task.id,title:task.title,milestone:Boolean(Number(item?.is_milestone??task.is_milestone)),
          status:item?.effective_status||task.status,label:item?.custom_status_name||task.custom_status_name,
          due:item?.effective_end||task.due_at,completedAt:task.completed_at};
      }),
      assignments,avatar:member=>person(member).firstChild,
      avatarSource:value=>window.TusTaskProfileAvatar.source(value),
      avatars:async user_ids=>(await activityCall('project_activity_avatars',{user_ids})).avatars,
      invitations:async()=>(await activityCall('v2_project_invitations')).invitations,
      invite:data=>activityCall('v2_invite',data),
      revoke:invitation_id=>activityCall('v2_revoke',{invitation_id}),
      changeRole:(user_id,role,notice)=>memberChange('member_access',{user_id,role},notice),
      remove:(user_id,notice)=>memberChange('member_access',{user_id,role:'remove'},notice)
    });
    membersNotice=null;
    const activity=window.TusTaskActivity.create({
      el,fa,dateLabel:projectDateLabel,demoAvatar:applyDemoUserPortrait,
      avatarSource:value=>window.TusTaskProfileAvatar.source(value),
      avatars:async user_ids=>(await activityCall('project_activity_avatars',{user_ids})).avatars,
      request:filters=>activityCall('project_activity_get',filters)
    });
    async function activityCall(action,data) {
      const session=token,result=await api(action,{project_id,...data});
      if(token!==session)throw Error('نشست کاربری تغییر کرد');
      if(!result.ok)throw Object.assign(Error(messages[result.j.error]||(action.startsWith('v2_')?'عملیات انجام نشد. دوباره تلاش کنید.':'دریافت فعالیت‌ها ممکن نشد.')),{code:result.j.error});
      return result.j;
    }
    const stages=el('div',{class:'project-detail-stages'});
    const tabs=el('div',{class:'project-detail-tabs',role:'group','aria-label':'بخش‌های پروژه'});
    const timeline=el('section',{class:'project-timeline-pane'});
    overview.append(timeline);
    const phasePane=el('section',{class:'project-structure-pane'});
    const panes=[stages,overview,attachments,memberTab.element,activity.element,
      null,phasePane];
    const tabButtons=['مراحل پروژه','نمای کلی','پیوست‌ها','اعضا','فعالیت‌ها',null,'ساختار پروژه'].map((label,index)=>
      label && shellButton(label,['tasks','reports','projects','team','activity',null,'projects'][index],()=>activate(index))
    );
    function renderRegister(pane,title,items,empty) {
      pane.append(node('h3',title));
      if (!items.length) pane.append(node('p',empty));
      else pane.append(el('ul',{},items.map(item=>el('li',{},[
        node('strong',item.title),node('span',item.end ? projectDateLabel(item.end) : 'بدون تاریخ'),
        node('span',item.progress == null ? 'نامشخص' : fa(item.progress)+'٪')
      ]))));
    }
    let activeTab=initialTab;
    function activate(index){
      const desktop=desktopProject.matches;
      index = mergedStructure&&index===0 ? 6 : index;
      index = index===5 || index>=7 || (!projectFormAvailable() && index===6) ? 1 : index;
      ganttHost.hidden=desktop;
      timeline.hidden=!desktop;
      const previousTab=activeTab;
      activeTab=index;
      rememberWorkspace('projects', project_id, index);
      panel.classList.toggle('project-timeline-active',desktop && index===1);
      panes.forEach((pane,i)=>{
        if(pane) pane.hidden=i!==index;
        tabButtons[i]?.setAttribute('aria-pressed',String(i===index));
      });
      if(index===3)memberTab.load();
      if(index===4)activity.load(previousTab!==4);
      const gantt=window.ViraProjectGantt;
      if(index===1&&!desktop&&!ganttHost.firstChild){
        ganttHost.append(displayStructure&&gantt ? gantt.render(displayStructure,members)
          : node('p','زمان‌بندی پروژه دریافت نشد.'));
      }
      if(index===1&&desktop&&!timeline.firstChild){
        timeline.append(displayStructure&&gantt ? gantt.renderTimeline(displayStructure,members,(id,edit)=>{
          if(mergedStructure){
            activate(6);
            if(projectTree)void projectTree.load().then(()=>projectTree.reveal(id,edit));
            return;
          }
          activate(0);
          const match=revealStage?.(id);
          const editButton=match?.querySelector('button[aria-label="ویرایش"]');
          if (edit && editButton && editButton.getAttribute('aria-expanded')!=='true') editButton.click();
          match?.scrollIntoView({block:'center'});
          if (!editButton || !edit) match?.querySelector('button')?.focus({preventScroll:true});
        },canEdit) : node('p','زمان‌بندی پروژه دریافت نشد.'));
      }
      if(index===6&&!phasePane.firstChild){
        if(!structure||!window.ViraProjectTree){
          phasePane.append(node('p','ساختار پروژه دریافت نشد.'),projectButton('تلاش دوباره',()=>showProject(project,6)));
        }else{
          const state=treeState||{expanded:new Set(),initialized:false};
          const tree=window.ViraProjectTree.create({project:{...project,current_user_id:project.current_user_id||structure.project.owner_id},
            members:structure.assignment_members||members,formTeamId:structure.form_team_id,formatDate:projectDateLabel,dateControl:projectDue,
            canEdit,canAssign,canComplete,state,pendingAssignments:pending_assignments,
            canManageDependencies:admin,openComments:task=>openStageComments(project,task),
            openApproval:task=>openTaskApproval(project_id,task.id,()=>showProject(project,6,state)),
            focusButton:task=>window.ViraFocus?.taskButton({kind:'project',id:task.id,projectId:project_id,title:task.title}),
            field:projectField,dialog:projectDialog,button:projectButton,
            request:async(action,payload)=>{
              const result=await api(action,payload);
              if(!result.ok){const error=Error(messages[result.j.error]||'خطا در انجام عملیات');error.code=result.j.error;throw error;}
              return result.j;
            },
            onChange:next=>Promise.all([showProject(project,6,next),refreshAssigned()])
          });
          projectTree=tree;phasePane.append(tree.element);void tree.load();
        }
      }
    }
    openMembers=()=>activate(3);
    openNewStage=async()=>{
      activate(6);
      if(projectTree){await projectTree.load();projectTree.addStage();}
    };
    function syncTabs() {
      if(current!==view)return;
      if(mergedStructure!==projectFormAvailable()){
        void showProject(project,projectFormAvailable()?6:0,treeState);
        return;
      }
      const desktop=desktopProject.matches;
      const order=mergedStructure?(desktop?[1,6,4,2,3]:[6,1,2,3,4])
        :desktop?[1,0,4,2,3]:[0,1,2,3,4];
      const attachmentLabel=desktop?'مستندات':'پیوست‌ها';
      tabButtons[2].querySelector('.vt-label').textContent=attachmentLabel;
      tabButtons[2].setAttribute('aria-label',attachmentLabel);
      tabButtons[2].title=attachmentLabel;
      tabs.replaceChildren(...order.map(index=>tabButtons[index]));
      if(desktop) headerProjectPath.replaceChildren(breadcrumb);
      else panel.prepend(breadcrumb);
      if(!desktop) timeline.querySelector('dialog[open]')?.close();
      activate(activeTab);
    }
    syncProjectTabs=syncTabs;
    panel.prepend(toolbar,summary,meter,tabs,...panes.filter(Boolean));
    syncTabs();
    if(!structure&&tasks.some(task=>task.parent_id!=null)){
      stages.append(node('p','زیرکارها دریافت نشدند.'),projectButton('تلاش دوباره',()=>showProject(project)));
    }
    stages.append(stageList);
  } else panel.append(progress);
  for (const task of (mergedStructure?[]:stageTasks)) {
    const row = node('section');
    if (isProject) row.className = 'project-task';
    const task_id = task.id;
    if(isProject) row.dataset.timelineTask=task_id;
    const children=childTasks.get(String(task_id))||[];
    const structureTask=structureTasks.get(String(task_id));
    const stageStatus=structureTask?.effective_status||task.status;
    const assigned = assignments.filter(item => item.task_id === task_id).map(item => item.user_id);
    const assignedMembers = members.filter(item => assigned.includes(item.user_id));
    const owners = assignedMembers.map(name);
    if (!isProject) row.append(node('hr'));
    const identity=isProject?node('div'):row;
    identity.append(node(isProject ? 'h4' : 'h3',task.title));
    if(!isProject)identity.append(node('p',statusNames[task.status]+' · '+(owners.join('، ')||'بدون مسئول')));
    if(!isProject&&task.due_at)identity.append(node('p','مهلت: '+fa(task.due_at.slice(0,10))));
    const actions=el('div',{class:'project-actions'});
    if (isProject) {
      const focus=task.status!=='done'&&window.ViraFocus?.taskButton({kind:'project',id:task.id,projectId:project_id,title:task.title});
      const priority=task.priority||'normal';
      const statuses=el('div',{class:'project-stage-statuses'});
      const pending=pending_assignments.filter(item=>item.task_id===task_id);
      const people=[...assignedMembers,...pending.filter(item=>!assigned.includes(item.user_id))];
      const ownersCell=el('div',{class:'project-stage-assignees'},people.length?people.map(person):[node('span','—')]);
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
      const details=el('details',{class:'project-stage-details'},[
        node('summary','جزئیات مرحله'),...(task.description?[node('p',task.description)]:[]),statuses,
        projectIconButton('comment','کامنت',()=>openStageComments(project,task))
      ]);
      const completion=projectButton(stageStatus==='done'?'✓':'',async()=>{
        await call('status',{task_id,status:task.status==='done'?'todo':'done'});
        await refresh();
      });
      completion.classList.add('project-stage-completion');
      completion.setAttribute('aria-label','تکمیل مرحله: '+task.title);
      completion.setAttribute('aria-pressed',String(stageStatus==='done'));
      completion.title=structureTask?.has_children?'وضعیت مرحله از موارد زیرمجموعه محاسبه می‌شود':'تغییر وضعیت تکمیل';
      const blocked=dependencies.some(edge=>edge.task_id===task_id&&tasks.find(item=>item.id===edge.prerequisite_id)?.status!=='done');
      completion.disabled=Boolean(structureTask?.has_children)||!(canEdit||(canComplete&&assigned.some(id=>String(id)===String(project.current_user_id))))
        ||task.approval_pending||(task.status!=='done'&&(blocked||task.approval_required));
      identity.prepend(completion);
      const due=el('span',{class:'project-stage-date'},task.due_at?[projectIcon('calendar'),node('span',projectDateLabel(task.due_at))]:[node('span','—')]);
      if(task.due_at?.slice(0,10)<localISO(new Date())&&task.status!=='done')due.classList.add('is-overdue');
      const actionMenu=el('details',{class:'project-detail-menu'},[
        el('summary',{'aria-label':'عملیات مرحله',title:'عملیات مرحله'},[shellIcon('more')]),actions
      ]);
      actions.append(projectButton('جزئیات مرحله',()=>{details.open=!details.open;actionMenu.open=false;}));
      const [priorityText,priorityIcon]=stagePriorityBadges[priority]||stagePriorityBadges.normal;
      const priorityLabel=el('span',{class:'project-stage-priority-label','data-priority':priority},[
        shellIcon(priorityIcon),node('span',priorityText)
      ]);
      row.append(el('div',{class:'project-stage-columns'},[
        identity,ownersCell,el('span',{class:'project-stage-state','data-state':stageStatus,text:(isProject?(structureTask?.custom_status_name||task.custom_status_name):null)||statusNames[stageStatus],style:isProject&&/^#[0-9a-f]{6}$/i.test(structureTask?.custom_status_color||task.custom_status_color||'')?'border-inline-start:3px solid '+(structureTask?.custom_status_color||task.custom_status_color):''}),
        priorityLabel,due,el('div',{class:'project-stage-focus'},focus?[focus]:[]),actionMenu
      ]),details);
      if(children.length){
        const list=el('ul',{class:'project-stage-subtasks',id:'project-stage-subtasks-'+task_id,hidden:''},
          children.map(child=>{
            const state=child.effective_status||child.status;
            return el('li',{},[el('span',{class:'project-stage-subtask-name'},[
              el('span',{class:'project-stage-subtask-check','data-done':String(state==='done'),'aria-hidden':'true',text:state==='done'?'✓':''}),
              node('span',child.title)
            ]),
              el('span',{class:'project-stage-state','data-state':state,text:child.custom_status_name||statusNames[state],style:/^#[0-9a-f]{6}$/i.test(child.custom_status_color||'')?'border-inline-start:3px solid '+child.custom_status_color:''})]);
          }));
        const toggle=projectButton(fa(children.length),()=>{
          list.hidden=!list.hidden;
          toggle.setAttribute('aria-expanded',String(!list.hidden));
        });
        toggle.prepend(el('span',{class:'project-stage-subtask-arrow','aria-hidden':'true',text:'‹'}));
        toggle.classList.add('project-stage-subtask-toggle');
        const subtaskLabel=fa(children.length)+' زیرکار برای '+task.title;
        toggle.setAttribute('aria-label',subtaskLabel);
        toggle.title=subtaskLabel;
        toggle.setAttribute('aria-expanded','false');
        toggle.setAttribute('aria-controls',list.id);
        identity.append(toggle);
        row.append(list);
      }
      row.dataset.stageSearch=[task.title,...people.map(name)].join(' ');
      row.dataset.stageStatus=stageStatus;
      row.dataset.stagePriority=priority;
      row.dataset.stageDue=task.due_at||'';
      row.stageOwnerIds=people.map(person=>String(person.user_id));
    } else if(task.description)identity.append(node('p',task.description));
    const edit = isProject && canEdit ? el('div',{class:'project-edit',hidden:''}) : row;
    if (isProject&&canEdit) {
      const toggle=projectIconButton('edit','ویرایش',()=>{edit.hidden=!edit.hidden;toggle.setAttribute('aria-expanded',String(!edit.hidden));actions.parentElement.open=false;if(!edit.hidden)edit.querySelector('input').focus();});
      toggle.setAttribute('aria-expanded','false');toggle.append(node('span','ویرایش مرحله'));actions.prepend(toggle);
      const title=el('input',{type:'text',value:task.title,maxlength:'190'});
      const note=descriptionInput(task.description);
      const priority=select('اولویت',Object.entries(projectPriorities));priority.value=task.priority||'normal';
      const due=projectDue(task.due_at,'مهلت مرحله',true);
      const owner=canAssign?ownerControl(assigned):null;
      edit.append(projectField('عنوان',title),projectField('اولویت',priority),projectField('توضیحات',note),due.field,...(owner?[owner]:[]),projectButton('ذخیرهٔ تغییرات',async()=>{
        await call('stage_edit',{project_id,task_id,title:title.value.trim(),description:note.value.trim(),priority:priority.value,due_date:due.value(),...(owner?{assignee_ids:selectedIds(owner)}:{})});
        await refresh();
      },true),statusControl(task,refresh,isProject?projectWorkflow:null));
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
      }), statusControl(task, refresh,isProject?projectWorkflow:null));
    }
    if(isProject) {
      const details=row.querySelector('.project-stage-details');
      if(task.approval_status) {
        const label=node('p',task.approval_status.name);
        label.style.borderInlineStart='4px solid '+task.approval_status.color;
        details?.append(label);
      }
      actions.append(projectButton('بررسی وظیفه',()=>openTaskApproval(project_id,task_id,refresh)));
    }
    const before = dependencies.filter(edge => edge.task_id === task_id);
    for (const edge of before) {
      const prerequisite = tasks.find(candidate => candidate.id === edge.prerequisite_id);
      (isProject?row.querySelector('.project-stage-details'):row).append(node('p', 'پیش‌نیاز: ' + prerequisite.title + ' · ' + statusNames[prerequisite.status]));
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
  if(isProject&&!mergedStructure) revealStage=projectStageTable(stageList,members,name,addStage);
  if(focusTaskId!=null&&isProject&&current===view){
    if(projectTree){await projectTree.load();if(current===view)projectTree.reveal(focusTaskId);}
    else if(revealStage){const task=tasks.find(t=>String(t.id)===String(focusTaskId));const row=revealStage(focusTaskId)|| (task?.parent_id!=null?revealStage(task.parent_id):null);row?.scrollIntoView({block:'center'});row?.querySelector('button,input,summary')?.focus();}
  }
}
// Members of teams and processes. A project uses its own tab, project-members.js.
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
let desktopAssignments;
desktopProject.addEventListener('change',()=>{
  if(currentShellRoute==='assigned'&&token&&!previewMode&&!panel.hidden)void openAssignments().catch(error=>alert(error.message));
});
function mountDesktopAssignments(){
  const root=el('section',{class:'tt-assign','aria-label':'مدیریت ارجاع‌ها'});
  const session=token,current=view,active=()=>root.isConnected&&session===token&&current===view&&!panel.hidden;
  let records=[],direction='received',filter='all',expanded=null,request=0,loaded=false;
  const stats=el('div',{class:'tt-assign-stats'});
  const tabs=el('div',{class:'tt-assign-tabs','aria-label':'نوع ارجاع'});
  const search=el('input',{type:'search',placeholder:'جستجو در عنوان، پروژه یا شخص…','aria-label':'جستجوی ارجاع‌ها'});
  const status=select('وضعیت',[['all','همهٔ وضعیت‌ها'],['todo','در انتظار اقدام'],['doing','در حال انجام'],['late','عقب‌افتاده'],['done','انجام‌شده']]);
  const rows=el('div',{class:'tt-assign-rows','aria-live':'polite'});
  const note=el('p',{class:'tt-assign-note'});
  const footer=el('p',{class:'tt-assign-footer'});
  const error=el('div',{class:'tt-assign-error',role:'status'});
  const list=el('div',{class:'tt-assign-list'},[tabs,el('div',{class:'tt-assign-tools'},[el('label',{},[shellIcon('search'),search]),status]),note,error,rows,footer]);
  const heading=el('div',{class:'tt-assign-heading'},[
    el('div',{},[el('h2',{text:'ارجاع‌های من'}),el('p',{text:'مدیریت و پیگیری وظایف ارجاع‌شده'})]),
    shellButton('ارجاع جدید','plus',()=>void projectHome().catch(e=>alert(e.message)),'tt-assign-add')
  ]);
  heading.lastChild.title='انتخاب پروژه و ارجاع از جزئیات وظیفه';
  heading.lastChild.setAttribute('aria-label','ارجاع جدید؛ انتخاب پروژه');
  panel.replaceChildren(root);root.append(heading,stats,list);
  function late(t){return t.status!=='done'&&Boolean(t.due_at)&&localTime(t.due_at)<Date.now()}
  function matches(t,f){return f==='all'||(f==='late'?late(t):t.status===f)}
  function setFilter(f){filter=f;status.value=f;expanded=null;draw()}
  const tabsSpec=[['received','دریافتی‌ها'],['sent','ارسالی‌ها'],['all','همه ارجاع‌ها']];
  const specs=[['all','همه ارجاع‌ها','tasks','blue'],['todo','در انتظار اقدام','calendar','amber'],['late','عقب‌افتاده','calendar','red'],['done','انجام‌شده','tasks','green']];
  function textFor(t){return t.custom_status_name||statusNames[t.status]||'—'}
  function dateLabel(value){if(!value)return 'بدون مهلت';try{return projectDateLabel(value)}catch{return '—'}}
  function person(t){return t.direction==='received'?t.creator_name:t.recipient_name}
  async function openProject(t){
    const {projects}=await call('projects');if(!active())return;
    const project=projects.find(p=>String(p.id)===String(t.project_id));
    if(!project)throw Error('پروژه در دسترس نیست.');
    await showProject(project,0,null,t.id);
  }
  function draw(){
    if(!loaded)return;
    const focusKey=document.activeElement?.getAttribute?.('data-assign-focus');
    const oldChoice=root.querySelector?.('.tt-assign-detail select');
    const draft=oldChoice&&oldChoice.value!==oldChoice.getAttribute('data-source-value')?
      {value:oldChoice.value,source:oldChoice.getAttribute('data-source-value'),row:oldChoice.getAttribute('data-assign-focus')}:null;
    stats.replaceChildren(...specs.map(([f,label,icon,tone])=>{
      const b=el('button',{type:'button',class:'tt-assign-stat','data-tone':tone,'data-assign-focus':'stat:'+f,'aria-pressed':String(direction==='all'&&filter===f),onclick:()=>{direction='all';setFilter(f)}},[
        el('span',{class:'tt-assign-symbol'},[shellIcon(icon)]),el('b',{text:fa(records.filter(t=>matches(t,f)).length)}),el('small',{text:label})]);return b;
    }));
    tabs.replaceChildren(...tabsSpec.map(([d,label])=>el('button',{type:'button','data-assign-focus':'tab:'+d,'aria-pressed':String(direction===d),onclick:()=>{direction=d;setFilter('all')}},[document.createTextNode(label),el('span',{text:fa(records.filter(t=>d==='all'||t.direction===d).length)})])));
    note.textContent=direction==='sent'?'وظایف ایجادشده توسط شما که به دیگران واگذار شده‌اند.':direction==='received'?'نام ایجادکنندهٔ وظیفه نمایش داده می‌شود.':'ارسالی‌ها بر اساس ایجادکنندهٔ وظیفه مشخص می‌شوند.';
    const term=key(search.value.trim());
    const filtered=records.filter(t=>(direction==='all'||t.direction===direction)&&matches(t,filter)&&(!term||key([t.title,t.project_title,person(t),textFor(t)].join(' ')).includes(term)));
    const columns=el('div',{class:'tt-assign-columns'},['عنوان وظیفه / پروژه',direction==='sent'?'گیرنده':direction==='received'?'ایجادکننده':'شخص مرتبط','سررسید','وضعیت',''].map(text=>node('span',text)));
    rows.replaceChildren(columns);
    for(const t of filtered){
      const id=t.direction+':'+t.id+':'+(t.recipient_id||'');
      const name=person(t)||'نامشخص';
      const badge=el('span',{class:'tt-assign-badge','data-status':t.status,text:textFor(t)});
      const date=el('span',{class:'tt-assign-date','data-late':String(late(t))},[node('span',dateLabel(t.due_at)),...(late(t)?[node('small','عقب‌افتاده')]:[])]);
      const action=el('button',{type:'button',class:'tt-assign-row','data-assign-focus':'row:'+id,'aria-expanded':String(expanded===id),onclick:()=>{expanded=expanded===id?null:id;draw();}},[
        el('span',{class:'tt-assign-copy'},[node('strong',t.title),node('small',t.project_title)]),
        el('span',{class:'tt-assign-person'},[el('span',{class:'tt-assign-avatar','aria-hidden':'true',text:Array.from(name.trim())[0]||'؟'}),el('span',{},[node('span',name),...(direction==='all'?[node('small',t.direction==='sent'?'گیرنده':'ایجادکننده')]:[])])]),
        date,badge,el('span',{class:'tt-assign-chevron','aria-hidden':'true',text:expanded===id?'⌄':'‹'})
      ]);
      rows.append(action);
      if(expanded===id){
        const projectLink=button('مشاهده در پروژه',()=>openProject(t));
        projectLink.setAttribute('data-assign-focus','project:'+id);
        const controls=t.direction==='received'?statusControl(t,refreshAssigned):null;
        const choice=controls?.querySelector?.('select');
        if(choice){
          choice.setAttribute('data-assign-focus','status:'+id);
          choice.setAttribute('data-source-value',choice.value);
          if(draft?.row==='status:'+id&&draft.source===choice.value&&Array.from(choice.options).some(option=>option.value===draft.value))choice.value=draft.value;
          controls.querySelector('button')?.setAttribute('data-assign-focus','save:'+id);
        }
        const detail=el('div',{class:'tt-assign-detail'},[
          el('div',{class:'tt-assign-detail-copy'},[node('strong',t.title),node('p',t.description||'توضیحی ثبت نشده است.'),node('p',t.assigned_at?'زمان پذیرش ارجاع: '+new Date(Number(t.assigned_at)*1000).toLocaleString('fa-IR'):'زمان پذیرش ارجاع ثبت نشده است.')]),
          el('div',{class:'tt-assign-detail-actions'},[projectLink,...(controls?[controls]:[])])
        ]);
        rows.append(detail);
      }
    }
    if(!filtered.length)rows.append(el('p',{class:'tt-assign-empty',text:'ارجاعی برای نمایش وجود ندارد.'}));
    footer.textContent=fa(filtered.length)+' ارجاع';
    if(focusKey&&root.querySelectorAll)Array.from(root.querySelectorAll('[data-assign-focus]')).find(e=>e.getAttribute('data-assign-focus')===focusKey)?.focus({preventScroll:true});
  }
  search.addEventListener('input',()=>{expanded=null;draw()});
  status.addEventListener('change',()=>setFilter(status.value));
  desktopAssignments={root,refresh:async()=>{
    const version=++request;if(!active())return;
    if(!loaded){error.textContent='در حال دریافت ارجاع‌ها…';rows.setAttribute('aria-busy','true')}
    try{
      const data=await call('assignment_overview');
      if(!active()||version!==request)return;
      records=[...(data.received||[]).map(t=>({...t,direction:'received'})),...(data.sent||[]).map(t=>({...t,direction:'sent'}))];
      records.sort((a,b)=>Number(b.assigned_at||0)-Number(a.assigned_at||0)||Number(b.id)-Number(a.id));
      loaded=true;error.replaceChildren();draw();
    }catch{
      if(active()&&version===request)error.replaceChildren(node('p','دریافت اطلاعات ارجاع‌ها ممکن نشد.'),button('تلاش دوباره',()=>desktopAssignments.refresh()));
    }finally{if(active()&&version===request)rows.removeAttribute('aria-busy')}
  }};
}
let assignedRequest = 0;
async function openAssignedTask(task) {
  const current = view;
  const {projects} = await call('projects');
  if (current !== view) return;
  const project = projects.find(item => String(item.id) === String(task.project_id));
  if (!project) throw Error('پروژه در دسترس نیست.');
  await showProject(project, 0, null, task.id);
}
const assignedTasks = window.TusTaskAssigned.mount({
  list: $('assignedList'), tools: $('assignedTools'), notice: $('assignedNotice'),
  el, icon: shellIcon, fa, dateLabel: projectDateLabel, demoAvatar: applyDemoUserPortrait,
  avatarSource: value => window.TusTaskProfileAvatar.source(value),
  avatars: async user_ids => (await call('my_task_avatars', {user_ids})).avatars,
  setStatus: (task, picked, custom) => call('status', {task_id: task.id, status: picked.type, ...(custom ? {custom_status_id: picked.id} : {})}),
  refresh: () => refreshAssigned(), open: openAssignedTask,
  openApproval:task=>openTaskApproval(task.project_id,task.id,refreshAssigned)
});
async function refreshAssigned() {
  const request = ++assignedRequest;
  const eligible = Boolean(token && !previewMode && !$('app').hidden);
  if (!eligible) {
    assignedTasks.clear();
    assignedFilter = false;
    assignedCount = 0;
    $('assignedTasks').hidden = true;
    return;
  }
  const desktopRefresh=desktopAssignments?.root.isConnected?desktopAssignments.refresh():Promise.resolve();
  try {
    const {tasks} = await call('my_tasks');
    if (request !== assignedRequest) return;
    assignedCount = tasks.length;
    render();
    assignedTasks.update(tasks);
  } catch {
    if (request === assignedRequest) assignedTasks.fail(button('تلاش دوباره', refreshAssigned));
  } finally {await desktopRefresh;}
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
    task_ready: 'پیش‌نیازها تکمیل شدند و وظیفه آمادهٔ شروع است',
    tasks_unassigned: 'مسئول برخی کارها حذف شد',
    chat_mention: 'در یک گفت‌وگو از شما نام برده شد',
    ...approvalNotifications
  };
  if (!result.notifications.length) panel.append(node('p', 'اعلانی ندارید.'));
  for (const notification of result.notifications) {
    const row = node('article');
    row.className = 'card';
    row.append(node('strong', labels[notification.kind] || 'اعلان پروژه'));
    const mention = notification.kind === 'chat_mention' ? JSON.parse(notification.payload) : null;
    if (mention) row.append(node('p', mention.title));
    const unassigned = notification.kind === 'tasks_unassigned' ? JSON.parse(notification.payload) : null;
    if (unassigned) {
      const amounts = [[unassigned.tasks, 'وظیفه'], [unassigned.phases, 'مرحله']].filter(([count]) => count)
        .map(([count, unit]) => count.toLocaleString('fa-IR') + ' ' + unit).join(' و ');
      const text = node('p', `«${unassigned.title}»: با قطع دسترسی، `);
      unassigned.people.forEach((name, index) => text.append(index ? '، ' : '', el('bdi', {text: name})));
      text.append(` از فهرست مسئولان ${amounts} حذف شد. در صورت نیاز مسئول تازه تعیین کنید.`);
      row.append(text);
    }
    const isApproval=Object.hasOwn(approvalNotifications,notification.kind);
    row.append(button(isApproval?'بررسی وظیفه':mention ? 'مشاهدهٔ پیام' : unassigned ? 'مشاهدهٔ کارها' : notification.kind === 'project_invite' ? 'دعوت‌نامه‌ها' : 'وظایف ارجاعی', async () => {
      if (!notification.read_at) await call('read_notification', {id: notification.id});
      if(isApproval) {
        const payload=JSON.parse(notification.payload);
        await showNotifications();
        return openTaskApproval(payload.project_id,payload.task_id,showNotifications);
      }
      if (mention) return chatUi.open(mention.room, mention.message_id);
      if (notification.kind === 'project_invite') return invites();
      if (unassigned) {
        const project = (await call('projects')).projects.find(item => String(item.id) === String(unassigned.project_id));
        if (!project) alert('این پروژه دیگر در دسترس نیست.');
        return project ? showProject(project) : home();
      }
      return openAssignments();
    }));
    panel.append(row);
  }
}
let preferenceLoad=null, preferenceWrite=null;
const preferenceError=(result)=>Error(result.status===409?'تنظیمات در دستگاه دیگری تغییر کرده‌اند؛ صفحه تنظیمات را دوباره باز کنید.':result.j?.error==='invalid_workflow'?'وضعیت‌های سفارشی معتبر نیستند.':'همگام‌سازی تنظیمات با سرور انجام نشد.');
async function loadSharedPreferences(){
  if(!token||previewMode)return;
  if(preferenceLoad)return preferenceLoad;
  const session=token,account=email;
  const active=()=>token===session&&email===account&&!previewMode;
  const pending=(async()=>{
    const got=await api('preferences_get');
    if(!active())return;
    if(!got.ok)throw preferenceError(got);
    // Import the previous device-local personal settings once, only if the server has no settings.
    const prefs=TusTaskPreferences;
    if(got.j.preferences===null&&prefs.hasCache()){
      const initial=await api('preferences_save',{revision:0,preferences:prefs.payload()});
      if(!active())return;
      if(initial.ok)prefs.accept(initial.j.preferences,initial.j.revision);
      else if(initial.status===409){const current=await api('preferences_get');if(!active())return;if(!current.ok)throw preferenceError(current);prefs.accept(current.j.preferences,current.j.revision);}
      else throw preferenceError(initial);
    }else prefs.accept(got.j.preferences,got.j.revision);
    applyPreferences();render();
  })();
  preferenceLoad=pending;try{await pending;}finally{if(preferenceLoad===pending)preferenceLoad=null;}
}
async function saveSharedPreferences(patch){
  const session=token,account=email;
  const active=()=>token===session&&email===account&&!previewMode;
  if(previewMode){TusTaskPreferences.saveLocal(patch);applyPreferences();return;}
  if(!session)throw Error('ابتدا وارد حساب شوید.');
  if(preferenceWrite)throw Error('لطفاً تا پایان ذخیره قبلی صبر کنید.');
  const job=(async()=>{
    if(preferenceLoad)await preferenceLoad;
    if(!active())throw Error('نشست تغییر کرده است.');
    if(TusTaskPreferences.revision()===null)await loadSharedPreferences();
    if(!active())throw Error('نشست تغییر کرده است.');
    const result=await api('preferences_save',{revision:TusTaskPreferences.revision(),preferences:TusTaskPreferences.payload(patch)});
    if(!active())throw Error('نشست تغییر کرده است.');
    if(!result.ok)throw preferenceError(result);
    TusTaskPreferences.accept(result.j.preferences,result.j.revision);applyPreferences();render();
  })();
  preferenceWrite=job;try{await job;}finally{if(preferenceWrite===job)preferenceWrite=null;}
}
function sessionChanged() {
  chatUi?.session();
  closeAccountMenu();accountRole.dataset.ready='false';
  preferenceLoad=null;preferenceWrite=null;
  let prefStorage;try{prefStorage=window.localStorage;}catch{}TusTaskPreferences.use(token&&!previewMode?email:'',prefStorage);applyPreferences();
  void loadProfileAvatar();
  ++dashboardRequest;
  $('dashboard').replaceChildren();
  updateNotificationBadge([]);
  if ($('app').hidden) {
    try { sessionStorage.removeItem(workspaceStateKey); } catch { /* Storage is optional. */ }
    showDashboard();
    return;
  }
  const session=token,account=email,current=view;
  refreshAssigned();
  if(token&&!previewMode){
    // Restore navigation only if the user has not already chosen another page.
    void loadSharedPreferences().catch(()=>{}).finally(()=>{if(token===session&&email===account&&current===view&&!$('app').hidden)restorePreferenceRoute();});
  }else restorePreferenceRoute();
}
function restorePreferenceRoute(){
  if (linkToken() && token && !previewMode) {
    launch.click();
    return;
  }
  const saved = savedWorkspace();
  if(saved?.route==='chat'){openChat();return;}
  if (saved?.route === 'projects') {
    const tab = Number.isInteger(saved.tab) && saved.tab >= 0 && saved.tab < 9 ? saved.tab : 0;
    void projectHome({projectId: saved.projectId, tab});
    return;
  }
  if(saved?.route==='workflow'){void projectHome({kind:'workflow',projectId:saved.projectId,tab:0});return;}
  const targets = new Map([
    ['tasks','personalOpen'], ['teams','teamOpen'], ['reports','reportsOpen'], ['settings','settingsOpen'],
    ['assigned','assignedOpen'], ['calendar','taskCalendar'],
    ['search','taskSearch'], ['notifications','notificationsOpen']
  ]);
  if (saved?.route === 'invites') {
    void invites().catch(() => showDashboard());
    return;
  }
  const start=TusTaskPreferences.read().home;
  if(!saved&&start==='projects'){void projectHome();return;}
  const target = targets.get(saved?.route||(!saved&&start==='tasks'?'tasks':null));
  if (target) $(target).click();
  else showDashboard();
}
personal.onclick = () => {
  assignedFilter = false;
  showPersonal();
  render();
};
$('dashboardBack').onclick = showDashboard;
$('accountOpen').onclick = () => accountMenu.hidden ? openAccountMenu() : closeAccountMenu(true);
$('settingsOpen').onclick = async () => {
  const current=reset('تنظیمات'), session=token, account=email;
  const active=()=>current===view && token===session && email===account && !$('app').hidden;
  let preferenceWarning='';
  if(token&&!previewMode){try{if(preferenceWrite)await preferenceWrite;await loadSharedPreferences();}catch(error){preferenceWarning=error.message||'دریافت تنظیمات از سرور ناموفق بود.';}}
  if(!active())return;
  let pagePreferenceRevision=TusTaskPreferences.revision();
  const pageSave=async patch=>{
    if(!active())throw Error('نشست تغییر کرده است.');
    if(!previewMode&&pagePreferenceRevision!==TusTaskPreferences.revision())throw Error('تنظیمات تغییر کرده‌اند؛ صفحه تنظیمات را دوباره باز کنید.');
    await saveSharedPreferences(patch);pagePreferenceRevision=TusTaskPreferences.revision();
  };
  settingsTheme={active,save:pageSave,refresh(){}};
  const syncState=()=> conflictBlocked?{state:'pending',label:'نیاز به بررسی تعارض'}:dirty?{state:'pending',label:'تغییرات محلی در انتظار ارسال'}:$('st').dataset.online==='true'&&syncBase?{state:'connected',label:'ارتباط برقرار است؛ تغییرات محلی در صف نیست'}:{state:'offline',label:'وضعیت همگام‌سازی هنوز تأیید نشده است'};
  const inspectBackup=raw=>ViraPersonalBackup.merge(packedTasks(),ViraPersonalBackup.decode(raw,account));
  const settingsPage=window.TusTaskSettings.mount({
    template:window.TusTaskTemplate,
    panel,icon:shellIcon,active,account:account||'پیش‌نمایش',signedIn:Boolean(token&&!previewMode),
    preferences:()=>TusTaskPreferences.read(),
    savePreferences:pageSave,
    projects:async()=> (await call('projects')).projects.filter(p=>p.kind==='project'),
    projectWorkflow:async projectId=>{const result=await api('project_workflow_get',{project_id:projectId});if(!active())throw Error('نشست تغییر کرده است.');if(!result.ok)throw preferenceError(result);return result.j;},
    saveProjectWorkflow:async(projectId,workflow,revision)=>{if(!active())throw Error('نشست تغییر کرده است.');const result=await api('project_workflow_save',{project_id:projectId,workflow,revision});if(!active())throw Error('نشست تغییر کرده است.');if(!result.ok)throw preferenceError(result);return result.j;},
    replaceStatus:(scope,oldId,newId)=>{if(scope==='personal'){for(const t of tasks)if(t.customStatus===oldId)t.customStatus=newId;save(true);}},

    avatar:()=>currentProfilePortrait('demo-profile-avatar'),hasAvatar:()=>profileAvatarSession===token&&Boolean(profileAvatar),
    chooseAvatar:async file=>{const data=await window.TusTaskProfileAvatar.encode(file);if(!active())throw Error('نشست کاربری تغییر کرد.');await setProfileAvatar(data);},removeAvatar:()=>setProfileAvatar(null),
    watchAvatar:fn=>{window.ViraSettingsPortraitRefresh=()=>{if(active())fn();};},emailAccount:node=>window.ViraEmailAccount?.(node),
    getTheme:()=>TusTaskPreferences.read().theme,
    setTheme:value=>pageSave({theme:value}),watchTheme:fn=>{settingsTheme.refresh=fn;},
    resetPassword:()=>$('bForgot').click(),logout:()=>$('bOut').click(),confirm:message=>window.confirm(message),
    notifications:()=>({description:!('Notification' in window)?'اعلان در این مرورگر پشتیبانی نمی‌شود.':Notification.permission==='denied'?'مجوز اعلان مسدود است؛ از تنظیمات مرورگر تغییر دهید.':Notification.permission==='granted'?(backgroundRemindersActive()?'اعلان پس‌زمینه فعال است.':'مجوز اعلان صادر شده؛ ارسال پس‌زمینه هنوز تأیید نشده است.'):'مجوز اعلان هنوز صادر نشده است.'}),
    enableAlerts:async()=>{if(await enableNotifications())await connectBackgroundReminders();},
    openFocus:()=>window.ViraFocus?.open(),support:()=>$('supportLink').click(),
    syncState,sync:async()=>{if(conflictBlocked)setSyncBlocked(false);if(dirty)await push();else await pull();await loadSharedPreferences();},
    exportBackup:()=>{
      if(!active()||!token||previewMode)throw Error('نشست کاربری معتبر نیست.');
      const blob=new Blob([ViraPersonalBackup.encode(account,packedTasks())],{type:'application/json'});
      const link=document.createElement('a'),url=URL.createObjectURL(blob);link.href=url;link.download='TusTask-personal-backup-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    },
    inspectBackup,
    restoreBackup:raw=>{
      if(!active()||!token||previewMode)throw Error('نشست کاربری معتبر نیست.');
      const result=inspectBackup(raw),ids=new Set(tasks.map(t=>String(t.id)));tasks=norm(result.data);
      tasks.filter(t=>!ids.has(String(t.id))).forEach(scheduleReminder);save(true);render();return result;
    }
  });
  if(preferenceWarning){const n=settingsPage.querySelector('.ts-settings-notice');n.textContent=preferenceWarning;n.dataset.error='true';}
};
$('assignedOpen').onclick = openWorkspace('ارجاع‌های من', openAssignments);
$('teamOpen').onclick = openWorkspace('مدیریت تیم', teamManagement);
$('reportsOpen').onclick = () => overview().catch(error=>alert(error.message));
$('taskSearch').onclick = () => searchTasks().catch(error=>alert(error.message));
$('taskCalendar').onclick = () => taskCalendar().catch(error=>alert(error.message));
notifications.onclick = openWorkspace('اعلان‌ها', showNotifications);
document.addEventListener('viratask-session', sessionChanged);
window.addEventListener('online',()=>{refreshAssigned();if(token&&!previewMode&&!preferenceWrite&&currentShellRoute!=='settings')void loadSharedPreferences().catch(()=>{});});
document.addEventListener('visibilitychange', () => { if (!document.hidden){refreshAssigned();if(token&&!previewMode&&!preferenceWrite&&currentShellRoute!=='settings')void loadSharedPreferences().catch(()=>{});} });
initShell();
sessionChanged();
})();
