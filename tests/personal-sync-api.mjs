import assert from 'node:assert/strict';
const root = new URL(process.env.VIRATASK_TEST_URL || 'http://127.0.0.1:8082');
assert.equal(root.hostname, '127.0.0.1');
const second = new URL(process.env.VIRATASK_TEST_URL_SECOND || root);
assert.equal(second.hostname, '127.0.0.1');
async function request(action, input = {}, server = root) {
  const response = await fetch(new URL('/api.php', server), {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({action, ...input}), signal: AbortSignal.timeout(10000)
  });
  return {status: response.status, data: await response.json()};
}
const registration = await request('register', {email:'sync-' + Date.now(), password:'fixture-password'});
assert.equal(registration.status, 200);
const token = registration.data.token;
const empty = await request('load', {token});
assert.deepEqual(empty.data, {data:null, rev:0});
assert.equal((await request('save', {token, data:[]})).status, 400);
assert.equal((await request('save', {token, data:[], rev:-1})).status, 400);
const docs = [[{id:'a', title:'Device A'}], [{id:'b', title:'Device B'}]];
const writes = await Promise.all(docs.map((data, i) => request('save', {token, data, rev:0}, i ? second : root)));
assert.deepEqual(writes.map(r => r.status).sort(), [200,409]);
const winner = writes.findIndex(r => r.status === 200), loser = 1 - winner;
assert.equal(writes[winner].data.rev, 1);
assert.deepEqual(writes[loser].data, {error:'conflict', rev:1, data:docs[winner]});
assert.deepEqual((await request('load', {token})).data, {data:docs[winner], rev:1});
const updates = await Promise.all(docs.map((data, i) => request('save', {token, data, rev:1}, i ? second : root)));
assert.deepEqual(updates.map(r => r.status).sort(), [200,409]);
const updated = updates.findIndex(r => r.status === 200);
assert.equal(updates[updated].data.rev, 2);
assert.deepEqual((await request('load', {token})).data, {data:docs[updated], rev:2});
assert.equal((await request('save', {token, data:docs[loser], rev:1})).status, 409);
assert.equal((await request('save', {token:'x'.repeat(64), data:[], rev:2})).status, 401);
console.log('Passed: personal revision checks and concurrent first saves');
