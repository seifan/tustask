// Activity tab with synthetic API responses. No real account data.
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
for(const width of [1440,390])test('project activity timeline at '+width,async t=>{
 const server=http.createServer(async(req,res)=>{const u=new URL(req.url,'http://127.0.0.1'),relative=u.pathname==='/'?'index.html':decodeURIComponent(u.pathname.slice(1)),file=path.resolve(root,relative),type=types[path.extname(file)];if(!file.startsWith(root+path.sep)||!type||relative.split('/').some(s=>s.startsWith('.'))){res.writeHead(404);res.end();return;}try{const body=await fs.readFile(file);res.writeHead(200,{'Content-Type':type});res.end(body);}catch{res.writeHead(404);res.end();}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const browser=await chromium.launch({headless:true,executablePath:process.env.VIRATASK_BROWSER_EXECUTABLE||undefined});t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage(),url='http://127.0.0.1:'+server.address().port+'/';
 const errors=[],queries=[];page.on('pageerror',err=>errors.push(err.message));
 const now=Math.floor(Date.now()/1000),day=86400;
 const status={title:'<b>طرح</b>',status:'done',changes:[{field:'status',from:'در حال انجام',to:'تکمیل شده'}]};
 const rows=Array.from({length:45},(_,i)=>({key:'log-'+(100-i),at:now-Math.floor(i/10)*day,event:i%2?'task.create':'task.status',actor_id:i%3?1:2,data:i%2?{title:'مرحلهٔ '+i}:status}));
 rows[1]={key:'comment-1',at:now,event:'comment.add',actor_id:2,data:{title:'طرح',body:'لطفاً بررسی شود'}};
 const people=[{id:1,username:'reza',name:'reza',avatar:null},{id:2,username:'sara',name:'sara',avatar:5}];
 let fail=false;
 await page.route('**/*',async route=>{
  const req=route.request();if(!req.url().startsWith(url))return route.abort();
  if(req.method()!=='POST')return route.continue();
  const input=req.postDataJSON(),action=input.action;let result={},code=200;
  if(action==='v2_projects')result={projects:[{id:1,title:'پروژه آزمایشی',kind:'project',role:'admin',priority:'normal'}]};
  else if(action==='v2_tasks')result={tasks:[],dependencies:[],assignments:[],workflow:null};
  else if(action==='v2_members')result={members:[{user_id:1,username:'reza',role:'admin'}]};
  else if(action==='v2_project_access')result={permissions:2047,archived:false,current_user_id:1};
  else if(action==='v2_notifications')result={notifications:[]};else if(action==='v2_my_tasks')result={tasks:[]};
  else if(action==='project_structure_get'){code=500;result={error:'server'};}
  else if(action==='project_activity_avatars')result={avatars:{2:{version:5,image:(await fs.readFile(path.join(root,'icons/icon-192.png'))).toString('base64').slice(0,1000)}}};
  else if(action==='project_activity_get'){
   queries.push(input);
   if(fail){code=500;result={error:'server'};}
   else{
    const found=rows.filter(r=>(!input.user_id||r.actor_id===input.user_id)&&(input.type!=='comment'||r.event==='comment.add')&&(!input.search||JSON.stringify(r.data).includes(input.search)));
    const start=input.cursor?.log||0;result={items:found.slice(start,start+30),cursor:start+30<found.length?{log:start+30}:null,...(input.cursor?{}:{people})};
   }
  }
  return route.fulfill({status:code,contentType:'application/json',body:JSON.stringify(result)});
 });
 await page.goto(url);
 await page.evaluate(()=>{enterPreview();previewMode=false;token='synthetic-activity';email='test-user';document.getElementById('projectsOpen').click()});
 await page.locator('#projectWorkspace').getByText('پروژه آزمایشی').first().click();
 const tabs=page.locator('.project-detail-tabs');await tabs.getByRole('button',{name:'فعالیت‌ها'}).waitFor();
 assert.equal(queries.length,0,'nothing is requested before the tab opens');
 await tabs.getByRole('button',{name:'فعالیت‌ها'}).click();
 const area=page.locator('.project-activity'),items=area.locator('.pa-item');await items.first().waitFor();
 const first=items.first();
 assert.match(await first.locator('.pa-text').textContent(),/^sara وضعیت «<b>طرح<\/b>» را تغییر داد$/);
 assert.match(await first.locator('.pa-changes').textContent(),/از.*در حال انجام.*به.*تکمیل شده/);
 assert.equal(await first.locator('time').count(),1);assert.equal(await first.locator('.pa-badge svg').count(),1);
 await first.locator('.pa-avatar img').waitFor({state:'attached'});
 assert.equal(await items.nth(1).locator('.pa-quote').textContent(),'لطفاً بررسی شود');
 assert.match(await area.locator('.pa-day h3').first().textContent(),/^امروز/);
 // The next page loads when its end comes into view, and days are never split.
 await area.locator('.pa-more').scrollIntoViewIfNeeded().catch(()=>{});
 await page.waitForFunction(()=>document.querySelectorAll('.pa-item').length===45);
 assert.deepEqual(queries.map(q=>q.cursor?.log||0),[0,30]);
 assert.equal(await area.locator('.pa-day').count(),5);
 assert.equal(await area.locator('.pa-more').isVisible(),false);
 await area.getByLabel('کاربر',{exact:true}).selectOption('2');await page.waitForFunction(()=>document.querySelectorAll('.pa-item').length===16);
 await area.getByLabel('نوع فعالیت').selectOption('comment');await page.waitForFunction(()=>document.querySelectorAll('.pa-item').length===1);
 assert.equal(queries.at(-1).user_id,2);assert.equal(queries.at(-1).type,'comment');
 await area.getByRole('searchbox').fill('نیست');await area.getByText('فعالیتی با این جست‌وجو یا فیلتر پیدا نشد.').waitFor();
 fail=true;await area.getByRole('button',{name:'پاک کردن فیلترها'}).click();
 fail=await area.getByRole('button',{name:'تلاش دوباره'}).waitFor().then(()=>false);
 await area.getByRole('button',{name:'تلاش دوباره'}).click();await items.first().waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 await tabs.getByRole('button',{name:'اعضا'}).click();
 assert.equal(await area.isVisible(),false);assert.equal(await page.locator('.project-detail-members').isVisible(),true);
 // Reopening the tab shows what happened meanwhile.
 const seen=queries.length;rows.unshift({key:'comment-2',at:now,event:'comment.add',actor_id:1,data:{title:'طرح',body:'کامنت تازه'}});
 await tabs.getByRole('button',{name:'فعالیت‌ها'}).click();await area.getByText('کامنت تازه').waitFor();assert.ok(queries.length>seen);
 assert.deepEqual(errors,[]);
});
