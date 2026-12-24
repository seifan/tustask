/* One account-scoped chat surface, moved between the desktop workspace and floating panel. */
(function(root){
'use strict';
root.TusTaskChat={mount(ctx){
 const d=document, E=(tag,cls='',text)=>{const n=d.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const fa=n=>String(n).replace(/\d/g,x=>'۰۱۲۳۴۵۶۷۸۹'[+x]);
 const labels={direct:'خصوصی',team:'تیم',project:'پروژه'};
 const button=(label,fn,cls='',icon)=>{const b=E('button',cls);b.type='button';b.title=label;b.setAttribute('aria-label',label);if(icon)b.append(ctx.icon(icon));else b.textContent=label;b.onclick=fn;return b;};
 const launcher=button('باز کردن چت',()=>toggle(!opened),'tt-chat-launch','chat');
 const badge=E('span','tt-chat-badge');badge.hidden=true;launcher.append(badge);
 const floating=E('section','tt-chat-float');floating.hidden=true;floating.setAttribute('aria-label','چت شناور');
 const surface=E('section','tt-chat'),bar=E('header','tt-chat-bar'),title=E('strong','','پیام‌ها');
 bar.append(ctx.icon('chat'),title);
 const status=E('small','tt-chat-status');bar.append(status);
 const expand=button('باز کردن صفحه پیام‌ها',()=>ctx.openPage(),'tt-chat-icon','expand');
 const close=button('بستن چت',()=>toggle(false),'tt-chat-icon','close');bar.append(expand,close);
 const layout=E('div','tt-chat-layout'),sidebar=E('aside','tt-chat-list'),search=E('input','tt-chat-search');
 search.type='search';search.placeholder='جست‌وجوی مکالمه';search.setAttribute('aria-label','جست‌وجوی مکالمه');
 const tabs=E('div','tt-chat-tabs'),list=E('div','tt-chat-rooms');
 sidebar.append(search,tabs,list);
 const conversation=E('section','tt-chat-conversation'),head=E('header','tt-chat-head'),history=E('div','tt-chat-history');
 history.setAttribute('role','log');history.setAttribute('aria-label','پیام‌های مکالمه');
 const older=button('پیام‌های قدیمی‌تر',loadOlder,'tt-chat-older');older.hidden=true;
 const form=E('form','tt-chat-compose'),input=E('textarea','tt-chat-input');input.placeholder='پیام خود را بنویسید…';input.setAttribute('aria-label','متن پیام');input.maxLength=4000;input.rows=2;
 const send=button('ارسال پیام',()=>{},'tt-chat-send','send');send.type='submit';form.append(input,send);
 const notice=E('p','tt-chat-notice');notice.setAttribute('role','status');
 conversation.append(head,older,history,notice,form);layout.append(sidebar,conversation);surface.append(bar,layout);floating.append(surface);ctx.app.append(floating,launcher);
 let full=false,opened=false,rooms=[],messages=[],chosen='',filter='all',user=0,more=false,busy=false,queued=false,sending=false,generation=0,pending=null,drafts=new Map(),mode='';
 let demoMessages={},lastRoomSignature='',lastHistorySignature='';
 function visible(){return ctx.desktop()&&!ctx.app.hidden&&(full||opened);}
 function active(){return ctx.desktop()&&!ctx.app.hidden;}
 const sample=[{key:'direct:1:2',kind:'direct',title:'سارا احمدی',unread:2},{key:'team:1',kind:'team',title:'تیم توسعه',unread:0},{key:'project:1',kind:'project',title:'طراحی سایت',unread:0}];
 function demo(){
  const time=new Date().toISOString();
  demoMessages={'direct:1:2':[{id:1,sender_id:2,sender:'سارا احمدی',body:'سلام، نسخه جدید داشبورد آماده بررسی است.',created_at:time},{id:2,sender_id:2,sender:'سارا احمدی',body:'اگر فرصت داشتی نظرت را درباره طراحی بگو.',created_at:time}],
  'team:1':[{id:3,sender_id:2,sender:'سارا احمدی',body:'جلسه بررسی وظایف هفته را هماهنگ کنیم.',created_at:time}], 'project:1':[]};
 }
 async function request(action,data={}){
  const g=generation;
  if(mode==='demo'){
   const key=data.room;
   if(action==='rooms')return {user_id:1,rooms:sample.map(r=>({...r,last:demoMessages[r.key].at(-1)||null,unread:r.unread}))};
   if(action==='messages'){const a=demoMessages[key].filter(m=>!data.before||m.id<data.before);return {messages:a.slice(-50),more:a.length>50};}
   if(action==='read'){sample.find(r=>r.key===key).unread=0;return {ok:true};}
   if(action==='send'){const a=demoMessages[key];a.push({id:Math.max(0,...Object.values(demoMessages).flat().map(m=>m.id))+1,sender_id:1,sender:'شما',body:data.body,created_at:new Date().toISOString()});return {id:a.at(-1).id};}
  }
  if(mode!=='live')throw Error('برای چت وارد حساب شوید.');
  const result=await ctx.api('chat_'+action,data);
  if(g!==generation)throw Error('نشست تغییر کرده است.');
  if(!result.ok)throw Error(result.status===403?'این مکالمه دیگر در دسترس نیست.':'ارتباط با سرویس پیام‌ها برقرار نشد.');
  return result.j;
 }
 function iconBadge(room){const n=E('span','tt-chat-avatar',room.kind==='direct'?room.title.trim()[0]||'؟':undefined);if(room.kind!=='direct')n.append(ctx.icon(room.kind==='team'?'team':'projects'));return n;}
 function drawTabs(){tabs.replaceChildren();for(const [k,v] of [['all','همه'],['direct','خصوصی'],['team','تیم'],['project','پروژه']]){
  const b=button(v,()=>{filter=k;drawTabs();drawRooms(true);},'tt-chat-tab');b.setAttribute('aria-pressed',String(filter===k));tabs.append(b);
 }}
 function drawRooms(force=false){
  const signature=JSON.stringify([rooms,chosen,filter,search.value]);
  if(!force&&signature===lastRoomSignature)return;lastRoomSignature=signature;
  const scroll=list.scrollTop;list.replaceChildren();
  const q=search.value.trim().toLocaleLowerCase('fa');
  const matched=rooms.filter(r=>(filter==='all'||r.kind===filter)&&r.title.toLocaleLowerCase('fa').includes(q));
  matched.sort((a,b)=>Number(b.last?.id||0)-Number(a.last?.id||0)||a.title.localeCompare(b.title,'fa'));
  for(const r of matched){
   const b=button(r.title,()=>select(r.key),'tt-chat-room');b.replaceChildren(iconBadge(r));
   const copy=E('span','tt-chat-room-copy');copy.append(E('strong','',r.title),E('small','',r.last?.body||labels[r.kind]+' · شروع گفت‌وگو'));b.append(copy);
   if(r.unread)b.append(E('span','tt-chat-count',fa(Math.min(99,r.unread))));
   b.setAttribute('aria-pressed',String(r.key===chosen));list.append(b);
  }if(!matched.length)list.append(E('p','tt-chat-empty','مکالمه‌ای یافت نشد.'));
  list.scrollTop=scroll;
 }
 function updateBadge(){const n=rooms.reduce((sum,r)=>sum+Number(r.unread||0),0);badge.hidden=!n;badge.textContent=fa(Math.min(n,99))+(n>99?'+':'');ctx.badge(n);}
 function time(v){const s=String(v||'');const date=new Date(s.includes('T')?s:s.replace(' ','T')+'Z');return isNaN(+date)?'':date.toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'});}
 function drawHistory(force=false,prepend=false){
  const room=rooms.find(r=>r.key===chosen);
  const signature=JSON.stringify([room?.key,room?.title,messages,more]);if(!force&&signature===lastHistorySignature)return;lastHistorySignature=signature;
  const top=history.scrollTop,height=history.scrollHeight,near=height-top-history.clientHeight<90;
  head.replaceChildren();if(room){head.append(iconBadge(room));const info=E('div','tt-chat-room-copy');info.append(E('strong','',room.title),E('small','',labels[room.kind]));head.append(info);}else head.append(E('strong','','یک مکالمه را انتخاب کنید'));
  history.replaceChildren();older.hidden=!room||!more;form.hidden=!room;
  if(!room||!messages.length)history.append(E('div','tt-chat-empty tt-chat-center',room?'هنوز پیامی نیست. گفت‌وگو را آغاز کنید.':'از فهرست، هم‌تیمی یا پروژه موردنظر را انتخاب کنید.'));
  for(const m of messages){const own=Number(m.sender_id)===Number(user),bubble=E('article','tt-chat-bubble'+(own?' own':''));
   if(!own)bubble.append(E('strong','tt-chat-sender',m.sender));bubble.append(E('div','tt-chat-body',m.body),E('time','',time(m.created_at)));history.append(bubble);}
  if(prepend)history.scrollTop=top+history.scrollHeight-height;else if(force||near)history.scrollTop=history.scrollHeight;
 }
 async function select(key){
  if(chosen===key)return;
  if(chosen)drafts.set(chosen,input.value);chosen=key;input.value=drafts.get(key)||'';messages=[];more=false;notice.textContent='';drawRooms(true);drawHistory(true);
  await refresh();
 }
 async function loadOlder(){
  if(!chosen||!messages.length||busy)return;const key=chosen,g=generation;busy=true;older.disabled=true;
  try{const r=await request('messages',{room:key,before:Number(messages[0].id)});if(g===generation&&key===chosen){messages=[...r.messages,...messages];more=r.more;drawHistory(true,true);}}catch(e){if(g===generation)notice.textContent=e.message;}finally{if(g===generation){busy=false;older.disabled=false;if(queued){queued=false;void refresh();}}}
 }
 async function refresh(){
  if(!active()||!mode)return;if(busy){queued=true;return;}busy=true;const g=generation;
  try{
   const r=await request('rooms');if(g!==generation)return;user=r.user_id;rooms=r.rooms;
   status.textContent=mode==='demo'?'پیش‌نمایش · پیام آزمایشی':'به‌روز';if(notice.textContent==='ارتباط با سرویس پیام‌ها برقرار نشد.')notice.textContent='';
   if(chosen&&!rooms.some(x=>x.key===chosen)){drafts.delete(chosen);chosen='';messages=[];more=false;input.value='';pending=null;notice.textContent='دسترسی به مکالمه تغییر کرده است.';}
   if(!chosen&&visible()&&rooms.length){chosen=rooms[0].key;input.value=drafts.get(chosen)||'';messages=[];more=false;}
   drawRooms();updateBadge();
   if(visible()&&chosen){
    const key=chosen,result=await request('messages',{room:key});
    if(g!==generation||chosen!==key||!visible())return;
    const previouslyLoaded=messages.length>50;
    messages=previouslyLoaded?[...messages.filter(m=>Number(m.id)<Number(result.messages[0]?.id||0)),...result.messages]:result.messages;
    if(!previouslyLoaded)more=result.more;
    drawHistory();
    const room=rooms.find(x=>x.key===key);
    if(!d.hidden&&room?.unread&&messages.length){await request('read',{room:key,last_id:Number(messages.at(-1).id)});if(g!==generation)return;room.unread=0;drawRooms();updateBadge();}
   }else if(visible())drawHistory();
  }catch(e){if(g===generation){status.textContent='ارتباط برقرار نیست';notice.textContent=e.message;}}
  finally{if(g===generation){busy=false;if(queued){queued=false;void refresh();}}}
 }
 form.onsubmit=async ev=>{
  ev.preventDefault();const body=input.value.trim(),key=chosen,g=generation;if(!body||!key||sending)return;
  sending=true;send.disabled=true;notice.textContent='';
  const client=pending?.key===key&&pending?.body===body?pending.client:crypto.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=crypto.getRandomValues(new Uint8Array(1))[0]&15;return (c==='x'?r:(r&3|8)).toString(16);});
  pending={key,body,client};
  try{await request('send',{room:key,body,client_id:client});if(g!==generation)return;pending=null;if(drafts.get(key)?.trim()===body)drafts.delete(key);if(key===chosen&&input.value.trim()===body)input.value='';await refresh();}
  catch(e){if(g===generation)notice.textContent=e.message+'؛ دوباره تلاش کنید.';}
  finally{if(g===generation){sending=false;send.disabled=false;}}
 };
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();form.requestSubmit();}};
 search.oninput=()=>drawRooms(true);
 function toggle(value){if(full||!active())return;opened=value;floating.hidden=!value;launcher.setAttribute('aria-expanded',String(value));launcher.title=value?'بستن چت':'باز کردن چت';launcher.setAttribute('aria-label',launcher.title);if(value){drawHistory(true);void refresh();}else launcher.focus();}
 function route(isChat){
  const keepOpen=opened&&!full&&!isChat&&active();full=isChat;opened=keepOpen;floating.hidden=!keepOpen;launcher.hidden=full||!active();launcher.setAttribute('aria-expanded',String(keepOpen));launcher.title=keepOpen?'بستن چت':'باز کردن چت';launcher.setAttribute('aria-label',launcher.title);
  if(full){ctx.panel.append(surface);surface.dataset.full='true';drawHistory(true);void refresh();}
  else{floating.append(surface);surface.dataset.full='false';}
 }
 function session(){
  generation++;opened=false;full=false;busy=false;queued=false;sending=false;send.disabled=false;rooms=[];messages=[];chosen='';drafts.clear();pending=null;filter='all';input.value='';search.value='';notice.textContent='';status.textContent='';user=0;more=false;lastRoomSignature='';lastHistorySignature='';
  mode=ctx.preview()?'demo':ctx.signedIn()?'live':'';demo();sample[0].unread=2;drawTabs();drawRooms(true);drawHistory(true);updateBadge();route(false);void refresh();
 }
 d.addEventListener('keydown',e=>{if(e.key==='Escape'&&opened&&!full&&!d.querySelector('.ov:not([hidden])'))toggle(false);});
 root.setInterval(()=>{if(!d.hidden)void refresh();},10000);
 drawTabs();session();
 return {route,session,refresh};
}};
})(window);
