import test from 'node:test';
import assert from 'node:assert/strict';
import core from '../assets/js/focus-core.js';

const start=1700000000000;
const session='01234567-89ab-cdef-0123-456789abcdef';
const configured=()=>core.transition(core.initial(),{
  type:'CONFIGURE',durations:{focus:60,short:60,long:120}
},start).state;
const move=(state,action,now=start)=>core.transition(state,action,now);

test('pause and resume use timestamps and record once after a suspended tab',()=>{
  let state=move(configured(),{type:'START',id:session,context:{kind:'personal',id:'task:1',title:'کار'}}).state;
  assert.equal(core.remaining(state,start+10000),50000);
  state=move(state,{type:'PAUSE'},start+10000).state;
  assert.equal(core.remaining(state,start+90000),50000);
  state=move(state,{type:'RESUME'},start+90000).state;
  const completed=move(core.restore(JSON.parse(JSON.stringify(state))),{type:'TICK'},start+200000);
  assert.equal(completed.state.status,'completed');
  assert.equal(completed.record.endedAt,start+140000);
  assert.equal(completed.record.context.id,'task:1');
  assert.equal(completed.record.durationSeconds,60);
  assert.equal(move(completed.state,{type:'TICK'},start+300000).record,null);
});
test('fourth focus offers a long break, and breaks return to focus',()=>{
  let state={...configured(),completedFocus:3};
  state=move(state,{type:'START',id:session,context:{kind:'project',id:'8',projectId:2}}).state;
  const result=move(state,{type:'PAUSE'},start+60000);
  assert.equal(result.record.context.projectId,2);
  state=move(result.state,{type:'NEXT'},start+60000).state;
  assert.equal(state.phase,'long');assert.equal(state.status,'idle');
  state=move(state,{type:'START',id:session+'b'},start+60000).state;
  state=move(state,{type:'TICK'},start+180000).state;
  assert.equal(move(state,{type:'NEXT'},start+180000).state.phase,'focus');
});
test('invalid input, cancellation and configuration cannot alter a running duration',()=>{
  const initial=core.initial({focus:0,short:-1,long:999999});
  assert.deepEqual(initial.durations,{focus:1500,short:300,long:900});
  assert.equal(core.context({kind:'project',id:'x',projectId:1}),null);
  assert.equal(core.restore({version:1,phase:'focus',status:'running'}).status,'idle');
  const running=move(configured(),{type:'START',id:session}).state;
  assert.equal(move(running,{type:'CONFIGURE',durations:{focus:120}}).state.durations.focus,60);
  const cancelled=move(running,{type:'CANCEL'},start+1000);
  assert.equal(cancelled.state.status,'idle');assert.equal(cancelled.record,null);
  assert.equal(move(running,{type:'START',id:session+'b'},start+1000).state.sessionId,session);
});
