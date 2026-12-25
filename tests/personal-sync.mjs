import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
const {merge, equal, saveFailure, retryDelay} = createRequire(import.meta.url)('../assets/js/personal-sync.js');
const task = (id, title) => ({id, title});
const meta = categories => ({_viratasksMeta: true, categories});

test('merges independent edits, additions and deletions', () => {
  const base = [task('a','A'), task('b','B'), meta(['work'])];
  const local = [task('a','A1'), meta(['work']), task('c','C')];
  const remote = [task('a','A'), task('b','B'), task('d','D'), meta(['work','home'])];
  const result = merge(base, local, remote);
  assert.equal(result.conflicts, 0);
  assert.deepEqual(result.data, [task('a','A1'), task('d','D'), meta(['work','home']), task('c','C')]);
});

test('reports edit and delete conflicts and retains independent changes for either choice', () => {
  const base = [task('a','A'), task('b','B')];
  const local = [task('a','Local'), task('c','C')];
  const remote = [task('a','Remote'), task('b','Edited')];
  const mine = merge(base, local, remote, 'local');
  assert.equal(mine.conflicts, 2);
  assert.equal(mine.differences[1].local, undefined);
  assert.deepEqual(mine.data, [task('a','Local'), task('c','C')]);
  assert.deepEqual(merge(base, local, remote, 'remote').data, [task('a','Remote'), task('b','Edited'), task('c','C')]);
});

test('identical edits, metadata conflicts and invalid IDs are safe', () => {
  assert.equal(merge([task('a','A')], [task('a','B')], [task('a','B')]).conflicts, 0);
  assert.equal(merge([meta(['a'])], [meta(['b'])], [meta(['c'])]).conflicts, 1);
  assert.equal(merge([], [task('a','A'), task('a','B')], []).conflicts, 1);
  assert.ok(equal({a:1,b:2}, {b:2,a:1}));
});

test('failed saves are classified and temporary ones back off up to five minutes', () => {
  assert.deepEqual(saveFailure(0), {kind: 'network', temporary: true});
  assert.deepEqual(saveFailure(413), {kind: 'too_big', temporary: false});
  assert.deepEqual(saveFailure(400), {kind: 'rejected', temporary: false});
  for (const status of [200, 409, 429, 500, 503]) assert.deepEqual(saveFailure(status), {kind: 'server', temporary: true});
  assert.deepEqual([0, 1, 2, 10, 5000].map(retryDelay), [5000, 10000, 20000, 300000, 300000]);
});
