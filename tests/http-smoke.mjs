// Run ONLY against a disposable database/site, with ALLOW_REGISTER=true.
import assert from 'node:assert/strict';
import {createAccount} from './test-account.mjs';
import {randomBytes} from 'node:crypto';
if(process.env.VIRATASK_TEST_ONLY!=='1'||!process.env.VIRATASK_TEST_URL)
  throw new Error('Use VIRATASK_TEST_ONLY=1 and VIRATASK_TEST_URL for an isolated test installation; never production.');
const url=new URL('api.php',process.env.VIRATASK_TEST_URL.endsWith('/')?process.env.VIRATASK_TEST_URL:process.env.VIRATASK_TEST_URL+'/');
if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname))
  throw new Error('Safety guard: automated smoke tests may only target a loopback disposable installation.');
const suffix=randomBytes(5).toString('hex');
const owner='test_owner_'+suffix, member='test_member_'+suffix, viewer='test_viewer_'+suffix;
const pass='test-only-'+randomBytes(12).toString('hex');
async function req(action,payload={},token,expected=200){
  const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...payload,...(token?{token}:{})})});
  let data;try{data=await res.json()}catch{throw Error(action+': non-JSON response '+res.status)}
  assert.equal(res.status,expected,action+': '+JSON.stringify(data));
  return data;
}
const a=await createAccount(url,owner+'@example.test',pass);
const b=await createAccount(url,member+'@example.test',pass);
const c=await createAccount(url,viewer+'@example.test',pass);
assert.ok(a&&b&&c);
const login=(await req('login',{email:owner+'@example.test',password:pass})).token;
assert.ok(login);
const personal=[{id:'one',title:'وظیفه تستی',status:'todo',cat:'کار',steps:[]}];
assert.equal((await req('load',{},a)).rev,0);
assert.equal((await req('save',{data:personal,rev:0},a)).rev,1);
assert.deepEqual((await req('load',{},login)).data,personal);
await req('save',{data:[],rev:0},login,409);
// Two sessions emulate phone and desktop: changes travel both ways and stale writes fail.
const changed=[{...personal[0],title:'ویرایش از دستگاه دوم'}];
assert.equal((await req('save',{data:changed,rev:1},login)).rev,2);
assert.deepEqual((await req('load',{},a)).data,changed);
await req('save',{data:personal,rev:1},a,409);
assert.equal((await req('load',{},b)).rev,0,'personal data remains private to its owner');
assert.equal((await req('save',{data:personal,rev:2},a)).rev,3);
assert.deepEqual((await req('load',{},login)).data,personal);
await req('v2_profile',{username:owner},a);
await req('v2_profile',{username:member},b);
await req('v2_profile',{username:viewer},c);
const exact=(await req('v2_team_directory',{query:member},a)).users;
assert.ok(exact.some(u=>u.username===member),'an exact username can be found before joining a team');
assert.ok(!(await req('v2_team_directory',{query:'test_member_'},a)).users.some(u=>u.username===member),'an unrelated account cannot be found by a partial query');
const project=Number((await req('v2_create_project',{kind:'project',title:'پروژه آزمایشی'},a)).id);
assert.ok(project);
await req('v2_tasks',{project_id:project},b,403);
const invite=(await req('v2_invite',{project_id:project,username:member,role:'member'},a)).id;
assert.ok((await req('v2_invitations',{},b)).invitations.some(i=>Number(i.id)===Number(invite)));
await req('v2_accept',{invitation_id:Number(invite)},b);
const members=(await req('v2_members',{project_id:project},a)).members;
const memberId=Number(members.find(m=>m.username===member).user_id);
assert.ok(memberId);
await req('v2_create_task',{project_id:project,title:'مرحله آزمایشی',assignee_ids:[memberId]},a);
const task=Number((await req('v2_tasks',{project_id:project},a)).tasks[0].id);
assert.ok((await req('v2_my_tasks',{},b)).tasks.some(t=>Number(t.id)===task));
await req('v2_status',{task_id:task,status:'done'},b);
assert.equal((await req('v2_tasks',{project_id:project},a)).tasks[0].status,'done');
assert.ok(Array.isArray((await req('v2_notifications',{},b)).notifications));
const team=Number((await req('v2_create_project',{kind:'team',title:'تیم آزمایشی',members:[{user_id:memberId,role:'Member'}]},a)).id);
assert.ok(team);
// Team membership needs the person's consent: they are invited and join on acceptance.
await req('v2_team_detail',{team_id:team},b,403);
const teamInvite=(await req('v2_invitations',{},b)).invitations.find(i=>i.kind==='team');
assert.ok(teamInvite);
await req('v2_accept',{invitation_id:Number(teamInvite.id)},b);
const teamInfo=await req('v2_team_detail',{team_id:team},b);
assert.ok(teamInfo.members.some(m=>Number(m.user_id)===memberId));
assert.ok((await req('v2_team_directory',{query:'test_member_'},a)).users.some(u=>u.username===member),'partial search finds a consenting teammate');
await req('v2_team_member',{team_id:team,username:viewer,role:'Viewer'},b,403);
const viewInvite=await req('v2_team_member',{team_id:team,username:viewer,role:'Viewer'},a);
assert.ok(viewInvite.invited&&viewInvite.invitation_id);
await req('v2_team_detail',{team_id:team},c,403);
await req('v2_team_member',{team_id:team,username:viewer,role:'Viewer'},a,409);
await req('v2_accept',{invitation_id:Number(viewInvite.invitation_id)},c);
assert.equal(Number((await req('v2_team_detail',{team_id:team},c)).permissions),1024);
// Link a project to the team. Viewer can read, but cannot create or edit stages.
await req('v2_team_link',{team_id:team,project_id:project},a);
assert.equal((await req('v2_tasks',{project_id:project},c)).tasks.length,1);
await req('v2_create_task',{project_id:project,title:'مرحله غیرمجاز'},c,403);
await req('v2_status',{task_id:task,status:'todo'},c,403);
// Assign through the team draft, before and after the team's project invitation is accepted.
const delegated=Number((await req('v2_create_project',{kind:'project',title:'پروژهٔ تفویض تیمی',team_members:[{team_id:team,member_ids:[memberId]}],stages:[{title:'مرحله تیمی',assign_self:false,assignee_usernames:[],team_assignee_ids:[memberId]}]},a)).id);
await req('v2_tasks',{project_id:delegated},b,403);
const delegatedInvite=(await req('v2_invitations',{},b)).invitations.find(i=>i.kind==='project'&&i.title==='پروژهٔ تفویض تیمی');
assert.ok(delegatedInvite);
await req('v2_accept',{invitation_id:Number(delegatedInvite.id)},b);
const delegatedTask=Number((await req('v2_tasks',{project_id:delegated},a)).tasks[0].id);
assert.ok((await req('v2_my_tasks',{},b)).tasks.some(x=>Number(x.id)===delegatedTask));
await req('v2_tasks',{project_id:delegated},c,403);
await req('v2_status',{task_id:delegatedTask,status:'done'},b);
assert.equal((await req('v2_tasks',{project_id:delegated},a)).tasks[0].status,'done');
const ended=Date.now()-1000;
const session={session_id:'test_'+suffix+'_focus',phase:'focus',started_at:ended-60000,ended_at:ended,duration_seconds:60,context_kind:'personal',personal_task_id:'one'};
await req('focus_record',session,a);
await req('focus_record',session,a); // idempotency
assert.equal((await req('focus_list',{},a)).sessions.filter(s=>s.session_id===session.session_id).length,1);
assert.equal((await req('focus_list',{},b)).sessions.length,0);
// Failed logins are limited per account per hour (LOGIN_MAX_FAILURES_PER_ACCOUNT, default 10).
// A successful login gives its attempt back; once over the limit even the right password is refused.
const limit=Number(process.env.VIRATASK_TEST_LOGIN_LIMIT||10);
for(let i=1;i<limit;i++)await req('login',{email:owner+'@example.test',password:'wrong-'+pass},undefined,401);
assert.ok((await req('login',{email:owner+'@example.test',password:pass})).token);
await req('login',{email:owner+'@example.test',password:'wrong-'+pass},undefined,401);
await req('login',{email:owner+'@example.test',password:pass},undefined,429);
await req('load',{},a); // existing sessions are unaffected by login throttling
await req('logout',{},a);
await req('load',{},a,401);
console.log('HTTP smoke checks passed: authentication, login throttling, two-session sync, directory search, project/team invitation and delegation, viewer access, assignment, notices and focus.');
console.log('Test accounts and records remain in the disposable database. Do not reuse it for production.');
