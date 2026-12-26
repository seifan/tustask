// The sidebar's logo, theme and folding toggles, and the old page addresses, against a simulated API.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const mimes={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.woff':'font/woff'};
const replies={load:{data:[],rev:1},preferences_get:{preferences:null,revision:0}};
let server,browser,url;

test.before(async()=>{
  server=http.createServer(async(req,res)=>{
    const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
    if(name==='api.php'){
      let body='';for await(const chunk of req)body+=chunk;
      const reply=replies[JSON.parse(body).action];
      res.writeHead(reply?200:400,{'Content-Type':'application/json'});return res.end(JSON.stringify(reply||{error:'bad_request'}));
    }
    const file=path.resolve(root,name),type=mimes[path.extname(file)];
    if(!file.startsWith(root+path.sep)||name.split('/').some(part=>part.startsWith('.'))||!type){res.writeHead(404);res.end();return}
    try{const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':type});res.end(data)}catch{res.writeHead(404);res.end()}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  url='http://127.0.0.1:'+server.address().port+'/';
  browser=await chromium.launch({headless:true,...(process.env.VIRATASK_BROWSER_EXECUTABLE?{executablePath:process.env.VIRATASK_BROWSER_EXECUTABLE}:{})});
});
test.after(async()=>{
  await browser?.close();server?.closeAllConnections();
  if(server)await new Promise(resolve=>server.close(resolve));
});
async function open(t,viewport,address=''){
  const context=await browser.newContext({viewport,serviceWorkers:'block'}),page=await context.newPage();
  t.after(()=>context.close());
  page.setDefaultTimeout(10000);
  const errors=[],missing=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',response=>{if(response.status()===404)missing.push(response.url())});
  t.after(()=>{assert.deepEqual(errors,[]);assert.deepEqual(missing,[])});
  await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
  await page.addInitScript(()=>{localStorage.setItem('my-tasks-token','test');localStorage.setItem('my-tasks-email','tester');if(location.pathname==='/index.html')sessionStorage.arrived??=location.search+location.hash});
  await page.goto(url+address);await page.waitForFunction(()=>typeof syncBase!=='undefined'&&syncBase!==null);
  return page;
}

// Keeps saved preferences for one page, like the server does.
async function preferences(page){
  const state={theme:'',revision:0,body:null,fail:false};
  await page.route('**/api.php',async route=>{
    const input=route.request().postDataJSON(),reply=(status,json)=>route.fulfill({status,json});
    if(input.action==='preferences_get')return reply(200,{preferences:state.body,revision:state.revision});
    if(input.action!=='preferences_save')return route.fallback();
    if(state.fail)return reply(500,{error:'server'});
    if(input.revision!==state.revision)return reply(409,{error:'conflict'});
    state.body=input.preferences;state.theme=input.preferences.theme;state.revision++;
    return reply(200,{preferences:state.body,revision:state.revision});
  });
  await page.reload();await page.waitForFunction(()=>TusTaskPreferences.revision()!==null);
  return state;
}
const theme=page=>page.evaluate(()=>document.documentElement.dataset.theme||'');
const until=async(check,label)=>{for(let i=0;i<100;i++){if(await check())return;await new Promise(done=>setTimeout(done,50))}assert.fail(label)};

test('the theme and folding toggles sit above the create button, and folding survives a reload',async t=>{
  const page=await open(t,{width:1440,height:900});
  const side=page.locator('.vt-sidebar'),fold=page.locator('.vt-side-tools .vt-collapse'),sun=page.locator('.vt-side-tools .vt-theme-toggle');
  const logo=page.locator('.vt-brand-full'),quick=page.locator('.vt-quick');
  assert.equal(await page.locator('.vt-collapse').count(),1);
  const bar=await side.boundingBox(),left=await fold.boundingBox(),right=await sun.boundingBox(),create=await quick.boundingBox();
  const wide=await logo.boundingBox();
  assert.ok(Math.abs(wide.x+wide.width/2-bar.x-bar.width/2)<2,'logo centred');
  assert.ok(Math.abs(left.y-right.y)<2,'one row');
  assert.ok(left.x-bar.x<32&&bar.x+bar.width-right.x-right.width<32,'theme right, folding left');
  assert.ok(left.y+left.height<=create.y&&create.y-left.y-left.height<32&&left.y>450,'just above the create button');
  assert.equal(await fold.getAttribute('aria-pressed'),'true');
  await fold.click();
  assert.equal(await fold.getAttribute('aria-pressed'),'false');
  await page.reload();await page.waitForFunction(()=>typeof syncBase!=='undefined'&&syncBase!==null);
  assert.equal(await logo.isVisible(),false);
  const narrow=await side.boundingBox(),top=await sun.boundingBox(),under=await fold.boundingBox(),plus=await quick.boundingBox();
  assert.ok(narrow.width<=72&&under.y>=top.y+top.height&&under.y+under.height<=plus.y,'stacked when folded');
  await fold.focus();await page.keyboard.press('Enter');
  assert.equal(await logo.isVisible(),true);
});
test('short laptop screens show both toggles without scrolling, folded or not',async t=>{
  const page=await open(t,{width:1366,height:650}),fold=page.locator('.vt-collapse');
  const fits=()=>page.locator('.vt-sidebar').evaluate(side=>side.scrollHeight<=side.clientHeight);
  assert.ok(await fits(),'open');
  await fold.click();
  assert.ok(await fits(),'folded');
});
test('the theme toggle switches both ways, saves and survives a reload',async t=>{
  const page=await open(t,{width:1440,height:900}),state=await preferences(page),toggle=page.locator('.vt-theme-toggle');
  assert.equal(await toggle.getAttribute('aria-label'),'تغییر به پوسته تاریک');
  await toggle.click();
  assert.equal(await theme(page),'dark');
  assert.equal(await toggle.getAttribute('aria-label'),'تغییر به پوسته روشن');
  await until(()=>state.theme==='dark','saved');
  await page.reload();await page.waitForFunction(()=>TusTaskPreferences.revision()!==null);
  assert.equal(await theme(page),'dark');
  await toggle.click();await until(()=>state.theme==='light','saved light');
  assert.equal(await theme(page),'light');
});
test('newer settings from another device do not block the theme toggle, and a failed save goes back',async t=>{
  const page=await open(t,{width:1440,height:900}),state=await preferences(page),toggle=page.locator('.vt-theme-toggle'),dialogs=[];
  page.on('dialog',dialog=>{dialogs.push(dialog.message());void dialog.accept()});
  await toggle.click();await until(()=>state.theme==='dark','saved');
  state.revision=9;
  await toggle.click();await until(()=>state.theme==='light','saved after a conflict');
  assert.deepEqual(dialogs,[]);
  state.fail=true;await toggle.click();
  await until(()=>dialogs.length===1,'message');assert.match(dialogs[0],/ذخیره نشد/);
  await until(async()=>await theme(page)==='light','back to light');
  assert.equal(await toggle.getAttribute('aria-label'),'تغییر به پوسته تاریک');
});
test('the settings page follows the theme toggle and can still save',async t=>{
  const page=await open(t,{width:1440,height:900}),state=await preferences(page),toggle=page.locator('.vt-theme-toggle');
  await page.locator('.vt-nav [data-vt-route=settings]').click();
  await page.locator('#pref-tab-appearance').click();
  await toggle.click();
  await page.locator('[data-theme-choice=dark][aria-pressed=true]').waitFor();
  assert.equal(state.theme,'dark');
  await page.locator('[data-theme-choice=light]').click();
  await page.locator('[data-theme-choice=light][aria-pressed=true]').waitFor();
  assert.equal(state.theme,'light');assert.equal(await toggle.getAttribute('aria-label'),'تغییر به پوسته تاریک');
});
test('the logo stays readable on the project page in the light theme',async t=>{
  const page=await open(t,{width:1440,height:900});
  const drawn=await page.evaluate(()=>{
    document.documentElement.dataset.theme='light';
    const project=document.querySelector('#projectWorkspace');project.hidden=false;project.dataset.projectView='detail';
    return getComputedStyle(document.querySelector('.vt-brand-full')).content;
  });
  assert.doesNotMatch(drawn,/on-dark/);
});
test('phones keep the bottom bar without the toggle, even when the sidebar is folded on desktop',async t=>{
  const page=await open(t,{width:390,height:844});
  await page.evaluate(()=>localStorage.setItem('viratask-sidebar-pinned','0'));
  await page.reload();await page.waitForFunction(()=>typeof syncBase!=='undefined'&&syncBase!==null);
  assert.equal(await page.locator('.vt-collapse').isVisible(),false);
  assert.equal(await page.locator('.vt-theme-toggle').isVisible(),false);
  assert.equal(await page.locator('.vt-mobile-brand img').isVisible(),true);
  assert.equal(await page.locator('.vt-nav .vt-label').first().isVisible(),true);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no sideways scroll');
});
test('old addresses open the app and keep the invitation',async t=>{
  for(const old of ['glass.html','classic.html']){
    const page=await open(t,{width:1440,height:900},old+'?from=link#invite=abc');
    assert.equal(new URL(page.url()).pathname,'/index.html');
    // The app may clear the link once it has read it, so check what it received.
    assert.equal(await page.evaluate(()=>sessionStorage.arrived),'?from=link#invite=abc');
    assert.equal(await page.locator('.vt-sidebar').isVisible(),true);
  }
});
test('a refresh opens the last page without showing the tasks page first',async t=>{
  const page=await open(t,{width:1440,height:900});
  // Record every page that becomes visible, and hold the settings reply back until the test releases it.
  await page.addInitScript(()=>{
    window.seen=[];
    const look=()=>{
      for(const id of ['dashboard','personalWorkspace','projectWorkspace']){
        const el=document.getElementById(id);
        if(el&&el.getClientRects().length&&el.childElementCount&&!window.seen.includes(id))window.seen.push(id);
      }
      requestAnimationFrame(look);
    };
    look();
  });
  let release;
  await page.route('**/api.php',async route=>{
    if(route.request().postDataJSON().action==='preferences_get')await new Promise(done=>{release=done});
    return route.fallback();
  });
  for(const [nav,id] of [['dashboard','dashboard'],['reports','projectWorkspace'],['tasks','personalWorkspace']]){
    await page.locator('.vt-nav [data-vt-route='+nav+']').click();
    await page.reload();
    await page.waitForFunction(id=>window.seen.includes(id),id);
    assert.deepEqual(await page.evaluate(()=>window.seen),[id],nav);
    await until(()=>release,'settings requested');
    release();release=null;
    await page.waitForFunction(()=>TusTaskPreferences.revision()!==null);
    assert.deepEqual(await page.evaluate(()=>window.seen),[id],nav+' after the settings arrive');
  }
  // A new session has no last page, so it waits for the start page in the settings.
  await page.evaluate(()=>sessionStorage.removeItem('viratask-workspace'));
  await page.reload();await until(()=>release,'settings requested');
  assert.deepEqual(await page.evaluate(()=>window.seen),[]);
  release();
  await page.waitForFunction(()=>window.seen.includes('dashboard'));
  assert.deepEqual(await page.evaluate(()=>window.seen),['dashboard']);
});
test('settings offer the accent colour and no other interface',async t=>{
  const page=await open(t,{width:1440,height:900});
  await page.locator('.vt-nav [data-vt-route=settings]').click();
  await page.locator('#pref-tab-appearance').click();
  const colours=page.locator('.glass-palette button');
  assert.equal(await colours.count(),5);
  assert.equal(await page.getByText('قالب',{exact:false}).count(),0);
  await colours.nth(1).click();
  assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--glass-accent').trim()),'#2563eb');
});
