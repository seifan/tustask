// Project member roles, removal and pictures on the fixture stack (see README). Creates its own data.
import assert from 'node:assert/strict';

const root = new URL(process.env.VIRATASK_TEST_URL || 'http://127.0.0.1:8082');
assert.equal(root.hostname, '127.0.0.1');
const tokens = {};
async function call(account, action, input = {}, expected = 200) {
  const response = await fetch(new URL('/api.php', root), {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({action, token: tokens[account], ...input}), signal: AbortSignal.timeout(10000)
  });
  const data = await response.json();
  assert.equal(response.status, expected, JSON.stringify({action, account, data}));
  return data;
}
const ids = {};
for (const account of ['owner', 'member', 'viewer', 'outsider']) {
  tokens[account] = (await call(null, 'login', {email: account, password: 'fixture-password'})).token;
  await call(account, 'v2_profile', {username: account});
  ids[account] = Number((await call(account, 'v2_team_directory')).current_user_id);
}
async function join(project_id, account, role) {
  const {id: invitation_id} = await call('owner', 'v2_invite', {project_id, username: account, role});
  await call(account, 'v2_accept', {invitation_id});
}
const people = async (project_id, account = 'owner') =>
  new Map((await call(account, 'v2_members', {project_id})).members.map(person => [Number(person.user_id), person]));
const flags = person => [person.role, person.can_change_role, person.can_remove];
const assignees = async project_id => (await call('owner', 'v2_tasks', {project_id})).assignments.map(row => Number(row.user_id));

// Direct members: admins get the management flags, others do not.
const {id: project_id} = await call('owner', 'v2_create_project', {title: 'پروژهٔ اعضا'});
const scope = {project_id};
await join(project_id, 'member', 'member');
await join(project_id, 'viewer', 'viewer');
let list = await people(project_id);
assert.deepEqual(flags(list.get(ids.owner)), ['admin', false, false]);
assert.deepEqual(flags(list.get(ids.member)), ['member', true, true]);
assert.deepEqual(flags(list.get(ids.viewer)), ['viewer', true, true]);
assert.ok([...(await people(project_id, 'member')).values()].every(person => !('can_remove' in person)));
await call('outsider', 'v2_members', scope, 403);

// Every administrative action is refused for members and viewers.
for (const account of ['member', 'viewer', 'outsider']) {
  await call(account, 'v2_member_access', {...scope, user_id: ids.viewer, role: 'member'}, 403);
  await call(account, 'v2_member_access', {...scope, user_id: ids.member, role: 'remove'}, 403);
  await call(account, 'v2_invite', {...scope, username: 'outsider'}, 403);
  await call(account, 'v2_project_invitations', scope, 403);
}
await call('owner', 'v2_member_access', {...scope, user_id: ids.member, role: 'admin'}, 400);

// Pictures of members are readable before they appear in the timeline, and only by people in the project.
assert.deepEqual((await call('member', 'project_activity_avatars', {...scope, user_ids: [ids.owner, ids.viewer]})).avatars, {});
await call('outsider', 'project_activity_avatars', {...scope, user_ids: [ids.owner]}, 403);

// A viewer cannot keep assignments; an archived project cannot change.
await call('owner', 'v2_create_task', {...scope, title: 'کار', assignee_ids: [ids.member]});
assert.deepEqual(await assignees(project_id), [ids.member]);
await call('owner', 'v2_project_archive', {...scope, archived: true});
await call('owner', 'v2_member_access', {...scope, user_id: ids.member, role: 'viewer'}, 409);
await call('owner', 'v2_project_archive', {...scope, archived: false});
await call('owner', 'v2_member_access', {...scope, user_id: ids.member, role: 'viewer'});
assert.deepEqual(await assignees(project_id), []);
await call('owner', 'v2_member_access', {...scope, user_id: ids.member, role: 'remove'});
assert.equal((await people(project_id)).has(ids.member), false);
await call('member', 'v2_members', scope, 403);

// Access from a linked team is refused as a whole, so the assignments survive.
const {id: team_id} = await call('owner', 'v2_create_project', {kind: 'team', title: 'تیم اعضا', members: [{user_id: ids.member, role: 'Member'}]});
const {invitations} = await call('member', 'v2_invitations');
await call('member', 'v2_accept', {invitation_id: invitations.find(item => item.title === 'تیم اعضا').id});
const {id: linked} = await call('owner', 'v2_create_project', {title: 'پروژهٔ تیمی'});
await call('owner', 'v2_team_link', {team_id, project_id: linked});
list = await people(linked);
assert.deepEqual(flags(list.get(ids.member)), ['member', false, false]);
await call('owner', 'v2_create_task', {project_id: linked, title: 'کار تیمی', assignee_ids: [ids.member]});
for (const role of ['viewer', 'remove'])
  assert.equal((await call('owner', 'v2_member_access', {project_id: linked, user_id: ids.member, role}, 409)).error, 'inherited_access');
assert.deepEqual(await assignees(linked), [ids.member]);

// Someone invited to one project through a team can be removed from that project alone.
const {id: form} = await call('owner', 'v2_create_project', {title: 'پروژهٔ دعوتی', team_members: [{team_id, member_ids: [ids.member]}]});
const invite = (await call('member', 'v2_invitations')).invitations.find(item => item.title === 'پروژهٔ دعوتی');
await call('member', 'v2_accept', {invitation_id: invite.id});
assert.deepEqual(flags((await people(form)).get(ids.member)), ['member', false, true]);
await call('owner', 'v2_member_access', {project_id: form, user_id: ids.member, role: 'remove'});
assert.equal((await people(form)).has(ids.member), false);
await call('member', 'v2_members', {project_id: form}, 403);
assert.ok((await people(linked)).has(ids.member));
assert.equal((await call('owner', 'project_activity_get', {project_id: form})).items[0].event, 'member.remove');
console.log('Passed: project member roles, removal, team access and permissions');
