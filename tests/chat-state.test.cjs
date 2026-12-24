const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),crypto=require('node:crypto').webcrypto;
class El{
 constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attrs={};this.textContent='';this.value='';this.scrollTop=0;this.scrollHeight=0;this.clientHeight=0;}
 append(...nodes){for(const node of nodes){if(node.parent)node.parent.children=node.parent.children.filter(x=>x!==node);node.parent=this;this.children.push(node);}}
 replaceChildren(...nodes){for(const x of this.children)x.parent=null;this.children=[];this.append(...nodes);}
 setAttribute(k,v){this.attrs[k]=v;}
 focus(){}
 find(cls){return [this,...this.children.flatMap(n=>n.find(cls))].filter(x=>x.className?.split(' ').includes(cls));}
}
const settle=async()=>{for(let i=0;i<8;i++)await new Promise(r=>setImmediate(r));};
test('shared demo surface, send, filters and account-change isolation',async()=>{
 const app=new El('main'),panel=new El('main');app.append(panel);
 const document={hidden:false,createElement:t=>new El(t),addEventListener(){},querySelector:()=>null};
 const window={setInterval(){}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../assets/js/chat-ui.js'),'utf8'),{window,document,crypto,Date,Map,Math,Number,String,JSON});
 let desktop=true,preview=true,signedIn=false;
 const chat=window.TusTaskChat.mount({app,panel,icon:()=>new El('svg'),desktop:()=>desktop,preview:()=>preview,signedIn:()=>signedIn,api:async()=>({ok:true,j:{rooms:[],user_id:77}}),openPage:()=>chat.route(true),badge:()=>{}});
 await settle();
 const launcher=app.find('tt-chat-launch')[0],floating=app.find('tt-chat-float')[0];
 launcher.onclick();await settle();
 assert.equal(floating.hidden,false);assert.equal(app.find('tt-chat-room').length,3);
 const input=app.find('tt-chat-input')[0];input.value='ارسال آزمایشی';
 await app.find('tt-chat-compose')[0].onsubmit({preventDefault(){}});await settle();
 assert.ok(app.find('tt-chat-body').some(x=>x.textContent==='ارسال آزمایشی'));
 chat.route(true);await settle();assert.equal(panel.find('tt-chat').length,1);assert.equal(launcher.hidden,true);
 chat.route(false);assert.equal(floating.find('tt-chat').length,1);assert.equal(launcher.hidden,false);
 launcher.onclick();await settle();assert.equal(floating.hidden,false);
 preview=false;signedIn=true;chat.session();await settle();assert.equal(floating.hidden,true);assert.equal(app.find('tt-chat-body').length,0);assert.equal(input.value,'');
 desktop=false;chat.route(false);assert.equal(launcher.hidden,true);
});
