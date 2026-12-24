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
    await sheet.getByRole('button',{name:'ضروری',exact:true}).tap();
    assert.equal(await title.inputValue(),'وظیفهٔ آزمایشی پایدار');
    assert.equal(await title.evaluate(x=>document.activeElement===x),true,'priority touch does not dismiss an active keyboard');
    assert.equal(await sheet.getByRole('button',{name:'ضروری',exact:true}).getAttribute('aria-pressed'),'true');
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
    assert.equal(await sheet.getByRole('button',{name:'ضروری',exact:true}).getAttribute('aria-pressed'),'true');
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
    await sheet.locator('.bell-toggle').click();assert.equal(await sheet.locator('.reminder-picker').isVisible(),true);assert.equal(await saveButton(page).isVisible(),false);
    await sheet.locator('[data-reminder-close]').click();assert.equal(await saveButton(page).isVisible(),true);assert.equal(await title.inputValue(),'پیش‌نویس دسکتاپ');
    page.once('dialog',d=>d.dismiss());await sheet.getByRole('button',{name:'بستن',exact:true}).click();assert.equal(await sheet.isVisible(),true);assert.equal(await title.inputValue(),'پیش‌نویس دسکتاپ');
    page.once('dialog',d=>d.accept());await sheet.getByRole('button',{name:'بستن',exact:true}).click();assert.equal(await sheet.isVisible(),false);
    await page.locator('#fab').click();assert.equal(await sheet.locator('.task-title-input').inputValue(),'');
  });
});
