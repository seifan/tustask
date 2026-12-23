(function(root){
  'use strict';
  const grip='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="5" r="1.7"/><circle cx="15" cy="5" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="19" r="1.7"/><circle cx="15" cy="19" r="1.7"/></svg>';
  function validParent(source,parent,nodes){
    if(!source||source.id===parent?.id)return false;
    if(source.kind==='phase')return !parent;
    if(!parent||parent.kind==='phase')return true;
    return parent.kind==='task' && (!parent.parent||nodes.find(n=>n.id===parent.parent)?.kind==='phase') &&
      !nodes.some(n=>n.parent===source.id);
  }
  function siblings(source,parent,nodes){
    return nodes.filter(n=>n.parent===parent && (n.kind==='phase')===(source.kind==='phase') && n.id!==source.id);
  }
  function destination(sourceId,parentId,beforeId,nodes){
    const source=nodes.find(n=>n.id===sourceId), parent=nodes.find(n=>n.id===parentId);
    if((parentId!==null&&!parent)||!validParent(source,parent,nodes))return null;
    const list=siblings(source,parentId,nodes);
    if(beforeId!==null&&!list.some(n=>n.id===beforeId))return null;
    const current=nodes.filter(n=>n.parent===source.parent && (n.kind==='phase')===(source.kind==='phase'));
    const next=list.map(n=>n.id);next.splice(beforeId===null?next.length:next.indexOf(beforeId),0,sourceId);
    if(source.parent===parentId&&current.map(n=>n.id).join('|')===next.join('|'))return null;
    return {sourceId,parentId,beforeId};
  }
  function placement(sourceId,targetId,where,nodes){
    const source=nodes.find(n=>n.id===sourceId), target=nodes.find(n=>n.id===targetId);
    if(!source||sourceId===targetId||(!target&&targetId!==null))return null;
    if(where==='inside')return destination(sourceId,targetId,null,nodes);
    if(!target)return null;
    const list=siblings(source,target.parent,nodes), index=list.findIndex(n=>n.id===targetId);
    if(index<0)return null;
    return destination(sourceId,target.parent,where==='before'?targetId:(list[index+1]?.id??null),nodes);
  }
  function create({scope,getNodes,move,dialog,field,canStart=()=>true}){
    let active=null, marked=null;
    const live=document.createElement('span');live.className='project-move-status';live.setAttribute('role','status');
    const tell=message=>{live.textContent=message;};
    function clearMark(){if(marked)delete marked.dataset.projectDrop;marked=null;}
    function finish(){clearMark();active=null;scope.classList.remove('project-drag-active');}
    async function apply(plan){
      if(!plan)return;
      try{await move(plan);tell('جابه‌جایی انجام شد.');}
      catch(error){tell(error.message);alert(error.message);}
    }
    function openMove(id){
      if(!canStart())return;
      const nodes=getNodes(), source=nodes.find(n=>n.id===id);if(!source)return;
      const parent=document.createElement('select'), before=document.createElement('select');
      const add=(select,value,label)=>{const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option);};
      add(parent,'','سطح پروژه');
      for(const n of nodes)if(validParent(source,n,nodes))add(parent,n.id,n.label);
      parent.value=source.parent||'';
      function update(initial=false){
        before.replaceChildren();
        const list=siblings(source,parent.value||null,nodes);
        for(const n of list)add(before,n.id,'پیش از '+n.label);
        add(before,'','پایان فهرست');
        if(initial){
          const current=nodes.filter(n=>n.parent===source.parent&&(n.kind==='phase')===(source.kind==='phase'));
          const index=current.findIndex(n=>n.id===id);before.value=current[index+1]?.id||'';
        }
      }
      update(true);parent.onchange=()=>update();
      dialog('جابه‌جایی '+source.label,'جابه‌جایی',[field('مجموعهٔ مقصد',parent),field('جایگاه',before)],async()=>{
        if(!canStart())throw Error('ابتدا ویرایش باز را ثبت یا لغو کنید.');
        const plan=destination(id,parent.value||null,before.value||null,getNodes());
        if(plan)await move(plan);
      });
    }
    function dropTarget(row,id,rootTarget=false){
      function proposed(event){
        if(!active)return null;
        const nodes=getNodes();
        if(rootTarget)return {where:'inside',plan:placement(active,null,'inside',nodes)};
        const rect=row.getBoundingClientRect(), fraction=(event.clientY-rect.top)/Math.max(1,rect.height);
        let where=fraction<.25?'before':fraction>.75?'after':'inside';
        let plan=placement(active,id,where,nodes);
        if(!plan&&where==='inside'){
          where=fraction<.5?'before':'after';plan=placement(active,id,where,nodes);
        }
        return {where,plan};
      }
      row.addEventListener('dragover',event=>{
        const result=proposed(event);clearMark();if(!result?.plan)return;
        event.preventDefault();event.dataTransfer.dropEffect='move';row.dataset.projectDrop=result.where;marked=row;
      });
      row.addEventListener('dragleave',event=>{if(!row.contains(event.relatedTarget)&&marked===row)clearMark();});
      row.addEventListener('drop',event=>{
        const result=proposed(event);if(result?.plan){event.preventDefault();event.stopPropagation();finish();void apply(result.plan);}
        else finish();
      });
    }
    function bind(row,id,label){
      const handle=document.createElement('button');handle.type='button';handle.className='project-move-handle';
      label=label||getNodes().find(n=>n.id===id)?.label||'';
      handle.title='جابه‌جایی '+label;handle.setAttribute('aria-label',handle.title);handle.dataset.moveId=id;
      handle.innerHTML=grip;handle.draggable=true;
      handle.onclick=()=>openMove(id);
      handle.addEventListener('dragstart',event=>{
        if(!canStart()){event.preventDefault();return;}
        active=id;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',id);
        scope.classList.add('project-drag-active');tell('برای جابه‌جایی، بالا، پایین یا داخل مورد مقصد رها کنید.');
      });
      handle.addEventListener('dragend',finish);row.prepend(handle);dropTarget(row,id);
    }
    return {bind,bindRoot:row=>dropTarget(row,null,true),live,focus:id=>scope.querySelector('[data-move-id="'+id+'"]')?.focus()};
  }
  const api={create,destination,placement};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ViraProjectDrag=api;
})(globalThis);
