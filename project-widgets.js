// اجزای مشترک فرم و رابط پروژه که در صفحه‌های پروژه و تیم به کار می‌روند.
(function () {
'use strict';
const V2 = window.ViraV2;
const {button, node, select} = V2;
function projectButton(text, action, primary = false) {
  const control = button(text, action);
  control.className = primary ? 'add' : 'ghost';
  control.type = 'button';
  return control;
}
const projectPriorities = {normal:'عادی',important:'مهم',urgent:'ضروری'};
const stagePriorityBadges = {
  normal:['پایین','priorityLow'],
  important:['متوسط','priorityMedium'],
  urgent:['بالا','priorityHigh']
};
function priorityDot(priority){
  const label='اولویت '+projectPriorities[priority];
  return el('span',{class:'project-stage-priority','data-priority':priority,role:'img','aria-label':label,title:label});
}
const projectIcons = {
  back:'<path d="m9 6 6 6-6 6M4 12h11"/>',
  code:'<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18"/>',
  design:'<path d="m4 20 4-1L21 6l-3-3L5 16Z"/>',
  briefcase:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 13h18"/>',
  star:'<path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z"/>',
  edit:'<path d="m14 5 5 5M4 20l5-1L21 7l-4-4L5 15Z"/>',
  comment:'<path d="M4 4h16v13H9l-5 4Z"/><path d="M8 9h8m-8 4h5"/>',
  category:'<path d="M3 4h8l10 10-7 7L4 11Z"/><circle cx="8" cy="8" r="1"/>',
  priority:'<path d="M5 22V3h14l-3 5 3 5H5"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v2"/>',
  trash:'<path d="M3 6h18M8 6V3h8v3m3 0-1 15H6L5 6m5 4v7m4-7v7"/>'
};
function projectIconButton(icon,label,action){
  const control=projectButton('',action);
  control.classList.add('project-icon-button');
  control.setAttribute('aria-label',label);
  control.title=label;
  control.append(projectIcon(icon));
  return control;
}
function projectIcon(icon){
  const shell=el('span',{class:'project-icon','aria-hidden':'true'});
  shell.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+projectIcons[icon]+'</svg>';
  return shell;
}
const projectDateLabel = iso => new Intl.DateTimeFormat('fa-IR-u-ca-persian',{dateStyle:'long'}).format(parseLocalDate(iso.slice(0,10)));
function projectField(label, control, icon) {
  return el('label',{},[icon?el('span',{class:'project-icon-label'},[projectIcon(icon),node('span',label)]):node('span',label),control]);
}
function projectDue(initial = '', label = 'مهلت', icon = false, change, visibleLabel = false) {
  let value = initial?.slice(0,10) || '';
  let month = value ? parseLocalDate(value) : new Date();
  const summary = node('summary','');
  const field = el('details',{class:'project-date'},[summary]);
  const feedback=el('span',{class:'msg',role:'status'});
  let saving=false;
  async function choose(date) {
    if(saving)return;
    if(change&&date!==value){
      saving=true;field.setAttribute('aria-busy','true');feedback.textContent='در حال ذخیره…';
      try{await change(date)}
      catch(error){feedback.textContent=error.message;return}
      finally{saving=false;field.removeAttribute('aria-busy')}
      feedback.textContent='';
    }
    value = date;
    field.open = false;
    draw();
    summary.focus({preventScroll:true});
  }
  function draw() {
    const date= value ? projectDateLabel(value) : '';
    if(icon){
      summary.className='project-date-icon';
      summary.setAttribute('aria-label',date ? label + ' · ' + date : label);
      summary.title=label;
      summary.replaceChildren(projectIcon('calendar'));
      if(visibleLabel)summary.prepend(node('span',label));
      if(date)summary.append(node('span',date));
    }else summary.textContent = label + ' · ' + (date || 'انتخاب تاریخ');
    const calendar = jalaliCalendar(month,value,next=>{
      const direction=next<month?'ماه قبل':'ماه بعد';
      month=next;
      draw();
      field.querySelector('[aria-label="'+direction+'"]').focus({preventScroll:true});
    },choose);
    field.replaceChildren(summary,calendar);
    if(value)field.append(projectButton('پاک کردن تاریخ',()=>choose('')));
    if(change)field.append(feedback);
  }
  draw();
  return {field, value:()=>value};
}
function projectOptions(prefix = '', icon = false) {
  const due = projectDue('', 'مهلت انجام کل پروژه', icon, null, true);
  const category = el('input',{type:'text',maxlength:'100'});
  const priority = select('اولویت' + prefix,Object.entries(projectPriorities));
  return {
    fields:[projectField('دسته‌بندی' + prefix,category,'category'),projectField('اولویت' + prefix,priority,'priority')],
    due,
    values:()=>({category:category.value.trim(),priority:priority.value,due_date:due.value()})
  };
}
function projectStage(label, options, initialTitle = '', editable = false) {
  const title = el('input',{type:'text',maxlength:'190',required:'',value:initialTitle});
  const due = projectDue('', 'مهلت مرحله',true);
  let priority='normal';
  const selected = new Set();
  const owners = el('div',{class:'project-chips',role:'group','aria-label':'ارجاع به ' + label});
  const item = el('fieldset',{class:'project-stage'},[node('legend',initialTitle||label)]);
  if(editable)item.append(projectField('عنوان مرحله',title));
  item.append(el('div',{class:'project-stage-controls'},[owners,due.field]));
  const priorities=el('div',{class:'project-actions project-stage-priority-picker',role:'group','aria-label':'اولویت مرحله'});
  for(const [value,name] of Object.entries(projectPriorities)){
    const option=projectButton('',()=>{
      priority=value;
      for(const chip of priorities.children)chip.setAttribute('aria-pressed',String(chip===option));
      item.dispatchEvent(new Event('project-stage-change'));
    });
    option.dataset.priority=value;
    option.setAttribute('aria-label',name);
    option.title=name;
    option.setAttribute('aria-pressed',String(priority===value));
    option.append(el('span',{class:'project-stage-priority','data-priority':value,'aria-hidden':'true'}));
    priorities.append(option);
  }
  item.append(priorities);
  function refreshOwners() {
    const choices = options();
    const offered = new Set(choices.map(([id])=>id));
    for (const id of selected) if (!offered.has(id)) selected.delete(id);
    owners.replaceChildren(...choices.map(([id,name])=>projectChip(name,selected.has(id),chip=>{
      if(selected.has(id))selected.delete(id);else selected.add(id);
      chip.setAttribute('aria-pressed',String(selected.has(id)));
      item.dispatchEvent(new Event('project-stage-change'));
    })));
    if(!choices.length)owners.append(node('p','عضوی برای ارجاع در دسترس نیست.'));
    item.dispatchEvent(new Event('project-stage-change'));
  }
  refreshOwners();
  return {item,title,refreshOwners,values:()=>({title:title.value.trim(),due_date:due.value(),priority}),selected};
}
function projectChip(name, pressed, action) {
  const chip=el('button',{class:'ghost project-chip',type:'button',text:name,'aria-pressed':String(pressed)});
  chip.onclick=()=>action(chip);
  return chip;
}
function projectDialog(title, label, fields, submit) {
  const dialog = el('dialog',{class:'project-sheet','aria-label':title});
  const status = el('p',{class:'msg',role:'status'});
  const save = el('button',{class:'add',type:'submit',text:label});
  const form = el('form',{},[
    el('header',{},[node('h2',title),el('button',{class:'ghost',type:'button',text:'×','aria-label':'بستن',onclick:()=>{if(!save.disabled)dialog.close()}})]),
    el('div',{class:'project-sheet-body'},[...fields,status]),
    ...(label?[el('footer',{},[save])]:[])
  ]);
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(save.disabled)return;
    save.disabled=true;
    status.textContent='';
    try { await submit(); dialog.close(); }
    catch(error) { status.textContent=error.message; status.scrollIntoView({block:'nearest'}); }
    finally { save.disabled=false; }
  });
  dialog.addEventListener('cancel',event=>{if(save.disabled)event.preventDefault()});
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  dialog.append(form);
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
Object.assign(V2, {priorityDot, projectButton, projectChip, projectDateLabel, projectDialog,
  projectDue, projectField, projectIcon, projectIconButton, projectOptions, projectPriorities,
  projectStage, stagePriorityBadges});
})();
