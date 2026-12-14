
var K='my-tasks-v2',PK='my-tasks-preview-v1',TK='my-tasks-token',EK='my-tasks-email',DK='my-tasks-dirty';
var META_ID='__viratasks_meta__';
var DEFAULT_CATEGORIES=['خانه','کار','شخصی'];
var categoryList=DEFAULT_CATEGORIES.slice();
var STAT=[{k:'todo',l:'لیست کارها'},{k:'doing',l:'در حال انجام'},{k:'done',l:'انجام شده'}];
var NEXT={todo:'doing',doing:'done',done:'todo'};
var PRI=['عادی','مهم','فوری'];
var reminderTimers={};var reminderPermissionAsked=false;var pushQueue=Promise.resolve();
function lget(k){try{return localStorage.getItem(k)}catch(e){return null}}
function lset(k,v){try{localStorage.setItem(k,v)}catch(e){}}
function ldel(k){try{localStorage.removeItem(k)}catch(e){}}
function norm(a){
  if(!Array.isArray(a))a=[];
  categoryList=DEFAULT_CATEGORIES.slice();
  var meta=a.filter(function(x){return x&&x._viratasksMeta===true})[0];
  if(meta&&Array.isArray(meta.categories)){
    categoryList=meta.categories.filter(function(n){return typeof n==='string'&&n.trim()});
    categoryList=categoryList.filter(function(n,i,arr){return arr.findIndex(function(x){return key(x)===key(n)})===i});
  }
  a=a.filter(function(t){return t&&t._viratasksMeta!==true});
  a.forEach(function(t){
    if(!t.status)t.status='todo';if(t.pri==null)t.pri=0;if(t.cat==null)t.cat='';if(!Array.isArray(t.steps))t.steps=[];if(t.reminderAt==null)t.reminderAt='';
    if(t.cat&&!categoryList.some(function(n){return key(n)===key(t.cat)}))categoryList.push(t.cat);
  });
  return a;
}
function packedTasks(){
  tasks.forEach(function(t){if(t.cat&&!categoryList.some(function(n){return key(n)===key(t.cat)}))categoryList.push(t.cat)});
  return tasks.concat([{_viratasksMeta:true,categories:categoryList.slice()}]);
}
var tasks=[];try{tasks=norm(JSON.parse(lget(K))||[])}catch(e){tasks=[]}
var token=lget(TK),email=lget(EK),dirty=lget(DK)==='1',timer=null,previewMode=false;
var filter='',focus='todo',openId=null,adding=false,newT='',newC='',newPri=0,newReminderAt='',newSteps=[];
var ERR={bad_login:'نام کاربری یا رمز اشتباه است',exists:'این نام کاربری قبلاً گرفته شده',closed:'ساخت حساب جدید بسته است',email:'نام کاربری باید ۳ تا ۶۴ حرف انگلیسی، عدد یا . _ - باشد',short:'رمز باید حداقل ۸ کاراکتر باشد',db:'اتصال به دیتابیس هاست برقرار نیست (config.php را چک کن)',server:'خطای سرور'};
function $(id){return document.getElementById(id)}
function setStatusTxt(t){$('st').textContent=t}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
function fa(n){return String(n).replace(/\d/g,function(d){return '۰۱۲۳۴۵۶۷۸۹'[d]})}
function hue(s){var h=0;for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))%360;return h}

/* ---------- sync ---------- */
function api(action,extra){
  var body=Object.assign({action:action,token:token},extra||{});
  return fetch('api.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    .then(function(r){return r.json().catch(function(){return {}}).then(function(j){return {ok:r.ok,status:r.status,j:j}})});
}
function save(){
  if(previewMode){lset(PK,JSON.stringify(packedTasks()));setStatusTxt('پیش‌نمایش — ذخیره روی همین مرورگر ✓');return}
  lset(K,JSON.stringify(packedTasks()));dirty=true;lset(DK,'1');
  setStatusTxt('در حال ذخیره…');clearTimeout(timer);timer=setTimeout(push,600);
}
function push(){
  if(previewMode||!token)return Promise.resolve();
  var snap=JSON.stringify(packedTasks());
  var operation=function(){
    return api('save',{data:JSON.parse(snap)}).then(function(r){
      if(r.status===401){logout(true);return}
      if(r.ok){if(JSON.stringify(packedTasks())===snap){dirty=false;ldel(DK)}setStatusTxt('ذخیره شد ✓')}
      else setStatusTxt('خطا در ذخیره')
    }).catch(function(){setStatusTxt('آفلاین — بعداً ارسال می‌شود')});
  };
  pushQueue=pushQueue.then(operation,operation);
  return pushQueue;
}
function pull(){
  if(previewMode||!token)return;
  if(dirty){push();return}
  api('load').then(function(r){
    if(r.status===401){logout(true);return}
    if(!r.ok)return;
    var d=r.j.data;
    if(Array.isArray(d)){
      var beforeCats=JSON.stringify(categoryList);
      d=norm(d);
      var changed=JSON.stringify(d)!==JSON.stringify(tasks)||JSON.stringify(categoryList)!==beforeCats;
      if(!dirty&&changed){
        var a=document.activeElement;
        if(a&&a.tagName==='INPUT'&&a.value)return;
        tasks=d;lset(K,JSON.stringify(packedTasks()));render();
      }
    }
    setStatusTxt('همگام ✓');
  }).catch(function(){setStatusTxt('آفلاین')});
}

/* ---------- ui ---------- */
function el(tag,attrs,kids){
  var e=document.createElement(tag);
  for(var k in(attrs||{})){
    if(k==='text')e.textContent=attrs[k];
    else if(k.slice(0,2)==='on')e.addEventListener(k.slice(2),attrs[k]);
    else e.setAttribute(k,attrs[k]);
  }
  (kids||[]).forEach(function(c){e.appendChild(c)});
  return e;
}
function cats(){
  var counts={};
  tasks.forEach(function(t){if(t.cat){counts[key(t.cat)]=(counts[key(t.cat)]||0)+1}});
  var names=categoryList.slice();
  tasks.forEach(function(t){if(t.cat&&!names.some(function(n){return key(n)===key(t.cat)}))names.push(t.cat)});
  return names.map(function(n){return {name:n,n:counts[key(n)]||0}}).sort(function(a,b){
    var ai=DEFAULT_CATEGORIES.findIndex(function(n){return key(n)===key(a.name)});
    var bi=DEFAULT_CATEGORIES.findIndex(function(n){return key(n)===key(b.name)});
    if(ai>=0||bi>=0)return ai<0?1:bi<0?-1:ai-bi;
    return b.n-a.n||a.name.localeCompare(b.name,'fa');
  });
}
function addCategory(name){
  var v=canonCat(name);if(!v)return '';
  if(!categoryList.some(function(n){return key(n)===key(v)})){categoryList.push(v);save();}
  return categoryList.filter(function(n){return key(n)===key(v)})[0]||v;
}
function setStatus(t,s){t.status=s;save();render()}
function autoStatus(t){
  var n=t.steps.length,d=t.steps.filter(function(x){return x.done}).length;
  if(!n)return;
  if(d===n)t.status='done';
  else if(t.status==='done')t.status='doing';
  else if(d>0&&t.status==='todo')t.status='doing';
}
function seg(items,cur,fn){
  var s=el('div',{class:'seg'});
  items.forEach(function(it){
    var b=el('button',{type:'button',class:cur===it.k?'on':'',text:it.l,onclick:function(){
      Array.prototype.forEach.call(s.children,function(x){x.classList.remove('on')});
      b.classList.add('on');
      fn(it.k);
    }});
    s.appendChild(b);
  });
  return s;
}
function stepRow(t,s,del){
  var id='c'+(del?'s':'f')+s.id;
  var cb=el('input',{type:'checkbox',id:id,onchange:function(){s.done=cb.checked;autoStatus(t);save();render()}});
  cb.checked=s.done;
  var kids=[cb,el('label',{for:id,text:s.text})];
  if(del)kids.push(el('button',{class:'del',title:'حذف مرحله','aria-label':'حذف مرحله',text:'✕',onclick:function(){
    t.steps=t.steps.filter(function(x){return x.id!==s.id});autoStatus(t);save();render()
  }}));
  return el('div',{class:'step'+(s.done?' done':'')},kids);
}
function key(s){return s.replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,'').toLowerCase()}
function canonCat(s){
  var v=s.replace(/\s+/g,' ').trim();if(!v)return '';
  var ex=cats().filter(function(c){return key(c.name)===key(v)})[0];
  return ex?ex.name:v;
}
function removeCategory(name){
  if(!categoryList.some(function(n){return key(n)===key(name)}))return;
  if(!confirm('دسته‌بندی «'+name+'» حذف شود؟ کارهای قبلی بدون دسته‌بندی باقی می‌مانند.'))return;
  categoryList=categoryList.filter(function(n){return key(n)!==key(name)});
  tasks.forEach(function(t){if(key(t.cat||'')===key(name))t.cat=''});
  if(key(newC||'')===key(name))newC='';
  if(key(filter||'')===key(name))filter='';
  save();render();
  if(!previewMode){clearTimeout(timer);push()}
}
function catPicker(cur,onPick){
  var wrap=el('div',{class:'cat cat-picker'}),head=el('button',{type:'button',class:'cat-trigger',text:cur||'انتخاب دسته‌بندی', 'aria-expanded':'false'});
  var menu=el('div',{class:'cat-menu',hidden:true});
  var inp=el('input',{type:'text',placeholder:'اسم دسته‌بندی جدید','aria-label':'اسم دسته‌بندی جدید'});
  var addingNew=false;
  function closeMenu(){menu.hidden=true;head.setAttribute('aria-expanded','false');}
  function choose(name){cur=name;head.textContent=name||'بدون دسته‌بندی';closeMenu();onPick(name);}
  function drawMenu(){
    menu.innerHTML='';
    var none=el('button',{type:'button',class:'cat-option'+(!cur?' selected':''),text:'بدون دسته‌بندی',onclick:function(){choose('')}});
    menu.appendChild(none);
    cats().forEach(function(c){
      var row=el('div',{class:'cat-option-row'});
      row.appendChild(el('button',{type:'button',class:'cat-option'+(key(cur||'')===key(c.name)?' selected':''),text:c.name,onclick:function(){choose(c.name)}}));
      row.appendChild(el('button',{type:'button',class:'cat-option-remove',text:'×',title:'حذف دسته‌بندی '+c.name,'aria-label':'حذف دسته‌بندی '+c.name,onclick:function(e){if(e){e.preventDefault();e.stopPropagation()}removeCategory(c.name)}}));
      menu.appendChild(row);
    });
    var addRow=el('div',{class:'cat-new-row'});
    var newBtn=el('button',{type:'button',class:'cat-new-btn',text:'＋ دسته‌بندی جدید',onclick:function(){addingNew=true;inp.hidden=false;inp.focus()}});
    addRow.appendChild(newBtn);menu.appendChild(addRow);
    inp.hidden=!addingNew;menu.appendChild(inp);
  }
  function commitNew(){
    if(!addingNew)return;
    var v=addCategory(inp.value);if(!v)return;
    addingNew=false;inp.value='';choose(v);
  }
  head.addEventListener('pointerdown',function(e){e.preventDefault()});
  menu.addEventListener('pointerdown',function(e){if(e.target.closest('button'))e.preventDefault()});
  head.addEventListener('click',function(){var willOpen=menu.hidden;drawMenu();menu.hidden=!willOpen;head.setAttribute('aria-expanded',willOpen?'true':'false')});
  inp.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();commitNew()}if(e.key==='Escape'){addingNew=false;inp.value='';inp.hidden=true}});
  inp.addEventListener('change',commitNew);
  wrap.appendChild(head);wrap.appendChild(menu);return wrap;
}
function localISO(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function parseLocalDate(s){var a=(s||'').split('-').map(Number);return a.length===3?new Date(a[0],a[1]-1,a[2]):new Date()}
function jalaliParts(d){var a=new Intl.DateTimeFormat('fa-IR-u-ca-persian',{year:'numeric',month:'numeric',day:'numeric'}).formatToParts(d),o={};a.forEach(function(x){if(x.type==='year'||x.type==='month'||x.type==='day'){var v=x.value.replace(/[۰-۹]/g,function(c){return '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)});o[x.type]=parseInt(v.replace(/[^0-9]/g,''),10)}});return o}
function jalaliMonthStart(d){var x=new Date(d.getFullYear(),d.getMonth(),d.getDate()),p=jalaliParts(x);for(var i=0;i<32;i++){var q=new Date(x.getFullYear(),x.getMonth(),x.getDate()-1),r=jalaliParts(q);if(r.month!==p.month||r.year!==p.year)break;x=q}return x}
function reminderControl(value,onChange){
  var wrap=el('div',{class:'reminder'}),selectedDate=value?value.slice(0,10):'',selectedTime=value?value.slice(11,16):'09:00',opened=false,calendarOpen=false,monthBase=selectedDate?parseLocalDate(selectedDate):new Date();
  var hm=selectedTime.split(':').map(Number),hour=isNaN(hm[0])?9:hm[0],minute=isNaN(hm[1])?0:hm[1];
  var bell=el('button',{type:'button',class:'bell-toggle'+(value?' active':''),'aria-label':'تنظیم یادآوری','aria-expanded':'false'});
  bell.innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>';
  var pop=el('div',{class:'reminder-pop'});pop.hidden=true;
  var quick=el('div',{class:'reminder-quick'});
  var dateLabel=el('div',{class:'reminder-status',text:selectedDate?jalaliLabel(selectedDate):'تاریخ انتخاب نشده'});
  var calendarBtn=el('button',{type:'button',class:'calendar-open',text:'انتخاب تاریخ از تقویم'});
  var calIcon=document.createElement('span');calIcon.textContent='▦';calendarBtn.prepend(calIcon);
  var clockBox=el('div',{class:'clock-box'}),wheels=el('div',{class:'time-wheels'}),hourWheel=el('div',{class:'wheel-col','aria-label':'انتخاب ساعت',role:'listbox'}),minuteWheel=el('div',{class:'wheel-col','aria-label':'انتخاب دقیقه',role:'listbox'});
  function makeWheel(node,count,get,set){
    node.appendChild(el('div',{class:'wheel-spacer'}));
    for(var i=0;i<count;i++){var item=el('div',{class:'wheel-item',text:fa(String(i).padStart(2,'0')),'data-value':String(i),role:'option','aria-selected':'false'});node.appendChild(item)}
    node.appendChild(el('div',{class:'wheel-spacer'}));
    function mark(){var idx=Math.max(0,Math.min(count-1,Math.round(node.scrollTop/40))),val=idx;set(val);Array.prototype.forEach.call(node.querySelectorAll('.wheel-item'),function(x,j){x.classList.toggle('selected',j===idx);x.setAttribute('aria-selected',j===idx?'true':'false')});update();}
    node.addEventListener('scroll',function(){if(node._wheelFrame)return;node._wheelFrame=requestAnimationFrame(function(){node._wheelFrame=0;mark()})},{passive:true});
    node._setValue=function(v){node.scrollTop=Math.max(0,Math.min(count-1,v))*40;Array.prototype.forEach.call(node.querySelectorAll('.wheel-item'),function(x,j){x.classList.toggle('selected',j===v);x.setAttribute('aria-selected',j===v?'true':'false')})};
    node._setValue(get());
  }
  function update(){var v=selectedDate?(selectedDate+'T'+String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0')):'';onChange(v);bell.classList.toggle('active',!!v);dateLabel.textContent=selectedDate?jalaliLabel(selectedDate):'تاریخ انتخاب نشده';Array.prototype.forEach.call(quick.children,function(b){b.classList.toggle('on',b.dataset.date===selectedDate)});}
  function chooseQuick(days){var d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+days);selectedDate=localISO(d);update();}
  [['امروز',0],['فردا',1]].forEach(function(q){var b=el('button',{type:'button',text:q[0]});var qd=new Date();qd.setHours(12,0,0,0);qd.setDate(qd.getDate()+q[1]);b.dataset.date=localISO(qd);b.addEventListener('click',function(){chooseQuick(q[1])});quick.appendChild(b)});
  function renderCalendar(){
    var old=pop.querySelector('.calendar');if(old)old.remove();if(!calendarOpen)return;
    var first=jalaliMonthStart(monthBase),parts=jalaliParts(first),monthName=new Intl.DateTimeFormat('fa-IR-u-ca-persian',{month:'long',year:'numeric'}).format(first),cal=el('div',{class:'calendar'});
    var prev=el('button',{type:'button',text:'‹','aria-label':'ماه قبل'}),next=el('button',{type:'button',text:'›','aria-label':'ماه بعد'});
    prev.addEventListener('click',function(){monthBase=new Date(first.getFullYear(),first.getMonth(),first.getDate()-1);renderCalendar()});
    next.addEventListener('click',function(){monthBase=new Date(first.getFullYear(),first.getMonth(),first.getDate()+35);renderCalendar()});
    cal.appendChild(el('div',{class:'cal-head'},[prev,el('strong',{text:monthName}),next]));
    var grid=el('div',{class:'cal-grid'});['ش','ی','د','س','چ','پ','ج'].forEach(function(x){grid.appendChild(el('span',{text:x}))});
    var offset=(first.getDay()+1)%7;for(var z=0;z<offset;z++)grid.appendChild(el('span',{text:''}));
    for(var day=0;day<32;day++){var d=new Date(first.getFullYear(),first.getMonth(),first.getDate()+day),pp=jalaliParts(d);if(pp.month!==parts.month||pp.year!==parts.year)break;var iso=localISO(d),holiday=isIranHoliday(pp,d),classes=(iso===selectedDate?'selected ':'')+(iso===localISO(new Date())?'today ':'')+(holiday?'holiday ':'')+(d.getDay()===5?'friday':'');var b=el('button',{type:'button',text:fa(pp.day),class:classes,'aria-label':jalaliLabel(iso)+(holiday?'، تعطیل رسمی':'')});b.addEventListener('click',function(v){return function(){selectedDate=v;calendarOpen=false;calendarBtn.classList.remove('on');renderCalendar();update()}}(iso));grid.appendChild(b)}
    cal.appendChild(grid);cal.appendChild(el('div',{class:'cal-legend'},[el('span',{},[el('i',{}),document.createTextNode('تعطیل رسمی / جمعه')])]));pop.appendChild(cal);
  }
  calendarBtn.addEventListener('click',function(){calendarOpen=!calendarOpen;calendarBtn.classList.toggle('on',calendarOpen);if(calendarOpen)monthBase=selectedDate?parseLocalDate(selectedDate):new Date();renderCalendar()});
  wheels.appendChild(hourWheel);wheels.appendChild(el('span',{class:'wheel-sep',text:':'}));wheels.appendChild(minuteWheel);
  clockBox.appendChild(el('div',{class:'clock-title',text:'انتخاب ساعت'}));clockBox.appendChild(wheels);clockBox.appendChild(el('div',{class:'wheel-labels'},[el('span',{text:'ساعت'}),el('span',{text:'دقیقه'})]));
  makeWheel(hourWheel,24,function(){return hour},function(v){hour=v});makeWheel(minuteWheel,60,function(){return minute},function(v){minute=v});
  var foot=el('div',{class:'reminder-foot'},[dateLabel,el('button',{type:'button',class:'reminder-clear',text:'حذف یادآوری',onclick:function(){selectedDate='';calendarOpen=false;pop.hidden=true;bell.setAttribute('aria-expanded','false');update()}})]);
  pop.appendChild(quick);pop.appendChild(calendarBtn);pop.appendChild(clockBox);pop.appendChild(foot);
  var permission=el('button',{type:'button',class:'reminder-permission',text:'فعال‌سازی اعلان گوشی (اختیاری)',onclick:function(){enableNotifications().then(function(ok){permission.textContent=ok?'اعلان گوشی فعال شد':'اعلان گوشی در دسترس نیست'})}});pop.appendChild(permission);
  bell.addEventListener('click',function(){if(document.activeElement&&/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName))document.activeElement.blur();opened=!opened;pop.hidden=!opened;bell.setAttribute('aria-expanded',opened?'true':'false');if(opened)requestAnimationFrame(function(){hourWheel._setValue(hour);minuteWheel._setValue(minute)})});
  wrap.appendChild(bell);wrap.appendChild(pop);update();return wrap;
}
function jalaliLabel(iso){return parseLocalDate(iso).toLocaleDateString('fa-IR-u-ca-persian',{weekday:'long',day:'numeric',month:'long'})}
function isIranHoliday(p,d){var fixed={1:[1,2,3,4],2:[],3:[12,13,14,15],4:[],5:[],6:[],7:[],8:[],9:[],10:[],11:[22],12:[29]};var year=p.year;var solar=!!(fixed[p.month]&&fixed[p.month].indexOf(p.day)>=0);var lunar1405={'1405-01-01':1,'1405-01-02':1,'1405-03-06':1,'1405-03-14':1,'1405-03-25':1,'1405-04-03':1,'1405-04-04':1,'1405-05-13':1,'1405-05-21':1,'1405-05-22':1,'1405-06-08':1,'1405-08-22':1,'1405-10-02':1,'1405-11-09':1,'1405-11-19':1,'1405-11-20':1,'1405-12-09':1,'1405-12-19':1,'1405-12-20':1};var key=year+'-'+String(p.month).padStart(2,'0')+'-'+String(p.day).padStart(2,'0');return solar||!!lunar1405[key]||d.getDay()===5;}

function panel(t){
  var p=el('div',{class:'panel'});
  var ti=el('input',{type:'text',class:'task-title-input','aria-label':'عنوان',placeholder:'عنوان کار را وارد کنید',value:t.title});
  ti.addEventListener('change',function(){var v=ti.value.trim();if(v){t.title=v;save();render()}else ti.value=t.title});
  p.appendChild(ti);
  p.appendChild(seg(STAT.map(function(s){return {k:s.k,l:s.l}}),t.status,function(k){t.status=k;save()}));
  p.appendChild(seg(PRI.map(function(l,i){return {k:i,l:l}}),t.pri,function(k){t.pri=k;save()}));
  p.appendChild(catPicker(t.cat,function(v){t.cat=v;save()}));
  p.appendChild(reminderControl(t.reminderAt||'',function(v){t.reminderAt=v;save();scheduleReminder(t)}));
  t.steps.forEach(function(s){p.appendChild(stepRow(t,s,true))});
  var inp=el('input',{type:'text',placeholder:'مرحله جدید…','aria-label':'مرحله جدید'});
  function addStep(){
    var v=inp.value.trim();if(!v)return;
    t.steps.push({id:uid(),text:v,done:false});
    if(t.status==='done')t.status='doing';
    save();render();
    var a=document.querySelector('.addstep input');if(a)a.focus();
  }
  inp.addEventListener('keydown',function(e){if(e.key==='Enter')addStep()});
  p.appendChild(el('div',{class:'row addstep'},[inp,el('button',{class:'add',text:'افزودن',onclick:addStep})]));
  p.appendChild(el('button',{type:'button',class:'rm',text:'حذف این کار',onclick:function(e){
    if(e){e.preventDefault();e.stopPropagation()}
    deleteTask(t);
  }}));
  return p;
}
function newForm(){
  var f=el('div',{class:'panel'});
  var ti=el('input',{type:'text',class:'task-title-input',placeholder:'کار جدید…','aria-label':'عنوان کار',value:newT});
  ti.addEventListener('input',function(){newT=ti.value});
  ti.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();create()}});
  f.appendChild(ti);

  f.appendChild(catPicker(newC,function(v){newC=v}));

  var priorityPicker=seg(PRI.map(function(l,i){return {k:i,l:l}}),newPri,function(k){newPri=k;});
  f.appendChild(priorityPicker);

  var stepsTitle=el('div',{class:'section-head',style:'margin:2px 0 -6px'},[
    el('strong',{text:'مراحل کار'}),
    el('span',{text:'اختیاری'})
  ]);
  var stepsList=el('div',{class:'steps'});
  function drawNewSteps(){
    stepsList.innerHTML='';
    newSteps.forEach(function(s,i){
      var cb=el('input',{type:'checkbox',checked:s.done,'aria-label':'انجام مرحله'});
      cb.checked=!!s.done;
      cb.addEventListener('change',function(){s.done=cb.checked});
      var remove=el('button',{type:'button',class:'del',text:'✕','aria-label':'حذف مرحله',onclick:function(){
        newSteps.splice(i,1);drawNewSteps();
      }});
      stepsList.appendChild(el('div',{class:'step'+(s.done?' done':'')},[
        cb,el('label',{text:s.text}),remove
      ]));
    });
  }
  drawNewSteps();
  var stepInput=el('input',{type:'text',placeholder:'مرحله جدید…','aria-label':'مرحله جدید'});
  function addNewStep(){
    var value=stepInput.value.trim();
    if(!value)return;
    newSteps.push({id:uid(),text:value,done:false});
    stepInput.value='';
    drawNewSteps();
    stepInput.focus({preventScroll:true});
  }
  stepInput.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();addNewStep()}});
  f.appendChild(stepsTitle);
  f.appendChild(stepsList);
  f.appendChild(el('div',{class:'row addstep'},[
    stepInput,
    el('button',{type:'button',class:'add',text:'افزودن',onclick:addNewStep})
  ]));

  f.appendChild(reminderControl(newReminderAt,function(v){newReminderAt=v}));
  setTimeout(function(){
    ti.focus({preventScroll:true});
    setTimeout(function(){ti.scrollIntoView({block:'nearest',behavior:'smooth'});},180);
  },80);
  return f;
}
function create(){
  var v=newT.trim();if(!v)return;
  var c=newC.trim();
  if(c)c=addCategory(c);
  var t={id:uid(),title:v,cat:c,pri:newPri,status:'todo',steps:newSteps.map(function(s){return {id:s.id||uid(),text:s.text,done:!!s.done}}),reminderAt:newReminderAt||''};
  tasks.unshift(t);
  newT='';newPri=0;newReminderAt='';newSteps=[];adding=false;openId=null;
  if(t.reminderAt)scheduleReminder(t);
  if(filter&&c!==filter)filter='';
  if(focus&&focus!=='todo')focus='';
  save();render();
}
function closeSheet(){openId=null;adding=false;newT='';newC='';newPri=0;newReminderAt='';newSteps=[];render()}
function syncSheetViewport(){
  var vv=window.visualViewport;
  var h=vv?vv.height:window.innerHeight;
  var top=vv?vv.offsetTop:0;
  document.documentElement.style.setProperty('--vvh',Math.max(180,h)+'px');
  document.documentElement.style.setProperty('--vv-top',Math.max(0,top)+'px');
  var keyboardOpen=!!(vv&&window.innerHeight-vv.height>120&&window.innerWidth<900);
  document.documentElement.classList.toggle('keyboard-open',keyboardOpen);
}
syncSheetViewport();
if(window.visualViewport){
  window.visualViewport.addEventListener('resize',syncSheetViewport);
  window.visualViewport.addEventListener('scroll',syncSheetViewport);
}
window.addEventListener('resize',syncSheetViewport);

function renderSheet(){
  var sh=$('sheet'),prev=sh.querySelector('.sbody'),top=prev?prev.scrollTop:0;
  var t=null;
  if(openId){t=tasks.filter(function(x){return x.id===openId})[0]||null;if(!t)openId=null}
  sh.innerHTML='';
  if(!t&&!adding){sh.hidden=true;document.body.style.overflow='';return}
  sh.hidden=false;document.body.style.overflow='hidden';
  var body=el('div',{class:'sbody'},[t?panel(t):newForm()]);
  var footer=el('div',{class:'sheet-actions'},[
    el('button',{type:'button',class:'primary',text:t?'ذخیره':'اضافه کن',onclick:function(){
      if(t){save();clearTimeout(timer);push();openId=null;adding=false;render()}
      else create();
    }}),
    el('button',{type:'button',class:'secondary',text:'بستن',onclick:closeSheet})
  ]);
  sh.appendChild(el('div',{class:'sheet',role:'dialog','aria-modal':'true','aria-label':t?'ویرایش کار':'کار جدید'},[
    el('button',{type:'button',class:'close',text:t?'بستن':'×','aria-label':'بستن',title:'بستن',onclick:closeSheet}),body,footer
  ]));
  body.scrollTop=top;
}
function deleteTask(t){
  if(!confirm('این کار حذف بشه؟'))return;
  var before=tasks.length;
  tasks=tasks.filter(function(x){return String(x.id)!==String(t.id)});
  if(tasks.length===before)return;
  clearReminder(t.id);
  openId=null;adding=false;save();render();
  if(!previewMode){clearTimeout(timer);push()}
}
function card(t){
  var d=t.steps.filter(function(s){return s.done}).length;
  var box=el('div',{class:'card p'+t.pri+(t.status==='done'?' isdone':'')+(t.reminderAt?' has-reminder':'')});
  if(t.reminderAt){var mark=el('span',{class:'reminder-mark','aria-label':'یادآوری تنظیم شده',title:'یادآوری تنظیم شده'});mark.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>';box.appendChild(mark);}
  var top=el('div',{class:'ctop'});
  var hasTitle=!!(t.title&&t.title.trim());
  top.appendChild(el('button',{type:'button',class:'ttl',text:hasTitle?t.title:'کار بدون عنوان',title:'باز کردن و ویرایش کار',onclick:function(){openId=t.id;render()}}));
  if(!hasTitle){
    top.appendChild(el('button',{type:'button',class:'del',text:'×','aria-label':'حذف کار بدون عنوان',title:'حذف این کار',onclick:function(e){
      if(e){e.preventDefault();e.stopPropagation()}
      deleteTask(t);
    }}));
  }
  box.appendChild(top);
  var meta=el('div',{class:'meta'});
  if(t.cat)meta.appendChild(el('span',{class:'tag'},[el('i',{style:'background:hsl('+hue(t.cat)+',60%,48%)'}),document.createTextNode(t.cat)]));
  if(t.steps.length)meta.appendChild(el('span',{text:fa(d)+'/'+fa(t.steps.length)}));
  if(meta.childNodes.length)box.appendChild(meta);
  return box;
}
function clearReminder(id){if(reminderTimers[id]){clearTimeout(reminderTimers[id]);delete reminderTimers[id]}}
function enableNotifications(){
  if(!('Notification' in window))return Promise.resolve(false);
  if(Notification.permission==='granted')return Promise.resolve(true);
  if(Notification.permission==='denied')return Promise.resolve(false);
  return Notification.requestPermission().then(function(p){return p==='granted'}).catch(function(){return false});
}
function scheduleReminder(t){
  clearReminder(t.id);
  if(!t.reminderAt||t.status==='done')return;
  var when=new Date(t.reminderAt).getTime(),delay=when-Date.now();
  if(!isFinite(when))return;
  reminderTimers[t.id]=setTimeout(function(){
    delete reminderTimers[t.id];
    if(!t.reminderAt||t.status==='done')return;
    if(new Date(t.reminderAt).getTime()>Date.now()+1000){scheduleReminder(t);return;}
    var title='یادآوری کار';var body=t.title;
    if('Notification' in window&&Notification.permission==='granted'){
      if(navigator.serviceWorker&&navigator.serviceWorker.controller){navigator.serviceWorker.ready.then(function(reg){reg.showNotification(title,{body:body,icon:'icons/icon-192.png',tag:'task-'+t.id,renotify:false})}).catch(function(){try{new Notification(title,{body:body})}catch(e){}})}
      else{try{new Notification(title,{body:body})}catch(e){}}
    }
    t.reminderAt='';save();render();
  },Math.max(0,Math.min(delay,2147480000)));
}


function render(){
  var cs=cats();
  if(filter&&!cs.some(function(c){return c.name===filter}))filter='';
  
  var ch=$('chips');ch.innerHTML='';
  var chip=function(name,n){
    var pick=el('button',{class:filter===name?'on':'','aria-pressed':filter===name?'true':'false'},[
      document.createTextNode(name||'همه'),el('b',{text:fa(n)})
    ]);
    pick.addEventListener('click',function(){filter=name;render()});
    ch.appendChild(pick);
  };
  chip('',tasks.length);cs.forEach(function(c){chip(c.name,c.n)});
  function inView(t,k){return t.status===k&&(!filter||t.cat===filter)}
  var tabs=$('tabs');tabs.innerHTML='';
  STAT.forEach(function(s){
    var n=tasks.filter(function(t){return inView(t,s.k)}).length;
    var on=focus===s.k;
    tabs.appendChild(el('button',{class:'tab s-'+s.k+(on?' on':''),'aria-pressed':on?'true':'false',onclick:function(){focus=s.k;render()}},[
      el('span',{class:'lb'},[el('i',{class:'si '+s.k}),el('span',{text:s.l})]),
      el('b',{text:fa(n)})
    ]));
  });
  var board=$('board');board.innerHTML='';board.className='board';
  var selected=STAT.filter(function(s){return s.k===focus})[0]||STAT[0];
  var list=tasks.filter(function(t){return inView(t,selected.k)});
  list=list.map(function(t,i){return {t:t,i:i}}).sort(function(a,b){return (b.t.pri-a.t.pri)||(a.i-b.i)}).map(function(x){return x.t});
  var col=el('div',{class:'col'});
  if(!list.length){
    var empty=selected.k==='todo'?'هنوز کاری در این بخش نیست. یک کار جدید اضافه کنید.':selected.k==='doing'?'فعلاً کاری در حال انجام نیست.':'هنوز کاری تکمیل نشده است.';
    col.appendChild(el('p',{class:'none',text:empty}));
  }else list.forEach(function(t){col.appendChild(card(t))});
  board.appendChild(col);
  renderSheet();
  tasks.forEach(scheduleReminder);
}

/* ---------- auth ---------- */
function show(app){$('app').hidden=!app;$('auth').hidden=app;$('fab').hidden=!app}
function enter(){show(true);$('who').textContent=previewMode?'پیش‌نمایش':(email||'');render();setStatusTxt(previewMode?'پیش‌نمایش — اطلاعات آزمایشی':'');if(!previewMode)pull()}
function enterPreview(){
  previewMode=true;token=null;email='پیش‌نمایش';dirty=false;
  try{tasks=norm(JSON.parse(lget(PK))||[])}catch(e){tasks=[]}
  if(!tasks.length){
    tasks=[
      {id:uid(),title:'برنامه‌ریزی کارهای هفته',cat:'شخصی',pri:1,status:'todo',steps:[{id:uid(),text:'مرور برنامه‌ها',done:false},{id:uid(),text:'اولویت‌بندی کارها',done:false}]},
      {id:uid(),title:'آماده‌کردن گزارش پروژه',cat:'کار',pri:2,status:'doing',steps:[{id:uid(),text:'جمع‌آوری اطلاعات',done:true},{id:uid(),text:'تکمیل گزارش',done:false}]},
      {id:uid(),title:'پیگیری ایمیل‌ها',cat:'کار',pri:0,status:'todo',steps:[]},
      {id:uid(),title:'خرید وسایل موردنیاز',cat:'شخصی',pri:0,status:'done',steps:[{id:uid(),text:'تهیه فهرست خرید',done:true},{id:uid(),text:'انجام خرید',done:true}]},
      {id:uid(),title:'مطالعه و یادگیری',cat:'یادگیری',pri:1,status:'doing',steps:[{id:uid(),text:'انتخاب موضوع',done:true},{id:uid(),text:'مطالعه فصل اول',done:false}]},
      {id:uid(),title:'مرتب‌سازی فایل‌ها',cat:'شخصی',pri:0,status:'done',steps:[]}
    ];lset(PK,JSON.stringify(packedTasks()));
  }
  filter='';focus='todo';openId=null;adding=false;show(true);$('who').textContent='پیش‌نمایش';render();setStatusTxt('پیش‌نمایش — تغییرات فقط در همین مرورگر ذخیره می‌شوند');
}
function msg(t){$('msg').textContent=t}
function authGo(mode){
  var e=$('em').value.trim(),p=$('pw').value;
  if(!e||!p){msg('نام کاربری و رمز را وارد کن');return}
  msg('…');token=null;
  api(mode,{email:e,password:p}).then(function(r){
    if(r.ok&&r.j.token){
      token=r.j.token;email=e.toLowerCase();lset(TK,token);lset(EK,email);$('pw').value='';msg('');enter();
    }else msg(ERR[r.j.error]||'خطا، دوباره امتحان کن');
  }).catch(function(){msg('اتصال به سرور برقرار نشد')});
}
function logout(forced){
  if(previewMode){previewMode=false;email=null;tasks=[];openId=null;adding=false;filter='';focus='todo';$('sheet').hidden=true;document.body.style.overflow='';show(false);msg('');return}
  if(!forced&&dirty&&!confirm('تغییرات ارسال‌نشده‌ای هست و با خروج از بین می‌رود. خارج شوم؟'))return;
  if(token&&!forced)api('logout').catch(function(){});
  token=null;email=null;tasks=[];dirty=false;openId=null;adding=false;filter='';focus='todo';
  ldel(TK);ldel(EK);ldel(DK);ldel(K);
  $('sheet').hidden=true;document.body.style.overflow='';
  show(false);
}

$('bLogin').addEventListener('click',function(){authGo('login')});
$('bReg').addEventListener('click',function(){authGo('register')});
$('bPreview').addEventListener('click',enterPreview);
$('pw').addEventListener('keydown',function(e){if(e.key==='Enter')authGo('login')});
$('bOut').addEventListener('click',function(){logout(false)});
$('fab').addEventListener('click',function(){adding=true;openId=null;newSteps=[];newT='';newPri=0;newReminderAt='';if(filter)newC=filter;else newC='';renderSheet()});
$('sheet').addEventListener('click',function(e){if(e.target===$('sheet'))closeSheet()});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&(openId||adding))closeSheet()});
document.addEventListener('visibilitychange',function(){if(!document.hidden){tasks.forEach(scheduleReminder);pull()}});
window.addEventListener('online',pull);

if(token)enter();else show(false);
if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('sw.js').catch(function(){})})}
