'use strict';
window.TusTaskApproval = ({api,getToken,isPreview,messages,node,el,select,projectButton,projectField,projectDialog,stampDate,statusNames,fa}) => {
const approvalNotifications={approval_requested:'درخواست تأیید وظیفه',approval_approved:'وظیفه تأیید شد',approval_rejected:'درخواست اصلاح وظیفه',
  approval_withdrawn:'درخواست تأیید پس گرفته شد',approval_reviewer_lost:'تأییدکننده دیگر به پروژه دسترسی ندارد'};
async function approvalCall(action,payload) {
  const session=getToken();
  const result=await api('project_approval_'+action,payload);
  if(session!==getToken()||isPreview())throw Error('نشست کاربری تغییر کرد');
  const errors={approval_required:'این مرحله به تأیید نیاز دارد.',approval_pending:'درخواست تأیید هنوز باز است.',
    invalid_review_state:'وضعیت وظیفه برای این عملیات مناسب نیست.',invalid_reviewer:'تأییدکنندهٔ مجاز دیگری انتخاب کنید.',
    invalid_workflow:'وضعیت‌ها و مسیرهای گردش تأیید را بررسی کنید.',review_already_decided:'این درخواست قبلاً بررسی شده است.',
    invalid_reason:'دلیل اصلاح را در حداکثر ۲۰۰۰ نویسه وارد کنید.',unfinished_children:'ابتدا زیرکارها و چک‌لیست را تکمیل کنید.',
    conflict:'وظیفه تغییر کرده است. جزئیات را دوباره باز کنید.'};
  if(!result.ok)throw Error(errors[result.j.error]||messages[result.j.error]||'دریافت یا ثبت گردش تأیید ممکن نشد.');
  return result.j;
}
async function openTaskApproval(project_id,task_id,refresh) {
  const data=await approvalCall('get',{project_id,task_id});
  const latest=data.history[0];
  const labels={approved:'تأیید شده',rejected:'نیازمند اصلاح'};
  const decision=entry=>labels[entry.decision]||'در انتظار تأیید';
  const route=latest?.decision==='approved'?latest.routes.approve:latest?.routes.reject;
  const custom=latest?.routes.statuses?.[route];
  const headline=data.pending?'در انتظار تأیید':
    data.task.status==='done'?'تکمیل‌شده':custom?.name||(latest?decision(latest):statusNames[data.task.status]);
  const state=node('strong',headline);
  if(!data.pending&&custom&&data.task.status!=='done')state.style.borderInlineStart='4px solid '+custom.color;
  const fields=[node('h3',data.task.title),state];
  if(data.reviewer_name)fields.push(node('p','تأییدکننده · '+data.reviewer_name));
  if(data.reviewer_lost)fields.push(node('p','این تأییدکننده دیگر نمی‌تواند تصمیم بگیرد. '+(data.can_withdraw?
    'درخواست را پس بگیرید یا در «گردش تأیید پروژه» تأییدکنندهٔ دیگری انتخاب شود.':'مدیر پروژه باید تأییدکنندهٔ دیگری انتخاب کند.')));
  if(data.task.description)fields.push(node('p',data.task.description));
  if(data.history.length)fields.push(el('section',{},[node('h3','تاریخچهٔ بررسی'),el('ol',{},data.history.map(entry=>{
    const when=stampDate(entry.decided_at||entry.submitted_at);
    return el('li',{},[node('p',[decision(entry),entry.reviewer_name,when?.toLocaleString('fa-IR')].filter(Boolean).join(' · ')),
      ...(entry.reason?[node('p',entry.reason)]:[])]);
  }))]));
  let operation=data.can_decide?'approve':data.can_submit?'submit':data.can_finish?'finish':data.can_start?'start':null;
  const reason=el('textarea',{maxlength:'2000',rows:'3'});
  let toggleReason;
  if(data.can_decide) {
    const reasonField=projectField('دلیل اصلاح',reason);
    reasonField.hidden=true;
    toggleReason=projectButton('درخواست اصلاح',()=>{
      const save=dialog.querySelector('button[type=submit]');
      if(save.disabled)return;
      operation=operation==='approve'?'reject':'approve';
      reasonField.hidden=operation!=='reject';
      reason.required=operation==='reject';
      toggleReason.textContent=operation==='reject'?'لغو اصلاح':'درخواست اصلاح';
      save.textContent=operation==='reject'?'ثبت درخواست اصلاح':'تأیید';
      if(reason.required)reason.focus();
    });
    fields.push(reasonField);
  }
  const dialog=projectDialog('بررسی وظیفه',operation?{approve:'تأیید',submit:'ارسال برای تأیید',finish:'تکمیل وظیفه',start:'شروع وظیفه'}[operation]:'',fields,async()=>{
    await approvalCall('review',{project_id,task_id,revision:data.revision,operation,
      ...(data.can_decide?{review_id:Number(latest.id)}:{}),...(operation==='reject'?{reason:reason.value.trim()}:{})});
    dialog.addEventListener('close',()=>Promise.resolve().then(()=>refresh?.()).catch(error=>alert(error.message)),{once:true});
  });
  if(toggleReason)dialog.querySelector('footer').prepend(toggleReason);
  if(data.can_withdraw) {
    const withdraw=projectButton('پس گرفتن درخواست',async()=>{
      const save=dialog.querySelector('button[type=submit]');
      if(save?.disabled||!confirm('درخواست تأیید پس گرفته شود؟ وظیفه به وضعیت پیش از ارسال برمی‌گردد.'))return;
      if(save)save.disabled=true;
      try {
        await approvalCall('review',{project_id,task_id,revision:data.revision,operation:'withdraw',review_id:Number(latest.id)});
        dialog.close();
        Promise.resolve().then(()=>refresh?.()).catch(error=>alert(error.message));
      } catch(error) {
        const status=dialog.querySelector('[role=status]');
        status.textContent=error.message;
        status.scrollIntoView({block:'nearest'});
        if(save)save.disabled=false;
      }
    });
    let footer=dialog.querySelector('footer');
    if(!footer){footer=el('footer');dialog.querySelector('form').append(footer);}
    footer.prepend(withdraw);
  }
}
async function openApprovalSettings(project,members,structure,refresh) {
  const project_id=project.id;
  const {workflow,revision}=await approvalCall('settings',{project_id});
  const enabled=el('input',{type:'checkbox'});
  enabled.checked=workflow.enabled;
  const reviewer=select('تأییدکننده',[['','انتخاب کنید'],...members.filter(member=>member.role!=='viewer')
    .map(member=>[member.user_id,member.username||'کاربر '+fa(member.user_id)])]);
  reviewer.value=workflow.reviewer_id??'';
  const options=(items, selected)=>items.map(([id,title])=>{
    const checkbox=el('input',{type:'checkbox'});checkbox.checked=selected.includes(id);
    return {id,checkbox,label:el('label',{},[checkbox,document.createTextNode(' '+title)])};
  });
  const phaseFields=options([[0,'بدون فاز'],...structure.phases.map(phase=>[Number(phase.id),phase.title])],workflow.phases);
  const stageFields=options(structure.tasks.map(task=>[Number(task.id),task.title]),workflow.stages||[]);
  const approvals=select('پس از تأیید',[['done','تکمیل‌شده']]);
  const rejections=select('پس از رد',[['doing','در حال انجام'],['todo','در انتظار شروع']]);
  const statuses=new Map();
  const statusList=el('div',{class:'project-approval-statuses'});
  function refreshRoutes(approve=approvals.value,reject=rejections.value) {
    for(const [control,base,value] of [[approvals,[['done','تکمیل‌شده']],approve],
      [rejections,[['doing','در حال انجام'],['todo','در انتظار شروع']],reject]]) {
      const options=base.concat([...statuses].map(([id,status])=>[id,status.name.value.trim()||'وضعیت سفارشی']));
      control.replaceChildren(...options.map(([id,title])=>el('option',{value:id,text:title})));
      control.value=options.some(([id])=>id===value)?value:base[0][0];
    }
  }
  function addStatus(status) {
    const name=el('input',{type:'text',maxlength:'64',required:'',value:status.name});
    const color=el('input',{type:'color',value:status.color});
    const row=el('fieldset',{},[node('legend','وضعیت سفارشی'),projectField('نام',name),projectField('رنگ',color),
      projectButton('حذف وضعیت',()=>{statuses.delete(status.id);row.remove();refreshRoutes()})]);
    name.addEventListener('input',()=>refreshRoutes());
    statuses.set(status.id,{name,color});
    statusList.append(row);
  }
  Object.values(workflow.statuses).forEach(addStatus);
  refreshRoutes(workflow.approve,workflow.reject);
  projectDialog('گردش تأیید پروژه','ذخیره',[
    el('label',{},[enabled,document.createTextNode(' فعال کردن تأیید وظایف')]),
    projectField('تأییدکننده',reviewer),
    el('fieldset',{},[node('legend','فازهای نیازمند تأیید'),...phaseFields.map(item=>item.label)]),
    el('fieldset',{},[node('legend','مراحل نیازمند تأیید'),...stageFields.map(item=>item.label)]),
    statusList,projectButton('افزودن وضعیت سفارشی',()=>{
      addStatus({id:'custom_'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),name:'',color:'#14b8a6'});
      refreshRoutes();
      statusList.lastElementChild.querySelector('input').focus();
    }),
    projectField('پس از تأیید',approvals),projectField('پس از رد',rejections)
  ],async()=>{
    const saved=await approvalCall('save',{project_id,revision,enabled:enabled.checked,reviewer_id:reviewer.value?Number(reviewer.value):null,
      phases:phaseFields.filter(item=>item.checkbox.checked).map(item=>item.id),
      stages:stageFields.filter(item=>item.checkbox.checked).map(item=>item.id),
      statuses:[...statuses].map(([id,status])=>({id,name:status.name.value.trim(),color:status.color.value})),
      approve:approvals.value,reject:rejections.value});
    if(saved.unmoved)alert(fa(saved.unmoved)+' درخواست به تأییدکنندهٔ تازه منتقل نشد، چون خود او آن را فرستاده است. می‌توانید آن را از «بررسی وظیفه» پس بگیرید.');
    Promise.resolve().then(refresh).catch(error=>alert(error.message));
  });
}
return {approvalCall,approvalNotifications,openTaskApproval,openApprovalSettings};
};
