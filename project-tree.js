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
    const phases=data.phases||[], tasks=data.tasks||[], phaseIds=new Set(phases.map(p=>key(p.id)));
    const roots=new Map(), children=new Map(), checks=new Map(), owners=new Map(), blocked=new Set();
    for(const task of tasks) {
      if(task.parent_id!=null)group(children,task.parent_id,task);
      else group(roots,phaseIds.has(key(task.phase_id))?task.phase_id:null,task);
    }
    for(const item of data.checklist||[])group(checks,item.task_id,item);
    for(const item of data.assignments||[])group(owners,'task:'+key(item.task_id),item.user_id);
    for(const item of data.phase_assignments||[])group(owners,'phase:'+key(item.phase_id),item.user_id);
    const taskById=new Map(tasks.map(t=>[key(t.id),t]));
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
    let data=null, model=null, loading=null;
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
      const fields=[field('عنوان',title),field('توضیحات',note),field('اولویت',priority)];
      const ids=record?(model.owners.get((phase?'phase:':'task:')+key(record.id))||[]):[];
      const pending=record&&!phase?(config.pendingAssignments||[]).filter(p=>key(p.task_id)===key(record.id)).map(p=>p.user_id):[];
      const original=[...new Set([...ids,...pending].map(key))];
      const owners=canAssign?ownerControl(original):null;
      let color=null,start=null,end=null,milestone=null;
      if(phase) {
        color=input('color',record?.color||'#12ab89');fields.push(field('رنگ فاز',color));
      } else if(!record||!flag(record.has_subtasks)) {
        start=input('date',dateValue(record?.start_on));end=input('date',dateValue(record?.due_at));
        milestone=input('checkbox');milestone.checked=flag(record?.is_milestone);
        fields.push(field('تاریخ شروع',start),field('تاریخ پایان',end),field('نقطه عطف',milestone));
      }
      if(owners)fields.push(owners.element);
      const label=phase?'فاز':sub?'زیرکار':'وظیفه';
      dialog((record?'ویرایش ':'افزودن ')+label,'ذخیره',fields,async()=>{
        if(!title.value.trim()){title.focus();throw Error('عنوان را وارد کنید.');}
        const values={title:title.value.trim(),description:note.value.trim(),priority:priority.value};
        if(color)values.color=color.value;
        if(start) {
          values.start_date=start.value||null;values.end_date=end.value||null;values.is_milestone=milestone.checked;
          if(milestone.checked){
            const day=start.value||end.value;
            if(!day)throw Error('تاریخ نقطه عطف را وارد کنید.');
            values.start_date=day;values.end_date=day;
          } else if(start.value&&end.value&&start.value>end.value)throw Error('تاریخ پایان باید پس از شروع باشد.');
        }
        if(owners) {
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
    function moveTask(task) {
      const expected=revision();
      const choice=select([['','بدون فاز'],...model.phases.map(p=>[key(p.id),p.title])],key(task.phase_id)||'');
      dialog('انتقال وظیفه','انتقال',[field('فاز مقصد',choice)],async()=>{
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
      value.min='0';value.max='100';value.step='1';
      dialog('تغییر پیشرفت','ذخیره',[field('درصد پیشرفت',value)],async()=>{
        const progress=Number(value.value);
        if(value.value===''||!Number.isInteger(progress)||progress<0||progress>100)throw Error('درصدی بین صفر و صد وارد کنید.');
        await write('project_task_progress',{task_id:task.id,progress},expected);
      });
    }
    function canFinish(task) {
      return canEdit||(canComplete&&(model.owners.get('task:'+key(task.id))||[]).some(id=>key(id)===key(project.current_user_id)));
    }
    function ownerText(type,id) {
      return (model.owners.get(type+':'+key(id))||[]).map(uid=>memberById.get(key(uid))).filter(Boolean).map(memberName).join('، ');
    }
    function rowBase(label,kind,progress,extra='') {
      const row=make('div','project-tree-row project-tree-'+kind);
      const text=make('div','project-tree-identity');
      text.append(make('strong','',label));
      if(extra)text.append(make('small','',extra));
      row.append(text);
      if(progress!=null) {
        const meter=make('span','project-tree-progress',fa(progress)+'٪');
        meter.setAttribute('aria-label','پیشرفت '+fa(progress)+' درصد');row.append(meter);
      }
      return row;
    }
    function branch(k,label,row,children) {
      const li=make('li','project-tree-branch');
      if(children)row.prepend(disclosure(k,label));
      else row.prepend(make('span','project-tree-spacer'));
      li.append(row);
      if(children&&state.expanded.has(k))li.append(children());
      return li;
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
      const statusLabel={todo:'در انتظار',doing:'در حال انجام',done:'تکمیل‌شده'}[status]||'';
      const blocked=model.blocked.has(id);
      const extra=[blocked?'در انتظار پیش‌نیاز':statusLabel,ownerText('task',id),dateValue(task.effective_end||task.due_at)].filter(Boolean).join(' · ');
      const row=rowBase(task.title,isSub?'subtask':'task',progress,extra);
      if(!subs.length&&!checks.length&&canFinish(task)){
        const check=input('checkbox');check.checked=status==='done';check.setAttribute('aria-label','تکمیل '+task.title);
        check.disabled=blocked&&status!=='done';
        check.onchange=async()=>{
          check.disabled=true;
          try{await write('project_task_progress',{task_id:task.id,status:check.checked?'done':'todo'},revision());}
          catch(error){check.checked=status==='done';check.disabled=blocked&&status!=='done';alert(error.message);}
        };
        row.append(check);
      }
      const actions=[];
      if(canEdit){
        actions.push(['ویرایش '+(isSub?'زیرکار':'وظیفه'),()=>editEntity(isSub?'subtask':'task',task)]);
        if(!isSub){
          actions.push(['انتقال به فاز',()=>moveTask(task)],['تبدیل به فاز',()=>convertTask(task)]);
          if(!flag(task.is_milestone))actions.push(['افزودن زیرکار',()=>editEntity('subtask',null,{parent_id:task.id})]);
        }
        actions.push(['افزودن مورد چک‌لیست',()=>editCheck(task)]);
      }
      if(!subs.length&&!checks.length&&canFinish(task))actions.push(['تغییر پیشرفت',()=>editProgress(task)]);
      if(actions.length)row.append(menu(actions));
      const children=subs.length||checks.length?()=>list([...subs.map(value=>({task:value})),...checks.map(value=>({item:value}))],
        entry=>entry.task?taskRow(entry.task):checkRow(entry.item,task)):null;
      return branch(k,task.title,row,children);
    }
    function phaseRow(phase) {
      const id=key(phase.id), k='phase:'+id, tasks=model.roots.get(id)||[];
      const row=rowBase(phase.title,'phase',phase.progress,ownerText('phase',id));
      if(/^#[0-9a-f]{6}$/i.test(phase.color||''))row.style.setProperty('--tree-phase-color',phase.color);
      if(canEdit)row.append(menu([
        ['ویرایش فاز',()=>editEntity('phase',phase)],
        ['افزودن وظیفه',()=>editEntity('task',null,{phase_id:phase.id})]
      ]));
      return branch(k,phase.title,row,tasks.length?()=>list(tasks,taskRow):null);
    }
    function render() {
      if(!data)return;
      const tools=make('div','project-tree-tools');
      if(canEdit)tools.append(button('افزودن فاز',()=>editEntity('phase'),true),button('افزودن وظیفه',()=>editEntity('task')));
      const roots=model.roots.get(null)||[];
      const items=[...model.phases.map(phase=>({phase})),...roots.map(task=>({task}))];
      const tree=make('ul','project-tree-list');
      const row=rowBase(data.project.title||project.title,'root',data.project.progress);
      const li=branch('project',project.title,row,items.length?()=>list(items,entry=>entry.phase?phaseRow(entry.phase):taskRow(entry.task)):null);
      tree.append(li);
      element.replaceChildren(tools,tree);
      if(!items.length)element.append(make('p','project-tree-empty','هنوز فاز یا وظیفه‌ای ثبت نشده است.'));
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
        }catch(error){
          if(!data)element.replaceChildren(make('p','project-tree-empty',error.message),button('تلاش دوباره',()=>load(true)));
        }finally{loading=null;}
      })();
      return loading;
    }
    return {element,load};
  }
  const api={create,buildModel};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.ViraProjectTree=api;
})(globalThis);
