// Browser integration for the independent focus state machine.
(function () {
  'use strict';
  const core = window.ViraFocusCore;
  const labels = {focus:'تمرکز', short:'استراحت کوتاه', long:'استراحت بلند'};
  const limits = {focus:180, short:60, long:120};
  let scope=null, data=null, draft=null, requested=null, syncBusy=false, syncAgain=false, generation=0, storageOK=true, returnFocus=null;
  const make = (tag, cls, text) => {
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    return node;
  };
  const button = (text, action, cls='') => {
    const node=make('button',cls,text);
    node.type='button'; node.addEventListener('click',action); return node;
  };
  function pomodoroLogo() {
    const logo=make('img','focus-logo');
    logo.src='icons/pomodoro-icon-192.png';
    logo.alt='';
    logo.width=24;
    logo.height=24;
    return logo;
  }
  function pomodoroAction(control,label) {
    control.classList.add('focus-logo-action');
    control.setAttribute('aria-label',label);
    control.title=label;
    control.prepend(pomodoroLogo());
    return control;
  }
  const dialog=make('dialog','focus-dialog');
  dialog.setAttribute('aria-labelledby','focus-dialog-title');
  const mini=button('',()=>open(undefined,mini),'focus-mini');
  mini.hidden=true;
  const miniClock=make('span','focus-mini-clock');
  miniClock.setAttribute('aria-hidden','true');
  mini.dataset.focusReturn='mini';
  mini.append(miniClock,make('span','focus-mini-label','تایمر تمرکز'));
  pomodoroAction(mini,'باز کردن تایمر پومودورو');
  document.body.append(dialog,mini);
  dialog.addEventListener('close',()=>{
    if(dialog.open || !returnFocus)return;
    const target=Array.from(document.querySelectorAll('[data-focus-return]')).find(node=>node.dataset.focusReturn===returnFocus && !node.hidden);
    returnFocus=null;
    (target || (!mini.hidden?mini:null))?.focus({preventScroll:true});
  });
  const digits = n => Number(n).toLocaleString('fa-IR');
  function clock(ms) {
    const seconds=Math.ceil(Math.max(0,ms)/1000);
    return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
  }
  function currentScope() {
    if(document.getElementById('app').hidden)return null;
    if(previewMode)return 'preview';
    return token && email ? 'user:'+String(email).trim().toLowerCase() : null;
  }
  const storageKey = value => 'viratask-focus-v1:'+encodeURIComponent(value);
  function read(value) {
    let raw;
    try {raw=JSON.parse(localStorage.getItem(storageKey(value)) || 'null');} catch {storageOK=false;}
    return {state:core.restore(raw?.state), history:Array.isArray(raw?.history)?raw.history.filter(r=>
      r && /^[a-zA-Z0-9_-]{16,80}$/.test(r.id||'') && core.phases.includes(r.phase) &&
      Number.isSafeInteger(r.startedAt) && Number.isSafeInteger(r.endedAt) && Number.isSafeInteger(r.durationSeconds)) : []};
  }
  function save() {
    if(!scope || !data)return;
    const pending=data.history.filter(r=>!r.synced);
    const synced=data.history.filter(r=>r.synced).sort((a,b)=>b.endedAt-a.endedAt).slice(0,100);
    data.history=[...pending,...synced];
    try {localStorage.setItem(storageKey(scope),JSON.stringify(data));storageOK=true;} catch {storageOK=false;}
  }
  function id() {
    if(globalThis.crypto?.randomUUID)return crypto.randomUUID();
    const bytes=new Uint8Array(16);
    if(globalThis.crypto?.getRandomValues)crypto.getRandomValues(bytes);
    else for(let i=0;i<bytes.length;i++)bytes[i]=Math.floor(Math.random()*256);
    return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  }
  function notify(phase) {
    if(!('Notification' in window) || Notification.permission!=='granted')return;
    const options={body:labels[phase]+' پایان یافت.',icon:'icons/icon-192.png',tag:'viratask-focus'};
    if(navigator.serviceWorker) {
      navigator.serviceWorker.getRegistration().then(reg=>{
        if(reg?.active)return reg.showNotification('TusTask',options);
        new Notification('TusTask',options);
      }).catch(()=>{});
    } else {try {new Notification('TusTask',options);} catch {}}
  }
  function dashboardRefresh() {window.ViraDashboardRefresh?.();}
  function dispatch(action, fromTick=false) {
    if(!data || !scope)return;
    const before=data.state;
    const next=core.transition(before,action,Date.now());
    data.state=next.state;
    if(next.record && !data.history.some(r=>r.id===next.record.id)) {
      data.history.unshift({...next.record,synced:scope==='preview'});
      save(); notify(next.record.phase); void sync();
    } else if(!fromTick) save();
    if(!fromTick || next.record) {
      if(dialog.open) {
        render(next.record?'جلسه پایان یافت.':'');
        dialog.querySelector('[data-focus-primary]')?.focus();
      }
      dashboardRefresh();
    }
    paint();
  }
  function tick() {
    if(!data || !scope)return;
    if(data.state.status==='running' && core.remaining(data.state,Date.now())===0) {
      // Another tab may already have paused or completed this session.
      if(storageOK) {
        const latest=read(scope);
        if(latest.state.sessionId===data.state.sessionId || latest.state.status==='paused')data=latest;
      }
      if(data.state.status==='running')dispatch({type:'TICK'},true);
      else {paint();if(dialog.open)render();dashboardRefresh();}
    } else paint();
  }
  function paint() {
    const state=data?.state;
    const active=state && ['running','paused','completed'].includes(state.status);
    mini.hidden=!active || !scope;
    document.body.classList.toggle('focus-mini-visible',Boolean(active && scope));
    if(!active)return;
    const value=clock(core.remaining(state,Date.now()));
    if(miniClock.textContent!==value)miniClock.textContent=value;
    mini.dataset.status=state.status;
    for(const node of document.querySelectorAll('.focus-clock'))if(node.textContent!==value)node.textContent=value;
  }
  function fromServer(row) {
    const kind=row.context_kind;
    let context=null;
    if(kind==='personal')context=core.context({kind,id:row.personal_task_id});
    if(kind==='project' && row.task_id && row.project_id)
      context=core.context({kind,id:row.task_id,projectId:row.project_id});
    return {id:row.session_id,phase:row.phase,startedAt:Number(row.started_at),endedAt:Number(row.ended_at),
      durationSeconds:Number(row.duration_seconds),context,synced:true};
  }
  function payload(record) {
    const c=record.context;
    return {session_id:record.id,phase:record.phase,started_at:record.startedAt,ended_at:record.endedAt,
      duration_seconds:record.durationSeconds,context_kind:c?.kind||'free',
      ...(c?.kind==='personal'?{personal_task_id:c.id}:{}),
      ...(c?.kind==='project'?{project_id:c.projectId,task_id:Number(c.id)}:{})};
  }
  async function sync() {
    if(!scope || scope==='preview' || !data || !navigator.onLine)return;
    if(syncBusy){syncAgain=true;return;}
    const gen=generation;
    syncBusy=true;
    try {
      for(const entry of data.history.filter(r=>!r.synced&&!r.blocked)) {
        const response=await api('focus_record',payload(entry));
        if(gen!==generation)return;
        const current=data.history.find(r=>r.id===entry.id);
        if(current) {
          current.synced=response.ok;current.syncError=!response.ok;
          current.blocked=!response.ok && [400,403].includes(response.status);
        }
        save();
      }
      const response=await api('focus_list');
      if(gen!==generation)return;
      if(response.ok && Array.isArray(response.j.sessions)) {
        const byId=new Map(data.history.map(r=>[r.id,r]));
        for(const row of response.j.sessions) {
          const entry=fromServer(row), old=byId.get(entry.id);
          if(!old)byId.set(entry.id,entry);
          else {old.synced=true;old.syncError=false;}
        }
        data.history=Array.from(byId.values());save();
      }
      if(dialog.open)renderHistory();
    } catch { /* Retry on reconnect or the next interval. */ }
    finally {
      syncBusy=false;
      if(syncAgain||gen!==generation){syncAgain=false;void sync();}
    }
  }
  function changeScope() {
    const next=currentScope();
    if(next===scope)return;
    generation++;
    returnFocus=null;
    if(dialog.open)dialog.close();
    scope=next;data=scope?read(scope):null;draft=null;requested=null;
    if(data) {tick();paint();void sync();}
    else {mini.hidden=true;document.body.classList.remove('focus-mini-visible');dialog.replaceChildren();}
    dashboardRefresh();
  }
  function contextLabel(c) {
    if(!c)return 'تمرکز آزاد';
    return c.title || (c.kind==='personal'?'وظیفهٔ شخصی':'مرحلهٔ پروژه');
  }
  function sameContext(a,b) {return (a?.kind||'')===(b?.kind||'') && (a?.id||'')===(b?.id||'') && (a?.projectId||0)===(b?.projectId||0);}
  function open(context,trigger=document.activeElement) {
    if(!data || scope!==currentScope())return;
    if(!dialog.open)returnFocus=trigger?.dataset.focusReturn||null;
    const c=core.context(context);
    requested=null;
    if(['running','paused'].includes(data.state.status)) {
      if(c && !sameContext(c,data.state.context))requested=c;
    } else draft=c;
    tick();render();
    if(!dialog.open)dialog.showModal();
    dialog.querySelector('[data-focus-primary]')?.focus();
  }
  function taskButton(context) {
    const control=button('',()=>{
      const selected=core.context(context);
      if(!data || !selected)return;
      if(['running','paused'].includes(data.state.status)){open(selected,control);return;}
      if(data.state.status==='completed' || data.state.phase!=='focus')dispatch({type:'PHASE',phase:'focus'});
      draft=selected;
      dispatch({type:'START',id:id(),context:selected});
      open(selected,control);
    },'focus-start');
    const label='شروع تمرکز روی '+(context.title||'وظیفه');
    control.dataset.focusReturn=[context.kind,context.projectId||'',context.id].join(':');
    return pomodoroAction(control,label);
  }
  function renderHistory() {
    const target=dialog.querySelector('.focus-history-list');
    if(!target || !data)return;
    target.replaceChildren();
    if(!data.history.length) {target.append(make('p','focus-muted','هنوز جلسه‌ای ثبت نشده است.'));return;}
    for(const r of [...data.history].sort((a,b)=>b.endedAt-a.endedAt).slice(0,20)) {
      const row=make('div','focus-history-row');
      const info=make('div');
      info.append(make('strong','',labels[r.phase]),make('span','focus-muted',
        contextLabel(r.context)+' · '+new Date(r.endedAt).toLocaleDateString('fa-IR-u-ca-persian')));
      row.append(info,make('span','focus-muted',digits(r.durationSeconds/60)+' دقیقه'));
      if(r.syncError)row.append(make('span','focus-error','همگام‌سازی ناموفق'));
      else if(!r.synced)row.append(make('span','focus-muted','در انتظار همگام‌سازی'));
      if(r.blocked) {
        row.append(button('تلاش دوباره',()=>{r.blocked=false;save();void sync();},'focus-secondary'));
        if(r.context?.kind==='project')row.append(button('ذخیره بدون اتصال',()=>{
          if(!confirm('اتصال به مرحله پروژه حذف شود؟'))return;
          r.context=null;r.blocked=false;r.syncError=false;save();renderHistory();void sync();
        },'focus-secondary'));
      }
      target.append(row);
    }
  }
  function render(message='') {
    if(!data)return;
    const state=data.state, active=['running','paused'].includes(state.status);
    const header=make('header','focus-dialog-header');
    const heading=make('h2','','حالت تمرکز');heading.id='focus-dialog-title';heading.prepend(pomodoroLogo());
    const close=button('بستن',()=>dialog.close(),'focus-close');
    header.append(heading,close);
    const body=make('div','focus-dialog-body');
    const phases=make('div','focus-phases');phases.setAttribute('role','group');phases.setAttribute('aria-label','نوع جلسه');
    for(const phase of core.phases) {
      const tab=button(labels[phase],()=>{draft=null;requested=null;dispatch({type:'PHASE',phase});},'focus-phase');
      tab.setAttribute('aria-pressed',String(state.phase===phase));tab.disabled=active;phases.append(tab);
    }
    const display=make('div','focus-display');
    display.append(make('span','focus-muted',labels[state.phase]),make('strong','focus-clock',clock(core.remaining(state,Date.now()))));
    const selected=active||state.status==='completed'?state.context:draft;
    if(state.phase==='focus') {
      display.append(make('span','focus-context',contextLabel(selected)));
      if(!active && state.status==='idle') {
        const label=make('label','focus-field','اتصال به وظیفه شخصی');
        const select=make('select','focus-select');
        select.append(new Option('تمرکز آزاد',''));
        for(const task of (typeof tasks==='undefined'?[]:tasks).filter(t=>t.status!=='done'))
          select.append(new Option(task.title,String(task.id)));
        if(selected?.kind==='personal')select.value=selected.id;
        if(selected?.kind==='project') {
          select.append(new Option(contextLabel(selected),'project'));select.value='project';
        }
        select.onchange=()=>{
          const task=tasks.find(t=>String(t.id)===select.value);
          if(select.value!=='project')draft=task?core.context({kind:'personal',id:task.id,title:task.title}):null;
          render();dialog.querySelector('.focus-select')?.focus();
        };
        label.append(select);display.append(label);
      }
    }
    const controls=make('div','focus-controls');
    let primary;
    if(state.status==='running')primary=button('توقف موقت',()=>dispatch({type:'PAUSE'}),'focus-primary');
    else if(state.status==='paused')primary=button('ادامه',()=>dispatch({type:'RESUME'}),'focus-primary');
    else if(state.status==='completed')primary=button('مرحله بعد',()=>{draft=null;requested=null;dispatch({type:'NEXT'});},'focus-primary');
    else primary=button('شروع جلسه',()=>dispatch({type:'START',id:id(),context:draft}),'focus-primary');
    primary.dataset.focusPrimary='true';controls.append(primary);
    if(active)controls.append(button('لغو جلسه',()=>{
      if(confirm('جلسه فعلی بدون ثبت لغو شود؟')){draft=requested;requested=null;dispatch({type:'CANCEL'});}
    },'focus-secondary'));
    if(state.status==='completed')controls.append(button('بستن جلسه',()=>{
      draft=null;requested=null;dispatch({type:'CANCEL'});
    },'focus-secondary'));
    if(requested && active)body.append(make('p','focus-muted','برای شروع وظیفه جدید، ابتدا جلسه فعلی را لغو کنید.'));
    body.append(phases,display,controls);
    const status=make('p','focus-status',message);
    status.setAttribute('role','status');body.append(status);
    const settings=make('details','focus-settings');const settingsTitle=make('summary','','تنظیم مدت جلسات');settingsTitle.prepend(pomodoroLogo());settings.append(settingsTitle);
    const fields=make('div','focus-settings-fields'), inputs={};
    for(const phase of core.phases) {
      const label=make('label','focus-field',labels[phase]+' (دقیقه)');
      const input=make('input','focus-duration');
      input.type='number';input.min='1';input.max=String(limits[phase]);input.step='1';input.required=true;
      input.value=String(state.durations[phase]/60);input.disabled=active;
      inputs[phase]=input;label.append(input);fields.append(label);
    }
    const apply=button('ذخیره مدت‌ها',()=>{
      if(!Object.values(inputs).every(input=>input.reportValidity()))return;
      const durations=Object.fromEntries(core.phases.map(p=>[p,Number(inputs[p].value)*60]));
      dispatch({type:'CONFIGURE',durations});
    },'focus-secondary');apply.disabled=active;
    settings.append(fields,apply);body.append(settings);
    if('Notification' in window && Notification.permission!=='granted' && Notification.permission!=='denied') {
      body.append(button('فعال‌سازی اعلان پایان',async()=>{
        const permission=await Notification.requestPermission();
        if(permission==='granted')render('اعلان پایان فعال شد.');
        else status.textContent='اجازه اعلان داده نشد.';
      },'focus-secondary'));
    }
    if(!storageOK)body.append(make('p','focus-error','ذخیره محلی در دسترس نیست.'));
    const history=make('section','focus-history');
    const historyTitle=make('h3','','جلسات اخیر');historyTitle.prepend(pomodoroLogo());
    history.append(historyTitle,make('div','focus-history-list'));
    body.append(history);
    dialog.replaceChildren(header,body);renderHistory();paint();
  }
  function dashboardCard() {
    const card=make('section','vt-panel focus-dash');
    const heading=make('h2');heading.append(pomodoroLogo(),document.createTextNode('حالت تمرکز'));
    const state=data?.state;
    const line=make('div','focus-dash-line');
    const opener=pomodoroAction(button('',()=>open(undefined,opener),'focus-start'),
      state && state.status!=='idle'?'مشاهده تایمر پومودورو':'باز کردن تایمر پومودورو');
    opener.dataset.focusReturn='dashboard';
    line.append(make('strong','focus-clock',clock(state?core.remaining(state,Date.now()):1500000)),opener);
    card.append(heading,line,make('p','focus-muted',state&&state.status!=='idle'?labels[state.phase]:'جلسه تمرکز و استراحت'));
    return card;
  }
  window.ViraFocus={open,dashboardCard,taskButton};
  document.addEventListener('viratask-session',changeScope);
  window.addEventListener('storage',event=>{
    if(scope && event.key===storageKey(scope)) {
      data=read(scope);tick();paint();
      if(dialog.open)render();dashboardRefresh();
    }
  });
  window.addEventListener('online',()=>void sync());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){tick();void sync();}});
  changeScope();
  dashboardRefresh();
  if(!document.getElementById('personalWorkspace').hidden && !document.getElementById('app').hidden)render();
  setInterval(tick,250);
  setInterval(()=>{if(data?.history.some(r=>!r.synced&&!r.blocked))void sync();},30000);
})();
