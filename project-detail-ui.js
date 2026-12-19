// صفحهٔ جزئیات پروژه، جدول مراحل و مدیریت اعضای پروژه.
(function () {
'use strict';
const V2 = window.ViraV2;
const {activateShell, button, call, currentView, downloadProjectFile, encodeProjectFile, home,
  node, openStageComments, panel, projectButton, projectDateLabel, projectDelete, projectDialog,
  projectDue, projectField, projectIcon, projectIconButton, projectPriorities, projectStage, reset,
  roles, select, shellButton, shellIcon, stageElapsed, stagePriorityBadges, statusNames,
  workspaceNames} = V2;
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
function projectPerson(member,name) {
  const fullName=name(member);
  return el('span',{class:'project-detail-person',title:fullName},[
    el('span',{class:'project-detail-avatar','aria-hidden':'true',text:Array.from(fullName.trim())[0]||'؟'}),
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
}
async function showProject(project) {
  if(project.kind==='project')activateShell('projects');
  const current = reset(project.title);
  const isProject = project.kind === 'project';
  if (isProject) panel.dataset.projectView = 'detail';
  const project_id = project.id;
  let admin = project.role === 'admin';
  const [{tasks, dependencies, assignments, pending_assignments = [], declined_assignments = []}, {members}] = await Promise.all([
    call('tasks', {project_id}), call('members', {project_id})
  ]);
  const access=isProject?await call('project_access',{project_id}):null;
  if (current !== currentView()) return;
  if(isProject){
    project={...project,permissions:access.permissions,archived:access.archived};
    admin=admin&&!access.archived;
  }
  const canEdit=isProject&&!access.archived&&Boolean(Number(access.permissions)&64);
  const canAssign=isProject&&!access.archived&&Boolean(Number(access.permissions)&32);
  const canComplete=isProject&&!access.archived&&Boolean(Number(access.permissions)&128);
  const refresh = () => Promise.all([showProject(project), V2.refreshAssigned()]);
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
  const menu = el('details',{class:'project-detail-menu'},[
    el('summary',{'aria-label':'مدیریت پروژه',title:'مدیریت پروژه'},[shellIcon('more')]),navigation
  ]);
  const attachments=el('div',{class:'project-detail-attachments'});
  const actionButton = isProject ? projectButton : button;
  const back=actionButton('بازگشت به '+workspaceNames[project.kind],()=>home(project.kind));
  if(isProject&&admin)navigation.append(projectButton('اعضا و دسترسی',()=>manage(project,members,name)));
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
  let addStage;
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
    if(isProject)addStage=projectButton('مرحلهٔ جدید',()=>{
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
        if(current===currentView()) void refresh().catch(error=>alert(error.message));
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
  const completed = tasks.filter(task => task.status === 'done').length;
  const percentage = tasks.length ? Math.round(completed / tasks.length * 100) : 0;
  const progress = node('p', 'پیشرفت پروژه: ' + fa(percentage) + '٪ · ' + fa(completed) + ' از ' + fa(tasks.length));
  const stageList=el('section',{class:'project-stage-table','aria-label':'مراحل پروژه'});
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
      ['مراحل تکمیل‌شده',fa(completed)+' از '+fa(tasks.length),'tasks'],
      ['مهلت پروژه',project.due_at?projectDateLabel(project.due_at):'—','calendar'],
      ['مراحل باقی‌مانده',fa(tasks.length-completed),'projects']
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
      node('h3','توضیحات پروژه'),el('p',{class:'project-description',text:project.description||'توضیحی ثبت نشده است.'})
    ]);
    if(!attachments.childElementCount)attachments.append(node('p','پیوستی ثبت نشده است.'));
    const memberList=el('ul',{class:'project-detail-members'},members.map(member=>el('li',{},[
      projectPerson(member,name),node('span',roles[member.role]||'')
    ])));
    const activity=el('ul',{},tasks.filter(task=>task.completed_at)
      .sort((a,b)=>b.completed_at.localeCompare(a.completed_at))
      .map(task=>node('li','تکمیل «'+task.title+'» · '+projectDateLabel(task.completed_at))));
    const stages=el('div',{class:'project-detail-stages'});
    const tabs=el('div',{class:'project-detail-tabs',role:'group','aria-label':'بخش‌های پروژه'});
    const panes=[stages,overview,attachments,memberList,activity.childElementCount?activity:node('p','تکمیلی برای این پروژه ثبت نشده است.')];
    const tabButtons=['مراحل پروژه','نمای کلی','پیوست‌ها','اعضا','فعالیت‌ها'].map((label,index)=>{
      const tab=shellButton(label,['tasks','reports','projects','team','activity'][index],()=>activate(index));
      return tab;
    });
    function activate(index){
      panes.forEach((pane,i)=>{pane.hidden=i!==index;tabButtons[i].setAttribute('aria-pressed',String(i===index));});
    }
    tabs.append(...tabButtons);
    activate(0);
    stages.append(stageList);
    panel.prepend(breadcrumb,toolbar,summary,meter,tabs,...panes);
  } else panel.append(progress);
  for (const task of tasks) {
    const row = node('section');
    if (isProject) row.className = 'project-task';
    const task_id = task.id;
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
      const ownersCell=el('div',{class:'project-stage-assignees'},people.length?people.map(person=>projectPerson(person,name)):[node('span','—')]);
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
      const completion=projectButton(task.status==='done'?'✓':'',async()=>{
        await call('status',{task_id,status:task.status==='done'?'todo':'done'});
        await refresh();
      });
      completion.classList.add('project-stage-completion');
      completion.setAttribute('aria-label','تکمیل مرحله: '+task.title);
      completion.setAttribute('aria-pressed',String(task.status==='done'));
      completion.title='تغییر وضعیت تکمیل';
      const blocked=dependencies.some(edge=>edge.task_id===task_id&&tasks.find(item=>item.id===edge.prerequisite_id)?.status!=='done');
      completion.disabled=!(canEdit||(canComplete&&assigned.some(id=>String(id)===String(project.current_user_id))))
        ||(task.status!=='done'&&blocked);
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
        identity,ownersCell,el('span',{class:'project-stage-state','data-state':task.status,text:task.status==='todo'?'در انتظار':statusNames[task.status]}),
        priorityLabel,due,el('div',{class:'project-stage-focus'},focus?[focus]:[]),actionMenu
      ]),details);
      row.dataset.stageSearch=[task.title,...people.map(name)].join(' ');
      row.dataset.stageStatus=task.status;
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
      },true),statusControl(task,refresh));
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
      }), statusControl(task, refresh));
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
  if(isProject) projectStageTable(stageList,members,name,addStage);
}
async function manage(project, members, name) {
  const current = reset('دعوت و دسترسی اعضا');
  if (project.kind === 'project') panel.dataset.projectView = 'members';
  const project_id = project.id;
  const {invitations} = await call('project_invitations', {project_id});
  if (current !== currentView()) return;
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
Object.assign(V2, {showProject, statusControl});
})();
