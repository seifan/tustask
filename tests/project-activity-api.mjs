// Project activity timeline on the fixture stack (see README). Creates its own project.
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
for (const account of ['owner', 'member', 'outsider'])
  tokens[account] = (await call(null, 'login', {email: account, password: 'fixture-password'})).token;
await call('member', 'v2_profile', {username: 'member'});

const {id: project_id} = await call('owner', 'v2_create_project', {title: 'پروژهٔ تاریخچه'});
const scope = {project_id};
const feed = async (input = {}, account = 'owner') => call(account, 'project_activity_get', {...scope, ...input});
const newest = async (count = 1) => (await feed()).items.slice(0, count);
const change = (item, field) => item.data.changes.find(entry => entry.field === field);
async function write(action, input, expected) {
  const {project} = await call('owner', 'project_structure_get', scope);
  return call('owner', action, {...scope, revision: project.schedule_revision, ...input}, expected);
}
const save = (entity, data, id) => write('project_structure_save', {entity, data, ...(id ? {id} : {})});

assert.deepEqual((await feed()).items.map(item => item.event), ['project.create']);
await call('outsider', 'project_activity_get', scope, 403);
await call('outsider', 'project_activity_avatars', {...scope, user_ids: [1]}, 403);

// Membership and assignment.
const {id: invitation_id} = await call('owner', 'v2_invite', {...scope, username: 'member'});
await call('member', 'v2_accept', {invitation_id});
let [item] = await newest();
assert.deepEqual([item.event, item.actor_id, item.data.title], ['member.add', 2, 'member']);
const {id: phase} = await save('phase', {title: 'طراحی'});
const {id: task} = await save('task', {title: 'صفحهٔ اصلی', phase_id: phase, assignee_ids: [2]});
let items = await newest(2);
assert.deepEqual(items.map(entry => entry.event).sort(), ['task.assign', 'task.create']);
assert.deepEqual(change(items.find(entry => entry.event === 'task.assign'), 'assignees'), {field: 'assignees', from: '', to: 'member'});

// Old and new values, through both the current and the earlier API.
await save('task', {title: 'صفحهٔ اصلی سایت', priority: 'urgent', end_date: '2030-02-03'}, task);
[item] = await newest();
assert.equal(item.event, 'task.update');
assert.deepEqual(change(item, 'title'), {field: 'title', from: 'صفحهٔ اصلی', to: 'صفحهٔ اصلی سایت'});
assert.deepEqual(change(item, 'priority'), {field: 'priority', from: 'normal', to: 'urgent'});
assert.deepEqual(change(item, 'due_at'), {field: 'due_at', from: '', to: '2030-02-03'});
await call('owner', 'v2_schedule', {...scope, task_id: task, due_date: '2030-02-09'});
assert.deepEqual(change((await newest())[0], 'due_at'), {field: 'due_at', from: '2030-02-03', to: '2030-02-09'});
await call('member', 'v2_status', {task_id: task, status: 'doing'});
[item] = await newest();
assert.deepEqual([item.event, item.actor_id, item.data.status, item.data.auto], ['task.status', 2, 'doing', false]);
assert.deepEqual(change(item, 'status'), {field: 'status', from: 'در انتظار شروع', to: 'در حال انجام'});
await write('project_task_progress', {task_id: task, progress: 40});
[item] = await newest();
assert.deepEqual([item.event, change(item, 'progress').to], ['task.progress', '40']);

// Saving without a change, a rejected write and a preview leave no trace.
const before = (await newest())[0].key;
await save('task', {title: 'صفحهٔ اصلی سایت'}, task);
await write('project_schedule_preview', {changes: [{task_id: task, end_date: '2031-01-01'}]});
await call('owner', 'v2_status', {task_id: task, status: 'wrong'}, 400);
assert.equal((await newest())[0].key, before);

// Comments and attachments. Times have one-second precision, so keep the comment later than the log rows.
await new Promise(resolve => setTimeout(resolve, 1100));
await call('member', 'v2_stage_comment', {...scope, task_id: task, body: 'رنگ‌ها ۱۰۰٪ تأیید شد'});
[item] = await newest();
assert.deepEqual([item.event, item.actor_id, item.data.body, item.data.title], ['comment.add', 2, 'رنگ‌ها ۱۰۰٪ تأیید شد', 'صفحهٔ اصلی سایت']);
const {attachment_id} = await write('project_task_attachment', {operation: 'upload', task_id: task, attachment: {name: 'logo.png', data: 'aGk='}});
[item] = await newest();
assert.deepEqual([item.event, item.data.title, item.data.parent], ['attachment.add', 'logo.png', 'صفحهٔ اصلی سایت']);
await write('project_task_attachment', {operation: 'delete', task_id: task, attachment_id});
assert.equal((await newest())[0].event, 'attachment.remove');

// A parent's status follows its subtask and is marked as automatic.
const {id: subtask} = await save('subtask', {title: 'سربرگ', parent_id: task});
await write('project_task_progress', {task_id: subtask, status: 'done'});
items = (await newest(2)).filter(entry => entry.event === 'task.status');
assert.deepEqual(items.map(entry => [entry.data.title, entry.data.auto]).sort(), [['سربرگ', false], ['صفحهٔ اصلی سایت', true]]);

// Checklist, promotion, conversion and deletion are reported once each.
const {id: other} = await save('task', {title: 'محتوا'});
const {id: item_id} = await write('project_checklist_save', {task_id: other, title: 'متن معرفی'});
assert.deepEqual((await newest()).map(entry => [entry.event, entry.data.parent]), [['checklist.add', 'محتوا']]);
await write('project_checklist_promote', {item_id});
assert.equal((await newest())[0].event, 'checklist.promote');
await write('project_task_convert_phase', {task_id: other, confirm: true});
assert.deepEqual((await newest(2)).map(entry => entry.event), ['task.convert', 'checklist.promote']);
await write('project_structure_delete', {entity: 'phase', id: phase, confirm: true});
[item] = await newest();
assert.deepEqual([item.event, item.data.title, item.data.count], ['phase.delete', 'طراحی', 2]);

// Project changes.
await save('project', {title: 'پروژهٔ تازه'});
assert.deepEqual(change((await newest())[0], 'title'), {field: 'title', from: 'پروژهٔ تاریخچه', to: 'پروژهٔ تازه'});
await call('owner', 'v2_project_archive', {...scope, archived: true});
await call('owner', 'v2_project_archive', {...scope, archived: true});
await call('owner', 'v2_project_archive', {...scope, archived: false});
assert.deepEqual((await newest(3)).map(entry => entry.event), ['project.restore', 'project.archive', 'project.update']);

// Paging returns every row exactly once, in the same order.
for (const body of ['یک', 'دو', 'سه']) {
  const target = (await save('task', {title: 'وظیفهٔ ' + body})).id;
  await call('owner', 'v2_stage_comment', {...scope, task_id: target, body});
}
const all = (await feed({limit: 100})).items.map(entry => entry.key), paged = [];
let cursor = null;
do {
  const page = await feed({limit: 4, ...(cursor ? {cursor} : {})});
  assert.ok(page.items.length <= 4);
  assert.equal(Boolean(page.people), !cursor);
  paged.push(...page.items.map(entry => entry.key)); cursor = page.cursor;
} while (cursor);
assert.equal(new Set(paged).size, paged.length);
assert.deepEqual([...paged].sort(), [...all].sort());

// Filters and search.
const people = (await feed()).people;
assert.deepEqual(people.map(person => person.id).sort(), [1, 2]);
assert.ok((await feed({user_id: 2})).items.every(entry => entry.actor_id === 2));
assert.deepEqual([...new Set((await feed({type: 'comment'})).items.map(entry => entry.event))], ['comment.add']);
assert.ok((await feed({type: 'status'})).items.every(entry => /^task\.(status|progress)$/.test(entry.event)));
assert.deepEqual((await feed({search: 'LOGO.png'})).items.map(entry => entry.event), ['attachment.remove', 'attachment.add']);
assert.ok((await feed({search: 'صفحهٔ اصلی', type: 'task'})).items.length >= 2);
assert.ok((await feed({search: 'بالا'})).items.some(entry => entry.data.changes?.some(value => value.to === 'urgent')));
assert.equal((await feed({search: 'changes'})).items.length, 0);
assert.equal((await feed({search: '%'})).items.length, 0);
await call('owner', 'project_activity_get', {...scope, type: 'nope'}, 400);
await call('owner', 'project_activity_get', {...scope, cursor: {log: 'x'}}, 400);
await call('owner', 'project_activity_get', {...scope, limit: 1000}, 400);
await call('owner', 'project_activity_avatars', {...scope, user_ids: 'x'}, 400);
assert.deepEqual((await call('owner', 'project_activity_avatars', {...scope, user_ids: [1, 4]})).avatars, {});
console.log('Passed: project activity log, history values, paging, filters and access');
