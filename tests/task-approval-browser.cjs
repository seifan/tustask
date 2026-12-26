// Withdrawing a request whose reviewer lost access, in every template, against a simulated API.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const mimes={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.woff':'font/woff'};
const shots=process.env.VIRATASK_SCREENSHOTS;

for(const [template,file] of [['modern','index.html'],['classic','classic.html'],['glass','glass.html']])
  for(const [device,viewport] of [['mobile',{width:390,height:844}],['desktop',{width:1440,height:900}]])
    test(`${template} ${device}: the admin sees the lost reviewer and withdraws the request`,async t=>{
      const state={pending:true,fail:true,requests:[]};
      const history=()=>state.pending?[{id:7,decision:null,reviewer_name:'ali',submitted_at:'2026-12-26 08:00:00',routes:{approve:'done',reject:'doing',statuses:{}}}]:[];
      const replies={
        load:()=>({data:[],rev:1}),
        preferences_get:()=>({preferences:null,revision:0}),
        v2_notifications:()=>({notifications:[{id:1,kind:'approval_reviewer_lost',payload:JSON.stringify({project_id:3,task_id:5,tasks:1}),read_at:null,created_at:'2026-12-26 08:30:00'}]}),
        v2_read_notification:()=>({ok:true}),
        project_approval_get:()=>({task:{id:5,title:'آماده‌سازی گزارش',status:'doing',description:null},history:history(),required:true,
          pending:state.pending,reviewer_name:'ali',reviewer_lost:state.pending,revision:4,can_start:false,can_finish:false,
          can_submit:false,can_decide:false,can_withdraw:state.pending})
      };
      const server=http.createServer(async(req,res)=>{
        const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
        if(name==='api.php'){
          let body='';for await(const chunk of req)body+=chunk;
          const input=JSON.parse(body);
          const reply=(status,json)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(json))};
          if(input.action==='project_approval_review'){
            state.requests.push([input.operation,input.review_id,input.revision]);
            if(state.fail){state.fail=false;return reply(409,{error:'conflict'})}
            state.pending=false;return reply(200,{ok:true,revision:5,id:5});
          }
          return replies[input.action]?reply(200,replies[input.action]()):reply(400,{error:'bad_request'});
        }
        const target=path.resolve(root,name),type=mimes[path.extname(target)];
        if(!target.startsWith(root+path.sep)||name.split('/').some(part=>part.startsWith('.'))||!type){res.writeHead(404);res.end();return}
        try{const data=await fs.readFile(target);res.writeHead(200,{'Content-Type':type});res.end(data)}catch{res.writeHead(404);res.end()}
      });
      await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
      t.after(()=>{server.closeAllConnections();return new Promise(resolve=>server.close(resolve))});
      const url='http://127.0.0.1:'+server.address().port+'/';
      const browser=await chromium.launch({headless:true,...(process.env.VIRATASK_BROWSER_EXECUTABLE?{executablePath:process.env.VIRATASK_BROWSER_EXECUTABLE}:{})});
      t.after(()=>browser.close());
      const page=await (await browser.newContext({viewport,serviceWorkers:'block'})).newPage();
      page.setDefaultTimeout(10000);
      const errors=[],dialogs=[];
      page.on('pageerror',error=>errors.push(error.message));
      page.on('dialog',dialog=>{dialogs.push(dialog.message());void dialog.accept()});
      await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
      await page.addInitScript(template=>{localStorage.setItem('tustask-app-template',template);localStorage.setItem('my-tasks-token','test');localStorage.setItem('my-tasks-email','tester')},template);
      await page.goto(url+file);
      await page.waitForFunction(()=>syncBase!==null);
      await page.evaluate(()=>document.getElementById('notificationsOpen').click());
      await page.getByText('تأییدکننده دیگر به پروژه دسترسی ندارد').last().waitFor();
      await page.getByRole('button',{name:'بررسی وظیفه'}).click();
      const sheet=page.locator('dialog.project-sheet');
      const withdraw=sheet.getByRole('button',{name:'پس گرفتن درخواست'});
      await withdraw.waitFor();
      assert.match(await sheet.innerText(),/این تأییدکننده دیگر نمی‌تواند تصمیم بگیرد/);
      const box=await withdraw.boundingBox();
      assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=viewport.width&&box.y+box.height<=viewport.height,'the button is on screen');
      if(shots)await page.screenshot({path:path.join(shots,`${template}-${device}.png`)});
      // A failed attempt explains itself in the dialog and can be repeated.
      await withdraw.click();
      await sheet.getByText('وظیفه تغییر کرده است').waitFor();
      await withdraw.click();
      await sheet.waitFor({state:'detached'});
      assert.deepEqual(state.requests,[['withdraw',7,4],['withdraw',7,4]]);
      assert.equal(dialogs.length,2);
      // Nothing is waiting any more, so the button is gone.
      await page.getByRole('button',{name:'بررسی وظیفه'}).click();
      await sheet.waitFor();
      assert.equal(await withdraw.count(),0);
      assert.deepEqual(errors,[]);
    });
