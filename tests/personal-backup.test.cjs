const {test}=require('node:test');
const assert=require('node:assert/strict');
const backup=require('../assets/js/personal-backup.js');
const sync=require('../assets/js/personal-sync.js');
const focus=require('../assets/js/focus-core.js');
const task=(id,title,extra={})=>({id,title,status:'todo',cat:'کار',steps:[{id:'a',text:'مرحله',done:false}],...extra});
const meta=categories=>({_viratasksMeta:true,categories});
const initial=[task('a','کار اول'),meta(['کار'])];
test('round trip preserves Persian text and subtasks',()=>{
 const encoded=backup.encode('example_owner',initial);
 assert.deepEqual(backup.decode(encoded,'example_owner'),initial);
 assert.doesNotMatch(encoded,/token|password/);
});
test('rejects importing a backup belonging to another account',()=>{
 assert.throws(()=>backup.decode(backup.encode('example_owner',initial),'alice'));
});
test('restore adds missing tasks without overwriting existing IDs',()=>{
 const result=backup.merge(initial,[task('a','different'),task('b','کار دوم'),meta(['خانه'])]);
 assert.equal(result.added,1);assert.equal(result.skipped,1);
 assert.equal(result.data[0].title,'کار اول');
 assert.deepEqual(result.data[2].categories,['کار','خانه']);
});
test('rejects duplicate IDs, malformed backup, oversized data',()=>{
 assert.throws(()=>backup.encode('example_owner',[task('a','one'),task('a','two')]));
 assert.throws(()=>backup.decode('oops','example_owner'));
 assert.throws(()=>backup.encode('example_owner',[task('a','x'.repeat(2000001))]));
});
test('merge does not mutate prior data',()=>{
 const expected=JSON.stringify(initial);
 backup.merge(initial,[task('b','new'),meta(['خانه'])]);
 assert.equal(JSON.stringify(initial),expected);
});
test('offline sync combines separate changes',()=>{
 const base=[task('a','one'),task('b','two')];
 const local=[task('a','new local'),task('b','two')];
 const remote=[task('a','one'),task('b','new remote')];
 const r=sync.merge(base,local,remote);
 assert.equal(r.conflicts,0);
 assert.equal(r.data.find(x=>x.id==='a').title,'new local');
 assert.equal(r.data.find(x=>x.id==='b').title,'new remote');
});
test('offline sync detects conflicts instead of silently discarding edits',()=>{
 assert.equal(sync.merge([task('a','base')],[task('a','local')],[task('a','remote')]).conflicts,1);
 assert.equal(sync.merge([task('a','base')],[task('a','local')],[task('a','remote')],'remote').data[0].title,'remote');
});
test('focus timer initial phase and settings',()=>{
 const state=focus.initial({focus:60,short:120,long:180});
 assert.equal(state.remainingMs,60000);
 assert.equal(state.status,'idle');
});
