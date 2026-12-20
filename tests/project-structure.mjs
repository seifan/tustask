import assert from 'node:assert/strict';

const root=new URL(process.env.VIRATASK_TEST_URL || 'http://127.0.0.1:8082');
assert.equal(root.hostname,'127.0.0.1');
const tokens={owner:'a'.repeat(64),member:'b'.repeat(64),viewer:'c'.repeat(64),outside:'d'.repeat(64)};
let count=0;
async function call(action,who,input={},expected=200) {
  const response=await fetch(new URL('/api.php',root),{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({action,token:tokens[who],...input}),
    signal:AbortSignal.timeout(action==='v2_create_project'?60000:15000)});
  const data=await response.json();
  assert.equal(response.status,expected,action+' returned '+response.status+' '+(data.error || ''));
  return data;
}
async function test(name,fn) {
  await fn(); count++; console.log('PASS '+name);
}
const old={project_id:9000};
const read=(id,who='owner')=>call('project_structure_get',who,{project_id:id});
const write=async(action,id,input,who='owner',expected=200)=>{
  const revision=(await read(id)).project.schedule_revision;
  return call(action,who,{project_id:id,revision,...input},expected);
};
let project,phase1,phase2,task,sub,other,item;

await test('legacy rows and relationships survive migration',async()=>{
  const s=await read(9000);
  assert.equal(s.tasks.length,2);
  assert.equal(s.tasks.find(t=>t.id===9001).start_on,null);
  assert.equal(s.tasks.find(t=>t.id===9001).due_at.slice(0,10),'2027-01-20');
  assert.equal(s.assignments[0].user_id,2);
  assert.equal(s.dependencies[0].dependency_type,'FS');
  assert.equal((await call('v2_stage_comments','owner',{...old,task_id:9001})).comments.length,1);
  assert.equal((await call('v2_project_attachment','owner',old)).name,'legacy.txt');
  await call('project_structure_get','outside',old,403);
  await call('project_structure_save','viewer',{...old,revision:0,entity:'phase',data:{title:'No'}},403);
});
await test('atomic structured creation and invitation assignment',async()=>{
  for(const [who,username] of [['owner','gantt_owner'],['member','gantt_member'],['viewer','gantt_viewer'],['outside','gantt_outside']])
    await call('v2_profile',who,{username});
  const result=await call('v2_create_project','owner',{title:'Structured',kind:'project',
    start_date:'2027-01-01',due_date:'2027-02-01',invite_usernames:['gantt_member'],
    structure:{phases:[{title:'Planning',color:'#12ab89',tasks:[{title:'Parent',
      start_date:'2027-01-01',end_date:'2027-01-15',assignee_ids:[1,2],
      checklist:[{title:'Review',is_done:true}],subtasks:[{title:'Child',
        start_date:'2027-01-05',end_date:'2027-01-10',checklist:[{title:'A',is_done:true},{title:'B'}]}]},
      {title:'Other',progress:50,start_date:'2027-01-16',end_date:'2027-01-18'}]}],
      tasks:[{title:'Root'}]}});
  project=result.id;
  let s=await read(project);
  phase1=s.phases[0].id; task=s.tasks.find(t=>t.title==='Parent').id;
  sub=s.tasks.find(t=>t.title==='Child').id; other=s.tasks.find(t=>t.title==='Other').id;
  assert.equal(s.phases[0].start_on,'2027-01-01'); assert.equal(s.phases[0].end_on,'2027-01-18');
  assert.equal(s.phases[0].progress,63); assert.equal(s.project.progress,50);
  assert.equal(s.tasks.find(t=>t.id===sub).parent_id,task);
  const invites=await call('v2_invitations','member');
  const invite=invites.invitations.find(i=>i.title==='Structured');
  await call('v2_accept','member',{invitation_id:invite.id});
  s=await read(project,'member');
  assert.ok(s.assignments.some(a=>a.task_id===task && a.user_id===2));
  const viewerInvite=await call('v2_invite','owner',{project_id:project,username:'gantt_viewer',role:'viewer'});
  await call('v2_accept','viewer',{invitation_id:viewerInvite.id});
  await read(project,'viewer');
  await call('project_structure_get','outside',{project_id:project},403);
});
await test('validation, revisions and legacy mutations',async()=>{
  const s=await read(project);
  await call('project_structure_save','owner',{project_id:project,revision:s.project.schedule_revision-1,
    entity:'phase',data:{title:'Stale'}},409);
  await write('project_structure_save',project,{entity:'task',data:{title:'Bad',start_date:'2027-02-30'}},'owner',400);
  await write('project_structure_save',project,{entity:'subtask',data:{title:'Too deep',parent_id:sub}},'owner',400);
  await write('project_structure_save',project,{entity:'task',data:{title:'Foreign phase',phase_id:999999}},'owner',404);
  await call('v2_status','owner',{task_id:task,status:'done'},409);
  const before=(await read(project)).project.schedule_revision;
  await call('v2_schedule','owner',{project_id:project,task_id:other,due_date:'2027-01-19'});
  assert.ok((await read(project)).project.schedule_revision>before);
  await call('v2_schedule','owner',{project_id:project,task_id:other,due_date:'2027-01-01'},400);
  const beforeProjects=(await call('v2_projects','owner')).projects.map(p=>p.id);
  await call('v2_create_project','owner',{title:'Invalid draft',
    structure:{tasks:[{title:'Valid'},{title:'Invalid',start_date:'2027-02-30'}]}},400);
  assert.deepEqual((await call('v2_projects','owner')).projects.map(p=>p.id),beforeProjects);
});
await test('dependencies, schedule preview and explicit batch confirmation',async()=>{
  await write('project_task_progress',project,{task_id:other,progress:0});
  await write('project_dependency_save',project,{task_id:other,prerequisite_id:sub});
  await write('project_dependency_save',project,{task_id:sub,prerequisite_id:other},'owner',409);
  await write('project_dependency_save',project,{task_id:task,prerequisite_id:sub},'owner',400);
  await write('project_dependency_save',project,{task_id:other,prerequisite_id:other},'owner',400);
  await write('project_dependency_save',project,{task_id:other,prerequisite_id:sub,type:'SS'},'owner',400);
  await write('project_task_progress',project,{task_id:other,status:'doing'},'owner',409);
  const before=await read(project);
  const changes=[{task_id:other,start_date:'2027-01-09',duration_days:2}];
  const preview=await write('project_schedule_preview',project,{changes});
  assert.equal(preview.warnings.length,1);
  assert.equal((await read(project)).project.schedule_revision,before.project.schedule_revision);
  const update=await write('project_schedule_update',project,{changes});
  assert.equal(update.warnings.length,1);
  assert.equal((await read(project)).tasks.find(t=>t.id===sub).due_at.slice(0,10),'2027-01-10');
  await write('project_schedule_update',project,{changes:[...changes,{task_id:sub,start_date:'2027-01-05'}]},'owner',400);
  await write('project_task_convert_phase',project,{task_id:other,confirm:true},'owner',409);
  const previewConversion=await write('project_task_convert_phase_preview',project,{task_id:other});
  assert.equal(previewConversion.can_convert,false);
  await write('project_dependency_save',project,{task_id:other,prerequisite_id:sub,operation:'remove'});
});
await test('hierarchy-aware cycle detection and concurrent revisions',async()=>{
  const parent=(await write('project_structure_save',project,{entity:'task',data:{title:'Cycle parent'}})).id;
  const child=(await write('project_structure_save',project,{entity:'subtask',data:{title:'Cycle child',parent_id:parent}})).id;
  const target=(await write('project_structure_save',project,{entity:'task',data:{title:'Cycle target'}})).id;
  await write('project_dependency_save',project,{task_id:target,prerequisite_id:parent});
  assert.equal((await write('project_dependency_save',project,{task_id:child,prerequisite_id:target},'owner',409)).error,'cycle');
  await call('v2_dependency','owner',{project_id:project,task_id:child,prerequisite_id:target},409);
  await write('project_dependency_save',project,{task_id:target,prerequisite_id:parent,operation:'remove'});
  const revision=(await read(project)).project.schedule_revision;
  const bodies=['First concurrent','Second concurrent'].map(title=>({action:'project_structure_save',
    token:tokens.owner,project_id:project,revision,entity:'phase',data:{title}}));
  const responses=await Promise.all(bodies.map(body=>fetch(new URL('/api.php',root),{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})));
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
});
await test('checklist completion, promotion and permissions',async()=>{
  let s=await read(project);
  item=s.checklist.find(i=>i.task_id===sub && i.title==='B').id;
  await write('project_checklist_save',project,{task_id:sub,item_id:item,is_done:true},'viewer',403);
  await write('project_checklist_save',project,{task_id:sub,item_id:item,is_done:true});
  s=await read(project); assert.equal(s.tasks.find(t=>t.id===sub).effective_progress,100);
  const promoted=await write('project_checklist_promote',project,{item_id:item});
  s=await read(project);
  assert.equal(s.tasks.find(t=>t.id===promoted.id).parent_id,task);
  assert.equal(s.tasks.find(t=>t.id===promoted.id).status,'done');
  await write('project_checklist_promote',project,{item_id:item},'owner',404);
  const leaf=await write('project_structure_save',project,{entity:'task',data:{title:'Assigned leaf',assignee_ids:[2]}});
  await write('project_task_progress',project,{task_id:leaf.id,progress:35},'member');
  await write('project_task_progress',project,{task_id:leaf.id,progress:100},'viewer',403);
  await call('v2_status','member',{task_id:leaf.id,status:'done'});
  assert.equal((await read(project)).tasks.find(t=>t.id===leaf.id).effective_progress,100);
});
await test('move, conversion and preserved history',async()=>{
  phase2=(await write('project_structure_save',project,{entity:'phase',data:{title:'Delivery'}})).id;
  await write('project_task_move',project,{task_id:task,phase_id:phase2});
  let s=await read(project);
  assert.equal(s.tasks.find(t=>t.id===sub).phase_id,phase2);
  await write('project_task_convert_phase',project,{task_id:task},'owner',400);
  const converted=await write('project_task_convert_phase',project,{task_id:task,confirm:true});
  s=await read(project);
  assert.ok(!s.tasks.some(t=>t.id===task));
  assert.equal(s.tasks.find(t=>t.id===sub).parent_id,null);
  assert.equal(s.tasks.find(t=>t.id===sub).phase_id,converted.phase_id);
  assert.equal(s.phases.find(f=>f.id===converted.phase_id).source_task_id,task);
  assert.ok(Object.keys(converted.promoted).length===1);
  await call('v2_task_note','owner',{project_id:project,task_id:task,description:'No'},404);
  const leaf=(await write('project_structure_save',project,{entity:'task',data:{title:'Convert leaf',
    start_date:'2027-02-01',end_date:'2027-02-03',progress:40}})).id;
  const leafConversion=await write('project_task_convert_phase',project,{task_id:leaf,confirm:true});
  assert.equal((await read(project)).tasks.find(t=>t.id===leafConversion.replacement_task_id).effective_progress,40);
});
await test('task attachments and access control',async()=>{
  const data=Buffer.from('synthetic file').toString('base64');
  const upload=await write('project_task_attachment',project,{operation:'upload',task_id:sub,
    attachment:{name:'notes.txt',data}});
  const input={project_id:project,task_id:sub,operation:'download',attachment_id:upload.attachment_id};
  assert.equal((await call('project_task_attachment','member',input)).data,data);
  await call('project_task_attachment','outside',input,403);
  await write('project_task_attachment',project,{operation:'upload',task_id:sub,
    attachment:{name:'../bad',data}},'owner',400);
  await write('project_task_attachment',project,{operation:'delete',task_id:sub,attachment_id:upload.attachment_id});
  await call('project_task_attachment','owner',input,404);
});
await test('team visibility, portfolio filtering and revocation',async()=>{
  const team=(await call('v2_create_project','owner',{kind:'team',title:'Gantt team',
    members:[{user_id:4,role:'Viewer'}]})).id;
  const {invitations}=await call('v2_invitations','outside');
  const invite=invitations.find(item=>item.kind==='team' && item.title==='Gantt team');
  assert.ok(invite);
  await call('v2_accept','outside',{invitation_id:Number(invite.id)});
  await call('v2_team_link','owner',{team_id:team,project_id:project});
  await read(project,'outside');
  await write('project_structure_save',project,{entity:'phase',data:{title:'No'}},'outside',403);
  const portfolio=await call('project_portfolio_get','outside',{team_id:team,today:'2027-01-01'});
  assert.deepEqual(portfolio.projects.map(p=>p.id),[project]);
  assert.ok(!(await call('project_portfolio_get','outside')).projects.some(p=>p.id===9000));
  await call('v2_team_link','owner',{team_id:team,project_id:project,remove:true});
  await call('project_structure_get','outside',{project_id:project},403);
  assert.equal((await call('project_portfolio_get','outside',{team_id:team})).projects.length,0);
  await call('v2_team_link','owner',{team_id:team,project_id:project});
  await call('v2_team_member','owner',{team_id:team,user_id:4,role:'remove'});
  await call('project_structure_get','outside',{project_id:project},403);
  await call('project_portfolio_get','outside',{team_id:team},403);
});
await test('project deletion cascades through new relationships',async()=>{
  await call('v2_delete_project','owner',{project_id:project});
  await call('project_structure_get','owner',{project_id:project},403);
});
await test('500 activity backend snapshot',async()=>{
  const id=(await call('v2_create_project','owner',{title:'Large fixture',
    structure:{tasks:Array.from({length:500},(_,i)=>({title:'Activity '+i}))}})).id;
  const start=performance.now(); const snapshot=await read(id); const elapsed=performance.now()-start;
  assert.equal(snapshot.tasks.length,500);
  console.log('500 activity snapshot: '+Math.round(elapsed)+' ms');
  await call('v2_delete_project','owner',{project_id:id});
});
console.log(count+' project structure checks passed.');
