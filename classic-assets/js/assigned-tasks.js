// Project tasks assigned to the user, shown in My Tasks. Data and navigation come from the mount context.
(function(root){
'use strict';
const modes=[['project','پروژه'],['status','وضعیت'],['priority','اولویت']];
const statuses={todo:'در انتظار',doing:'در حال انجام',done:'تکمیل شده'};
const priorities={urgent:['بالا','priorityHigh'],important:['متوسط','priorityMedium'],normal:['پایین','priorityLow']};
const modeKey='tustask-assigned-group';
const day=date=>[date.getFullYear(),date.getMonth()+1,date.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
const dueDay=task=>String(task.effective_due||task.due_at||'').slice(0,10);
// A task is late from the day after its due date, whatever time the row stores.
const overdue=(task,now=new Date())=>task.status!=='done'&&Boolean(dueDay(task))&&dueDay(task)<day(now);
function sorted(tasks,now){
  const rank=Object.keys(priorities);
  return tasks.slice().sort((a,b)=>overdue(b,now)-overdue(a,now)||
    (dueDay(a)||'9999').localeCompare(dueDay(b)||'9999')||rank.indexOf(a.priority)-rank.indexOf(b.priority)||Number(a.id)-Number(b.id));
}
function group(tasks,mode,now=new Date()){
  const open=tasks.filter(t=>t.status!=='done'),done=tasks.filter(t=>t.status==='done');
  let groups;
  if(mode==='status')groups=['todo','doing'].map(k=>({key:k,title:statuses[k],tasks:open.filter(t=>t.status===k)}));
  else if(mode==='priority')groups=Object.keys(priorities).map(k=>({key:k,title:'اولویت '+priorities[k][0],tasks:open.filter(t=>(t.priority||'normal')===k)}));
  else{
    const byProject=new Map();
    for(const task of open){
      const key=String(task.project_id);
      if(!byProject.has(key))byProject.set(key,{key,title:task.project_title,tasks:[]});
      byProject.get(key).tasks.push(task);
    }
    groups=[...byProject.values()].sort((a,b)=>a.title.localeCompare(b.title,'fa'));
  }
  // Finished work stays out of the way in one closed group at the end.
  groups.push({key:'done',title:statuses.done,tasks:done,closed:true});
  return groups.filter(g=>g.tasks.length).map(g=>({...g,tasks:sorted(g.tasks,now)}));
}
function lockReason(task){
  if(task.approval_pending)return 'در انتظار تأیید';
  if(Number(task.project_archived))return 'پروژه بایگانی شده است';
  if(task.can_complete===false)return 'اجازهٔ تغییر وضعیت ندارید';
  if(task.has_children)return Number(task.subtask_count)?'خودکار از زیروظایف':'خودکار از چک‌لیست';
  if(Number(task.blocked))return 'در انتظار تکمیل پیش‌نیازها';
  return '';
}
function mount(ctx){
  const {list,tools,notice,el,icon,fa,dateLabel}=ctx;
  let tasks=[],signature=null,mode='project',session=0;
  const toggled=new Map(),saving=new Set(),pictures=new Map(),requested=new Set();
  try{const saved=localStorage.getItem(modeKey);if(modes.some(m=>m[0]===saved))mode=saved;}catch{/* Storage is optional. */}
  const late=el('span',{class:'at-late-count'});
  const total=el('span',{class:'at-total'});
  const buttons=modes.map(([key,label])=>el('button',{type:'button',text:label,'aria-pressed':String(key===mode),onclick:()=>{
    mode=key;try{localStorage.setItem(modeKey,key);}catch{/* Storage is optional. */}
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(modes[i][0]===mode)));draw();
  }}));
  const switcher=el('div',{class:'at-modes',role:'group','aria-label':'گروه‌بندی وظایف ارجاعی'},[el('span',{text:'گروه‌بندی'}),...buttons]);
  tools.replaceChildren(total,late,switcher);
  function say(text,error=false){notice.textContent=text;notice.dataset.error=String(error);}
  function due(task){
    const value=dueDay(task);
    if(!value)return 'بدون موعد';
    const now=new Date(),next=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
    return value===day(now)?'امروز':value===day(next)?'فردا':dateLabel(value);
  }
  function paint(avatar,task){
    const picture=pictures.get(task.assigner_id);
    if(picture&&picture.version===task.assigner_avatar)avatar.replaceChildren(el('img',{src:picture.src,alt:''}));
  }
  function portrait(task){
    const name=task.assigner_name||'نامشخص';
    // Older assignments never recorded who assigned them, so the label says whose picture this is.
    const label=(task.assigner_recorded===false?'ایجادکنندهٔ وظیفه: ':'ارجاع‌دهنده: ')+name;
    const avatar=el('span',{class:'at-avatar',role:'img',title:label,'aria-label':label,'data-person':String(task.assigner_id),
      text:Array.from(name.trim())[0]?.toUpperCase()||'؟'});
    ctx.demoAvatar?.(avatar,task.assigner_username);
    paint(avatar,task);
    return avatar;
  }
  async function loadPictures(){
    const wanted=new Map();
    for(const t of tasks)if(t.assigner_avatar!=null&&pictures.get(t.assigner_id)?.version!==t.assigner_avatar&&
      !requested.has(t.assigner_id+':'+t.assigner_avatar))wanted.set(t.assigner_id,t.assigner_avatar);
    const ids=[...wanted.keys()].slice(0,50);
    if(!ids.length)return;
    ids.forEach(id=>requested.add(id+':'+wanted.get(id)));
    const started=session;
    try{
      const avatars=await ctx.avatars(ids);
      if(started!==session)return;
      for(const [id,value] of Object.entries(avatars)){const src=ctx.avatarSource(value.image);if(src)pictures.set(Number(id),{version:value.version,src});}
      for(const avatar of list.querySelectorAll('.at-avatar')){
        const task=tasks.find(t=>String(t.assigner_id)===avatar.dataset.person);
        if(task)paint(avatar,task);
      }
    }catch{if(started===session)ids.forEach(id=>requested.delete(id+':'+wanted.get(id)));/* Initials stay visible. */}
  }
  function statusSelect(task){
    const options=Array.isArray(task.workflow)?task.workflow:Object.entries(statuses).map(([id,name])=>({id,name,type:id}));
    const current=options.find(o=>o.id===task.custom_status_id&&o.type===task.status)||options.find(o=>o.type===task.status);
    const reason=lockReason(task),id=String(task.id);
    const control=el('select',{class:'at-status','data-status':task.status,'data-task':id,'aria-label':'وضعیت '+task.title},options.filter(o=>o.type!=='done'||!task.approval_required||task.status==='done').map(o=>el('option',{value:o.id,text:o.name})));
    control.value=current?.id||task.status;
    control.disabled=Boolean(reason)||saving.has(id);
    if(reason)control.title=reason;
    control.onchange=async()=>{
      const picked=options.find(o=>o.id===control.value);
      if(!picked||saving.has(id))return;
      saving.add(id);control.disabled=true;say('در حال ذخیرهٔ وضعیت…');
      const started=session;
      try{
        await ctx.setStatus(task,picked,Array.isArray(task.workflow));
        if(started!==session)return;
        saving.delete(id);signature=null;
        say('وضعیت «'+task.title+'» به «'+picked.name+'» تغییر کرد.');
        await ctx.refresh();
      }catch(error){
        if(started!==session)return;
        saving.delete(id);say(error.message||'ذخیرهٔ وضعیت انجام نشد.',true);draw();
      }
      focusTask(id);
    };
    return el('span',{class:'at-status-cell'},[control,...(reason?[el('small',{text:reason})]:[])]);
  }
  function focusTask(id){
    // Follow the row only when the user has not moved on to another control.
    if(document.activeElement&&document.activeElement!==document.body)return;
    const row=Array.from(list.querySelectorAll('.at-status')).find(n=>n.dataset.task===id);
    if(!row)return;
    const box=row.closest('details');
    (box&&!box.open?box.querySelector('summary'):row).focus({preventScroll:true});
  }
  function row(task){
    const isLate=overdue(task),priority=priorities[task.priority]?task.priority:'normal',[label,symbol]=priorities[priority];
    const percent=Math.max(0,Math.min(100,Number(task.effective_progress)||0)),count=Number(task.subtask_count)||0;
    const subtasks=count?fa(task.subtask_done)+' از '+fa(count)+' زیروظیفه':'بدون زیروظیفه';
    const bar=el('span',{class:'at-bar','aria-hidden':'true'},[el('i',{style:'width:'+percent+'%'})]);
    return el('article',{class:'at-row','data-priority':priority,'data-late':String(isLate),'data-done':String(task.status==='done')},[
      portrait(task),
      el('div',{class:'at-copy'},[
        el('button',{type:'button',class:'at-title','data-focus':'task:'+task.id,text:task.title,title:'مشاهده در پروژه',onclick:()=>Promise.resolve(ctx.open(task)).catch(e=>say(e.message,true))}),
        el('div',{class:'at-sub'},[
          el('span',{class:'at-project'},[icon('projects'),el('span',{text:task.project_title})]),
          el('span',{class:'at-subtasks',text:subtasks})
        ])
      ]),
      el('span',{class:'at-progress',role:'img','aria-label':'پیشرفت '+fa(percent)+' درصد'},[bar,el('b',{text:fa(percent)+'٪'})]),
      el('span',{class:'at-due'},[icon('calendar'),el('span',{},[el('span',{text:due(task)}),...(isLate?[el('strong',{text:'عقب‌افتاده'})]:[])])]),
      el('span',{class:'at-priority',title:'اولویت '+label,'aria-label':'اولویت '+label,role:'img'},[icon(symbol),el('span',{text:label})]),
      el('div',{},[statusSelect(task),...(task.workspace_kind==='project'&&ctx.openApproval?[el('button',{type:'button',class:'alt',text:'بررسی وظیفه',
        onclick:()=>Promise.resolve(ctx.openApproval(task)).catch(error=>say(error.message,true))})]:[])])
    ]);
  }
  function draw(){
    const lateCount=tasks.filter(t=>overdue(t)).length;
    total.textContent=fa(tasks.filter(t=>t.status!=='done').length)+' وظیفهٔ باز';
    late.textContent=fa(lateCount)+' عقب‌افتاده';late.hidden=!lateCount;
    tools.hidden=!tasks.length;
    if(!tasks.length){list.replaceChildren(el('p',{class:'at-empty',text:'وظیفهٔ ارجاعی ندارید.'}));return;}
    list.replaceChildren(...group(tasks,mode).map(g=>{
      const key=mode+':'+g.key;
      const box=el('details',{class:'at-group'},[
        el('summary',{'data-focus':'group:'+key},[el('span',{text:g.title}),el('small',{text:fa(g.tasks.length)+' وظیفه'})]),
        el('div',{class:'at-rows'},g.tasks.map(row))
      ]);
      box.open=toggled.get(key)??!g.closed;
      box.addEventListener('toggle',()=>toggled.set(key,box.open));
      return box;
    }));
  }
  return {
    update(next){
      // Refreshes also run when the tab regains focus; leave an open menu alone if nothing changed.
      const value=day(new Date())+JSON.stringify(next);
      if(value===signature){void loadPictures();return;}
      const active=document.activeElement,inside=list.contains(active),held=inside&&active.classList.contains('at-status')?active.dataset.task:null;
      const key=inside&&!held?active.dataset.focus:null;
      signature=value;tasks=next;draw();
      if(held)focusTask(held);
      else if(key)Array.from(list.querySelectorAll('[data-focus]')).find(n=>n.dataset.focus===key)?.focus({preventScroll:true});
      void loadPictures();
    },
    fail(retry){signature=null;tools.hidden=true;list.replaceChildren(el('p',{class:'at-empty',text:'دریافت وظایف ارجاعی ممکن نشد.'}),retry);},
    clear(){++session;signature=null;tasks=[];toggled.clear();saving.clear();pictures.clear();requested.clear();say('');tools.hidden=true;list.replaceChildren();}
  };
}
const api={mount,group,overdue,lockReason};
root.TusTaskAssigned=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
