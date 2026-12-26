import assert from 'node:assert/strict';

const url=new URL('/api.php',process.env.VIRATASK_TEST_URL);
assert.equal(url.hostname,'127.0.0.1');
const tokens={reviewer:'a',assignee:'b',viewer:'c',outsider:'d'};
const project_id=9000, task_id=9001;

async function call(action,actor,input={},status=200) {
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    action,token:tokens[actor].repeat(64),project_id,task_id,...input
  }),signal:AbortSignal.timeout(15000)});
  const data=await response.json();
  assert.equal(response.status,status,action+' '+JSON.stringify(data));
  return data;
}
const details=(actor='assignee')=>call('project_approval_get',actor);
const review=async(operation,actor,input={},status=200)=>call('project_approval_review',actor,{
  revision:(await details()).revision,operation,...input
},status);
const settings={enabled:true,reviewer_id:1,phases:[0],
  statuses:[{id:'custom_fix',name:'اصلاح',color:'#ee8844'},{id:'custom_next',name:'مرحله بعد',color:'#123456'}],
  approve:'done',reject:'custom_fix'};
const save=async(actor,changes={},status=200)=>call('project_approval_save',actor,{
  ...settings,...changes,revision:(await details()).revision
},status);

await save('assignee',{},403);
await save('reviewer',{reviewer_id:3},400);
await save('reviewer');
await call('project_approval_get','outsider',{},403);
await review('submit','viewer',{},403);
await review('submit','assignee',{},409);
await review('start','assignee');
assert.equal((await call('v2_status','reviewer',{status:'done'},409)).error,'approval_required');
assert.equal((await call('project_task_progress','assignee',{progress:100,revision:(await details()).revision},409)).error,'approval_required');
assert.equal((await call('project_structure_save','reviewer',{
  entity:'task',id:task_id,data:{status:'done'},revision:(await details()).revision
},409)).error,'approval_required');

await review('submit','assignee');
let data=await details('reviewer');
assert.equal(data.pending,true);
assert.equal(data.can_decide,true);
assert.equal(data.task.status,'doing');
assert.equal((await call('project_approval_queue','reviewer')).tasks[0].id,task_id);
assert.equal((await call('project_approval_queue','assignee')).tasks.length,0);
assert.equal((await call('v2_notifications','reviewer')).notifications[0].kind,'approval_requested');
const first=Number(data.history[0].id);
await review('submit','assignee',{},409);
await review('approve','assignee',{review_id:first},403);
await review('reject','reviewer',{review_id:first,reason:'  '},400);
await call('v2_status','assignee',{status:'todo'},409);
await review('reject','reviewer',{review_id:first,reason:'اصلاح مستندات'});
data=await details();
assert.equal(data.can_submit,true);
assert.equal(data.history[0].reason,'اصلاح مستندات');
assert.ok(data.history[0].decided_at);
assert.equal((await call('v2_notifications','assignee')).notifications[0].kind,'approval_rejected');

await review('submit','assignee');
data=await details();
const second=Number(data.history[0].id);
assert.notEqual(first,second);
await review('approve','reviewer',{review_id:first},409);
const attempt={review_id:second,operation:'approve',revision:(await details()).revision};
const attempts=await Promise.all([1,2].map(()=>fetch(url,{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    action:'project_approval_review',token:tokens.reviewer.repeat(64),project_id,task_id,...attempt
  })
})));
assert.deepEqual(attempts.map(response=>response.status).sort(),[200,409]);
data=await details();
assert.equal(data.task.status,'done');
assert.deepEqual(data.history.map(entry=>entry.decision),['approved','rejected']);
assert.equal((await call('v2_notifications','assignee')).notifications.filter(entry=>entry.kind==='approval_approved').length,1);
assert.equal((await call('project_approval_queue','reviewer')).tasks.length,0);
await review('approve','reviewer',{review_id:second},409);
console.log('PASS start, API guards, review queue, notifications, rejection, resubmission and concurrent duplicate decision');

await call('v2_status','assignee',{status:'todo'});
await save('reviewer',{approve:'custom_next',reject:'todo'});
await review('start','assignee');
await review('submit','assignee');
await review('reject','reviewer',{review_id:Number((await details()).history[0].id),reason:'بازبینی'});
assert.equal((await details()).task.status,'todo');
await review('start','assignee');
await review('submit','assignee');
const third=Number((await details()).history[0].id);
await save('reviewer',{approve:'done'});
await review('approve','reviewer',{review_id:third});
data=await details();
assert.equal(data.task.status,'doing');
assert.equal(data.can_finish,true);
await review('finish','assignee');
assert.equal((await details()).task.status,'done');
await call('v2_status','assignee',{status:'todo'});
await call('v2_status','assignee',{status:'done'},409);
await save('reviewer',{enabled:false});
await call('v2_status','assignee',{status:'done'});
assert.equal((await details()).task.status,'done');
await call('v2_status','assignee',{status:'todo'});
console.log('PASS custom route snapshot, restart, completion after approval, reopening and disabled workflow');

const structured=async(action,input,status=200)=>call(action,'reviewer',{
  revision:(await details()).revision,...input
},status);
const composite=(await structured('project_structure_save',{
  entity:'task',data:{title:'Approval checklist',assignee_ids:[2]}
})).id;
const checklist=(await structured('project_checklist_save',{task_id:composite,title:'Verify'})).id;
await save('reviewer',{phases:[],stages:[composite]});
await structured('project_checklist_save',{task_id:composite,item_id:checklist,is_done:true});
const readComposite=()=>call('project_approval_get','assignee',{task_id:composite});
assert.equal((await readComposite()).task.status,'doing');
await review('submit','assignee',{task_id:composite});
await structured('project_checklist_save',{task_id:composite,item_id:checklist,is_done:false},409);
await review('approve','reviewer',{task_id:composite,review_id:Number((await readComposite()).history[0].id)});
assert.equal((await readComposite()).task.status,'done');
await save('reviewer',{enabled:false});
await structured('project_structure_delete',{entity:'task',id:composite,confirm:true});
console.log('PASS stage-specific approval, derived checklist completion and protection of pending work');

// A waiting request must never depend on one reviewer who can no longer decide.
const access=role=>call('v2_member_access','reviewer',{user_id:3,role});
const notices=async(actor,kind)=>(await call('v2_notifications',actor)).notifications.filter(entry=>entry.kind===kind);
const withdraw=async(actor,status=200,review_id)=>review('withdraw',actor,
  {review_id:review_id??Number((await details()).history[0].id)},status);
await access('member');
await save('reviewer',{reviewer_id:3});
await review('start','assignee');
await review('submit','assignee');
assert.equal((await details('reviewer')).reviewer_lost,false);
await access('viewer');
data=await details('reviewer');
assert.equal(data.pending,true);
assert.equal(data.reviewer_lost,true);
assert.equal(data.can_withdraw,true);
assert.equal((await details('viewer')).can_withdraw,false);
const lost=await notices('reviewer','approval_reviewer_lost');
assert.equal(lost.length,1);
assert.equal(Number(JSON.parse(lost[0].payload).task_id),task_id);
await withdraw('viewer',403);
await withdraw('assignee',409,first);
const historyLength=data.history.length;
await withdraw('assignee');
data=await details();
assert.equal(data.pending,false);
assert.equal(data.can_submit,true);
assert.equal(data.history.length,historyLength-1);
await withdraw('assignee',409,first);
assert.equal((await review('submit','assignee',{},409)).error,'invalid_reviewer');
console.log('PASS lost reviewer notice and withdrawal by the requester');

await save('reviewer');
await review('submit','assignee');
await access('member');
assert.equal((await save('reviewer',{reviewer_id:3})).unmoved,0);
assert.equal((await call('project_approval_queue','viewer')).tasks[0].id,task_id);
assert.equal((await call('project_approval_queue','reviewer')).tasks.length,0);
assert.equal((await notices('viewer','approval_requested')).length,2);
const moved=Number((await details()).history[0].id);
await review('approve','reviewer',{review_id:moved},403);
// Saving again without a new reviewer sends no second request, and nobody may review their own work.
await save('reviewer',{reviewer_id:3});
assert.equal((await notices('viewer','approval_requested')).length,2);
assert.equal((await save('reviewer',{reviewer_id:2})).unmoved,1);
await review('approve','assignee',{review_id:moved},403);
await withdraw('reviewer');
assert.equal((await notices('assignee','approval_withdrawn')).length,1);
await save('reviewer',{reviewer_id:3});
await review('submit','assignee');
await review('approve','viewer',{review_id:Number((await details()).history[0].id)});
assert.equal((await details()).task.status,'done');
await access('viewer');
assert.equal((await notices('reviewer','approval_reviewer_lost')).length,1);
await call('v2_status','assignee',{status:'todo'});
await save('reviewer',{enabled:false});
console.log('PASS reviewer change moves waiting requests, except to the requester, and withdrawal by an admin');
