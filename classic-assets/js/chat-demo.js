/* In-memory chat for preview mode. It answers the same actions as lib/api/chat-api.php and sends nothing. */
(function(root){
'use strict';
root.TusTaskChatDemo={create(){
 const me=1,now=Math.floor(Date.now()/1000),rights={write:true,attach:true,moderate:true,pin:true};
 const names={1:'شما',2:'سارا احمدی',3:'رضا کریمی'};
 let nextId=1,nextFile=1,rev=0;
 const files=new Map(),rooms=[
  {key:'direct:1:2',kind:'direct',title:'سارا احمدی',peer:2,people:[1,2],read:1,...rights,moderate:false},
  {key:'team:1',kind:'team',title:'تیم توسعه',people:[1,2,3],read:99,...rights},
  {key:'project:1',kind:'project',title:'طراحی سایت',people:[1,3],read:0,...rights}
 ];
 const store=new Map(rooms.map(r=>[r.key,[]]));
 function add(key,sender,body,at=Math.floor(Date.now()/1000),extra={}){
  const m={id:nextId++,sender_id:sender,sender:names[sender],avatar:null,body,at,reply:null,forwarded:false,edited:false,deleted:false,pinned:false,files:[],reactions:[],mentions:[],rev:++rev,...extra};
  store.get(key).push(m);return m;
 }
 add('direct:1:2',2,'سلام، گزارش دیروز را دیدی؟',now-90000);
 add('direct:1:2',2,'سلام، نسخه جدید داشبورد آماده بررسی است.',now-240);
 add('direct:1:2',2,'اگر فرصت داشتی نظرت را درباره طراحی بگو.',now-180);
 add('team:1',2,'جلسه بررسی وظایف هفته را هماهنگ کنیم.',now-7200,{pinned:true,reactions:[{emoji:'👍',count:2,mine:false}]});
 add('team:1',3,'ساعت ۱۰ برای من مناسب است.',now-7000);
 const fail=(status,code)=>{throw Object.assign(Error(code),{status,code});};
 const brief=m=>m&&{id:m.id,sender_id:m.sender_id,sender:m.sender,body:m.body.slice(0,160),deleted:m.deleted,file:m.files[0]?.name||null,at:m.at};
 const copy=v=>JSON.parse(JSON.stringify(v));
 const actions={
  rooms:()=>({user_id:me,rooms:rooms.map(({people,read,...r})=>{const list=store.get(r.key);
   return {...r,avatar:null,last:brief(list.at(-1))||null,unread:list.filter(m=>m.sender_id!==me&&!m.deleted&&m.id>read).length,mentions:0,muted:Boolean(r.muted),read_id:read};})}),
  messages:({before,after,around},room,list)=>{
   let from=Math.max(0,list.length-50),to=list.length;
   if(before){to=list.findIndex(m=>m.id>=before);if(to<0)to=list.length;from=Math.max(0,to-50);}
   if(after){from=list.findIndex(m=>m.id>after);if(from<0)from=list.length;to=Math.min(list.length,from+50);}
   if(around){const i=Math.max(0,list.findIndex(m=>m.id===around));from=Math.max(0,i-24);to=Math.min(list.length,i+26);}
   return {messages:list.slice(from,to),more:from>0,newer:to<list.length,rev,rights:room};
  },
  sync:(data,room,list)=>({messages:list.filter(m=>m.rev>data.rev),rev,rights:room,typing:[],pins:list.filter(m=>m.pinned).map(brief).reverse(),
   people:room.people.map(id=>({id,name:names[id],username:id===me?null:'user'+id,avatar:null,read:id===me?room.read:0,delivered:list.at(-1)?.id||0}))}),
  read:(data,room)=>{room.read=Math.max(room.read,data.last_id);return {ok:true};},
  send:(data,room,list)=>({id:add(room.key,me,data.body,undefined,{reply:brief(list.find(m=>m.id===data.reply_to))||null,files:(data.files||[]).map(id=>files.get(id).info),
   mentions:room.people.filter(id=>data.body.includes('@user'+id)).map(id=>({id,name:'user'+id}))}).id}),
  edit:(data,room,list,m)=>{m.body=data.body;m.edited=true;},
  delete:(data,room,list,m)=>{Object.assign(m,{body:'',deleted:true,pinned:false,files:[],reactions:[]});},
  react:(data,room,list,m)=>{
   let r=m.reactions.find(x=>x.emoji===data.emoji);if(!r)m.reactions.push(r={emoji:data.emoji,count:0,mine:false});
   if(r.mine!==data.on){r.mine=data.on;r.count+=data.on?1:-1;}m.reactions=m.reactions.filter(x=>x.count);
  },
  pin:(data,room,list,m)=>{m.pinned=data.on;},
  mute:(data,room)=>{room.muted=data.muted;return {ok:true};},
  typing:()=>({ok:true}),
  forward:(data,room,list,m)=>{for(const t of data.targets)add(t.room,me,m.body,undefined,{forwarded:true,files:m.files});return {ids:{}};},
  search:({query},room,list)=>({messages:list.filter(m=>m.body.includes(query)).map(brief).reverse(),more:false}),
  media:({type},room,list)=>({messages:list.filter(m=>type==='link'?/https?:\/\//i.test(m.body):m.files.some(f=>f.kind===type)).reverse(),more:false}),
  avatars:()=>({avatars:{}}),
  thumbs:({file_ids})=>({thumbs:Object.fromEntries(file_ids.filter(id=>files.get(id)?.thumb).map(id=>[id,files.get(id).thumb]))}),
  upload_start:data=>{const id=nextFile++;files.set(id,{chunks:[],info:{id,name:data.name,size:data.size,mime:'',kind:'file',width:0,height:0,thumb:false}});return {file_id:id,chunk:524288,next:0,ready:false};},
  upload_chunk:data=>{files.get(data.file_id).chunks[data.seq]=data.data;return {next:data.seq+1};},
  upload_finish:data=>{const f=files.get(data.file_id),image=root.TusTaskChatCore.isImage(f.info.name);
   const type=f.info.name.split('.').pop().toLowerCase();
   f.thumb=data.thumb;Object.assign(f.info,{kind:image?'image':'file',thumb:Boolean(data.thumb),mime:image?'image/'+(type==='jpg'?'jpeg':type):''});return {file_id:data.file_id,kind:f.info.kind};},
  upload_cancel:data=>{files.delete(data.file_id);return {ok:true};},
  file:({file_id,seq})=>{const f=files.get(file_id);return {name:f.info.name,mime:f.info.mime,size:f.info.size,chunks:f.chunks.length,data:f.chunks[seq]};}
 };
 const global=['rooms','avatars','upload_chunk','upload_finish','upload_cancel'],changes=['edit','delete','react','pin'];
 return {async request(action,data={}){
  const room=rooms.find(r=>r.key===data.room),list=room&&store.get(room.key);
  if(!actions[action])fail(400,'bad_request');if(!room&&!global.includes(action))fail(403,'forbidden');
  const message=list?.find(m=>m.id===data.message_id);
  if([...changes,'forward'].includes(action)&&(!message||message.deleted))fail(404,'not_found');
  const result=actions[action](data,room,list,message);
  if(changes.includes(action))message.rev=++rev;
  return copy(result||{ok:true});
 }};
}};
})(window);
