import assert from 'node:assert/strict';

const root = new URL(process.env.VIRATASK_TEST_URL || 'http://127.0.0.1:8082');
assert.equal(root.hostname, '127.0.0.1');
const [owner, member, viewer, outsider] = ['owner', 'member', 'viewer', 'outsider'];
const tokens = new Map();

async function request(action, account, input = {}) {
  const response = await fetch(new URL('/api.php', root), {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({action, token: tokens.get(account), ...input}),
    signal: AbortSignal.timeout(10000)
  });
  return {status: response.status, data: await response.json()};
}

async function project(action, account, input, expected = 200) {
  const {status, data} = await request('v2_' + action, account, input);
  assert.equal(status, expected, JSON.stringify({action, account, data}));
  return data;
}

assert.equal((await fetch(root)).status, 200);
assert.equal((await fetch(new URL('/tests/router.php', root))).status, 404);
for (const account of [owner, member, viewer, outsider]) {
  const {status, data} = await request('login', null, {email: account, password: 'fixture-password'});
  assert.equal(status, 200);
  assert.match(data.token, /^[a-f0-9]{64}$/);
  tokens.set(account, data.token);
}
const oldSession = await request('load', null, {token: 'a'.repeat(64)});
assert.equal(oldSession.status, 200);
assert.equal(oldSession.data.data[0].id, 'legacy-1');
const originalOwner = (await request('load', owner)).data.data;
const originalMember = (await request('load', member)).data.data;
assert.equal(originalOwner[0].id, 'legacy-1');
assert.equal(originalMember[0].id, 'legacy-2');
await project('projects', null, {}, 401);

await project('profile', member, {username: member});
await project('profile', outsider, {username: member}, 409);
const {id: project_id} = await project('create_project', owner, {title: 'آزمایش گروه'});
const scope = {project_id};
assert.ok(!(await project('projects', outsider)).projects.some(item => item.id === project_id));
await project('tasks', outsider, scope, 403);
await project('members', outsider, scope, 403);
const {id: invitation_id} = await project('invite', owner, {...scope, username: member});
const inviteAlert = (await project('notifications', member)).notifications.find(item => JSON.parse(item.payload).invitation_id === invitation_id);
assert.equal(inviteAlert.kind, 'project_invite');
await project('read_notification', outsider, {id: inviteAlert.id});
assert.equal((await project('notifications', member)).notifications.find(item => item.id === inviteAlert.id).read_at, null);
await project('accept', outsider, {invitation_id}, 403);
await project('revoke', outsider, {...scope, invitation_id}, 403);
assert.ok((await project('invitations', member)).invitations.some(item => item.id === invitation_id));
await project('accept', member, {invitation_id});
await project('accept', member, {invitation_id}, 403);
const {invite_token} = await project('invite', owner, {...scope, role: 'viewer'});
assert.match(invite_token, /^[a-f0-9]{64}$/);
await project('accept', viewer, {invite_token});
await project('accept', outsider, {invite_token}, 403);
const revoked = await project('invite', owner, scope);
await project('revoke', owner, {...scope, invitation_id: revoked.id});
await project('accept', outsider, {invite_token: revoked.invite_token}, 403);
const rejected = await project('invite', owner, {...scope, username: member});
await project('reject', member, {invitation_id: rejected.id});
await project('accept', member, {invitation_id: rejected.id}, 403);

await project('tasks', viewer, scope);
await project('create_task', viewer, {...scope, title: 'Forbidden'}, 403);
await project('invite', member, scope, 403);
await project('create_task', owner, {...scope, title: 'Bad assignee', assignee_id: 3}, 400);
await project('create_task', owner, {...scope, title: 'ا'.repeat(191)}, 400);
const prerequisite = (await project('create_task', owner, {...scope, title: 'پیش‌نیاز'})).id;
const parallel = (await project('create_task', owner, {...scope, title: 'پیش‌نیاز موازی'})).id;
const task_id = (await project('create_task', owner, {...scope, title: 'وظیفهٔ ارجاعی', assignee_id: 2})).id;
const task = {task_id};
const dependency = {...scope, ...task, prerequisite_id: prerequisite};
const otherProject = (await project('create_project', owner, {title: 'Other project'})).id;
const foreignTask = (await project('create_task', owner, {project_id: otherProject, title: 'Foreign task'})).id;
await project('dependency', owner, {...dependency, prerequisite_id: foreignTask}, 400);
await project('assign', owner, {...scope, task_id: foreignTask, assignee_id: 2}, 404);
await project('dependency', owner, dependency);
await project('dependency', owner, {...dependency, prerequisite_id: parallel});
assert.equal(Number((await project('my_tasks', member)).tasks.find(item => item.id === task_id).blocked), 1);
const assignedRow=(await project('my_tasks',member)).tasks.find(item=>item.id===task_id);
assert.equal(assignedRow.assigner_id,1);assert.equal(assignedRow.assigner_recorded,true);assert.ok(assignedRow.assigner_name);
assert.equal(assignedRow.effective_progress,0);assert.equal(assignedRow.subtask_count,0);assert.equal(assignedRow.can_complete,true);
await project('my_task_avatars',member,{user_ids:'1'},400);
assert.deepEqual((await project('my_task_avatars',outsider,{user_ids:[1]})).avatars,{});
const receivedOverview=await project('assignment_overview',member);
assert.equal(Number(receivedOverview.received.find(item=>item.id===task_id).blocked),1);
assert.ok(receivedOverview.received.find(item=>item.id===task_id).creator_name);
const sentOverview=await project('assignment_overview',owner);
assert.equal(Number(sentOverview.sent.find(item=>item.id===task_id).recipient_id),2);
assert.ok(sentOverview.sent.find(item=>item.id===task_id).recipient_name);
assert.deepEqual(await project('assignment_overview',viewer),{received:[],sent:[]});
assert.deepEqual(await project('assignment_overview',outsider),{received:[],sent:[]});
await project('dependency', owner, {...scope, task_id: prerequisite, prerequisite_id: task_id}, 409);
await project('status', outsider, {...task, status: 'done'}, 403);
await project('status', viewer, {...task, status: 'done'}, 403);
await project('status', member, {task_id: prerequisite, status: 'done'}, 403);
await project('status', member, {...task, status: 'doing'}, 409);
await project('status', owner, {task_id: prerequisite, status: 'done'});
const readyAlerts = async () => (await project('notifications', member)).notifications.filter(item => item.kind === 'task_ready' && JSON.parse(item.payload).task_id === task_id);
assert.equal((await readyAlerts()).length, 0);
await project('status', owner, {task_id: parallel, status: 'done'});
await project('status', owner, {task_id: parallel, status: 'done'});
assert.equal((await readyAlerts()).length, 1);
assert.equal(Number((await project('my_tasks', member)).tasks.find(item => item.id === task_id).blocked), 0);
await project('status', member, {...task, status: 'done'});
await project('status', owner, {task_id: prerequisite, status: 'todo'}, 409);
await project('remove_dependency', owner, dependency);
await project('status', owner, {task_id: prerequisite, status: 'todo'});

const mine = (await project('my_tasks', member)).tasks.find(item => item.id === task_id);
assert.equal(mine.project_title, 'آزمایش گروه');
assert.equal(mine.status, 'done');
assert.deepEqual((await project('my_tasks', viewer)).tasks, []);
await project('member_access', member, {...scope, user_id: 3, role: 'member'}, 403);
await project('member_access', owner, {...scope, user_id: 1, role: 'remove'}, 403);
await project('member_access', owner, {...scope, user_id: 2, role: 'viewer'});
assert.ok(!(await project('my_tasks', member)).tasks.some(item => item.id === task_id));
assert.ok(!(await project('assignment_overview',member)).received.some(item=>item.id===task_id));
assert.ok(!(await project('assignment_overview',owner)).sent.some(item=>item.id===task_id));
await project('status', member, {...task, status: 'todo'}, 403);
await project('member_access', owner, {...scope, user_id: 2, role: 'remove'});
await project('tasks', member, scope, 403);

const race = await project('invite', owner, scope);
const attempts = await Promise.all([member, outsider].map(account => request('v2_accept', account, {invite_token: race.invite_token})));
assert.deepEqual(attempts.map(result => result.status).sort(), [200, 403]);
const concurrentTasks = await Promise.all(['A', 'B'].map(title => project('create_task', owner, {...scope, title})));
const edges = concurrentTasks.map(({id}, index) => ({...scope, task_id: id, prerequisite_id: concurrentTasks[1 - index].id}));
const edgeResults = await Promise.all(edges.map(edge => request('v2_dependency', owner, edge)));
assert.deepEqual(edgeResults.map(result => result.status).sort(), [200, 409]);

assert.deepEqual((await request('load', owner)).data.data, originalOwner);
assert.deepEqual((await request('load', member)).data.data, originalMember);
const modified = originalOwner.concat({id: 'isolated-personal', title: 'Personal only'});
const ownerRev = (await request('load', owner)).data.rev;
assert.equal((await request('save', owner, {data: modified, rev: ownerRev})).status, 200);
assert.deepEqual((await request('load', member)).data.data, originalMember);
assert.ok(!(await project('tasks', owner, scope)).tasks.some(item => item.title === 'Personal only'));
assert.equal((await request('save', owner, {data: originalOwner, rev: ownerRev + 1})).status, 200);
console.log('Passed: legacy data, role boundaries, invitations, sharing, dependencies, and multi-user isolation');

const team = await project('create_project', owner, {title:'Shared work', kind:'team'});
const flow = await project('create_project', owner, {title:'Workflow', kind:'workflow'});
const spaces = (await project('projects', owner)).projects;
assert.equal(spaces.find(item => item.id === team.id).kind, 'team');
assert.equal(spaces.find(item => item.id === flow.id).kind, 'workflow');
assert.equal(spaces.find(item => item.id === project_id).kind, 'project');
const teamInvite = await project('invite', owner, {project_id:team.id, username:member});
assert.equal((await project('accept', member, {invitation_id:teamInvite.id})).kind, 'team');
const shared = await project('create_task', owner, {
  project_id:team.id, title:'Two assignees', assignee_ids:[1,2], due_date:'2026-12-10'
});
assert.equal((await project('my_tasks', member)).tasks.find(task => task.id === shared.id).due_at, '2026-12-10 23:59:59');
assert.ok((await project('my_tasks', owner)).tasks.some(task => task.id === shared.id));
await project('schedule', member, {project_id:team.id, task_id:shared.id, due_date:'2026-12-20'}, 403);
await project('schedule', owner, {project_id:team.id, task_id:shared.id, due_date:'2026-02-31'}, 400);
await project('schedule', owner, {project_id:flow.id, task_id:shared.id, due_date:'2026-12-20'}, 404);
await project('schedule', owner, {project_id:team.id, task_id:shared.id, due_date:'2026-12-20'});
await project('assign', owner, {project_id:team.id, task_id:shared.id, assignee_ids:[2,4]}, 400);
assert.ok((await project('my_tasks', owner)).tasks.some(task => task.id === shared.id));
await project('assign', owner, {project_id:team.id, task_id:shared.id, assignee_ids:[2]});
assert.ok(!(await project('my_tasks', owner)).tasks.some(task => task.id === shared.id));
console.log('Passed: independent team/workflow spaces, multiple assignees, and scheduling boundaries');

const teamDraft = {
  title: 'Project with team assignments',
  kind: 'project',
  team_id: team.id,
  invite_usernames: [member],
  stages: [{title: 'Shared stage', team_assignee_ids: [2], assignee_usernames: [member]}]
};
await project('create_project', outsider, {...teamDraft, invite_usernames: []}, 403);
await project('create_project', owner, {
  ...teamDraft, stages: [{title: 'Invalid stage', team_assignee_ids: [4]}]
}, 400);
assert.ok(!(await project('projects', owner)).projects.some(item => item.title === teamDraft.title));
const teamProject = {project_id: (await project('create_project', owner, teamDraft)).id};
const teamInvitations = (await project('invitations', member)).invitations
  .filter(item => item.title === teamDraft.title);
assert.equal(teamInvitations.length, 1);
const pendingTeam = await project('tasks', owner, teamProject);
assert.equal(pendingTeam.assignments.length, 0);
assert.equal(pendingTeam.pending_assignments.length, 1);
await project('tasks', member, teamProject, 403);
await project('accept', member, {invitation_id: teamInvitations[0].id});
const acceptedTeam = await project('tasks', owner, teamProject);
assert.deepEqual(acceptedTeam.assignments.map(item => Number(item.user_id)), [2]);
assert.equal(acceptedTeam.pending_assignments.length, 0);
console.log('Passed: team assignment authorization, rollback, and a single invitation per recipient');

const structured = {project_id: (await project('create_project', owner, {title:'Phase invitations', form_team_id:team.id})).id};
const structure = async (action, account, input = {}, expected = 200) => {
  const {status, data} = await request('project_' + action, account, {...structured, ...input});
  assert.equal(status, expected, JSON.stringify({action, account, data}));
  return data;
};
const readStructure = () => structure('structure_get', owner);
const phaseDraft = {entity:'phase', data:{title:'Design', assignee_ids:[2]}};
let revision = (await readStructure()).project.schedule_revision;
const phase = await structure('structure_save', owner, {...phaseDraft, revision});
await structure('structure_save', owner, {...phaseDraft, revision}, 409);
const phaseTask = await structure('structure_save', owner, {entity:'task', revision:phase.revision,
  data:{title:'Wireframes', phase_id:phase.id, start_date:'2027-01-02', end_date:'2027-01-05'}});
await structure('structure_get', member, {}, 403);
const phaseInvite = (await project('invitations', member)).invitations.find(item => item.title === 'Phase invitations');
await project('accept', member, {invitation_id:phaseInvite.id});
revision = (await readStructure()).project.schedule_revision;
const checklist = await structure('checklist_save', owner, {revision, task_id:phaseTask.id, title:'Review', is_done:true});
const tree = await readStructure();
assert.equal(tree.form_team_id, team.id);
assert.deepEqual(tree.phase_assignments.map(item => [Number(item.phase_id), Number(item.user_id)]), [[phase.id, 2]]);
assert.deepEqual(tree.assignments.map(item => [Number(item.task_id), Number(item.user_id)]), [[phaseTask.id, 2]]);
const phaseTaskRow = tree.tasks.find(item => Number(item.id) === phaseTask.id);
assert.equal(Number(phaseTaskRow.phase_id), phase.id);
assert.equal(Number(phaseTaskRow.auto_assign), 1);
assert.equal(phaseTaskRow.start_on, '2027-01-02');
assert.ok(tree.checklist.some(item => Number(item.id) === checklist.id));
console.log('Passed: phases, revision conflicts, automatic owners, checklists and phase invitations');

assert.equal((await request('support_list', null)).status, 401);
assert.equal((await request('support_list', member)).status, 403);
assert.equal((await request('support_access', member)).data.admin, false);
assert.equal((await request('support_access', owner)).data.admin, true);
const sent = await request('support_submit', null, {contact:'fixture-contact',message:'<b>Plain text ticket</b>'});
assert.equal(sent.status, 201);
const inbox = (await request('support_list', owner)).data;
assert.ok(inbox.messages.some(item => item.id === sent.data.id && item.message === '<b>Plain text ticket</b>'));
assert.ok(inbox.users.every(user => !Object.hasOwn(user,'pass')));
const reset = {user_id:2,admin_password:'fixture-password',new_password:'fixture-new-pass-2026'};
assert.equal((await request('support_reset', outsider, reset)).status, 403);
assert.equal((await request('support_reset', owner, {...reset,admin_password:'wrong'})).status, 403);
assert.equal((await request('support_reset', owner, reset)).status, 200);
assert.equal((await request('load', member)).status, 401);
assert.equal((await request('login', null, {email:member,password:'fixture-password'})).status, 401);
const newSession = (await request('login', null, {email:member,password:reset.new_password})).data.token;
assert.ok(newSession);
assert.deepEqual((await request('load', null, {token:newSession})).data.data, originalMember);
assert.equal((await request('support_reset', owner, {...reset,new_password:'fixture-password'})).status, 200);
console.log('Passed: support inbox permissions, password reset, session revocation and data preservation');

const noted = await project('create_task', owner, {project_id,title:'Notes test',description:'First\nSecond'});
assert.equal((await project('tasks', owner, scope)).tasks.find(task=>task.id===noted.id).description,'First\nSecond');
await project('task_note', outsider, {...scope,task_id:noted.id,description:'Forbidden'},403);
await project('task_note', owner, {...scope,task_id:noted.id,description:''});
await project('status', owner, {task_id:noted.id,status:'done'});
const completed = (await project('tasks', owner, scope)).tasks.find(task=>task.id===noted.id);
assert.equal(completed.description,'');
assert.ok(completed.completed_at);
await project('status', owner, {task_id:noted.id,status:'todo'});
assert.equal((await project('tasks', owner, scope)).tasks.find(task=>task.id===noted.id).completed_at,null);
console.log('Passed: multiline notes, note authorization and completion dates');

await project('profile', outsider, {username:'form_guest'});
const formTitle='Project stage form';
const formDraft={title:formTitle,kind:'project',category:'طراحی',priority:'important',due_date:'2027-01-03',
  invite_usernames:['form_guest'],
  stages:[{title:'بازبینی',category:'کنترل',priority:'urgent',due_date:'2027-01-02',assign_self:true,assignee_usernames:['form_guest']}]};
await project('create_project',owner,{...formDraft,stages:[...formDraft.stages,{title:'Invalid assignment',assignee_usernames:['missing']}]},400);
assert.ok(!(await project('projects',owner)).projects.some(item=>item.title===formTitle));
assert.ok(!(await project('invitations',outsider)).invitations.some(item=>item.title===formTitle));
const created=await project('create_project',owner,formDraft);
const formProject={project_id:created.id};
const listed=(await project('projects',owner)).projects.find(item=>item.id===created.id);
assert.equal(listed.category,'طراحی');
assert.equal(listed.priority,'important');
assert.match(listed.due_at,/^2027-01-03/);
const staged=await project('tasks',owner,formProject);
assert.equal(staged.tasks[0].category,'کنترل');
assert.equal(staged.tasks[0].priority,'urgent');
assert.match(staged.tasks[0].due_at,/^2027-01-02/);
assert.equal(staged.assignments.length,1);
assert.equal(staged.pending_assignments[0].username,'form_guest');
await project('tasks',outsider,formProject,403);
assert.ok(!(await project('my_tasks',outsider)).tasks.some(item=>item.project_id===created.id));
const invite=(await project('invitations',outsider)).invitations.find(item=>item.title===formTitle);
await project('accept',outsider,{invitation_id:invite.id});
await project('accept',outsider,{invitation_id:invite.id},403);
const accepted=await project('tasks',owner,formProject);
assert.equal(accepted.assignments.length,2);
assert.equal(accepted.pending_assignments.length,0);
assert.equal((await project('my_tasks',outsider)).tasks.filter(item=>item.project_id===created.id).length,1);
console.log('Passed: atomic project and stage creation, metadata, invitation-gated assignments and retry protection');
