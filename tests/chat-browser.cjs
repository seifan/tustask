const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
let server,browser,url;
test.before(async()=>{
 server=http.createServer(async(req,res)=>{const u=new URL(req.url,'http://127.0.0.1'),relative=u.pathname==='/'?'index.html':decodeURIComponent(u.pathname.slice(1)),file=path.resolve(root,relative),type=types[path.extname(file)];if(!file.startsWith(root+path.sep)||!type||relative.split('/').some(s=>s.startsWith('.'))){res.writeHead(404);res.end();return;}try{res.writeHead(200,{'Content-Type':type});res.end(await fs.readFile(file));}catch{res.end();}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));url='http://127.0.0.1:'+server.address().port+'/';
 browser=await chromium.launch({headless:true,...(process.env.VIRATASK_BROWSER_EXECUTABLE?{executablePath:process.env.VIRATASK_BROWSER_EXECUTABLE}:{}),args:['--no-sandbox']});
});
test.after(async()=>{await browser?.close();await new Promise(resolve=>server.close(resolve));});
async function open(options){
 const context=await browser.newContext({serviceWorkers:'block',...options}),page=await context.newPage(),errors=[];page.setDefaultTimeout(8000);
 page.on('pageerror',err=>errors.push(err.message));await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
 await page.goto(url,{timeout:30000});await page.evaluate(()=>enterPreview());
 return {page,done:async()=>{assert.deepEqual(errors,[]);await context.close();}};
}
const shot=(page,name)=>process.env.CHAT_SCREENSHOTS?page.screenshot({path:process.env.CHAT_SCREENSHOTS+'/'+name+'.png'}):null;
const body=(page,text)=>page.locator('.tt-chat-body').filter({hasText:text});
const fits=page=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
const theme=(page,value)=>page.evaluate(v=>{document.documentElement.dataset.theme=v;},value);
const room=(page,name)=>page.locator('.tt-chat-rooms .tt-chat-room').filter({hasText:name});

test.describe('chat',{concurrency:3},()=>{
test('floating window and full page share one conversation',async()=>{
 const {page,done}=await open({viewport:{width:1440,height:900}}),launcher=page.locator('.tt-chat-launch'),nav=page.locator('.tt-chat-nav');
 await launcher.click();await room(page,'سارا احمدی').click();await body(page,'نسخه جدید داشبورد').waitFor();
 assert.equal(await page.locator('.tt-chat-day').count(),2);assert.equal(await page.locator('.tt-chat-unread').count(),1);
 await page.locator('.tt-chat-input').fill('پیام آزمایشی مشترک');await page.locator('.tt-chat-send').click();await body(page,'پیام آزمایشی مشترک').waitFor();
 await shot(page,'floating');
 assert.equal(await page.locator('.tt-chat-back').isVisible(),false);
 // Escape closes the menu first and the window second.
 await body(page,'پیام آزمایشی مشترک').click({button:'right'});await page.locator('.tt-chat-popover').waitFor();
 await page.keyboard.press('Escape');assert.equal(await page.locator('.tt-chat-popover').count(),0);assert.equal(await page.locator('.tt-chat-float').isVisible(),true);
 await page.getByRole('button',{name:'باز کردن صفحه پیام‌ها',exact:true}).click();await page.locator('#projectWorkspace .tt-chat').waitFor();
 assert.equal(await body(page,'پیام آزمایشی مشترک').count(),1);assert.equal(await nav.getAttribute('aria-current'),'page');assert.equal(await launcher.isVisible(),false);
 await page.locator('.vt-nav [data-vt-route=tasks]').click();await page.locator('#personalWorkspace').waitFor();await launcher.click();
 assert.equal(await body(page,'پیام آزمایشی مشترک').count(),1);await page.keyboard.press('Escape');assert.equal(await page.locator('.tt-chat-float').isVisible(),false);
 await done();
});
test('message menu: reply, react, edit, pin, forward, delete and search',async()=>{
 const {page,done}=await open({viewport:{width:1440,height:900}});await page.locator('.tt-chat-nav').click();
 await room(page,'تیم توسعه').press('Enter');await body(page,'جلسه بررسی').waitFor();
 assert.equal(await page.evaluate(()=>document.activeElement.dataset.focus),'team:1');
 assert.ok(await page.locator('.tt-chat').evaluate(n=>n.getBoundingClientRect().bottom<=innerHeight),'the composer is visible without scrolling');
 const menu=async(text,item)=>{await page.locator('.tt-chat-bubble').filter({hasText:text}).last().click({button:'right',position:{x:4,y:12}});await shot(page,'menu');await page.getByRole('menuitem',{name:item}).click();};
 const input=page.locator('.tt-chat-input'),send=async text=>{await input.fill(text);await input.press('Enter');await body(page,text).last().waitFor();};
 await menu('ساعت ۱۰','پاسخ');await send('باشه، می‌بینمتان https://example.com/plan');
 assert.equal(await page.locator('.tt-chat-row.own .tt-chat-quote').count(),1);
 const link=page.locator('.tt-chat-body a');assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
 await menu('می‌بینمتان','ویرایش');await input.fill('متن ویرایش‌شده <b>x</b>');await input.press('Enter');await page.getByText('ویرایش‌شده',{exact:true}).waitFor();
 assert.equal(await page.locator('.tt-chat-body b').count(),0);
 await body(page,'متن ویرایش‌شده').click({button:'right'});await page.getByRole('button',{name:'واکنش 🎉'}).click();await page.locator('.tt-chat-row.own .tt-chat-reaction[aria-pressed=true]').waitFor();
 await menu('متن ویرایش‌شده','سنجاق کردن');await page.locator('.tt-chat-pin').filter({hasText:'از ۲'}).waitFor();
 // Mentions are offered from the members of the conversation.
 await input.fill('');await input.pressSequentially('سلام @us');await page.locator('.tt-chat-name').first().waitFor();await shot(page,'mention');await input.press('Enter');
 assert.match(await input.inputValue(),/^سلام @user\d $/);await input.press('Enter');await page.locator('.tt-chat-mention').waitFor();
 await page.getByRole('button',{name:'شکلک'}).click();await page.locator('.tt-chat-popover.emoji').waitFor();await shot(page,'emoji');await page.keyboard.press('Escape');
 await menu('متن ویرایش‌شده','هدایت');const dialog=page.locator('.tt-chat-dialog');await dialog.locator('.tt-chat-room').filter({hasText:'طراحی سایت'}).click();await shot(page,'forward');
 await dialog.getByRole('button',{name:'ارسال',exact:true}).click();await dialog.waitFor({state:'detached'});
 await page.getByRole('button',{name:'جست‌وجو در پیام‌ها'}).click();await page.locator('.tt-chat-find input').fill('جلسه');await page.locator('.tt-chat-result').first().waitFor();await shot(page,'search');
 await page.locator('.tt-chat-result').first().click();await page.locator('.tt-chat-row.flash').waitFor();
 await menu('متن ویرایش‌شده','حذف');await dialog.getByRole('button',{name:'حذف برای همه'}).click();await body(page,'پیام حذف شد').waitFor();
 await room(page,'طراحی سایت').click();await page.locator('.tt-chat-forwarded').waitFor();
 await page.getByRole('button',{name:'بی‌صدا کردن مکالمه'}).click();await page.locator('.tt-chat-muted').waitFor();
 await done();
});
test('files: checks, progress tray, drag and drop, viewer and media list',async()=>{
 const {page,done}=await open({viewport:{width:1440,height:900}});await page.locator('.tt-chat-nav').click();await room(page,'طراحی سایت').click();
 const files=page.locator('.tt-chat-tools input[type=file]').first();
 await files.setInputFiles({name:'bad.exe',mimeType:'application/x-msdownload',buffer:Buffer.from('MZ')});await page.locator('.tt-chat-notice').filter({hasText:'پشتیبانی نمی‌شود'}).waitFor();
 await files.setInputFiles([{name:'photo.png',mimeType:'image/png',buffer:png},{name:'plan.pdf',mimeType:'application/pdf',buffer:Buffer.concat([Buffer.from('%PDF-1.7'),Buffer.alloc(1200000)])}]);
 await page.locator('.tt-chat-upload').nth(1).waitFor();await shot(page,'tray');await page.waitForFunction(()=>!document.querySelector('.tt-chat-upload progress'));
 const drop=type=>page.evaluate(type=>{const t=new DataTransfer();t.items.add(new File(['متن'],'note.txt',{type:'text/plain'}));const e=new DragEvent(type,{dataTransfer:t,bubbles:true,cancelable:true});document.querySelector('.tt-chat-history').dispatchEvent(e);return e.defaultPrevented;},type);
 assert.equal(await drop('dragover'),true);await page.locator('.tt-chat-drop').waitFor();assert.equal(await drop('drop'),true);await page.locator('.tt-chat-upload').nth(2).waitFor();
 await page.waitForFunction(()=>!document.querySelector('.tt-chat-upload progress'));await page.locator('.tt-chat-send').click();await page.locator('.tt-chat-row .tt-chat-image img').waitFor();
 assert.equal(await page.locator('.tt-chat-row .tt-chat-file').count(),2);assert.equal(await page.locator('.tt-chat-tray').isVisible(),false);
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('.tt-chat-row .tt-chat-file').first().click()]);assert.equal(download.suggestedFilename(),'plan.pdf');
 assert.equal((await fs.stat(await download.path())).size,1200008);
 await page.locator('.tt-chat-row .tt-chat-image').click();await page.locator('.tt-chat-dialog.viewer img').waitFor();await page.keyboard.press('Escape');await page.locator('.viewer').waitFor({state:'detached'});
 await page.getByRole('button',{name:'فایل‌ها، تصاویر و پیوندها'}).click();await page.locator('.tt-chat-media img').waitFor();await shot(page,'media');
 await page.locator('.tt-chat-dialog').getByRole('button',{name:'فایل‌ها',exact:true}).click();await page.locator('.tt-chat-media .tt-chat-file').first().waitFor();
 await theme(page,'light');await shot(page,'media-light');await done();
});
test('long conversations keep the reading position and offer the way down',async()=>{
 const {page,done}=await open({viewport:{width:1280,height:800}});await page.locator('.tt-chat-nav').click();await room(page,'طراحی سایت').click();
 const input=page.locator('.tt-chat-input');for(let i=1;i<=60;i++){await input.fill('شماره '+i+'.');await input.press('Enter');await body(page,'شماره '+i+'.').waitFor();}
 await room(page,'تیم توسعه').click();await body(page,'جلسه بررسی').waitFor();await room(page,'طراحی سایت').click();await body(page,'شماره 60.').waitFor();
 const box=page.locator('.tt-chat-history'),gap=()=>box.evaluate(n=>n.scrollHeight-n.scrollTop-n.clientHeight);
 assert.ok(await gap()<5);assert.equal(await body(page,'شماره 5.').count(),0);
 await box.evaluate(n=>{n.scrollTop=100;});await body(page,'شماره 5.').waitFor({state:'attached'});assert.ok(await box.evaluate(n=>n.scrollTop)>100);
 const down=page.locator('.tt-chat-down');await down.waitFor();await shot(page,'scrolled');await down.click();assert.ok(await gap()<5);assert.equal(await down.isVisible(),false);await done();
});
for(const [width,tone] of [[390,'dark'],[320,'light']])test('phone '+width+' '+tone+': header entry, separate screens and long press',async()=>{
 const {page,done}=await open({viewport:{width,height:740},hasTouch:true,isMobile:true});await theme(page,tone);
 const entry=page.locator('.tt-chat-header'),bottom=page.locator('.vt-sidebar');
 assert.equal(await page.locator('.vt-nav button').count(),6);assert.equal(await page.locator('.tt-chat-launch').isVisible(),false);assert.equal(await page.locator('.tt-chat-nav').isVisible(),false);
 // The admin support icon shares the header, so check the widest case.
 await page.evaluate(()=>{document.querySelector('#supportDashboard').hidden=false;});assert.equal(await fits(page),true);await shot(page,'phone-dash-'+width);
 await entry.tap();await room(page,'تیم توسعه').waitFor();assert.equal(await entry.getAttribute('aria-current'),'page');assert.equal(await fits(page),true);await shot(page,'phone-list-'+width);
 await room(page,'تیم توسعه').tap();await body(page,'جلسه بررسی').waitFor();assert.equal(await bottom.isVisible(),false);
 const area=await page.locator('.tt-chat').boundingBox();assert.deepEqual([area.x,area.y,area.width,area.height],[0,0,width,740]);
 assert.ok(await page.locator('.tt-chat-input').evaluate(n=>parseFloat(getComputedStyle(n).fontSize))>=16);await shot(page,'phone-room-'+width);
 const target=body(page,'جلسه بررسی'),spot=await target.boundingBox(),cdp=await page.context().newCDPSession(page),point={x:spot.x+spot.width/2,y:spot.y+spot.height/2};
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await page.locator('.tt-chat-popover.menu').waitFor();await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await shot(page,'phone-menu-'+width);assert.equal(await page.locator('.tt-chat-popover.menu').isVisible(),true);
 await page.getByRole('menuitem',{name:'پاسخ'}).tap();await page.locator('.tt-chat-context').waitFor();await page.locator('.tt-chat-input').fill('پاسخ از موبایل');await page.locator('.tt-chat-send').tap();await body(page,'پاسخ از موبایل').waitFor();
 assert.equal(await fits(page),true);
 // Tapping the dimmed page only closes the sheet.
 await body(page,'پاسخ از موبایل').click({button:'right',position:{x:4,y:4}});await page.locator('.tt-chat-popover.menu').waitFor();await page.touchscreen.tap(width-22,30);
 assert.equal(await page.locator('.tt-chat-popover').count(),0);assert.equal(await page.locator('.tt-chat').getAttribute('data-view'),'room');
 // The system Back button returns to the list, then the app bars are back.
 await page.goBack();await room(page,'تیم توسعه').waitFor();assert.equal(await bottom.isVisible(),true);
 await room(page,'سارا احمدی').tap();await page.locator('.tt-chat-back').tap();await room(page,'سارا احمدی').waitFor();
 await page.locator('.vt-nav [data-vt-route=tasks]').tap();await page.locator('#personalWorkspace').waitFor();assert.equal(await bottom.isVisible(),true);assert.equal(await fits(page),true);await done();
});
test('resizing keeps the chat open and the bars usable',async()=>{
 const {page,done}=await open({viewport:{width:1200,height:800}});await page.locator('.tt-chat-nav').click();await body(page,'جلسه بررسی').waitFor();
 await page.setViewportSize({width:390,height:800});await page.locator('.tt-chat-back').click();await room(page,'تیم توسعه').waitFor();assert.equal(await page.locator('.vt-sidebar').isVisible(),true);
 await page.setViewportSize({width:1200,height:800});await body(page,'جلسه بررسی').waitFor();assert.equal(await page.locator('.vt-header').isVisible(),true);await done();
});
});
