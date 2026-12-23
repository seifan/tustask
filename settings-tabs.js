/* Account-scoped settings tabs. Preferences are stored on this device. */
(()=>{
const oldMount=window.TusTaskSettings.mount;
const colors=['#00c9ae','#3b82f6','#8b5cf6','#10b981','#f59e0b','#ec7292','#94a3b8'];
const kinds=[['todo','در انتظار شروع'],['doing','در حال انجام'],['done','تکمیل شده']];
const menu=[['account','حساب و امنیت','team'],['appearance','ظاهر و نمایش','settings'],['start','صفحه شروع','home'],['workflow','گردش کار','activity'],['reports','گزارشات','reports'],['alerts','اعلان‌ها و تمرکز','calendar'],['data','داده‌ها و همگام‌سازی','sort'],['help','راهنما و پشتیبانی','search']];
window.TusTaskSettings.mount=function(ctx){
 const state={...ctx.preferences(),tab:'account',scope:'personal',project:''};
 const p=oldMount(ctx),grid=p.querySelector('.ts-settings-grid'),original=Array.from(grid.children),profile=p.querySelector('.ts-settings-profile'),notice=p.querySelector('.ts-settings-notice');
 const d=p.ownerDocument;
 const e=(t,c,txt)=>{let n=d.createElement(t);if(c)n.className=c;if(txt!==undefined)n.textContent=txt;return n};
 const b=(label,fn,c='')=>{let x=e('button','ts-settings-action '+c,label);x.type='button';x.onclick=fn;return x};
 const ptext=(label)=>e('p','ts-settings-sub',label);
 const announce=(t,error=false)=>{notice.textContent=t;notice.dataset.error=String(error);};
 const persist=(patch)=>{try{ctx.savePreferences(patch);announce('تنظیمات در این دستگاه ذخیره شد.');return true;}catch(err){announce(err.message||'ذخیره تنظیمات انجام نشد.',true);return false;}};
 const section=(title,sub)=>{let n=e('section','ts-settings-card tab-card');n.append(e('h3','tab-title',title));if(sub)n.append(ptext(sub));return n};
 const tabbar=e('nav','pref-tabs');tabbar.setAttribute('role','tablist');tabbar.setAttribute('aria-label','دسته‌بندی تنظیمات');
 const panels=new Map(),tabBtns=new Map();
 for(const [id,label,ico] of menu){
  const pane=e('div','pref-panel');pane.id='pref-'+id;pane.setAttribute('role','tabpanel');pane.setAttribute('aria-labelledby','pref-tab-'+id);panels.set(id,pane);
  const button=b('',()=>activate(id),'pref-tab');button.id='pref-tab-'+id;button.setAttribute('role','tab');button.setAttribute('aria-controls',pane.id);button.append(ctx.icon(ico),e('span','',label));tabbar.append(button);tabBtns.set(id,button);
 }
 function activate(id){state.tab=id;for(const [k,pane] of panels)pane.hidden=k!==id;for(const [k,button] of tabBtns){button.setAttribute('aria-selected',String(k===id));button.tabIndex=k===id?0:-1;}notice.textContent='';}
 tabbar.addEventListener('keydown',ev=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(ev.key))return;let keys=menu.map(x=>x[0]),i=keys.indexOf(state.tab);i=ev.key==='Home'?0:ev.key==='End'?keys.length-1:(i+(ev.key==='ArrowLeft'?1:-1)+keys.length)%keys.length;ev.preventDefault();activate(keys[i]);tabBtns.get(keys[i]).focus();});
 panels.get('account').append(profile,original[1]);
 panels.get('appearance').append(original[0]);panels.get('alerts').append(original[2]);panels.get('data').append(original[3]);panels.get('help').append(original[4]);
 // Appearance: use CSS custom property in the prototype only.
 const look=section('رنگ و اندازه نوشته‌ها','تغییر رنگ اصلی و اندازه متن رابط برنامه');
 const swatches=e('div','pref-swatches');
 const applyLook=()=>{p.dataset.fontSize=state.font;};
 function paintColors(){swatches.replaceChildren();for(const c of colors){let x=b(state.accent===c?'✓':'',()=>{state.accent=c;applyLook();paintColors();},'pref-swatch');x.style.background=c;x.setAttribute('aria-label','رنگ '+c);x.setAttribute('aria-pressed',String(state.accent===c));swatches.append(x);}}
 const fonts=e('div','pref-segments');
 function paintFonts(){fonts.replaceChildren();for(const [v,label] of [['small','کوچک'],['normal','متوسط'],['large','بزرگ']]){let x=b(label,()=>{state.font=v;applyLook();paintFonts();});x.setAttribute('aria-pressed',String(state.font===v));fonts.append(x);}}
 paintColors();paintFonts();look.append(e('h4','','رنگ اصلی برنامه'),swatches,e('h4','','اندازه نوشته‌ها'),fonts,e('div','pref-sample','نمونه نمایش کارها — جلسه بررسی پروژه'),b('ذخیره تنظیمات',()=>persist({accent:state.accent,font:state.font}),'pref-primary'));panels.get('appearance').append(look);applyLook();
 // Home page
 const home=section('صفحه شروع برنامه','انتخاب کنید بعد از ورود کدام صفحه نمایش داده شود.');
 const homeGrid=e('div','pref-home-grid');
 function paintHome(){homeGrid.replaceChildren();for(const [v,label,ico] of [['dashboard','داشبورد','reports'],['tasks','وظایف من','tasks'],['projects','پروژه‌ها','projects']]){let x=b('',()=>{state.home=v;paintHome();},'pref-home-choice');x.setAttribute('aria-pressed',String(state.home===v));const preview=e('span','pref-mini');for(let i=0;i<4;i++)preview.append(e('i'));x.append(ctx.icon(ico),e('strong','',label),preview);homeGrid.append(x);}}
 paintHome();home.append(homeGrid,b('ذخیره صفحه شروع',()=>persist({home:state.home}),'pref-primary'));panels.get('start').append(home);
 // Report preferences
 const report=section('پیش‌فرض‌های گزارشات','شاخص‌های موردنیاز را برای هر نوع گزارش انتخاب کنید.');
 const reportGrid=e('div','pref-report-grid');
 function pick(label,values,value,change){const wrap=e('label','pref-label',label),input=e('select','pref-input');for(const [k,v] of values){let o=e('option','',v);o.value=k;input.append(o)}input.value=value;input.onchange=()=>change(input.value);wrap.append(input);return wrap;}
 const ranges=e('div','pref-report-group');ranges.append(pick('بازه زمانی پیش‌فرض',[['all','همه زمان‌ها'],['7','۷ روز گذشته'],['30','۳۰ روز گذشته'],['90','۹۰ روز گذشته']],state.reportRange,v=>state.reportRange=v),pick('تب پیش‌فرض گزارشات',[['personal','وظایف شخصی'],['project','پروژه‌ها']],state.reportTab,v=>state.reportTab=v));reportGrid.append(ranges);
 for(const [title,names,key] of [['گزارش وظایف شخصی',['نرخ تکمیل','وظایف عقب‌افتاده','زمان تمرکز','نمودار عملکرد'],'personalMetrics'],['گزارش پروژه‌ها',['پیشرفت پروژه','پیشرفت فازها','عملکرد اعضا','مراحل معوق'],'projectMetrics']]){const group=e('div','pref-report-group');group.append(e('h4','',title));names.forEach((name,i)=>{let lab=e('label','pref-check'),c=e('input');c.type='checkbox';c.checked=state[key][i];c.onchange=()=>state[key][i]=c.checked;lab.append(c,e('span','',name));group.append(lab);});reportGrid.append(group);}
 report.append(reportGrid,b('ذخیره تنظیمات گزارشات',()=>persist({reportRange:state.reportRange,reportTab:state.reportTab,personalMetrics:state.personalMetrics,projectMetrics:state.projectMetrics}),'pref-primary'));panels.get('reports').append(report);
 // Workflow mock: independent flows and a real interactive editor.
 const flow=section('مدیریت وضعیت‌های سفارشی','وضعیت‌های شخصی و برچسب‌های پروژه در همین دستگاه ذخیره می‌شوند؛ وضعیت پایه پروژه با تیم همگام می‌شود.');
 const scope=e('div','pref-segments'),scopeSelect=e('div','pref-project-select'),flowGrid=e('div','pref-flow-layout'),list=section('وضعیت‌ها'),editor=section('ایجاد وضعیت جدید');
 flowGrid.append(list,editor);flow.append(scope,scopeSelect,flowGrid);panels.get('workflow').append(flow);
 let projects=[],edit=-1,chosenColor='#8b5cf6',dragIndex=null;
 function flowKey(){return state.scope==='personal'?'personal':'project:'+state.project;}
 function items(){const k=flowKey();if(!state.flows[k])state.flows[k]=window.TusTaskPreferences.base();return state.flows[k];}
 function storeFlow(){return persist({flows:state.flows});}
 function chooseScope(s){state.scope=s;edit=-1;drawScope();drawList();drawEditor();}
 function drawScope(){scope.replaceChildren();for(const [s,title] of [['personal','وظایف شخصی'],['project','وظایف پروژه‌ای']]){let x=b(title,()=>chooseScope(s));x.setAttribute('aria-pressed',String(s===state.scope));scope.append(x);}scopeSelect.replaceChildren();if(state.scope==='project'){if(!projects.length){scopeSelect.append(ptext('پروژه‌ای در دسترس نیست.'));flowGrid.hidden=true;return;}flowGrid.hidden=false;scopeSelect.append(pick('پروژه',projects.map(p=>[String(p.id),p.title]),state.project,v=>{state.project=v;edit=-1;drawList();drawEditor();}));}else flowGrid.hidden=false;}
 function reorder(from,to){const a=items();if(from===to||from<0||to<0||to>=a.length)return;a.splice(to,0,a.splice(from,1)[0]);storeFlow();edit=-1;drawList();drawEditor();}
 function drawList(){if(state.scope==='project'&&!state.project)return;list.replaceChildren(e('h3','tab-title','وضعیت‌ها'));const table=e('div','pref-status-list');items().forEach((item,i)=>{let row=e('div','pref-status-row');row.draggable=true;row.ondragstart=()=>dragIndex=i;row.ondragover=ev=>ev.preventDefault();row.ondrop=ev=>{ev.preventDefault();if(dragIndex!==null)reorder(dragIndex,i);dragIndex=null;};let dot=e('span','pref-dot');dot.style.background=item.color;let title=e('div','pref-status-title');title.append(dot,e('strong','',item.name),e('small','',kinds.find(x=>x[0]===item.type)[1]));let ops=e('div','pref-status-ops');
 let up=b('↑',()=>reorder(i,i-1));up.disabled=i===0;up.setAttribute('aria-label','انتقال به بالا');let down=b('↓',()=>reorder(i,i+1));down.disabled=i===items().length-1;down.setAttribute('aria-label','انتقال به پایین');
 ops.append(up,down,b('ویرایش',()=>{edit=i;drawEditor();}),b('حذف',()=>{if(items().filter(x=>x.type===item.type).length===1){announce('حداقل یک وضعیت از هر نوع لازم است.');return;}if(ctx.confirm('وضعیت «'+item.name+'» حذف و وظایف آن به اولین وضعیت هم‌نوع منتقل شوند؟')){const replacement=items().find(x=>x.id!==item.id&&x.type===item.type);items().splice(i,1);if(storeFlow())ctx.replaceStatus(flowKey(),item.id,replacement.id);edit=-1;drawList();drawEditor();}},'ts-danger'));row.append(title,ops);table.append(row);});list.append(table,b('افزودن وضعیت',()=>{edit=-1;drawEditor();},'pref-primary'),ptext('با حذف وضعیت، اولین وضعیت هم‌نوع جایگزین می‌شود.'));}
 function drawEditor(){if(state.scope==='project'&&!state.project)return;let current=items()[edit];chosenColor=current?.color||'#8b5cf6';editor.replaceChildren(e('h3','tab-title',current?'ویرایش وضعیت':'ایجاد وضعیت جدید'));const name=e('input','pref-input');name.type='text';name.placeholder='مثلاً در انتظار تأیید';name.maxLength=60;name.value=current?.name||'';let type=current?.type||'doing';let label=e('label','pref-label','نام وضعیت');label.append(name);const palette=e('div','pref-swatches');const pill=e('span','pref-pill',name.value||'نمونه وضعیت');
 const update=()=>{pill.textContent=name.value.trim()||'نمونه وضعیت';pill.style.background=chosenColor+'33';pill.style.color=chosenColor;};const paint=()=>{palette.replaceChildren();for(const c of colors){let x=b(c===chosenColor?'✓':'',()=>{chosenColor=c;paint();update();},'pref-swatch');x.style.background=c;x.setAttribute('aria-label','رنگ '+c);x.setAttribute('aria-pressed',String(c===chosenColor));palette.append(x);}};name.oninput=update;paint();update();
 editor.append(label,e('h4','','رنگ وضعیت'),palette,pick('نوع وضعیت',kinds,type,v=>type=v),ptext('نوع «تکمیل شده» به عنوان وضعیت نهایی محاسبه می‌شود.'),pill,b('ذخیره وضعیت',()=>{const n=name.value.trim(),a=items();if(!n){announce('نام وضعیت را وارد کنید.');return;}if(a.some((x,i)=>i!==edit&&x.name===n)){announce('این نام قبلاً تعریف شده است.');return;}if(current&&current.type!==type){announce('نوع وضعیت موجود قابل تغییر نیست؛ وضعیت جدید ایجاد کنید.',true);return;}const v={id:current?.id||('custom-'+Date.now()+'-'+Math.random().toString(36).slice(2,9)),name:n,type,color:chosenColor};if(edit<0)a.push(v);else a[edit]=v;storeFlow();edit=-1;drawList();drawEditor();},'pref-primary'),b('انصراف',()=>{edit=-1;drawEditor();}));}
 drawScope();drawList();drawEditor();
 if(ctx.signedIn)ctx.projects().then(items=>{if(!ctx.active())return;projects=items;state.project=String(items[0]?.id||'');if(state.scope==='project'){drawScope();drawList();drawEditor();}}).catch(()=>{if(ctx.active())announce('دریافت فهرست پروژه‌ها ناموفق بود.',true);});
 grid.remove();p.prepend(tabbar);for(const pane of panels.values())p.append(pane);activate(state.tab);return p;
};
})();
