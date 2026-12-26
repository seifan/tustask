import assert from 'node:assert/strict';
import {createAccount} from './test-account.mjs';
import {randomBytes} from 'node:crypto';

const root=new URL(process.env.VIRATASK_TEST_URL||'http://127.0.0.1:8082');
assert.equal(root.hostname,'127.0.0.1');
const sessions={};
async function request(action,session,data={},expected=200) {
  const response=await fetch(new URL('/api.php',root),{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action,...(session?{token:sessions[session]}:{}),...data}),
    signal:AbortSignal.timeout(10000)
  });
  const result=await response.json();
  assert.equal(response.status,expected,action+' '+(result.error||''));
  return result;
}
const call=(action,session,data,expected)=>request('v2_'+action,session,data,expected);
const ids={},usernames={};
for(const name of ['creator','manager','member','outsider']) {
  const suffix=randomBytes(5).toString('hex'),username='team_'+name+'_'+suffix;
  usernames[name]=username;
  sessions[name]=await createAccount(root,username+'@example.test',randomBytes(24).toString('hex'));
  await call('profile',name,{username});
}
const directory=await call('team_directory','creator',{query:usernames.manager});
for(const name of ['creator','manager','member','outsider']) {
  // Session identities are obtained through the authenticated projects response.
  const own=await call('team_directory',name);
  ids[name]=Number(own.current_user_id);
}
assert.ok(directory.users.some(u=>Number(u.user_id)===ids.manager));
const initial=(await call('projects','creator')).projects.length;
await call('create_project','creator',{kind:'team',title:'نام نامعتبر',manager_id:999999999},400);
assert.equal((await call('projects','creator')).projects.length,initial);
const forbiddenManager=await call('create_project','creator',{
  kind:'team',title:'مدیر بدون پذیرش',manager_id:ids.manager
},400);
assert.equal(forbiddenManager.error,'manager_invite');
const {id:team_id}=await call('create_project','creator',{
  kind:'team',title:'تیم آزمایشی',description:'توضیحات آزمایشی',color:'#7858b9',icon:'code',
  members:[{user_id:ids.manager,role:'Supervisor'},{user_id:ids.member,role:'Viewer'}]
});
const {id:other}=await call('create_project','creator',{
  kind:'team',title:'تیم دوم',members:[{user_id:ids.member,role:'Supervisor'}]
});
const createdTeam=await call('team_detail','creator',{team_id});
assert.equal(Number(createdTeam.team.manager_id),ids.creator);
assert.equal(createdTeam.members.length,1);
await call('team_transfer','creator',{team_id,user_id:ids.manager},403);
// A pending invitation gives no role yet.
assert.deepEqual((await call('team_my_roles','member')).team_roles,[]);
for(const [user,team,title] of [
  ['manager',team_id,'تیم آزمایشی'],['member',team_id,'تیم آزمایشی'],['member',other,'تیم دوم']
]) {
  await call('team_detail',user,{team_id:team},403);
  const {invitations}=await call('invitations',user);
  const invitation=invitations.find(item=>item.kind==='team'&&item.title===title);
  assert.ok(invitation);
  await call('accept',user,{invitation_id:invitation.id});
}
assert.deepEqual((await call('team_my_roles','member')).team_roles,['Supervisor','Viewer']);
assert.deepEqual(await call('team_my_roles','outsider'),{workspace_role:'User',team_roles:[]});
await call('team_transfer','creator',{team_id,user_id:ids.manager});
let detail=await call('team_detail','manager',{team_id});
assert.equal(Number(detail.team.manager_id),ids.manager);
assert.equal(detail.team.description,'توضیحات آزمایشی');
assert.equal(detail.team.icon,'code');
assert.equal(detail.members.length,3);
assert.equal(detail.members.find(m=>Number(m.user_id)===ids.member).role_name,'Viewer');
assert.equal((await call('team_detail','member',{team_id:other})).members.find(m=>Number(m.user_id)===ids.member).role_name,'Supervisor');
await call('team_detail','outsider',{team_id},403);
await call('team_update','member',{team_id,title:'رد',color:'#123456',icon:'people'},403);
await call('team_delete','member',{team_id},403);
await call('team_update','manager',{team_id,title:'تیم ویرایش‌شده',description:'شرح',color:'#5477c4',icon:'design'});
await call('team_member','manager',{team_id,user_id:ids.member,role:'Member'});
await call('team_role','manager',{team_id,role_name:'Reviewer',permissions:1280});
await call('team_member','manager',{team_id,user_id:ids.member,role:'Reviewer'});
assert.equal((await call('team_detail','manager',{team_id})).members.find(m=>Number(m.user_id)===ids.member).role_name,'Reviewer');
await call('team_member','manager',{team_id,user_id:ids.member,role:'Member'});
const {id:project_id}=await call('create_project','manager',{title:'پروژه آزمایشی'});
await call('team_link','manager',{team_id,project_id});
assert.ok((await call('projects','member')).projects.some(p=>Number(p.id)===project_id));
const {id:task_id}=await call('create_task','manager',{project_id,title:'وظیفه آزمایشی',assignee_ids:[ids.member]});
assert.ok((await call('my_tasks','member')).tasks.some(t=>Number(t.id)===task_id));
await call('create_task','manager',{project_id,title:'رد',assignee_ids:[ids.outsider]},400);
const {id:selectedProject}=await call('create_project','manager',{
  title:'پروژه اعضای منتخب',team_members:[{team_id,member_ids:[ids.member]}]
});
const invite=(await call('invitations','member')).invitations.find(i=>i.title==='پروژه اعضای منتخب');
await call('accept','member',{invitation_id:invite.id});
assert.ok((await call('team_detail','manager',{team_id})).projects.some(p=>Number(p.id)===selectedProject));
await call('team_link','manager',{team_id,project_id:selectedProject,remove:true});
await call('tasks','member',{project_id:selectedProject},403);
await call('delete_project','manager',{project_id:selectedProject});
await call('team_member','manager',{team_id,user_id:ids.member,role:'remove'});
await call('tasks','member',{project_id},403);
assert.equal((await call('team_detail','member',{team_id:other})).members.find(m=>Number(m.user_id)===ids.member).role_name,'Supervisor');
detail=await call('team_detail','manager',{team_id});
assert.equal(detail.team.title,'تیم ویرایش‌شده');
assert.ok(detail.activity.some(a=>a.action==='remove_member'));
await call('team_delete','manager',{team_id});
await call('team_detail','manager',{team_id},404);
assert.ok((await call('projects','manager')).projects.some(p=>Number(p.id)===project_id));
await call('team_delete','creator',{team_id:other});
await call('delete_project','manager',{project_id});
console.log('Team completion integration checks passed');
