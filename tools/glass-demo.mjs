// Loopback-only preview backed by the isolated, packaged demo database.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const root=resolve(import.meta.dirname,'..');
const api='http://127.0.0.1:18777/api.php';
const readme=await readFile(resolve(root,'demo/README-FA.txt'),'utf8');
const field=label=>readme.split(/\r?\n/).find(line=>line.startsWith(label+':')).split(':').slice(1).join(':').trim();
const username=field('نام کاربری'), password=field('رمز عبور');
let session;
async function getSession(){
  if(session)return session;
  const response=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'login',email:username,password})});
  const result=await response.json();
  if(!response.ok || !result.token)throw Error('Demo login failed');
  return session=result.token;
}
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
 '.js':'text/javascript; charset=utf-8','.json':'application/json','.svg':'image/svg+xml',
 '.png':'image/png','.webp':'image/webp','.woff':'font/woff'};
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  const path=url.pathname;
  try{
    if(path==='/api.php' && req.method==='POST'){
      if(req.headers.origin && req.headers.origin!=='http://127.0.0.1:18775' &&
        req.headers.origin!=='http://localhost:18775'){res.writeHead(403).end();return;}
      if(!req.headers['content-type']?.includes('application/json')){res.writeHead(415).end();return;}
      let body='';for await(const chunk of req){body+=chunk;if(body.length>2097152)throw Error('Request too large');}
      const upstream=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body});
      res.writeHead(upstream.status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(await upstream.text());return;
    }
    const loginPreview=path==='/login-preview' || (path==='/glass.html' && url.searchParams.get('loginPreview')==='1');
    const file=loginPreview || path==='/preview' ? 'glass.html' : path==='/' ? 'index.html' : path.slice(1);
    const allowed=/^(?:index\.html|classic\.html|glass\.html|manifest\.json|(?:assets|classic-assets|glass-assets|icons)\/[a-zA-Z0-9_./-]+)$/;
    if(req.method!=='GET' || file.includes('..') || !allowed.test(file)){res.writeHead(404).end();return;}
    let data=await readFile(resolve(root,file));
    if(file.endsWith('.html')){
      data=data.toString('utf8');
      if(path==='/preview' || loginPreview){
        const target=loginPreview?'glass.html?loginPreview=1':'glass.html';
        data=data.replace('<script src="assets/js/app-template.js"></script>',
          '<script>localStorage.setItem("tustask-app-template","glass");history.replaceState(null,"",'+JSON.stringify(target)+');</script><script src="assets/js/app-template.js"></script>');
      }
      const init=loginPreview ? 'show(false);' :
        'completeLogin('+JSON.stringify(await getSession())+','+JSON.stringify(username)+');';
      data=data.replace('</head>','<script>if ("serviceWorker" in navigator) navigator.serviceWorker.register=()=>Promise.resolve();</script></head>')
        .replace('</body>','<script>document.addEventListener("DOMContentLoaded",()=>{'+init+'});</script></body>');
    }
    res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(data);
  }catch{res.writeHead(503).end('Local demo unavailable');}
});
server.listen(18775,'127.0.0.1',()=>console.log('Database-backed demo: http://127.0.0.1:18775/preview'));
