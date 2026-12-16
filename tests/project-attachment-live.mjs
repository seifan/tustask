import assert from 'node:assert/strict';
const url='http://127.0.0.1:8086/api.php';
const users=['ALI','REZA','HUSSEIN'];
const password='fixture-password';
const teamName='تیم طراحی سایت';
const tokens=new Map();
async function request(action,user,data={},allowed=[200]){
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,token:tokens.get(user),...data}),signal:AbortSignal.timeout(10000)});
  const body=await response.json();
  assert.ok(allowed.includes(response.status),JSON.stringify({action,user,status:response.status,error:body.error}));
  return body;
}
const call=(action,user,data,allowed)=>request('v2_'+action,user,data,allowed);
const admin=await request('login','admin',{email:'admin',password:'1'});
tokens.set('admin',admin.token);
const accounts=new Map();
for(const name of users){
  const email=name.toLowerCase();
  let {token}=await request('register',null,{email,password},[200,409]);
  if(!token)({token}=await request('login',null,{email,password},[200,401]));
  if(!token){
    ({token}=await request('login',null,{email,password:'1'},[200,401]));
    assert.ok(token,'Existing account needs an approved standard reset: '+name);
  }
  tokens.set(name,token);
  const profile=await call('profile',name,{username:email},[200,409]);
  if(profile.error)throw Error('Profile already claimed: '+name);
}
let team=(await call('projects','admin')).projects.find(project=>project.kind==='team'&&project.title===teamName);
if(!team)team={id:(await call('create_project','admin',{title:teamName,kind:'team'})).id};
for(const name of users){
  let member=(await call('members','admin',{project_id:team.id})).members.find(m=>m.username===name.toLowerCase());
  if(!member){
    const invite=await call('invite','admin',{project_id:team.id,username:name.toLowerCase(),role:'member'});
    await call('accept',name,{invitation_id:invite.id});
    member=(await call('members','admin',{project_id:team.id})).members.find(m=>m.username===name.toLowerCase());
  }
  assert.equal(member.role,'member');
  accounts.set(name,member.user_id);
}
const title='پروژهٔ تست ارجاع تیم طراحی سایت '+new Date().toISOString();
const filename='نمونه.txt';
const content=Buffer.from('پیوست تست ویرا تسک\n');
const desc='توضیحات پروژهٔ تیم طراحی سایت';
const created=await call('create_project','admin',{
  title,category:'وب',priority:'important',due_date:'2027-01-03',description:desc,attachment:{name:filename,data:content.toString('base64')},
  team_members:[{team_id:team.id,member_ids:[...accounts.values()]}],
  stages:[{title:'بازبینی طرح',due_date:'2027-01-02',team_assignee_ids:[...accounts.values()]}]
});
const scope={project_id:created.id};
const before=await call('tasks','admin',scope);
assert.equal(before.pending_assignments.length,3);
assert.equal(before.tasks[0].title,'بازبینی طرح');
assert.match(before.tasks[0].due_at,/^2027-01-02/);
for(const name of users){
  await call('project_attachment',name,scope,[403]);
  const invite=(await call('invitations',name)).invitations.find(item=>item.title===title);
  assert.ok(invite);
  await call('accept',name,{invitation_id:invite.id});
  const visible=(await call('projects',name)).projects.find(item=>item.id===created.id);
  assert.equal(visible.description,desc);
  assert.equal(visible.attachment_name,filename);
  assert.match(visible.due_at,/^2027-01-03/);
  assert.ok((await call('my_tasks',name)).tasks.some(item=>item.project_id===created.id&&item.title==='بازبینی طرح'));
  const file=await call('project_attachment',name,scope);
  assert.equal(file.name,filename);
  assert.deepEqual(Buffer.from(file.data,'base64'),content);
  console.log(name+' login, project, assignment and attachment verified');
}
const assigned=await call('tasks','admin',scope);
assert.deepEqual(new Set(assigned.assignments.map(row=>row.user_id)),new Set(accounts.values()));
await call('project_description','admin',{...scope,description:desc+' · ویرایش'});
assert.equal((await call('projects','ALI')).projects.find(item=>item.id===created.id).description,desc+' · ویرایش');
await call('project_description','ALI',{...scope,description:'forbidden'},[403]);
const all=(await call('projects','admin')).projects;
assert.ok(all.some(item=>item.id===team.id&&item.kind==='team'));
assert.ok((await call('members','admin',{project_id:team.id})).members.filter(m=>users.includes(m.username?.toUpperCase())).length===3);
await call('create_project','admin',{title:'رفض پیوست',attachment:{name:'../bad.txt',data:'YQ=='}},[400]);
assert.ok(!(await call('projects','admin')).projects.some(item=>item.title==='رفض پیوست'));
console.log(JSON.stringify({team:team.id,project:created.id,title}));
