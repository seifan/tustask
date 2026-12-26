/* Chat rules without DOM access: merging, layout, receipts, text parsing and file checks. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else root.TusTaskChatCore=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const GROUP_SECONDS=300,MAX_BYTES=10485760,MAX_FILES=5;
const IMAGES=['jpg','jpeg','png','gif','webp'];
const TYPES=[...IMAGES,'pdf','doc','docx','xls','xlsx','ppt','pptx','txt','csv','zip'];
const REACTIONS=['👍','❤️','😂','😮','😢','🙏','🎉','🔥','👏','✅','👀','👎'];
const EMOJI=[['چهره‌ها','😀 😁 😂 🤣 😊 😇 🙂 😉 😍 🥰 😘 😎 🤓 🤔 🤨 😐 🙄 😏 😮 😴 😌 😜 😢 😭 😡 🤯 😱 🥳 🤝 🙈'],
 ['دست‌ها','👍 👎 👌 ✌️ 🤞 👏 🙌 🙏 💪 👋 ✋ 👉 👈 👆 👇 ✍️'],
 ['کار','✅ ❌ ❗ ❓ ⚠️ 🔥 ⭐ 🎯 🚀 💡 📌 📎 📅 ⏰ 📊 📈 📝 💼 💻 🔒 🔔 🎉 🏆 ☕'],
 ['نمادها','❤️ 🧡 💛 💚 💙 💜 🤍 💔 💯 ✨ 🌹 🌸 ☀️ 🌙']].map(([name,list])=>[name,list.split(' ')]);
const digits=n=>String(n).replace(/\d/g,x=>'۰۱۲۳۴۵۶۷۸۹'[+x]);
const date=at=>new Date(Number(at)*1000);
const dayKey=at=>{const d=date(at);return d.getFullYear()+'-'+d.getMonth()+'-'+d.getDate();};
const time=at=>date(at).toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'});
const fullDate=at=>date(at).toLocaleDateString('fa-IR-u-ca-persian',{weekday:'long',year:'numeric',month:'long',day:'numeric'})+'، '+time(at);
function dayLabel(at,now=Date.now()/1000){
 if(dayKey(at)===dayKey(now))return 'امروز';
 const yesterday=date(now);yesterday.setDate(yesterday.getDate()-1);
 if(dayKey(at)===dayKey(yesterday/1000))return 'دیروز';
 const same=date(at).toLocaleDateString('en-US-u-ca-persian',{year:'numeric'})===date(now).toLocaleDateString('en-US-u-ca-persian',{year:'numeric'});
 return date(at).toLocaleDateString('fa-IR-u-ca-persian',{weekday:'long',day:'numeric',month:'long',...(same?{}:{year:'numeric'})});
}
const listTime=(at,now=Date.now()/1000)=>dayKey(at)===dayKey(now)?time(at):date(at).toLocaleDateString('fa-IR-u-ca-persian',{day:'numeric',month:'short'});

// Applies changed messages to the loaded window. Older messages outside it are ignored, and so are
// new ones while the window does not reach the end of the conversation.
function merge(list,changes,atEnd=true){
 const byId=new Map(list.map(m=>[m.id,m])),last=list.length?list[list.length-1].id:0;let added=[];
 for(const m of changes){
  if(byId.has(m.id)){if(m.rev>=byId.get(m.id).rev)byId.set(m.id,m);}
  else if(atEnd&&m.id>last){byId.set(m.id,m);added.push(m);}
 }
 // Quotes follow the message they point to.
 const messages=[...byId.values()].sort((a,b)=>a.id-b.id).map(m=>{
  const source=m.reply&&byId.get(m.reply.id);
  return source&&(source.body.slice(0,160)!==m.reply.body||source.deleted!==m.reply.deleted)?{...m,reply:{...m.reply,body:source.body.slice(0,160),deleted:source.deleted,file:source.files?.[0]?.name||null}}:m;
 });
 return {messages,added:added.sort((a,b)=>a.id-b.id)};
}
// Rows to draw: day separators, the unread line, and messages marked as first/last of their group.
function layout(messages,user,unreadAfter=null){
 const rows=[];let line=false;
 const joined=(a,b)=>Boolean(a&&b&&a.sender_id===b.sender_id&&dayKey(a.at)===dayKey(b.at)&&b.at-a.at<GROUP_SECONDS);
 messages.forEach((m,i)=>{
  const prev=messages[i-1],next=messages[i+1];let split=false;
  if(!prev||dayKey(prev.at)!==dayKey(m.at))rows.push({type:'day',key:'day-'+dayKey(m.at),at:m.at});
  if(!line&&unreadAfter!==null&&m.id>unreadAfter&&m.sender_id!==user&&!m.deleted){line=split=true;rows.push({type:'unread',key:'unread'});}
  rows.push({type:'message',key:'m-'+m.id,message:m,first:split||!joined(prev,m),last:!joined(m,next)});
 });
 return rows;
}
function receipt(message,people,user){
 const others=people.filter(p=>p.id!==user);
 if(!others.length)return 'sent';
 if(others.every(p=>p.read>=message.id))return 'read';
 return others.every(p=>p.delivered>=message.id)?'delivered':'sent';
}
function safeLink(value){try{const u=new URL(value);return u.protocol==='http:'||u.protocol==='https:'?u.href:null;}catch{return null;}}
function tokens(body,mentions=[]){
 const names=mentions.map(m=>m.name).filter(Boolean).sort((a,b)=>b.length-a.length).map(n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
 const pattern=new RegExp('https?://[^\\s<>"«»]+'+(names.length?'|(?<![\\p{L}\\p{N}_@.])@(?:'+names.join('|')+')(?![\\p{L}\\p{N}_])':''),'giu');
 const out=[];let at=0;const text=v=>{if(v)out.push({type:'text',value:v});};
 for(const hit of body.matchAll(pattern)){
  let value=hit[0];
  if(value[0]!=='@'){value=value.replace(/[.,;:!?؟،؛'*]+$/,'');while(/[)\]}]$/.test(value)&&!/[([{]/.test(value))value=value.slice(0,-1);}
  const href=value[0]==='@'?null:safeLink(value);
  if(value[0]!=='@'&&!href)continue;
  text(body.slice(at,hit.index));out.push(href?{type:'link',value,href}:{type:'mention',value});at=hit.index+value.length;
 }
 text(body.slice(at));return out;
}
const links=body=>tokens(body).filter(t=>t.type==='link');
const extension=name=>/\.([a-z0-9]+)$/i.exec(String(name))?.[1].toLowerCase()||'';
const isImage=name=>IMAGES.includes(extension(name));
function checkFile(file){
 if(!TYPES.includes(extension(file.name)))return 'نوع این فایل پشتیبانی نمی‌شود.';
 if(!file.size)return 'فایل خالی است.';
 return file.size>MAX_BYTES?'حجم هر فایل حداکثر ۱۰ مگابایت است.':'';
}
const size=n=>n<1024?digits(n)+' بایت':n<1048576?digits(Math.round(n/1024))+' کیلوبایت':digits((n/1048576).toFixed(1)).replace('.','٫')+' مگابایت';
function mentionQuery(text,caret){
 const hit=/(^|[\s(،])@([a-z0-9_]{0,32})$/i.exec(text.slice(0,caret));
 return hit?{start:caret-hit[2].length-1,query:hit[2].toLowerCase()}:null;
}
const preview=m=>!m?'':m.deleted?'پیام حذف شد':m.body||(m.file||m.files?.[0]?.name?'📎 '+(m.file||m.files[0].name):'');
return {MAX_BYTES,MAX_FILES,TYPES,IMAGES,REACTIONS,EMOJI,digits,time,fullDate,dayLabel,listTime,merge,layout,receipt,tokens,links,isImage,checkFile,size,mentionQuery,preview};
});
