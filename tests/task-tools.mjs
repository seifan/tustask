import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext, runInContext} from 'node:vm';

const source = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const inline = source.match(/<script>([\s\S]*?)<\/script>/)[1];
new Function(inline);
const context = createContext({
  window:{addEventListener(){}},
  document:{
    addEventListener(){},
    querySelectorAll(){return [];},
    getElementById(id){return id==='syncRetry'?{addEventListener(){}}:null;},
    documentElement:{style:{setProperty(){}},classList:{toggle(){}}}
  },
  navigator:{},
  requestAnimationFrame(){return 1;}
});
runInContext(inline.slice(0,inline.indexOf("$('bLogin').addEventListener")),context);
for (const [repeat, day] of [['daily', '2026-12-16'], ['weekly', '2026-12-22']]) {
  const result = runInContext(`
    tasks=[{id:'p',title:'Repeat',status:'todo',repeat:'${repeat}',reminderAt:'2026-12-15T09:00',steps:[{id:'s',done:true}]}];
    var parent=tasks[0];
    setTaskStatus(parent,'done');
    setTaskStatus(parent,'todo');
    setTaskStatus(parent,'done');
    JSON.stringify(tasks);
  `, context);
  const [next,parent] = JSON.parse(result);
  assert.equal(parent.status,'done');
  assert.ok(parent.completedAt);
  assert.equal(next.status,'todo');
  assert.equal(next.reminderAt,day+'T09:00');
  assert.equal(next.steps[0].done,false);
  assert.equal(JSON.parse(result).length,2);
}
const monthly = runInContext(`
  var d = new Date(2026, 8, 22, 9);
  var p = jalaliParts(d);
  var next = nextOccurrence(d,'monthly',p.day);
  JSON.stringify([p,jalaliParts(next),next.getHours()]);
`,context);
const [p,next,hour] = JSON.parse(monthly);
assert.equal(next.month,p.month+1);
assert.equal(next.day,30);
assert.equal(hour,9);
