// The sidebar's logo and toggle, and the old page addresses, against a simulated API.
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

test('the logo starts the top row, the toggle ends it, and folding survives a reload',async t=>{
  const page=await open(t,{width:1440,height:900});
  const side=page.locator('.vt-sidebar'),toggle=page.locator('.vt-brand .vt-collapse'),logo=page.locator('.vt-brand-full'),mark=page.locator('.vt-brand-mark');
  assert.equal(await page.locator('.vt-collapse').count(),1);
  const bar=await side.boundingBox(),wide=await logo.boundingBox(),button=await toggle.boundingBox();
  const middle=box=>box.y+box.height/2;
  assert.ok(Math.abs(middle(wide)-middle(button))<2,'one row');
  assert.ok(bar.x+bar.width-wide.x-wide.width<32&&button.x-bar.x<32&&button.x+button.width<=wide.x,'logo right, toggle left');
  assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  await page.reload();await page.waitForFunction(()=>typeof syncBase!=='undefined'&&syncBase!==null);
  assert.equal(await logo.isVisible(),false);
  const small=await mark.boundingBox(),under=await toggle.boundingBox();
  assert.ok((await side.boundingBox()).width<=72&&under.y>=small.y+small.height,'toggle under the mark');
  await toggle.focus();await page.keyboard.press('Enter');
  assert.equal(await logo.isVisible(),true);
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
