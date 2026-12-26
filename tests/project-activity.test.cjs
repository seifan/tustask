const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const activity=require('../assets/js/project-activity.js');
const text=(event,data={},extra={})=>activity.describe({event,data,...extra}).text.join('');

test('describes events in Persian with their type',()=>{
  assert.equal(text('task.status',{title:'صفحه'}),'وضعیت «صفحه» را تغییر داد');
  assert.equal(text('phase.delete',{title:'طراحی',count:2}),'فاز «طراحی» را همراه با 2 زیرمجموعه حذف کرد');
  assert.equal(text('attachment.add',{title:'a.png',parent:'صفحه'}),'فایل «a.png» را به «صفحه» پیوست کرد');
  assert.equal(text('member.add',{title:'sara',user_id:2},{actor_id:2}),'به پروژه پیوست');
  assert.equal(text('member.add',{title:'sara',user_id:2},{actor_id:1}),'«sara» را به پروژه افزود');
  assert.equal(activity.describe({event:'task.update',data:{changes:[{field:'phase'}]}}).icon,'move');
  assert.equal(activity.describe({event:'task.update',data:{changes:[{field:'phase'},{field:'title'}]}}).icon,'edit');
});
test('older and unknown rows still read as a sentence',()=>{
  assert.equal(text('project_structure_save',{id:4}),'ساختار پروژه را ویرایش کرد');
  assert.equal(text('something_new',[]),'ساختار پروژه را ویرایش کرد');
});
test('client and server agree on every event and type',()=>{
  const php=fs.readFileSync(path.join(__dirname,'../lib/api/project-activity-api.php'),'utf8');
  const block=php.slice(php.indexOf('const ACTIVITY_TYPES'),php.indexOf('];\n\nfunction')<0?php.indexOf('function activityName'):php.indexOf('];\n\nfunction'));
  const groups=[...block.matchAll(/'(\w+)' => \[([^\]]*)\]/g)].map(m=>[m[1],[...m[2].matchAll(/'([\w.]+)'/g)].map(e=>e[1])]);
  assert.deepEqual(groups.map(g=>g[0]).sort(),activity.types.map(t=>t[0]).sort());
  for(const [type,events] of groups)for(const event of events)assert.equal(activity.describe({event,data:{}}).type,type,event);
});
test('formats old and new values',()=>{
  const options={fa:v=>'fa'+v,dateLabel:v=>'d'+v};
  assert.equal(activity.changeValue('due_at','',options),'بدون مهلت');
  assert.equal(activity.changeValue('due_at','2030-01-02',options),'d2030-01-02');
  assert.equal(activity.changeValue('priority','urgent'),'بالا');
  assert.equal(activity.changeValue('progress','40',options),'fa40٪');
  assert.equal(activity.changeValue('description',''),'خالی');
});
test('names today and yesterday across a month boundary',()=>{
  const now=new Date(2026,2,1,0,5);
  assert.equal(activity.dayTitle('2026-03-01',k=>k,now),'امروز · 2026-03-01');
  assert.equal(activity.dayTitle('2026-02-28',k=>k,now),'دیروز · 2026-02-28');
  assert.equal(activity.dayTitle('2026-02-27',k=>k,now),'2026-02-27');
});
