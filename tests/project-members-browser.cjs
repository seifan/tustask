// Members tab with synthetic API responses. No real account data. Set PM_SHOTS to a folder to save screenshots.
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
async function open(t,width,role,theme='dark'){
 const server=http.createServer(async(req,res)=>{const u=new URL(req.url,'http://127.0.0.1'),relative=u.pathname==='/'?'index.html':decodeURIComponent(u.pathname.slice(1)),file=path.resolve(root,relative),type=types[path.extname(file)];if(!file.startsWith(root+path.sep)||!type||relative.split('/').some(s=>s.startsWith('.'))){res.writeHead(404);res.end();return;}try{const body=await fs.readFile(file);res.writeHead(200,{'Content-Type':type});res.end(body);}catch{res.writeHead(404);res.end();}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const browser=await chromium.launch({headless:true,executablePath:process.env.VIRATASK_BROWSER_EXECUTABLE||undefined});t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage(),url='http://127.0.0.1:'+server.address().port+'/';
 const errors=[],calls=[],flags=(change,remove)=>role==='admin'?{can_change_role:change,can_remove:remove}:{};page.on('pageerror',err=>errors.push(err.message));
 let members=[{user_id:1,username:'reza',role:'admin',avatar:null,...flags(false,false)},{user_id:2,username:'sara',role:'member',avatar:5,...flags(true,true)},
  {user_id:3,username:'mina',role:'member',inherited:true,avatar:null,...flags(false,false)},{user_id:4,username:'<b>omid</b>',role:'viewer',avatar:null,...flags(true,true)}];
 let invitations=[{id:9,username:'kaveh',role:'viewer',expires_at:'2030-01-01'}];
 const tasks=[[1,'done','2020-01-10'],[2,'doing','2020-01-10'],[3,'todo',null],[4,'done',null]].map(([id,status,due])=>({id,title:'وظیفهٔ '+id,status,due_at:due,parent_id:null,is_milestone:0,progress:null,priority:'normal',completed_at:status==='done'?'2020-01-09 10:00:00':null}));
 await page.route('**/*',async route=>{
  const req=route.request();if(!req.url().startsWith(url))return route.abort();if(req.method()!=='POST')return route.continue();
  const input=req.postDataJSON(),action=input.action;let result={},code=200;calls.push(input);
  if(action==='v2_projects')result={projects:[{id:1,title:'پروژه آزمایشی',kind:'project',role,priority:'normal'}]};
  else if(action==='v2_tasks')result={tasks,dependencies:[],assignments:tasks.map(t=>({task_id:t.id,user_id:'2'})),workflow:null};
  else if(action==='v2_members')result={members};
  else if(action==='v2_project_access')result={permissions:role==='admin'?2047:1920,archived:false,current_user_id:role==='admin'?1:2};
  else if(action==='v2_notifications')result={notifications:[]};else if(action==='v2_my_tasks')result={tasks:[]};
  else if(action==='project_structure_get'){code=500;result={error:'server'};}
  else if(action==='project_activity_avatars')result={avatars:{2:{version:5,image:(await fs.readFile(path.join(root,'icons/icon-192.png'))).toString('base64')}}};
  else if(action==='v2_project_invitations')result={invitations};
  else if(action==='v2_invite'){if(input.username==='nobody'){code=404;result={error:'not_found'};}else{invitations=[...invitations,{id:10,username:input.username||null,role:input.role}];result={id:10,invite_token:input.username?null:'a'.repeat(64)};}}
  else if(action==='v2_revoke'){invitations=invitations.filter(i=>i.id!==input.invitation_id);result={ok:true};}
  else if(action==='v2_member_access'){members=input.role==='remove'?members.filter(m=>m.user_id!==input.user_id):members.map(m=>m.user_id===input.user_id?{...m,role:input.role}:m);result={ok:true};}
  return route.fulfill({status:code,contentType:'application/json',body:JSON.stringify(result)});
 });
 await page.goto(url);
 await page.evaluate(theme=>{enterPreview();document.documentElement.dataset.theme=theme;previewMode=false;token='synthetic-members';email='test-user';document.getElementById('projectsOpen').click()},theme);
 await page.locator('#projectWorkspace').getByText('پروژه آزمایشی').first().click();
 await page.locator('.project-detail-tabs').getByRole('button',{name:'اعضا'}).click();
 const area=page.locator('.project-members');await area.locator('.pm-list .pm-row').first().waitFor();
 return {page,area,rows:area.locator('.pm-list .pm-row'),dialog:page.locator('dialog.pm-dialog[open]'),errors,calls,
  sent:action=>calls.filter(c=>c.action===action),
  shot:async name=>process.env.PM_SHOTS&&page.screenshot({path:path.join(process.env.PM_SHOTS,`${name}-${width}-${theme}.png`),fullPage:true})};
}
const fits=page=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
const noOverflow=dialog=>dialog.evaluate(d=>{const b=d.querySelector('.project-sheet-body');return b.scrollWidth<=b.clientWidth+1;});
for(const [width,theme] of [[1440,'dark'],[390,'light']])test('admin manages members at '+width,async t=>{
 const {page,area,rows,dialog,errors,sent,shot}=await open(t,width,'admin',theme);
 assert.equal(await rows.count(),4);assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),theme);
 const sara=rows.filter({hasText:'sara'});
 assert.deepEqual(await sara.locator('.pm-number b').allTextContents(),['۴','۲','۱']);
 assert.equal(await sara.locator('.pm-progress b').textContent(),'۵۰٪');
 await sara.locator('.pm-avatar img').waitFor({state:'attached'});
 assert.equal(await rows.filter({hasText:'<b>omid</b>'}).count(),1);
 await area.locator('.pm-invites li').waitFor();assert.equal(await fits(page),true);await shot('tab');
 // Only manageable people have management buttons.
 for(const [who,buttons] of [['reza',1],['sara',3],['mina',1],['omid',3]])assert.equal(await rows.filter({hasText:who}).locator('.pm-actions button').count(),buttons,who);
 const box=await sara.locator('.pm-actions button').first().boundingBox();assert.ok(box.width>=44&&box.height>=44);
 await area.getByRole('searchbox').fill('SAR');assert.equal(await rows.count(),1);
 await area.getByLabel('نقش',{exact:true}).selectOption('viewer');assert.equal(await rows.count(),0);assert.match(await area.locator('.pm-count').textContent(),/پیدا نشد/);
 await area.getByRole('searchbox').fill('');assert.equal(await rows.count(),1);await area.getByLabel('نقش',{exact:true}).selectOption('');
 await area.getByRole('button',{name:'جزئیات عملکرد sara'}).click();
 assert.deepEqual(await dialog.locator('.pm-tiles dd').allTextContents(),['۴','۲','۱','۱','۱','۱ از ۱']);
 assert.equal(await dialog.locator('.pm-tasks li').count(),4);assert.equal(await noOverflow(dialog),true);await shot('performance');
 await dialog.getByRole('button',{name:'بستن'}).click();
 // Invite by name, with its errors, then by link.
 await area.getByRole('button',{name:'افزودن عضو'}).click();await shot('invite');
 const name=dialog.getByLabel('شناسهٔ کاربر',{exact:true}),send=dialog.getByRole('button',{name:'ارسال دعوت'});
 for(const [value,message] of [['','را وارد کنید'],['Sara','عضو پروژه است'],['kaveh','دعوت‌نامهٔ فعالی'],['nobody','پیدا نشد']]){await name.fill(value);await send.click();await dialog.locator('.msg').getByText(message).waitFor();}
 assert.equal(sent('v2_invite').length,1);
 await name.fill('Nima');await send.click();await area.locator('.pm-invites li').filter({hasText:'nima'}).waitFor();
 assert.equal(sent('v2_invite').at(-1).username,'nima');
 await area.getByRole('button',{name:'افزودن عضو'}).click();await dialog.getByText('با لینک یک‌بارمصرف').click();await dialog.getByText('فقط مشاهده').click();
 await dialog.getByRole('button',{name:'ساخت لینک'}).click();
 assert.match(await dialog.getByLabel('لینک دعوت',{exact:true}).inputValue(),/#invite=a{64}$/);
 assert.equal(sent('v2_invite').at(-1).role,'viewer');assert.equal('username' in sent('v2_invite').at(-1),false);
 await dialog.getByRole('button',{name:'بستن'}).click();
 await area.getByRole('button',{name:'لغو دعوت kaveh'}).click();await dialog.getByRole('button',{name:'لغو دعوت'}).click();
 await area.getByText('دعوت لغو شد.').waitFor();await page.waitForFunction(()=>document.activeElement?.className==='pm-notice');assert.equal(sent('v2_revoke')[0].invitation_id,9);
 // Losing assignments is announced before the change; closing changes nothing.
 await area.getByRole('button',{name:'تغییر نقش sara'}).click();assert.equal(await dialog.locator('.pm-warning').isVisible(),false);
 await dialog.getByText('فقط مشاهده').click();assert.match(await dialog.locator('.pm-warning').textContent(),/۴ وظیفه/);await shot('role');
 await dialog.getByRole('button',{name:'ذخیرهٔ نقش'}).click();await area.getByText('نقش sara به «فقط مشاهده» تغییر کرد.').waitFor();
 await area.getByRole('button',{name:'حذف sara از پروژه'}).click();await shot('remove');await dialog.getByRole('button',{name:'بستن'}).click();
 assert.equal(sent('v2_member_access').length,1);
 await area.getByRole('button',{name:'حذف sara از پروژه'}).click();await dialog.getByRole('button',{name:'حذف از پروژه'}).click();
 await area.getByText('sara از پروژه حذف شد.').waitFor();assert.equal(await page.evaluate(()=>document.activeElement?.className),'pm-notice');assert.equal(await rows.count(),3);
 assert.deepEqual(sent('v2_member_access').map(c=>[c.user_id,c.role]),[[2,'viewer'],[2,'remove']]);
 // The management menu opens the same tab.
 await page.locator('.project-detail-tabs').getByRole('button',{name:'پیوست‌ها'}).or(page.locator('.project-detail-tabs').getByRole('button',{name:'مستندات'})).click();
 await page.locator('.project-detail-header .project-detail-menu > summary').click();await page.getByRole('button',{name:'اعضا و دسترسی'}).click();
 assert.equal(await area.isVisible(),true);assert.deepEqual(errors,[]);
});
for(const [width,theme] of [[1440,'light'],[390,'dark']])test('a member only views at '+width,async t=>{
 const {page,area,rows,errors,sent,shot}=await open(t,width,'member',theme);
 assert.equal(await rows.count(),4);assert.equal(await area.locator('.pm-actions button').count(),4);
 assert.equal(await area.getByRole('button',{name:'افزودن عضو'}).count(),0);assert.equal(sent('v2_project_invitations').length,0);
 assert.equal(await area.locator('.pm-invites').isVisible(),false);assert.equal(await fits(page),true);await shot('member');assert.deepEqual(errors,[]);
});
