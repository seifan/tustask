const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../assets/js/roadmap-ui.js');
const task=(id,phase,start,end,status='todo',parent=null)=>({id,phase_id:phase,parent_id:parent,title:'t'+id,effective_start:start,effective_end:end,effective_status:status});

test('a category keeps its colour and an unknown one is neutral',()=>{
 const names=['خانه','کار','شخصی'];
 assert.equal(R.categoryHue(names,'كار'),'var(--c1)');
 assert.equal(R.categoryHue(names.concat('تازه'),'کار'),'var(--c1)');
 assert.equal(R.categoryHue(names,'ناشناخته'),'var(--vt-muted)');
 assert.match(R.projectHue(12),/^var\(--c[0-6]\)$/);assert.equal(R.projectHue('4'),R.projectHue(4));
});
test('lanes follow phase order, leave subtasks out and keep tasks without a phase',()=>{
 const m=R.model({project:{id:4,title:'p',progress:'37.6',due_at:'2027-01-30 00:00:00'},
  phases:[{id:2,title:'دوم',sort_order:2},{id:1,title:'اول',sort_order:1,progress:100}],
  tasks:[task(1,1,'2026-12-01','2026-12-05','done'),task(2,2,'2026-12-10','2026-12-12','doing'),task(3,2,null,null),task(4,2,'2026-12-10','2026-12-11','done',2),task(5,null,null,'2026-12-20')],
  assignment_members:[{user_id:1,username:'a',pending:0},{user_id:2,username:'b',pending:1}]});
 assert.deepEqual(m.lanes.map(l=>l.title),['اول','دوم','بدون فاز']);
 assert.deepEqual(m.lanes.map(l=>l.tasks.length),[1,1,1]);
 assert.equal(m.lanes[1].total,2);assert.equal(m.lanes[1].current,true);assert.equal(m.lanes[0].current,false);
 assert.equal(m.lanes[2].tasks[0].start,'2026-12-20');
 assert.equal(m.progress,38);assert.equal(m.end,'2027-01-30');assert.equal(m.members.length,1);
});
test('overlapping tasks use separate rows, at most three',()=>{
 const t=(start,end)=>({start,end});
 assert.deepEqual(R.rows([t('2026-01-01','2026-01-05'),t('2026-01-06','2026-01-09')]),[0,0]);
 assert.deepEqual(R.rows([t('2026-01-01','2026-01-05'),t('2026-01-05','2026-01-09'),t('2026-01-06','2026-01-07')]),[0,1,0]);
 assert.ok(Math.max(...R.rows(Array.from({length:6},()=>t('2026-01-01','2026-01-09'))))<=2);
});
test('the scale contains every date and today, and starts months on Jalali day one',()=>{
 const s=R.scale([{start:'2026-09-27',end:'2027-02-23'}],'2026-12-26');
 for(const day of ['2026-09-27','2027-02-23']){const box=s.box(day,day);assert.ok(box.left>=0&&box.left+box.width<=100.01);}
 assert.ok(s.today>0&&s.today<100);assert.ok(s.months.some(m=>m.day==='2026-12-22'&&m.label==='دی'));
 const long=R.scale([{start:'2020-01-01',end:'2030-01-01'}],'2026-12-26');
 assert.ok(long.today>0&&long.today<100);assert.equal(long.box('2020-01-01','2020-02-01'),null);
 const empty=R.scale([],'2026-12-26');assert.ok(empty.today>0&&empty.today<100);
});
test('the week strip starts today and finds the week of any day',()=>{
 assert.deepEqual(R.week('2026-12-26',0).slice(0,2),['2026-12-26','2026-12-27']);
 assert.equal(R.weekOffset('2026-12-26','2027-01-01'),0);assert.equal(R.weekOffset('2026-12-26','2027-01-02'),7);
 assert.equal(R.weekOffset('2026-12-26','2026-12-25'),-7);
 assert.ok(R.week('2026-12-26',-7).includes('2026-12-25'));
 assert.equal(R.dayName('2026-12-27','2026-12-26'),'فردا');
});
