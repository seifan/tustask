// Shared setup for the chat API tests. Creates its own accounts, so the files can run at the same time.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createAccount} from './test-account.mjs';
export const uuid = randomUUID;
export async function chatFixture(names) {
  const base = new URL(process.env.VIRATASK_TEST_URL || 'http://127.0.0.1:8082');
  assert.equal(base.hostname, '127.0.0.1');
  const tokens = {}, ids = {}, login = {}, run = randomUUID().slice(0, 8), emails = [];
  async function call(user, action, data = {}, status = 200) {
    const response = await fetch(new URL('/api.php', base), {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action, token: tokens[user], ...data}), signal: AbortSignal.timeout(20000)});
    const text = await response.text();
    assert.equal(response.status, status, user + ' ' + action + ' ' + text.slice(0, 300));
    // No chat response may carry an email address.
    if (action.startsWith('chat_')) assert.ok(!emails.some(email => text.includes(email)), action + ' leaks an email');
    return JSON.parse(text);
  }
  await Promise.all(names.map(async name => {
    const email = 'chat-' + name + '-' + randomUUID() + '@example.test'; emails.push(email);
    tokens[name] = await createAccount(base, email, randomUUID());
    login[name] = name + '_' + run;
    await call(name, 'v2_profile', {username: login[name]});
    ids[name] = (await call(name, 'chat_rooms')).user_id;
  }));
  async function team(owner, members) {
    const title = 'تیم ' + randomUUID();
    const {id} = await call(owner, 'v2_create_project', {title, kind: 'team',
      members: Object.entries(members).map(([name, role]) => ({user_id: ids[name], role}))});
    for (const name of Object.keys(members)) {
      const invite = (await call(name, 'v2_invitations')).invitations.find(row => row.title === title);
      await call(name, 'v2_accept', {invitation_id: invite.id});
    }
    return {id: Number(id), room: 'team:' + id};
  }
  const send = async (user, room, body, extra = {}, status = 200) => (await call(user, 'chat_send', {room, body, client_id: randomUUID(), ...extra}, status)).id;
  const get = async (user, room, id) => (await call(user, 'chat_messages', {room, around: id})).messages.find(m => m.id === id);
  const direct = (a, b) => 'direct:' + Math.min(ids[a], ids[b]) + ':' + Math.max(ids[a], ids[b]);
  return {call, ids, login, team, send, get, direct};
}
