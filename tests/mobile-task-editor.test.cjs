// Local, disposable preview-mode browser checks. No real API or user account is used.
// Install Playwright + Chromium locally; optionally set VIRATASK_BROWSER_EXECUTABLE.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const mimes={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.png':'image/png'};
async function previewServer(){
  const server=http.createServer(async(req,res)=>{
    const request=new URL(req.url,'http://127.0.0.1');
    const name=request.pathname==='/'?'index.html':decodeURIComponent(request.pathname.slice(1));
    const file=path.resolve(root,name),type=mimes[path.extname(file)];
    if(!file.startsWith(root+path.sep)||name.split('/').some(part=>part.startsWith('.'))||!type){res.writeHead(404);res.end();return}
    try{const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':type});res.end(data)}catch(error){res.writeHead(404);res.end()}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return {server,url:'http://127.0.0.1:'+server.address().port+'/'};
}
async function runPreview(t,mobile,run){
  const {server,url}=await previewServer();
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const browser=await chromium.launch({headless:true,...(process.env.VIRATASK_BROWSER_EXECUTABLE?{executablePath:process.env.VIRATASK_BROWSER_EXECUTABLE}:{})});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,serviceWorkers:'block'});
  const page=await context.newPage();
  const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
  await page.goto(url);await page.evaluate(()=>enterPreview());await page.locator('[data-vt-route="tasks"]').click();
  await run(page);
  assert.deepEqual(errors,[]);
}
const selectForm=page=>page.locator('#sheet');
const stageInput=page=>selectForm(page).locator('.addstep input');
const saveButton=page=>selectForm(page).locator('.sheet-header .primary');
async function geometry(page){return page.evaluate(()=>{
  const box=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}};
  return {sheet:box(document.querySelector('#sheet .sheet')),header:box(document.querySelector('.sheet-header')),title:box(document.querySelector('#sheet .task-title-input')),priority:box(document.querySelector('#sheet [aria-label="اولویت"] button')),viewport:window.visualViewport.height,scroll:document.querySelector('#sheet .sbody').scrollTop};
})}
async function frame(page){await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))}

test('mobile create: full-screen, stable controls, no forced keyboard, retained focus and drafts',async t=>{
  await runPreview(t,true,async page=>{
    await page.locator('#fab').tap();const sheet=selectForm(page),title=sheet.locator('.task-title-input');
    await frame(page);
    assert.equal(await title.evaluate(x=>x===document.activeElement),false,'opening editor never forces the phone keyboard');
    const normal=await geometry(page);
    assert.ok(Math.abs(normal.sheet.width-390)<=1&&Math.abs(normal.sheet.height-844)<=1,'mobile form fills visible viewport');
    await title.fill('وظیفهٔ آزمایشی پایدار');await title.focus();
    await page.evaluate(()=>{window.originalEditor=document.querySelector('#sheet .sheet');window.originalTitle=document.querySelector('#sheet .task-title-input')});
    await page.setViewportSize({width:390,height:480});await frame(page);
    const keyboard=await geometry(page);
    assert.ok(Math.abs(keyboard.sheet.height-480)<=1);
    assert.equal(keyboard.title.height,normal.title.height);assert.equal(keyboard.priority.height,normal.priority.height);assert.equal(keyboard.header.height,normal.header.height);
    await sheet.getByRole('button',{name:'فوری',exact:true}).tap();
    assert.equal(await title.inputValue(),'وظیفهٔ آزمایشی پایدار');
    assert.equal(await title.evaluate(x=>document.activeElement===x),true,'priority touch does not dismiss an active keyboard');
    assert.equal(await sheet.getByRole('button',{name:'فوری',exact:true}).getAttribute('aria-pressed'),'true');
    await sheet.locator('.tf-more > summary').tap();await title.focus();
    await sheet.locator('.cat-trigger').tap();await sheet.locator('.cat-option').filter({hasText:/^کار$/}).tap();
    assert.equal(await title.evaluate(x=>document.activeElement===x),true);
    const stage=stageInput(page);await stage.fill('مرحلهٔ اول');await stage.focus();
    await sheet.locator('.addstep button').tap();assert.equal(await stage.inputValue(),'');assert.equal(await stage.evaluate(x=>document.activeElement===x),true);
    await stage.fill('مرحلهٔ دوم');await stage.press('Enter');assert.equal(await stage.inputValue(),'');assert.equal(await stage.evaluate(x=>document.activeElement===x),true);
    await stage.fill('مرحلهٔ سوم');
    await page.evaluate(()=>render());
    assert.equal(await stage.inputValue(),'مرحلهٔ سوم','background re-render must not erase stage draft');
    assert.equal(await page.evaluate(()=>window.originalEditor===document.querySelector('#sheet .sheet')&&window.originalTitle===document.querySelector('#sheet .task-title-input')),true);
    await page.setViewportSize({width:390,height:844});await frame(page);
    assert.equal((await geometry(page)).header.height,normal.header.height);
    await saveButton(page).tap();assert.equal(await sheet.isVisible(),false);
    await page.locator('#board').getByRole('button',{name:'وظیفهٔ آزمایشی پایدار',exact:true}).tap();
    assert.equal(await sheet.locator('.steps .step').count(),3,'save commits the remaining stage');
    assert.equal(await sheet.getByRole('button',{name:'فوری',exact:true}).getAttribute('aria-pressed'),'true');
    await stageInput(page).fill('مرحلهٔ چهارم');await stageInput(page).focus();await sheet.locator('.addstep button').tap();
    assert.equal(await stageInput(page).evaluate(x=>document.activeElement===x),true);
    assert.equal(await sheet.locator('.steps .step').count(),4);
    await sheet.locator('.steps input[type=checkbox]').first().check();assert.equal(await sheet.locator('.steps .step.done').count(),1);
    await sheet.locator('.steps .del').last().tap();assert.equal(await sheet.locator('.steps .step').count(),3);
    await saveButton(page).tap();assert.equal(await sheet.isVisible(),false);
    await page.locator('#board').getByRole('button',{name:'وظیفهٔ آزمایشی پایدار',exact:true}).tap();
    assert.equal(await sheet.locator('.steps .step').count(),3);
  });
});

test('desktop edit: centered dialog, reminder can be dismissed, close does not lose an unsaved draft silently',async t=>{
  await runPreview(t,false,async page=>{
    await page.locator('#fab').click();const sheet=selectForm(page),title=sheet.locator('.task-title-input');await frame(page);
    const g=await geometry(page);assert.ok(g.sheet.width<=560&&g.sheet.x>0&&g.sheet.y>=0&&g.sheet.height<=800);
    await title.fill('پیش‌نویس دسکتاپ');
    await sheet.locator('.tf-add').click();assert.equal(await sheet.locator('.tf-reminder-panel').isVisible(),true);
    await page.keyboard.press('Escape');assert.equal(await sheet.locator('.tf-reminder-panel').count(),0);assert.equal(await sheet.isVisible(),true,'Escape closes the open picker first');assert.equal(await title.inputValue(),'پیش‌نویس دسکتاپ');
    page.once('dialog',d=>d.dismiss());await sheet.getByRole('button',{name:'بستن',exact:true}).click();assert.equal(await sheet.isVisible(),true);assert.equal(await title.inputValue(),'پیش‌نویس دسکتاپ');
    page.once('dialog',d=>d.accept());await sheet.getByRole('button',{name:'بستن',exact:true}).click();assert.equal(await sheet.isVisible(),false);
    await page.locator('#fab').click();assert.equal(await sheet.locator('.task-title-input').inputValue(),'');
  });
});

for(const mobile of [true,false])test('priority, due date, time and several reminders, '+(mobile?'mobile':'desktop'),async t=>{
  await runPreview(t,mobile,async page=>{
    const sheet=selectForm(page),press=name=>sheet.getByRole('button',{name,exact:true}).click(),day=n=>page.evaluate(n=>TusTaskSchedule.dayFromNow(n),n);
    const fits=async message=>assert.equal(await sheet.locator('.sbody').evaluate(x=>x.scrollWidth<=x.clientWidth),true,message);
    await page.locator('#fab').click();
    assert.deepEqual(await sheet.locator('.tf-priority').allInnerTexts(),['پایین','متوسط','بالا','فوری']);assert.equal(await sheet.locator('.tf-priority svg').count(),4);
    assert.equal(await sheet.locator('.tf-more').evaluate(x=>x.open),false,'advanced options start collapsed');
    await sheet.locator('.task-title-input').fill('موعد و یادآوری');await press('بالا');
    await sheet.locator('.tf-add').click();assert.equal(await sheet.getByRole('button',{name:'۵ دقیقه قبل',exact:true}).isDisabled(),true,'relative reminders need a due date');
    await press('فردا');assert.equal(await page.evaluate(()=>newDue),await day(1));
    await press('افزودن ساعت');assert.equal(await page.evaluate(()=>newDue),await day(1)+'T09:00');await fits('time picker');
    await press('ساعت ۱۴');await press('دقیقه ۳۰');await press('یک دقیقه بیشتر');assert.equal(await page.evaluate(()=>newDue),await day(1)+'T14:31');
    await press('یک دقیقه کمتر');await press('تأیید ساعت');
    await sheet.locator('.tf-add').click();await press('۵ دقیقه قبل');await press('۱ ساعت قبل');
    assert.deepEqual(await page.evaluate(()=>newReminders),[{before:5},{before:60}]);
    await press('زمان دلخواه');await fits('custom reminder');await sheet.locator('.tf-custom').getByRole('button',{name:'ساعت ۸',exact:true}).click();await press('ثبت یادآوری');
    assert.equal(await sheet.locator('.tf-reminders li').count(),3);
    await press('ویرایش یادآوری ۵ دقیقه قبل');await press('۱۵ دقیقه قبل');await press('حذف یادآوری زمان دلخواه');
    assert.deepEqual(await page.evaluate(()=>newReminders),[{before:15},{before:60}]);
    await saveButton(page).click();assert.equal(await sheet.isVisible(),false);
    const saved=await page.evaluate(()=>tasks[0]),tomorrow=await day(1);
    assert.deepEqual([saved.pri,saved.due_at,saved.reminderAt,saved.reminderUtcs.length],[2,tomorrow+'T14:30',tomorrow+'T13:30',2]);
    const row=page.locator('#board').getByRole('button',{name:'موعد و یادآوری',exact:true});
    assert.equal(await page.locator('#board .task-due').count(),1);assert.equal(await page.locator('#board .card').filter({hasText:'موعد و یادآوری'}).locator('.task-priority').innerText(),'بالا');
    await row.click();assert.equal(await sheet.locator('.tf-reminders li').count(),2);
    await sheet.getByRole('button',{name:'تغییر ساعت، ۱۴:۳۰',exact:true}).click();await press('حذف ساعت');assert.equal(await page.evaluate(()=>tasks[0].due_at),tomorrow);
    assert.equal(await page.evaluate(()=>tasks[0].reminderAt),tomorrow+'T08:00');
    const anchor=await page.evaluate(()=>{tasks[0].repeatAnchor=31;return tasks[0].due_at});
    await sheet.locator('.tf-add').click();await press('۵ دقیقه قبل');assert.equal(await page.evaluate(()=>tasks[0].repeatAnchor),31,'a reminder edit keeps the monthly day of '+anchor);
    await press('هفتهٔ بعد');assert.equal(await page.evaluate(()=>tasks[0].repeatAnchor),undefined);
    await press('حذف موعد');assert.deepEqual(await page.evaluate(()=>[tasks[0].due_at,tasks[0].reminders,tasks[0].reminderAt]),['',[],'']);
    assert.match(await sheet.locator('.tf-status').innerText(),/حذف شدند/);
  });
});

test('the date picker follows the calendar setting',async t=>{
  await runPreview(t,false,async page=>{
    const sheet=selectForm(page),month=system=>page.evaluate(system=>new Intl.DateTimeFormat('fa-IR-u-ca-'+system,{month:'long',year:'numeric'}).format(new Date()),system);
    const shown=async()=>{await page.locator('#fab').click();await sheet.getByRole('button',{name:'تاریخ دلخواه',exact:true}).click();return sheet.locator('.cal-head strong').innerText();};
    assert.equal(await shown(),await month('persian'));
    await page.keyboard.press('Escape');await page.keyboard.press('Escape');assert.equal(await sheet.isVisible(),false);
    await page.evaluate(()=>TusTaskPreferences.saveLocal({calendar:'gregorian'}));
    await page.locator('#fab').click();await sheet.locator('.task-title-input').fill('یادآوری تأییدنشده');await sheet.locator('.tf-add').click();await sheet.getByRole('button',{name:'زمان دلخواه',exact:true}).click();
    await saveButton(page).click();assert.equal(await page.evaluate(()=>tasks[0].reminders.length===1&&new Date(tasks[0].reminderAt)>new Date()),true,'saving keeps the reminder on screen, in the future');
    assert.equal(await shown(),await month('gregory'));
    const last=await page.evaluate(()=>{const d=new Date();return TusTaskSchedule.day(new Date(d.getFullYear(),d.getMonth()+2,1));});
    await sheet.getByRole('button',{name:'ماه بعد',exact:true}).click();await sheet.getByRole('button',{name:'ماه بعد',exact:true}).click();
    await sheet.locator('.cal-grid [data-date="'+last+'"]').click();assert.equal(await page.evaluate(()=>newDue),last);
  });
});
