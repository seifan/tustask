import assert from 'node:assert/strict';
const root=new URL(process.env.VIRATASK_TEST_URL || 'http://127.0.0.1:8082');
assert.equal(root.hostname,'127.0.0.1');
const tokens={};
async function request(action,name,input={},expected=200){
  const response=await fetch(new URL('/api.php',root),{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({action,token:tokens[name],...input}),
    signal:AbortSignal.timeout(10000)});
  const data=await response.json();
  assert.equal(response.status,expected,JSON.stringify({action,data}));
  return data;
}
for(const name of ['alberto','ali','reza']){
  tokens[name]=(await request('login',null,{email:name,password:'fixture-password'})).token;
}
const owner=await request('v2_team_users','alberto');
assert.equal(owner.workspace_role,'Owner');
const ali=owner.accounts.find(a=>a.username==='ali');
await request('v2_team_workspace_role','alberto',{user_id:ali.user_id,role:'Admin'});
const admin=await request('v2_team_users','ali');
assert.equal(admin.workspace_role,'Admin');
assert.ok(admin.accounts.length>=3);
await request('v2_team_workspace_role','ali',{user_id:ali.user_id,role:'Owner'},403);
assert.ok(admin.activity.some(a=>a.action==='change_role'&&a.entity_id==ali.user_id));
console.log('Workspace role checks passed');
