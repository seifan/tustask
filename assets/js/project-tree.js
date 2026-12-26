(function (root) {
  'use strict';
  const key = value => value == null ? null : String(value);
  const flag = value => value === true || Number(value) === 1;
  const group = (map, id, value) => {
    const k=key(id);
    if(!map.has(k))map.set(k,[]);
    map.get(k).push(value);
  };
  function buildModel(data) {
    const phases=data.phases||[], allTasks=data.tasks||[], tasks=allTasks.filter(t=>!flag(t.is_milestone)), phaseIds=new Set(phases.map(p=>key(p.id)));
    const roots=new Map(), children=new Map(), checks=new Map(), owners=new Map(), blocked=new Set();
    for(const task of tasks) {
      if(task.parent_id!=null)group(children,task.parent_id,task);
      else group(roots,phaseIds.has(key(task.phase_id))?task.phase_id:null,task);
    }
    for(const item of data.checklist||[])group(checks,item.task_id,item);
    for(const item of data.assignments||[])group(owners,'task:'+key(item.task_id),item.user_id);
    for(const item of data.phase_assignments||[])group(owners,'phase:'+key(item.phase_id),item.user_id);
    // Legacy milestones stay in dependency calculations even though the tree hides them.
    const taskById=new Map(allTasks.map(t=>[key(t.id),t]));
    for(const edge of data.dependencies||[]) {
      const pre=taskById.get(key(edge.prerequisite_id));
      if(pre&&(pre.effective_status||pre.status)!=='done')blocked.add(key(edge.task_id));
    }
    return {phases,roots,children,checks,owners,blocked};
  }
  function create(config) {
    const {project,members,canEdit,canAssign,canComplete,dialog,field,button,request,onChange}=config;
    const state=config.state||{expanded:new Set(),initialized:false};
    const element=document.createElement('section');
    element.className='project-tree';
    element.setAttribute('aria-label','ساختار پروژه');
    let data=null, model=null, loading=null, body=null, expandMatches=false;
    const filters={query:'',status:'',priority:'',owner:'',deadline:'',sort:'original'};
    const visibleTasks=new Set(), visiblePhases=new Set();
    const filtering=()=>Boolean(filters.query||filters.status||filters.priority||filters.owner||filters.deadline);
    const make=(tag,cls,text)=>{
      const el=document.createElement(tag);
      if(cls)el.className=cls;
      if(text!=null)el.textContent=text;
      return el;
    };
    const input=(type,value='')=>{
      const el=make('input');el.type=type;el.value=value??'';return el;
    };
    const titleInput=value=>{const el=input('text',value);el.maxLength=190;return el;};
    const noteInput=value=>{const el=make('textarea');el.maxLength=2000;el.value=value||'';return el;};
    const select=(options,value)=>{
      const el=make('select');
      for(const [id,label] of options){const option=make('option','',label);option.value=id;el.append(option);}
      if(value!=null)el.value=String(value);
      return el;
    };
    const dateValue=value=>value?String(value).slice(0,10):'';
    const fa=value=>Number(value||0).toLocaleString('fa-IR');
    const priorityOptions=[['normal','عادی'],['important','مهم'],['urgent','ضروری']];
    const memberName=m=>m.display_name||m.username||'کاربر '+fa(m.user_id);
    const memberById=new Map(members.map(m=>[key(m.user_id),m]));
    const shapes={
      phase:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
      task:'<rect x="4" y="4" width="16" height="17" rx="2"/><path d="m8 12 3 3 5-6"/>',
      subtask:'<path d="M5 4v10h7m-3-3 3 3-3 3"/><rect x="14" y="10" width="7" height="8" rx="1"/>',
      plus:'<path d="M12 5v14M5 12h14"/>',
      edit:'<path d="m4 20 5-1L21 7l-4-4L5 15Z"/>',
      trash:'<path d="M3 6h18M8 6V3h8v3m3 0-1 15H6L5 6m5 4v7m4-7v7"/>'
    };
    function glyph(kind) {
      const el=make('span','project-tree-icon');
      el.setAttribute('aria-hidden','true');
      el.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+shapes[kind]+'</svg>';
      return el;
    }
    function iconButton(kind,label,fn) {
      const b=button('',fn);b.classList.add('project-tree-icon-button');b.title=label;b.setAttribute('aria-label',label);
      b.append(glyph(kind));return b;
    }
    const revision=()=>Number(data.project.schedule_revision);
    const conflict=()=>Error('ساختار پروژه تغییر کرده است. پنجره را ببندید و اطلاعات تازه را بررسی کنید.');
    async function write(action,payload,expected) {
      if(!data||expected!==revision())throw conflict();
      try {
        await request(action,{project_id:project.id,revision:expected,...payload});
      } catch(error) {
        if(error.code==='conflict'){await load(true);throw conflict();}
        throw error;
      }
      try {await onChange(state);}
      catch(error) {await load(true);throw Error('تغییر ثبت شد. برای دیدن نتیجه، صفحه را تازه کنید.');}
    }
    function openKey(k) {state.expanded.add(k);}
    function toggle(k) {
      if(state.expanded.has(k))state.expanded.delete(k);else state.expanded.add(k);
      render();
      Array.from(element.querySelectorAll('[data-tree-key]')).find(el=>el.dataset.treeKey===k)?.focus();
    }
    function disclosure(k,label) {
      const el=make('button','project-tree-disclosure',state.expanded.has(k)?'⌄':'‹');
      el.type='button';el.dataset.treeKey=k;
      el.setAttribute('aria-expanded',String(state.expanded.has(k)));
      el.setAttribute('aria-label',(state.expanded.has(k)?'بستن ':'باز کردن ')+label);
      el.onclick=()=>toggle(k);
      return el;
    }
    function menu(actions) {
      const details=make('details','project-tree-menu');
      const summary=make('summary','','⋯');
      summary.title='عملیات';summary.setAttribute('aria-label','عملیات');
      const body=make('div','project-tree-menu-body');
      for(const [label,action] of actions){
        const control=button(label,async()=>{details.open=false;await action();});
        body.append(control);
      }
      details.append(summary,body);return details;
    }
    function ownerControl(ids) {
      const box=make('fieldset','project-tree-owners');
      box.append(make('legend','','مسئولان'));
      const selected=new Set(ids.map(key));
      const options=new Map(members.filter(m=>m.role!=='viewer').map(m=>[key(m.user_id),memberName(m)]));
      for(const p of config.pendingAssignments||[])if(selected.has(key(p.user_id)))options.set(key(p.user_id),p.username+' (در انتظار)');
      for(const [id,label] of options) {
        const row=make('label'), check=input('checkbox',id);
        check.checked=selected.has(id);row.append(check,document.createTextNode(label));box.append(row);
      }
      return {element:box,values:()=>Array.from(box.querySelectorAll('input:checked'),el=>el.value)};
    }
    function editEntity(kind,record=null,placement={}) {
      const expected=revision(), phase=kind==='phase', sub=kind==='subtask';
      const title=titleInput(record?.title), note=noteInput(record?.description);
      const priority=select(priorityOptions,record?.priority||'normal');
      const fields=[field('عنوان',title),...(!phase?[field('توضیحات',note)]:[]),field('اولویت',priority)];
      const ids=record?(model.owners.get((phase?'phase:':'task:')+key(record.id))||[]):[];
      const pending=record&&!phase?(config.pendingAssignments||[]).filter(p=>key(p.task_id)===key(record.id)).map(p=>p.user_id):[];
      const original=[...new Set([...ids,...pending].map(key))];
      const defaults=!record&&config.formTeamId===null?[project.owner_id]:[];
      const noTeam=config.formTeamId===null;
      const owners=canAssign&&!phase&&!noTeam?ownerControl(record?original:defaults):null;
      let start=null,end=null,auto=null;
      if(phase) fields.push(make('small','','بازه زمانی فاز از مرحله‌های آن محاسبه می‌شود.'));
      else if(!record||!flag(record.has_subtasks)) {
        start=config.dateControl(dateValue(record?.start_on),'تاریخ شروع',true,null,true);
        end=config.dateControl(dateValue(record?.due_at),'تاریخ پایان',true,null,true);
        fields.push(start.field,end.field);
      }
      if(noTeam&&!phase)fields.push(make('small','','مسئول پیش‌فرض سازندهٔ پروژه است.'));
      if(!phase&&owners&&config.formTeamId!==undefined&&(sub||flag(record?.auto_assign))){
        auto=input('checkbox');auto.checked=record?flag(record.auto_assign):true;fields.push(field(sub?'تخصیص خودکار از مرحلهٔ والد':'تخصیص خودکار از والد قبلی',auto));
        owners.element.hidden=auto.checked;auto.onchange=()=>{owners.element.hidden=auto.checked;};
      }
      if(owners)fields.push(owners.element);
      if(phase)fields.push(field('توضیحات',note));
      const label=phase?'فاز':sub?'زیرکار':'مرحله';
      dialog((record?'ویرایش ':'افزودن ')+label,'ذخیره',fields,async()=>{
        if(!title.value.trim()){title.focus();throw Error('عنوان را وارد کنید.');}
        const values={title:title.value.trim(),description:note.value.trim(),priority:priority.value};
        if(noTeam&&!phase)values.auto_assign=true;
        else if(auto)values.auto_assign=auto.checked;
        else if(!record&&!phase&&!sub&&config.formTeamId!=null)values.auto_assign=false;
        if(start) {
          values.start_date=start.value()||null;values.end_date=end.value()||null;
          if(start.value()&&end.value()&&start.value()>end.value())throw Error('تاریخ پایان باید پس از شروع باشد.');
        }
        if(owners&&!auto?.checked) {
          const chosen=owners.values();
          if(!record||chosen.slice().sort().join(',')!==original.slice().sort().join(','))values.assignee_ids=chosen;
        }
        if(!record&&!phase)Object.assign(values,placement);
        openKey('project');
        if(placement.phase_id!=null)openKey('phase:'+key(placement.phase_id));
        if(placement.parent_id!=null)openKey('task:'+key(placement.parent_id));
        await write('project_structure_save',{entity:kind,...(record?{id:record.id}:{}),data:values},expected);
      });
    }
    function removeEntity(kind,record) {
      if(!confirm('این مورد و زیرمجموعه‌های آن حذف شوند؟'))return;
      return write('project_structure_delete',{entity:kind,id:record.id,confirm:true},revision())
        .catch(error=>alert(error.message));
    }
    function moveTask(task) {
      const expected=revision();
      const choice=select([['','بدون فاز'],...model.phases.map(p=>[key(p.id),p.title])],key(task.phase_id)||'');
      dialog('انتقال مرحله','انتقال',[field('فاز مقصد',choice)],async()=>{
        if(choice.value)openKey('phase:'+choice.value);
        await write('project_task_move',{task_id:task.id,phase_id:choice.value||null},expected);
      });
    }
    async function convertTask(task) {
      const expected=revision();
      const info=await request('project_task_convert_phase_preview',{project_id:project.id,revision:expected,task_id:task.id});
      if(Number(info.revision)!==expected){await load(true);throw conflict();}
      const content=make('div','project-tree-conversion');
      content.append(make('p','','زیرکارها و موارد چک‌لیست به وظایف فاز جدید تبدیل می‌شوند.'));
      content.append(make('p','',fa(info.subtasks)+' زیرکار، '+fa(info.checklist)+' مورد چک‌لیست، '+fa(info.attachments)+' پیوست'));
      if(!info.can_convert)content.append(make('p','','ابتدا وابستگی‌ها، دعوت‌های در انتظار یا مجوز واگذاری را بررسی کنید.'));
      dialog('تبدیل به فاز',info.can_convert?'تأیید تبدیل':'',[content],async()=>{
        if(!info.can_convert)return;
        await write('project_task_convert_phase',{task_id:task.id,confirm:true},expected);
      });
    }
    function editCheck(task,item=null) {
      const expected=revision(), title=titleInput(item?.title);
      dialog(item?'ویرایش چک‌لیست':'افزودن مورد چک‌لیست','ذخیره',[field('عنوان',title)],async()=>{
        if(!title.value.trim()){title.focus();throw Error('عنوان را وارد کنید.');}
        openKey('task:'+key(task.id));openKey('project');
        await write('project_checklist_save',{task_id:task.id,...(item?{item_id:item.id}:{}),title:title.value.trim()},expected);
      });
    }
    function editProgress(task) {
      const expected=revision(), value=input('number',task.effective_progress??task.progress??0);
      const max=task.approval_required&&task.status!=='done'?99:100;
      value.min='0';value.max=String(max);value.step='1';
      const options=(data.workflow||[{id:'todo',name:'در انتظار',type:'todo'},{id:'doing',name:'در حال انجام',type:'doing'},{id:'done',name:'تکمیل‌شده',type:'done'}]).filter(o=>max===100||o.type!=='done');
      const selected=()=>options.find(o=>o.id===status.value)||options[0];
      const status=select(options.map(o=>[o.id,o.name]),options.find(o=>o.id===task.custom_status_id&&o.type===task.status)?.id||options.find(o=>o.type===task.status)?.id||'todo');
      status.onchange=()=>{const type=selected().type;if(type==='done')value.value=100;else if(type==='todo')value.value=0;else if(Number(value.value)===100)value.value=0;};
      value.oninput=()=>{const n=Number(value.value),type=n===100&&max===100?'done':n>0?'doing':'todo';if(selected().type!==type)status.value=options.find(o=>o.type===type).id;};
      dialog('تغییر وضعیت و پیشرفت','ذخیره',[field('وضعیت',status),field('درصد پیشرفت',value)],async()=>{
        const progress=Number(value.value),choice=selected();
        if(value.value===''||!Number.isInteger(progress)||progress<0||progress>max)throw Error('درصد پیشرفت را در محدودهٔ مجاز وارد کنید.');
        await write('project_task_progress',{task_id:task.id,status:choice.type,progress,...(data.workflow?{custom_status_id:choice.id}:{})},expected);
      });
    }
    function editDependencies(task) {
      const existing=(data.dependencies||[]).filter(edge=>key(edge.task_id)===key(task.id));
      const allTasks=data.tasks||[];
      const tasks=allTasks.filter(t=>!flag(t.is_milestone)&&key(t.id)!==key(task.id));
      const options=[
        ...tasks.filter(t=>!existing.some(e=>key(e.prerequisite_id)===key(t.id))).map(t=>['add:'+t.id,'افزودن · '+t.title]),
        ...existing.map(e=>allTasks.find(t=>key(t.id)===key(e.prerequisite_id))).filter(Boolean)
          .map(t=>['remove:'+t.id,(flag(t.is_milestone)?'حذف پیش‌نیاز قدیمی · ':'حذف · ')+t.title])
      ];
      const choice=select(options), expected=revision();
      dialog('پیش‌نیازها',options.length?'ثبت':'',[field('عملیات',choice)],async()=>{
        const [operation,id]=choice.value.split(':');
        if(!id)return;
        await write('project_dependency_save',{operation,task_id:task.id,prerequisite_id:Number(id)},expected);
      });
    }
    function canFinish(task) {
      return canEdit||(canComplete&&(model.owners.get('task:'+key(task.id))||[]).some(id=>key(id)===key(project.current_user_id)));
    }
    function ownerText(type,id) {
      return (model.owners.get(type+':'+key(id))||[]).map(uid=>memberById.get(key(uid))||
        (config.pendingAssignments||[]).find(p=>key(p.task_id)===key(id)&&key(p.user_id)===key(uid))).filter(Boolean)
        .map(m=>memberName(m)+(m.pending?' (در انتظار دعوت)':'')).join('، ');
    }
    function moveNodes(){
      if(!model)return [];
      const nodes=[];
      function taskNode(task,parent){
        const id='t:'+key(task.id);
        nodes.push({id,parent,kind:flag(task.is_milestone)?'milestone':'task',label:task.title});
        for(const child of model.children.get(key(task.id))||[])taskNode(child,id);
      }
      for(const phase of model.phases){
        const id='p:'+key(phase.id);nodes.push({id,parent:null,kind:'phase',label:phase.title});
        for(const task of model.roots.get(key(phase.id))||[])taskNode(task,id);
      }
      for(const task of model.roots.get(null)||[])taskNode(task,null);
      return nodes;
    }
    const mover=canEdit&&root.ViraProjectDrag?.create({scope:element,getNodes:moveNodes,dialog,field,
      canStart:()=>{if(filtering()||filters.sort!=='original'){alert('برای جابه‌جایی، فیلتر و مرتب‌سازی را پاک کنید.');return false;}return true;},
      move:async({sourceId,parentId,beforeId})=>{
        const parse=id=>id?Number(id.split(':')[1]):null;
        const kind=sourceId.startsWith('p:')?'phase':'task';
        const parentKind=!parentId?'root':parentId.startsWith('p:')?'phase':'task';
        openKey('project');
        const nodes=moveNodes();
        for(let id=parentId;id;id=nodes.find(n=>n.id===id)?.parent||null)
          openKey((id.startsWith('p:')?'phase:':'task:')+parse(id));
        state.moveFocus=sourceId;
        try{await write('project_structure_move',{kind,id:parse(sourceId),parent_kind:parentKind,
          parent_id:parse(parentId),before_id:parse(beforeId)},revision());}
        catch(error){delete state.moveFocus;throw error;}
      }});
    function rowBase(label,kind,progress,extra='') {
      const row=make('div','project-tree-row project-tree-'+kind);
      const text=make('div','project-tree-identity');
      text.append(make('strong','',label));
      if(extra)text.append(make('small','',extra));
      if(shapes[kind])row.append(glyph(kind));
      row.append(text);
      if(progress!=null) {
        const meter=make('span','project-tree-progress',fa(progress)+'٪');
        meter.setAttribute('aria-label','پیشرفت '+fa(progress)+' درصد');row.append(meter);
      }
      return row;
    }
    function branch(k,label,row,children,columns=null) {
      const li=make('li','project-tree-branch');
      li.classList.add('project-tree-branch-'+(row.classList.contains('project-tree-phase')?'phase':
        row.classList.contains('project-tree-root')?'root':'task'));
      if(children)row.prepend(disclosure(k,label));
      else row.prepend(make('span','project-tree-spacer'));
      if(columns)layoutTaskRow(row,columns);
      li.append(row);
      if(children&&state.expanded.has(k))li.append(children());
      return li;
    }
    function layoutTaskRow(row,columns) {
      const title=make('div','project-tree-name'), actions=make('div','project-tree-actions');
      for(const child of Array.from(row.children)){
        if(child.matches('.project-move-handle,.project-tree-disclosure,.project-tree-spacer,.project-tree-icon,.project-tree-identity,.project-tree-progress,input[type=checkbox]'))title.append(child);
        else actions.append(child);
      }
      row.append(title);
      for(const [label,value,kind] of columns){
        const cell=make('div','project-tree-cell'+(kind?' project-tree-'+kind:''));
        cell.dataset.label=label;cell.setAttribute('aria-label',label+'، '+value);if(kind==='state'&&row.dataset.workflowColor)cell.style.borderInlineStart='3px solid '+row.dataset.workflowColor;
        const ownerNames=kind==='owner' ? String(value).split('، ').filter(Boolean) : [];
        const chips=make('span','demo-tree-owners');
        let hasPhoto=false;
        for(const name of ownerNames){
          const chip=make('span','demo-tree-owner');
          const avatar=make('span','demo-owner-avatar');
          avatar.setAttribute('aria-hidden','true');
          chip.title=name;
          chip.setAttribute('aria-label',name);
          if(root.TusTaskDemoAvatar?.(avatar,name)){
            chip.append(avatar);hasPhoto=true;
          }else{
            chip.append(make('span','',name));
          }
          chips.append(chip);
        }
        cell.append(hasPhoto?chips:make('span','',value));row.append(cell);
      }
      row.append(actions);
    }
    function list(items,renderItem) {
      const ul=make('ul','project-tree-list');
      for(const item of items)ul.append(renderItem(item));
      return ul;
    }
    function checkRow(item,task) {
      const done=flag(item.is_done);
      const row=rowBase(item.title,'check',null,done?'انجام‌شده':'در انتظار');
      const check=input('checkbox');check.checked=done;check.disabled=!canFinish(task)||model.blocked.has(key(task.id));
      check.setAttribute('aria-label','انجام '+item.title);
      check.onchange=async()=>{
        check.disabled=true;
        try{await write('project_checklist_save',{task_id:task.id,item_id:item.id,is_done:check.checked},revision());}
        catch(error){check.checked=done;check.disabled=!canFinish(task)||model.blocked.has(key(task.id));alert(error.message);}
      };
      row.prepend(check);
      if(canEdit)row.append(menu([
        ['ویرایش مورد',()=>editCheck(task,item)],
        ['تبدیل به زیرکار',()=>write('project_checklist_promote',{item_id:item.id},revision())],
        ['حذف مورد',async()=>{if(confirm('این مورد حذف شود؟'))await write('project_checklist_save',{task_id:task.id,item_id:item.id,operation:'delete'},revision());}]
      ]));
      return branch('',item.title,row,null);
    }
    function taskRow(task) {
      const id=key(task.id), k='task:'+id, subs=model.children.get(id)||[], checks=model.checks.get(id)||[];
      const isSub=task.parent_id!=null, progress=Number(task.effective_progress??task.progress??0);
      const status=task.effective_status||task.status;
      const statusLabel=task.custom_status_name||{todo:'در انتظار',doing:'در حال انجام',done:'تکمیل‌شده'}[status]||'';
      const blocked=model.blocked.has(id);
      const end=dateValue(task.effective_end||task.due_at);
      const row=rowBase(task.title,isSub?'subtask':'task',progress);
      row.dataset.taskId=id;
      mover?.bind(row,'t:'+id,task.title);
      if(!subs.length&&!checks.length&&canFinish(task)&&(!task.approval_required||status==='done')&&!task.approval_pending){
        const check=input('checkbox');check.checked=status==='done';check.setAttribute('aria-label','تکمیل '+task.title);
        check.disabled=blocked&&status!=='done';
        check.onchange=async()=>{
          check.disabled=true;
          try{const type=check.checked?'done':'todo';await write('project_task_progress',{task_id:task.id,status:type},revision());}
          catch(error){check.checked=status==='done';check.disabled=blocked&&status!=='done';alert(error.message);}
        };
        row.append(check);
      }
      const actions=[];
      if(canEdit){
        row.append(iconButton('edit','ویرایش '+(isSub?'زیرکار':'مرحله'),()=>editEntity(isSub?'subtask':'task',task)));
        row.append(iconButton('trash','حذف '+(isSub?'زیرکار':'مرحله'),()=>removeEntity(isSub?'subtask':'task',task)));
        if(!isSub){
          actions.push(['انتقال به فاز',()=>moveTask(task)],['تبدیل به فاز',()=>convertTask(task)]);
          actions.push(['افزودن زیرکار',()=>editEntity('subtask',null,{parent_id:task.id})]);
        }
        actions.push(['افزودن مورد چک‌لیست',()=>editCheck(task)]);
      }
      if(config.openComments)actions.push(['کامنت‌ها',()=>config.openComments(task)]);
      if(config.openApproval)actions.push(['بررسی وظیفه',()=>config.openApproval(task)]);
      if(config.canManageDependencies)actions.push(['پیش‌نیازها',()=>editDependencies(task)]);
      const focus=task.status!=='done'&&config.focusButton?.(task);
      if(focus)row.append(focus);
      if(!subs.length&&!checks.length&&canFinish(task)&&!task.approval_pending)actions.push(['تغییر پیشرفت',()=>editProgress(task)]);
      if(actions.length)row.append(menu(actions));
      const shownSubs=orderedTasks(subs), shownChecks=filtering()?[]:checks;
      const children=shownSubs.length||shownChecks.length?()=>list([...shownSubs.map(value=>({task:value})),...shownChecks.map(value=>({item:value}))],
        entry=>entry.task?taskRow(entry.task):checkRow(entry.item,task)):null;
      const priority=Object.fromEntries(priorityOptions)[task.priority]||'عادی';
      if(task.approval_status)row.style.borderInlineStart='4px solid '+task.approval_status.color;
      const columns=[['مسئولان',ownerText('task',id)||'—','owner'],['وضعیت',task.approval_status?.name||(blocked?'در انتظار پیش‌نیاز':statusLabel||'—'),'state'],
        ['اولویت',priority,'priority'],['موعد انجام',end?(config.formatDate?config.formatDate(end):end):'—','date']];
      row.dataset.status=status||'todo';row.dataset.priority=task.priority||'normal';const picked=window.TusTaskPreferences?.statusColor(status||'todo',task.custom_status_color)||task.custom_status_color;
      if(!blocked&&/^#[0-9a-f]{6}$/i.test(picked||''))row.dataset.workflowColor=task.custom_status_color;
      return branch(k,task.title,row,children,columns);
    }
    function phaseRow(phase) {
      const id=key(phase.id), k='phase:'+id, tasks=orderedTasks(model.roots.get(id)||[]);
      const row=rowBase(phase.title,'phase',phase.progress);
      mover?.bind(row,'p:'+id,phase.title);
      if(canEdit){
        row.append(iconButton('plus','افزودن مرحله',()=>editEntity('task',null,{phase_id:phase.id})),
          iconButton('edit','ویرایش فاز',()=>editEntity('phase',phase)),
          iconButton('trash','حذف فاز',()=>removeEntity('phase',phase)));
      }
      return branch(k,phase.title,row,tasks.length?()=>list(tasks,taskRow):null);
    }
    function orderedTasks(tasks) {
      const result=tasks.filter(t=>!filtering()||visibleTasks.has(key(t.id)));
      if(filters.sort==='title')result.sort((a,b)=>a.title.localeCompare(b.title,'fa'));
      if(filters.sort==='due')result.sort((a,b)=>(a.effective_end||a.due_at||'9999').localeCompare(b.effective_end||b.due_at||'9999'));
      return result;
    }
    function updateVisibility() {
      visibleTasks.clear();visiblePhases.clear();
      if(!filtering())return;
      const today=new Date().toLocaleDateString('sv-SE'), query=filters.query.toLocaleLowerCase('fa');
      function visit(task,phaseMatch=false) {
        const id=key(task.id), status=task.effective_status||task.status, due=dateValue(task.effective_end||task.due_at);
        const owners=ownerText('task',id);
        const matches=(!query||phaseMatch||(task.title+' '+owners).toLocaleLowerCase('fa').includes(query)) &&
          (!filters.status||status===filters.status) && (!filters.priority||task.priority===filters.priority) &&
          (!filters.owner||(model.owners.get('task:'+id)||[]).some(uid=>key(uid)===filters.owner)) &&
          (!filters.deadline||(filters.deadline==='undated'?!due:filters.deadline==='dated'?Boolean(due):Boolean(due&&due<today&&status!=='done')));
        const childMatch=(model.children.get(id)||[]).map(t=>visit(t,phaseMatch)).some(Boolean);
        if(matches||childMatch){visibleTasks.add(id);if(expandMatches)openKey('task:'+id);return true;}
        return false;
      }
      for(const phase of model.phases){
        const phaseMatch=Boolean(query&&phase.title.toLocaleLowerCase('fa').includes(query));
        const matches=(model.roots.get(key(phase.id))||[]).map(t=>visit(t,phaseMatch)).some(Boolean);
        if(matches||(phaseMatch&&!filters.status&&!filters.priority&&!filters.owner&&!filters.deadline)){
          visiblePhases.add(key(phase.id));if(expandMatches)openKey('phase:'+key(phase.id));
        }
      }
      for(const task of model.roots.get(null)||[])visit(task);
      if(expandMatches)openKey('project');
    }
    function clearFilters(resetSort=false) {
      Object.assign(filters,{query:'',status:'',priority:'',owner:'',deadline:''});
      if(resetSort)filters.sort='original';
      const search=element.querySelector('.project-tree-filters input');
      if(search)search.value='';
      for(const control of element.querySelectorAll('.project-tree-filters select'))
        control.value=filters[control.dataset.filter];
    }
    function setupLayout() {
      const tools=make('div','project-tree-tools');
      if(canEdit)tools.append(button('افزودن فاز',()=>editEntity('phase'),true));
      if(mover)tools.append(make('small','project-move-help','دستگیره را بکشید یا برای انتخاب مقصد کلیک کنید.'));
      const controls=make('div','project-tree-filters'), search=input('search');
      search.placeholder='جست‌وجوی ساختار پروژه';search.setAttribute('aria-label',search.placeholder);
      search.oninput=()=>{filters.query=search.value.trim();expandMatches=true;render();};
      controls.append(search);
      const specs=[
        ['status','وضعیت',[['todo','در انتظار'],['doing','در حال انجام'],['done','تکمیل‌شده']]],
        ['priority','اولویت',priorityOptions],
        ['owner','مسئولان',members.map(m=>[key(m.user_id),memberName(m)])],
        ['deadline','موعد',[['dated','دارای موعد'],['undated','بدون موعد'],['overdue','عقب‌افتاده']]],
        ['sort','مرتب‌سازی',[['original','ترتیب ثبت'],['due','موعد انجام'],['title','عنوان']]]
      ];
      for(const [name,label,options] of specs){
        const control=select(name==='sort'?options:[['','همهٔ '+label],...options],filters[name]);
        control.setAttribute('aria-label',label);control.dataset.filter=name;
        control.onchange=()=>{filters[name]=control.value;expandMatches=true;render();};controls.append(control);
      }
      const reset=button('پاک‌کردن فیلترها',()=>{
        clearFilters(true);render();
      });
      controls.append(reset);
      const head=make('div','project-tree-head');head.setAttribute('aria-hidden','true');
      for(const label of ['عنوان مرحله','مسئولان','وضعیت','اولویت','موعد انجام','عملیات'])head.append(make('strong','',label));
      body=make('div','project-tree-body');
      element.replaceChildren(tools,controls,head,body,...(mover?[mover.live]:[]));
    }
    function render() {
      if(!data)return;
      if(!body)setupLayout();
      updateVisibility();expandMatches=false;
      const roots=orderedTasks(model.roots.get(null)||[]);
      const items=[...model.phases.filter(p=>!filtering()||visiblePhases.has(key(p.id))).map(phase=>({phase})),...roots.map(task=>({task}))];
      const tree=make('ul','project-tree-list');
      const row=rowBase(data.project.title||project.title,'root',data.project.progress);
      mover?.bindRoot(row);
      const li=branch('project',project.title,row,items.length?()=>list(items,entry=>entry.phase?phaseRow(entry.phase):taskRow(entry.task)):null);
      tree.append(li);
      body.replaceChildren(tree);
      if(!items.length)body.append(make('p','project-tree-empty',filtering()?'موردی مطابق فیلترها پیدا نشد.':'هنوز فازی ثبت نشده است.'));
    }
    function addStage() {
      if(!data||!canEdit)return;
      if(!model.phases.length){editEntity('phase');return;}
      const choice=select(model.phases.map(phase=>[key(phase.id),phase.title]));
      const picker=dialog('انتخاب فاز','ادامه',[field('فاز مرحله',choice)],async()=>{
        const phaseId=Number(choice.value);
        picker.addEventListener('close',()=>editEntity('task',null,{phase_id:phaseId}),{once:true});
      });
    }
    function load(force=false) {
      if(loading)return loading;
      if(data&&!force)return Promise.resolve();
      if(!data)element.replaceChildren(make('p','project-tree-empty','در حال دریافت ساختار پروژه…'));
      loading=(async()=>{
        try{
          const result=await request('project_structure_get',{project_id:project.id});
          data=result;model=buildModel(data);
          if(!state.initialized){
            openKey('project');for(const phase of model.phases)openKey('phase:'+key(phase.id));
            state.initialized=true;
          }
          render();
          if(state.moveFocus){mover?.focus(state.moveFocus);delete state.moveFocus;}
        }catch(error){
          if(!data)element.replaceChildren(make('p','project-tree-empty',error.message),button('تلاش دوباره',()=>load(true)));
        }finally{loading=null;}
      })();
      return loading;
    }
    function reveal(taskId,edit=false) {
      if(!model)return;
      const id=key(taskId), tasks=(data.tasks||[]).filter(t=>!flag(t.is_milestone));
      const task=tasks.find(t=>key(t.id)===id);
      if(!task)return;
      if(filtering())clearFilters();
      openKey('project');
      if(task.phase_id!=null)openKey('phase:'+key(task.phase_id));
      for(let parent=task.parent_id;parent!=null;){
        openKey('task:'+key(parent));parent=tasks.find(t=>key(t.id)===key(parent))?.parent_id??null;
      }
      render();
      const row=Array.from(element.querySelectorAll('[data-task-id]')).find(el=>el.dataset.taskId===id);
      row?.scrollIntoView({block:'center'});
      if(edit&&canEdit)editEntity(task.parent_id!=null?'subtask':'task',task);
      else row?.querySelector('button,input,summary')?.focus({preventScroll:true});
    }
    return {element,load,addStage,reveal};
  }
  const api={create,buildModel};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.ViraProjectTree=api;
})(globalThis);
