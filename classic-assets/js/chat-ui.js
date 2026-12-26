/* One account-scoped chat surface: a full page everywhere, plus a floating window on desktop. */
(function(root){
'use strict';
root.TusTaskChat={mount(ctx){
 const d=document,C=root.TusTaskChatCore,F=root.TusTaskChatFiles,fa=C.digits;
 const E=(tag,cls='',text)=>{const n=d.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const labels={direct:'خصوصی',team:'تیم',project:'پروژه'};
 const button=(label,fn,cls='',icon)=>{const b=E('button',cls);b.type='button';b.title=label;b.setAttribute('aria-label',label);if(icon)b.append(ctx.icon(icon));else b.textContent=label;b.onclick=fn;return b;};
 const tool=(label,icon,fn)=>button(label,fn,'tt-chat-tool',icon);

 /* Surface */
 const launcher=button('باز کردن چت',()=>toggle(!opened),'tt-chat-launch','chat');
 const badge=E('span','tt-chat-badge');badge.hidden=true;launcher.append(badge);
 const floating=E('section','tt-chat-float');floating.hidden=true;floating.setAttribute('aria-label','چت شناور');
 const surface=E('section','tt-chat'),bar=E('header','tt-chat-bar');
 const status=E('small','tt-chat-status');
 bar.append(ctx.icon('chat'),E('strong','','پیام‌ها'),status,
  button('باز کردن صفحه پیام‌ها',()=>ctx.openPage(),'tt-chat-icon','expand'),button('بستن چت',()=>toggle(false),'tt-chat-icon','close'));
 const layout=E('div','tt-chat-layout'),sidebar=E('aside','tt-chat-list'),search=E('input','tt-chat-search');
 search.type='search';search.placeholder='جست‌وجوی مکالمه';search.setAttribute('aria-label','جست‌وجوی مکالمه');
 const tabs=E('div','tt-chat-tabs'),list=E('div','tt-chat-rooms');sidebar.append(search,tabs,list);

 const conversation=E('section','tt-chat-conversation'),head=E('header','tt-chat-head');
 const back=button('بازگشت به فهرست مکالمه‌ها',()=>leaveRoom(),'tt-chat-tool tt-chat-back','back');
 const who=E('span','tt-chat-who'),info=E('div','tt-chat-room-copy'),roomTitle=E('strong'),roomNote=E('small');info.append(roomTitle,roomNote);
 const findButton=tool('جست‌وجو در پیام‌ها','search',()=>openFind()),mediaButton=tool('فایل‌ها، تصاویر و پیوندها','clip',()=>openMedia()),muteButton=tool('بی‌صدا کردن مکالمه','bell',()=>void act(toggleMute));
 head.append(back,who,info,findButton,mediaButton,muteButton);
 const find=E('div','tt-chat-find'),findInput=E('input','tt-chat-search'),findList=E('div','tt-chat-results');find.hidden=true;
 findInput.type='search';findInput.placeholder='جست‌وجو در این مکالمه';findInput.setAttribute('aria-label','جست‌وجو در این مکالمه');findList.setAttribute('role','status');
 const findBar=E('div','tt-chat-find-bar');findBar.append(findInput,tool('بستن جست‌وجو','close',()=>closeFind()));find.append(findBar,findList);
 const pinBar=E('button','tt-chat-pin');pinBar.type='button';pinBar.hidden=true;
 const stage=E('div','tt-chat-stage'),scroller=E('div','tt-chat-history');
 scroller.setAttribute('role','log');scroller.setAttribute('aria-label','پیام‌های مکالمه');scroller.tabIndex=0;
 const older=button('پیام‌های قدیمی‌تر',()=>void loadPage('before'),'tt-chat-older');older.hidden=true;
 const down=button('رفتن به آخرین پیام',()=>void toEnd(),'tt-chat-down','down');down.hidden=true;const downCount=E('span','tt-chat-count');down.append(downCount);
 const dropZone=E('div','tt-chat-drop','فایل را اینجا رها کنید');dropZone.hidden=true;stage.append(scroller,down,dropZone);
 const typingLine=E('p','tt-chat-typing');typingLine.setAttribute('aria-live','polite');
 const notice=E('p','tt-chat-notice');notice.setAttribute('role','status');
 const readonly=E('p','tt-chat-readonly','دسترسی شما در این مکالمه فقط مشاهده است.');readonly.hidden=true;

 const form=E('form','tt-chat-compose'),context=E('div','tt-chat-context'),tray=E('div','tt-chat-tray'),names=E('div','tt-chat-names');
 context.hidden=true;tray.hidden=true;names.hidden=true;names.setAttribute('role','listbox');names.setAttribute('aria-label','اعضای مکالمه');
 const input=E('textarea','tt-chat-input');input.placeholder='پیام خود را بنویسید…';input.setAttribute('aria-label','متن پیام');input.maxLength=4000;input.rows=1;input.dir='auto';
 const send=button('ارسال پیام',()=>{},'tt-chat-send','send');send.type='submit';
 const picker=(images)=>{const f=E('input');f.type='file';f.multiple=true;f.hidden=true;f.accept=(images?C.IMAGES:C.TYPES).map(x=>'.'+x).join(',');f.onchange=()=>{addFiles([...f.files]);f.value='';};return f;};
 const filePicker=picker(false),imagePicker=picker(true);
 const emojiButton=tool('شکلک','smile',()=>openEmoji()),fileButton=tool('پیوست فایل','clip',()=>filePicker.click()),imageButton=tool('ارسال تصویر','image',()=>imagePicker.click()),atButton=tool('نام بردن از عضو','at',()=>insert('@'));
 const tools=E('div','tt-chat-tools'),line=E('div','tt-chat-line');tools.append(emojiButton,fileButton,imageButton,atButton,filePicker,imagePicker);line.append(input,send);
 form.append(names,context,tray,tools,line);
 conversation.append(head,find,pinBar,older,stage,typingLine,notice,readonly,form);
 layout.append(sidebar,conversation);surface.append(bar,layout);floating.append(surface);ctx.app.append(floating,launcher);

 /* State */
 let full=false,opened=false,mode='',demo=null,generation=0,user=0;
 let rooms=[],chosen='',filter='all',lastRooms='',busy=false,queued=false,roomsAt=0,syncAt=0,activeAt=Date.now();
 let messages=[],more=false,newer=false,rev=0,people=[],typing=[],pins=[],unreadAfter=null,readTo=0,fresh=0,flash=0,paging=false,shownPin=0;
 let sending=false,pending=null,reply=null,editing=null,typingAt=0,popover=null,opener=null,pressed=false,avatarRev=0,pushed=false,pinned=true,loadId=0,loading='',waiting=null;
 const drafts=new Map(),nodes=new Map(),avatars=new Map(),thumbs=new Map(),dialogs=new Set();
 const active=()=>Boolean(mode)&&!ctx.app.hidden;
 const showing=()=>active()&&(full||(ctx.desktop()&&opened));
 const reading=()=>showing()&&Boolean(chosen);
 const room=()=>rooms.find(r=>r.key===chosen);
 const uploads=()=>draft().files;
 function draft(key=chosen){if(!drafts.has(key))drafts.set(key,{text:'',reply:null,files:[]});return drafts.get(key);}

 const errors={forbidden:'این مکالمه یا کار در دسترس شما نیست.',not_found:'این پیام دیگر وجود ندارد.',too_big:'حجم هر فایل حداکثر ۱۰ مگابایت است.',
  invalid_type:'نوع یا محتوای این فایل پذیرفته نیست.',invalid_name:'نام فایل پذیرفته نیست.',quota:'سهمیهٔ ارسال فایل امروز شما پر شده است.',invalid_files:'فایل پیوست دیگر در دسترس نیست.',invalid_body:'متن پیام پذیرفته نیست.'};
 const offline='ارتباط با سرویس پیام‌ها برقرار نشد.';
 async function request(action,data={}){
  const g=generation;let result;
  if(mode==='demo'){try{result={ok:true,j:await demo.request(action,data)};}catch(e){result={ok:false,status:e.status||500,j:{error:e.code}};}}
  else if(mode==='live'){try{result=await ctx.api('chat_'+action,data);}catch{throw Error(offline);}}
  else throw Error('برای چت وارد حساب شوید.');
  if(g!==generation)throw Object.assign(Error('نشست تغییر کرده است.'),{stale:true,status:401});
  if(!result.ok)throw Object.assign(Error(errors[result.j?.error]||offline),{status:result.status,code:result.j?.error});
  return result.j;
 }
 // Runs a user action and shows its error next to the composer.
 async function act(run){const g=generation,key=chosen;notice.textContent='';try{await run();}catch(e){if(!e.stale&&g===generation&&key===chosen)notice.textContent=e.message;}}

 /* Pictures and thumbnails load in batches and then redraw the rows that use them. */
 let wanted=new Map(),pictureTimer=0;
 function avatar(id,name,version,cls='tt-chat-avatar'){
  const n=E('span',cls),hit=avatars.get(id);
  if(version!==null&&version!==undefined&&hit?.version===version&&hit.src){const img=E('img');img.src=hit.src;img.alt='';n.append(img);return n;}
  n.textContent=(name||'').trim()[0]||'؟';n.dataset.tone=String(Number(id)%5);
  if(version!==null&&version!==undefined&&hit?.version!==version){wanted.set(id,version);if(!pictureTimer)pictureTimer=root.setTimeout(()=>void loadPictures(),50);}
  return n;
 }
 function roomBadge(r){if(r.kind==='direct')return avatar(r.peer,r.title,r.avatar);const n=E('span','tt-chat-avatar');n.append(ctx.icon(r.kind==='team'?'team':'projects'));return n;}
 async function loadPictures(){
  pictureTimer=0;const batch=[...wanted].slice(0,50),g=generation;wanted=new Map([...wanted].slice(50));if(!batch.length)return;
  for(const [id,version] of batch)avatars.set(id,{version,src:null});
  try{
   const peers=new Set(rooms.filter(r=>r.kind==='direct').map(r=>r.peer)),groups=[[batch.filter(([id])=>peers.has(id)),{}],[batch.filter(([id])=>!peers.has(id)),{room:chosen}]];
   for(const [part,scope] of groups){
    if(!part.length||('room' in scope&&!scope.room))continue;
    const got=(await request('avatars',{user_ids:part.map(([id])=>id),...scope})).avatars;
    for(const [id,version] of part)if(got[id])avatars.set(id,{version,src:'data:image/jpeg;base64,'+got[id]});
   }
   avatarRev++;drawRooms(true);drawHistory();drawHead();
  }catch{if(g===generation)for(const [id] of batch)avatars.delete(id);}
  if(wanted.size&&g===generation&&!pictureTimer)pictureTimer=root.setTimeout(()=>void loadPictures(),50);
 }
 async function loadThumbs(key,items){
  const ids=[...new Set(items.flatMap(m=>m.files).filter(f=>f.thumb&&!thumbs.has(f.id)).map(f=>f.id))];
  for(const id of ids)thumbs.set(id,'');
  for(let i=0;i<ids.length;i+=20)try{
   const got=(await request('thumbs',{room:key,file_ids:ids.slice(i,i+20)})).thumbs;
   for(const id of ids.slice(i,i+20))if(got[id])thumbs.set(id,'data:image/jpeg;base64,'+got[id]);
  }catch(e){if(e.stale)return;for(const id of ids.slice(i))thumbs.delete(id);break;}
 }

 // Redrawing a list replaces the focused button, so focus moves to its successor.
 function keepFocus(box,draw){const at=d.activeElement,key=at&&box.contains(at)?at.dataset.focus:null;draw();if(key)[...box.querySelectorAll('[data-focus]')].find(n=>n.dataset.focus===key)?.focus({preventScroll:true});}

 /* Conversation list */
 function drawTabs(){keepFocus(tabs,paintTabs);}
 function paintTabs(){tabs.replaceChildren();for(const [k,v] of [['all','همه'],['direct','خصوصی'],['team','تیم'],['project','پروژه']]){
  const b=button(v,()=>{filter=k;drawTabs();drawRooms(true);},'tt-chat-tab');b.setAttribute('aria-pressed',String(filter===k));b.dataset.focus=k;tabs.append(b);
 }}
 function drawRooms(force=false){
  const signature=JSON.stringify([rooms,chosen,filter,search.value,avatarRev]);
  if(!force&&signature===lastRooms)return;lastRooms=signature;keepFocus(list,paintRooms);
 }
 function paintRooms(){
  const scroll=list.scrollTop,q=search.value.trim().toLocaleLowerCase('fa');list.replaceChildren();
  const matched=rooms.filter(r=>(filter==='all'||r.kind===filter)&&r.title.toLocaleLowerCase('fa').includes(q));
  matched.sort((a,b)=>Number(b.last?.id||0)-Number(a.last?.id||0)||a.title.localeCompare(b.title,'fa'));
  for(const r of matched){
   const b=button(r.title,()=>void select(r.key),'tt-chat-room');b.replaceChildren(roomBadge(r));
   const copy=E('span','tt-chat-room-copy'),top=E('span','tt-chat-room-top'),low=E('span','tt-chat-room-low');
   top.append(E('strong','',r.title));if(r.muted){const m=E('span','tt-chat-muted');m.title='بی‌صدا';m.append(ctx.icon('bellOff'));top.append(m);}
   if(r.last)top.append(E('time','',C.listTime(r.last.at)));
   const text=r.last?(r.last.sender_id===user?'شما: ':r.kind==='direct'?'':r.last.sender+': ')+C.preview(r.last):labels[r.kind]+' · شروع گفت‌وگو';
   low.append(E('small','',draft(r.key).text&&r.key!==chosen?'پیش‌نویس: '+draft(r.key).text:text));
   if(r.mentions)low.append(E('span','tt-chat-count mention','@'));
   if(r.unread)low.append(E('span','tt-chat-count'+(r.muted?' muted':''),fa(Math.min(99,r.unread))));
   copy.append(top,low);b.append(copy);
   if(r.unread)b.setAttribute('aria-label',r.title+'، '+fa(r.unread)+' پیام خوانده‌نشده');
   b.setAttribute('aria-pressed',String(r.key===chosen));b.dataset.focus=r.key;list.append(b);
  }
  if(!matched.length)list.append(E('p','tt-chat-empty',rooms.length?'مکالمه‌ای یافت نشد.':'هنوز هم‌تیمی یا پروژه‌ای برای گفت‌وگو ندارید.'));
  list.scrollTop=scroll;
 }
 function updateBadge(){const n=rooms.reduce((sum,r)=>sum+(r.muted?r.mentions||0:r.unread||0),0);badge.hidden=!n;badge.textContent=fa(Math.min(n,99))+(n>99?'+':'');ctx.badge(n);}

 /* Conversation */
 function drawHead(){
  const r=room();conversation.dataset.empty=String(!r);head.hidden=!r;form.hidden=!r?.write;readonly.hidden=!r||r.write;
  if(!r){pinBar.hidden=true;return;}
  who.replaceChildren(roomBadge(r));roomTitle.textContent=r.title;roomNote.textContent=r.kind==='direct'?labels.direct:labels[r.kind]+(people.length?' · '+fa(people.length)+' عضو':'');
  muteButton.replaceChildren(ctx.icon(r.muted?'bellOff':'bell'));muteButton.title=r.muted?'خروج از حالت بی‌صدا':'بی‌صدا کردن مکالمه';muteButton.setAttribute('aria-label',muteButton.title);muteButton.setAttribute('aria-pressed',String(r.muted));
  fileButton.hidden=imageButton.hidden=!r.attach;atButton.hidden=r.kind==='direct';
  pinBar.hidden=!pins.length;
  if(pins.length){shownPin%=pins.length;const p=pins[shownPin];pinBar.replaceChildren(ctx.icon('pin'),E('strong','',pins.length>1?'سنجاق‌شده '+fa(shownPin+1)+' از '+fa(pins.length):'پیام سنجاق‌شده'),E('span','',C.preview(p)));}
  const who2=typing.map(id=>people.find(p=>p.id===id)?.name).filter(Boolean);
  typingLine.textContent=!who2.length?'':r.kind==='direct'?'در حال نوشتن…':who2.length>2?fa(who2.length)+' نفر در حال نوشتن…':who2.join(' و ')+' در حال نوشتن…';
 }
 pinBar.onclick=()=>{const p=pins[shownPin];if(!p)return;shownPin++;drawHead();void act(()=>jump(p.id));};
 const quote=(m,cls)=>{const n=E('span',cls);n.append(E('strong','',m.sender),E('span','',C.preview(m)));return n;};
 function fileNode(m,f){
  if(f.kind==='image'){
   const b=button('نمایش تصویر '+f.name,()=>void viewImage(m,f),'tt-chat-image','image');
   if(f.width&&f.height)b.style.aspectRatio=Math.min(2.4,Math.max(.6,f.width/f.height)).toFixed(3);
   if(thumbs.get(f.id)){const img=E('img');img.src=thumbs.get(f.id);img.alt=f.name;b.replaceChildren(img);}
   return b;
  }
  const b=button('دریافت '+f.name,()=>void act(()=>saveFile(m,f)),'tt-chat-file','file'),copy=E('span','tt-chat-room-copy');
  copy.append(E('strong','',f.name),E('small','',C.size(f.size)));b.append(copy);const icon=ctx.icon('download');b.append(icon);return b;
 }
 function textNode(m){
  const n=E('div','tt-chat-body');n.dir='auto';
  if(m.deleted){n.textContent='پیام حذف شد';return n;}
  const parts=C.tokens(m.body,m.mentions);
  if(parts.every(p=>p.type==='text')){n.textContent=m.body;return n;}
  for(const p of parts){
   if(p.type==='link'){const a=E('a','',p.value);a.href=p.href;a.target='_blank';a.rel='noopener noreferrer';a.dir='ltr';n.append(a);}
   else n.append(E('span',p.type==='mention'?'tt-chat-mention':'',p.value));
  }
  return n;
 }
 const ticks={sent:['check','ارسال شد'],delivered:['checks','تحویل شد'],read:['checks','خوانده شد']};
 function messageNode({message:m,first,last}){
  const r=room(),own=m.sender_id===user,row=E('div','tt-chat-row'+(own?' own':'')+(first?' first':'')+(last?' last':'')+(m.id===flash?' flash':'')),bubble=E('article','tt-chat-bubble'+(own?' own':'')+(m.deleted?' deleted':''));
  if(!own&&r.kind!=='direct')row.append(last?avatar(m.sender_id,m.sender,m.avatar,'tt-chat-avatar small'):E('span','tt-chat-avatar small blank'));
  if(!own&&first&&r.kind!=='direct')bubble.append(E('strong','tt-chat-sender',m.sender));
  if(m.forwarded){const f=E('span','tt-chat-forwarded');f.append(ctx.icon('forward'),E('span','','هدایت‌شده'));bubble.append(f);}
  if(m.reply&&!m.deleted){const q=button('رفتن به پیام اصلی',()=>void act(()=>jump(m.reply.id)),'tt-chat-quote');q.replaceChildren(quote(m.reply,'tt-chat-quoted'));bubble.append(q);}
  for(const f of m.files)bubble.append(fileNode(m,f));
  if(m.body||m.deleted)bubble.append(textNode(m));
  const foot=E('footer','tt-chat-foot'),at=E('time','',C.time(m.at));at.title=C.fullDate(m.at);
  if(m.pinned){const p=E('span');p.title='سنجاق‌شده';p.append(ctx.icon('pin'));foot.append(p);}
  if(m.edited&&!m.deleted)foot.append(E('span','','ویرایش‌شده'));foot.append(at);
  if(own&&!m.deleted){const [icon,label]=ticks[C.receipt(m,people,user)],t=E('span','tt-chat-tick'+(label==='خوانده شد'?' read':''));t.title=label;t.setAttribute('role','img');t.setAttribute('aria-label',label);t.append(ctx.icon(icon));foot.append(t);}
  bubble.append(foot);
  if(m.reactions.length){const box=E('div','tt-chat-reactions');for(const x of m.reactions){
   const b=button(x.emoji+' '+fa(x.count),()=>void act(()=>react(m,x.emoji,!x.mine)),'tt-chat-reaction');b.setAttribute('aria-pressed',String(x.mine));b.disabled=!r.write;box.append(b);}bubble.append(box);}
  row.append(bubble);
  if(!m.deleted){
   const open=(x,y,from)=>openMenu(m,x,y,from),b=button('گزینه‌های پیام',()=>{const box=b.getBoundingClientRect();open(box.left,box.bottom,b);},'tt-chat-more','more');row.append(b);
   bubble.oncontextmenu=e=>{
    // Links and selected text keep the browser's own menu.
    if(!pressed&&(e.target.closest?.('a')||String(root.getSelection?.()||'')))return;
    e.preventDefault();if(!pressed)open(e.clientX,e.clientY,b);
   };
   let timer=0,x=0,y=0;const stop=()=>root.clearTimeout(timer);
   bubble.onpointerdown=e=>{pressed=false;if(e.pointerType==='mouse')return;x=e.clientX;y=e.clientY;stop();timer=root.setTimeout(()=>{pressed=true;root.navigator.vibrate?.(15);open(x,y,b);},500);};
   bubble.onpointermove=e=>{if(Math.hypot(e.clientX-x,e.clientY-y)>10)stop();};bubble.onpointerup=bubble.onpointercancel=bubble.onpointerleave=stop;
  }
  return row;
 }
 // The click that follows a long press must not also open a link, file or quote.
 scroller.addEventListener('pointerdown',()=>{pressed=false;},true);
 scroller.addEventListener('click',e=>{if(pressed){pressed=false;e.preventDefault();e.stopPropagation();}},true);
 const nearEnd=()=>scroller.scrollHeight-scroller.scrollTop-scroller.clientHeight<90;
 // scroll: 'end', 'keep' (older rows were added above), or nothing to follow the end only when already there.
 function drawHistory(scroll){
  const r=room(),height=scroller.scrollHeight,top=scroller.scrollTop,follow=nearEnd()&&!newer;
  older.hidden=!r||!more;
  if(!r||!messages.length){
   nodes.clear();const box=E('div','tt-chat-empty tt-chat-center',r?(loading==='load'?'در حال دریافت پیام‌ها…':loading==='failed'?'پیام‌ها دریافت نشد. به‌زودی دوباره تلاش می‌شود.':'هنوز پیامی نیست. گفت‌وگو را آغاز کنید.'):'از فهرست، هم‌تیمی یا پروژه موردنظر را انتخاب کنید.');scroller.replaceChildren(box);drawDown();return;
  }
  const rows=C.layout(messages,user,unreadAfter),used=new Set(),out=[];
  for(const row of rows){
   const m=row.message,signature=m?JSON.stringify([m,row.first,row.last,m.id===flash,m.sender_id===user?C.receipt(m,people,user):avatars.get(m.sender_id)?.src?1:0,m.files.map(f=>thumbs.get(f.id)?1:0),r.write,r.kind]):C.dayLabel(row.at||0);
   let entry=nodes.get(row.key);
   if(entry?.signature!==signature){entry={signature,node:m?messageNode(row):row.type==='day'?E('div','tt-chat-day',C.dayLabel(row.at)):E('div','tt-chat-unread','پیام‌های خوانده‌نشده')};nodes.set(row.key,entry);}
   used.add(row.key);out.push(entry.node);
  }
  for(const key of [...nodes.keys()])if(!used.has(key))nodes.delete(key);
  // Unchanged rows stay in place, so focus, selection and images survive each refresh.
  const current=[...scroller.children];
  if(current.length!==out.length||current.some((n,i)=>n!==out[i])){
   const focus=d.activeElement;scroller.replaceChildren(...out);if(focus&&focus!==d.activeElement&&scroller.contains?.(focus))focus.focus({preventScroll:true});
  }
  if(scroll==='keep')scroller.scrollTop=top+scroller.scrollHeight-height;
  else if(scroll==='end'||(scroll===undefined&&follow))scroller.scrollTop=scroller.scrollHeight;
  else scroller.scrollTop=top;
  pinned=nearEnd();drawDown();
 }
 function drawDown(){down.hidden=!messages.length||(nearEnd()&&!newer);downCount.hidden=!fresh;downCount.textContent=fa(Math.min(99,fresh));}
 function showImages(key=chosen){const items=messages;void loadThumbs(key,items).then(()=>{if(key===chosen)drawHistory();});}
 async function markRead(){
  const last=messages.at(-1),r=room();
  if(!last||!r||newer||d.hidden||!reading()||!nearEnd()||last.id<=readTo)return;
  const before=readTo,key=chosen;readTo=last.id;fresh=0;
  try{await request('read',{room:key,last_id:last.id});if(r.key===chosen||rooms.includes(r)){r.unread=0;r.mentions=0;r.read_id=last.id;}drawRooms();updateBadge();drawDown();}
  catch(e){if(!e.stale&&key===chosen)readTo=before;}
 }
 function applyRights(rights){const r=room();if(r&&rights){Object.assign(r,{write:rights.write,attach:rights.attach,moderate:rights.moderate,pin:rights.pin});}}
 async function loadRoom(around){
  const key=chosen,g=generation,r=room(),id=++loadId;let got;loading='load';if(!messages.length)drawHistory();
  try{got=await request('messages',{room:key,...(around?{around}:{})});}
  catch(e){if(g===generation&&id===loadId){loading='failed';if(!messages.length)drawHistory();}throw e;}
  // Only the newest load may fill the window.
  if(g!==generation||key!==chosen||id!==loadId)return false;
  loading='';messages=got.messages;more=got.more;newer=got.newer;rev=got.rev;applyRights(got.rights);
  if(!around){readTo=r?.read_id||0;unreadAfter=r?.unread?readTo:null;}
  nodes.clear();drawHead();drawHistory('end');
  if(!around){const at=nodes.get('unread')?.node;if(at?.offsetTop!==undefined&&at.offsetTop>=0)scroller.scrollTop=Math.min(scroller.scrollTop,at.offsetTop-20);}
  showImages();await sync();return true;
 }
 async function sync(){
  const key=chosen,g=generation;if(!key)return;syncAt=Date.now();
  const got=await request('sync',{room:key,rev});if(g!==generation||key!==chosen)return;
  const next=C.merge(messages,got.messages,!newer);
  // A bubble's own sends always follow; other people's only when the reader is already at the end.
  const mine=next.added.some(m=>m.sender_id===user),follow=nearEnd()&&!d.hidden;
  messages=next.messages;rev=got.rev;people=got.people;typing=got.typing;pins=got.pins;applyRights(got.rights);
  if(!mine&&!follow)fresh+=next.added.filter(m=>m.sender_id!==user).length;
  if(mine)unreadAfter=null;
  if(editing&&messages.find(m=>m.id===editing.id)?.deleted)setContext(null,null);
  drawHead();drawHistory(mine?'end':follow?undefined:'stay');
  if(next.added.length||got.messages.some(m=>m.files.length))showImages();
  await markRead();
 }
 async function loadPage(side){
  if(paging||!messages.length||(side==='before'?!more:!newer))return;
  paging=true;older.disabled=true;const key=chosen,g=generation,edge=side==='before'?messages[0].id:messages.at(-1).id;
  try{
   const got=await request('messages',{room:key,[side]:edge});if(g!==generation||key!==chosen)return;
   // The window may have been replaced meanwhile; adding this page would then leave a gap.
   if((side==='before'?messages[0]:messages.at(-1))?.id!==edge)return;
   if(side==='before'){const first=messages[0].id;messages=[...got.messages.filter(m=>m.id<first),...messages];more=got.more;drawHistory('keep');}
   else{const last=messages.at(-1).id;messages=[...messages,...got.messages.filter(m=>m.id>last)];newer=got.newer;drawHistory('stay');}
   showImages();
  }catch(e){if(!e.stale&&key===chosen)notice.textContent=e.message;}
  finally{if(g===generation){paging=false;older.disabled=false;}}
 }
 async function toEnd(){fresh=0;if(newer){unreadAfter=null;await act(()=>loadRoom());}scroller.scrollTop=scroller.scrollHeight;await markRead();drawDown();}
 async function jump(id){
  closeFind();
  if(!messages.some(m=>m.id===id)){if(!await loadRoom(id))return;}
  if(!messages.some(m=>m.id===id))throw Error(errors.not_found);
  flash=id;drawHistory('stay');nodes.get('m-'+id)?.node.scrollIntoView?.({block:'center'});
  root.setTimeout(()=>{if(flash===id){flash=0;drawHistory('stay');}},1800);
 }
 // The composer, the file tray and the phone keyboard change this height; the last message stays in view.
 if(root.ResizeObserver)new root.ResizeObserver(()=>{if(pinned&&!newer)scroller.scrollTop=scroller.scrollHeight;}).observe(scroller);
 scroller.onscroll=()=>{
  pinned=nearEnd();
  if(!messages.length)return;
  if(scroller.scrollTop<120&&more)void loadPage('before');
  if(nearEnd()){if(newer)void loadPage('after');else void markRead();}
  drawDown();
 };

 /* Selecting a conversation */
 function saveDraft(){if(chosen&&!editing){const x=draft();x.text=input.value;x.reply=reply;}}
 async function select(key){
  if(chosen!==key){
   saveDraft();closePopover();closeFind();chosen=key;loadId++;loading='';messages=[];people=[];typing=[];pins=[];more=newer=false;rev=0;fresh=0;shownPin=0;readTo=0;unreadAfter=null;paging=false;editing=null;notice.textContent='';nodes.clear();
   const x=draft();input.value=x.text;setContext(x.reply,null,false);drawTray();grow();drawRooms(true);drawHead();drawHistory();
  }
  enterRoom();if(key)await act(async()=>{await loadRoom();});
 }
 function setView(view){surface.dataset.view=view;ctx.immersive?.(view==='room'&&full&&!ctx.desktop());}
 function enterRoom(){
  if(!chosen||ctx.desktop())return;
  if(surface.dataset.view!=='room'&&!pushed&&root.history?.pushState){pushed=true;root.history.pushState({tusChat:true},'');}
  setView('room');
 }
 // On phones the conversation is its own screen, so the system Back button returns to the list.
 function leaveRoom(fromHistory=false){
  if(pushed&&!fromHistory){root.history.back();return;}
  pushed=false;void select('');setView('list');drawRooms(true);
 }
 root.addEventListener?.('popstate',()=>{if(pushed){for(const x of [...dialogs])x.close();leaveRoom(true);}});

 /* Refresh loop */
 // A caller that arrives during a refresh waits for the one that follows it, so it always sees fresh rooms.
 function follow(){
  busy=false;if(!queued)return;queued=false;const done=waiting;waiting=null;void refresh().then(()=>done?.resolve());
 }
 function later(){queued=true;if(!waiting){waiting={};waiting.promise=new Promise(resolve=>{waiting.resolve=resolve;});}return waiting.promise;}
 async function refresh(){
  if(!active())return;if(busy)return later();busy=true;const g=generation;
  try{
   const got=await request('rooms');if(g!==generation)return;user=got.user_id;rooms=got.rooms;roomsAt=Date.now();
   status.textContent=mode==='demo'?'پیش‌نمایش · پیام آزمایشی':'';if(notice.textContent===offline)notice.textContent='';
   if(chosen&&!room()){drafts.delete(chosen);chosen='';messages=[];nodes.clear();closePopover();input.value='';setContext(null,null,false);setView('list');status.textContent='دسترسی به مکالمه تغییر کرده است.';}
   if(!chosen&&showing()&&ctx.desktop()&&rooms.length){
    const first=[...rooms].sort((a,b)=>Number(b.last?.id||0)-Number(a.last?.id||0))[0];await select(first.key);if(g!==generation)return;
   }else if(reading()&&loading!=='load'){if(messages.length||rev)await sync();else await loadRoom();}
   drawRooms();updateBadge();drawHead();if(!chosen)drawHistory();
  }catch(e){if(g===generation&&!e.stale){status.textContent='ارتباط برقرار نیست';notice.textContent=e.message;}}
  finally{if(g===generation)follow();}
 }
 async function tick(){
  if(d.hidden||!active()||busy)return;const now=Date.now();
  if(now-roomsAt>=10000)return refresh();
  if(reading()&&now-syncAt>=(now-activeAt>60000?10000:3000)){busy=true;const g=generation;
   try{await sync();}catch(e){if(g===generation&&!e.stale&&e.status===403)roomsAt=0;}
   finally{if(g===generation)follow();}}
 }

 /* Composer */
 function grow(){input.style.height='auto';if(input.scrollHeight)input.style.height=Math.min(140,input.scrollHeight+2)+'px';}
 function setContext(nextReply,nextEdit,focus=true){
  if(editing&&!nextEdit){input.value=draft().text;grow();}
  if(!editing&&nextEdit)draft().text=input.value;
  reply=nextReply;editing=nextEdit;const m=reply||editing;context.hidden=!m;tray.hidden=Boolean(editing)||!uploads().length;
  fileButton.disabled=imageButton.disabled=Boolean(editing);
  if(m){context.replaceChildren(ctx.icon(editing?'edit':'reply'),quote(editing?{...m,sender:'ویرایش پیام'}:m,'tt-chat-quoted'),tool('انصراف','close',()=>setContext(null,null)));}
  if(editing){input.value=editing.body;grow();}
  if(focus)input.focus();updateSend();
 }
 function insert(text){
  const a=input.selectionStart??input.value.length,b=input.selectionEnd??a;
  const value=(text==='@'&&a&&!/\s/.test(input.value[a-1])?' ':'')+text;
  input.value=input.value.slice(0,a)+value+input.value.slice(b);input.focus();input.setSelectionRange?.(a+value.length,a+value.length);changed();
 }
 function updateSend(){send.disabled=sending||(!editing&&uploads().some(f=>!f.done));}
 function changed(){
  activeAt=Date.now();grow();drawNames();
  if(input.value.trim()&&!editing&&Date.now()-typingAt>4000&&chosen){typingAt=Date.now();void request('typing',{room:chosen}).catch(()=>{});}
 }
 input.oninput=changed;
 let nameAt=0,nameHits=[],nameSpot=null;
 function drawNames(){
  const spot=room()?.kind!=='direct'&&input.selectionStart!==undefined?C.mentionQuery(input.value,input.selectionStart):null;
  nameHits=spot?people.filter(p=>p.id!==user&&p.username&&p.username.toLowerCase().includes(spot.query)).slice(0,8):[];nameSpot=spot;nameAt=Math.min(nameAt,Math.max(0,nameHits.length-1));
  names.hidden=!nameHits.length;names.replaceChildren(...nameHits.map((p,i)=>{
   const b=button('@'+p.username,()=>pickName(i),'tt-chat-name');b.replaceChildren(avatar(p.id,p.name,p.avatar,'tt-chat-avatar small'),E('span','','@'+p.username));b.setAttribute('role','option');b.setAttribute('aria-selected',String(i===nameAt));b.onmousedown=e=>e.preventDefault();return b;}));
 }
 function pickName(i){const p=nameHits[i];if(!p||!nameSpot)return;const end=input.selectionStart,text='@'+p.username+' ';input.value=input.value.slice(0,nameSpot.start)+text+input.value.slice(end);const at=nameSpot.start+text.length;input.focus();input.setSelectionRange(at,at);nameAt=0;changed();}
 input.onkeydown=e=>{
  if(e.isComposing)return;
  if(nameHits.length&&!names.hidden){
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();nameAt=(nameAt+(e.key==='ArrowDown'?1:nameHits.length-1))%nameHits.length;drawNames();return;}
   if(e.key==='Enter'||e.key==='Tab'){e.preventDefault();pickName(nameAt);return;}
   if(e.key==='Escape'){e.preventDefault();nameHits=[];names.hidden=true;return;}
  }
  // On phones Enter starts a new line; the send button sends.
  if(e.key==='Enter'&&!e.shiftKey&&ctx.desktop()){e.preventDefault();form.requestSubmit();}
  if(e.key==='Escape'&&(reply||editing)){e.preventDefault();setContext(null,null);}
 };
 form.onsubmit=async ev=>{
  ev.preventDefault();const key=chosen,g=generation,body=input.value.trim();updateSend();if(!key||send.disabled)return;
  const files=editing?[]:uploads().map(f=>f.id);
  if(!body&&!files.length&&!editing?.files.length)return;
  if(files.some(id=>!id))return;
  sending=true;updateSend();notice.textContent='';
  try{
   if(editing){const m=editing;if(body!==m.body)await request('edit',{room:key,message_id:m.id,body});if(g!==generation)return;if(key===chosen&&editing===m)setContext(null,null);}
   else{
    // A retry after a lost answer reuses the key, so the message is stored once.
    const signature=JSON.stringify([key,body,files,reply?.id]);if(pending?.signature!==signature)pending={signature,client:F.uuid()};
    await request('send',{room:key,body,client_id:pending.client,...(files.length?{files}:{}),...(reply?{reply_to:reply.id}:{})});if(g!==generation)return;
    pending=null;const x=draft(key);if(x.text.trim()===body)x.text='';x.reply=null;x.files=x.files.filter(item=>!files.includes(item.id));
    // Text typed while the message was on its way stays in the box.
    if(key===chosen){if(input.value.trim()===body)input.value='';setContext(null,null);drawTray();grow();drawNames();}
   }
   if(key===chosen){if(newer)await loadRoom();else await sync();}
   void refresh();
  }catch(e){if(g===generation&&!e.stale&&key===chosen)notice.textContent=e.message+(e.status?'':' دوباره تلاش کنید.');}
  finally{if(g===generation){sending=false;updateSend();}}
 };

 /* Attachments */
 function addFiles(files){
  const r=room();if(!r?.attach||editing||!files.length)return;notice.textContent='';const key=chosen,items=uploads();
  for(const file of files){
   if(items.length>=C.MAX_FILES){notice.textContent='در هر پیام حداکثر '+fa(C.MAX_FILES)+' فایل بفرستید.';break;}
   const error=C.checkFile(file);if(error){notice.textContent=file.name+': '+error;continue;}
   const item={file,key:F.uuid(),room:key,progress:0,done:false,error:'',cancelled:false,id:0};items.push(item);void startUpload(item);
  }
  drawTray();
 }
 let uploadQueue=Promise.resolve();
 function startUpload(item){
  item.error='';const g=generation;
  // One file at a time keeps the shared server responsive.
  uploadQueue=uploadQueue.then(async()=>{
   if(item.cancelled||g!==generation)return;
   try{await F.upload(request,item.room,item,p=>{item.progress=p;const n=item.view;if(n&&!item.done){n.bar.value=Math.round(p*100);n.text.textContent=uploadText(item);}});item.done=true;}
   catch(e){if(e.stale||g!==generation)return;if(!item.cancelled)item.error=e.message;}
   if(item.cancelled&&item.id)void request('upload_cancel',{file_id:item.id}).catch(()=>{});
   drawTray();
  });
  return uploadQueue;
 }
 const uploadText=item=>item.error||(item.done?C.size(item.file.size):fa(Math.round(item.progress*100))+'٪ از '+C.size(item.file.size));
 function drawTray(){
  const items=uploads();tray.hidden=!items.length||Boolean(editing);
  tray.replaceChildren(...items.map(item=>{
   const n=E('div','tt-chat-upload'+(item.error?' failed':'')),copy=E('span','tt-chat-room-copy'),text=E('small','',uploadText(item));item.view=null;
   copy.append(E('strong','',item.file.name),text);
   n.append(ctx.icon(C.isImage(item.file.name)?'image':'file'),copy);
   if(!item.done&&!item.error){const p=E('progress');p.max=100;p.value=Math.round(item.progress*100);item.view={bar:p,text};p.setAttribute('aria-label','پیشرفت بارگذاری '+item.file.name);n.append(p);}
   if(item.error)n.append(tool('تلاش دوباره','retry',()=>{void startUpload(item);drawTray();}));
   n.append(tool('حذف '+item.file.name,'close',()=>{item.cancelled=true;item.cancel?.();items.splice(items.indexOf(item),1);if(item.id&&(item.done||item.error))void request('upload_cancel',{file_id:item.id}).catch(()=>{});drawTray();}));
   return n;
  }));updateSend();
 }
 const carriesFiles=e=>Array.from(e.dataTransfer?.types||[]).includes('Files');
 // A file dropped beside the target would otherwise replace the app with that file.
 surface.addEventListener('dragover',e=>{if(!carriesFiles(e))return;e.preventDefault();const ok=Boolean(room()?.attach)&&!editing;e.dataTransfer.dropEffect=ok?'copy':'none';dropZone.hidden=!ok;});
 surface.addEventListener('dragleave',e=>{if(!surface.contains(e.relatedTarget))dropZone.hidden=true;});
 surface.addEventListener('drop',e=>{if(!carriesFiles(e))return;e.preventDefault();dropZone.hidden=true;addFiles([...e.dataTransfer.files]);});
 input.onpaste=e=>{const files=[...(e.clipboardData?.files||[])];if(files.length&&room()?.attach){e.preventDefault();addFiles(files);}};
 async function saveFile(m,f){const key=m.room||chosen;notice.textContent='در حال دریافت '+f.name+'…';const blob=await F.download(request,key,m.id,f,p=>{notice.textContent='در حال دریافت '+f.name+' · '+fa(Math.round(p*100))+'٪';});F.save(blob,f.name);notice.textContent='';}

 /* Dialogs */
 function dialog(title,cls=''){
  const n=E('dialog','tt-chat-dialog '+cls),top=E('header'),body=E('div','tt-chat-dialog-body');n.setAttribute('aria-label',title);
  top.append(E('strong','',title),tool('بستن','close',()=>n.close()));n.append(top,body);
  n.onclose=()=>{dialogs.delete(n);n.remove();n.cleanup?.();};n.onclick=e=>{if(e.target===n)n.close();};
  dialogs.add(n);ctx.app.append(n);n.showModal();return {node:n,top,body};
 }
 async function viewImage(m,f){
  const view=dialog(f.name,'viewer'),state=E('p','tt-chat-empty','در حال دریافت تصویر…');view.body.append(state);let url='';view.node.cleanup=()=>{if(url)URL.revokeObjectURL(url);};
  try{
   const blob=await F.download(request,m.room||chosen,m.id,f,p=>{state.textContent='در حال دریافت تصویر · '+fa(Math.round(p*100))+'٪';});if(!view.node.open)return;
   url=URL.createObjectURL(blob);const img=E('img');img.alt=f.name;img.src=url;view.body.replaceChildren(img);
   view.top.append(tool('دریافت تصویر','download',()=>F.save(blob,f.name)));
  }catch(e){state.textContent=e.message;}
 }
 function openForward(m){
  const key=chosen,view=dialog('هدایت پیام'),picked=new Map(),box=E('div','tt-chat-targets'),filterInput=E('input','tt-chat-search'),state=E('p','tt-chat-notice');
  filterInput.type='search';filterInput.placeholder='جست‌وجوی مکالمه';filterInput.setAttribute('aria-label','جست‌وجوی مکالمه');state.setAttribute('role','status');
  const go=button('ارسال',async()=>{
   go.disabled=true;state.textContent='';
   try{await request('forward',{room:key,message_id:m.id,targets:[...picked].map(([room,client_id])=>({room,client_id}))});view.node.close();void refresh();}
   catch(e){state.textContent=e.message;go.disabled=false;}
  },'tt-chat-primary');
  const allowed=rooms.filter(r=>r.write&&(!m.files.length||r.attach));
  const draw=()=>keepFocus(box,()=>{go.disabled=!picked.size;box.replaceChildren(...allowed.filter(r=>r.title.toLocaleLowerCase('fa').includes(filterInput.value.trim().toLocaleLowerCase('fa'))).map(r=>{
   const b=button(r.title,()=>{if(picked.has(r.key))picked.delete(r.key);else if(picked.size<5)picked.set(r.key,F.uuid());else state.textContent='حداکثر ۵ مکالمه را انتخاب کنید.';draw();},'tt-chat-room');
   b.replaceChildren(roomBadge(r),E('strong','',r.title),E('small','',labels[r.kind]));if(picked.has(r.key))b.append(ctx.icon('check'));b.setAttribute('aria-pressed',String(picked.has(r.key)));b.dataset.focus=r.key;return b;}));});
  filterInput.oninput=draw;view.body.append(filterInput,box,state,go);draw();
 }
 function confirmDelete(m){
  const key=chosen,view=dialog('حذف پیام'),state=E('p','tt-chat-notice');state.setAttribute('role','status');
  const go=button('حذف برای همه',async()=>{go.disabled=true;try{await request('delete',{room:key,message_id:m.id});view.node.close();if(key===chosen)await sync();}catch(e){state.textContent=e.message;go.disabled=false;}},'tt-chat-primary danger');
  view.body.append(E('p','','این پیام و فایل‌های آن برای همه حذف می‌شود و قابل بازگشت نیست.'),quote(m,'tt-chat-quoted'),state,go);
 }
 function openReaders(m){
  const view=dialog('وضعیت پیام');
  for(const p of people.filter(p=>p.id!==user)){const row=E('div','tt-chat-person');row.append(avatar(p.id,p.name,p.avatar),E('strong','',p.name),E('small','',p.read>=m.id?'خوانده شد':p.delivered>=m.id?'تحویل شد':'ارسال شد'));view.body.append(row);}
 }
 function openMedia(){
  const key=chosen,view=dialog('فایل‌های مکالمه','media'),nav=E('div','tt-chat-tabs'),box=E('div','tt-chat-media');let type='image',before=0,run=0;view.body.append(nav,box);
  async function load(){
   const id=++run,at=before;box.querySelector?.('.tt-chat-older')?.remove();const state=E('p','tt-chat-empty','در حال دریافت…');box.append(state);
   try{
    const got=await request('media',{room:key,type,...(at?{before:at}:{})});if(id!==run)return;
    if(type==='image')await loadThumbs(key,got.messages);if(id!==run)return;state.remove();
    for(const m of got.messages.map(x=>({...x,room:key}))){
     if(type==='link')for(const l of C.links(m.body)){const a=E('a','tt-chat-link',l.value);a.href=l.href;a.target='_blank';a.rel='noopener noreferrer';a.dir='ltr';const row=E('div','tt-chat-person');row.append(a,tool('نمایش پیام','chat',()=>{view.node.close();void act(()=>jump(m.id));}));box.append(row);}
     else for(const f of m.files.filter(f=>f.kind===type)){const n=fileNode(m,f);if(type==='file')n.title=f.name+' · '+m.sender+' · '+C.fullDate(m.at);box.append(n);}
    }
    if(!box.children.length)box.append(E('p','tt-chat-empty','موردی برای نمایش نیست.'));
    if(got.more){before=got.messages.at(-1).id;box.append(button('موارد قدیمی‌تر',()=>void load(),'tt-chat-older'));}
   }catch(e){if(id===run)state.textContent=e.message;}
  }
  const draw=()=>keepFocus(nav,()=>nav.replaceChildren(...[['image','تصاویر'],['file','فایل‌ها'],['link','پیوندها']].map(([k,v])=>{const b=button(v,()=>{type=k;before=0;box.replaceChildren();box.dataset.type=k;draw();void load();},'tt-chat-tab');b.setAttribute('aria-pressed',String(type===k));b.dataset.focus=k;return b;})));
  box.dataset.type=type;draw();void load();
 }

 /* Menus */
 // On phones it dims the page and takes the tap that closes the sheet. Desktop hides it.
 const backdrop=E('div','tt-chat-backdrop');let dismiss=false;
 // Lifting the finger of the long press that opened the sheet must not close it again.
 backdrop.onpointerdown=()=>{dismiss=true;};backdrop.onclick=()=>{if(dismiss)closePopover();};
 function closePopover(focus=false){if(!popover)return;popover.remove();backdrop.remove();popover=null;const to=opener;opener=null;if(focus)to?.focus?.();}
 function openPopover(cls,label,x,y,from){
  closePopover();popover=E('div','tt-chat-popover '+cls);popover.setAttribute('role',cls==='menu'?'menu':'dialog');popover.setAttribute('aria-label',label);opener=from;dismiss=false;surface.append(backdrop,popover);
  return ()=>{ // Keeps the whole popover inside the window; phones show it as a bottom sheet.
   const box=popover.getBoundingClientRect(),w=root.innerWidth,h=root.innerHeight;
   popover.style.left=Math.max(8,Math.min(x,w-box.width-8))+'px';popover.style.top=Math.max(8,y+box.height>h-8?Math.min(y-box.height,h-box.height-8):y)+'px';
  };
 }
 function openEmoji(){
  const box=emojiButton.getBoundingClientRect(),place=openPopover('emoji','انتخاب شکلک',box.right-300,box.top-8,emojiButton);
  for(const [name,items] of C.EMOJI){popover.append(E('small','',name));const grid=E('div','tt-chat-emoji');for(const e of items)grid.append(button(e,()=>insert(e),'tt-chat-emoji-one'));popover.append(grid);}
  place();popover.querySelector('button')?.focus();
 }
 function openMenu(m,x,y,from){
  const r=room();if(!r)return;const own=m.sender_id===user,place=openPopover('menu','گزینه‌های پیام',x,y,from);
  if(r.write){const grid=E('div','tt-chat-emoji');for(const e of C.REACTIONS){const mine=m.reactions.some(q=>q.emoji===e&&q.mine),b=button(e,()=>{closePopover(true);void act(()=>react(m,e,!mine));},'tt-chat-emoji-one');b.setAttribute('aria-label','واکنش '+e);b.setAttribute('aria-pressed',String(mine));grid.append(b);}popover.append(grid);}
  const item=(label,icon,run,cls='')=>{const b=E('button','tt-chat-item '+cls);b.type='button';b.setAttribute('role','menuitem');b.append(ctx.icon(icon),E('span','',label));b.onclick=()=>{closePopover(true);run();};popover.append(b);};
  if(r.write)item('پاسخ','reply',()=>setContext(m,null));
  if(m.body)item('کپی متن','copy',()=>void act(()=>copyText(m.body)));
  if(rooms.some(q=>q.write))item('هدایت','forward',()=>openForward(m));
  if(own&&r.write&&!m.forwarded)item('ویرایش','edit',()=>setContext(null,m));
  if(r.pin)item(m.pinned?'برداشتن سنجاق':'سنجاق کردن','pin',()=>void act(async()=>{await request('pin',{room:chosen,message_id:m.id,on:!m.pinned});await sync();}));
  for(const f of m.files)item(m.files.length>1?'دریافت '+f.name:'دریافت فایل','download',()=>void act(()=>saveFile(m,f)));
  if(own&&r.kind!=='direct')item('وضعیت تحویل و خواندن','checks',()=>openReaders(m));
  if(own||r.moderate)item('حذف','trash',()=>confirmDelete(m),'danger');
  place();popover.querySelector('.tt-chat-item')?.focus({preventScroll:true});
 }
 surface.addEventListener('keydown',e=>{
  if(!popover||!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(e.key))return;
  const all=[...popover.querySelectorAll('button')],i=all.indexOf(d.activeElement);if(i<0)return;e.preventDefault();
  all[(i+(e.key==='ArrowDown'||e.key==='ArrowLeft'?1:all.length-1))%all.length].focus();
 });
 d.addEventListener('pointerdown',e=>{activeAt=Date.now();if(popover&&e.target!==backdrop&&!popover.contains(e.target)&&!emojiButton.contains(e.target))closePopover();});
 async function react(m,emoji,on){await request('react',{room:chosen,message_id:m.id,emoji,on});await sync();}
 async function toggleMute(){const r=room();await request('mute',{room:r.key,muted:!r.muted});r.muted=!r.muted;drawHead();drawRooms(true);updateBadge();}
 async function copyText(text){
  try{await root.navigator.clipboard.writeText(text);}
  catch{const t=E('textarea');t.value=text;t.style.position='fixed';t.style.opacity='0';surface.append(t);t.select();const ok=d.execCommand('copy');t.remove();if(!ok)throw Error('کپی متن در این مرورگر ممکن نشد.');}
 }

 /* Search inside the conversation */
 let findTimer=0,findRun=0;
 function openFind(){find.hidden=false;findInput.value='';findList.replaceChildren();findInput.focus();}
 function closeFind(){find.hidden=true;findRun++;}
 findInput.oninput=()=>{root.clearTimeout(findTimer);findTimer=root.setTimeout(()=>void runFind(),300);};
 async function runFind(before){
  const query=findInput.value.trim(),id=++findRun,key=chosen;if(!before)findList.replaceChildren();if(!query)return;
  try{
   const got=await request('search',{room:key,query,...(before?{before}:{})});if(id!==findRun||key!==chosen)return;
   for(const m of got.messages){const b=button('رفتن به پیام '+m.sender,()=>void act(()=>jump(m.id)),'tt-chat-result');b.replaceChildren(quote(m,'tt-chat-quoted'),E('time','',C.listTime(m.at)));findList.append(b);}
   if(!findList.children.length)findList.append(E('p','tt-chat-empty','پیامی یافت نشد.'));
   if(got.more){const b=button('نتایج بیشتر',()=>{b.remove();void runFind(got.messages.at(-1).id);},'tt-chat-older');findList.append(b);}
  }catch(e){if(id===findRun&&!e.stale)findList.replaceChildren(E('p','tt-chat-empty',e.message));}
 }
 search.oninput=()=>drawRooms(true);

 /* Shell */
 function expanded(value){launcher.setAttribute('aria-expanded',String(value));launcher.title=value?'بستن چت':'باز کردن چت';launcher.setAttribute('aria-label',launcher.title);}
 function toggle(value){if(full||!active()||!ctx.desktop())return;opened=value;floating.hidden=!value;expanded(value);if(value){drawHistory('end');void refresh();}else{closePopover();launcher.focus();}}
 function route(isChat){
  const desktop=ctx.desktop(),was=full;closePopover();
  opened=opened&&!full&&!isChat&&active()&&desktop;full=isChat;floating.hidden=!opened;launcher.hidden=full||!active()||!desktop;expanded(opened);
  (full?ctx.panel:floating).append(surface);surface.dataset.full=String(full);
  if(!full&&!desktop){for(const x of [...dialogs])x.close();if(chosen)saveDraft();chosen='';messages=[];nodes.clear();pushed=false;}
  setView(chosen&&!desktop?'room':'list');
  if(full){drawRooms(true);drawHead();drawHistory(was?undefined:'end');void refresh();}
 }
 async function open(key,message){ctx.openPage();await refresh();if(!rooms.some(r=>r.key===key)){status.textContent=errors.forbidden;return;}await select(key);if(message)await act(()=>jump(message));}
 function session(){
  generation++;for(const x of [...dialogs])x.close();closePopover();closeFind();
  for(const x of drafts.values())for(const f of x.files){f.cancelled=true;f.cancel?.();}
  waiting?.resolve();waiting=null;loadId++;loading='';
  opened=full=busy=queued=sending=newer=more=paging=pushed=false;rooms=[];messages=[];people=[];typing=[];pins=[];chosen='';filter='all';user=rev=fresh=readTo=roomsAt=syncAt=typingAt=flash=0;
  unreadAfter=pending=reply=editing=null;drafts.clear();nodes.clear();avatars.clear();thumbs.clear();wanted.clear();uploadQueue=Promise.resolve();
  input.value=search.value=notice.textContent=status.textContent='';lastRooms='';
  mode=ctx.preview()?'demo':ctx.signedIn()?'live':'';demo=mode==='demo'?root.TusTaskChatDemo.create():null;
  setContext(null,null,false);drawTray();drafts.clear();drawTabs();drawRooms(true);drawHead();drawHistory();updateBadge();route(false);void refresh();
 }
 // Closes one layer at a time. Open dialogs handle Escape themselves.
 d.addEventListener('keydown',e=>{
  activeAt=Date.now();if(e.key!=='Escape'||e.defaultPrevented||d.querySelector('dialog[open],.ov:not([hidden])'))return;
  if(popover)closePopover(true);else if(!find.hidden&&showing()){closeFind();findButton.focus();}else if(opened&&!full)toggle(false);
 });
 d.addEventListener('visibilitychange',()=>{if(!d.hidden){activeAt=Date.now();void refresh();}});
 root.setInterval(()=>void tick(),1000);
 session();
 return {route,session,refresh,open};
}};
})(window);
