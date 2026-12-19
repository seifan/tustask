// فهرست و ساخت پروژه‌ها، پیوست پروژه و کامنت مراحل.
(function () {
'use strict';
const V2 = window.ViraV2;
const {button, call, currentView, messages, node, panel, priorityDot, projectButton, projectChip,
  projectDateLabel, projectDialog, projectField, projectIcon, projectOptions, projectPriorities,
  projectStage, reset, roles, shellIcon, teamManagement, workspaceNames} = V2;
async function home(kind = 'project') {
  if(kind==='team')return teamManagement();
  if (kind === 'project') return projectHome();
  const current = reset(workspaceNames[kind]);
  panel.append(button('دعوت‌نامه‌ها', V2.invites));
  const {projects} = await call('projects');
  if (current !== currentView()) return;
  const newLabel = {project:'پروژهٔ جدید',team:'فضای کار تیمی جدید',workflow:'فرایند جدید'}[kind];
  panel.append(button(newLabel, async () => {
    const title = prompt('عنوان');
    if (!title?.trim()) return;
    const {id} = await call('create_project', {title, kind});
    await V2.showProject({id, title, kind, role:'admin'});
  }), button('شناسهٔ کاربری برای دعوت', async () => {
    const username = prompt('شناسهٔ انگلیسی، ۳ تا ۳۲ حرف، عدد یا زیرخط');
    if (username?.trim()) await call('profile', {username});
  }));
  const visible = projects.filter(project => project.kind === kind);
  if (!visible.length) panel.append(node('p', 'هنوز موردی در این بخش ثبت نشده است.'));
  for (const project of visible) panel.append(node('hr'), button(project.title + ' · ' + roles[project.role], () => V2.showProject(project)));
}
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
  const current=currentView();
  const scope={project_id:project.id,task_id:task.id};
  const {comments}=await call('stage_comments',scope);
  if(current!==currentView())return;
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
function newProject(current, teams) {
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
    if(current===currentView())void V2.showProject({id,title:payload.title,kind:'project',role:'admin',due_at:payload.due_date,category:payload.category,priority:payload.priority,
      description:payload.description,attachment_name:file?.name}).catch(error=>alert(error.message));
  });
  void loadTeams();
}
async function projectHome() {
  const current = reset(workspaceNames.project);
  panel.dataset.projectView = 'list';
  let teams=[];
  const create = projectButton('پروژهٔ جدید',()=>newProject(current,teams),true);
  create.disabled=true;
  const list = el('div', {class:'project-list','aria-busy':'true'}, [el('p', {role:'status',text:'در حال بارگیری پروژه‌ها…'})]);
  panel.append(create, list);
  try {
    const {projects} = await call('projects');
    if (current !== currentView()) return;
    teams=projects.filter(item=>item.kind==='team'&&['admin','member'].includes(item.role));
    create.disabled=false;
    const visible = projects.filter(project => project.kind === 'project');
    const cards = visible.map(project => {
      const card = projectButton('', () => V2.showProject(project));
      card.classList.add('project-card');
      const priority=project.priority||'normal';
      const date=project.due_at?projectDateLabel(project.due_at):'';
      card.dataset.priority=priority;
      card.title='اولویت '+projectPriorities[priority];
      card.setAttribute('aria-label',[project.title,date,card.title].filter(Boolean).join('، '));
      const details=el('span',{class:'workspace-card-details'},[node('strong',project.title)]);
      const meta=[project.category,date].filter(Boolean).join(' · ');
      if(meta)details.append(node('small',meta));
      card.append(el('span',{class:'workspace-icon','aria-hidden':'true'},[shellIcon('projects')]),details,priorityDot(priority));
      return card;
    });
    list.replaceChildren(...(cards.length ? cards : [node('p','هنوز پروژه‌ای ندارید.')]));
  } catch (error) {
    if (current !== currentView()) return;
    list.replaceChildren(el('p', {role:'status',text:error.message}), projectButton('تلاش دوباره', projectHome));
  } finally { list.removeAttribute('aria-busy'); }
}
Object.assign(V2, {downloadProjectFile, encodeProjectFile, home, openStageComments, projectDelete,
  stageElapsed});
})();
