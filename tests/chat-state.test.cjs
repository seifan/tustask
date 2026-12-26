const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),crypto=require('node:crypto').webcrypto;
// A small stand-in for the DOM: enough to build the surface and follow its state without a browser.
class El{
 constructor(tag){Object.assign(this,{tagName:tag,children:[],dataset:{},attrs:{},style:{},textContent:'',value:'',scrollTop:0,scrollHeight:0,clientHeight:0,hidden:false});}
 append(...nodes){for(const node of nodes){if(typeof node==='string')continue;node.remove();node.parent=this;this.children.push(node);}}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}
 replaceChildren(...nodes){for(const x of [...this.children])x.parent=null;this.children=[];this.append(...nodes);}
 setAttribute(k,v){this.attrs[k]=v;}
 addEventListener(){} focus(){} setSelectionRange(){} querySelector(){return null;} getBoundingClientRect(){return {left:0,top:0,right:0,bottom:0,width:0,height:0};}
 contains(node){return node===this||this.children.some(n=>n.contains(node));}
 showModal(){this.open=true;} close(){this.open=false;this.onclose?.();}
 find(cls){return [this,...this.children.flatMap(n=>n.find(cls))].filter(x=>x.className?.split(' ').includes(cls));}
}
const settle=async()=>{for(let i=0;i<30;i++)await new Promise(r=>setImmediate(r));};
function setup(api=async()=>({ok:true,j:{rooms:[],user_id:77}})){
 const app=new El('main'),panel=new El('main');app.append(panel);
 const document={hidden:false,activeElement:null,createElement:t=>new El(t),addEventListener(){},querySelector:()=>null};
 const window={setInterval(){},setTimeout(){return 1;},clearTimeout(){},addEventListener(){},crypto,navigator:{},innerWidth:1000,innerHeight:800};
 const scope=vm.createContext({window,document,crypto,Date,Map,Set,Math,Number,String,JSON,URL});
 for(const name of ['core','files','demo','ui'])vm.runInContext(fs.readFileSync(require.resolve('../assets/js/chat-'+name+'.js'),'utf8').replace("typeof globalThis!=='undefined'?globalThis:this","window"),scope);
 const state={desktop:true,preview:true,signedIn:false,immersive:false};let chat;
 chat=window.TusTaskChat.mount({app,panel,icon:()=>new El('svg'),desktop:()=>state.desktop,preview:()=>state.preview,signedIn:()=>state.signedIn,api,immersive:on=>{state.immersive=on;},openPage:()=>chat.route(true),badge:n=>{state.badge=n;}});
 return {app,panel,state,chat,one:cls=>app.find(cls)[0],all:cls=>app.find(cls)};
}
test('shared demo surface, send, filters and account-change isolation',async()=>{
 const {app,panel,state,chat,one,all}=setup();await settle();
 const launcher=one('tt-chat-launch'),floating=one('tt-chat-float');
 launcher.onclick();await settle();
 assert.equal(floating.hidden,false);assert.equal(all('tt-chat-room').length,3);
 const input=one('tt-chat-input');input.value='ارسال آزمایشی';
 await one('tt-chat-compose').onsubmit({preventDefault(){}});await settle();
 assert.ok(all('tt-chat-body').some(x=>x.textContent==='ارسال آزمایشی'));assert.equal(input.value,'');
 chat.route(true);await settle();assert.equal(panel.find('tt-chat').length,1);assert.equal(launcher.hidden,true);
 chat.route(false);assert.equal(floating.find('tt-chat').length,1);assert.equal(launcher.hidden,false);
 launcher.onclick();await settle();assert.equal(floating.hidden,false);
 input.value='پیش‌نویس محرمانه';
 state.preview=false;state.signedIn=true;chat.session();await settle();
 assert.equal(floating.hidden,true);assert.equal(all('tt-chat-body').length,0);assert.equal(all('tt-chat-room').length,0);assert.equal(input.value,'');
 state.desktop=false;chat.route(false);assert.equal(launcher.hidden,true);
});
test('phones open the list first and hide the app bars only inside a conversation',async()=>{
 const {state,chat,one,all}=setup();state.desktop=false;chat.route(true);await settle();
 assert.equal(one('tt-chat').dataset.view,'list');assert.equal(all('tt-chat-body').length,0);assert.equal(state.immersive,false);
 all('tt-chat-room')[0].onclick();await settle();
 assert.equal(one('tt-chat').dataset.view,'room');assert.equal(state.immersive,true);assert.ok(all('tt-chat-body').length);
 one('tt-chat-back').onclick();await settle();assert.equal(one('tt-chat').dataset.view,'list');assert.equal(state.immersive,false);
 all('tt-chat-room')[0].onclick();await settle();chat.route(false);assert.equal(state.immersive,false);
});
test('a viewer sees no composer, and a lost answer is retried with the same key',async()=>{
 const sent=[];let write=false,lose=true;
 const right=()=>({write,attach:write,moderate:false,pin:false});
 const {state,chat,one,all}=setup(async(action,data)=>{
  if(action==='chat_rooms')return {ok:true,j:{user_id:1,rooms:[{key:'team:1',kind:'team',title:'تیم',last:null,unread:0,mentions:0,muted:false,read_id:0,...right()}]}};
  if(action==='chat_messages')return {ok:true,j:{messages:[],more:false,newer:false,rev:0,rights:right()}};
  if(action==='chat_sync')return {ok:true,j:{messages:[],rev:0,rights:right(),people:[],typing:[],pins:[]}};
  if(action==='chat_send'){sent.push(data.client_id);if(lose){lose=false;throw Error('network');}return {ok:true,j:{id:1}};}
  return {ok:true,j:{}};
 });
 state.preview=false;state.signedIn=true;chat.session();chat.route(true);await settle();
 assert.equal(one('tt-chat-compose').hidden,true);assert.equal(one('tt-chat-readonly').hidden,false);
 write=true;await chat.refresh();await settle();assert.equal(one('tt-chat-compose').hidden,false);
 const input=one('tt-chat-input'),submit=()=>one('tt-chat-compose').onsubmit({preventDefault(){}});
 input.value='سلام';await submit();assert.equal(input.value,'سلام');assert.ok(one('tt-chat-notice').textContent);
 await submit();assert.equal(input.value,'');assert.equal(sent.length,2);assert.equal(sent[0],sent[1]);
});
test('opening a mention waits for fresh rooms, and text typed during a switch survives',async()=>{
 let known=false,release;const gate=new Promise(r=>{release=r;}),right={write:true,attach:true,moderate:false,pin:false},base={kind:'team',last:null,unread:0,mentions:0,muted:false,read_id:0,...right};
 const m=id=>({id,sender_id:2,sender:'x',avatar:null,body:'پیام '+id,at:1,reply:null,forwarded:false,edited:false,deleted:false,pinned:false,files:[],reactions:[],mentions:[],rev:id}),asked=[];
 const {state,chat,one,all}=setup(async(action,data)=>{
  if(action==='chat_rooms'){const now=known;await new Promise(r=>setImmediate(r));return {ok:true,j:{user_id:1,rooms:[{key:'team:1',title:'یک',...base},...(now?[{key:'team:2',title:'دو',...base}]:[])]}};}
  if(action==='chat_messages'){asked.push([data.room,data.around]);return {ok:true,j:{messages:[m(data.around||90)],more:true,newer:Boolean(data.around),rev:0,rights:right}};}
  if(action==='chat_sync')return {ok:true,j:{messages:[],rev:0,rights:right,people:[],typing:[],pins:[]}};
  if(action==='chat_send'){await gate;return {ok:true,j:{id:1}};}
  return {ok:true,j:{}};
 });
 state.preview=false;state.signedIn=true;chat.session();known=true;await chat.open('team:2',7);await settle();
 assert.deepEqual(asked.at(-1),['team:2',7]);assert.equal(all('tt-chat-body')[0].textContent,'پیام 7');
 const input=one('tt-chat-input');input.value='اول';const sending=one('tt-chat-compose').onsubmit({preventDefault(){}});await settle();
 input.value='دوم';all('tt-chat-room').find(b=>b.title==='یک').onclick();await settle();release();await sending;await settle();
 all('tt-chat-room').find(b=>b.title==='دو').onclick();await settle();assert.equal(input.value,'دوم');
});
