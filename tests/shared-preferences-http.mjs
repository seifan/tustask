// Requires a disposable, migrated loopback installation and seeded test accounts/project/task.
// Tokens are provided via environment variables, never logged. This test mutates the test data.
import assert from 'node:assert/strict';
if(process.env.VIRATASK_TEST_ONLY!=='1'||!process.env.VIRATASK_TEST_URL)throw Error('Disposable test environment required.');
const url=new URL('api.php',process.env.VIRATASK_TEST_URL.replace(/\/?$/,'/'));
if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname))throw Error('Only loopback allowed.');
const {PREF_OWNER_TOKEN:a,PREF_OWNER_SECOND_TOKEN:a2,PREF_MEMBER_TOKEN:b,PREF_OUTSIDER_TOKEN:c,PREF_PROJECT_ID:pid,PREF_TASK_ID:tid}=process.env;
const project_id=Number(pid),task_id=Number(tid);
if(!a||!a2||!b||!c||!project_id||!task_id)throw Error('Seeded owner (2 sessions), assigned member, outsider, project and leaf task required.');
async function req(action,token,payload={},status=200){const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,token,...payload})});assert.equal(response.status,status,action);return response.json();}
const base=[{id:'todo',name:'Todo',type:'todo',color:'#94a3b8'},{id:'doing',name:'Doing',type:'doing',color:'#3b82f6'},{id:'done',name:'Done',type:'done',color:'#10b981'}];
const review={id:'review-'+Date.now(),name:'Review',type:'doing',color:'#8b5cf6'};
const p={accent:'#00c9ae',theme:'dark',font:'large',home:'tasks',reportRange:'7',reportTab:'personal',personalMetrics:[true,false,true,true],projectMetrics:[true,true,true,true],personalWorkflow:[...base,review]};
const first=await req('preferences_get',a),other=await req('preferences_get',b);
const saved=await req('preferences_save',a,{preferences:p,revision:first.revision});
assert.equal(saved.revision,first.revision+1);
assert.deepEqual((await req('preferences_get',a2)).preferences,p);
assert.deepEqual(await req('preferences_get',b),other);
await req('preferences_save',a2,{preferences:p,revision:first.revision},409);
const wf=await req('project_workflow_get',a,{project_id});
assert.equal(wf.can_manage,true);
await req('project_workflow_get',c,{project_id},403);
await req('project_workflow_save',b,{project_id,workflow:[...base,review],revision:wf.revision},403);
const wsave=await req('project_workflow_save',a,{project_id,workflow:[...base,review],revision:wf.revision});
assert.ok((await req('project_workflow_get',b,{project_id})).workflow.some(x=>x.id===review.id));
await req('project_workflow_save',a,{project_id,workflow:base,revision:wf.revision},409);
await req('v2_status',b,{task_id,status:'doing',custom_status_id:review.id});
const after=await req('project_structure_get',a,{project_id});
assert.equal(after.tasks.find(t=>Number(t.id)===task_id).custom_status_id,review.id);
assert.equal(after.tasks.find(t=>Number(t.id)===task_id).status,'doing');
assert.equal((await req('v2_my_tasks',b)).tasks.find(t=>Number(t.id)===task_id).custom_status_id,review.id);
await req('v2_status',b,{task_id,status:'done',custom_status_id:review.id},409);
await req('project_workflow_save',a,{project_id,workflow:base,revision:after.project.schedule_revision});
assert.equal((await req('project_structure_get',a,{project_id})).tasks.find(t=>Number(t.id)===task_id).custom_status_id,'doing');
console.log('Shared preferences and project workflow checks passed.');
