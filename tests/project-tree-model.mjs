import test from 'node:test';
import assert from 'node:assert/strict';
import tree from '../assets/js/project-tree.js';

test('groups mixed database identifiers, root tasks and nested items',()=>{
  const model=tree.buildModel({
    phases:[{id:'4'}],
    tasks:[{id:1,phase_id:null},{id:'2',phase_id:4},{id:3,parent_id:'2',phase_id:'4'},
      {id:5,phase_id:999}],
    checklist:[{id:8,task_id:'3'}],
    assignments:[{task_id:2,user_id:'7'}],
    phase_assignments:[{phase_id:4,user_id:9}]
  });
  assert.deepEqual(model.roots.get(null).map(t=>t.id),[1,5]);
  assert.deepEqual(model.roots.get('4').map(t=>t.id),['2']);
  assert.equal(model.children.get('2')[0].id,3);
  assert.equal(model.checks.get('3')[0].id,8);
  assert.deepEqual(model.owners.get('task:2'),['7']);
  assert.deepEqual(model.owners.get('phase:4'),[9]);
});
test('identifies unfinished prerequisites using effective status',()=>{
  const model=tree.buildModel({tasks:[{id:1,status:'done',effective_status:'doing'},{id:2,status:'todo'}],
    dependencies:[{task_id:'2',prerequisite_id:'1'}]});
  assert.ok(model.blocked.has('2'));
});
