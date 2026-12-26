// Local, read-only Windows UI preview. No application database is accessed.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve, extname} from 'node:path';

const root = resolve(import.meta.dirname, '..');
const port = 18775;
const dateAt=offset=>new Date(Date.now()+offset*86400000).toISOString().slice(0,10);
const project = {id:1,title:'سامانه راهنمای خدمات',kind:'project',role:'admin',priority:'normal',category:'طراحی',due_at:dateAt(30),progress:48};
const team = {id:2,title:'تیم طراحی سایت',kind:'team',role:'viewer',team_icon:'people'};
const task = {id:10,title:'بررسی نیازهای جست‌وجوی خدمات',status:'todo',priority:'normal',due_at:'2030-01-01 23:59:59'};
const member = {user_id:1,username:'مدیر آزمایشی',role:'admin',active:1};
const phases=[
  {id:21,title:'تحلیل نیازمندی‌ها',start_on:dateAt(-16),end_on:dateAt(-7),progress:100},
  {id:22,title:'طراحی رابط کاربری',start_on:dateAt(-6),end_on:dateAt(8),progress:45},
  {id:23,title:'توسعه و آزمون',start_on:dateAt(9),end_on:dateAt(27),progress:0}
];
const scheduledTasks=[
  {...task,id:10,phase_id:21,parent_id:null,effective_start:dateAt(-16),effective_end:dateAt(-8),effective_status:'done',effective_progress:100},
  {...task,id:11,title:'طراحی صفحات اصلی',phase_id:22,parent_id:null,effective_start:dateAt(-6),effective_end:dateAt(7),effective_status:'doing',effective_progress:45},
  {...task,id:12,title:'بازبینی فرم‌ها',phase_id:22,parent_id:11,effective_start:dateAt(0),effective_end:dateAt(5),effective_status:'todo',effective_progress:0},
  {...task,id:13,title:'آزمون نهایی',phase_id:23,parent_id:null,effective_start:dateAt(12),effective_end:dateAt(25),effective_status:'todo',effective_progress:0}
];
const fixtures = {
  load:{rev:0,data:[]}, v2_projects:{projects:[project,team]},
  v2_my_tasks:{tasks:[]}, v2_notifications:{notifications:[]},
  v2_tasks:{tasks:[task],dependencies:[],assignments:[],pending_assignments:[],declined_assignments:[]},
  v2_members:{members:[member]}, v2_project_access:{permissions:1023,archived:false},
  v2_project_invitations:{invitations:[]},
  project_structure_get:{project:{...project,owner_id:1,progress:0,schedule_revision:0},
    phases,tasks:scheduledTasks,
    milestones:[],dependencies:[],assignments:[{task_id:11,user_id:1}],phase_assignments:[],assignment_members:[member]},
  v2_team_detail:{team:{team_id:2,title:team.title,manager_id:1,archived:0},
    members:[{...member,role_name:'Team Manager'}],projects:[{...project,total:1,completed:0,archived:0}],
    roles:[],activity:[],permissions:0,current_user_id:1},
  focus_list:{sessions:[]}
};
let previewPreferences=null, preferenceRevision=0;
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.json':'application/json','.svg':'image/svg+xml',
  '.png':'image/png','.woff':'font/woff'};
const server = createServer(async (req,res) => {
  const requestUrl=new URL(req.url,'http://127.0.0.1');
  const path=requestUrl.pathname;
  const loginPreview=path==='/login-preview' || (path==='/glass.html' && requestUrl.searchParams.get('loginPreview')==='1');
  if (path === '/api.php' && req.method === 'POST') {
    try {
      let body = '';
      for await (const part of req) { body += part; if (body.length > 65536) throw Error(); }
      const payload=JSON.parse(body);
      const {action}=payload;
      if(action==='preferences_get' || action==='preferences_save'){
        if(action==='preferences_save'){
          if(payload.revision!==preferenceRevision){
            res.writeHead(409,{'Content-Type':'application/json'}).end(JSON.stringify({error:'conflict'}));return;
          }
          previewPreferences=payload.preferences;preferenceRevision++;
        }
        res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({
          preferences:previewPreferences,revision:preferenceRevision
        }));return;
      }
      if (!Object.hasOwn(fixtures,action)) { res.writeHead(403).end('{}'); return; }
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(fixtures[action]));
    } catch { res.writeHead(400).end('{}'); }
    return;
  }
  const file = loginPreview || path === '/preview' ? 'glass.html' : path === '/' ? 'index.html' : path.slice(1);
  const allowed = /^(?:index\.html|classic\.html|glass\.html|manifest\.json|(?:assets|classic-assets|glass-assets|icons)\/[a-zA-Z0-9_./-]+)$/;
  if (file.includes('..')) { res.writeHead(404).end(); return; }
  if (req.method !== 'GET' || !allowed.test(file)) { res.writeHead(404).end(); return; }
  try {
    let data = await readFile(resolve(root,file));
    if (file === 'index.html' || file === 'classic.html' || file === 'glass.html') {
      data = data.toString('utf8');
      if(path==='/preview') data=data.replace('<script src="assets/js/app-template.js"></script>',
        '<script>localStorage.setItem("tustask-app-template","glass");history.replaceState(null,"","glass.html");</script><script src="assets/js/app-template.js"></script>');
      if(loginPreview) data=data.replace('<script src="assets/js/app-template.js"></script>',
        '<script>localStorage.setItem("tustask-app-template","glass");history.replaceState(null,"","glass.html?loginPreview=1");</script><script src="assets/js/app-template.js"></script>');
      data = data.replace('</head>',`<script>
        if ('serviceWorker' in navigator) navigator.serviceWorker.register=()=>Promise.resolve();
      </script></head>`).replace('</body>',`<script>
        document.addEventListener('DOMContentLoaded',()=>${loginPreview ? `{
          show(false);
          const auth=document.querySelector('#auth');
          for(const event of ['submit','click','keydown']) auth.addEventListener(event,e=>{
            if(event==='submit' || (event==='click' && e.target.closest('button:not(#pwToggle),a')) ||
              (event==='keydown' && e.key==='Enter')) {e.preventDefault();e.stopImmediatePropagation();}
          },true);
        }` : "completeLogin('windows-preview','preview@local.test')"});
      </script></body>`);
    }
    res.writeHead(200,{'Content-Type':mime[extname(file)] || 'application/octet-stream','Cache-Control':'no-store'}).end(data);
  } catch { res.writeHead(404).end(); }
});
server.listen(port,'127.0.0.1',()=>console.log(`Windows preview http://127.0.0.1:${port}/`));
