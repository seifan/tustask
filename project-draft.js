(function (root) {
  'use strict';
  const paths={
    phase:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
    task:'<rect x="4" y="4" width="16" height="17" rx="2"/><path d="m8 12 3 3 5-6"/>',
    subtask:'<path d="M5 4v10h7m-3-3 3 3-3 3"/><rect x="14" y="10" width="7" height="8" rx="1"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',
    down:'<path d="m6 9 6 6 6-6"/>',
    edit:'<path d="m4 20 5-1L21 7l-4-4L5 15Z"/>',
    trash:'<path d="M3 6h18M8 6V3h8v3m3 0-1 15H6L5 6m5 4v7m4-7v7"/>'
  };
  function open(config) {
    const {el,node,field,dialog,due,icon,button,call,teams,createFile,onCreated,onTeam,state}=config;
    const draft=state||{phases:[],expanded:new Set(),team:'',next:1};
    const title=el('input',{type:'text',maxlength:'190',required:''});
    const category=el('input',{type:'text',maxlength:'100'});
    const description=el('textarea',{maxlength:'2000',rows:'4'});
    title.value=draft.title||'';category.value=draft.category||'';description.value=draft.description||'';
    const priority=el('select',{'aria-label':'اولویت پروژه'});
    const priorities=[['normal','عادی'],['important','مهم'],['urgent','ضروری']];
    function options(control,entries){for(const [value,label] of entries){const opt=el('option',{text:label,value:String(value)});control.append(opt);}}
    options(priority,priorities);priority.value=draft.priority||'normal';
    const start=due(draft.start||'','تاریخ شروع',true,null,true);
    const end=due(draft.end||'','تاریخ پایان',true,null,true);
    const team=el('select',{'aria-label':'تیم پروژه'});
    options(team,[['','بدون تیم'],...teams.filter(t=>!Number(t.team_archived)).map(t=>[t.id,t.title]),['__new__','+ تشکیل تیم جدید']]);team.value=draft.team||'';
    let selectedTeam=team.value;
    const teamDetails=new Map();
    for(const option of team.options){
      if(!option.value)continue;
      if(teams.find(t=>String(t.id)===option.value)?.team_can_assign===false){
        option.disabled=true;option.textContent+=' (بدون دسترسی تخصیص)';
      }
    }
    const roster=el('div',{class:'project-draft-roster'});
    const status=el('p',{class:'msg',role:'status'});
    const tree=el('div',{class:'project-draft-tree'});
    const file=el('input',{type:'file',hidden:''});
    const filename=el('small',{role:'status',text:draft.file?.name||''});
    let selectedFile=draft.file||null;
    file.onchange=()=>{selectedFile=file.files[0]||null;filename.textContent=selectedFile?.name||'';};
    let people=[], loading=false, teamReady=false, requestId=0, modal;
    const nameOf=id=>people.find(p=>String(p.user_id)===String(id))?.username||'کاربر '+id;
    const ownerIds=entry=>!team.value?[]:entry.auto&&entry.parent?ownerIds(entry.parent):entry.owners||[];
    function glyph(kind) {
      const span=el('span',{class:'project-draft-icon','aria-hidden':'true'});
      span.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+paths[kind]+'</svg>';
      return span;
    }
    function action(kind,label,fn) {
      const b=el('button',{type:'button',class:'ghost project-draft-action',title:label,'aria-label':label},[glyph(kind)]);
      b.onclick=fn;return b;
    }
    function walk(entries,fn){for(const entry of entries){fn(entry);walk(entry.children||[],fn);}}
    function prune() {
      const allowed=new Set(people.map(p=>String(p.user_id)));
      walk(draft.phases,entry=>{entry.owners=(entry.owners||[]).filter(id=>allowed.has(String(id)));});
    }
    async function loadTeam() {
      const ticket=++requestId;people=[];teamReady=false;loading=!!team.value;roster.replaceChildren();
      status.textContent=loading?'در حال دریافت اعضای تیم…':'بدون تیم، مسئول پیش‌فرض سازندهٔ پروژه است.';
      if(!team.value){prune();draw();return;}
      try {
        if(!teamDetails.has(team.value))teamDetails.set(team.value,call('team_detail',{team_id:Number(team.value)}));
        const data=await teamDetails.get(team.value);
        if(ticket!==requestId)return;
        if(!(Number(data.permissions)&32))throw Error('دسترسی تخصیص در این تیم ندارید.');
        teamReady=true;
        const roles=new Map(data.roles.map(r=>[r.role_name,Number(r.permissions)]));
        people=data.members.filter(m=>Number(m.active)===1&&((roles.get(m.role_name)||0)&1152)===1152);
        status.textContent=people.length?'اعضای قابل تخصیص تیم به پروژه دعوت می‌شوند.':'عضو قابل تخصیصی در این تیم وجود ندارد.';
        roster.replaceChildren(...people.map(p=>el('span',{class:'project-draft-person',text:p.username||'کاربر '+p.user_id})));
        prune();draw();
      } catch(error) {
        if(ticket!==requestId)return;
        teamDetails.delete(team.value);
        status.textContent=error.message;people=[];draw();
      } finally {if(ticket===requestId)loading=false;}
    }
    team.onchange=()=>{
      if(team.value==='__new__'){team.value=selectedTeam;snapshot();modal.close();onTeam(draft);return;}
      selectedTeam=team.value;walk(draft.phases,e=>{e.owners=[];});void loadTeam();
    };
    function ownersControl(entry) {
      const box=el('div',{class:'project-draft-owners'});
      const chosen=new Set(ownerIds(entry).map(String));
      if(!team.value){box.append(node('span','سازندهٔ پروژه'));return {box,values:()=>[]};}
      for(const person of people){
        const id=String(person.user_id);
        const b=el('button',{type:'button',class:'ghost project-chip',text:person.username||'کاربر '+id,'aria-pressed':String(chosen.has(id))});
        b.onclick=()=>{if(chosen.has(id))chosen.delete(id);else chosen.add(id);b.setAttribute('aria-pressed',String(chosen.has(id)));};
        box.append(b);
      }
      if(!people.length)box.append(node('span','عضوی در دسترس نیست.'));
      return {box,values:()=>[...chosen]};
    }
    function edit(entry) {
      const phase=entry.kind==='phase', sub=entry.parent?.kind==='task';
      const t=el('input',{type:'text',maxlength:'190'});t.value=entry.title||'';
      const note=el('textarea',{maxlength:'2000',rows:'3'});note.value=entry.description||'';
      const pr=el('select',{'aria-label':'اولویت'});options(pr,priorities);pr.value=entry.priority||'normal';
      const a=due(entry.start||'','تاریخ شروع',true,null,true);
      const z=due(entry.end||'','تاریخ پایان',true,null,true);
      const owners=ownersControl(entry);
      const auto=el('input',{type:'checkbox'});auto.checked=entry.auto!==false;
      const ownerWrap=field('مسئولان',owners.box);
      function syncAuto(){ownerWrap.hidden=phase||(sub&&auto.checked&&!!team.value);}
      auto.onchange=syncAuto;syncAuto();
      const fields=[field('نام '+(phase?'فاز':sub?'زیرکار':'مرحله'),t),...(!phase?[field('توضیحات',note)]:[]),field('اولویت',pr),
        ...(!phase?[a.field,z.field]:[]),...(sub&&team.value?[field('تخصیص خودکار',auto),
          node('small','در تخصیص خودکار، مسئولان از مرحلهٔ والد گرفته می‌شوند.')]:[]),...(!phase?[ownerWrap]:[]),
        ...(phase?[node('small','بازه زمانی فاز از مرحله‌های آن محاسبه می‌شود.'),field('توضیحات',note)]:[])];
      function save(){
        if(!t.value.trim()){t.focus();throw Error('نام را وارد کنید.');}
        const startDate=a.value(),endDate=z.value();
        if(!phase&&startDate&&endDate&&startDate>endDate)throw Error('بازه زمانی معتبر نیست.');
        Object.assign(entry,{title:t.value.trim(),description:note.value.trim(),priority:pr.value,
          owners:owners.values(),auto:!phase&&sub&&auto.checked,...(!phase?{start:startDate,end:endDate}:{})});
        draw();
      }
      {
        const d=dialog((entry.title?'ویرایش ':'افزودن ')+(phase?'فاز':sub?'زیرکار':'مرحله'),'ذخیره',fields,async()=>save());
        d.classList.add('project-draft-editor');
        const cancel=el('button',{type:'button',class:'ghost',text:'انصراف'});cancel.onclick=()=>d.close();
        d.querySelector('footer').append(cancel);
        d.addEventListener('close',()=>{if(!entry.title)removeEntry(entry,false);},{once:true});
      }
    }
    function removeEntry(entry,ask=true) {
      if(ask&&!confirm('این مورد و زیرمجموعه‌های آن حذف شوند؟'))return;
      const list=entry.parent?entry.parent.children:draft.phases;
      const index=list.indexOf(entry);if(index>=0)list.splice(index,1);
      draw();
    }
    function addEntry(kind,parent=null) {
      if(kind==='phase')parent=null;
      const entry={id:draft.next++,kind,title:'',description:'',priority:'normal',owners:[],auto:parent?.kind==='task',children:[],parent};
      (parent?parent.children:draft.phases).push(entry);
      if(parent)draft.expanded.add(parent.id);
      edit(entry);
    }
    const moveId=entry=>'d:'+entry.id;
    const orderedRoots=()=>[...draft.phases.filter(e=>e.kind==='phase'),...draft.phases.filter(e=>e.kind!=='phase')];
    function moveNodes(){
      const nodes=[];
      function visit(entry){
        nodes.push({id:moveId(entry),kind:entry.kind,parent:entry.parent?moveId(entry.parent):null,label:entry.title});
        entry.children.forEach(visit);
      }
      orderedRoots().forEach(visit);return nodes;
    }
    const mover=window.ViraProjectDrag?.create({scope:tree,getNodes:moveNodes,dialog,field,
      canStart:()=>true,
      move:async({sourceId,parentId,beforeId})=>{
        let source=null,parent=null;walk(draft.phases,e=>{if(moveId(e)===sourceId)source=e;if(moveId(e)===parentId)parent=e;});
        if(!source||(parentId&&!parent))throw Error('مقصد جابه‌جایی یافت نشد.');
        if(source.kind==='phase'&&parent)throw Error('فاز باید در سطح پروژه باشد.');
        const old=source.parent?source.parent.children:draft.phases;
        if(team.value&&source.auto&&source.parent?.kind==='task'&&parent?.kind!=='task'){
          source.owners=ownerIds(source).slice();source.auto=false;
        }
        old.splice(old.indexOf(source),1);source.parent=parent;
        const list=parent?parent.children:draft.phases;
        const index=beforeId?list.findIndex(e=>moveId(e)===beforeId):-1;
        list.splice(index<0?list.length:index,0,source);
        for(let ancestor=parent;ancestor;ancestor=ancestor.parent)draft.expanded.add(ancestor.id);
        draw();mover?.focus(sourceId);
      }});
    function drawEntry(entry) {
      const li=el('div',{class:'project-draft-branch project-draft-branch-'+entry.kind});
      const row=el('div',{class:'project-draft-row'});
      if(entry.children.length){
        const expanded=draft.expanded.has(entry.id);
        const toggle=action('down',(expanded?'بستن ':'باز کردن ')+entry.title,()=>{
          if(expanded)draft.expanded.delete(entry.id);else draft.expanded.add(entry.id);draw();
        });
        toggle.setAttribute('aria-expanded',String(expanded));row.append(toggle);
      } else row.append(el('span',{class:'project-draft-spacer','aria-hidden':'true'}));
      const names=entry.kind==='phase'?'':team.value?ownerIds(entry).map(nameOf).join('، '):'سازندهٔ پروژه';
      row.append(glyph(entry.parent?.kind==='task'?'subtask':entry.kind),el('div',{class:'project-draft-title'},[node('strong',entry.title),...(names?[node('small',names)]:[])]));
      if(entry.kind==='phase')row.append(action('plus','افزودن مرحله',()=>addEntry('task',entry)));
      if(entry.kind==='task'&&entry.parent?.kind!=='task'){
        row.append(action('plus','افزودن زیرکار',()=>addEntry('task',entry)));
      }
      row.append(action('edit','ویرایش '+entry.title,()=>edit(entry)),action('trash','حذف '+entry.title,()=>removeEntry(entry)));
      mover?.bind(row,moveId(entry),entry.title);
      li.append(row);
      if(draft.expanded.has(entry.id))for(const child of entry.children)li.append(drawEntry(child));
      return li;
    }
    function draw(){
      tree.replaceChildren(...orderedRoots().map(drawEntry));
      if(mover){const root=el('div',{class:'project-move-root',text:'سطح پروژه'});mover.bindRoot(root);tree.append(root);}
      if(!draft.phases.length)tree.append(node('p','هنوز فازی اضافه نشده است.'));
    }
    const addPhase=el('button',{type:'button',class:'ghost project-draft-add'},[glyph('plus'),node('span','افزودن فاز')]);
    addPhase.onclick=()=>addEntry('phase');
    function snapshot(){
      Object.assign(draft,{title:title.value,category:category.value,description:description.value,priority:priority.value,
        start:start.value(),end:end.value(),team:team.value,file:selectedFile});return draft;
    }
    const attach=el('button',{type:'button',class:'ghost',text:'افزودن پیوست'});attach.onclick=()=>file.click();
    const info=el('section',{class:'project-draft-info'},[
      node('h3','اطلاعات پروژه'),field('نام پروژه',title),field('دسته‌بندی',category),field('اولویت',priority),
      el('div',{class:'project-draft-dates'},[start.field,end.field]),
      el('div',{class:'project-draft-team'},[node('h3','تیم پروژه'),field('انتخاب تیم',team),roster,status]),
      field('توضیحات',description),el('div',{class:'project-draft-actions'},[attach,filename,file,node('small','حداکثر ۲ مگابایت')])
    ]);
    const structure=el('section',{class:'project-draft-structure'},[
      node('h3','ساختار پروژه'),node('p','فازها، مرحله‌ها و در صورت نیاز زیرکارها را اضافه کنید.'),
      ...(mover?[el('small',{class:'project-move-help',text:'دستگیره را بکشید یا برای انتخاب مقصد کلیک کنید.'})]:[]),
      tree,addPhase,...(mover?[mover.live]:[])
    ]);
    function serialize(entry) {
      const item={title:entry.title,description:entry.description,priority:entry.priority};
      if(entry.kind!=='phase'){
        if(!team.value||entry.auto)item.auto_assign=true;
        else item.assignee_ids=ownerIds(entry).map(Number);
      }
      if(entry.kind!=='phase')Object.assign(item,{start_date:entry.start||null,end_date:entry.end||null});
      if(entry.kind==='phase')item.tasks=entry.children.map(serialize);
      else if(entry.children.length)item.subtasks=entry.children.map(serialize);
      return item;
    }
    modal=dialog('پروژهٔ جدید','ایجاد پروژه',[el('div',{class:'project-draft-layout',dir:'rtl'},[info,structure])],async()=>{
      if(!title.value.trim()){title.focus();throw Error('نام پروژه را وارد کنید.');}
      if(loading)throw Error('دریافت اعضای تیم هنوز کامل نشده است.');
      if(team.value&&!teamReady)throw Error('تیم قابل تخصیص را انتخاب کنید یا بدون تیم ادامه دهید.');
      let incomplete=false;walk(draft.phases,entry=>{if(!entry.title)incomplete=true;});
      if(incomplete)throw Error('نام همه موارد ساختار پروژه را وارد کنید.');
      if(start.value()&&end.value()&&start.value()>end.value())throw Error('بازه زمانی پروژه معتبر نیست.');
      const payload={title:title.value.trim(),category:category.value.trim(),description:description.value.trim(),priority:priority.value,
        start_date:start.value()||null,due_date:end.value()||null,kind:'project',form_team_id:team.value?Number(team.value):null,
        structure:{phases:draft.phases.filter(e=>e.kind==='phase').map(serialize),tasks:draft.phases.filter(e=>e.kind!=='phase').map(serialize)},attachment:selectedFile?await createFile(selectedFile):null};
      const result=await call('create_project',payload);
      onCreated(result.id,payload,selectedFile);
    });
    modal.classList.add('project-create-sheet');
    const cancel=el('button',{type:'button',class:'ghost',text:'انصراف'});cancel.onclick=()=>modal.close();
    modal.querySelector('footer').append(cancel);
    draw();void loadTeam();
    return modal;
  }
  root.ViraProjectDraft={open};
})(globalThis);
