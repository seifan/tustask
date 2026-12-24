// Windows integration runner. All databases and servers are temporary and loopback-only.
import {spawn, spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {basename, dirname, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createConnection, createServer} from 'node:net';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const workspace=resolve(root,'..');
const option=(name,fallback)=>process.argv.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3) || fallback;
const php=option('php',join(workspace,'php-runtime','php.exe'));
const ext=option('php-ext',join(workspace,'php-runtime','ext'));
const bin=option('maria-bin',join(workspace,'db-runtime','mariadb-11.4.5-winx64','bin'));
const temp=mkdtempSync(join(tmpdir(),'viratask-structure-'));
const data=join(temp,'data');
let maria, web;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function run(exe,args,input) {
  const p=spawnSync(exe,args,{input,encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024,timeout:120000});
  if(p.error) throw new Error('Could not run '+basename(exe)+': '+p.error.code);
  return p;
}
function requireSuccess(result,label) {
  if(result.status!==0) {
    const raw=(result.stderr || '').match(/ERROR\s+\d+[^\r\n]*/)?.[0] || '';
    const code=label.includes('migration') ? raw : raw.split(' ')[0]+' '+(raw.match(/\d+/)?.[0] || '');
    throw new Error(label+' failed '+code.slice(0,100));
  }
}
async function port() {
  const server=createServer();
  await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok));
  const n=server.address().port;
  await new Promise(ok=>server.close(ok));
  return n;
}
async function ready(n,child) {
  for(let i=0;i<100;i++) {
    if(child.exitCode!==null) throw new Error('Local service exited before readiness');
    const ok=await new Promise(r=>{
      const s=createConnection({host:'127.0.0.1',port:n});
      s.once('connect',()=>{s.destroy();r(true)}); s.once('error',()=>r(false));
    });
    if(ok) return;
    await sleep(200);
  }
  throw new Error('Local service did not start');
}
try {
  requireSuccess(run(join(bin,'mariadb-install-db.exe'),['--datadir='+data,'--silent']),'MariaDB initialization');
  const dbPort=await port(), webPort=await port();
  maria=spawn(join(bin,'mariadbd.exe'),['--no-defaults','--basedir='+resolve(bin,'..'),'--datadir='+data,
    '--bind-address=127.0.0.1','--port='+dbPort,'--skip-log-bin','--console'],{windowsHide:true,stdio:'ignore'});
  await ready(dbPort,maria);
  const client=join(bin,'mariadb.exe');
  const clientArgs=['--no-defaults','--host=127.0.0.1','--port='+dbPort,'--user=root','--skip-ssl','--default-character-set=utf8mb4'];
  const sql=(text,database)=>run(client,[...clientArgs,...(database?[database]:[])],text);
  requireSuccess(sql('CREATE DATABASE viratest CHARACTER SET utf8mb4; CREATE DATABASE viratest_v1 CHARACTER SET utf8mb4;'),'Create databases');
  const files=['tests/legacy-fixture.sql','database/v2.sql','migrations/003_team_management.sql',
    'migrations/004_focus_sessions.sql'];
  for(const db of ['viratest','viratest_v1'])
    for(const f of files) requireSuccess(sql(readFileSync(join(root,f),'utf8'),db),'Apply '+f);
  const seed=`
    INSERT INTO tokens(hash,user_id) VALUES (SHA2(REPEAT('b',64),256),2),(SHA2(REPEAT('c',64),256),3),(SHA2(REPEAT('d',64),256),4);
    INSERT INTO projects(id,owner_id,title,due_at) VALUES(9000,1,'Legacy project','2027-01-30 23:59:59');
    INSERT INTO project_members VALUES(9000,1,'admin'),(9000,2,'member'),(9000,3,'viewer');
    INSERT INTO project_tasks(id,project_id,creator_id,title,status,due_at) VALUES
      (9001,9000,1,'Legacy first','todo','2027-01-20 23:59:59'),(9002,9000,1,'Legacy second','todo',NULL);
    INSERT INTO task_assignees VALUES(9001,2);
    INSERT INTO task_dependencies VALUES(9000,9002,9001);
    INSERT INTO project_stage_comments(task_id,user_id,body) VALUES(9001,2,'Legacy comment');
    INSERT INTO project_attachments(project_id,filename,content) VALUES(9000,'legacy.txt','legacy');
  `;
  requireSuccess(sql(seed,'viratest'),'Seed legacy data');
  const migration=readFileSync(join(root,'migrations/005_project_structure.sql'),'utf8');
  const rollback=readFileSync(join(root,'migrations/rollback/005_project_structure.sql'),'utf8');
  for(const db of ['viratest','viratest_v1']) requireSuccess(sql(migration,db),'Apply migration');
  requireSuccess(sql(migration,'viratest'),'Replay migration');
  requireSuccess(sql(rollback,'viratest_v1'),'Rollback empty migration');
  requireSuccess(sql(migration,'viratest_v1'),'Reapply migration');
  requireSuccess(sql("INSERT INTO project_phases(id,project_id,creator_id,title) VALUES(9900,9000,1,'Guard');",'viratest'),'Seed rollback guard');
  if(sql(rollback,'viratest').status===0) throw new Error('Rollback failed to protect existing data');
  requireSuccess(sql('SELECT schedule_revision FROM projects LIMIT 1;','viratest'),'Verify protected schema');
  requireSuccess(sql('DELETE FROM project_phases WHERE id=9900;','viratest'),'Remove rollback test row');
  requireSuccess(sql(readFileSync(join(root,'database/upgrade-existing.sql'),'utf8'),'viratest'),'Upgrade fixture to maintained schema');
  const env={...process.env,VIRATASK_TEST_MODE:'1',
    VIRATASK_TEST_DSN:'mysql:host=127.0.0.1;port='+dbPort+';dbname=viratest;charset=utf8mb4',
    VIRATASK_TEST_DB_USER:'root',VIRATASK_TEST_DB_PASSWORD:'',VIRATASK_TEST_URL:'http://127.0.0.1:'+webPort};
  web=spawn(php,['-d','extension_dir='+ext,'-d','extension=pdo_mysql','-S','127.0.0.1:'+webPort,
    '-t',root,join(root,'tests/router.php')],{cwd:root,env,windowsHide:true,stdio:'ignore'});
  await ready(webPort,web);
  for(const f of ['project-structure.mjs','projects.mjs',...(process.env.VIRATASK_TEST_BROWSER==='1'?['project-tree-browser.mjs']:[])]) {
    const p=spawnSync(process.execPath,[join(root,'tests',f)],{cwd:root,env,encoding:'utf8',windowsHide:true,timeout:180000});
    if(p.stdout) process.stdout.write(p.stdout);
    if(p.status!==0) {
      if(p.stderr) process.stderr.write(p.stderr);
      throw new Error(f+' failed');
    }
  }
  const releaseDb='viratest_release';
  requireSuccess(sql(`CREATE DATABASE ${releaseDb} CHARACTER SET utf8mb4;`),'Create release fixture database');
  for (const file of ['database/install.sql']) {
    requireSuccess(sql(readFileSync(join(root,file),'utf8'),releaseDb),'Apply release '+file);
  }
  requireSuccess(sql("INSERT INTO users(email,pass) VALUES('fixture_owner','!disabled!');",releaseDb),'Create fixture owner');
  const importConfig=join(temp,'demo-config.php');
  writeFileSync(importConfig,`<?php
    define('DB_HOST','127.0.0.1'); define('DB_PORT',${dbPort});
    define('DB_NAME','${releaseDb}'); define('DB_USER','root'); define('DB_PASS','');
  `);
  const importArgs=['-d','extension_dir='+ext,'-d','extension=pdo_mysql',join(root,'tools/demo/import-website.php'),
    '--owner=fixture_owner','--config='+importConfig];
  requireSuccess(run(php,importArgs),'Preview demo import');
  requireSuccess(run(php,[...importArgs,'--apply']),'Import website demo');
  const imported=sql('SELECT (SELECT COUNT(*) FROM projects),(SELECT COUNT(*) FROM project_phases),(SELECT COUNT(*) FROM project_tasks),(SELECT COUNT(*) FROM task_dependencies),(SELECT COUNT(*) FROM project_attachments);',releaseDb);
  requireSuccess(imported,'Verify imported project');
  const counts=imported.stdout.trim().split(/\r?\n/).at(-1);
  if(counts!=='1\t4\t78\t28\t1') throw new Error('Demo import counts did not match: '+counts);
  if(run(php,[...importArgs,'--apply']).status===0) throw new Error('Duplicate demo import was allowed');
  console.log('Website demo import, attachment, and duplicate guard passed.');
  console.log('Migration replay, guarded rollback, API and legacy regression tests passed.');
} finally {
  if(web && web.exitCode===null) web.kill();
  if(maria && maria.exitCode===null) {
    const admin=join(bin,'mariadb-admin.exe');
    const args=['--no-defaults','--host=127.0.0.1','--port='+maria.spawnargs.find(a=>a.startsWith('--port=')).slice(7),
      '--user=root','--skip-ssl','shutdown'];
    run(admin,args);
    for(let i=0;i<30 && maria.exitCode===null;i++) await sleep(100);
    if(maria.exitCode===null) maria.kill();
  }
  const actual=realpathSync(temp), base=realpathSync(tmpdir());
  const rel=relative(base,actual);
  if(rel && !rel.startsWith('..'+sep) && !rel.includes(sep) && basename(actual).startsWith('viratask-structure-'))
    rmSync(actual,{recursive:true,force:true});
}
