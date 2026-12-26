// Modern template's theme switch and account menu against a simulated API.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const mimes={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};

async function session(t,viewport){
  const state={revision:3,theme:'',fail:false,saves:0,logouts:0,roles:{workspace_role:'User',team_roles:['Team Manager','Member']}};
  const preferences=()=>({accent:'#00c9ae',theme:state.theme,font:'normal',calendar:'jalali',home:'dashboard',reportRange:'all',reportTab:'personal',
    personalMetrics:[true,true,true,true],projectMetrics:[true,true,true,true],personalWorkflow:[{id:'todo',name:'در انتظار',type:'todo',color:'#94a3b8'},{id:'doing',name:'در حال انجام',type:'doing',color:'#3b82f6'},{id:'done',name:'تکمیل شده',type:'done',color:'#10b981'}]});
  const server=http.createServer(async(req,res)=>{
    const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
    if(name==='api.php'){
      let body='';for await(const chunk of req)body+=chunk;
      const input=JSON.parse(body);
      const reply=(status,json)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(json))};
      if(input.action==='load')return reply(200,{data:[],rev:1});
      if(input.action==='logout'){state.logouts++;return reply(200,{ok:true});}
      if(input.action==='v2_team_my_roles')return reply(200,state.roles);
      if(input.action==='preferences_get')return reply(200,{preferences:preferences(),revision:state.revision});
      if(input.action==='preferences_save'){
        if(state.fail)return reply(500,{error:'server'});
        if(input.revision!==state.revision)return reply(409,{error:'conflict'});
        state.theme=input.preferences.theme;state.revision++;state.saves++;
        return reply(200,{preferences:preferences(),revision:state.revision});
      }
      return reply(400,{error:'bad_request'});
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
  const context=await browser.newContext({viewport,serviceWorkers:'block'});
  const page=await context.newPage();
  page.setDefaultTimeout(10000);
  const errors=[],dialogs=[];page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>{dialogs.push(dialog.message());void dialog.accept()});
  t.after(()=>assert.deepEqual(errors,[]));
  await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
  await page.addInitScript(()=>{if(!sessionStorage.seeded){sessionStorage.seeded='1';localStorage.setItem('tustask-app-template','modern');localStorage.setItem('my-tasks-token','test');localStorage.setItem('my-tasks-email','demotus')}});
  await page.goto(url);
  await page.waitForFunction(()=>TusTaskPreferences.revision()!==null);
  return {page,state,dialogs,toggle:page.locator('.vt-theme-toggle'),account:page.locator('#accountOpen'),menu:page.locator('#accountMenu')};
}
const theme=page=>page.evaluate(()=>document.documentElement.dataset.theme||'');
const until=async(check,label)=>{for(let i=0;i<100;i++){if(await check())return;await new Promise(done=>setTimeout(done,50))}assert.fail(label)};
const inside=async(locator,width,height)=>{const box=await locator.boundingBox();assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=width&&box.y+box.height<=height,JSON.stringify(box));return box};

test('the theme switch sits beside the profile, saves and survives a reload',async t=>{
  const {page,state,toggle,account}=await session(t,{width:1310,height:800});
  const button=await inside(toggle,1310,800),profile=await inside(account,1310,800);
  assert.ok(button.x>1310/2&&button.y>800/2,'lower right corner');
  assert.ok(Math.abs(button.y+button.height/2-profile.y-profile.height/2)<2&&button.x+button.width<=profile.x,'beside the profile');
  assert.equal(await toggle.getAttribute('aria-label'),'تغییر به پوسته روشن');
  await toggle.click();
  assert.equal(await theme(page),'light');
  assert.equal(await toggle.getAttribute('aria-label'),'تغییر به پوسته تاریک');
  await until(()=>state.theme==='light','saved');
  await page.reload();await page.waitForFunction(()=>TusTaskPreferences.revision()!==null);
  assert.equal(await theme(page),'light');
  await toggle.click();await until(()=>state.theme==='dark','saved dark');assert.equal(await theme(page),'dark');
});

test('newer settings from another device do not block the theme switch',async t=>{
  const {page,state,toggle,dialogs}=await session(t,{width:1310,height:800});
  state.revision=9;
  await toggle.click();await until(()=>state.theme==='light','saved after a conflict');
  assert.equal(await theme(page),'light');assert.deepEqual(dialogs,[]);
});

test('a failed theme save goes back and says so',async t=>{
  const {page,state,toggle,dialogs}=await session(t,{width:1310,height:800});
  state.fail=true;await toggle.click();
  await until(()=>dialogs.length===1,'message');assert.match(dialogs[0],/ذخیره نشد/);
  assert.equal(await theme(page),'');
  state.fail=false;await toggle.click();await until(()=>state.theme==='light','works again');
});

test('the settings page follows the theme switch and can still save',async t=>{
  const {page,state,toggle,dialogs}=await session(t,{width:1310,height:800});
  await page.locator('.vt-nav [data-vt-route=settings]').click();
  await page.locator('#pref-tab-appearance').click();
  await toggle.click();
  await page.locator('[data-theme-choice=light][aria-pressed=true]').waitFor();
  assert.equal(state.theme,'light');
  await page.locator('[data-theme-choice=dark]').click();
  await page.locator('[data-theme-choice=dark][aria-pressed=true]').waitFor();
  assert.equal(state.theme,'dark');assert.equal(await toggle.getAttribute('aria-label'),'تغییر به پوسته روشن');
  assert.deepEqual(dialogs,[]);
});

for(const width of [1310,390,320])test('the account menu shows the role above sign-out at '+width,async t=>{
  const {page,state,toggle,account,menu}=await session(t,{width,height:740});
  await inside(toggle,width,740);await inside(account,width,740);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no sideways scroll');
  // The demo account has a portrait and support staff have one more icon, so this is the widest header.
  if(width<900)for(const support of [false,true])for(const size of width===390?[390,375,361]:[360,320]){
    await page.setViewportSize({width:size,height:740});
    const result=await page.evaluate(support=>{
      document.querySelector('#supportDashboard').hidden=!support;
      const parts=['.vt-header-actions','.vt-mobile-brand','.vt-account'].map(s=>document.querySelector('.vt-header '+s).getBoundingClientRect()).filter(r=>r.width);
      return {portrait:!!document.querySelector('#accountOpen .demo-account-avatar'),scroll:document.documentElement.scrollWidth,parts:parts.map(r=>[r.left,r.right])};
    },support);
    const label=size+(support?' support ':' ')+JSON.stringify(result);
    assert.ok(result.portrait&&result.scroll<=size&&result.parts[0][1]<=size&&result.parts.at(-1)[0]>=0,label);
    result.parts.slice(1).forEach((part,i)=>assert.ok(part[1]<=result.parts[i][0],label));
  }
  await page.evaluate(()=>{document.querySelector('#supportDashboard').hidden=true});
  await page.setViewportSize({width,height:740});
  assert.equal(await menu.isVisible(),false);
  await account.click();
  const role=page.getByText('نقش: مدیر تیم، عضو'),out=menu.getByRole('button',{name:'خروج از حساب'});
  await role.waitFor();await inside(menu,width,740);
  assert.ok((await role.boundingBox()).y<(await out.boundingBox()).y);
  assert.equal(await out.locator('svg').count(),1);
  assert.equal(await account.getAttribute('aria-expanded'),'true');
  await page.keyboard.press('Escape');assert.equal(await menu.isVisible(),false);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'accountOpen');
  await account.click();await account.click();assert.equal(await menu.isVisible(),false);
  await account.click();await page.mouse.click(width/2,400);assert.equal(await menu.isVisible(),false);
  assert.equal(state.logouts,0);
  await account.click();await out.click();
  await page.locator('#auth').waitFor();await until(()=>state.logouts===1,'signed out');
  assert.equal(await menu.isVisible(),false);
});

test('workspace managers see their account role, and the folded sidebar keeps both controls',async t=>{
  const {page,state,toggle,account,menu}=await session(t,{width:1310,height:800});
  state.roles={workspace_role:'Owner',team_roles:['Member']};
  await page.locator('.vt-collapse').click();
  await inside(toggle,1310,800);await inside(account,1310,800);
  await account.click();await page.getByText('نقش: مالک',{exact:true}).waitFor();await inside(menu,1310,800);
});
