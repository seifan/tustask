// Failed personal-task saves against a simulated API. No real API or user account is used.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const mimes={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};

async function session(t){
  const state={mode:'ok',rev:1,data:[],saves:0};
  const server=http.createServer(async(req,res)=>{
    const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
    if(name==='api.php'){
      let body='';for await(const chunk of req)body+=chunk;
      const input=JSON.parse(body);
      const reply=(status,json)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(json))};
      if(input.action==='load')return reply(200,{data:state.data,rev:state.rev});
      if(input.action!=='save')return reply(400,{error:'bad_request'});
      state.saves++;
      if(state.mode==='network')return req.socket.destroy();
      if(state.mode!=='ok')return reply(state.mode,{error:state.mode===413?'too_big':'server'});
      state.data=input.data;state.rev++;
      return reply(200,{ok:true,rev:state.rev});
    }
    const file=path.resolve(root,name),type=mimes[path.extname(file)];
    if(!file.startsWith(root+path.sep)||name.split('/').some(part=>part.startsWith('.'))||!type){res.writeHead(404);res.end();return}
    try{const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':type});res.end(data)}catch(error){res.writeHead(404);res.end()}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();return new Promise(resolve=>server.close(resolve))});
  const url='http://127.0.0.1:'+server.address().port+'/';
  const browser=await chromium.launch({headless:true,...(process.env.VIRATASK_BROWSER_EXECUTABLE?{executablePath:process.env.VIRATASK_BROWSER_EXECUTABLE}:{})});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  const page=await context.newPage();
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  t.after(()=>assert.deepEqual(errors,[]));
  await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
  await page.addInitScript(()=>{localStorage.setItem('my-tasks-token','test');localStorage.setItem('my-tasks-email','tester')});
  await page.goto(url);
  await page.waitForFunction(()=>syncBase!==null);
  await page.locator('[data-vt-route="tasks"]:visible').first().click();
  return {page,state,notice:page.locator('#saveNotice')};
}
async function addTask(page,title){
  await page.locator('#fab').click();
  await page.locator('#sheet .task-title-input').fill(title);
  await page.locator('#sheet .sheet-header .primary').click();
}
const titles=state=>state.data.filter(task=>!task._viratasksMeta).map(task=>task.title);

for(const [mode,reason] of [[413,'فضای فهرست وظایف پر شده است'],[500,'سرور تغییرات را ثبت نکرد'],[400,'سرور تغییرات را نپذیرفت'],['network','اتصال به سرور برقرار نشد']]){
  test('save failure '+mode+' is shown and the task survives a reload',async t=>{
    const {page,state,notice}=await session(t);
    state.mode=mode;
    await addTask(page,'وظیفهٔ ذخیره‌نشده');
    await notice.waitFor({state:'visible'});
    assert.match(await notice.innerText(),new RegExp('ذخیره نشد[\\s\\S]*'+reason));
    await page.locator('[data-vt-route="dashboard"]:visible').first().click();
    assert.equal(await notice.isVisible(),true,'the notice stays visible on other pages');
    await page.reload();
    await notice.waitFor({state:'visible'});
    assert.deepEqual(await page.evaluate(()=>tasks.map(task=>task.title)),['وظیفهٔ ذخیره‌نشده']);
    state.mode='ok';
    await page.locator('#saveRetry').click();
    await notice.waitFor({state:'hidden'});
    assert.deepEqual(titles(state),['وظیفهٔ ذخیره‌نشده']);
  });
}

test('a temporary failure recovers without a new edit',async t=>{
  const {page,state,notice}=await session(t);
  state.mode=500;
  await addTask(page,'ذخیرهٔ خودکار');
  await notice.waitFor({state:'visible'});
  state.mode='ok';
  await notice.waitFor({state:'hidden',timeout:15000});
  assert.deepEqual(titles(state),['ذخیرهٔ خودکار']);
});

test('an automatic retry waits while the editor is open and keeps the typed text',async t=>{
  const {page,state,notice}=await session(t);
  state.mode=500;
  await addTask(page,'کار اصلی');
  await notice.waitFor({state:'visible'});
  await page.locator('#board').getByRole('button',{name:'کار اصلی',exact:true}).click();
  const title=page.locator('#sheet .task-title-input');
  await title.fill('عنوان در حال نوشتن');
  state.mode='ok';
  const saves=state.saves;
  await page.waitForTimeout(6000);
  assert.equal(state.saves,saves);
  assert.equal(await title.inputValue(),'عنوان در حال نوشتن');
  await page.locator('#sheet .sheet-header .primary').click();
  await notice.waitFor({state:'hidden'});
  assert.deepEqual(titles(state),['عنوان در حال نوشتن']);
});

test('a full task list is not retried until the user changes it',async t=>{
  const {page,state,notice}=await session(t);
  state.mode=413;
  await addTask(page,'بزرگ');
  await notice.waitFor({state:'visible'});
  const saves=state.saves;
  await page.waitForTimeout(6000);
  assert.equal(state.saves,saves);
  state.mode='ok';
  await page.evaluate(()=>{tasks=[];save()});
  await notice.waitFor({state:'hidden'});
  assert.deepEqual(titles(state),[]);
});

test('the notice warns when the device cannot keep the changes either',async t=>{
  const {page,state,notice}=await session(t);
  state.mode=500;
  await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError')}});
  await addTask(page,'بدون حافظه');
  await notice.waitFor({state:'visible'});
  assert.match(await notice.innerText(),/این صفحه را نبند/);
});
