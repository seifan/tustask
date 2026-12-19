// مدیریت تیم‌ها، اعضا، نقش‌ها و دسترسی‌ها.
(function () {
'use strict';
const V2 = window.ViraV2;
const {call, currentView, messages, node, panel, projectButton, projectChip, projectDialog,
  projectField, projectIcon, projectIconButton, reset, select} = V2;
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
const teamName=m=>m.username||('کاربر '+fa(m.user_id));
const teamRoleName=r=>teamRoleLabels[r]||r;
function teamAvatar(member) {
  const name=teamName(member);
  const tone=Array.from(name).reduce((n,c)=>n+c.codePointAt(0),0)%6;
  return el('span',{class:'team-avatar','data-tone':tone,title:name,'aria-label':name,text:Array.from(name)[0]?.toUpperCase()||'؟'});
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
  if(current!==currentView())return;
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
    if(current!==currentView())return;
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
  if(current!==currentView())return;
  if(section==='roles') {
    panel.append(el('div',{class:'team-stack'},details.map(d=>el('article',{class:'team-row'},[
      node('strong',d.team.title),node('small',fa(d.roles.length)+' نقش'),
      projectButton('مشاهده نقش‌ها',()=>teamPage({id:d.team.team_id},'roles'))
    ]))));return;
  }
  const workspace=await teamRequest('team_users');
  if(current!==currentView())return;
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
  if(current!==currentView())return;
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
          await V2.showProject(project);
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
Object.assign(V2, {teamInviteRoles, teamManagement, teamRoleName});
})();
