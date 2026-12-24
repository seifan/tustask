import assert from 'node:assert/strict';
import {createAccount} from './test-account.mjs';
import {randomBytes, randomUUID} from 'node:crypto';

const root=new URL(process.env.VIRATASK_TEST_URL||'http://127.0.0.1:8082');
assert.equal(root.hostname,'127.0.0.1');
async function request(action, auth, input={}) {
  const response=await fetch(new URL('/api.php',root),{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...(auth?{token:auth}:{}),...input}),
    signal:AbortSignal.timeout(10000)});
  return {status:response.status,data:await response.json()};
}
async function expect(action, auth, input, status=200) {
  const result=await request(action,auth,input);
  assert.equal(result.status,status,action+' returned '+result.status);
  return result.data;
}
async function account() {
  const email='focus'+randomBytes(8).toString('hex')+'@example.test';
  const password=randomBytes(24).toString('hex');
  return createAccount(root,email,password);
}
const owner=await account(), outsider=await account();
const {id:project}=await expect('v2_create_project',owner,{
  title:'Focus test',stages:[{title:'Test stage',priority:'normal',assign_self:true}]
});
const {tasks}=await expect('v2_tasks',owner,{project_id:project});
assert.equal(tasks.length,1);
const ended=Date.now()-1000;
const record={session_id:randomUUID(),phase:'focus',started_at:ended-60000,ended_at:ended,
  duration_seconds:60,context_kind:'project',project_id:project,task_id:Number(tasks[0].id)};
await expect('focus_list',null,{},401);
await expect('focus_record',outsider,record,403);
await expect('focus_record',owner,{...record,task_id:Number(tasks[0].id)+100000},403);
await expect('focus_record',owner,{...record,duration_seconds:3600},400);
await expect('focus_record',owner,record);
await expect('focus_record',owner,record);
let rows=(await expect('focus_list',owner,{})).sessions;
assert.equal(rows.length,1);assert.equal(rows[0].session_id,record.session_id);
assert.equal((await expect('focus_list',outsider,{})).sessions.length,0);
const personal={...record,session_id:randomUUID(),context_kind:'personal',personal_task_id:'task:1'};
await expect('focus_record',owner,personal);
const rest={...record,session_id:randomUUID(),phase:'short',context_kind:'free'};
await expect('focus_record',owner,rest);
await expect('focus_record',owner,{...rest,session_id:randomUUID(),context_kind:'project'},400);
rows=(await expect('focus_list',owner,{})).sessions;
assert.equal(rows.length,3);
console.log('Focus API isolation, validation and idempotency passed.');
