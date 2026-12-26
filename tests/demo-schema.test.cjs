const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const schema=read('demo/TusTask-Demo-Schema.sql');
const seed=read('demo/TusTask-Demo-Seed.sql');
const expected=JSON.parse(read('database/expected-schema.json'));
const summary=JSON.parse(read('demo/demo-summary.json'));

test('fresh demo schema includes every required table and column',()=>{
 const tables=new Map();
 for(const [,name,body] of schema.matchAll(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?`?(\w+)`?\s*\(([^;]*?)\n\)\s*[^;]*;/gi)){
  assert.ok(!tables.has(name),'duplicate table '+name);
  const fields=new Set([...body.matchAll(/^\s*`?(\w+)`?\s+/gm)].map(m=>m[1]));
  tables.set(name,fields);
 }
 for(const [,name,alter] of schema.matchAll(/ALTER TABLE\s+`?(\w+)`?\s+(ADD COLUMN[^;\r\n']+)/gi)){
  for(const [,column] of alter.matchAll(/ADD COLUMN\s+`?(\w+)`?/gi))tables.get(name)?.add(column);
 }
 for(const [name,columns] of Object.entries(expected)){
  assert.ok(tables.has(name),'missing table '+name);
  for(const column of columns)assert.ok(tables.get(name).has(column),'missing '+name+'.'+column);
 }
 for(const table of ['email_identity','email_limits','email_requests'])assert.ok(tables.has(table),'existing demo email table '+table);
});

test('demo uses exact avatar, workflow and chat migrations',()=>{
 for(const migration of ['006_user_avatars.sql','007_shared_preferences.sql','009_chat.sql','011_task_approval.sql']){
  assert.ok(schema.includes(read('database/'+migration).trim()),'demo migration diverged: '+migration);
 }
 assert.equal(/^\s*(?:INSERT|REPLACE|UPDATE|DELETE|TRUNCATE)\s+/im.test(schema),false,'fresh schema must remain structure only');
});

test('seed requires current schema, dedicated demo DB and empty users/projects',()=>{
 const guard=seed.match(/table_name IN \(([^\n]+)\)\) <> (\d+) THEN/);
 assert.ok(guard);
 const names=[...guard[1].matchAll(/'([^']+)'/g)].map(m=>m[1]);
 assert.equal(Number(guard[2]),names.length);
 assert.deepEqual(names.slice().sort(),Object.keys(expected).sort());
 assert.deepEqual(summary.required_tables.slice().sort(),names.slice().sort());
 assert.match(seed,/DATABASE\(\) REGEXP '\(\^\|_\)demo\$'/);
 assert.match(seed,/IF EXISTS\(SELECT 1 FROM users LIMIT 1\) OR EXISTS\(SELECT 1 FROM projects LIMIT 1\)/);
 for(const [table,count] of Object.entries({users:15,project_tasks:120,project_phases:10,task_checklist_items:80,focus_sessions:90})){
  assert.equal((seed.match(new RegExp('^\\s*INSERT INTO '+table+'\\s*\\(','gm'))||[]).length,count,table);
 }
});
