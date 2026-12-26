var K='my-tasks-v2',PK='my-tasks-preview-v1',TK='my-tasks-token',EK='my-tasks-email',DK='my-tasks-dirty';
var META_ID='__viratasks_meta__';
var DEFAULT_CATEGORIES=['خانه','کار','شخصی'];
var categoryList=DEFAULT_CATEGORIES.slice();
var STAT=[{k:'todo',l:'لیست کارها'},{k:'doing',l:'در حال انجام'},{k:'done',l:'انجام شده'}];
var NEXT={todo:'doing',doing:'done',done:'todo'};
var reminderTimers={};var reminderPermissionAsked=false;var pushQueue=Promise.resolve();var reminderPushSession=null;
function lget(k){try{return localStorage.getItem(k)}catch(e){return null}}
function lset(k,v){try{localStorage.setItem(k,v);return true}catch(e){return false}}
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
  tasks.forEach(function(t){
    TusTaskSchedule.stampUtc(t);
  });
  tasks.forEach(function(t){if(t.cat&&!categoryList.some(function(n){return key(n)===key(t.cat)}))categoryList.push(t.cat)});
  return tasks.concat([{_viratasksMeta:true,categories:categoryList.slice()}]);
}
var tasks=[];try{tasks=norm(JSON.parse(lget(K))||[])}catch(e){tasks=[]}
var token=lget(TK),email=lget(EK),dirty=lget(DK)==='1',timer=null,previewMode=false;
var BK='my-tasks-sync-state:',syncBase=null,editSeq=0,conflictBlocked=false,retryWhenVisible=false;
var saveError=null,saveRetryTimer=null,saveRetries=0,storedLocally=true;
function syncKey(){return BK+encodeURIComponent(email||'')}
function restoreSync(){try{
  var storedState=JSON.parse(lget(syncKey()));
  if(storedState&&storedState.owner===email&&Array.isArray(storedState.local)){
    tasks=norm(storedState.local);dirty=storedState.dirty===true;syncBase=storedState.base||null;
  }
}catch(e){}}
if(token)restoreSync();
  var filter='',focus='all',openId=null,adding=false,newT='',newC='',newPri=0,newDue='',newReminders=[],newSteps=[],newNote='',newRepeat='';
var assignedFilter=false,assignedCount=0;
var dayPick=null,dayOffsetShown=0; // dayPick: null follows today, '' is every day, 'none' is undated, else a date.
var completedGroupOpen=false;
var ERR={bad_login:'ایمیل یا نام کاربری و رمز را بررسی کن',exists:'این نام کاربری قبلاً گرفته شده',closed:'ساخت حساب جدید بسته است',email:'ایمیل یا نام کاربری را بررسی کن',short:'رمز باید حداقل ۸ کاراکتر باشد',rate_limit:'تعداد تلاش‌ها زیاد است. کمی بعد دوباره تلاش کن.',db:'اتصال به دیتابیس برقرار نیست',server:'خطای سرور'};
function $(id){return document.getElementById(id)}
function setServerOnline(online){
  var light=$('st'), state=previewMode?'preview':String(online);
  if(light.dataset.online===state)return;
  light.dataset.online=state;
  light.firstElementChild.textContent=previewMode?'حالت پیش‌نمایش':online?'ارتباط با سرور برقرار است':'ارتباط با سرور برقرار نیست';
}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
function fa(n){return String(n).replace(/\d/g,function(d){return '۰۱۲۳۴۵۶۷۸۹'[d]})}
// Categories take their colour from their place in the saved list.
function categoryHue(name){return TusTaskRoadmap.categoryHue(categoryList,name)}

/* ---------- sync ---------- */
function api(action,extra){
  var session=token,body=Object.assign({action:action,token:session},extra||{});
  return fetch('api.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    .then(function(r){return r.json().catch(function(){return null}).then(function(j){
      if(session&&session===token&&!previewMode)setServerOnline(navigator.onLine&&j!==null&&r.status<500);
      return {ok:r.ok,status:r.status,j:j||{}};
    })}).catch(function(error){
      if(session&&session===token&&!previewMode)setServerOnline(false);
      throw error;
    });
}
function save(flush){
  if(previewMode){lset(PK,JSON.stringify(packedTasks()));return}
  editSeq++;
  dirty=true;persistSync();
  clearTimeout(timer);
  if(flush===true)push();else timer=setTimeout(push,600);
}
function persistSync(){
  var local=packedTasks();
  // Keep the baseline and its matching local document together across reloads.
  ldel(K);storedLocally=true;
  try{
    localStorage.setItem(syncKey(),JSON.stringify({owner:email,base:syncBase,local:local,dirty:dirty}));
    ldel(DK);
  }catch(e){
    // Keep the local copy even if there is no room for the baseline.
    try{
      localStorage.setItem(syncKey(),JSON.stringify({owner:email,base:null,local:local,dirty:dirty}));
      ldel(DK);return;
    }catch(ignore){}
    ldel(syncKey());storedLocally=lset(K,JSON.stringify(local));
    if(dirty)lset(DK,'1');else ldel(DK);
  }
}
function normalizedSnapshot(data){
  var previous=categoryList;
  var copy=JSON.parse(JSON.stringify(Array.isArray(data)?data:[]));
  var items=norm(copy), result=items.concat([{_viratasksMeta:true,categories:categoryList.slice()}]);
  categoryList=previous;return result;
}
function rememberBase(rev,data){
  syncBase={rev:rev,data:normalizedSnapshot(data)};
}
function setSyncBlocked(blocked){
  conflictBlocked=blocked;$('syncRetry').hidden=!blocked;
}
var SAVE_ERR={
  network:'اتصال به سرور برقرار نشد؛ خودکار دوباره تلاش می‌شود.',
  server:'سرور تغییرات را ثبت نکرد؛ خودکار دوباره تلاش می‌شود.',
  too_big:'فضای فهرست وظایف پر شده است؛ وظایف انجام‌شده را حذف یا توضیحات طولانی را کوتاه کن.',
  rejected:'سرور تغییرات را نپذیرفت؛ دوباره تلاش کن یا به پشتیبانی پیام بده.'
};
function clearSaveError(){
  clearTimeout(saveRetryTimer);saveRetryTimer=null;
  if(!saveError)return;
  saveError=null;saveRetries=0;$('saveNotice').hidden=true;
}
function saveFailed(status){
  var failure=ViraPersonalSync.saveFailure(status);
  var title='وظایف شخصی ذخیره نشد.',text=SAVE_ERR[failure.kind]+' '+(storedLocally?'تغییرات روی این دستگاه محفوظ است.':'حافظهٔ این دستگاه هم پر است؛ تا ذخیره‌شدن تغییرات این صفحه را نبند.');
  saveError=failure.kind;
  // Unchanged text stays untouched so screen readers do not repeat it after every retry.
  if($('saveNoticeTitle').textContent!==title)$('saveNoticeTitle').textContent=title;
  if($('saveNoticeText').textContent!==text)$('saveNoticeText').textContent=text;
  $('saveNotice').hidden=false;
  clearTimeout(saveRetryTimer);saveRetryTimer=null;
  if(failure.temporary)scheduleSaveRetry();
}
function scheduleSaveRetry(){
  saveRetryTimer=setTimeout(function(){
    // A conflict found while the editor is open would rebuild it and drop typed text. Closing it syncs at once.
    if(adding||openId){scheduleSaveRetry();return}
    saveRetries++;push();
  },ViraPersonalSync.retryDelay(saveRetries));
}
function reviewSync(differences,whole){
  var dialog=$('syncDialog'),list=$('syncDifferences');
  list.replaceChildren();
  $('syncHelp').textContent=whole?'نسخهٔ پایه در دسترس نیست. یکی از دو فهرست را انتخاب کن.':'نسخهٔ مورد نظر را برای همهٔ موارد متعارض انتخاب کن. سایر تغییرات ادغام می‌شوند.';
  function describe(value){
    if(value===undefined||value===null)return 'حذف شده';
    if(Array.isArray(value))return value.map(describe).join('\n\n')||'فهرست خالی';
    if(value._viratasksMeta)return 'دسته‌ها: '+(value.categories||[]).join('، ');
    var labels={title:'عنوان',cat:'دسته',status:'وضعیت',pri:'اولویت',description:'توضیحات',due_at:'موعد',repeat:'تکرار'};
    var status={todo:'در انتظار',doing:'در حال انجام',done:'انجام شده'};
    var lines=Object.keys(labels).filter(function(k){return value[k]!==undefined&&value[k]!==''}).map(function(k){
      var v=k==='status'?(status[value[k]]||value[k]):k==='pri'?TusTaskSchedule.priority(value[k]).label:k==='due_at'?TusTaskForm.momentLabel(value[k]):value[k];
      return labels[k]+': '+v;
    });
    var alerts=TusTaskSchedule.timesOf(value);
    if(alerts.length)lines.push('یادآوری: '+alerts.map(function(at){return TusTaskForm.momentLabel(at)}).join('؛ '));
    if(Array.isArray(value.steps)&&value.steps.length)lines.push('مراحل: '+value.steps.map(function(s){return (s.done?'✓ ':'○ ')+s.text}).join('، '));
    return lines.join('\n')||'بدون عنوان';
  }
  differences.forEach(function(pair,i){
    var section=el('section',{},[el('h3',{text:'مورد '+fa(i+1)})]),row=el('div',{class:'sync-pair'});
    [['نسخهٔ محلی',pair.local],['نسخهٔ سرور',pair.remote]].forEach(function(side){
      row.appendChild(el('div',{class:'sync-side'},[el('strong',{text:side[0]}),el('div',{text:describe(side[1])})]));
    });section.appendChild(row);list.appendChild(section);
  });
  return new Promise(function(resolve){
    dialog.returnValue='later';
    dialog.addEventListener('close',function(){resolve(dialog.returnValue)},{once:true});
    try{dialog.showModal()}catch(e){resolve('later')}
  });
}
document.querySelectorAll('[data-sync-choice]').forEach(function(button){
  button.addEventListener('click',function(){$('syncDialog').close(button.dataset.syncChoice)});
});
$('syncRetry').addEventListener('click',function(){setSyncBlocked(false);push()});
async function reconcile(rev,data,session){
  clearSaveError();
  var remote=normalizedSnapshot(data),local=packedTasks(),merged;
  if(ViraPersonalSync.equal(local,remote)){
    rememberBase(rev,remote);dirty=false;persistSync();return false;
  }
  if(!syncBase&&rev===0){rememberBase(rev,remote);persistSync();return true}
  merged=syncBase?ViraPersonalSync.merge(syncBase.data,local,remote):{conflicts:1};
  if(merged.conflicts){
    if(document.hidden){retryWhenVisible=true;setSyncBlocked(true);return false}
    var choice=await reviewSync(merged.differences||[{local:local,remote:remote}],!syncBase||merged.whole);
    if(token!==session||previewMode)return false;
    if(!ViraPersonalSync.equal(local,packedTasks())){setTimeout(push,0);return false}
    if(choice!=='local'&&choice!=='remote'){setSyncBlocked(true);return false}
    var prefer=choice;
    merged=syncBase?ViraPersonalSync.merge(syncBase.data,local,remote,prefer):{data:prefer==='remote'?remote:local};
  }
  rememberBase(rev,remote);
  tasks=norm(JSON.parse(JSON.stringify(merged.data)));
  dirty=true;persistSync();render();
  return true;
}
function push(){
  if(previewMode||!token||conflictBlocked)return Promise.resolve();
  var session=token;
  var operation=async function(){
    if(token!==session||previewMode||!dirty||conflictBlocked)return;
    try{
      if(!syncBase){
        var initial=await api('load');
        if(token!==session||previewMode)return;
        if(initial.status===401){logout(true);return}
        if(!initial.ok||!Number.isInteger(initial.j.rev)){saveFailed(initial.status);return}
        if(!await reconcile(initial.j.rev,initial.j.data,session))return;
      }
      var snap=JSON.stringify(packedTasks()),rev=syncBase.rev;
      var r=await api('save',{data:JSON.parse(snap),rev:rev});
      if(token!==session||previewMode)return;
      if(r.status===401){logout(true);return}
      if(r.status===409&&r.j.error==='conflict'&&Number.isInteger(r.j.rev)){
        if(await reconcile(r.j.rev,r.j.data,session))setTimeout(push,0);
      }else if(r.ok&&Number.isInteger(r.j.rev)){
        clearSaveError();
        rememberBase(r.j.rev,JSON.parse(snap));
        if(JSON.stringify(packedTasks())===snap)dirty=false;
        else setTimeout(push,0);
        persistSync();
      }else saveFailed(r.status);
    }catch(e){
      // Unsaved changes remain queued locally.
      if(token===session&&!previewMode&&dirty)saveFailed(0);
    }
  };
  pushQueue=pushQueue.then(operation,operation);
  return pushQueue;
}
function pull(){
  // Refresh after the editor closes, not while the user is composing a task.
  if(previewMode||!token||adding||openId)return;
  if(retryWhenVisible&&!document.hidden){retryWhenVisible=false;setSyncBlocked(false)}
  if(dirty){return push()}
  var session=token,seq=editSeq;
  return api('load').then(function(r){
    if(token!==session||previewMode||dirty||seq!==editSeq||adding||openId)return;
    if(r.status===401){logout(true);return}
    if(!r.ok||!Number.isInteger(r.j.rev)||(syncBase&&r.j.rev<syncBase.rev))return;
    var active=document.activeElement;
    if(active&&active.tagName==='INPUT'&&active.value)return;
    var d=Array.isArray(r.j.data)?r.j.data:[];
    {
      rememberBase(r.j.rev,d);
      var beforeCats=JSON.stringify(categoryList);
      d=norm(d);
      var changed=JSON.stringify(d)!==JSON.stringify(tasks)||JSON.stringify(categoryList)!==beforeCats;
      if(!dirty&&changed){
        tasks=d;render();window.ViraReportsRefresh?.();
      }
      persistSync();
    }
  }).catch(function(){/* Keep the local copy until the server is available. */});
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
function nextOccurrence(date,repeat,anchor){
  var d=new Date(date);
  if(repeat==='monthly'){
    var month=jalaliMonthStart(d);
    month.setDate(month.getDate()+35);
    var start=jalaliMonthStart(month);
    var result=new Date(start);result.setDate(result.getDate()+anchor-1);
    if(jalaliParts(result).month!==jalaliParts(start).month)result.setDate(result.getDate()-jalaliParts(result).day);
    result.setHours(d.getHours(),d.getMinutes(),0,0);
    return result;
  }else d.setDate(d.getDate()+(repeat==='weekly'?7:1));
  return d;
}
function setTaskStatus(t,s){
  if(t.status===s)return;
  t.status=s;delete t.customStatus;
  if(s!=='done'){delete t.completedAt;return}
  t.completedAt=new Date().toISOString();
  if(!['daily','weekly','monthly'].includes(t.repeat))return;
  var series=t.repeatSeries||t.id,number=(t.repeatNumber||0)+1;
  var id='repeat:'+series+':'+number;
  if(t.nextCreated||tasks.some(function(other){return other.id===id}))return;
  var origin=TusTaskSchedule.parse(t.due_at||t.reminderAt||t.occurrenceAt)||new Date();
  var anchor=t.repeatAnchor||jalaliParts(origin).day;
  var next=nextOccurrence(origin,t.repeat,anchor);
  var moved=TusTaskSchedule.shift(t,origin,next);
  var child={...t,id:id,createdAt:new Date().toISOString(),status:'todo',occurrenceAt:TusTaskSchedule.stamp(next),repeatAnchor:anchor,repeatSeries:series,repeatNumber:number,
    steps:t.steps.map(function(step){return {...step,done:false}})};
  delete child.completedAt;delete child.nextCreated;
  TusTaskSchedule.apply(child,moved.due,moved.reminders);
  t.nextCreated=true;
  tasks.unshift(child);
}
function setStatus(t,s){setTaskStatus(t,s);save(Boolean(t.reminderAt));render()}
function autoStatus(t){
  var n=t.steps.length,d=t.steps.filter(function(x){return x.done}).length;
  if(!n)return;
  if(d===n)setTaskStatus(t,'done');
  else if(t.status==='done'||d>0&&t.status==='todo')setTaskStatus(t,'doing');
}
function isTextEntry(node){
  return !!node&&(node.tagName==='TEXTAREA'||node.tagName==='INPUT'&&/^(text|search|email|tel|url|password|number)$/.test(node.type));
}
function keepEditorTextFocus(button){
  button.addEventListener('pointerdown',function(e){
    var active=document.activeElement;
    if(isTextEntry(active)&&active.closest('#sheet'))e.preventDefault();
  });
  return button;
}
function updateSegment(s,items,value){
  Array.prototype.forEach.call(s.children,function(b,i){
    var selected=items[i].k===value;
    b.classList.toggle('on',selected);b.setAttribute('aria-pressed',String(selected));
  });
}
function seg(items,cur,fn,label){
  var s=el('div',{class:'seg'});
  if(label){s.setAttribute('role','group');s.setAttribute('aria-label',label)}
  items.forEach(function(it){
    var b=el('button',{type:'button',class:cur===it.k?'on':'','aria-pressed':String(cur===it.k),text:it.l,onclick:function(){
      updateSegment(s,items,it.k);
      fn(it.k);
    }});
    s.appendChild(keepEditorTextFocus(b));
  });
  return s;
}
function stepRow(t,s,del,onChange){
  var id='c'+(del?'s':'f')+s.id;
  var cb=el('input',{type:'checkbox',id:id,onchange:function(){
    s.done=cb.checked;row.classList.toggle('done',s.done);autoStatus(t);save(Boolean(t.reminderAt));
    if(onChange)onChange(false);else render();
  }});
  cb.checked=!!s.done;
  var kids=[cb,el('label',{for:id,text:s.text})];
  if(del)kids.push(keepEditorTextFocus(el('button',{type:'button',class:'del',title:'حذف مرحله','aria-label':'حذف مرحله',text:'✕',onclick:function(){
    t.steps=t.steps.filter(function(x){return x.id!==s.id});autoStatus(t);save(Boolean(t.reminderAt));
    if(onChange)onChange(true);else render();
  }})));
  var row=el('div',{class:'step'+(s.done?' done':'')},kids);
  return row;
}
function key(s){return s.replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,'').toLowerCase()}
function canonCat(s){
  var v=s.replace(/\s+/g,' ').trim();if(!v)return '';
  var ex=cats().filter(function(c){return key(c.name)===key(v)})[0];
  return ex?ex.name:v;
}
function removeCategory(name){
  if(!categoryList.some(function(n){return key(n)===key(name)}))return false;
  if(!confirm('دسته‌بندی «'+name+'» حذف شود؟ کارهای قبلی بدون دسته‌بندی باقی می‌مانند.'))return false;
  categoryList=categoryList.filter(function(n){return key(n)!==key(name)});
  tasks.forEach(function(t){if(key(t.cat||'')===key(name))t.cat=''});
  if(key(newC||'')===key(name))newC='';
  if(key(filter||'')===key(name))filter='';
  save();render();
  if(!previewMode){clearTimeout(timer);push()}
  return true;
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
      row.appendChild(el('button',{type:'button',class:'cat-option-remove',text:'×',title:'حذف دسته‌بندی '+c.name,'aria-label':'حذف دسته‌بندی '+c.name,onclick:function(e){if(e){e.preventDefault();e.stopPropagation()}if(removeCategory(c.name)){if(key(cur||'')===key(c.name))choose('');else drawMenu()}}}));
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
function gregorianParts(d){return {year:d.getFullYear(),month:d.getMonth()+1,day:d.getDate()}}
function jalaliMonthStart(d){var x=new Date(d.getFullYear(),d.getMonth(),d.getDate()),p=jalaliParts(x);for(var i=0;i<32;i++){var q=new Date(x.getFullYear(),x.getMonth(),x.getDate()-1),r=jalaliParts(q);if(r.month!==p.month||r.year!==p.year)break;x=q}return x}
// system is 'jalali' unless the caller asks for 'gregorian'.
function jalaliCalendar(monthBase,selectedDate,navigate,choose,system){
  var gregorian=system==='gregorian',partsOf=gregorian?gregorianParts:jalaliParts,locale=gregorian?'fa-IR-u-ca-gregory':'fa-IR-u-ca-persian';
  var first=gregorian?new Date(monthBase.getFullYear(),monthBase.getMonth(),1):jalaliMonthStart(monthBase),parts=partsOf(first),monthName=new Intl.DateTimeFormat(locale,{month:'long',year:'numeric'}).format(first);
  var cal=el('div',{class:'calendar'});
  function monthButton(label,text,offset){
    return el('button',{type:'button',text:text,'aria-label':label,'data-key':'month'+offset,onclick:function(){
      navigate(new Date(first.getFullYear(),first.getMonth(),first.getDate()+offset));
    }});
  }
  cal.appendChild(el('div',{class:'cal-head'},[monthButton('ماه قبل','‹',-1),el('strong',{text:monthName}),monthButton('ماه بعد','›',35)]));
  var grid=el('div',{class:'cal-grid'});['ش','ی','د','س','چ','پ','ج'].forEach(function(x){grid.appendChild(el('span',{text:x}))});
  var offset=(first.getDay()+1)%7;for(var z=0;z<offset;z++)grid.appendChild(el('span',{text:''}));
  for(var day=0;day<32;day++){
    var d=new Date(first.getFullYear(),first.getMonth(),first.getDate()+day),pp=partsOf(d);
    if(pp.month!==parts.month||pp.year!==parts.year)break;
    var iso=localISO(d),holiday=isIranHoliday(gregorian?jalaliParts(d):pp),classes=(iso===selectedDate?'selected ':'')+(iso===localISO(new Date())?'today ':'')+(holiday?'holiday ':'')+(d.getDay()===5?'friday':'');
    var b=el('button',{type:'button',text:fa(pp.day),class:classes,'aria-pressed':String(iso===selectedDate),'aria-label':d.toLocaleDateString(locale,{weekday:'long',day:'numeric',month:'long'})+(holiday?'، تعطیل رسمی':d.getDay()===5?'، تعطیل هفتگی':'')});
    b.dataset.date=iso;
    b.addEventListener('click',function(){choose(this.dataset.date)});
    grid.appendChild(b);
  }
  cal.appendChild(grid);
  cal.appendChild(el('div',{class:'cal-legend'},[el('span',{},[el('i',{}),document.createTextNode('تعطیل رسمی / جمعه')])]));
  return cal;
}
function jalaliLabel(iso){return parseLocalDate(iso).toLocaleDateString('fa-IR-u-ca-persian',{weekday:'long',day:'numeric',month:'long'})}
function isIranHoliday(p){var fixed={1:[1,2,3,4,12,13],2:[],3:[14,15],4:[],5:[],6:[],7:[],8:[],9:[],10:[],11:[22],12:[29]};var year=p.year;var solar=!!(fixed[p.month]&&fixed[p.month].indexOf(p.day)>=0);var lunar1405={'1405-01-01':1,'1405-01-02':1,'1405-03-06':1,'1405-03-14':1,'1405-01-25':1,'1405-04-03':1,'1405-04-04':1,'1405-05-13':1,'1405-05-21':1,'1405-05-22':1,'1405-05-30':1,'1405-06-08':1,'1405-08-22':1,'1405-10-02':1,'1405-10-16':1,'1405-11-04':1,'1405-12-09':1,'1405-12-19':1,'1405-12-20':1};var key=year+'-'+String(p.month).padStart(2,'0')+'-'+String(p.day).padStart(2,'0');return solar||!!lunar1405[key];}

function panel(t){
  var p=el('div',{class:'panel'});
  var ti=el('input',{type:'text',class:'task-title-input','aria-label':'عنوان',placeholder:'عنوان کار را وارد کنید',value:t.title});
  function commitTitle(){var v=ti.value.trim();if(v&&v!==t.title){t.title=v;save();render()}else if(!v)ti.value=t.title}
  ti.addEventListener('change',commitTitle);
  p.appendChild(el('label',{class:'task-title-label'},[el('span',{text:'عنوان وظیفه'}),ti]));
  var statusItems=STAT.map(function(s){return {k:s.k,l:s.l}});
  p.appendChild(el('div',{class:'field-label',text:'وضعیت'}));
  var statusPicker=seg(statusItems,t.status,function(k){setStatus(t,k)},'وضعیت');
  p.appendChild(statusPicker);
  p.appendChild(TusTaskForm.priorityField(t.pri,function(k){t.pri=k;save();render()}));
  var list=el('div',{class:'steps'});
  function drawSteps(){list.replaceChildren(...t.steps.map(function(s){return stepRow(t,s,true,stepsChanged)}))}
  function stepsChanged(redraw){
    if(redraw)drawSteps();updateSegment(statusPicker,statusItems,t.status);more.refresh();render();
  }
  drawSteps();
  var entry=stageEntry(function(v){
    t.steps.push({id:uid(),text:v,done:false});
    if(t.status==='done')setTaskStatus(t,'doing');
    save();stepsChanged(true);
  },null,true);
  var schedule=TusTaskForm.scheduleField({due:t.due_at||'',reminders:TusTaskSchedule.remindersOf(t)},function(due,reminders){
    var before=(t.due_at||t.reminderAt||'').slice(0,10);
    TusTaskSchedule.apply(t,due,reminders);
    // Only a new day moves a monthly series; its day may be clamped in short months.
    if((t.due_at||t.reminderAt).slice(0,10)!==before)delete t.repeatAnchor;
    save();render();
  });
  p.appendChild(schedule);
  var more=moreOptions({cat:t.cat,note:t.description,repeat:t.repeat,steps:function(){return t.steps}},list,entry,
    function(v){t.cat=v;save();render()},function(v){t.description=v;save()},function(v){t.repeat=v;delete t.repeatAnchor;save()});
  p.appendChild(more);
  p.appendChild(el('button',{type:'button',class:'rm',text:'حذف این کار',onclick:function(e){
    if(e){e.preventDefault();e.stopPropagation()}
    deleteTask(t);
  }}));
  // Save may be pressed while a title or a final stage is still being typed.
  p.commitPending=function(){commitTitle();schedule.commitPending();entry.commitPending(false)};
  return p;
}
function descriptionInput(value,onChange){
  var input=el('textarea',{rows:'3',maxlength:'2000','aria-label':'توضیحات',placeholder:'توضیحات (اختیاری)'});
  input.value=value||'';
  if(onChange)input.addEventListener('input',function(){onChange(input.value)});
  return input;
}
function stageEntry(onAdd,maxLength,personal){
  var input=el('input',{type:'text',placeholder:'مرحله جدید…','aria-label':'مرحله جدید'});
  if(maxLength)input.maxLength=maxLength;
  function add(refocus){
    var title=input.value.trim(),wasFocused=document.activeElement===input;
    if(!title||onAdd(title)===false)return;
    input.value='';
    if(refocus!==false&&!input.closest('[hidden]')&&(!personal||wasFocused))input.focus({preventScroll:true});
  }
  input.addEventListener('keydown',function(e){if(e.key==='Enter'&&!e.isComposing){e.preventDefault();add()}});
  var button=el('button',{type:'button',class:'add',text:'افزودن',onclick:function(){add()}});
  if(personal)keepEditorTextFocus(button);
  var row=el('div',{class:'row addstep'},[input,button]);
  row.commitPending=add;
  return row;
}
// Category, stages, description and repeat, collapsed unless the task already uses them.
function moreOptions(values,stepsList,entry,onCat,onNote,onRepeat){
  var options=[['','بدون تکرار'],['daily','روزانه'],['weekly','هفتگی'],['monthly','ماهانه']];
  var cat=values.cat||'',note=values.note||'',repeat=values.repeat||'';
  var control=el('select',{},options.map(function(option){
    return el('option',{value:option[0],text:option[1]});
  }));
  control.value=repeat;
  control.addEventListener('change',function(){repeat=control.value;more.refresh();onRepeat(repeat)});
  var more=TusTaskForm.moreSection(Boolean(values.steps().length||note||repeat),function(){
    var count=values.steps().length;
    return [cat,count?fa(count)+' مرحله':'',note.trim()?'توضیحات':'',repeat?'تکرار '+control.selectedOptions[0].text:''];
  },[
    el('div',{class:'tf-field'},[el('span',{class:'tf-label',text:'دسته‌بندی'}),catPicker(cat,function(v){cat=v;more.refresh();onCat(v)})]),
    el('div',{class:'tf-field'},[el('span',{class:'tf-label',text:'مراحل انجام کار'}),stepsList,entry]),
    TusTaskForm.label('توضیحات',descriptionInput(note,function(v){note=v;more.refresh();onNote(v)})),
    TusTaskForm.label('تکرار وظیفه',control)
  ]);
  return more;
}
function newForm(){
  var f=el('div',{class:'panel'});
  var ti=el('input',{type:'text',class:'task-title-input',placeholder:'کار جدید…','aria-label':'عنوان کار',value:newT});
  ti.addEventListener('input',function(){newT=ti.value});
  ti.addEventListener('keydown',function(e){if(e.key==='Enter'&&!e.isComposing){e.preventDefault();ti.blur()}});
  f.appendChild(el('label',{class:'task-title-label'},[el('span',{text:'عنوان وظیفه'}),ti]));

  f.appendChild(TusTaskForm.priorityField(newPri,function(k){newPri=k}));
  var stepsList=el('div',{class:'steps'});
  function drawNewSteps(){
    stepsList.innerHTML='';
    newSteps.forEach(function(s,i){
      var cb=el('input',{type:'checkbox',checked:s.done,'aria-label':'انجام مرحله'});
      cb.checked=!!s.done;
      cb.addEventListener('change',function(){s.done=cb.checked;cb.closest('.step').classList.toggle('done',s.done)});
      var remove=el('button',{type:'button',class:'del',text:'✕','aria-label':'حذف مرحله',onclick:function(){
        newSteps.splice(i,1);drawNewSteps();more.refresh();
      }});
      stepsList.appendChild(el('div',{class:'step'+(s.done?' done':'')},[
        cb,el('label',{text:s.text}),remove
      ]));
    });
  }
  drawNewSteps();
  var entry=stageEntry(function(value){
    newSteps.push({id:uid(),text:value,done:false});
    drawNewSteps();more.refresh();
  },null,true);
  var schedule=TusTaskForm.scheduleField({due:newDue,reminders:newReminders},function(due,reminders){newDue=due;newReminders=reminders});
  f.appendChild(schedule);
  var more=moreOptions({cat:newC,note:newNote,repeat:newRepeat,steps:function(){return newSteps}},stepsList,entry,
    function(v){newC=v},function(v){newNote=v},function(v){newRepeat=v});
  f.appendChild(more);
  f.commitPending=function(){schedule.commitPending();entry.commitPending(false)};
  return f;
}
function create(){
  var v=newT.trim();if(!v)return;
  var c=newC.trim();
  if(c)c=addCategory(c);
  var t={id:uid(),createdAt:new Date().toISOString(),title:v,cat:c,pri:newPri,status:'todo',steps:newSteps.map(function(s){return {id:s.id||uid(),text:s.text,done:!!s.done}}),description:newNote.trim(),repeat:newRepeat};
  TusTaskSchedule.apply(t,newDue,newReminders);
  tasks.unshift(t);
  resetNewTask();adding=false;openId=null;
  if(t.reminderAt)scheduleReminder(t);
  if(filter&&c!==filter)filter='';
  focus='all';showTaskDay(t);
  save(Boolean(t.reminderAt));render();
}
var mountedEditor=null, viewportFrame=0, prefilledDue=''; // The calendar prefills the due date; that alone is not a draft.
function resetNewTask(){newT='';newC='';newPri=0;newDue='';newReminders=[];newSteps=[];newNote='';newRepeat=''}
function closeSheet(){
  var pending=$('sheet').querySelector('.addstep input');
  if(adding&&(newT.trim()||newSteps.length||newNote.trim()||newDue!==prefilledDue||newReminders.length||newRepeat||(pending&&pending.value.trim()))&&!confirm('پیش‌نویس این وظیفه هنوز ذخیره نشده است. بسته شود؟'))return;
  openId=null;adding=false;resetNewTask();render();pull();
}
function syncSheetViewport(){
  if(viewportFrame)return;
  viewportFrame=requestAnimationFrame(function(){
    viewportFrame=0;
    var vv=window.visualViewport,h=vv?vv.height:window.innerHeight,top=vv?vv.offsetTop:0;
    // Change only the container bounds. Never resize buttons/fields or rebuild the editor.
    document.documentElement.style.setProperty('--vvh',Math.max(120,Math.round(h))+'px');
    document.documentElement.style.setProperty('--vv-top',Math.max(0,Math.round(top))+'px');
  });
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
  if(!t&&!adding){
    prefilledDue='';
    var previous=mountedEditor;
    mountedEditor=null;sh.replaceChildren();sh.hidden=true;document.body.style.overflow='';
    if(previous&&!$('app').hidden){
      var opener=previous.id?Array.from(document.querySelectorAll('#board [data-task-id]')).find(function(b){return b.dataset.taskId===previous.id}):$('fab');
      if(!opener||opener.closest('[hidden]'))opener=$('fab');
      if(opener&&!opener.closest('[hidden]'))opener.focus({preventScroll:true});
    }
    return;
  }
  var mode=t?'edit':'new',id=t?String(t.id):null;
  // Keep the live DOM and field focus when the list, category or reminder refreshes.
  if(!sh.hidden&&mountedEditor&&mountedEditor.mode===mode&&mountedEditor.task===t)return;
  var same=mountedEditor&&mountedEditor.mode===mode&&mountedEditor.id===id;
  var oldStage=same&&sh.querySelector('.addstep input');
  var stageDraft=oldStage?oldStage.value:'';
  var moreOpen=same&&sh.querySelector('.tf-more').open;
  var form=t?panel(t):newForm();
  var body=el('div',{class:'sbody'},[form]);
  var saveButton=el('button',{type:'button',class:'primary',text:'ذخیره',onclick:function(){
    if(!t&&!newT.trim()){form.querySelector('.task-title-input').focus({preventScroll:true});return}
    form.commitPending();
    if(t){save();clearTimeout(timer);push();openId=null;adding=false;render()}
    else create();
  }});
  var heading=el('h2',{id:'taskEditorHeading',class:'sheet-title',tabindex:'-1',text:t?'ویرایش وظیفه':'وظیفهٔ جدید'});
  var header=el('header',{class:'sheet-header'},[
    el('button',{type:'button',class:'close',text:'×','aria-label':'بستن',title:'بستن',onclick:closeSheet}),heading,saveButton
  ]);
  sh.replaceChildren(el('div',{class:'sheet',role:'dialog','aria-modal':'true','aria-labelledby':'taskEditorHeading'},[header,body]));
  mountedEditor={mode:mode,id:id,task:t};sh.hidden=false;document.body.style.overflow='hidden';
  if(stageDraft)form.querySelector('.addstep input').value=stageDraft;
  if(moreOpen)form.querySelector('.tf-more').open=true;
  if(same)body.scrollTop=top;
  else heading.focus({preventScroll:true});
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
function card(t,brief){
  var d=t.steps.filter(function(s){return s.done}).length;
  var box=el('div',{class:'card p'+t.pri+(t.status==='done'?' isdone':'')});
  var top=el('div',{class:'ctop'});
  var hasTitle=!!(t.title&&t.title.trim());
  var check=el('input',{type:'checkbox',class:'rd-check','data-status':t.status,'aria-label':'تکمیل '+(t.title||'کار')});
  check.checked=t.status==='done';
  check.onchange=function(){setStatus(t,check.checked?'done':'todo')};
  top.appendChild(el('label',{class:'task-check'},[check]));
  top.appendChild(el('button',{type:'button',class:'ttl','data-task-id':String(t.id),text:hasTitle?t.title:'کار بدون عنوان',title:'باز کردن و ویرایش کار',onclick:function(){openId=t.id;render()}}));
  if(t.status!=='done'&&window.ViraFocus)top.appendChild(window.ViraFocus.taskButton({kind:'personal',id:t.id,title:t.title}));
  if(!hasTitle){
    top.appendChild(el('button',{type:'button',class:'del',text:'×','aria-label':'حذف کار بدون عنوان',title:'حذف این کار',onclick:function(e){
      if(e){e.preventDefault();e.stopPropagation()}
      deleteTask(t);
    }}));
  }
  box.appendChild(top);
  var meta=el('div',{class:'meta'}),sub=el('div',{class:'task-sub'});
  if(t.due_at){
    var late=TusTaskSchedule.isOverdue(t),dueText=TusTaskForm.momentLabel(t.due_at,true),clock=TusTaskSchedule.time(t.due_at);
    sub.appendChild(el('span',{class:'task-due'+(late?' is-overdue':''),title:(late?'موعد گذشته: ':'موعد: ')+dueText},[document.createTextNode(brief&&clock?fa(clock):dueText)]));
  }
  if(t.cat)sub.appendChild(el('span',{class:'tag rd-chip',style:'--h:'+categoryHue(t.cat),text:t.cat}));
  if(t.reminderAt)sub.appendChild(el('span',{class:'task-reminder',title:'یادآوری تنظیم شده'},[TusTaskForm.icon('bell'),document.createTextNode('یادآوری')]));
  if(t.steps.length)sub.appendChild(el('span',{class:'task-steps',text:fa(d)+' از '+fa(t.steps.length)+' مرحله'}));
  if(sub.childNodes.length)meta.appendChild(sub);
  if(t.pri){
    var level=TusTaskSchedule.priority(t.pri);
    meta.appendChild(el('span',{class:'task-priority','data-level':level.name},[TusTaskForm.icon(level.name),document.createTextNode(level.label)]));
  }
  if(window.TusTaskPreferences){
    var options=TusTaskPreferences.flow(),chosen=TusTaskPreferences.item('personal',t.customStatus,t.status);
    var statusSelect=el('select',{class:'task-custom-status','aria-label':'وضعیت '+t.title},options.map(function(o){return el('option',{value:o.id,text:o.name})}));
    statusSelect.value=chosen?.id||t.status;statusSelect.style.borderColor=chosen?TusTaskPreferences.statusColor(chosen.type,chosen.color):'';
    statusSelect.onchange=function(){var next=options.find(o=>o.id===statusSelect.value);if(!next)return;setTaskStatus(t,next.type);t.customStatus=next.id;save(Boolean(t.reminderAt));render();};
    meta.appendChild(statusSelect);
  }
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
function backgroundRemindersActive(){
  return Boolean(token&&reminderPushSession===token&&!previewMode&&'Notification' in window&&Notification.permission==='granted');
}
async function connectBackgroundReminders(){
  if(!token||previewMode||!('PushManager' in window)||!navigator.serviceWorker)return;
  var session=token;
  try{
    var config=await api('reminder_config');
    if(!config.ok||!config.j.public_key||token!==session)return;
    var reg=await navigator.serviceWorker.getRegistration();
    if(!reg||!reg.active||token!==session)return;
    var sub=await reg.pushManager.getSubscription();
    var base64=config.j.public_key.replace(/-/g,'+').replace(/_/g,'/');
    var key=Uint8Array.from(atob(base64),function(c){return c.charCodeAt(0)});
    if(sub&&sub.options.applicationServerKey&&new Uint8Array(sub.options.applicationServerKey).some(function(byte,i){return byte!==key[i]})){
      await sub.unsubscribe();sub=null;
    }
    if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
    if(token!==session)return;
    var result=await api('reminder_subscribe',{endpoint:sub.endpoint,time_zone:Intl.DateTimeFormat().resolvedOptions().timeZone});
    if(result.ok&&token===session){
      reminderPushSession=session;
      tasks.forEach(scheduleReminder);
      if(!$('app').hidden&&!previewMode&&dirty)await push();
    }
  }catch(e){ /* The foreground reminder still runs. */ }
}
async function restoreBackgroundReminders(){
  var session=token;
  reminderPushSession=null;
  if(!session||previewMode||!('Notification' in window)||Notification.permission!=='granted'||!navigator.serviceWorker)return;
  try{
    var reg=await navigator.serviceWorker.getRegistration();
    if(!reg||!reg.pushManager)return;
    var sub=await reg.pushManager.getSubscription();
    if(!sub||session!==token)return;
    var result=await api('reminder_subscription',{endpoint:sub.endpoint});
    if(result.ok&&result.j.active&&session===token){
      reminderPushSession=session;
      tasks.forEach(scheduleReminder);
    }
  }catch(e){ /* Leave the foreground reminder enabled. */ }
}
document.addEventListener('viratask-session',restoreBackgroundReminders);
function scheduleReminder(t){
  clearReminder(t.id);
  if(!t.reminderAt||t.status==='done'||backgroundRemindersActive())return;
  var at=TusTaskSchedule.nextReminder(t);if(!at)return;
  var when=TusTaskSchedule.parse(at).getTime(),delay=when-Date.now();
  var session=token,preview=previewMode;
  reminderTimers[t.id]=setTimeout(function(){
    delete reminderTimers[t.id];
    if(session!==token||preview!==previewMode||!tasks.includes(t)||!TusTaskSchedule.timesOf(t).includes(at)||t.status==='done'||backgroundRemindersActive())return;
    if(when>Date.now()+1000){scheduleReminder(t);return;}
    var title='یادآوری کار';var body=t.title;
    if('Notification' in window&&Notification.permission==='granted'){
      if(navigator.serviceWorker&&navigator.serviceWorker.controller){navigator.serviceWorker.ready.then(function(reg){reg.showNotification(title,{body:body,icon:'icons/icon-192.png',tag:'task-'+t.id+'-'+at,renotify:false})}).catch(function(){try{new Notification(title,{body:body})}catch(e){}})}
      else{try{new Notification(title,{body:body})}catch(e){}}
    }
    TusTaskSchedule.markReminded(t,at);save();scheduleReminder(t);
  },Math.min(delay,2147480000));
}
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){navigator.serviceWorker.register('sw.js').catch(function(){});}

function taskDay(t){return String(t.due_at||t.reminderAt||t.occurrenceAt||'').slice(0,10)}
function shownDay(){
  if(dayPick!==null)return dayPick;
  if(focus==='done')return '';
  var today=localISO(new Date());
  return tasks.some(function(t){return taskDay(t)===today&&(!filter||t.cat===filter)&&(focus==='all'||t.status===focus)})?today:'';
}
function showTaskDay(t){
  var day=taskDay(t),today=localISO(new Date());
  if(dayPick===''||shownDay()===(day||'none'))return;
  dayPick=day||'none';
  if(day)dayOffsetShown=TusTaskRoadmap.weekOffset(today,day);
}
// Seven days with a dot for each task; a day opens its own list instead of a long scroll.
function dayStrip(match){
  var road=TusTaskRoadmap,today=localISO(new Date()),at=shownDay(),active=document.activeElement,kept=active&&active.closest('.day-strip')?active.getAttribute('data-key'):'';
  var pick=function(day){dayPick=day;render()};
  var strip=el('div',{class:'day-strip',role:'group','aria-label':'انتخاب روز'});
  var arrow=function(step,label){
    var b=el('button',{type:'button',class:'day-arrow','data-key':'step'+step,'aria-label':label,title:label,onclick:function(){dayOffsetShown+=step;render()}});
    b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(step<0?'m9 5 7 7-7 7':'m15 5-7 7 7 7')+'"/></svg>';return b;
  };
  var days=el('div',{class:'day-list'});
  road.week(today,dayOffsetShown).forEach(function(day){
    var list=tasks.filter(function(t){return match(t)&&taskDay(t)===day}),dots=el('span',{class:'day-dots','aria-hidden':'true'});
    list.slice(0,5).forEach(function(t){dots.appendChild(el('i',{'data-done':String(t.status==='done'),style:'--h:'+(t.cat?categoryHue(t.cat):'var(--vt-muted)')}))});
    days.appendChild(el('button',{type:'button',class:day===today?'is-today':'','data-key':day,'aria-pressed':String(at===day),
      'aria-label':road.jalali(day,{weekday:'long'})+' '+road.dayMonth(day)+'، '+(list.length?fa(list.length)+' وظیفه':'بدون وظیفه'),onclick:function(){pick(day)}},
      [el('span',{text:day===today?'امروز':road.jalali(day,{weekday:'long'})}),el('b',{text:road.jalali(day,{day:'numeric'})}),dots]));
  });
  strip.append(arrow(-7,'۷ روز قبل'),days,arrow(7,'۷ روز بعد'));
  if(dayOffsetShown)strip.appendChild(el('button',{type:'button',class:'day-more','data-key':'today',text:'امروز',onclick:function(){dayOffsetShown=0;pick(today)}}));
  var undated=tasks.filter(function(t){return match(t)&&!taskDay(t)}).length;
  if(undated||at==='none')strip.appendChild(el('button',{type:'button',class:'day-more','data-key':'none','aria-pressed':String(at==='none'),onclick:function(){pick('none')}},[document.createTextNode('بدون تاریخ'),el('small',{text:fa(undated)})]));
  strip.appendChild(el('button',{type:'button',class:'day-more','data-key':'all','aria-pressed':String(at===''),text:'همه روزها',onclick:function(){pick('')}}));
  $('dayStrip').replaceChildren(strip);
  if(kept)Array.from(strip.querySelectorAll('[data-key]')).find(function(b){return b.dataset.key===kept})?.focus({preventScroll:true});
}
function taskStatIcon(kind){
  var paths={
    all:'<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
    todo:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    doing:'<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z"/>',
    done:'<circle cx="12" cy="12" r="9"/><path d="m7 12 3 3 7-7"/>'
  };
  var icon=el('span',{class:'task-stat-icon','aria-hidden':'true'});
  icon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(paths[kind]||'')+'</svg>';
  return icon;
}
function render(){
  var cs=cats();
  if(filter&&!cs.some(function(c){return c.name===filter}))filter='';
  
  var ch=$('chips');ch.innerHTML='';
  var chip=function(name,n){
    var selected=!assignedFilter&&filter===name;
    var pick=el('button',{class:selected?'on':'','aria-pressed':selected?'true':'false'},[
      el('i',{class:'rd-square','aria-hidden':'true',style:'--h:'+(name?categoryHue(name):'var(--vt-text)')}),document.createTextNode(name||'همه'),el('b',{text:fa(n)})
    ]);
    pick.addEventListener('click',function(){assignedFilter=false;filter=name;render()});
    ch.appendChild(pick);
  };
  chip('',tasks.length+assignedCount);cs.forEach(function(c){chip(c.name,c.n)});
  if(token&&!previewMode){
    ch.appendChild(el('button',{class:assignedFilter?'on':'','aria-pressed':String(assignedFilter),onclick:function(){
      filter='';assignedFilter=true;render();
    }},[el('i',{class:'rd-square','aria-hidden':'true',style:'--h:var(--vt-control)'}),document.createTextNode('ارجاعی'),el('b',{text:fa(assignedCount)})]));
  }
  $('personalBoard').hidden=assignedFilter;
  $('assignedTasks').hidden=!token||previewMode||Boolean(filter);
  function inView(t,k){return (k==='all'||t.status===k)&&(!filter||t.cat===filter)}
  var tabs=$('tabs');tabs.innerHTML='';
  [{k:'all',l:'همه وظایف'},{k:'todo',l:'در انتظار'},...STAT.filter(function(s){return s.k!=='todo'})].forEach(function(s){
    var n=tasks.filter(function(t){return inView(t,s.k)}).length;
    var on=focus===s.k;
    tabs.appendChild(el('button',{class:'tab s-'+s.k+(on?' on':''),'aria-pressed':on?'true':'false',onclick:function(){
      focus=s.k;
      if(s.k==='done')completedGroupOpen=true;
      assignedFilter=false;
      render();
    }},[
      taskStatIcon(s.k),el('span',{class:'lb'},[el('b',{text:fa(n)}),el('span',{text:s.l})])
    ]));
  });
  var road=TusTaskRoadmap,today=localISO(new Date()),at=shownDay();
  dayStrip(function(t){return inView(t,focus)});
  var board=$('board');board.innerHTML='';board.className='board';
  var list=tasks.filter(function(t){
    if(!inView(t,focus))return false;
    var day=taskDay(t);
    // Overdue tasks stay in view on today's list.
    return at===''||(at==='none'?!day:day===at||at===today&&day&&day<today&&t.status!=='done');
  });
  var open=list.filter(function(t){return t.status!=='done'}),done=list.filter(function(t){return t.status==='done'}),groups=[];
  var late=open.filter(function(t){var day=taskDay(t);return day&&day<today});
  var lateGroup=late.length?[{title:'عقب‌افتاده',late:true,list:late}]:[];
  // A single day starts with its own tasks; the full list starts with the overdue ones.
  if(at==='')groups=lateGroup;
  Array.from(new Set(open.map(taskDay))).filter(function(day){return day>=today}).sort().forEach(function(day){
    groups.push({title:road.dayName(day,today),note:road.dayMonth(day),brief:true,list:open.filter(function(t){return taskDay(t)===day})});
  });
  var undatedOpen=open.filter(function(t){return !taskDay(t)});
  if(undatedOpen.length)groups.push({title:'بدون تاریخ',list:undatedOpen});
  if(at!=='')groups=groups.concat(lateGroup);
  var byTime=function(a,b){return String(a.due_at||'').localeCompare(String(b.due_at||''))||b.pri-a.pri};
  groups.forEach(function(group){
    var col=el('div',{class:'col'});
    group.list.sort(byTime).forEach(function(t){col.appendChild(card(t,group.brief))});
    board.appendChild(el('section',{class:'task-group'+(group.late?' is-late':'')},[
      el('h3',{class:'task-group-heading'},[document.createTextNode(group.title),el('small',{text:(group.note?group.note+'، ':'')+fa(group.list.length)+' وظیفه'})]),col
    ]));
  });
  if(done.length){
    var doneCol=el('div',{class:'col',id:'completedTaskGroup'});
    done.sort(function(a,b){return String(b.completedAt||'').localeCompare(String(a.completedAt||''))||b.pri-a.pri}).forEach(function(t){doneCol.appendChild(card(t))});
    doneCol.hidden=!completedGroupOpen;
    var toggle=el('button',{type:'button',class:'task-group-toggle','aria-controls':doneCol.id,
      'aria-expanded':String(completedGroupOpen),text:'تکمیل شده · '+fa(done.length)+' وظیفه',onclick:function(){
        completedGroupOpen=!completedGroupOpen;
        doneCol.hidden=!completedGroupOpen;
        toggle.setAttribute('aria-expanded',String(completedGroupOpen));
      }});
    board.appendChild(el('section',{class:'task-group'},[el('h3',{class:'task-group-heading'},[toggle]),doneCol]));
  }
  if(!list.length)board.appendChild(el('p',{class:'none',text:at&&at!=='none'?'برای این روز وظیفه‌ای نیست.':'وظیفه‌ای در این بخش وجود ندارد.'}));
  renderSheet();
  tasks.forEach(scheduleReminder);
  window.ViraDashboardRefresh?.();
  window.ViraCalendarRefresh?.();
}

/* ---------- auth ---------- */
function show(app){
  completedGroupOpen=false;
  $('app').hidden=!app;$('auth').hidden=app;$('fab').hidden=!app;
  document.dispatchEvent(new Event('viratask-session'));
}
function enter(){setServerOnline(false);show(true);$('who').textContent=previewMode?'پیش‌نمایش':(email||'');render();if(!previewMode)pull()}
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
  filter='';focus='all';dayPick=null;dayOffsetShown=0;openId=null;adding=false;setServerOnline(false);show(true);$('who').textContent='پیش‌نمایش';render();
}
function msg(t){$('msg').textContent=t}
var authAttempt=0;
function markAuth(em,pw){
  $('em').setAttribute('aria-invalid',String(em));
  $('pw').setAttribute('aria-invalid',String(pw));
}
function showPassword(on){
  var label=on?'پنهان کردن رمز':'نمایش رمز',b=$('pwToggle');
  $('pw').type=on?'text':'password';
  b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',label);b.title=label;
}
function resetAuth(){authAttempt++;markAuth(false,false);msg('')}
function completeLogin(session,username){
  token=session;email=username.toLowerCase();lset(TK,token);lset(EK,email);
  tasks=norm([]);dirty=false;syncBase=null;restoreSync();$('em').value='';$('pw').value='';showPassword(false);resetAuth();enter();
}
function authGo(mode){
  var e=$('em').value.trim(),p=$('pw').value;
  resetAuth();
  if(!e||!p){markAuth(!e,!p);msg('ایمیل یا نام کاربری و رمز را وارد کن');return}
  var attempt=authAttempt;
  msg('…');token=null;
  api(mode,{email:e,password:p}).then(function(r){
    if(r.ok&&r.j.token){
      completeLogin(r.j.token,e);
    }else if(attempt===authAttempt){
      // bad_login marks both fields so the form never reveals which one was wrong.
      var bad=r.j.error==='bad_login';markAuth(bad||r.j.error==='email',bad);
      msg(ERR[r.j.error]||'خطا، دوباره امتحان کن');
    }
  }).catch(function(){if(attempt===authAttempt)msg('اتصال به سرور برقرار نشد')});
}
function logout(forced){
 if(previewMode){previewMode=false;email=null;tasks=[];openId=null;adding=false;filter='';focus='all';dayPick=null;dayOffsetShown=0;$('sheet').replaceChildren();$('sheet').hidden=true;mountedEditor=null;document.body.style.overflow='';show(false);showPassword(false);resetAuth();return}
  if(!forced&&dirty&&!confirm('تغییرات ارسال‌نشده‌ای هست و با خروج از بین می‌رود. خارج شوم؟'))return;
  var keepDraft=forced&&dirty;
  if(keepDraft)persistSync();else ldel(syncKey());
  if(token&&!forced)api('logout').catch(function(){});
 token=null;email=null;tasks=[];dirty=false;openId=null;adding=false;filter='';focus='all';dayPick=null;dayOffsetShown=0;
  ldel(TK);ldel(EK);ldel(DK);ldel(K);syncBase=null;setSyncBlocked(false);clearSaveError();retryWhenVisible=false;editSeq++;
  if($('syncDialog').open)$('syncDialog').close('later');
  $('sheet').replaceChildren();$('sheet').hidden=true;mountedEditor=null;document.body.style.overflow='';
  showPassword(false);resetAuth();show(false);
}

$('bLogin').addEventListener('click',function(){authGo('login')});
$('bGoogle').addEventListener('click',async function(){
  this.disabled=true;
  resetAuth();msg('در حال اتصال به گوگل…');
  try{
    const {ok,j}=await api('google_start');
    if(ok&&j.url){location.assign(j.url);return}
    msg(j.error==='google_unavailable'?'ورود با گوگل هنوز پیکربندی نشده است.':'اتصال به گوگل برقرار نشد.');
  }catch(e){msg('اتصال به سرور برقرار نشد')}
  this.disabled=false;
});
$('pw').addEventListener('keydown',function(e){if(e.key==='Enter')authGo('login')});
$('pwToggle').addEventListener('click',function(){showPassword($('pw').type==='password')});
$('em').addEventListener('input',resetAuth);
$('pw').addEventListener('input',resetAuth);
$('bOut').addEventListener('click',function(){logout(false)});
$('saveRetry').addEventListener('click',function(){
  var button=this;
  if(button.getAttribute('aria-disabled')==='true')return;
  // aria-disabled keeps keyboard focus on the button while the request runs.
  button.setAttribute('aria-disabled','true');button.textContent='در حال تلاش…';
  push().finally(function(){button.removeAttribute('aria-disabled');button.textContent='تلاش دوباره'});
});
$('fab').addEventListener('click',function(){adding=true;openId=null;resetNewTask();if(filter)newC=filter;renderSheet()});
function closeActiveSheet(){
  var schedule=$('sheet').querySelector('.tf-schedule');
  if(!schedule||!schedule.closePanel())closeSheet();
}
$('sheet').addEventListener('click',function(e){if(e.target===$('sheet'))closeActiveSheet()});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&(openId||adding))closeActiveSheet()});
document.addEventListener('visibilitychange',function(){if(!document.hidden)pull()});
window.addEventListener('online',pull);
window.addEventListener('offline',function(){setServerOnline(false)});
setInterval(function(){
  if(token&&!previewMode&&!document.hidden&&!$('app').hidden&&!$('personalWorkspace').hidden&&navigator.onLine)
    api('support_access').catch(function(){/* The request already updated the connection indicator. */});
},30000);

if(token)enter();else show(false);
{
  const url=new URL(location.href);
  if(url.searchParams.has('state')&&(url.searchParams.has('code')||url.searchParams.has('error'))){
    const code=url.searchParams.get('code'),state=url.searchParams.get('state');
    for(const key of ['code','state','error','error_description','scope','authuser','prompt','hd','iss'])url.searchParams.delete(key);
    history.replaceState(null,'',url);
    if(!token&&code){
      $('bGoogle').disabled=true;
      api('google_finish',{code,state}).then(({ok,j})=>{
        if(ok&&j.token&&j.email&&!token)completeLogin(j.token,j.email);
        else if(!ok&&!token){
          const googleErrors={google_gmail_required:'برای ورود با گوگل، یک حساب جیمیل انتخاب کنید.',google_link_required:'ابتدا ایمیل را در حساب موجود تأیید کنید.'};
          msg(googleErrors[j.error]||ERR[j.error]||'ورود با گوگل انجام نشد.');
        }
      }).catch(()=>msg('اتصال به سرور برقرار نشد')).finally(()=>{$('bGoogle').disabled=false});
    }else if(!token)msg('ورود با گوگل لغو شد.');
  }
}
if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('sw.js').catch(function(){})})}
