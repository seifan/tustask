// Activity timeline of one project. Data and shared controls come from the create() context.
(function(root){
'use strict';
const types=[['status','تغییر وضعیت'],['assignment','ارجاع و مسئولان'],['comment','کامنت‌ها'],['attachment','پیوست‌ها'],['task','فازها و مراحل'],['project','تغییرات پروژه'],['member','اعضا']];
const icons={
  status:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  progress:'<path d="M4 20v-6m6 6V10m6 10V4"/>',
  assign:'<circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0m1-9h6m-3-3v6"/>',
  comment:'<path d="M4 4h16v12H9l-5 4z"/><path d="M8 9h8m-8 3h5"/>',
  file:'<path d="m20 11-8.5 8.5a5 5 0 0 1-7-7L13 4a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4L14 7.6"/>',
  add:'<path d="M12 5v14M5 12h14"/>',
  edit:'<path d="m4 20 1-5L16 4l4 4L9 19z"/>',
  remove:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  move:'<path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4"/>',
  checklist:'<path d="m3 6 2 2 3-4M3 16l2 2 3-4M12 7h9m-9 10h9"/>',
  link:'<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1m2 4a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
  project:'<path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v10H3z"/>',
  archive:'<path d="M3 4h18v5H3zm2 5v11h14V9M10 13h4"/>',
  member:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'
};
const fieldNames={title:'عنوان',description:'توضیحات',start_on:'شروع',due_at:'مهلت',category:'دسته',priority:'اولویت',phase:'فاز',parent:'مرحلهٔ والد',
  milestone:'نقطهٔ عطف',status:'وضعیت',progress:'پیشرفت',assignees:'مسئولان',role:'نقش',workflow:'وضعیت‌های گردش کار'};
const values={priority:{normal:'پایین',important:'متوسط',urgent:'بالا'},role:{admin:'مدیر',member:'عضو',viewer:'فقط مشاهده'},milestone:{0:'خیر',1:'بله'}};
const empties={assignees:'بدون مسئول',due_at:'بدون مهلت',start_on:'بدون تاریخ',phase:'بدون فاز',parent:'بدون والد'};
const plain=value=>String(value);
function changeValue(field,value,{fa=plain,dateLabel=plain}={}){
  if(value==null||value==='')return empties[field]||'خالی';
  if(field==='progress')return fa(value)+'٪';
  if(field==='due_at'||field==='start_on')return dateLabel(value);
  return values[field]?.[value]||String(value);
}
// Turns a server row into {type, icon, tone, text}. A text part starting with « is a name from the user's data.
function describe(item,fa=plain){
  const d=item.data||{},name='«'+(d.title||'بدون عنوان')+'»',parent='«'+(d.parent||'')+'»',thing=d.subtask?'زیرکار':'مرحلهٔ';
  const only=(d.changes||[]).map(c=>c.field);
  const moved=only.length&&only.every(f=>f==='phase'||f==='parent');
  const count=Number(d.count)?[' همراه با '+fa(d.count)+' زیرمجموعه']:[];
  const statusTone=d.status==='done'?'success':d.status==='doing'?'info':'neutral';
  const map={
    'task.status':['status','status',statusTone,['وضعیت ',name,' را تغییر داد']],
    'task.completed':['status','status','success',[thing+' ',name,' تکمیل شد']],
    'task.progress':['status','progress','info',['پیشرفت ',name,' را تغییر داد']],
    'task.assign':['assignment','assign','purple',['مسئولان ',name,' را تغییر داد']],
    'phase.assign':['assignment','assign','purple',['مسئولان فاز ',name,' را تغییر داد']],
    'comment.add':['comment','comment','info',['برای ',name,' کامنت گذاشت']],
    'attachment.add':['attachment','file','warning',d.parent?['فایل ',name,' را به ',parent,' پیوست کرد']:['فایل ',name,' را به پروژه پیوست کرد']],
    'attachment.remove':['attachment','remove','error',d.parent?['پیوست ',name,' را از ',parent,' حذف کرد']:['پیوست ',name,' را حذف کرد']],
    'task.create':['task','add','success',[thing+' ',name,' را ایجاد کرد']],
    'task.update':['task',moved?'move':'edit','info',[thing+' ',name,moved?' را جابه‌جا کرد':' را ویرایش کرد']],
    'task.delete':['task','remove','error',[thing+' ',name,' را',...count,' حذف کرد']],
    'task.convert':['task','move','info',['مرحلهٔ ',name,' را به فاز تبدیل کرد']],
    'phase.create':['task','add','success',['فاز ',name,' را ایجاد کرد']],
    'phase.update':['task','edit','info',['فاز ',name,' را ویرایش کرد']],
    'phase.delete':['task','remove','error',['فاز ',name,' را',...count,' حذف کرد']],
    'checklist.add':['task','checklist','info',[name,' را به چک‌لیست ',parent,' افزود']],
    'checklist.update':['task','checklist','info',['مورد چک‌لیست ',name,' در ',parent,' را ویرایش کرد']],
    'checklist.done':['task','checklist','success',['مورد ',name,' از چک‌لیست ',parent,' را انجام داد']],
    'checklist.undone':['task','checklist','neutral',['مورد ',name,' از چک‌لیست ',parent,' را به انجام‌نشده برگرداند']],
    'checklist.remove':['task','remove','error',['مورد ',name,' را از چک‌لیست ',parent,' حذف کرد']],
    'checklist.promote':['task','move','info',['مورد چک‌لیست ',name,' را به کار مستقل تبدیل کرد']],
    'dependency.add':['task','link','info',[parent,' را پیش‌نیاز ',name,' کرد']],
    'dependency.remove':['task','link','neutral',['پیش‌نیاز ',parent,' را از ',name,' برداشت']],
    'project.create':['project','project','success',['پروژه را ایجاد کرد']],
    'project.update':['project','edit','info',['مشخصات پروژه را ویرایش کرد']],
    'project.archive':['project','archive','warning',['پروژه را بایگانی کرد']],
    'project.restore':['project','archive','success',['پروژه را بازگرداند']],
    'workflow.update':['project','edit','info',['گردش کار پروژه را تغییر داد']],
    'member.add':['member','member','success',String(d.user_id)===String(item.actor_id)?['به پروژه پیوست']:[name,' را به پروژه افزود']],
    'member.role':['member','member','info',['نقش ',name,' را تغییر داد']],
    'member.remove':['member','remove','error',[name,' را از پروژه حذف کرد']],
    // Rows stored before details were recorded hold only the action name.
    create:['project','project','success',['پروژه را ایجاد کرد']],
    project_workflow_save:['project','edit','info',['گردش کار پروژه را تغییر داد']],
    project_task_attachment:['attachment','file','warning',['پیوست‌های یک مرحله را تغییر داد']],
    project_task_progress:['status','progress','info',['وضعیت یا پیشرفت یک مرحله را تغییر داد']],
    project_checklist_save:['task','checklist','info',['چک‌لیست یک مرحله را تغییر داد']],
    project_dependency_save:['task','link','info',['پیش‌نیازهای مراحل را تغییر داد']],
    project_schedule_update:['task','edit','info',['زمان‌بندی مراحل را تغییر داد']],
    project_structure_delete:['task','remove','error',['بخشی از ساختار پروژه را حذف کرد']]
  };
  const [type,icon,tone,text]=map[item.event]||['task','edit','neutral',['ساختار پروژه را ویرایش کرد']];
  return {type,icon,tone,text};
}
const dayKey=date=>[date.getFullYear(),date.getMonth()+1,date.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
function dayTitle(key,dateLabel,now=new Date()){
  const yesterday=new Date(now.getFullYear(),now.getMonth(),now.getDate()-1);
  return (key===dayKey(now)?'امروز · ':key===dayKey(yesterday)?'دیروز · ':'')+dateLabel(key);
}
function create(ctx){
  const {el,fa,dateLabel}=ctx;
  const people=new Map(),pictures=new Map(),requested=new Set();
  let cursor=null,request=0,busy=false,started=false,failed=false,count=0,timer=0;
  const svg=name=>{
    const node=document.createElementNS('http://www.w3.org/2000/svg','svg');
    node.setAttribute('viewBox','0 0 24 24');node.setAttribute('aria-hidden','true');node.innerHTML=icons[name];return node;
  };
  const picker=(label,options)=>el('select',{'aria-label':label},options.map(([value,text])=>el('option',{value,text})));
  const search=el('input',{type:'search',maxlength:'100',placeholder:'جست‌وجو در فعالیت‌ها…','aria-label':'جست‌وجو در فعالیت‌ها'});
  const person=picker('کاربر',[['','همهٔ کاربران']]);
  const type=picker('نوع فعالیت',[['','همهٔ فعالیت‌ها'],...types]);
  const clear=el('button',{type:'button',class:'pa-clear',text:'پاک کردن فیلترها',hidden:''});
  const list=el('div',{class:'pa-list'});
  const status=el('p',{class:'pa-status',role:'status'});
  const more=el('button',{type:'button',class:'pa-more',text:'نمایش بیشتر',hidden:''});
  const element=el('section',{class:'project-activity','aria-label':'فعالیت‌های پروژه'},[
    el('div',{class:'pa-tools'},[search,person,type,clear]),list,status,more
  ]);
  const filtered=()=>Boolean(search.value.trim()||person.value||type.value);

  function paint(avatar,who){
    const picture=pictures.get(who.id);
    if(picture&&picture.version===who.avatar)avatar.replaceChildren(el('img',{src:picture.src,alt:''}));
  }
  function portrait(id){
    const who=people.get(id),name=who?.name||(id==null?'':'کاربر '+fa(id));
    const avatar=el('span',{class:'pa-avatar','aria-hidden':'true',text:Array.from(name.trim())[0]?.toUpperCase()||'؟'});
    if(!who)return avatar;
    avatar.dataset.person=String(id);
    ctx.demoAvatar?.(avatar,who.username);
    paint(avatar,who);
    return avatar;
  }
  const version=id=>id+':'+people.get(id).avatar;
  async function loadPictures(items){
    const ids=[...new Set(items.map(item=>item.actor_id))].filter(id=>people.get(id)?.avatar!=null&&!requested.has(version(id))).slice(0,50);
    if(!ids.length)return;
    const asked=ids.map(version);
    asked.forEach(key=>requested.add(key));
    try{
      for(const [id,value] of Object.entries(await ctx.avatars(ids))){
        const src=ctx.avatarSource(value.image);
        if(src)pictures.set(Number(id),{version:value.version,src});
      }
      for(const avatar of list.querySelectorAll('.pa-avatar[data-person]'))paint(avatar,people.get(Number(avatar.dataset.person)));
    }catch{asked.forEach(key=>requested.delete(key));/* Initials stay visible. */}
  }
  function change(entry){
    const side=(label,value,cls)=>el('span',{class:'pa-value '+cls},[el('small',{text:label}),el('bdi',{text:changeValue(entry.field,value,{fa,dateLabel})})]);
    return el('li',{},[el('span',{class:'pa-field',text:fieldNames[entry.field]||entry.field}),side('از','from' in entry?entry.from:'','pa-from'),side('به',entry.to,'pa-to')]);
  }
  function row(item){
    const {icon,tone,text}=describe(item,fa),date=new Date(item.at*1000),d=item.data||{};
    const clock=fa(String(date.getHours()).padStart(2,'0')+':'+String(date.getMinutes()).padStart(2,'0'));
    const who=item.actor_id==null?null:people.get(item.actor_id)?.name||'کاربر '+fa(item.actor_id);
    const badge=el('span',{class:'pa-badge'});badge.append(svg(icon));
    const sentence=el('p',{class:'pa-text'},[...(who?[el('bdi',{class:'pa-actor',text:who}),document.createTextNode(' ')]:[]),
      ...text.map(part=>part[0]==='«'?el('bdi',{class:'pa-name',text:part}):document.createTextNode(part))]);
    if(d.auto)sentence.append(' ',el('small',{class:'pa-auto',text:'خودکار از زیرمجموعه'}));
    return el('li',{class:'pa-item','data-tone':tone},[
      el('span',{class:'pa-mark'},[portrait(item.actor_id),badge]),
      el('div',{class:'pa-body'},[
        el('div',{class:'pa-head'},[sentence,el('time',{datetime:date.toISOString(),title:dateLabel(dayKey(date))+'، ساعت '+clock,text:clock})]),
        ...(d.changes?.length?[el('ul',{class:'pa-changes'},d.changes.map(change))]:[]),
        ...(d.body?[el('blockquote',{class:'pa-quote',dir:'auto',text:d.body})]:[])
      ])
    ]);
  }
  function append(items){
    for(const item of items){
      const key=dayKey(new Date(item.at*1000));
      let group=list.lastElementChild;
      if(group?.dataset.day!==key){
        group=el('section',{class:'pa-day','data-day':key},[el('h3',{text:dayTitle(key,dateLabel)}),el('ol',{class:'pa-items'})]);
        list.append(group);
      }
      group.lastElementChild.append(row(item));
    }
  }
  async function fetchPage(reset){
    if(busy&&!reset)return;
    const current=++request;
    busy=true;failed=false;started=true;
    if(reset){cursor=null;list.setAttribute('aria-busy','true');}
    status.dataset.state='loading';status.textContent='در حال دریافت فعالیت‌ها…';more.disabled=true;
    const query=search.value.trim();
    try{
      const page=await ctx.request({...(query?{search:query}:{}),...(person.value?{user_id:Number(person.value)}:{}),...(type.value?{type:type.value}:{}),...(cursor?{cursor}:{})});
      if(current!==request)return;
      if(page.people){
        const chosen=person.value;
        page.people.forEach(who=>people.set(who.id,who));
        person.replaceChildren(el('option',{value:'',text:'همهٔ کاربران'}),...page.people.map(who=>el('option',{value:String(who.id),text:who.name})));
        person.value=chosen;
      }
      if(reset){list.replaceChildren();count=0;}
      cursor=page.cursor;count+=page.items.length;append(page.items);
      status.dataset.state=count?'ready':'empty';
      status.textContent=count?(cursor?(reset?'':fa(page.items.length)+' فعالیت دیگر اضافه شد.'):filtered()?fa(count)+' فعالیت پیدا شد.':'همهٔ فعالیت‌ها نمایش داده شد.')
        :filtered()?'فعالیتی با این جست‌وجو یا فیلتر پیدا نشد.':'هنوز فعالیتی برای این پروژه ثبت نشده است.';
      more.hidden=!cursor;more.textContent='نمایش بیشتر';
      void loadPictures(page.items);
    }catch(error){
      if(current!==request)return;
      failed=true;
      // Never leave results on screen that do not match the filters above them.
      if(reset){list.replaceChildren();count=0;}
      status.dataset.state='error';status.textContent=error.message||'دریافت فعالیت‌ها ممکن نشد.';
      more.hidden=false;more.textContent='تلاش دوباره';
    }finally{
      if(current===request){busy=false;more.disabled=false;list.removeAttribute('aria-busy');watch();}
    }
  }
  const refresh=()=>{clearTimeout(timer);clear.hidden=!filtered();void fetchPage(true);};
  // Observing again after each page also covers pages too short to fill the screen.
  const observer=root.IntersectionObserver?new root.IntersectionObserver(entries=>{
    if(!element.isConnected){observer.disconnect();return;}
    if(entries.some(entry=>entry.isIntersecting)&&cursor&&!busy&&!failed)void fetchPage(false);
  },{rootMargin:'200px'}):null;
  function watch(){
    observer?.disconnect();
    if(element.isConnected&&cursor&&!failed)observer?.observe(more);
  }
  search.oninput=()=>{clearTimeout(timer);clear.hidden=!filtered();timer=setTimeout(()=>{if(element.isConnected)refresh();},350);};
  person.onchange=type.onchange=refresh;
  clear.onclick=()=>{search.value=person.value=type.value='';refresh();search.focus({preventScroll:true});};
  more.onclick=()=>void fetchPage(!count);
  return {element,load(reopened=false){if(!started||reopened)refresh();}};
}
const api={create,describe,changeValue,dayKey,dayTitle,types};
root.TusTaskActivity=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
