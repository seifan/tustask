const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../sw.js'),'utf8'),scope='https://app.test/';
function worker(network){
 const handlers={},calls=[];
 const caches={match:async url=>({ok:true,from:'cache',url})};
 const self={registration:{scope},addEventListener:(type,fn)=>{handlers[type]=fn;}};
 vm.runInNewContext(source,{self,caches,URL,Set,Promise,Request,fetch:async(req,init)=>{calls.push({url:req.url,init});return network();}});
 return{calls,get(path,mode='no-cors'){let result;handlers.fetch({request:{method:'GET',url:scope+path,mode},respondWith:value=>{result=value;}});return result;}};
}
const files=['assets/css/login.css','assets/js/projects-ui.js'];
test('styles and scripts come fresh from the network when online',async()=>{
 const sw=worker(()=>({ok:true,from:'network'}));
 for(const file of files)assert.equal((await sw.get(file)).from,'network');
 assert.ok(sw.calls.every(call=>call.init.cache==='no-cache'));
});
test('styles and scripts fall back to the cache when offline or on a server error',async()=>{
 for(const network of [()=>{throw new TypeError('offline');},()=>({ok:false,status:500})]){
  const sw=worker(network);for(const file of files)assert.equal((await sw.get(file)).from,'cache');
 }
});
test('images stay cache-first and unlisted files are not intercepted',async()=>{
 const sw=worker(()=>({ok:true,from:'network'}));
 assert.equal((await sw.get('icons/icon-192.png')).from,'cache');assert.equal(sw.calls.length,0);
 assert.equal(sw.get('api.php'),undefined);
});
