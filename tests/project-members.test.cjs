const test=require('node:test'),assert=require('node:assert/strict');
const {summarize,filterMembers,completedDay}=require('../assets/js/project-members.js');
const tasks=[
  {id:1,title:'a',status:'done',due:'2030-01-10',completedAt:'2030-01-09 10:00:00'},
  {id:2,title:'b',status:'done',due:'2030-01-10',completedAt:'2030-01-15 10:00:00'},
  {id:3,title:'c',status:'doing',due:'2030-01-19 00:00:00'},
  {id:4,title:'d',status:'todo',due:'2030-01-20'},
  {id:5,title:'e',status:'done',milestone:true},
  {id:6,title:'f',status:'doing',due:null}
];
const assign=(user_id,...ids)=>ids.map(task_id=>({user_id,task_id}));
test('counts one member’s work from string or number ids',()=>{
  const s=summarize('7',tasks,[...assign(7,1,'2',3,4,5),...assign(8,6)],'2030-01-20');
  assert.deepEqual([s.assigned,s.done,s.doing,s.todo,s.overdue,s.percent],[4,2,1,1,1,50]);
  assert.deepEqual([s.timed,s.onTime],[2,1]);
  assert.deepEqual(s.tasks.map(t=>t.id),[3,4,1,2],'overdue first, finished last');
});
test('a member without work has no division by zero',()=>{
  const s=summarize(9,tasks,[],'2030-01-20');
  assert.deepEqual([s.assigned,s.percent],[0,0]);
});
test('reads completion times as UTC',()=>{
  const local=new Date(Date.UTC(2030,0,9,22,30));
  assert.equal(completedDay('2030-01-09 22:30:00'),[local.getFullYear(),'01',String(local.getDate()).padStart(2,'0')].join('-'));
  assert.equal(completedDay(null),null);assert.equal(completedDay('x'),null);
});
test('searches names and filters roles together',()=>{
  const people=[{username:'ali',display_name:'علی کریمی',role:'admin'},{username:'sara',role:'member'},{username:'salar',role:'viewer'}];
  const name=m=>m.display_name||m.username,find=filter=>filterMembers(people,filter,name).map(m=>m.username);
  assert.deepEqual(find({query:'علي كريمي'}),['ali']);
  assert.deepEqual(find({query:'ALI'}),['ali']);
  assert.deepEqual(find({query:'sa'}),['sara','salar']);
  assert.deepEqual(find({query:'sa',role:'viewer'}),['salar']);
  assert.equal(find({}).length,3);
});
