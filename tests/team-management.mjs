import assert from 'node:assert/strict';

const root = new URL(process.env.VIRATASK_TEST_URL || 'http://127.0.0.1:8082');
assert.equal(root.hostname, '127.0.0.1');
const tokens = new Map();
async function request(action, account, input = {}, expected = 200) {
  const response = await fetch(new URL('/api.php', root), {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({action, token: tokens.get(account), ...input}),
    signal: AbortSignal.timeout(10000)
  });
  const data = await response.json();
  assert.equal(response.status, expected, JSON.stringify({action, account, data}));
  return data;
}
const call = (action, account, input, expected) => request('v2_' + action, account, input, expected);
for (const name of ['alberto', 'ALI', 'REZA', 'HUSSEIN', 'outsider']) {
  const {token} = await request('register', null, {email:name.toLowerCase(), password:'fixture-password'});
  tokens.set(name, token);
  await call('profile', name, {username:name});
}
const {id:team_id} = await call('create_project', 'alberto', {title:'تیم طراحی سایت', kind:'team'});
const {id:other} = await call('create_project', 'alberto', {title:'تیم دوم', kind:'team'});
for (const name of ['ALI', 'REZA', 'HUSSEIN']) {
  const invite=await call('team_member', 'alberto', {team_id, username:name, role:'Member'});
  assert.equal(invite.invited,true);
  await call('team_detail', name, {team_id},403);
  await call('accept', name, {invitation_id:invite.invitation_id});
}
const supervisorInvite=await call('team_member', 'alberto', {team_id:other, username:'ALI', role:'Supervisor'});
assert.equal(supervisorInvite.invited,true);
await call('accept', 'ALI', {invitation_id:supervisorInvite.invitation_id});
const detail = await call('team_detail', 'alberto', {team_id});
const ali = detail.members.find(m => m.username === 'ali');
const reza = detail.members.find(m => m.username === 'reza');
await call('team_member', 'alberto', {team_id, user_id:ali.user_id, role:'Supervisor'});
await call('team_member', 'ALI', {team_id, user_id:reza.user_id, role:'Team Manager'}, 403);
await call('team_workspace_role', 'ALI', {user_id:reza.user_id, role:'Admin'}, 403);
await call('team_role', 'alberto', {team_id, role_name:'Reviewer', permissions:1280});
await call('team_member', 'alberto', {team_id, user_id:reza.user_id, role:'Reviewer'});
const {id:project_id} = await call('create_project', 'alberto', {title:'پروژه آزمایشی'});
await call('team_link', 'alberto', {team_id, project_id});
assert.ok((await call('projects', 'ALI')).projects.some(p => p.id == project_id));
assert.ok((await call('members', 'alberto', {project_id})).members.some(m => m.user_id == ali.user_id && m.inherited));
const {id:task_id} = await call('create_task', 'alberto', {project_id, title:'مرحله آزمایشی', assignee_ids:[ali.user_id]});
assert.ok((await call('my_tasks', 'ALI')).tasks.some(t => t.id == task_id));
await call('tasks', 'outsider', {project_id}, 403);
const {id:invitation_id} = await call('invite', 'alberto', {project_id, username:'REZA'});
await call('accept', 'REZA', {invitation_id});
await call('team_member', 'alberto', {team_id, user_id:ali.user_id, role:'remove'});
await call('tasks', 'ALI', {project_id}, 403);
assert.ok(!(await call('my_tasks', 'ALI')).tasks.some(t => t.id == task_id));
await call('tasks', 'REZA', {project_id});
await call('project_archive', 'outsider', {project_id, archived:true}, 403);
await call('project_archive', 'alberto', {project_id, archived:true});
await call('create_task', 'alberto', {project_id, title:'blocked'}, 409);
await call('project_archive', 'alberto', {project_id, archived:false});
await call('team_member', 'alberto', {team_id, user_id:reza.user_id, role:'Reviewer', active:false});
await call('team_member', 'alberto', {team_id, user_id:reza.user_id, role:'Reviewer', active:true});
const activity = (await call('team_detail', 'alberto', {team_id})).activity;
for (const action of ['create','add_member','change_member','link_project','remove_member'])
  assert.ok(activity.some(a => a.action === action), action);
const hussein=detail.members.find(m=>m.username==='hussein');
const selected=await call('create_project','alberto',{
  title:'پروژه با انتخاب عضو',team_members:[{team_id,member_ids:[hussein.user_id*1]}],
  stages:[{title:'مرحله منتخب',team_assignee_ids:[hussein.user_id*1]}]
});
const invite=(await call('invitations','HUSSEIN')).invitations.find(i=>i.title==='پروژه با انتخاب عضو');
await call('accept','HUSSEIN',{invitation_id:invite.id});
await call('tasks','HUSSEIN',{project_id:selected.id});
await call('team_member','alberto',{team_id,user_id:hussein.user_id,role:'remove'});
await call('tasks','HUSSEIN',{project_id:selected.id},403);
assert.ok(!(await call('projects','HUSSEIN')).projects.some(p=>p.id==selected.id));
console.log('Team management integration checks passed');
