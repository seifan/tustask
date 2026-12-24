// Isolated UI test with synthetic API responses. No real account data.
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
for(const width of [1440,390])test('referrals and adjacent tasks at '+width,async t=>{
 const server=http.createServer(async(req,res)=>{const u=new URL(req.url,'http://127.0.0.1'),relative=u.pathname==='/'?'index.html':decodeURIComponent(u.pathname.slice(1)),file=path.resolve(root,relative),type=types[path.extname(file)];if(!file.startsWith(root+path.sep)||!type||relative.split('/').some(s=>s.startsWith('.'))){res.writeHead(404);res.end();return;}try{res.writeHead(200,{'Content-Type':type});res.end(await fs.readFile(file));}catch{res.end();}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const browser=await chromium.launch({headless:true,executablePath:process.env.VIRATASK_BROWSER_EXECUTABLE||undefined});t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage(),url='http://127.0.0.1:'+server.address().port+'/';
 const errors=[],calls=[];page.on('pageerror',err=>errors.push(err.message));
 const basic={project_id:1,project_title:'پروژه آزمایشی',creator_name:'سارا احمدی',status:'todo',assigned_at:1700000000,description:'شرح آزمایشی'};
 const received=[{...basic,id:11,title:'بررسی طرح داشبورد',due_at:'2030-01-02 23:59:59',blocked:0},{...basic,id:12,title:'رفع خطا',due_at:'2020-01-01 23:59:59',blocked:1}];
 const sent=[{...basic,id:13,title:'ارسال گزارش',recipient_id:2,recipient_name:'علی رضایی',status:'done'}];
 await page.route('**/*',async route=>{
  const req=route.request();if(!req.url().startsWith(url))return route.abort();
  if(req.method()!=='POST')return route.continue();
  const input=req.postDataJSON(),action=input.action;calls.push(action);
  let result={};if(action==='v2_my_tasks')result={tasks:received};else if(action==='v2_assignment_overview')result={received,sent};
  else if(action==='v2_projects')result={projects:[{id:1,title:'پروژه آزمایشی',kind:'project',role:'admin',priority:'normal'}]};else if(action==='v2_notifications')result={notifications:[]};
  else if(action==='v2_status'){received.find(x=>x.id===input.task_id).status=input.status;result={ok:true};}
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(result)});
 });
 await page.goto(url);
 await page.evaluate(()=>{enterPreview();previewMode=false;token='synthetic-referrals';email='test-user';document.getElementById('assignedOpen').click()});
 if(width>900){
  const area=page.locator('.tt-assign');await area.locator('.tt-assign-row').first().waitFor();
  assert.equal(await area.locator('.tt-assign-row').count(),2);
  assert.equal(await page.locator('.vt-extra [data-vt-route=assigned]').getAttribute('aria-current'),'page');
  await area.getByRole('searchbox').fill('داشبورد');assert.equal(await area.locator('.tt-assign-row').count(),1);
  await area.getByRole('searchbox').fill('');
  await area.getByRole('combobox',{name:'وضعیت',exact:true}).selectOption('late');
  assert.equal(await area.locator('.tt-assign-row').count(),1);
  await area.locator('.tt-assign-row').click();assert.equal(await area.getByRole('button',{name:'ثبت وضعیت'}).isDisabled(),true);
  await area.locator('.tt-assign-tabs button').nth(1).click();assert.equal(await area.locator('.tt-assign-row').count(),1);
  await area.locator('.tt-assign-row').click();assert.equal(await area.getByRole('button',{name:'ثبت وضعیت'}).count(),0);
  await area.locator('.tt-assign-tabs button').first().click();await area.locator('.tt-assign-row').filter({hasText:'بررسی طرح داشبورد'}).click();
  await area.getByRole('combobox',{name:'وضعیت وظیفه'}).selectOption('doing');await area.getByRole('button',{name:'ثبت وضعیت'}).click();
  await area.locator('.tt-assign-row').filter({hasText:'بررسی طرح داشبورد'}).getByText('در حال انجام',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  if(process.env.UI_REVIEW_OUTPUT){await fs.mkdir(process.env.UI_REVIEW_OUTPUT,{recursive:true});await page.screenshot({path:path.join(process.env.UI_REVIEW_OUTPUT,'desktop-assigned.png'),fullPage:true});}
  await page.setViewportSize({width:390,height:844});await page.locator('#projectWorkspace #assignedList article').first().waitFor();
  assert.equal(await page.locator('.tt-assign').count(),0);
  await page.setViewportSize({width:1440,height:900});await page.locator('.tt-assign-row').first().waitFor();
 }else{
  await page.locator('#projectWorkspace #assignedList article').first().waitFor();
  assert.equal(await page.locator('.tt-assign').count(),0);
  assert.equal(calls.includes('v2_assignment_overview'),false);
  if(process.env.UI_REVIEW_OUTPUT){await fs.mkdir(process.env.UI_REVIEW_OUTPUT,{recursive:true});await page.screenshot({path:path.join(process.env.UI_REVIEW_OUTPUT,'mobile-assigned.png'),fullPage:true});}
 }
 await page.evaluate(()=>document.getElementById('personalOpen').click());
 await page.locator('#personalWorkspace').waitFor();
 assert.equal(await page.locator('#personalWorkspace #assignedTasks').count(),1);
 assert.equal(await page.locator('#personalWorkspace .tt-assign').count(),0);
 const list=page.locator('#assignedList'),quick=list.getByRole('combobox',{name:'وضعیت بررسی طرح داشبورد'});
 await page.getByRole('group',{name:'گروه‌بندی وظایف ارجاعی'}).getByRole('button',{name:'اولویت'}).click();
 assert.equal(await list.locator('.at-row[data-late=true]').count(),1);
 assert.equal(await list.getByRole('combobox',{name:'وضعیت رفع خطا'}).isDisabled(),true);
 await quick.selectOption('done');await list.locator('summary').filter({hasText:'تکمیل شده'}).waitFor();
 assert.equal(received.find(x=>x.id===11).status,'done');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 if(process.env.UI_REVIEW_OUTPUT)await page.screenshot({path:path.join(process.env.UI_REVIEW_OUTPUT,'personal-'+width+'.png'),fullPage:true});
 assert.deepEqual(errors,[]);
});
