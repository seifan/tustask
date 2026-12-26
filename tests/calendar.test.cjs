const test=require('node:test'),assert=require('node:assert/strict'),c=require('../assets/js/calendar-ui.js');
const d=s=>c.parseDate(s);
test('Persian month rows align Saturday to Friday and include adjacent days',()=>{
 const days=c.monthDays(d('2026-12-24'));assert.equal(days[0].getDay(),6);assert.equal(days.at(-1).getDay(),5);assert.equal(days.length,35);assert.deepEqual(c.parts(d('2026-12-24')),{month:10,day:3,year:1405});assert.equal(c.iso(c.monthStart(days[10])),'2026-12-22');
 assert.equal(c.monthDays(d('2025-03-21')).length,42);
});
test('Esfand leap day and Persian new year transition',()=>{
 assert.deepEqual(c.parts(d('2025-03-20')),{month:12,day:30,year:1403});assert.equal(c.iso(c.nextMonth(d('2025-03-20'))),'2025-03-21');
 assert.equal(c.iso(c.monthShift(d('2025-03-21'),-1)),'2025-02-19');assert.equal(c.iso(c.monthShift(d('2027-03-20'),1)),'2027-03-21');
});
test('date validation, local date-only semantics, and end-of-day project deadlines',()=>{
 assert.equal(c.parseDate('2026-02-31'),null);assert.equal(c.parseDate(''),null);
 assert.deepEqual(c.taskDate({due_at:'2026-12-24 23:59:59',reminderAt:'2026-12-23T09:00'}),{date:'2026-12-24',time:'',kind:'due'});
 assert.deepEqual(c.taskDate({reminderAt:'2026-12-24T11:30'}),{date:'2026-12-24',time:'11:30',kind:'reminder'});
 assert.equal(c.taskDate({occurrenceAt:'2026-12-24'}).date,'2026-12-24');
});
test('scope, project, priority, status filters and group sort',()=>{
 const tasks=[{id:1,personal:true,pri:3,status:'todo',reminderAt:'2026-12-24T12:00'},{id:2,project:{id:5},priority:'urgent',status:'doing',due_at:'2026-12-24 08:00:00'},{id:3,project:{id:6},priority:'important',status:'done'},{id:4,personal:true,pri:0,status:'todo'}];
 assert.deepEqual(c.filtered(tasks,{scope:'project',project:'5',priority:'urgent',status:'doing'}).map(x=>x.id),[2]);
 assert.deepEqual(c.filtered(tasks,{priority:'high'}).map(x=>x.id),[2]);
 assert.deepEqual(c.group(tasks).get('2026-12-24').map(x=>x.id),[2,1]);assert.equal(c.group(tasks).get('').length,2);
 assert.equal(c.tone(tasks[0],'2026-12-24'),'urgent');assert.equal(c.tone({...tasks[1],priority:'normal'},'2026-12-24'),'due');
});
class N{
 constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.parent=null;this.dataset={};this.attrs={};this.className='';this.textContent='';this.hidden=false;this.value='';}
 append(...nodes){for(const n of nodes){n.remove();n.parent=this;this.children.push(n);}}
 prepend(n){n.remove();n.parent=this;this.children.unshift(n);}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}}
 replaceChildren(...nodes){for(const n of this.children)n.parent=null;this.children=[];this.append(...nodes);}
 setAttribute(k,v){this.attrs[k]=String(v);}focus(){this.ownerDocument.activeElement=this;}
 all(f){return [...(f(this)?[this]:[]),...this.children.flatMap(n=>n.all(f))];}
 querySelector(s){const match=/^\[data-(\w+)="([^"]*)"\](?: (\.[\w-]+))?$/.exec(s);if(match){const n=this.all(x=>x.dataset[match[1]]===match[2])[0];return match[3]?n?.querySelector(match[3]):n;}return this.all(n=>n.className.split(' ').includes(s.slice(1)))[0]||null;}
}
function setup(){
 const doc={createElement:t=>new N(t,doc)},panel=doc.createElement('main'),title=doc.createElement('h2');title.textContent='تقویم کاری';panel.append(title);
 const today=c.iso(new Date()),personal=[{id:'p',title:'Personal',personal:true,status:'todo',pri:1,reminderAt:today+'T10:00'},{id:'u',title:'Undated',personal:true,status:'todo'}],remote=[{id:'r',title:'Shared',project:{id:9,title:'Project'},status:'doing',custom_status_name:'Review',priority:'urgent',due_at:today+' 23:59:59'}];
 let created,opened,refreshed=0,active=true;
 const ui=c.mount({panel,titleNode:title,active:()=>active,personal:()=>personal,statusNames:{todo:'انتظار',doing:'در حال انجام'},icon:()=>doc.createElement('svg'),create:day=>created=day,open:t=>opened=t.id,refresh:async()=>refreshed++});
 ui.update({items:[...personal,...remote],projects:[{id:9,title:'Project'}]});
 return {panel,ui,today,personal,remote,created:()=>created,opened:()=>opened,refreshed:()=>refreshed,stop:()=>active=false,
 cls:k=>panel.all(n=>n.className.split(' ').includes(k)),mode:k=>panel.all(n=>n.dataset.mode===k&&n.tagName==='button')[0]};
}
test('calendar renders actual events, day agenda, and callback actions',async()=>{
 const t=setup();assert.equal(t.cls('tt-cal-cell').length%7,0);assert.equal(t.cls('tt-cal-agenda-row').length,2);assert.equal(t.cls('tt-cal-event').length,2);
 t.cls('tt-cal-add')[0].onclick();assert.equal(t.created(),t.today);
 t.cls('tt-cal-event')[0].onclick();assert.equal(t.opened(),'p');
 const refresh=t.panel.all(n=>n.attrs['aria-label']==='به‌روزرسانی تقویم')[0];await refresh.onclick();assert.equal(t.refreshed(),1);
 assert.ok(t.panel.all(n=>n.textContent==='Review').length);
});
test('all four views and filters work; no-date tasks are visible in list',()=>{
 const t=setup();t.mode('week').onclick();assert.equal(t.cls('tt-cal-cell').length,7);
 t.mode('day').onclick();assert.equal(t.cls('tt-cal-agenda-row').length,2);assert.equal(t.cls('tt-cal-agenda')[0].hidden,true);
 t.mode('list').onclick();assert.ok(t.panel.all(n=>n.textContent==='Undated').length);
 const scope=t.panel.all(n=>n.attrs['aria-label']==='نوع وظیفه')[0];scope.value='project';scope.onchange();assert.equal(t.cls('tt-cal-agenda-row').length,1);assert.equal(t.panel.all(n=>n.textContent==='Personal').length,0);
 t.mode('month').onclick();assert.equal(t.cls('tt-cal-agenda')[0].hidden,false);assert.equal(t.cls('tt-cal-event').length,1);
});
test('selected day and today navigation use real date; stale view ignored',()=>{
 const t=setup(),other=c.iso(c.offset(d(t.today),1));
 // The next day is always in the displayed grid, unless today is its final Friday.
 const day=t.panel.querySelector('[data-day="'+other+'"] .tt-cal-day-select');
 if(day){day.onclick();t.cls('tt-cal-add')[0].onclick();assert.equal(t.created(),other);}
 t.cls('tt-cal-today')[0].onclick();t.cls('tt-cal-add')[0].onclick();assert.equal(t.created(),t.today);
 t.stop();t.ui.update({items:[],projects:[]});assert.equal(t.cls('tt-cal-event').length,2);
});
