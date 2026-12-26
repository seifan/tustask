import assert from 'node:assert/strict';
import {chatFixture, uuid} from './chat-fixture.mjs';
const {call, ids, login, team, send, get, direct} = await chatFixture(['owner', 'member', 'viewer', 'leaver', 'outsider', 'other']);
const {id: teamId, room} = await team('owner', {member: 'Member', viewer: 'Viewer', leaver: 'Member'});
const {room: secret} = await team('other', {outsider: 'Member'});
const roomOf = async (user, key) => (await call(user, 'chat_rooms')).rooms.find(r => r.key === key);
const sync = (user, rev, key = room) => call(user, 'chat_sync', {room: key, rev});

// Rights follow the role.
const rights = async (user, key = room) => {const r = await roomOf(user, key); return [r.write, r.attach, r.moderate, r.pin];};
assert.deepEqual(await rights('owner'), [true, true, true, true]);
assert.deepEqual(await rights('member'), [true, true, false, false]);
assert.deepEqual(await rights('viewer'), [false, false, false, false]);
assert.deepEqual(await rights('viewer', direct('owner', 'viewer')), [true, true, false, true]);

const first = await send('owner', room, 'سلام، نشانی https://example.com/a است');
const reply = await send('member', room, 'پاسخ', {reply_to: first});
assert.equal((await get('viewer', room, reply)).reply.id, first);
const hidden = await send('other', secret, 'محرمانه');
await send('owner', room, 'نقل از اتاق دیگر', {reply_to: hidden}, 404);

// Every action refuses a stranger, a viewer who writes, and unknown or malformed rooms.
const actions = {
  chat_messages: {}, chat_sync: {rev: 0}, chat_read: {last_id: first}, chat_send: {body: 'x', client_id: uuid()},
  chat_edit: {message_id: first, body: 'x'}, chat_delete: {message_id: first}, chat_react: {message_id: first, emoji: '👍', on: true},
  chat_pin: {message_id: first, on: true}, chat_mute: {muted: true}, chat_typing: {}, chat_search: {query: 'سلام'}, chat_media: {type: 'link'},
  chat_forward: {message_id: first, targets: [{room: secret, client_id: uuid()}]}, chat_avatars: {user_ids: [ids.owner]},
  chat_thumbs: {file_ids: [1]}, chat_file: {message_id: first, file_id: 1}, chat_upload_start: {upload_key: uuid(), name: 'a.txt', size: 1}
};
for (const [action, data] of Object.entries(actions)) await call('outsider', action, {room, ...data}, 403);
await call('owner', 'v2_team_member', {team_id: teamId, user_id: ids.leaver, role: 'remove'});
for (const [action, data] of Object.entries(actions)) await call('leaver', action, {room, ...data}, 403);
for (const action of ['chat_send', 'chat_edit', 'chat_delete', 'chat_react', 'chat_pin', 'chat_typing', 'chat_upload_start']) await call('viewer', action, {room, ...actions[action]}, 403);
for (const bad of ['team:0', 'team:' + teamId + ' ', 'direct:1:1', direct('owner', 'other'), 'direct:' + ids.member + ':' + ids.owner, null, 5, ['team:' + teamId]])
  if (bad !== direct('owner', 'member')) await call('owner', 'chat_messages', {room: bad}, 403);
await call(null, 'chat_sync', {room, rev: 0}, 401);

// Edits: only the author, and an edit of an old message arrives through the revision cursor.
let {rev} = await call('viewer', 'chat_messages', {room});
await call('member', 'chat_edit', {room, message_id: first, body: 'x'}, 403);
await call('owner', 'chat_edit', {room, message_id: first, body: '  '}, 400);
await call('owner', 'chat_edit', {room, message_id: first, body: 'متن تازه'});
let change = await sync('viewer', rev);
assert.deepEqual(change.messages.map(m => [m.id, m.body, m.edited]), [[first, 'متن تازه', true]]);
assert.equal((await call('member', 'chat_media', {room, type: 'link'})).messages.length, 0);
rev = change.rev;
assert.equal((await sync('viewer', rev)).messages.length, 0);

// Reactions toggle, count once per person and come from the fixed list.
for (const user of ['owner', 'member', 'member']) await call(user, 'chat_react', {room, message_id: first, emoji: '👍', on: true});
await call('owner', 'chat_react', {room, message_id: first, emoji: '<b>', on: true}, 400);
assert.deepEqual((await get('member', room, first)).reactions, [{emoji: '👍', count: 2, mine: true}]);
await call('owner', 'chat_react', {room, message_id: first, emoji: '👍', on: false});
assert.deepEqual((await get('owner', room, first)).reactions, [{emoji: '👍', count: 1, mine: false}]);

// Pins: managers in a team, either person in a private chat.
await call('member', 'chat_pin', {room, message_id: first, on: true}, 403);
await call('owner', 'chat_pin', {room, message_id: first, on: true});
assert.deepEqual((await sync('viewer', rev)).pins.map(p => p.id), [first]);
const dm = direct('owner', 'member'), private1 = await send('owner', dm, 'خصوصی');
await call('member', 'chat_pin', {room: dm, message_id: private1, on: true});
await call('member', 'chat_delete', {room: dm, message_id: private1}, 403);

// Mentions reach current members only, notify once and stay visible in a muted room.
await call('member', 'chat_mute', {room, muted: true});
const text = `@${login.member} و @${login.outsider} و @${login.owner}x و a@${login.viewer}`;
const mention = await send('owner', room, text);
assert.deepEqual((await get('owner', room, mention)).mentions, [{id: ids.member, name: login.member}]);
const notes = async user => (await call(user, 'v2_notifications')).notifications.filter(n => n.kind === 'chat_mention');
await call('owner', 'chat_edit', {room, message_id: mention, body: text + '!'});
assert.equal((await notes('member')).length, 1); assert.equal((await notes('outsider')).length, 0);
assert.equal(JSON.parse((await notes('member'))[0].payload).room, room);
let info = await roomOf('member', room);
assert.deepEqual([info.muted, info.mentions], [true, 1]); assert.ok(info.unread >= 1);

// Sent, delivered, read and typing.
const receipt = async user => (await sync('owner', rev)).people.find(p => p.id === ids[user]);
const tick = await send('owner', room, 'رسید');
assert.ok((await receipt('viewer')).delivered < tick);
await call('viewer', 'chat_rooms');
let state = await receipt('viewer'); assert.equal(state.delivered, tick); assert.ok(state.read < tick);
await call('viewer', 'chat_read', {room, last_id: tick});
state = await receipt('viewer'); assert.equal(state.read, tick);
assert.deepEqual(Object.keys(state).sort(), ['avatar', 'delivered', 'id', 'name', 'read', 'username']);
assert.ok(!(await sync('owner', rev)).people.some(p => p.id === ids.leaver));
await call('member', 'chat_typing', {room});
assert.deepEqual((await sync('owner', rev)).typing, [ids.member]); assert.deepEqual((await sync('member', rev)).typing, []);

// Search treats wildcards as text.
await send('owner', room, 'تخفیف 50% ویژه');
assert.equal((await call('viewer', 'chat_search', {room, query: '50%'})).messages.length, 1);
assert.equal((await call('viewer', 'chat_search', {room, query: '5_%'})).messages.length, 0);

// Forwarding: only to rooms the sender may write in, all or nothing, without naming the source.
const target = client_id => ({room: dm, client_id});
await call('owner', 'chat_forward', {room, message_id: first, targets: [target(uuid()), {room: secret, client_id: uuid()}]}, 403);
assert.ok(!(await call('owner', 'chat_messages', {room: dm})).messages.some(m => m.forwarded));
await call('viewer', 'chat_forward', {room, message_id: first, targets: [{room, client_id: uuid()}]}, 403);
const once = uuid(), {ids: copies} = await call('viewer', 'chat_forward', {room, message_id: first, targets: [{room: direct('viewer', 'member'), client_id: once}]});
assert.deepEqual((await call('viewer', 'chat_forward', {room, message_id: first, targets: [{room: direct('viewer', 'member'), client_id: once}]})).ids, copies);
const copy = await get('member', direct('viewer', 'member'), Object.values(copies)[0]);
assert.equal(copy.forwarded, true); assert.equal(copy.sender_id, ids.viewer); assert.ok(!JSON.stringify(copy).includes(login.owner));
await call('viewer', 'chat_edit', {room: direct('viewer', 'member'), message_id: copy.id, body: 'جعل'}, 403);

// Deleting blanks the text everywhere. Managers may delete other people's messages.
await call('member', 'chat_delete', {room, message_id: first}, 403);
await call('owner', 'chat_delete', {room, message_id: reply});
await call('owner', 'chat_delete', {room, message_id: first});
change = await sync('viewer', rev);
const gone = change.messages.find(m => m.id === first);
assert.deepEqual([gone.deleted, gone.body, gone.reactions, gone.pinned], [true, '', [], false]);
assert.equal(change.pins.length, 0);
for (const action of ['chat_react', 'chat_edit', 'chat_delete', 'chat_pin', 'chat_forward']) await call('owner', action, {room, ...actions[action], targets: [target(uuid())]}, 404);
assert.equal((await call('owner', 'chat_search', {room, query: 'متن تازه'})).messages.length, 0);

// Project rooms use the project's own roles.
const {id: project} = await call('owner', 'v2_create_project', {title: 'پروژهٔ چت'}), projectRoom = 'project:' + project;
for (const [user, role] of [['member', 'member'], ['outsider', 'viewer']]) {
  const {id: invitation_id} = await call('owner', 'v2_invite', {project_id: project, username: login[user], role});
  await call(user, 'chat_messages', {room: projectRoom}, 403);
  await call(user, 'v2_accept', {invitation_id});
}
assert.deepEqual([await rights('owner', projectRoom), await rights('member', projectRoom), await rights('outsider', projectRoom)],
  [[true, true, true, true], [true, true, false, false], [false, false, false, false]]);
await send('outsider', projectRoom, 'x', {}, 403);
assert.equal((await sync('member', 0, projectRoom)).people.length, 3);

// The same message sent several times at once is stored once, and paging meets both ends.
const client_id = uuid(), same = await Promise.all(Array.from({length: 4}, () => call('member', 'chat_send', {room, body: 'همزمان', client_id})));
assert.equal(new Set(same.map(r => r.id)).size, 1);
const many = []; for (let i = 0; i < 60; i++) many.push(await send('owner', dm, 'پیام ' + i));
let page = await call('member', 'chat_messages', {room: dm}); assert.equal(page.messages.length, 50); assert.equal(page.more, true);
page = await call('member', 'chat_messages', {room: dm, before: page.messages[0].id}); assert.equal(page.more, false);
page = await call('member', 'chat_messages', {room: dm, around: many[29]}); assert.equal(page.newer, true); assert.ok(page.messages.some(m => m.id === many[29]));
page = await call('member', 'chat_messages', {room: dm, after: page.messages.at(-1).id}); assert.equal(page.messages.at(-1).id, many[59]); assert.equal(page.newer, false);
await call('member', 'chat_messages', {room: dm, before: 5, after: 2}, 400);

// Pictures: only people the viewer shares the room with.
await call('owner', 'avatar_get');
assert.deepEqual((await call('owner', 'chat_avatars', {room, user_ids: [ids.outsider]})).avatars, {});
assert.deepEqual((await call('owner', 'chat_avatars', {user_ids: [ids.outsider]})).avatars, {});
console.log('Chat roles, sync, edits, reactions, pins, mentions, receipts, forwarding, deletion and paging passed.');
