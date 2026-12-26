(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.TusTaskCalendar=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const dateFmt=new Intl.DateTimeFormat('en-US-u-ca-persian',{year:'numeric',month:'numeric',day:'numeric'});
  const monthFmt=new Intl.DateTimeFormat('fa-IR-u-ca-persian',{month:'long',year:'numeric'});
  const fullFmt=new Intl.DateTimeFormat('fa-IR-u-ca-persian',{weekday:'long',day:'numeric',month:'long'});
  const fa=n=>String(n).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  const dateOnly=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate(),12);
  const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  function parseDate(value){
    const m=/^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(String(value||''));
    if(!m)return null;
    const d=new Date(+m[1],+m[2]-1,+m[3],12);
    return iso(d)===m[1]+'-'+m[2]+'-'+m[3]?d:null;
  }
  function offset(d,n){return new Date(d.getFullYear(),d.getMonth(),d.getDate()+n,12);}
  function parts(d){return Object.fromEntries(dateFmt.formatToParts(d).filter(p=>['year','month','day'].includes(p.type)).map(p=>[p.type,+p.value]));}
  function monthStart(d){return offset(d,1-parts(d).day);}
  function nextMonth(d){let a=monthStart(d),start=parts(a);for(let n=28;n<=32;n++){let p=parts(offset(a,n));if(p.month!==start.month||p.year!==start.year)return offset(a,n);}throw Error('Invalid calendar month');}
  function monthShift(d,step){const a=monthStart(d);return step<0?monthStart(offset(a,-1)):nextMonth(a);}
  function weekStart(d){return offset(d,-((d.getDay()+1)%7));}
  function monthDays(d){
    const start=monthStart(d),end=nextMonth(d),first=weekStart(start);
    const last=offset(end,-1),lastWeek=weekStart(last);
    let list=[];for(let i=0;i<42;i++){let day=offset(first,i);list.push(day);if(iso(day)===iso(offset(lastWeek,6)))break;}
    return list;
  }
  function taskDate(task){
    const raw=task.due_at||task.reminderAt||task.occurrenceAt||'';
    const date=parseDate(raw);
    const match=/[T ](\d{2}):(\d{2})/.exec(String(raw));
    const time=match&&+match[1]<24&&+match[2]<60&&!(task.due_at&&!task.personal&&match[1]==='23'&&match[2]==='59')?match[1]+':'+match[2]:'';
    return {date:date?iso(date):'',time,kind:task.due_at?'due':task.reminderAt?'reminder':'occurrence'};
  }
  function priority(t){return t.personal?(['normal','important','high','urgent'][Number(t.pri)]||'normal'):(['urgent','important'].includes(t.priority)?t.priority:'normal');}
  function tone(t,today){if(priority(t)==='urgent'&&t.status!=='done')return 'urgent';const v=taskDate(t);if(v.date&&v.date<=today&&v.kind==='due'&&t.status!=='done')return 'due';return t.personal?'personal':'project';}
  // Project tasks have three levels, and other pages label their highest one 'بالا'.
  function filtered(items,f){return items.filter(t=>(!f.scope||(f.scope==='personal'?t.personal:!t.personal))&&(!f.project||!t.personal&&String(t.project?.id)===f.project)&&(!f.priority||priority(t)===f.priority||f.priority==='high'&&!t.personal&&priority(t)==='urgent')&&(!f.status||t.status===f.status));}
  function sortTasks(a,b){const x=taskDate(a),y=taskDate(b);return (x.time||'24:00').localeCompare(y.time||'24:00')||(a.status==='done')-(b.status==='done')||String(a.title).localeCompare(String(b.title),'fa');}
  function group(items){const map=new Map();for(const t of items){const k=taskDate(t).date;if(!map.has(k))map.set(k,[]);map.get(k).push(t);}for(const list of map.values())list.sort(sortTasks);return map;}
  function mount(ctx){
    const d=ctx.panel.ownerDocument||document;
    const make=(tag,cls='',text)=>{let n=d.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
    const btn=(label,fn,cls='',title=label)=>{const n=make('button',cls,label);n.type='button';n.title=title;n.setAttribute('aria-label',title);n.onclick=fn;return n;};
    const icon=(name)=>ctx.icon(name);
    const wrap=make('section','tt-cal');wrap.dir='rtl';
    const header=make('div','tt-cal-heading'),title=ctx.titleNode||make('h2','','تقویم کاری');
    const filters=make('div','tt-cal-filters');
    const add=btn('وظیفه جدید',()=>ctx.create(selected),'tt-cal-add','ایجاد وظیفه شخصی برای روز انتخاب‌شده');add.prepend(icon('plus'));
    header.append(title,filters,add);
    const toolbar=make('div','tt-cal-toolbar'),nav=make('div','tt-cal-nav'),modes=make('div','tt-cal-modes');
    const previous=btn('›',()=>move(-1),'tt-cal-arrow','بازه قبل'),next=btn('‹',()=>move(1),'tt-cal-arrow','بازه بعد');
    const period=make('strong','tt-cal-period'),todayBtn=btn('امروز',()=>{selected=iso(new Date());draw();},'tt-cal-today');
    nav.append(todayBtn,previous,period,next);
    const refresh=btn('↻',async()=>{refresh.disabled=true;try{await ctx.refresh();}finally{refresh.disabled=false;}},'tt-cal-arrow','به‌روزرسانی تقویم');
    toolbar.append(nav,modes,refresh);
    const layout=make('div','tt-cal-layout'),main=make('section','tt-cal-main'),agenda=make('aside','tt-cal-agenda');
    layout.append(main,agenda);wrap.append(header,toolbar,layout);ctx.panel.append(wrap);
    let mode='month',selected=iso(new Date()),remote=[],projects=[],unavailable=false,loading=true;
    const f={scope:'',project:'',priority:'',status:''};
    const select=(label,items,key)=>{const n=make('select');n.setAttribute('aria-label',label);for(const [v,t] of items){let o=make('option','',t);o.value=v;n.append(o);}n.value=f[key];n.onchange=()=>{f[key]=n.value;if(key==='scope'&&f.scope==='personal')f.project='';if(key==='project'&&f.project)f.scope='project';drawFilters();draw();};return n;};
    function drawFilters(){
      const focus=filters.contains?.(d.activeElement)?d.activeElement.getAttribute('aria-label'):null;
      filters.replaceChildren(select('نوع وظیفه',[['','همه وظایف'],['personal','شخصی'],['project','پروژه‌ای']], 'scope'),
        select('پروژه',[['','همه پروژه‌ها'],...projects.map(p=>[String(p.id),p.title])],'project'),
        select('اولویت',[['','همه اولویت‌ها'],['urgent','فوری'],['high','بالا'],['important','متوسط'],['normal','پایین']],'priority'),
        select('وضعیت',[['','همه وضعیت‌ها'],['todo','در انتظار'],['doing','در حال انجام'],['done','تکمیل شده']],'status'));
      if(focus)Array.from(filters.querySelectorAll('select')).find(n=>n.getAttribute('aria-label')===focus)?.focus();
    }
    function modeButtons(){
      modes.replaceChildren();modes.setAttribute('role','group');modes.setAttribute('aria-label','نوع نمایش تقویم');
      for(const [key,label] of [['month','ماهانه'],['week','هفتگی'],['day','روزانه'],['list','فهرست']]){
        const b=btn(label,()=>{mode=key;draw();modes.querySelector('[data-mode="'+key+'"]')?.focus();},'tt-cal-mode');b.dataset.mode=key;b.setAttribute('aria-pressed',String(mode===key));modes.append(b);
      }
    }
    function all(){return filtered([...ctx.personal(),...remote],f);}
    function move(step){let day=parseDate(selected)||dateOnly(new Date());
      if(mode==='month'||mode==='list')day=monthShift(day,step);
      else day=offset(day,step*(mode==='week'?7:1));
      selected=iso(day);draw();
    }
    function status(t){return t.personal?(ctx.personalStatus?.(t)||ctx.statusNames[t.status]||'—'):(t.custom_status_name||ctx.statusNames[t.status]||'—');}
    // Personal tasks take the hue of their category, project tasks the hue of their project.
    function paint(node,t){node.dataset.kind=t.personal?'personal':'project';if(ctx.hue)node.style.setProperty('--h',ctx.hue(t));}
    function event(t,today){
      const ti=taskDate(t),b=btn('',()=>ctx.open(t),'tt-cal-event',t.title+'، '+status(t));
      b.dataset.tone=tone(t,today);b.dataset.done=String(t.status==='done');paint(b,t);
      const dot=make('span','tt-cal-dot'),text=make('span','tt-cal-event-title',t.title||'بدون عنوان');b.append(dot,text);return b;
    }
    function choose(day,focus=true){selected=day;draw();if(focus)main.querySelector('[data-day="'+day+'"] .tt-cal-day-select')?.focus();}
    function grid(days,map,today,month){
      const board=make('div','tt-cal-grid'+(mode==='week'?' tt-cal-week':''));
      for(const name of ['ش','ی','د','س','چ','پ','ج'])board.append(make('div','tt-cal-weekday',name));
      const p=parts(month);
      for(const day of days){
        const id=iso(day),dp=parts(day),items=map.get(id)||[],cell=make('div','tt-cal-cell');
        cell.dataset.day=id;cell.dataset.outside=String(dp.month!==p.month||dp.year!==p.year);cell.dataset.selected=String(id===selected);cell.dataset.today=String(id===today);cell.dataset.friday=String(day.getDay()===5);
        const dayBtn=btn(fa(dp.day),()=>choose(id),'tt-cal-day-select',fullFmt.format(day)+'، '+fa(items.length)+' وظیفه');
        dayBtn.setAttribute('aria-pressed',String(id===selected));dayBtn.dataset.today=String(id===today);
        dayBtn.onkeydown=ev=>{const step={ArrowLeft:1,ArrowRight:-1,ArrowUp:-7,ArrowDown:7}[ev.key];if(step!==undefined){ev.preventDefault();choose(iso(offset(day,step)));}};
        const head=make('div','tt-cal-day-head');head.append(dayBtn);
        if(items.length)head.append(make('span','tt-cal-day-count',fa(items.length)));
        cell.append(head);
        const chips=make('div','tt-cal-chips');const limit=mode==='week'?8:2;
        for(const t of items.slice(0,limit))chips.append(event(t,today));
        if(items.length>limit)chips.append(btn('+'+fa(items.length-limit)+' مورد',()=>{choose(id,false);agenda.scrollIntoView?.({block:'nearest'});agenda.querySelector('.tt-cal-agenda-row')?.focus();},'tt-cal-more','نمایش همه وظایف '+fullFmt.format(day)));
        cell.append(chips);cell.onclick=ev=>{if(!ev.target.closest('button'))choose(id,false);};
        board.append(cell);
      }
      return board;
    }
    function timeline(items,today){
      const list=make('div','tt-cal-timeline');
      if(!items.length){const empty=make('div','tt-cal-empty');empty.append(icon('calendar'),make('p','','برای این روز وظیفه‌ای ثبت نشده است.'),btn('ایجاد وظیفه',()=>ctx.create(selected),'tt-cal-empty-add'));list.append(empty);return list;}
      for(const t of items){
        const ti=taskDate(t),row=btn('',()=>ctx.open(t),'tt-cal-agenda-row',t.title+'، '+status(t));row.dataset.tone=tone(t,today);paint(row,t);
        const dateLabel=ti.time?fa(ti.time)+(ti.kind==='due'?' مهلت':ti.kind==='reminder'?' یادآوری':''):ti.kind==='due'?'مهلت روز':ti.date?'بدون ساعت':'بدون تاریخ';
        const time=make('span','tt-cal-time',dateLabel),dot=make('span','tt-cal-dot'),copy=make('span','tt-cal-copy');
        const text=make('strong','',t.title||'بدون عنوان'),meta=make('span','tt-cal-meta');
        meta.append(make('span','tt-cal-badge',t.personal?'شخصی':t.project?.title||'پروژه'),make('small','',status(t)));
        copy.append(text,meta);row.append(time,dot,copy);list.append(row);
      }
      return list;
    }
    function counts(items,today){
      const box=make('div','tt-cal-counts');
      for(const [count,label,color] of [[items.length,'کل وظایف','personal'],[items.filter(t=>priority(t)==='urgent'&&t.status!=='done').length,'فوری','urgent'],[items.filter(t=>taskDate(t).date===selected&&taskDate(t).kind==='due'&&t.status!=='done').length,selected===today?'موعد امروز':'موعد این روز','due']]){
        const stat=make('div','tt-cal-stat');stat.dataset.tone=color;stat.append(make('strong','',fa(count)),make('small','',label));box.append(stat);
      }
      return box;
    }
    function legend(){const box=make('div','tt-cal-legend');for(const [k,text] of [['personal','شخصی'],['project','پروژه'],['due','موعد رسیده'],['urgent','فوری']]){const n=make('span');n.dataset.tone=k;n.dataset.kind=k;n.append(make('i','tt-cal-dot'),make('span','',text));box.append(n);}return box;}
    function draw(){
      if(!ctx.active())return;
      const date=parseDate(selected)||dateOnly(new Date()),today=iso(new Date()),month=monthStart(date),items=all(),map=group(items),dayItems=map.get(selected)||[];
      const focusedDay=d.activeElement?.classList?.contains('tt-cal-day-select')?d.activeElement.closest('[data-day]')?.dataset.day:null;
      modeButtons();layout.dataset.mode=mode;agenda.hidden=mode==='day'||mode==='list';
      let week=weekStart(date);period.textContent=mode==='month'||mode==='list'?monthFmt.format(date):mode==='week'?fullFmt.format(week)+' – '+fullFmt.format(offset(week,6)):fullFmt.format(date);
      main.replaceChildren();
      if(loading)main.append(make('p','tt-cal-notice','در حال دریافت وظایف پروژه‌ها…'));
      else if(unavailable)main.append(make('p','tt-cal-notice','دریافت برخی پروژه‌ها ممکن نشد؛ وظایف موجود نمایش داده می‌شوند.'));
      if(mode==='month'||mode==='week')main.append(grid(mode==='month'?monthDays(date):Array.from({length:7},(_,i)=>offset(week,i)),map,today,month));
      if(mode==='day'){main.append(counts(dayItems,today),timeline(dayItems,today));}
      if(mode==='list'){
        const keys=[...map.keys()].filter(k=>k&&k>=iso(month)&&k<iso(nextMonth(month))).sort();
        for(const k of keys){const h=make('h3','tt-cal-list-heading',fullFmt.format(parseDate(k)));main.append(h,timeline(map.get(k),today));}
        if(!keys.length)main.append(make('p','tt-cal-notice','در این ماه وظیفه دارای تاریخ وجود ندارد.'));
        if(map.get('')?.length)main.append(make('h3','tt-cal-list-heading','وظایف بدون تاریخ'),timeline(map.get(''),today));
      }
      if(!agenda.hidden){agenda.replaceChildren(counts(dayItems,today),make('h3','tt-cal-agenda-title',fullFmt.format(date)),timeline(dayItems,today),legend());}
      else{agenda.replaceChildren();main.append(legend());}
      if(focusedDay)main.querySelector('[data-day="'+focusedDay+'"] .tt-cal-day-select')?.focus({preventScroll:true});
    }
    function update(index,failed=false){if(!ctx.active())return;remote=(index?.items||[]).filter(t=>!t.personal);projects=index?.projects||[];loading=false;unavailable=failed||Boolean(index?.unavailable?.length);if(f.project&&!projects.some(p=>String(p.id)===f.project))f.project='';drawFilters();draw();}
    function setLoading(){if(!ctx.active())return;loading=true;draw();}
    drawFilters();draw();
    return {update,setLoading,draw};
  }
  return {mount,iso,parseDate,parts,monthStart,nextMonth,monthShift,weekStart,monthDays,offset,taskDate,priority,tone,filtered,group};
});
