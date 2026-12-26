const test=require('node:test'),assert=require('node:assert/strict');
const {group,overdue,lockReason}=require('../assets/js/assigned-tasks.js');
const now=new Date(2026,11,24,15,0),t=(id,extra)=>({id,title:'t'+id,project_id:1,project_title:'ب',status:'todo',priority:'normal',due_at:null,...extra});
test('a task is overdue only after its due day, using subtask dates when later',()=>{
 assert.equal(overdue(t(1,{due_at:'2026-12-24 00:00:00'}),now),false);
 assert.equal(overdue(t(1,{due_at:'2026-12-23 23:59:59'}),now),true);
 assert.equal(overdue(t(1,{due_at:'2026-12-23',status:'done'}),now),false);
 assert.equal(overdue(t(1,{due_at:'2026-12-01',effective_due:'2026-12-30'}),now),false);
 assert.equal(overdue(t(1),now),false);
});
test('groups by project, status and priority with finished tasks last and closed',()=>{
 const tasks=[t(1),t(2,{project_id:2,project_title:'الف',priority:'urgent'}),t(3,{status:'done'}),t(4,{due_at:'2026-12-01',status:'doing'}),t(5,{due_at:'2027-01-01'})];
 const keys=mode=>group(tasks,mode,now).map(g=>g.key+':'+g.tasks.map(x=>x.id));
 assert.deepEqual(keys('project'),['2:2','1:4,5,1','done:3']);
 assert.deepEqual(keys('status'),['todo:5,2,1','doing:4','done:3']);
 assert.deepEqual(keys('priority'),['urgent:2','normal:4,5,1','done:3']);
 assert.equal(group(tasks,'project',now).at(-1).closed,true);
});
test('status is locked with a reason when the server would refuse the change',()=>{
 assert.equal(lockReason(t(1,{blocked:0,project_archived:0,can_complete:true})),'');
 for(const extra of [{blocked:1},{has_children:true},{project_archived:1},{can_complete:false}])assert.ok(lockReason(t(1,extra)));
});
