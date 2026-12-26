// Priority, due date and reminder controls of the personal task editor.
// Uses the page globals el, fa, jalaliCalendar and keepEditorTextFocus, and TusTaskSchedule.
(function(root){
'use strict';
const S=root.TusTaskSchedule;
const paths={
  low:'<path d="M12 5v14m-6-6 6 6 6-6"/>',
  medium:'<path d="M5 9h14M5 15h14"/>',
  high:'<path d="M12 19V5m-6 6 6-6 6 6"/>',
  urgent:'<path d="M12 3 2.5 20h19z"/><path d="M12 10v4m0 3v.01"/>',
  calendar:'<rect x="4" y="5" width="16" height="16" rx="3"/><path d="M8 3v4m8-4v4M4 11h16"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  edit:'<path d="m4 20 1-4L16 5l3 3L8 19zM14 7l3 3"/>',
  remove:'<path d="m6 6 12 12M18 6 6 18"/>'
};
function icon(name){
  const node=el('span',{class:'tf-icon','aria-hidden':'true'});
  node.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>';
  return node;
}
const calendarSystem=()=>root.TusTaskPreferences?.read().calendar==='gregorian'?'gregorian':'jalali';
function dateLabel(value,short){
  const date=S.parse(value);if(!date)return '';
  const locale=calendarSystem()==='gregorian'?'fa-IR-u-ca-gregory':'fa-IR-u-ca-persian';
  const year=d=>new Intl.DateTimeFormat(locale,{year:'numeric'}).format(d);
  const options={day:'numeric',month:'long'};
  if(!short)options.weekday='long';
  if(year(date)!==year(new Date()))options.year='numeric';
  return date.toLocaleDateString(locale,options);
}
function momentLabel(value,short){return dateLabel(value,short)+(S.time(value)?'، '+fa(S.time(value)):'');}

function button(options,children){
  const attrs={type:'button',class:options.class||'tf-chip','data-key':options.key};
  if(options.label){attrs['aria-label']=options.label;attrs.title=options.label;}
  if(options.pressed!==undefined)attrs['aria-pressed']=String(options.pressed);
  if(options.expanded!==undefined)attrs['aria-expanded']=String(options.expanded);
  const node=el('button',attrs,children||[]);
  if(options.text)node.append(el('span',{text:options.text}));
  node.disabled=!!options.disabled;
  node.addEventListener('click',options.action);
  return keepEditorTextFocus(node);
}

function priorityField(value,onPick){
  const group=el('div',{class:'tf-priorities',role:'group','aria-label':'اولویت'});
  const current=S.priority(value).id;
  for(const item of S.PRIORITIES)group.append(button({class:'tf-priority',key:'priority-'+item.name,text:item.label,pressed:item.id===current,action(event){
    for(const other of group.children)other.setAttribute('aria-pressed',String(other===event.currentTarget));
    onPick(item.id);
  }},[icon(item.name)]));
  for(const [i,node] of [...group.children].entries())node.dataset.level=S.PRIORITIES[i].name;
  return el('section',{class:'tf-section'},[el('h3',{class:'tf-label',text:'اولویت'}),group]);
}

const pad=n=>String(n).padStart(2,'0');
function defaultClock(day){
  const now=new Date();
  if(day!==S.day(now))return S.DAY_START;
  return now.getHours()===23?'23:59':pad(now.getHours()+1)+':00';
}
function clockPicker(value,onChange){
  let [hour,minute]=value.split(':').map(Number);
  const set=(h,m)=>onChange(pad(h)+':'+pad(m));
  const step=amount=>{const total=(hour*60+minute+amount+1440)%1440;set(Math.floor(total/60),total%60);};
  const grid=(label,values,selected,pick,key)=>el('div',{class:'tf-clock-part'},[
    el('span',{class:'tf-clock-label',text:label}),
    el('div',{class:'tf-clock-grid',role:'group','aria-label':label},values.map(v=>button({class:'tf-clock-cell',key:key+v,text:fa(pad(v)),label:label+' '+fa(v),pressed:v===selected,action:()=>pick(v)})))
  ]);
  return el('div',{class:'tf-clock'},[
    el('div',{class:'tf-clock-face',dir:'ltr'},[
      button({class:'tf-step',key:'minute-down',text:'−',label:'یک دقیقه کمتر',action:()=>step(-1)}),
      el('strong',{class:'tf-clock-value',text:fa(value)}),
      button({class:'tf-step',key:'minute-up',text:'+',label:'یک دقیقه بیشتر',action:()=>step(1)})
    ]),
    grid('ساعت',Array.from({length:24},(_,i)=>i),hour,v=>set(v,minute),'hour-'),
    grid('دقیقه',Array.from({length:12},(_,i)=>i*5),minute,v=>set(hour,v),'minute-')
  ]);
}

// One due date and its reminders. Only one picker is open at a time.
function scheduleField(initial,onChange){
  let due=initial.due||'',reminders=initial.reminders||[],panel='',month=new Date(),editing=-1,draft=null,notice='';
  const node=el('div',{class:'tf-schedule'});
  const status=el('p',{class:'tf-note tf-status',role:'status'});
  const dueSection=el('section',{class:'tf-section'}),reminderSection=el('section',{class:'tf-section'});
  // Pickers are rebuilt on every change, so the chosen time is announced from a node that stays.
  const spoken=el('span',{class:'tf-spoken','aria-live':'polite'});
  node.append(dueSection,reminderSection,status,spoken);

  function show(next){
    panel=next;
    if(next==='date')month=S.parse(due)||new Date();
    if(next!=='custom')draft=null;
  }
  function commit(nextDue,nextReminders){
    const kept=nextReminders.filter(r=>S.resolve(r,nextDue));
    notice=kept.length<nextReminders.length?'یادآوری‌های وابسته به موعد حذف شدند.':'';
    due=nextDue;reminders=kept;onChange(due,reminders);
  }
  // Rebuilding keeps keyboard focus on the same control, or on the given fallback.
  function draw(fallback){
    const active=node.contains(document.activeElement)?document.activeElement:null;
    const wanted=active&&(active.dataset.key||active.dataset.date);
    drawDue();drawReminders();status.textContent=notice;
    const clock=panel==='time'?S.time(due):panel==='custom'?draft.clock:'';
    spoken.textContent=clock?'ساعت '+fa(clock):'';
    if(!active)return;
    const find=k=>k&&[...node.querySelectorAll('button')].find(b=>!b.disabled&&(b.dataset.key===k||b.dataset.date===k));
    (find(wanted)||find(fallback)||node.querySelector('button')).focus({preventScroll:true});
  }
  const act=(change,fallback)=>()=>{notice='';change();draw(fallback);};
  const reveal=selector=>requestAnimationFrame(()=>node.querySelector(selector)?.scrollIntoView({block:'nearest'}));
  const calendar=(selected,pick)=>jalaliCalendar(month,selected,next=>{month=next;draw();},pick,calendarSystem());

  function drawDue(){
    const day=due.slice(0,10),clock=S.time(due);
    const quick=[['today','امروز',0],['tomorrow','فردا',1],['week','هفتهٔ بعد',7]];
    const known=quick.some(q=>S.dayFromNow(q[2])===day);
    const choose=value=>commit(S.join(value,clock),reminders);
    const chips=el('div',{class:'tf-chips',role:'group','aria-label':'موعد انجام'},quick.map(([key,text,days])=>
      button({key:'due-'+key,text,pressed:S.dayFromNow(days)===day,action:act(()=>{show('');choose(S.dayFromNow(days));})})));
    chips.append(button({key:'due-custom',text:'تاریخ دلخواه',pressed:!!day&&!known,expanded:panel==='date',action:act(()=>{show(panel==='date'?'':'date');reveal('.tf-panel');})},[icon('calendar')]));
    dueSection.replaceChildren(el('h3',{class:'tf-label',text:'موعد انجام'}),chips);
    if(panel==='date')dueSection.append(el('div',{class:'tf-panel'},[calendar(day,value=>act(()=>{show('');choose(value);},'due-custom')())]));
    if(!day)return;
    const row=el('div',{class:'tf-value'},[icon('calendar'),el('strong',{class:'tf-due-label',text:dateLabel(day)})]);
    row.append(button({class:'tf-inline',key:'time',text:clock?fa(clock):'افزودن ساعت',label:clock?'تغییر ساعت، '+fa(clock):'افزودن ساعت',expanded:panel==='time',action:act(()=>{
      if(panel==='time'){show('');return;}
      if(!clock)commit(S.join(day,defaultClock(day)),reminders);
      show('time');reveal('.tf-panel');
    })},[icon('clock')]));
    row.append(button({class:'tf-icon-button',key:'due-remove',label:'حذف موعد',action:act(()=>{show('');commit('',reminders);},'due-today')},[icon('remove')]));
    dueSection.append(row);
    if(panel==='time')dueSection.append(el('div',{class:'tf-panel'},[
      clockPicker(clock,value=>act(()=>commit(S.join(day,value),reminders))()),
      el('div',{class:'tf-actions'},[
        button({class:'tf-primary',key:'time-done',text:'تأیید ساعت',action:act(()=>show(''),'time')}),
        button({class:'tf-quiet',key:'time-remove',text:'حذف ساعت',action:act(()=>{show('');commit(day,reminders);},'time')})
      ])
    ]));
  }

  function openCustom(index){
    const at=index>=0?S.resolve(reminders[index],due):'';
    const day=at.slice(0,10)||due.slice(0,10)||S.dayFromNow(0);
    editing=index;show('custom');
    draft={day,clock:S.time(at)||S.time(due)||defaultClock(day),touched:false};
    month=S.parse(day);reveal('.tf-custom');
  }
  function put(reminder){commit(due,S.add(reminders,reminder,editing));}
  function saveCustom(){put({at:S.join(draft.day,draft.clock)});editing=-1;show('');}

  function drawReminders(){
    const full=reminders.length>=S.MAX_REMINDERS,timed=!!S.time(due);
    const title=el('h3',{class:'tf-label',text:'یادآوری'});
    if(reminders.length)title.append(el('span',{class:'tf-count',text:fa(reminders.length)}));
    reminderSection.replaceChildren(title);
    if(reminders.length){
      const list=el('ul',{class:'tf-reminders'});
      reminders.forEach((reminder,index)=>{
        const at=S.resolve(reminder,due),preset=typeof reminder.at!=='string'&&S.PRESETS.find(p=>p.before===reminder.before);
        const name=preset?preset.label:typeof reminder.at==='string'?'زمان دلخواه':fa(reminder.before)+' دقیقه قبل';
        const past=S.parse(at)<=new Date();
        const text=el('div',{class:'tf-reminder-text'},[el('strong',{text:name}),el('small',{text:momentLabel(at)+(past?' · گذشته':'')})]);
        const open=editing===index&&(panel==='reminder'||panel==='custom');
        const row=el('li',{class:'tf-value'+(past?' is-past':'')},[icon('bell'),text,
          button({class:'tf-icon-button',key:'edit-'+index,label:'ویرایش یادآوری '+name,expanded:open,action:act(()=>{
            if(open){editing=-1;show('');return;}
            if(preset&&due){editing=index;show('reminder');reveal('.tf-reminder-panel');}else openCustom(index);
          })},[icon('edit')]),
          button({class:'tf-icon-button',key:'remove-'+index,label:'حذف یادآوری '+name,action:act(()=>{editing=-1;if(panel!=='date'&&panel!=='time')show('');commit(due,reminders.filter((_,i)=>i!==index));},'reminder-add')},[icon('remove')])
        ]);
        list.append(row);
      });
      reminderSection.append(list);
    }
    const adding=editing<0&&(panel==='reminder'||panel==='custom');
    reminderSection.append(button({class:'tf-add',key:'reminder-add',text:full?'حداکثر تعداد یادآوری ثبت شد':'افزودن یادآوری',disabled:full&&!adding,expanded:adding,action:act(()=>{editing=-1;show(adding?'':'reminder');reveal('.tf-reminder-panel');})},[icon('plus')]));
    if(panel==='reminder'||panel==='custom')reminderSection.append(reminderPanel(full,timed));
    if(reminders.length)reminderSection.append(...permissionButton());
  }
  function reminderPanel(full,timed){
    const current=editing>=0?reminders[editing]:null;
    const chips=el('div',{class:'tf-chips',role:'group','aria-label':current?'تغییر زمان یادآوری':'زمان یادآوری'},S.PRESETS.map(preset=>{
      const value={before:preset.before},index=reminders.findIndex(r=>S.same(r,value));
      const pressed=current?S.same(current,value):index>=0;
      return button({key:'preset-'+preset.before,text:preset.label,pressed,disabled:!due||(full&&!current&&!pressed),action:act(()=>{
        // Adding keeps the panel open for more choices; editing replaces one and closes.
        if(current){put(value);editing=-1;show('');}
        else{commit(due,index>=0?reminders.filter((_,i)=>i!==index):S.add(reminders,value));show('reminder');}
      },'reminder-add')});
    }));
    chips.append(button({key:'preset-custom',text:'زمان دلخواه',pressed:panel==='custom',disabled:full&&!current,action:act(()=>{if(panel==='custom')show('reminder');else openCustom(editing);})},[icon('clock')]));
    const box=el('div',{class:'tf-panel tf-reminder-panel'},[chips]);
    if(!due)box.append(el('p',{class:'tf-note',text:'برای یادآوری نسبت به موعد، ابتدا موعد انجام را تعیین کنید.'}));
    else if(!timed)box.append(el('p',{class:'tf-note',text:'موعد ساعت ندارد؛ زمان یادآوری از ساعت '+fa(S.DAY_START)+' حساب می‌شود.'}));
    if(panel!=='custom')return box;
    const update=patch=>{Object.assign(draft,patch,{touched:true});draw();};
    box.append(el('div',{class:'tf-custom'},[
      calendar(draft.day,day=>update({day})),
      clockPicker(draft.clock,clock=>update({clock})),
      el('p',{class:'tf-note',text:momentLabel(S.join(draft.day,draft.clock))}),
      el('div',{class:'tf-actions'},[
        button({class:'tf-primary',key:'custom-save',text:current?'ذخیرهٔ یادآوری':'ثبت یادآوری',action:act(saveCustom,'reminder-add')}),
        button({class:'tf-quiet',key:'custom-cancel',text:'انصراف',action:act(()=>{editing=-1;show('');},'reminder-add')})
      ])
    ]));
    return box;
  }
  function permissionButton(){
    if(!('Notification' in root)||backgroundRemindersActive())return [];
    const node=button({class:'tf-quiet',key:'permission',text:'فعال‌سازی اعلان در این دستگاه',action:async()=>{
      node.disabled=true;
      try{
        const allowed=await enableNotifications();
        if(allowed)await connectBackgroundReminders();
        node.replaceChildren(el('span',{text:backgroundRemindersActive()?'اعلان پس‌زمینه فعال شد':allowed?'اعلان فقط با برنامهٔ باز':'اعلان در دسترس نیست'}));
      }finally{node.disabled=false;}
    }});
    return [node];
  }

  node.closePanel=()=>{
    if(!panel)return false;
    const key={date:'due-custom',time:'time'}[panel]||'reminder-add';
    editing=-1;notice='';show('');draw(key);
    return true;
  };
  // Saving the task also keeps the custom reminder on screen; an edit counts once something changed.
  node.commitPending=()=>{if(panel==='custom'&&(editing<0||draft.touched))saveCustom();};
  draw();
  return node;
}

function moreSection(open,describe,children){
  const hint=el('small',{});
  const node=el('details',{class:'tf-more'},[el('summary',{},[el('span',{text:'گزینه‌های بیشتر'}),hint]),el('div',{class:'tf-more-body'},children)]);
  node.open=open;
  node.refresh=()=>{hint.textContent=describe().filter(Boolean).join(' · ')||'دسته‌بندی، مراحل، توضیحات، تکرار';};
  node.refresh();
  return node;
}
function label(text,control){return el('label',{class:'tf-field'},[el('span',{class:'tf-label',text}),control]);}
root.TusTaskForm={icon,priorityField,scheduleField,moreSection,label,dateLabel,momentLabel};
})(window);
