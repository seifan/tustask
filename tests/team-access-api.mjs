// Team access to project tasks on the fixture stack (see README). Creates its own data.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createAccount} from './test-account.mjs';

const root = new URL(process.env.VIRATASK_TEST_URL || 'http://127.0.0.1:8082');
assert.equal(root.hostname, '127.0.0.1');
const tokens = {}, ids = {}, names = {}, suffix = randomBytes(5).toString('hex');
async function call(account, action, input = {}, expected = 200) {
  const response = await fetch(new URL('/api.php', root), {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({action: 'v2_' + action, token: tokens[account], ...input}), signal: AbortSignal.timeout(10000)
  });
  const data = await response.json();
  assert.equal(response.status, expected, JSON.stringify({action, account, data}));
  return data;
}
for (const account of ['owner', 'direct', 'inherited', 'viewer']) {
  names[account] = `access_${account}_${suffix}`;
  tokens[account] = await createAccount(root, names[account] + '@example.test', randomBytes(24).toString('hex'));
  await call(account, 'profile', {username: names[account]});
  ids[account] = Number((await call(account, 'team_directory')).current_user_id);
}
async function acceptAll(account) {
  for (const {id} of (await call(account, 'invitations')).invitations) await call(account, 'accept', {invitation_id: Number(id)});
}
async function createTeam(title, members) {
  const {id} = await call('owner', 'create_project', {kind: 'team', title,
    members: Object.entries(members).map(([account, role]) => ({user_id: ids[account], role}))});
  for (const account of Object.keys(members)) await acceptAll(account);
  return id;
}
async function createProject(title, teams = [], direct = []) {
  const {id: project_id} = await call('owner', 'create_project', {title});
  for (const account of direct) await call('owner', 'invite', {project_id, username: names[account], role: 'member'});
  for (const account of direct) await acceptAll(account);
  for (const team_id of teams) await call('owner', 'team_link', {team_id, project_id});
  return project_id;
}
const createTask = async (project_id, title, accounts = []) =>
  (await call('owner', 'create_task', {project_id, title, assignee_ids: accounts.map(account => ids[account])})).id;
const notices = async (account, kind, project_id) => (await call(account, 'notifications')).notifications
  .filter(item => item.kind === kind).map(item => JSON.parse(item.payload)).filter(item => Number(item.project_id) === project_id);

// "Task ready" reaches direct and team members once each. Viewers and people without access get nothing.
{
  const team_id = await createTeam('تیم آمادگی', {inherited: 'Member', viewer: 'Member'});
  const project_id = await createProject('پروژهٔ آمادگی', [team_id], ['direct']);
  const first = await createTask(project_id, 'پیش‌نیاز');
  const task_id = await createTask(project_id, 'وظیفه', ['direct', 'inherited', 'viewer']);
  await call('owner', 'dependency', {project_id, task_id, prerequisite_id: first});
  await call('owner', 'team_member', {team_id, user_id: ids.viewer, role: 'Viewer'});
  await call('owner', 'status', {task_id: first, status: 'done'});
  for (const [account, count] of [['direct', 1], ['inherited', 1], ['viewer', 0], ['owner', 0]]) {
    const ready = await notices(account, 'task_ready', project_id);
    assert.equal(ready.length, count, account);
    if (count) assert.equal(Number(ready[0].task_id), task_id);
  }
  // Removing the last open dependency sends the notice as well.
  const second = await createTask(project_id, 'پیش‌نیاز دوم');
  const other = await createTask(project_id, 'وظیفهٔ دوم', ['inherited']);
  await call('owner', 'dependency', {project_id, task_id: other, prerequisite_id: second});
  await call('owner', 'remove_dependency', {project_id, task_id: other, prerequisite_id: second});
  assert.equal((await notices('inherited', 'task_ready', project_id)).length, 2);
}

// Whoever loses the last way into a project is unassigned from it, and its manager is told once.
const structure = async project_id => (await call('owner', '', {action: 'project_structure_get', project_id}));
async function createPhase(project_id, accounts) {
  await call('owner', '', {action: 'project_structure_save', project_id, revision: (await structure(project_id)).project.schedule_revision,
    entity: 'phase', data: {title: 'گروه', assignee_ids: accounts.map(account => ids[account])}});
  return Number((await structure(project_id)).phases.at(-1).id);
}
const phasePeople = async (project_id, phase_id) => (await structure(project_id)).phase_assignments
  .filter(row => Number(row.phase_id) === phase_id).map(row => Number(row.user_id));
async function assigned(project_id) {
  const state = await call('owner', 'tasks', {project_id});
  return state.assignments.map(row => `${row.task_id}:${row.user_id}`).sort();
}
const losses = {
  removal: ({team_id}) => call('owner', 'team_member', {team_id, user_id: ids.inherited, role: 'remove'}),
  suspension: ({team_id}) => call('owner', 'team_member', {team_id, user_id: ids.inherited, role: 'Member', active: false}),
  'view-only role': ({team_id}) => call('owner', 'team_member', {team_id, user_id: ids.inherited, role: 'Viewer'}),
  unlinking: ({team_id, project_id}) => call('owner', 'team_link', {team_id, project_id, remove: true}),
  archiving: ({team_id}) => call('owner', 'team_update', {team_id, title: 'تیم', color: '#5477c4', icon: 'people', archived: true}),
  deletion: ({team_id}) => call('owner', 'team_delete', {team_id})
};
for (const [name, lose] of Object.entries(losses)) {
  const team_id = await createTeam('تیم ' + name, {inherited: 'Member', direct: 'Member'});
  const other_team = await createTeam('تیم دوم ' + name, {direct: 'Member'});
  const project_id = await createProject('پروژهٔ ' + name, [team_id], ['direct']);
  const second = await createProject('پروژهٔ دوم ' + name, [team_id, other_team]);
  const phase_id = await createPhase(project_id, ['direct', 'inherited']);
  const shared = await createTask(project_id, 'مشترک', ['direct', 'inherited']);
  const alone = await createTask(project_id, 'تنها', ['inherited']);
  const covered = await createTask(second, 'تیم دیگر', ['direct']);
  await lose({team_id, project_id});
  // The direct member and the person in the second linked team keep their work.
  assert.deepEqual(await assigned(project_id), [`${shared}:${ids.direct}`], name);
  assert.deepEqual(await phasePeople(project_id, phase_id), [ids.direct], name);
  assert.deepEqual(await assigned(second), [`${covered}:${ids.direct}`], name);
  const told = await notices('owner', 'tasks_unassigned', project_id);
  assert.equal(told.length, 1, name);
  assert.deepEqual([told[0].people, told[0].tasks, told[0].phases], [[names.inherited], 2, 1], name);
  assert.equal((await notices('owner', 'tasks_unassigned', second)).length, 0, name);
  const log = (await call('owner', '', {action: 'project_activity_get', project_id, type: 'assignment'})).items;
  assert.ok(log.some(item => item.event === 'task.assign' && Number(item.data.id) === alone && item.data.changes[0].to === ''), name);
  // The manager can hand the work to someone else straight away.
  await call('owner', 'assign', {project_id, task_id: alone, assignee_ids: [ids.direct]});
}
// Edits that leave access unchanged do not touch assignments, and one person's removal leaves the rest of the team alone.
{
  const team_id = await createTeam('تیم پایدار', {inherited: 'Member', viewer: 'Member'});
  const project_id = await createProject('پروژهٔ پایدار', [team_id]);
  const task_id = await createTask(project_id, 'کار', ['inherited', 'viewer']);
  const own = await createTask(team_id, 'کار خود تیم', ['inherited', 'viewer']);
  await call('owner', 'team_update', {team_id, title: 'تیم پایدار ۲', color: '#5477c4', icon: 'people'});
  await call('owner', 'team_member', {team_id, user_id: ids.inherited, role: 'Supervisor'});
  assert.equal((await assigned(project_id)).length, 2);
  assert.equal((await notices('owner', 'tasks_unassigned', project_id)).length, 0);
  await call('owner', 'team_member', {team_id, user_id: ids.inherited, role: 'remove'});
  assert.deepEqual(await assigned(project_id), [`${task_id}:${ids.viewer}`]);
  assert.deepEqual(await assigned(team_id), [`${own}:${ids.viewer}`]);
  assert.equal((await notices('owner', 'tasks_unassigned', team_id)).length, 1);
}
// Taking project access out of a custom role counts as well.
{
  const team_id = await createTeam('تیم نقش', {inherited: 'Member'});
  const project_id = await createProject('پروژهٔ نقش', [team_id]);
  await call('owner', 'team_role', {team_id, role_name: 'Builder', permissions: 1920});
  await call('owner', 'team_member', {team_id, user_id: ids.inherited, role: 'Builder'});
  await createTask(project_id, 'کار', ['inherited']);
  await call('owner', 'team_role', {team_id, role_name: 'Builder', permissions: 0});
  assert.deepEqual(await assigned(project_id), []);
  assert.equal((await notices('owner', 'tasks_unassigned', project_id)).length, 1);
}
// A reviewer who leaves through the team while work waits for them: the owner is told once and can move the request.
{
  const team_id = await createTeam('تیم تأیید', {inherited: 'Member'});
  const project_id = await createProject('پروژهٔ تأیید', [team_id], ['direct']);
  const waiting = [];
  for (const title of ['کار نخست', 'کار دوم']) waiting.push(await createTask(project_id, title, ['direct']));
  const approval = async (account, action, input) => call(account, '', {action: 'project_approval_' + action, project_id,
    revision: (await call('owner', '', {action: 'project_approval_settings', project_id})).revision, ...input});
  const settings = {enabled: true, phases: [0], statuses: [], approve: 'done', reject: 'doing'};
  await approval('owner', 'save', {...settings, reviewer_id: ids.inherited});
  for (const task_id of waiting) for (const operation of ['start', 'submit']) await approval('direct', 'review', {task_id, operation});
  await call('owner', 'team_member', {team_id, user_id: ids.inherited, role: 'Supervisor'});
  assert.equal((await notices('owner', 'approval_reviewer_lost', project_id)).length, 0);
  await call('owner', 'team_member', {team_id, user_id: ids.inherited, role: 'remove'});
  const told = await notices('owner', 'approval_reviewer_lost', project_id);
  assert.deepEqual(told.map(item => [Number(item.task_id), item.tasks]), [[waiting[0], 2]]);
  await approval('owner', 'save', {...settings, reviewer_id: ids.owner});
  assert.equal((await approval('owner', 'queue', {})).tasks.filter(task => Number(task.project_id) === project_id).length, 2);
}
console.log('Passed: task ready notices and assignments after team access ends, and reviews left without a reviewer');
