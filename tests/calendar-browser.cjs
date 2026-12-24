// Disposable preview-mode desktop/mobile browser test. No host or real user data.
// Run: node --test tests/calendar-browser.cjs (Playwright Chromium required).
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
for(const viewport of [{width:1440,height:900},{width:390,height:844}])test('calendar and adjacent task editor at '+viewport.width,async t=>{
 const server=http.createServer(async(req,res)=>{const u=new URL(req.url,'http://127.0.0.1'),relative=u.pathname==='/'?'index.html':decodeURIComponent(u.pathname.slice(1)),file=path.resolve(root,relative),type=types[path.extname(file)];if(!file.startsWith(root+path.sep)||!type||relative.split('/').some(s=>s.startsWith('.'))){res.writeHead(404);res.end();return;}try{res.writeHead(200,{'Content-Type':type});res.end(await fs.readFile(file));}catch{res.end();}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const browser=await chromium.launch({headless:true,...(process.env.VIRATASK_BROWSER_EXECUTABLE?{executablePath:process.env.VIRATASK_BROWSER_EXECUTABLE}:{})});t.after(()=>browser.close());
 const context=await browser.newContext({viewport,serviceWorkers:'block'}),page=await context.newPage(),url='http://127.0.0.1:'+server.address().port+'/';
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
 await page.goto(url);await page.evaluate(()=>{enterPreview();tasks=[{id:'one',title:'آزمون تقویم',status:'todo',pri:1,cat:'کار',steps:[],reminderAt:localISO(new Date())+'T10:00'}];render();document.getElementById('taskCalendar').click();});
 const cal=page.locator('.tt-cal');await cal.waitFor();
 assert.equal(await cal.locator('.tt-cal-event').count(),1);
 assert.equal(await cal.locator('.tt-cal-agenda-row').count(),1);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 const desktop=viewport.width>1000,cells=await cal.locator('.tt-cal-cell').count();assert.equal(cells%7,0);
 const main=await cal.locator('.tt-cal-main').boundingBox(),agenda=await cal.locator('.tt-cal-agenda').boundingBox();
 if(desktop)assert.ok(agenda.x<main.x&&Math.abs(agenda.y-main.y)<5);else assert.ok(agenda.y>=main.y+main.height-1);
 await cal.getByRole('button',{name:'هفتگی',exact:true}).click();assert.equal(await cal.locator('.tt-cal-cell').count(),7);
 await cal.getByRole('button',{name:'روزانه',exact:true}).click();assert.equal(await cal.locator('.tt-cal-agenda-row').count(),1);
 await cal.getByRole('button',{name:'فهرست',exact:true}).click();assert.equal(await cal.locator('.tt-cal-agenda-row').count(),1);
 await cal.getByRole('button',{name:'ماهانه',exact:true}).click();
 const asked=[];page.on('dialog',d=>{asked.push(d.message());d.accept();});
 await cal.locator('.tt-cal-add').click();await page.locator('#sheet').waitFor();
 await page.locator('#sheet .close').click();assert.equal(await page.locator('#sheet').isVisible(),false);
 assert.deepEqual(asked,[],'closing an untouched calendar task does not ask about a draft');
 await cal.locator('.tt-cal-add').click();await page.locator('#sheet').waitFor();
 assert.equal(await page.evaluate(()=>newReminderAt),await page.evaluate(()=>localISO(new Date())+'T09:00'));
 await page.locator('#sheet .task-title-input').fill('کار جدید از تقویم');
 await page.locator('#sheet .sheet-header .primary').click();
 assert.equal(await cal.locator('.tt-cal-event').count(),2);
 await page.evaluate(()=>document.getElementById('personalOpen').click());await page.locator('#personalWorkspace').waitFor();
 assert.equal(await page.locator('.tt-cal').count(),1,'calendar only remains in hidden workspace');
 await page.locator('#fab').click();await page.locator('#sheet').waitFor();
 assert.equal(await page.evaluate(()=>newReminderAt),'','normal task editor has no calendar prefill');
 assert.deepEqual(errors,[]);
});
