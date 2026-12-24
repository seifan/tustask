const test=require('node:test'),assert=require('node:assert/strict');
const a=require('../assets/js/profile-avatar.js');
test('only JPEG PNG WebP up to 8 MiB are accepted',()=>{for(const type of ['image/jpeg','image/png','image/webp'])assert.equal(a.validFile({type,size:1}),true);for(const type of ['image/svg+xml','text/html','application/octet-stream'])assert.equal(a.validFile({type,size:1}),false);assert.equal(a.validFile({type:'image/jpeg',size:9*1024*1024}),false);});
test('data image source only allows bounded base64',()=>{assert.equal(a.source('QUJD'),'data:image/jpeg;base64,QUJD');assert.equal(a.source('https://example.com/image.jpg'),null);assert.equal(a.source('data:image/svg+xml,abc'),null);assert.equal(a.source('x'.repeat(160001)),null);});
