const test=require('node:test'),assert=require('node:assert/strict'),s=require('../assets/js/task-schedule.js');
test('relative reminders count back from the due time, or 09:00 when there is none',()=>{
  assert.deepEqual(s.times('2026-12-25T14:30',[{before:0},{before:5},{before:60},{before:1440}]),['2026-12-24T14:30','2026-12-25T13:30','2026-12-25T14:25','2026-12-25T14:30']);
  assert.deepEqual(s.times('2026-12-25',[{before:15}]),['2026-12-25T08:45']);
  assert.deepEqual(s.times('',[{before:15},{at:'2026-12-25T10:00'}]),['2026-12-25T10:00']);
});
test('apply keeps the earliest reminder for older clients and drops relative ones without a due date',()=>{
  const task=s.apply({id:'a',remindedAt:'x'},'2026-12-25T14:30',[{before:5},{before:60}]);
  assert.equal(task.reminderAt,'2026-12-25T13:30');assert.equal(task.reminderUtc,task.reminderUtcs[0]);assert.equal(task.reminderUtcs.length,2);assert.equal(task.remindedAt,undefined);
  s.apply(task,'',task.reminders);
  assert.deepEqual([task.due_at,task.reminders,task.reminderAt,task.reminderUtc,task.reminderUtcs],['',[],'',undefined,undefined]);
});
test('a reminder changed by an older client replaces the list',()=>{
  const task=s.apply({id:'a'},'2026-12-25T14:30',[{before:5},{before:60}]);
  assert.equal(s.remindersOf(task).length,2);
  task.reminderAt='2026-12-26T08:00';delete task.reminderUtc;
  assert.deepEqual(s.remindersOf(task),[{at:'2026-12-26T08:00'}]);
  s.stampUtc(task);assert.equal(task.reminderUtcs,undefined);assert.ok(task.reminderUtc);
  task.reminderAt='';assert.deepEqual(s.remindersOf(task),[]);
  assert.deepEqual(s.remindersOf({reminderAt:'2026-12-26T08:00'}),[{at:'2026-12-26T08:00'}]);
});
test('reminders are added once and edited in place',()=>{
  let list=s.add(s.add([],{before:5}),{before:5});assert.deepEqual(list,[{before:5}]);
  list=s.add(list,{before:30});list=s.add(list,{at:'2026-12-25T10:00'},0);assert.deepEqual(list,[{at:'2026-12-25T10:00'},{before:30}]);
  assert.deepEqual(s.add(list,{before:30},0),[{before:30}]);
});
test('each delivered reminder is followed by the next one',()=>{
  const task=s.apply({id:'a'},'2026-12-25T14:30',[{before:5},{before:60}]),now=new Date(2026,11,25,13,0);
  assert.equal(s.nextReminder(task,now),'2026-12-25T13:30');s.markReminded(task,'2026-12-25T13:30');
  assert.equal(s.nextReminder(task,now),'2026-12-25T14:25');s.markReminded(task,'2026-12-25T14:25');assert.equal(s.nextReminder(task,now),'');
});
test('repeats shift dates by whole days and keep the kind of due date',()=>{
  const next=s.shift({due_at:'2026-12-25',reminders:[{at:'2026-12-24T20:00'}],reminderAt:'2026-12-24T20:00'},new Date(2026,11,25),new Date(2027,0,1));
  assert.deepEqual(next,{due:'2027-01-01',reminders:[{at:'2026-12-31T20:00'}]});
});
test('overdue respects an optional time',()=>{
  const now=new Date(2026,11,25,12,0);
  assert.equal(s.isOverdue({due_at:'2026-12-25'},now),false);assert.equal(s.isOverdue({due_at:'2026-12-24'},now),true);
  assert.equal(s.isOverdue({due_at:'2026-12-25T11:00'},now),true);assert.equal(s.isOverdue({due_at:'2026-12-24',status:'done'},now),false);
});
test('unknown dates and priorities are contained',()=>{
  assert.equal(s.parse('2026-02-31'),null);assert.equal(s.priority(9).name,'urgent');assert.equal(s.priority(undefined).name,'low');assert.equal(s.priority(2).name,'high');
});
