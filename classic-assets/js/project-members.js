// Members tab of one project. Data, permissions and shared controls come from the create() context.
(function(root){
'use strict';
const icons={
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  add:'<circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0m1-9h6m-3-3v6"/>',
  performance:'<path d="M4 20v-7h4v7m3 0V4h4v16m3 0v-11h4v11"/>',
  role:'<path d="M12 3 4 6v6c0 4.5 3.4 7.6 8 9 4.6-1.4 8-4.5 8-9V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  remove:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  link:'<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1m2 4a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>'
};
const access={
  admin:'همهٔ تغییرات پروژه، اعضا و تنظیمات',
  member:'انجام کارهای خود، کامنت و پیوست',
  viewer:'فقط دیدن پروژه؛ کاری به او ارجاع نمی‌شود'
};
const key=date=>[date.getFullYear(),date.getMonth()+1,date.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
// completed_at is stored in UTC without a zone; deadlines are local calendar days.
function completedDay(value){
  if(!value)return null;
  const date=new Date(String(value).replace(' ','T')+(/Z$/.test(value)?'':'Z'));
  return Number.isNaN(date.getTime())?null:key(date);
}
const order={doing:1,todo:2,done:3};
// Counts every stage and subtask assigned to the person. Milestones are dates, not work.
function summarize(userId,tasks,assignments,today=key(new Date())){
  const ids=new Set(assignments.filter(a=>String(a.user_id)===String(userId)).map(a=>String(a.task_id)));
  const mine=tasks.filter(task=>ids.has(String(task.id))&&!task.milestone).map(task=>{
    const due=task.due?String(task.due).slice(0,10):null;
    return {...task,due,overdue:Boolean(due&&due<today&&task.status!=='done')};
  }).sort((a,b)=>b.overdue-a.overdue||order[a.status]-order[b.status]||String(a.due||'9999').localeCompare(String(b.due||'9999')));
  const count=status=>mine.filter(task=>task.status===status).length;
  const done=count('done'),timed=mine.filter(task=>task.status==='done'&&task.due&&completedDay(task.completedAt));
  return {tasks:mine,assigned:mine.length,done,doing:count('doing'),todo:count('todo'),overdue:mine.filter(task=>task.overdue).length,
    timed:timed.length,onTime:timed.filter(task=>completedDay(task.completedAt)<=task.due).length,
    percent:mine.length?Math.round(done/mine.length*100):0};
}
// Persian and Arabic keyboards produce different ye and kaf letters.
const fold=text=>String(text||'').normalize('NFKC').replace(/ي/g,'ی').replace(/ك/g,'ک').trim().toLowerCase();
function filterMembers(members,{query='',role=''}={},name=member=>member.username){
  const wanted=fold(query);
  return members.filter(member=>(!role||member.role===role)&&(!wanted||fold(name(member)).includes(wanted)||fold(member.username).includes(wanted)));
}
const rank={admin:0,member:1,viewer:2};
function create(ctx){
  const {el,fa,name,roles}=ctx;
  const members=[...ctx.members].sort((a,b)=>rank[a.role]-rank[b.role]||name(a).localeCompare(name(b),'fa'));
  const stats=new Map(members.map(member=>[member,summarize(member.user_id,ctx.tasks,ctx.assignments)]));
  const pictures=new Map();
  let started=false,pending=[];
  const text=(tag,value,cls)=>el(tag,{text:value,...(cls?{class:cls}:{})});
  function svg(icon){
    const node=document.createElementNS('http://www.w3.org/2000/svg','svg');
    node.setAttribute('viewBox','0 0 24 24');node.setAttribute('aria-hidden','true');node.innerHTML=icons[icon];return node;
  }
  function iconButton(icon,label,action,cls=''){
    const control=el('button',{type:'button',class:'pm-icon '+cls,'aria-label':label,title:label});
    control.append(svg(icon));control.onclick=action;return control;
  }
  function portrait(member){
    const avatar=ctx.avatar(member),src=pictures.get(Number(member.user_id));
    avatar.classList.add('pm-avatar');avatar.dataset.person=String(member.user_id);
    if(src)avatar.replaceChildren(el('img',{src,alt:''}));
    return avatar;
  }
  const isSelf=member=>String(member.user_id)===String(ctx.currentUserId);
  const roleBadge=role=>el('span',{class:'pm-role','data-role':role,text:roles[role]||role});
  function identity(member){
    const via=member.inherited?'دسترسی از طریق تیم':'';
    return el('div',{class:'pm-person'},[portrait(member),el('div',{},[
      el('strong',{},[el('bdi',{text:name(member)}),...(isSelf(member)?[text('small','شما','pm-self')]:[])]),
      ...(via?[text('small',via)]:[])
    ])]);
  }
  function meter(percent,label){
    const bar=el('span',{class:'pm-bar',role:'progressbar','aria-label':label,'aria-valuemin':'0','aria-valuemax':'100','aria-valuenow':String(percent)},[el('i')]);
    bar.firstChild.style.inlineSize=percent+'%';
    return bar;
  }

  function showPerformance(member){
    const data=stats.get(member);
    const tile=(label,value,tone)=>el('div',{'data-tone':tone},[text('dt',label),text('dd',value)]);
    const rows=data.tasks.map(task=>el('li',{},[
      el('span',{class:'pm-task-title',dir:'auto',text:task.title}),
      el('span',{class:'pm-state','data-state':task.status,text:task.label||ctx.statusNames[task.status]}),
      el('span',{class:'pm-due'+(task.overdue?' is-overdue':''),text:task.due?(task.overdue?'عقب‌افتاده · ':'مهلت ')+ctx.dateLabel(task.due):'بدون مهلت'})
    ]));
    // Admins see why the role or removal buttons are missing.
    const managed=ctx.canManage&&member.role!=='admin'&&!(member.can_change_role&&member.can_remove);
    const dialog=ctx.dialog('عملکرد عضو','',[
      el('div',{class:'pm-head'},[identity(member),roleBadge(member.role)]),
      ...(managed?[text('p',(member.can_remove?'نقش این عضو':member.can_change_role?'حضور این عضو در پروژه':'نقش و حضور این عضو')+' از تیم او می‌آید و در مدیریت تیم تغییر می‌کند.','pm-hint')]:[]),
      el('div',{class:'pm-overall'},[text('span','درصد تکمیل وظایف'),text('b',data.assigned?fa(data.percent)+'٪':'—'),meter(data.percent,'درصد تکمیل وظایف')]),
      el('dl',{class:'pm-tiles'},[
        tile('ارجاع‌شده',fa(data.assigned),'neutral'),tile('تکمیل‌شده',fa(data.done),'success'),tile('در حال انجام',fa(data.doing),'info'),
        tile('در انتظار',fa(data.todo),'neutral'),tile('عقب‌افتاده',fa(data.overdue),data.overdue?'error':'neutral'),
        tile('تکمیل در موعد',data.timed?fa(data.onTime)+' از '+fa(data.timed):'—','neutral')
      ]),
      text('h3','وظایف این عضو'),
      rows.length?el('ul',{class:'pm-tasks'},rows):text('p','هنوز وظیفه‌ای به این عضو ارجاع نشده است.','pm-empty')
    ],async()=>{});
    dialog.classList.add('pm-dialog');
  }
  function roleChoice(selected){
    const group=el('fieldset',{class:'pm-choice'},[text('legend','نقش و سطح دسترسی'),...['member','viewer'].map(role=>{
      const input=el('input',{type:'radio',name:'pm-role',value:role});input.checked=role===selected;
      return el('label',{},[input,el('span',{},[text('strong',roles[role]),text('small',access[role])])]);
    })]);
    return {group,value:()=>group.querySelector('input:checked').value};
  }
  function changeRole(member){
    const choice=roleChoice(member.role),assigned=stats.get(member).assigned;
    const warning=text('p','با این تغییر، همهٔ ارجاع‌های '+name(member)+' در مراحل و فازها حذف می‌شود'+(assigned?' ('+fa(assigned)+' وظیفه)':'')+'.','pm-warning');
    const sync=()=>{warning.hidden=choice.value()!=='viewer'||member.role==='viewer';};
    choice.group.onchange=sync;sync();
    const dialog=ctx.dialog('تغییر نقش و دسترسی','ذخیرهٔ نقش',[identity(member),choice.group,warning],async()=>{
      if(choice.value()!==member.role)await ctx.changeRole(Number(member.user_id),choice.value(),'نقش '+name(member)+' به «'+roles[choice.value()]+'» تغییر کرد.');
    });
    dialog.classList.add('pm-dialog');
  }
  function removeMember(member){
    const assigned=stats.get(member).assigned;
    const dialog=ctx.dialog('حذف عضو از پروژه','حذف از پروژه',[identity(member),
      text('p','دسترسی '+name(member)+' به این پروژه قطع می‌شود و همهٔ ارجاع‌های او در مراحل و فازها حذف می‌شود'+(assigned?' ('+fa(assigned)+' وظیفه)':'')+'. خود وظایف باقی می‌مانند.','pm-warning')
    ],()=>ctx.remove(Number(member.user_id),name(member)+' از پروژه حذف شد.'));
    dialog.classList.add('pm-dialog','pm-danger');
  }

  const notice=el('p',{class:'pm-notice',role:'status',tabindex:'-1',text:ctx.notice||''});
  // The button that opened a dialog is gone after the list is rebuilt, so keyboard focus moves here.
  const focusNotice=()=>notice.focus({preventScroll:true});
  function showLink(token){
    const link=new URL(root.location.href);link.search='';link.hash=new URLSearchParams({invite:token});
    const input=el('input',{type:'text',dir:'ltr',readonly:'','aria-label':'لینک دعوت',value:link.href});
    input.onfocus=()=>input.select();
    const state=el('p',{class:'pm-hint',role:'status',text:'این لینک یک بار و تا ۷ روز کار می‌کند و دوباره نمایش داده نمی‌شود.'});
    const copy=el('button',{type:'button',class:'add',text:'کپی لینک'});
    copy.onclick=async()=>{
      try{await root.navigator.clipboard.writeText(link.href);state.textContent='لینک کپی شد.';}
      catch{input.focus();state.textContent='کپی خودکار ممکن نشد. لینک انتخاب‌شده را کپی کنید.';}
    };
    ctx.dialog('لینک دعوت','',[input,state,copy],async()=>{}).classList.add('pm-dialog');
  }
  function addMember(){
    const username=el('input',{type:'text',dir:'ltr',maxlength:'64',autocomplete:'off',autocapitalize:'none',spellcheck:'false','aria-label':'شناسهٔ کاربر'});
    const field=el('label',{},[text('span','شناسهٔ کاربر'),username]);
    const choice=roleChoice('member');
    const method=el('fieldset',{class:'pm-choice'},[text('legend','روش دعوت'),...[['user','با شناسهٔ کاربر','دعوت‌نامه در برنامه به او می‌رسد'],['link','با لینک یک‌بارمصرف','لینک را خودتان می‌فرستید']].map(([value,title,hint],index)=>{
      const input=el('input',{type:'radio',name:'pm-method',value});input.checked=!index;
      return el('label',{},[input,el('span',{},[text('strong',title),text('small',hint)])]);
    })]);
    const byLink=()=>method.querySelector('input:checked').value==='link';
    const dialog=ctx.dialog('افزودن عضو','ارسال دعوت',[method,field,choice.group,text('p','عضو جدید پس از پذیرش دعوت به پروژه اضافه می‌شود.','pm-hint')],async()=>{
      const value=username.value.trim().toLowerCase();
      if(!byLink()){
        if(!value){username.focus();throw Error('شناسهٔ کاربر را وارد کنید.');}
        if(members.some(member=>fold(member.username)===value))throw Error('این کاربر اکنون عضو پروژه است.');
        if(pending.some(invite=>fold(invite.username)===value))throw Error('برای این کاربر دعوت‌نامهٔ فعالی وجود دارد.');
      }
      let result;
      try{result=await ctx.invite({role:choice.value(),...(byLink()?{}:{username:value})});}
      catch(error){throw error.code==='not_found'?Error('کاربری با این شناسه پیدا نشد.'):error;}
      notice.textContent=byLink()?'لینک دعوت ساخته شد.':'دعوت‌نامه برای '+value+' ارسال شد.';
      void loadInvitations();
      if(byLink())root.setTimeout(()=>showLink(result.invite_token));
    });
    dialog.classList.add('pm-dialog');
    const submit=dialog.querySelector('footer button');
    method.onchange=()=>{field.hidden=byLink();submit.textContent=byLink()?'ساخت لینک':'ارسال دعوت';};
    username.focus();
  }

  const invitations=el('section',{class:'pm-invites','aria-label':'دعوت‌نامه‌های در انتظار',hidden:''});
  async function loadInvitations(){
    if(!ctx.canManage)return;
    try{
      pending=await ctx.invitations();
      invitations.hidden=!pending.length;
      invitations.replaceChildren(text('h3','در انتظار پذیرش ('+fa(pending.length)+')'),el('ul',{},pending.map(invite=>{
        const who=invite.username||'لینک یک‌بارمصرف';
        const revoke=iconButton('remove','لغو دعوت '+who,()=>{
          const dialog=ctx.dialog('لغو دعوت','لغو دعوت',[text('p','دعوت «'+who+'» لغو شود؟ پس از آن قابل پذیرش نیست.','pm-warning')],async()=>{
            await ctx.revoke(Number(invite.id));notice.textContent='دعوت لغو شد.';await loadInvitations();root.setTimeout(focusNotice);
          });
          dialog.classList.add('pm-dialog','pm-danger');
        },'is-danger');
        const mark=el('span',{class:'pm-avatar pm-invite-mark','aria-hidden':'true'});mark.append(svg(invite.username?'add':'link'));
        return el('li',{},[mark,el('bdi',{text:who}),roleBadge(invite.role),revoke]);
      })));
    }catch(error){
      invitations.hidden=false;
      const retry=el('button',{type:'button',class:'ghost',text:'تلاش دوباره'});retry.onclick=()=>void loadInvitations();
      invitations.replaceChildren(text('p','دعوت‌نامه‌ها دریافت نشدند. '+error.message),retry);
    }
  }

  const search=el('input',{type:'search',maxlength:'100',placeholder:'جست‌وجوی اعضا…','aria-label':'جست‌وجوی اعضا'});
  const role=el('select',{'aria-label':'نقش'},[['','همهٔ نقش‌ها'],...Object.entries(roles)].map(([value,label])=>el('option',{value,text:label})));
  const list=el('ul',{class:'pm-list'});
  const count=el('p',{class:'pm-count',role:'status'});
  const headings=['عضو','نقش','ارجاع‌شده','تکمیل‌شده','در حال انجام','درصد تکمیل','عملیات'];
  function row(member){
    const data=stats.get(member),who=name(member);
    const number=(label,value,tone)=>el('div',{class:'pm-number','data-tone':tone},[text('span',label),text('b',fa(value))]);
    return el('li',{class:'pm-row'},[
      identity(member),el('div',{class:'pm-role-cell'},[roleBadge(member.role)]),
      number('ارجاع‌شده',data.assigned,'neutral'),number('تکمیل‌شده',data.done,'success'),number('در حال انجام',data.doing,'info'),
      el('div',{class:'pm-progress'},[text('span','درصد تکمیل'),text('b',data.assigned?fa(data.percent)+'٪':'—'),meter(data.percent,'درصد تکمیل وظایف '+who)]),
      el('div',{class:'pm-actions'},[
        iconButton('performance','جزئیات عملکرد '+who,()=>showPerformance(member)),
        ...(ctx.canManage&&member.can_change_role?[iconButton('role','تغییر نقش '+who,()=>changeRole(member))]:[]),
        ...(ctx.canManage&&member.can_remove?[iconButton('remove','حذف '+who+' از پروژه',()=>removeMember(member),'is-danger')]:[])
      ])
    ]);
  }
  function draw(){
    const shown=filterMembers(members,{query:search.value,role:role.value},name);
    list.replaceChildren(...shown.map(row));
    table.hidden=!shown.length;
    count.dataset.state=shown.length?'ready':'empty';
    count.textContent=!shown.length?'عضوی با این جست‌وجو یا نقش پیدا نشد.':shown.length===members.length?fa(members.length)+' عضو':fa(shown.length)+' از '+fa(members.length)+' عضو';
  }
  search.oninput=role.onchange=draw;
  const table=el('div',{class:'pm-table'},[el('div',{class:'pm-row pm-headings','aria-hidden':'true'},headings.map(label=>text('span',label))),list]);
  const tools=el('div',{class:'pm-tools'},[search,role]);
  if(ctx.canManage){
    const add=el('button',{type:'button',class:'add pm-add'});add.append(svg('add'),text('span','افزودن عضو'));add.onclick=addMember;tools.append(add);
  }
  const element=el('section',{class:'project-members','aria-label':'اعضای پروژه'},[tools,notice,count,table,invitations]);
  draw();
  async function loadPictures(){
    const ids=members.filter(member=>member.avatar!=null).map(member=>Number(member.user_id));
    // The API accepts 50 people per request.
    for(let start=0;start<ids.length;start+=50){
      try{
        for(const [id,value] of Object.entries(await ctx.avatars(ids.slice(start,start+50)))){
          const src=ctx.avatarSource(value.image);if(src)pictures.set(Number(id),src);
        }
      }catch{/* Initials stay visible. */}
    }
    for(const avatar of element.querySelectorAll('.pm-avatar[data-person]')){
      const src=pictures.get(Number(avatar.dataset.person));
      if(src)avatar.replaceChildren(el('img',{src,alt:''}));
    }
  }
  return {element,load(){if(started)return;started=true;if(ctx.notice)focusNotice();void loadPictures();void loadInvitations();}};
}
const api={create,summarize,filterMembers,completedDay};
root.TusTaskMembers=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
