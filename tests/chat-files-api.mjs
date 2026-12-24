import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {chatFixture, uuid} from './chat-fixture.mjs';
const {call, ids, team, send, get, direct} = await chatFixture(['owner', 'member', 'viewer', 'outsider', 'other']);
const {room} = await team('owner', {member: 'Member', viewer: 'Viewer'});
const {room: secret} = await team('other', {outsider: 'Member'});
const CHUNK = 524288;
async function upload(user, name, bytes, {to = room, status = 200, thumb} = {}) {
  const {file_id} = await call(user, 'chat_upload_start', {room: to, upload_key: uuid(), name, size: bytes.length});
  for (let seq = 0; seq * CHUNK < bytes.length; seq++)
    await call(user, 'chat_upload_chunk', {file_id, seq, data: bytes.subarray(seq * CHUNK, (seq + 1) * CHUNK).toString('base64')});
  await call(user, 'chat_upload_finish', {file_id, thumb}, status);
  return file_id;
}
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const pdf = Buffer.concat([Buffer.from('%PDF-1.7\n'), randomBytes(CHUNK * 2 + 77)]);

// A file larger than one chunk comes back byte for byte.
const big = await upload('member', 'گزارش نهایی.pdf', pdf);
const message = await send('member', room, '', {files: [big]});
const stored = (await get('viewer', room, message)).files;
assert.deepEqual(stored.map(f => [f.id, f.name, f.kind, f.mime, f.size]), [[big, 'گزارش نهایی.pdf', 'file', 'application/pdf', pdf.length]]);
async function download(user, key, message_id, file_id) {
  const parts = []; let chunks = 1;
  for (let seq = 0; seq < chunks; seq++) {const part = await call(user, 'chat_file', {room: key, message_id, file_id, seq}); chunks = part.chunks; parts.push(Buffer.from(part.data, 'base64'));}
  return Buffer.concat(parts);
}
assert.ok((await download('viewer', room, message, big)).equals(pdf));

// Access is checked on the room, the message and the file together.
await call('outsider', 'chat_file', {room, message_id: message, file_id: big}, 403);
await call('outsider', 'chat_file', {room: secret, message_id: message, file_id: big}, 404);
const foreign = await upload('other', 'secret.txt', Buffer.from('راز'), {to: secret}), foreignMessage = await send('other', secret, 'فایل', {files: [foreign]});
await call('owner', 'chat_file', {room, message_id: foreignMessage, file_id: foreign}, 404);
await call('owner', 'chat_file', {room, message_id: message, file_id: foreign}, 404);
await call('owner', 'chat_send', {room, body: 'x', client_id: uuid(), files: [foreign]}, 400);
await call('owner', 'chat_send', {room, body: 'x', client_id: uuid(), files: [big]}, 400);
await call('owner', 'chat_upload_finish', {file_id: foreign}, 404);
await call('owner', 'chat_upload_cancel', {file_id: foreign}, 404);
await call('viewer', 'chat_upload_start', {room, upload_key: uuid(), name: 'a.txt', size: 3}, 403);

// Names, sizes and contents that do not match the allowed types are refused.
const start = (name, size, status) => call('member', 'chat_upload_start', {room, upload_key: uuid(), name, size}, status);
for (const name of ['a.svg', 'a.html', 'a.php', 'a.js', 'a.exe', 'a.pdf.exe', 'noext', '../a.txt', 'a\\b.txt', 'a\u202Etxt.pdf', '.']) await start(name, 5, 400);
await start('a.pdf', 10485761, 413); await start('a.pdf', 0, 400); await start('a.pdf', '5', 400);
const exe = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(60)]);
for (const name of ['a.pdf', 'a.png', 'a.jpg', 'a.docx', 'a.doc', 'a.zip', 'a.txt']) await upload('member', name, exe, {status: 400});
await upload('member', 'a.jpg', png, {status: 400});
await upload('member', 'a.png', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), {status: 400});

// Chunks: right length, in order, resumable, and unfinished files cannot be sent or read.
const key = uuid(), body = {room, upload_key: key, name: 'b.pdf', size: pdf.length}, {file_id} = await call('member', 'chat_upload_start', body);
const chunk = (seq, data, status = 200) => call('member', 'chat_upload_chunk', {file_id, seq, data: data.toString('base64')}, status);
await chunk(0, pdf.subarray(0, 100), 400); await chunk(1, pdf.subarray(CHUNK, CHUNK * 2), 400); await chunk(3, pdf.subarray(0, 77), 400);
await chunk(0, pdf.subarray(0, CHUNK));
assert.equal((await call('member', 'chat_upload_start', body)).next, 1);
await call('member', 'chat_upload_start', {...body, size: 5}, 409);
await call('member', 'chat_upload_finish', {file_id}, 409);
await call('member', 'chat_send', {room, body: 'x', client_id: uuid(), files: [file_id]}, 400);
await call('member', 'chat_upload_cancel', {file_id}); await call('member', 'chat_upload_finish', {file_id}, 404);
await call('member', 'chat_send', {room, body: '', client_id: uuid()}, 400);
await call('member', 'chat_send', {room, body: 'x', client_id: uuid(), files: [1, 2, 3, 4, 5, 6]}, 400);

// Media lists, and a forwarded copy that outlives the original message.
const image = await upload('member', 'عکس.png', png, {thumb: 'bm90IGEganBlZw=='}), picture = await send('member', room, 'تصویر', {files: [image]});
const seen = (await get('owner', room, picture)).files[0]; assert.deepEqual([seen.kind, seen.width, seen.thumb], ['image', 1, false]);
const media = async type => (await call('viewer', 'chat_media', {room, type})).messages.map(m => m.id);
assert.deepEqual(await media('image'), [picture]); assert.deepEqual(await media('file'), [message]);
const dm = direct('owner', 'viewer');
const {ids: copies} = await call('owner', 'chat_forward', {room, message_id: message, targets: [{room: dm, client_id: uuid()}]}), copy = copies[dm];
await call('member', 'chat_delete', {room, message_id: message});
await call('owner', 'chat_file', {room, message_id: message, file_id: big}, 404);
assert.ok((await download('viewer', dm, copy, big)).equals(pdf));
await call('member', 'chat_file', {room: dm, message_id: copy, file_id: big}, 403);
await call('owner', 'chat_delete', {room: dm, message_id: copy});
await call('member', 'chat_upload_finish', {file_id: big}, 404);
console.log('Chat uploads, type checks, download access, resume, media and shared file lifetime passed.');
