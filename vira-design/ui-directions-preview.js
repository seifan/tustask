// Static design preview. Content is copied from the seeded demo database, frozen at 4 Dey 1405, 10:20.
const $app=document.getElementById('app');
const fa=n=>String(n).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
const J=(d,o)=>new Intl.DateTimeFormat('fa-IR-u-ca-persian',{timeZone:'UTC',...o}).format(new Date(d+'T12:00:00Z'));
const dm=d=>J(d,{day:'numeric'})+' '+J(d,{month:'long'});
const esc=t=>String(t).replace(/[&<>"]/g,c=>`&#${c.charCodeAt(0)};`);
const add=(d,n)=>new Date(Date.parse(d)+n*864e5).toISOString().slice(0,10);
const ic=n=>`<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const people=['demotus','arash_net','nima_sys','sara_storage','reza_backup','mina_ops','ali_virtual','narges_qa','farhad_sec','leila_soc','pouya_log','maryam_noc','amir_fw','roya_audit','hamed_monitor'];
const face=u=>{const i=people.indexOf(u);return `<span class="face" role="img" aria-label="${u}" title="${u}" style="background-position:${i%5*25}% ${(i/5|0)*50}%"></span>`};
const faces=a=>`<span class="faces">${a.map(face).join('')}</span>`;
const nav=[['dash','داشبورد'],['tasks','وظایف من'],['projects','پروژه‌ها'],['teams','مدیریت تیم'],['reports','گزارشات'],['settings','تنظیمات'],['calendar','تقویم'],['assigned','ارجاع‌های من'],['chat','پیام‌ها']];
const hv=c=>`--h:var(--c${c})`;
const TODAY='2026-12-25',label={done:'تکمیل شده',doing:'در حال انجام',todo:'در انتظار'};
const cats=['شبکه','امنیت','پشتیبانی کاربران','سرور و دیتابیس','مدیریت و جلسات','مستندسازی و آموزش','شخصی و برنامه‌ریزی'],catDone=[3,3,2,3,3,4,3];

const chip=c=>`<span class="chip" style="${hv(c)}">${cats[c]}</span>`;
// Personal tasks, four a day at 9, 11, 13 and 15: title | category | priority (2 high, 0 low) | d when in progress
const days=`به‌روزرسانی فهرست ماشین‌های مجازی|3|1|d
برنامه‌ریزی خرید لوازم اداری|6|1
بررسی مشکل ورود کاربر جدید|2|1
تنظیم سیستم جلسه هیئت مدیره|2|0
بررسی برنامه کاری کارشناسان|4|1
بازبینی SLA پیمانکاران|4|1
بررسی تیکت ایمیل سازمانی|2|1
رفع اشکال اسکنر واحد اداری|2|1|d
مرور گزارش آسیب‌پذیری داخلی|1|2
مرور اولویت‌های روزانه|6|1
کنترل حساب‌های غیرفعال|1|2
جلسه هماهنگی تیم زیرساخت|4|0
مرتب‌سازی پوشه‌های کاری|6|1
بازبینی مسیرهای ارتباطی شعب|0|2
کنترل دسترسی کاربران پیمانکار|1|2|d
هماهنگی بازه نگهداری سرویس|3|2
کنترل وضعیت اکسس پوینت‌ها|0|0
بررسی لاگ سرور کاربردی|3|2
تکمیل فهرست دارایی‌های IT|5|2
ثبت تغییرات پیکربندی شبکه|5|0
بازبینی ظرفیت ذخیره‌ساز|3|2
پیگیری درخواست چاپگر واحد مالی|2|0|d
ثبت نتیجه تست دسترس‌پذیری|3|0
جلسه با پیمانکار پشتیبانی|4|0
کنترل فضای دیسک سرور فایل|3|0
بررسی صحت بکاپ دیتابیس|3|1
تهیه الگوی گزارش رخداد|5|1
تهیه راهنمای اتصال به شبکه|2|1
جمع‌بندی تیکت‌های باز|2|1|d
تدوین چک‌لیست مدیریت رخداد|1|1
بررسی اتصال سوئیچ‌های طبقه سوم|0|2
بررسی وضعیت شبکه مهمان|0|1`.split('\n').map((l,i)=>{const[t,c,p,s]=l.split('|');return{t,c:+c,p:+p,s:s?'doing':'todo',d:add(TODAY,i/4|0),h:9+i%4*2,i}});
const NOW=10+1/3;
const todayL=()=>days.filter(t=>t.d==TODAY).sort((a,b)=>a.h-b.h),nextT=()=>todayL().find(t=>!t.ok&&t.h>NOW);
const wait=h=>{const m=Math.round((h-NOW)*60),H=m/60|0,M=m%60;return [H?fa(H)+' ساعت':'',M?fa(M)+' دقیقه':''].filter(Boolean).join(' و ')+' دیگر'};
// Totals from the demo account, adjusted by what is ticked or added in the preview
const cnt=()=>{const x=days.length-32,ok=days.filter(t=>t.ok),g=ok.filter(t=>t.s=='doing').length;return{x,ok:ok.length,done:21+ok.length,doing:10-g,todo:39+x-(ok.length-g)}};

// Phase: title, progress, start, then due date | title for each task
const mk=(t,cat,p,crew,team,src)=>{let n=0,open=0;const ph=src.map(([title,pr,start,...ts])=>{let s=start;return{t:title,p:pr,s:start,ts:ts.map((x,k)=>{const[due,name]=x.split('|');const st=pr==100||pr==50&&k<2?'done':pr==50&&k==2?'doing':'todo';const o={t:name,s,due,st,who:[...(n%2?[]:['demotus']),crew[n%7]]};n++;s=add(due,1);return o}),due:ts[3].split('|')[0]}});return{t,cat,p,crew,team,ph,s:ph[0].s,due:ph[4].due}};
const projects=[mk('استقرار سامانه امنیت و پایش شبکه','امنیت و پایش',70,people.slice(8),'تیم امنیت و عملیات شبکه',[
['شناخت و طراحی پایش',100,'2026-09-27','2026-10-01|شناسایی دارایی‌ها و سرویس‌ها','2026-10-06|تعریف شاخص‌های پایش و SLA','2026-10-11|طراحی توپولوژی جمع‌آوری رخداد','2026-10-16|تدوین سیاست دسترسی و سطح هشدار'],
['استقرار ابزارهای پایش',100,'2026-10-17','2026-10-21|نصب سرور پایش مرکزی','2026-10-26|افزودن سوئیچ‌ها و روترها','2026-10-31|اتصال سرورها به جمع‌آوری لاگ','2026-11-05|ساخت داشبورد سلامت سرویس‌ها'],
['سخت‌سازی و کنترل امنیت',100,'2026-11-06','2026-11-11|بازبینی قواعد فایروال','2026-11-17|تفکیک شبکه با VLAN','2026-11-23|اجرای سیاست مدیریت دسترسی','2026-11-29|بازبینی وصله‌ها و خط مبنای امنیت'],
['مدیریت رخداد و هشدار',50,'2026-11-30','2026-12-08|تعریف مسیر ارجاع رخداد','2026-12-18|پیاده‌سازی هشدار مصرف منابع','2026-12-27|تمرین پاسخ به قطعی سرویس','2027-01-06|تنظیم گزارش هفتگی رخدادها'],
['آزمون نهایی و بهره‌برداری',0,'2027-01-07','2027-01-10|تست پوشش و صحت هشدارها','2027-01-14|ارزیابی پایداری و خطاهای کاذب','2027-01-18|آموزش کاربری داشبورد امنیت','2027-01-23|تحویل عملیاتی و برنامه بازبینی']]),
mk('ارتقای زیرساخت و مرکز داده','زیرساخت',30,people.slice(1,8),'تیم زیرساخت و مرکز داده',[
['ارزیابی و طراحی معماری',100,'2026-10-31','2026-11-06|ممیزی تجهیزات و ظرفیت فعلی','2026-11-14|مستندسازی وابستگی سرویس‌ها','2026-11-21|طراحی معماری هدف و رک‌بندی','2026-11-29|برآورد هزینه و تایید برنامه مهاجرت'],
['آماده‌سازی زیرساخت',50,'2026-11-30','2026-12-09|تهیه و تحویل سرورها','2026-12-19|نصب رک و تجهیزات برق اضطراری','2026-12-29|پیکربندی شبکه ذخیره‌سازی','2027-01-08|راه‌اندازی محیط آزمایشی مجازی‌سازی'],
['پیاده‌سازی و انتقال سرویس‌ها',0,'2027-01-09','2027-01-12|نصب کلاستر مجازی‌سازی','2027-01-16|مهاجرت سرویس‌های فایل و چاپ','2027-01-20|انتقال ماشین‌های مجازی کاربردی','2027-01-25|انتقال سرویس‌های احراز هویت'],
['پشتیبان‌گیری و تاب‌آوری',0,'2027-01-26','2027-01-28|تعریف سیاست بکاپ روزانه','2027-02-01|راه‌اندازی مخزن پشتیبان مستقل','2027-02-05|تست بازیابی سرویس‌های حیاتی','2027-02-09|آزمون سناریوی قطعی و سوئیچ‌اور'],
['تحویل و تثبیت',0,'2027-02-10','2027-02-12|تست بار و ظرفیت','2027-02-16|رفع ایرادهای دوره پایدارسازی','2027-02-19|آموزش تیم عملیات و ثبت مستندات','2027-02-23|تحویل رسمی و تأیید سطح خدمت']])];
projects[0].h=1;projects[1].h=3; // same hue as the security and server categories
const allPT=projects.flatMap(p=>p.ph.flatMap(f=>f.ts.map(t=>({...t,prj:p.t,h:p.h}))));
const live=p=>p.ph.find(x=>x.p>0&&x.p<100);
const activity=[['تکمیل مرتب‌سازی میز کار و ابزارها','۳ دی'],['ارجاع «تمرین پاسخ به قطعی سرویس»','۳ دی'],['ارجاع «پیکربندی شبکه ذخیره‌سازی»','۳ دی']];

const S={d:'a',tab:'dash',pin:true,cat:-1,prj:0,day:0,at:TODAY,wk:0,said:{},q:{}};
try{S.pin=localStorage.getItem('uiPreviewPin')!=='0'}catch{}

const bells=()=>['پیکربندی شبکه ذخیره‌سازی','تمرین پاسخ به قطعی سرویس','تنظیم گزارش هفتگی رخدادها','راه‌اندازی محیط آزمایشی مجازی‌سازی'].map(n=>allPT.find(t=>t.t==n));
/* Shared pieces */
const head=(t,btn,extra='')=>`<div class="hd"><h1>${t}</h1>${extra}<button class="ib" data-find aria-label="جست‌وجوی وظایف" title="جست‌وجوی وظایف">${ic('find')}</button><span class="nt"><button class="ib" data-bell aria-expanded="${!!S.bell}" aria-label="۴ اعلان تازه" title="۴ اعلان تازه">${ic('bell')}<i></i></button>${S.bell?`<div class="pop"><h2>اعلان‌ها</h2>${bells().map(t=>`<a href="#${S.d.toUpperCase()}/assigned"><i class="sqr" style="${hv(t.h)}"></i><span>به شما ارجاع شد: ${t.t}<span class="meta" style="display:block">${t.prj}، سررسید ${dm(t.due)}</span></span></a>`).join('')}</div>`:''}</span>${btn?`<button class="pri" ${btn=='وظیفه'?'data-new':''}>${btn=='خروجی'?'':ic('plus')}${btn}</button>`:''}</div>`;
const tabs=(k,a)=>`<div class="tabs">${a.map((x,i)=>`<button data-q="${k}" data-v="${i}" aria-pressed="${(S.q[k]||0)==i}">${x[0]}${x[1]!=null?`<small>${fa(x[1])}</small>`:''}</button>`).join('')}</div>`;
// Week strip for the task list. S.at is the chosen day ('' = every day), S.wk the first day shown, counted from today
const strip=l=>{const D=Array.from({length:7},(_,i)=>add(TODAY,S.wk+i)),mv=(n,t)=>`<button class="ib" data-wk="${n}" aria-label="${t}" title="${t}"><svg class="i" ${n<0?'style="transform:scaleX(-1)"':''}><use href="#i-next"/></svg></button>`;
 return `<div class="dbar" role="group" aria-label="انتخاب روز">${mv(-7,'۷ روز قبل')}<div class="dys">${D.map(d=>{const x=l.filter(t=>t.d==d);return `<button data-at="${d}" class="${d==TODAY?'td':''}" aria-label="${J(d,{weekday:'long'})} ${dm(d)}، ${x.length?fa(x.length)+' وظیفه':'بدون وظیفه'}"><span>${d==TODAY?'امروز':J(d,{weekday:'long'})}</span><b class="dn">${J(d,{day:'numeric'})}</b><span class="dt">${x.slice(0,5).map(t=>`<i class="${t.ok?'ok':''}" style="${hv(t.c)}"></i>`).join('')}</span></button>`}).join('')}</div>${mv(7,'۷ روز بعد')}${S.wk?'<button class="btn" data-wk="0">امروز</button>':''}<button class="btn all" data-at="">همه روزها</button></div>`};
// Shows the chosen day; a search looks through every day
const showDay=()=>{const i=document.querySelector('#q');if(!i)return;const q=i.value.trim();let any=false;
 document.querySelectorAll('.tk section').forEach(x=>{let n=0;x.querySelectorAll('.row').forEach(y=>{const ok=y.textContent.includes(q);y.hidden=!ok;n+=ok});x.hidden=!n||!q&&!!S.at&&x.dataset.d!=S.at;any||=!x.hidden});
 document.querySelectorAll('[data-at]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.at==(q?'':S.at)));
 const e=document.getElementById('none');e.hidden=any;e.textContent=q?'چیزی پیدا نشد':S.cat>=0||S.q.st>0?'وظیفه‌ای با این فیلتر نیست':'برای این روز وظیفه‌ای نیست'};
const ck=t=>`<button class="ck ${t.s=='todo'||t.ok?'':t.s}" data-ok="${t.i}" role="checkbox" aria-checked="${!!t.ok}" aria-label="انجام شد: ${esc(t.t)}"></button>`;
const seg=(k,a)=>`<span class="sgm">${a.map((x,i)=>`<button data-q="${k}" data-v="${i}" aria-pressed="${(S.q[k]||0)==i}">${x}</button>`).join('')}</span>`;
const tally=()=>{const c=cnt(),d=c.done+10,g=c.doing+2,w=c.todo+8,n=90+c.x;return `<div>${fa(Math.round(d/n*100))}٪ از ${fa(n)} وظیفه تمام شده</div><div class="stack"><i style="flex:${d};background:var(--ok)"></i><i style="flex:${g};background:var(--go)"></i><i style="flex:${w};background:var(--up)"></i></div><div class="meta"><b style="color:var(--c5)">${fa(d)}</b> تمام، <b style="color:var(--c6)">${fa(g)}</b> در جریان، <b>${fa(w)}</b> در انتظار</div>`};
const weekly=`<h2>عملکرد هفتگی</h2><div class="meta">۲ وظیفه در این هفته تمام شد</div><div class="wkly meta">${['ش','ی','د','س','چ','پ','ج'].map((d,i)=>`<span><i class="${i==1||i==5?'y':''}"></i>${d}</span>`).join('')}</div>`;
const act=`<h2>فعالیت‌های اخیر</h2><ul class="act">${activity.map(x=>`<li><span>${x[0]}</span><span class="meta nw">${x[1]}</span></li>`).join('')}</ul>`;

/* A: the day as an astrolabe dial. Project mark is a Tusi couple: a circle rolling inside one twice
   its size carries a point along a straight line, and the point's place is the progress. */
const tusi=(p,c)=>{const u=1-2*p/100;return `<svg width="52" height="52" viewBox="0 0 52 52" aria-hidden="true" fill="none" stroke="#a9a9ae"><circle cx="26" cy="26" r="22" stroke-opacity=".5"/><path d="M4 26h44" stroke-opacity=".35"/><circle cx="${26+11*u}" cy="${26-11*Math.sin(Math.acos(u))}" r="11" stroke-opacity=".8"/><circle cx="${26+22*u}" cy="26" r="4.5" fill="var(--c${c})" stroke="none"/></svg>`};
const dial=()=>{const X=380,Y=372,R=296,now=NOW,pt=(h,r)=>{const a=(h-8)/10*Math.PI;return[X+r*Math.cos(a),Y-r*Math.sin(a)]};let s='';
 const sky=[[8,217,184,118],[10,156,188,202],[13,116,150,204],[15.5,212,166,124],[18,172,108,136]],col=(h,m=1)=>{let i=sky.findIndex(k=>k[0]>=h);i=Math.max(1,i);const a=sky[i-1],b=sky[i],f=(h-a[0])/(b[0]-a[0]);return `rgb(${[1,2,3].map(k=>Math.round((a[k]+(b[k]-a[k])*f)*m+(1-m)*25))})`};
 for(let i=0;i<120;i++){const h=8+i/12,[a,b]=pt(h,R),[c,d]=pt(h+1/11.2,R),[e,f]=pt(h+1/11.2,R-34),[g,k]=pt(h,R-34);s+=`<path d="M${a} ${b}L${c} ${d}L${e} ${f}L${g} ${k}Z" fill="${h<now-.05?col(h+1/24,.26):col(h+1/24)}"/>`}
 for(const r of [R,R-34])s+=`<path d="M${X-r} ${Y}A${r} ${r} 0 0 1 ${X+r} ${Y}" stroke="#ededed" stroke-opacity="${r==R?.34:.14}"/>`;
 for(let i=0;i<=120;i++){const h=8+i/12,m=i%12==0,[a,b]=pt(h,R),[c,d]=pt(h,R+(m?9:5));if(i%6==0)s+=`<path d="M${a} ${b}L${c} ${d}" stroke="#ededed" stroke-opacity="${m?.7:.35}"/>`;if(m){const[e,f]=pt(h,R+24);s+=`<text x="${e}" y="${f+5}" text-anchor="middle" fill="#a9a9ae" font-size="17" stroke="none">${fa(h)}</text>`}}
 s+='<g clip-path="url(#pl)" stroke="#ededed" stroke-opacity=".07">';for(let k=1;k<=7;k++)s+=`<circle cx="${X}" cy="${Y-R+34+k*34+k*k*3}" r="${k*34}"/>`;s+='</g>';
 const[n0,m0]=pt(now,R+6),[n1,m1]=pt(now,R-96);
 s+=`<path d="M${n0} ${m0}L${n1} ${m1}" stroke="#fff" stroke-width="2.5"/><circle cx="${n1}" cy="${m1}" r="4" fill="#fff"/>`;
 const nx=nextT();todayL().filter(t=>t.h<=18).forEach(t=>{const[x,y]=pt(t.h,R-17);s+=`<circle cx="${x}" cy="${y}" r="${t==nx?15:11}" fill="var(--card)"/><circle cx="${x}" cy="${y}" r="${t==nx?10:7}" fill="var(--c${t.c})"/>`});
 return `<svg viewBox="40 40 680 340" fill="none" role="img" aria-label="برنامه امروز از ساعت ۸ تا ۱۸"><defs><clipPath id="pl"><path d="M${X-R+34} ${Y}A${R-34} ${R-34} 0 0 1 ${X+R-34} ${Y}Z"/></clipPath></defs>${s}</svg>`};

/* C: timeline */
const scale=(a,b)=>{const t0=Date.parse(a),t1=Date.parse(b),pos=d=>(Date.parse(d)-t0)/(t1-t0)*100,day=864e7/(t1-t0),months=['2026-09-23','2026-10-23','2026-11-22','2026-12-22','2027-01-21','2027-02-20'].filter(m=>pos(m)>-20&&pos(m)<100),at=pos(TODAY)+day/2,line=`<span class="nowl" style="inset-inline-start:${at}%"></span>`;
 return{line,box:(s,e)=>`inset-inline-start:${pos(s)}%;width:calc(${pos(e)+day-pos(s)}% - 2px)`,end:e=>pos(e)+day,
 grid:months.filter(m=>pos(m)>0).map(m=>`linear-gradient(#17201f12,#17201f12) right ${pos(m)}% top/1px 100% no-repeat`).join(','),
 head:`<div class="mo"><span></span><div class="tr">${months.filter(m=>pos(m)<94&&Math.abs(pos(m)-at)>7).map(m=>`<span style="inset-inline-start:${Math.max(0,pos(m))}%">${J(m,{month:'long'})}</span>`).join('')}<span class="nd" style="inset-inline-start:${at}%">۴ دی</span>${line}</div></div>`}};
const key=`<div class="key meta" style="--h:var(--sec)"><span><i style="background:color-mix(in srgb,var(--h) 36%,var(--card));border-color:transparent"></i>تکمیل شده</span><span><i style="background:var(--h);border-color:var(--h)"></i>در حال انجام</span><span><i></i>در انتظار</span></div>`;
const bar=(z,t)=>`<span class="bar ${t.st}" title="${t.t}، تا ${dm(t.due)}" style="${z.box(t.s,t.due)}"></span>`;

const pages={
dash:()=>S.d=='a'?head('جمعه ۴ دی','وظیفه')+`<div class="sky"><div class="dial">${dial()}<div class="next">${nextT()?`<span class="sec">${wait(nextT().h)}، ساعت ${fa(nextT().h)}</span><b>${esc(nextT().t)}</b>`:'<span class="sec">تا پایان روز</span><b>کار دیگری برای امروز نمانده</b>'}<button class="btn"><img src="../icons/pomodoro-icon-192.png" alt="">تمرکز ۲۵ دقیقه‌ای</button></div></div>
<div class="today"><h2>امروز</h2><ul>${todayL().map(t=>`<li class="${t.ok?'ok':''}"><time class="${t==nextT()?'acc':'sec'}">${fa(t.h)}:۰۰</time><div>${esc(t.t)}<div class="meta">${chip(t.c)}${t.s=='doing'&&!t.ok?' <span class="st doing" style="margin-inline-start:8px">در حال انجام</span>':''}</div></div></li>`).join('')}</ul><div class="tl">${tally()}</div></div></div>
<div class="low"><div><h2>پروژه‌ها</h2>${projects.map(p=>`<div class="prj" style="${hv(p.h)}">${tusi(p.p,p.h)}<div><h3>${p.t}</h3><div class="meta">${live(p).t}، تحویل ${dm(p.due)}</div><div class="phs">${p.ph.map(x=>`<i title="${x.t}" class="${x==live(p)?'now':''}" style="--p:${x.p}%"></i>`).join('')}</div></div><div class="pc">${fa(p.p)}٪</div></div>`).join('')}</div><div>${act}${weekly}</div></div>`
:(()=>{const z=scale('2026-09-23','2027-02-27');return head('جمعه ۴ دی','وظیفه')+`<div class="cd"><div class="side box"><h2>امروز</h2><ul>${todayL().map(t=>`<li class="${t.ok?'ok':''}">${ck(t)}<div>${esc(t.t)}<div class="meta">${fa(t.h)}:۰۰ ${chip(t.c)}</div></div></li>`).join('')}</ul><button class="fc"><img src="../icons/pomodoro-icon-192.png" alt="">شروع تمرکز<b>۲۵:۰۰</b></button>${tally()}<div style="margin-top:24px">${weekly}</div></div>
<div><div class="gt" style="--grid:${z.grid}">${z.head}${projects.map(p=>`<div style="${hv(p.h)}"><div class="pj"><h3>${p.t}</h3><span class="pc">${fa(p.p)}٪</span>${faces(['demotus',...p.crew.slice(0,4)])}</div>${p.ph.map(f=>`<div class="ln ${f==live(p)?'now':''}"><span>${f.t}</span><div class="tr">${f.ts.map(t=>bar(z,t)).join('')}${z.line}</div></div>`).join('')}</div>`).join('')}${key}</div>
<div class="dl" style="margin:28px 0"><h2 style="margin-bottom:8px">مهلت‌های پیش رو</h2>${allPT.filter(t=>t.st!='done').sort((a,b)=>a.due<b.due?-1:1).slice(0,4).map(t=>`<div class="row"><span title="${t.prj}"><i class="sqr" style="${hv(t.h)}"></i>${t.t}</span><span class="st ${t.st}">${label[t.st]}</span>${faces(t.who)}<span class="nw">${dm(t.due)}</span></div>`).join('')}</div>${act}</div></div>`})(),

tasks:()=>{const l=days.filter(t=>(S.cat<0||t.c==S.cat)&&(!(S.q.st>0)||(S.q.st==3?t.ok:!t.ok&&t.s==['','todo','doing'][S.q.st]))),c=cnt();const g=[...new Set(l.map(t=>t.d))];
 return head('وظایف من','وظیفه')+`<div class="bar2">${tabs('st',[['همه',70+c.x],['در انتظار',c.todo],['در حال انجام',c.doing],['انجام شده',c.done]])}<label class="fnd">${ic('find')}<input id="q" placeholder="جست‌وجو در وظایف" aria-label="جست‌وجو در وظایف"></label></div>${strip(l)}<div class="cols"><div class="tk box">${S.q.st==3?'<p class="sec">۲۱ وظیفه قبلی در پیش‌نمایش فهرست نشده‌اند</p>':''}${g.map(d=>`<section data-d="${d}"><h2>${d==TODAY?'امروز':J(d,{weekday:'long'})} <span class="meta">${dm(d)}</span></h2>${l.filter(t=>t.d==d).map(t=>`<div class="row ${t.ok?'ok':''}">${ck(t)}<time class="sec">${fa(t.h)}:۰۰</time><div class="t">${esc(t.t)}<div class="meta">${chip(t.c)}${t.s=='doing'&&!t.ok?' <span class="st doing" style="margin-inline-start:8px">در حال انجام</span>':''}</div></div>${t.p>=2?`<span class="flag">${ic('flag')}${t.p==3?'فوری':'بالا'}</span>`:`<span class="meta">${t.p?'متوسط':'پایین'}</span>`}</div>`).join('')}</section>`).join('')}<p class="sec" id="none" hidden>چیزی پیدا نشد</p></div>
 <div class="flt"><h2>دسته‌بندی‌ها</h2>${[['همه',70+c.x,-1],...cats.map((n,i)=>[n,10+days.slice(32).filter(t=>t.c==i).length,i])].map(c=>`<button data-cat="${c[2]}" aria-pressed="${S.cat==c[2]}"><i class="sqr" style="--h:${c[2]<0?'var(--ink)':`var(--c${c[2]})`}"></i>${c[0]}<span class="meta">${fa(c[1])}</span></button>`).join('')}<a href="#${S.d.toUpperCase()}/assigned" style="display:block;padding:8px 12px" class="sec nw">ارجاعی، ۲۰ وظیفه</a></div></div>`},

projects:()=>S.d=='a'?head('پروژه‌ها','پروژه')+projects.map(p=>`<div class="prj hb" style="border:0;margin:0;${hv(p.h)}">${tusi(p.p,p.h)}<div><h2>${p.t}</h2><div class="meta">${p.cat}، تحویل ${dm(p.due)}</div></div><div style="display:flex;gap:20px;align-items:center">${faces(['demotus',...p.crew.slice(0,3)])}<span class="pc">${fa(p.p)}٪</span></div></div><div class="brd">${p.ph.map(f=>`<div><h3 class="${f.p==0?'sec':''}">${f.t}</h3>${f.p==100?'<span class="st done">تکمیل شده</span>':f.p?`<span class="st doing">${fa(f.p)}٪، تا ${dm(f.due)}</span>`:`<span class="st sec">از ${dm(f.s)}</span>`}<ul>${f.ts.map(t=>`<li class="${t.st}"><span class="ck ${t.st=='todo'?'':t.st}"></span><span>${t.t}</span></li>`).join('')}</ul></div>`).join('')}</div>`).join('')
 :(()=>{const p=projects[S.prj],z=scale(add(p.s,-4),add(p.due,14));return head('پروژه‌ها','پروژه')+`<div class="tabs">${projects.map((x,i)=>`<button data-prj="${i}" aria-pressed="${i==S.prj}">${x.t}<small>${fa(x.p)}٪</small></button>`).join('')}</div>
 <div class="nums"><div style="${hv(p.h)}"><span class="meta">پیشرفت</span><b>${fa(p.p)}٪</b></div><div><span class="meta">فاز جاری</span><b style="font-size:18px;line-height:2.83">${live(p).t}</b></div><div><span class="meta">تحویل</span><b>${dm(p.due)}</b></div><div><span class="meta">اعضا</span><b>${fa(8)}</b></div></div>
 <div class="gt" style="${hv(p.h)};--lab:230px;--grid:${z.grid}">${z.head}${p.ph.map(f=>`<div class="ln ph"><span>${f.t}</span><div class="tr"><span class="bar sum" style="${z.box(f.s,f.due)}"></span>${z.line}</div></div>${f.ts.map(t=>`<div class="ln ${t.st=='doing'?'now':''}"><span title="${t.t}">${t.t}</span><div class="tr">${bar(z,t)}<span class="who" style="inset-inline-start:calc(${z.end(t.due)}% + 4px)">${faces(t.who.slice(-1))}</span>${z.line}</div></div>`).join('')}`).join('')}${key}</div>`})(),

teams:()=>{const v=S.q.tm||0,H=head('مدیریت تیم','تیم')+tabs('tm',[['تیم‌ها'],['کاربران'],['نقش‌ها و دسترسی‌ها'],['فعالیت‌ها']]);
 const role=(p,u)=>u=='demotus'?'مدیر تیم':u==p.crew[0]?'سرپرست':'عضو';
 if(v==1)return H+`<div class="us box">${people.map(u=>`<div class="row">${face(u)}<bdi>${u}</bdi><span class="cs">${projects.filter(p=>u=='demotus'||p.crew.includes(u)).map(p=>`<span class="chip" style="${hv(p.h)}">${p.team}</span>`).join('')}</span><span class="sec nw">${role(projects.find(p=>u=='demotus'||p.crew.includes(u)),u)}</span></div>`).join('')}</div>`;
 if(v==2){const P=['مدیریت اعضا','تغییر نقش','ایجاد پروژه','ویرایش پروژه','بایگانی پروژه','ارجاع وظایف','ویرایش وظایف دیگران','تکمیل وظایف','ثبت نظر','افزودن پیوست','مشاهده'],R=[['مدیر تیم',2047,4],['سرپرست',2028,0],['عضو',1920,3],['مشاهده‌گر',1024,6]];
  return H+`<div class="box pm"><table><tr><th>دسترسی</th>${R.map(x=>`<th scope="col"><span class="hue" style="${hv(x[2])}">${x[0]}</span></th>`).join('')}</tr>${P.map((n,i)=>`<tr><td>${n}</td>${R.map(x=>`<td>${x[1]&1<<i?`<i style="${hv(x[2])}" role="img" aria-label="دارد"></i>`:'<span class="no" role="img" aria-label="ندارد"></span>'}</td>`).join('')}</tr>`).join('')}</table></div><p class="meta" style="margin-top:16px">این چهار نقش در هر دو تیم یکسان است</p>`}
 if(v==3)return H+`<div class="us box">${[[projects[1],'2026-10-31'],[projects[0],'2026-09-27']].map(([p,d])=>`<div class="row">${face('demotus')}<span><b style="font-weight:600">ایجاد تیم</b></span><span class="cs"><span class="chip" style="${hv(p.h)}">${p.team}</span></span><span class="sec nw">${dm(d)}</span></div>`).join('')}</div>`;
 return H+`<div class="tms">${projects.map(p=>`<div class="box" style="${hv(p.h)}"><div class="hb" style="margin-bottom:12px"><h2 class="hue">${p.team}</h2><div class="meta">۸ عضو، ۱ پروژه</div></div>${['demotus',...p.crew].map(u=>{const m=p.ph.flatMap(f=>f.ts).filter(t=>t.who.includes(u)),o=m.filter(t=>t.st!='done').length;return `<div class="mb">${face(u)}<div><bdi>${u}</bdi><div class="meta">${role(p,u)}، ${o?fa(o)+' کار باز':'بدون کار باز'}</div></div><span class="dots" role="img" aria-label="${fa(m.length)} کار، ${fa(o)} باز">${m.map(t=>`<i class="${t.st}" title="${t.t}"></i>`).join('')}</span></div>`}).join('')}<div class="ft"><span>${p.t}</span><span class="pc" style="font-size:20px">${fa(p.p)}٪</span></div></div>`).join('')}</div><p class="meta" style="margin-top:16px">هر خانه یک کار پروژه است: سبز تمام‌شده، زعفرانی در حال انجام، خالی در انتظار</p>`},

reports:()=>reportsPage(),

settings:()=>{const sg=(a,n=0)=>`<span class="sgm">${a.map((x,i)=>`<button aria-pressed="${i==n}">${x}</button>`).join('')}</span>`,b=x=>`<button class="btn">${x}</button>`,sw=(l,on)=>`<button class="sw" role="switch" aria-checked="${on}" aria-label="${l}"></button>`,op=(t,m,c)=>`<div class="op"><div>${t}${m?`<div class="meta">${m}</div>`:''}</div>${c}</div>`;
 const G=[['حساب و امنیت',`<div class="op">${face('demotus').replace('class="face"','class="face" data-l').replace('style="','style="width:48px;height:48px;')}<div class="g"><bdi>demotus</bdi><div class="meta">ایمیل هنوز تأیید نشده است</div></div>${b('تغییر عکس')}</div>`+op('ایمیل','',b('تأیید یا تغییر'))+op('بازیابی رمز عبور','ارسال لینک به ایمیل تأییدشده',b('ارسال لینک'))+op('نشست فعلی','',b('خروج از حساب'))],
 ['ظاهر و نمایش',op('پوسته','',sg(['دستگاه','روشن','تاریک'],S.d=='a'?2:1))+op('اندازه نوشته‌ها','',sg(['کوچک','متوسط','بزرگ'],1))+op('منوی کناری','در حالت بدون سنجاق فقط نمادها دیده می‌شوند',`<button class="sw" data-pin role="switch" aria-checked="${S.pin}" aria-label="سنجاق کردن منوی کناری"></button>`)+op('تقویم وظایف شخصی','',sg(['شمسی','میلادی']))+op('صفحه پیش‌فرض','پس از ورود نشان داده می‌شود',sg(['داشبورد','وظایف من','پروژه‌ها']))],
 ['گردش کار',['todo','doing','done'].map(s=>`<div class="op"><div><span class="st ${s}">${label[s]}</span></div>${b('ویرایش')}</div>`).join('')+op('وضعیت سفارشی','برای وظایف شخصی یا هر پروژه',b('افزودن'))],
 ['گزارشات',op('بازه زمانی پیش‌فرض','',sg(['همه','۷ روز','۳۰ روز','۹۰ روز']))+op('وظایف عقب‌افتاده در گزارش','',sw('وظایف عقب‌افتاده',true))+op('زمان تمرکز در گزارش','',sw('زمان تمرکز',true))],
 ['اعلان‌ها و تمرکز',op('یادآوری وظایف','اعلان مرورگر برای موعدهای ثبت‌شده',sw('یادآوری وظایف',true))+op('پومودورو','مدت جلسات تمرکز و استراحت',`<button class="btn"><img src="../icons/pomodoro-icon-192.png" alt="">تنظیم تایمر</button>`)],
 ['داده‌ها و همگام‌سازی',op('همگام‌سازی','ارتباط برقرار است، تغییری در صف نیست',b('همگام‌سازی'))+op('نسخه پشتیبان','خروجی JSON از وظایف و دسته‌بندی‌ها',b('دریافت فایل'))+op('بازیابی پشتیبان','وظایف موجود جایگزین نمی‌شوند',b('انتخاب فایل'))],
 ['راهنما و پشتیبانی',op('راهنمای برنامه','',b('باز کردن'))+op('ارتباط با پشتیبانی','ارسال پیام و گزارش مشکل',b('ارسال پیام'))]];
 const si=['teams','settings','projects','reports','bell','assigned','chat'];
 return head('تنظیمات')+`<div class="sg"><div class="flt">${G.map((g,i)=>`<button data-sec="${i}" aria-pressed="${(S.q.sec||0)==i}">${ic(si[i])}${g[0]}</button>`).join('')}</div><div>${G.map((g,i)=>`<section class="gr box" id="s${i}" style="scroll-margin-top:64px"><h2>${g[0]}</h2>${g[1]}</section>`).join('')}</div></div>`},

calendar:()=>{const v=S.q.cv||0,mine=allPT.filter(t=>t.who.includes('demotus')),n=v==2?1:7,from=add(TODAY,S.day),ev=t=>`<p class="${t.prj?'pt':''} ${t.ok?'ok':''}" style="${hv(t.prj?t.h:t.c)}" title="${esc(t.t)}">${esc(t.t)}</p>`;
 const title=v==1?`${dm(from)} تا ${dm(add(from,6))}`:v==2?`${J(from,{weekday:'long'})} ${dm(from)}`:'دی ۱۴۰۵';
 const mv=v==1||v==2?`<button class="ib" data-day="${-n}" aria-label="قبلی" title="قبلی"><svg class="i" style="transform:scaleX(-1)"><use href="#i-next"/></svg></button><button class="btn" data-day="0">امروز</button><button class="ib" data-day="${n}" aria-label="بعدی" title="بعدی">${ic('next')}</button>`:'';
 const H=head(title,'وظیفه',mv+seg('cv',['ماهانه','هفتگی','روزانه','فهرست'])),note='<p class="meta" style="margin-top:12px">رنگ هر مورد دسته آن است. موردهای پررنگ، مهلت کار پروژه‌اند</p>';
 if(v==1||v==2){const D=Array.from({length:n},(_,i)=>add(from,i)),h=48;return H+`<div class="wv" style="--n:${n}"><div class="wg"><span></span>${D.map(d=>`<div class="wh ${d==TODAY?'td':''}"><span class="meta">${J(d,{weekday:'long'})}</span><span class="dn ${J(d,{weekday:'long'})=='جمعه'&&d!=TODAY?'fr':''}">${J(d,{day:'numeric'})}</span></div>`).join('')}
 <span class="meta">مهلت</span>${D.map(d=>`<div class="wd2">${mine.filter(t=>t.due==d).map(ev).join('')}</div>`).join('')}
 <div class="hs">${Array.from({length:11},(_,i)=>`<span class="meta" style="top:${i*h}px">${fa(8+i)}</span>`).join('')}</div>${D.map(d=>`<div class="wc" style="height:${11*h}px">${days.filter(t=>t.d==d).map(t=>`<div class="wt ${t.ok?'ok':''}" style="${hv(t.c)};top:${(t.h-8)*h+1}px" title="${esc(t.t)}"><b>${esc(t.t)}</b>${n==1?`<span class="meta">${cats[t.c]}</span>`:''}</div>`).join('')}${d==TODAY?`<i class="nl" style="top:${(NOW-8)*h}px"></i>`:''}</div>`).join('')}</div></div>`+note}
 if(v==3){const D=Array.from({length:14},(_,i)=>add(TODAY,i)).filter(d=>days.some(t=>t.d==d)||mine.some(t=>t.due==d));return H+`<div class="tk box">${D.map(d=>`<section><h2>${d==TODAY?'امروز':J(d,{weekday:'long'})} <span class="meta">${dm(d)}</span></h2>${mine.filter(t=>t.due==d).map(t=>`<div class="row"><i class="sqr" style="${hv(t.h)};margin:0 4px"></i><span class="sec">مهلت</span><div class="t">${t.t}<div class="meta"><span class="chip" style="${hv(t.h)}">${t.prj}</span></div></div><span class="st ${t.st}">${label[t.st]}</span></div>`).join('')}${days.filter(t=>t.d==d).sort((a,b)=>a.h-b.h).map(t=>`<div class="row ${t.ok?'ok':''}">${ck(t)}<time class="sec">${fa(t.h)}:۰۰</time><div class="t">${esc(t.t)}<div class="meta">${chip(t.c)}</div></div><span></span></div>`).join('')}</section>`).join('')}</div>`}
 return H+`<div class="cal">${['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه'].map(d=>`<div class="wd">${d}</div>`).join('')}${Array.from({length:35},(_,i)=>{const d=add('2026-12-19',i),l=[...mine.filter(t=>t.due==d),...days.filter(t=>t.d==d)],off=J(d,{month:'long'})!='دی';return `<div class="dc ${off?'off':''} ${d==TODAY?'td':''}"><button class="dn ${i%7==6&&d!=TODAY?'fr':''}" data-open="${i-6}" aria-label="${dm(d)}، ${fa(l.length)} مورد">${J(d,{day:'numeric'})}</button>${l.slice(0,2).map(ev).join('')}${l.length>2?`<div class="meta">${fa(l.length-2)} مورد دیگر</div>`:''}</div>`}).join('')}</div>`+note},

assigned:()=>{const v=S.q.as||0,o=allPT.filter(t=>t.st!='done').sort((a,b)=>a.due<b.due?-1:1),m=v==0?o.filter(t=>t.who.includes('demotus')):o,n=[20,120,140][v];
 return head('ارجاع‌های من','ارجاع')+tabs('as',[['دریافتی‌ها',20],['ارسالی‌ها',120],['همه ارجاع‌ها',140]])+`<div class="as box"><div class="row th meta" style="border:0"><span>عنوان وظیفه</span><span>پروژه</span><span>${v==0?'ایجادکننده':v==1?'گیرنده':'مسئولان'}</span><span>وضعیت</span><span>سررسید</span></div>${m.map(t=>`<div class="row"><span>${t.t}</span><span><span class="chip" style="${hv(t.h)}">${t.prj}</span></span>${faces(v==0?['demotus']:v==1?t.who.slice(-1):t.who)}<span class="st ${t.st}">${label[t.st]}</span><span>${dm(t.due)}</span></div>`).join('')}<div class="row sec" style="grid-template-columns:1fr">${v==0?fa(n-m.length)+' ارجاع انجام‌شده':'کارهای اصلی باز نشان داده شده‌اند؛ انجام‌شده‌ها و زیروظیفه‌ها در این فهرست نیستند'}</div></div>`},

chat:()=>{const r=S.q.rm||0,rooms=[...projects.slice().reverse().map(p=>[p.t,'projects',p.h]),...projects.map(p=>[p.team,'teams',p.h])];const msgs=[['narges_qa','تست خواندن و نوشتن روی مسیر دوم ذخیره‌سازی تمام شد، نتیجه پایدار است','۹:۴۰'],['demotus','خوب است. مسیر اول را هم قبل از ۸ دی تکرار کن','۹:۵۲'],['narges_qa','یکشنبه صبح انجام می‌دهم و گزارش را در مستندات پروژه می‌گذارم','۹:۵۵']];
 return head('پیام‌ها')+tabs('ch',[['همه'],['خصوصی'],['تیم'],['پروژه']])+`<div class="ct"><div class="rm">${rooms.map((x,i)=>S.q.ch==1||S.q.ch==2&&x[1]!='teams'||S.q.ch==3&&x[1]!='projects'?'':`<button data-q="rm" data-v="${i}" aria-pressed="${i==r}"><span class="sq" style="${hv(x[2])}">${ic(x[1])}</span><span>${x[0]}</span></button>`).join('')}${(S.q.ch>1?[]:people.slice(1)).map((u,i)=>`<button data-q="rm" data-v="${i+4}" aria-pressed="${i+4==r}">${face(u)}<span><bdi>${u}</bdi></span></button>`).join('')}</div>
 <div class="cv"><header><h2>${r<4?rooms[r][0]:`<bdi>${people[r-3]}</bdi>`}</h2><div class="meta">${r<4?'۸ عضو':'خصوصی'}</div></header><div class="ms">${(r==0||S.said[r])?[...(r==0?msgs:[]),...(S.said[r]||[]).map(t=>['demotus',esc(t),'۱۰:۲۰'])].map(m=>`<div class="${m[0]=='demotus'?'own':''}">${face(m[0])}<div><p>${m[1]}</p><span class="meta">${m[2]}</span></div></div>`).join(''):'<p class="sec" style="margin:auto;background:none">هنوز پیامی نیست</p>'}</div><form data-f="chat"><input name="m" autocomplete="off" placeholder="پیام" aria-label="متن پیام"><button class="pri">ارسال</button></form></div></div>`}
};

const rad=(n,a,v,hue)=>`<div class="rad" role="radiogroup">${a.map((x,i)=>`<label style="${hue?hv(hue(i)):'--h:var(--acc)'}"><input type="radio" name="${n}" value="${i}" ${i==v?'checked':''}>${x}</label>`).join('')}</div>`;
const form=()=>`<dialog aria-labelledby="ntt"><form data-f="task"><div class="hd" style="margin:0"><h2 id="ntt" style="margin-inline-end:auto;font-size:20px">وظیفه جدید</h2><button type="button" class="ib" data-close aria-label="بستن" title="بستن"><svg class="i"><use href="#i-plus"/></svg></button></div>
<input class="ttl" name="t" required maxlength="120" autocomplete="off" placeholder="عنوان وظیفه" aria-label="عنوان وظیفه">
<h3>موعد انجام</h3><div class="two">${rad('d',['امروز','فردا','هفته بعد'],0)}<label class="sel">ساعت <select name="h">${Array.from({length:10},(_,i)=>`<option value="${9+i}" ${i==7?'selected':''}>${fa(9+i)}:۰۰</option>`).join('')}</select></label></div>
<h3>اولویت</h3>${rad('p',['پایین','متوسط','بالا','فوری'],1,i=>[5,0,6,1][i])}<h3>دسته‌بندی</h3>${rad('c',cats,3,i=>i)}
<div class="end"><button type="button" class="btn" data-close>انصراف</button><button class="pri">ذخیره</button></div></form></dialog>`;
function render(top){
 const D=S.d.toUpperCase();$app.dataset.d=S.d;$app.dataset.pin=S.pin?1:0;const pt=S.pin?'برداشتن سنجاق منو':'سنجاق کردن منو';
 $app.innerHTML=`<aside class="sb"><div class="sbi"><div class="top"><img class="wm" src="../icons/tustask-wordmark-on-dark.svg" alt="TusTask"><img class="mk" src="../icons/tustask-icon.svg" alt="TusTask"><button class="pin" data-pin data-tip="${pt}" aria-pressed="${S.pin}" aria-label="${pt}" ${S.pin?`title="${pt}"`:''}>${ic('pin')}</button></div><nav aria-label="بخش‌ها">${nav.map((n,i)=>(i==6?'<hr>':'')+`<a href="#${D}/${n[0]}" data-tip="${n[1]}" aria-label="${n[1]}" ${n[0]==S.tab?'aria-current="page"':''}>${ic(n[0])}<span>${n[1]}</span></a>`).join('')}</nav><div class="me">${face('demotus')}<bdi>demotus</bdi></div></div></aside><main class="pg"><div class="in">${pages[S.tab]()}</div></main>${form()}`;
 document.querySelectorAll('.pv a').forEach(e=>{e.href='#'+e.dataset.d.toUpperCase()+'/'+S.tab;e.dataset.d==S.d?e.setAttribute('aria-current','true'):e.removeAttribute('aria-current')});
 showDay();if(S.focus){S.focus=false;document.getElementById('q')?.focus()}if(top)scrollTo(0,0)}
function route(){const[d,t]=location.hash.slice(1).split('/');S.d=(d||'').toLowerCase()=='c'?'c':'a';S.tab=pages[t]?t:'dash';S.bell=false;render(true)}
document.addEventListener('submit',e=>{e.preventDefault();const f=e.target,v=Object.fromEntries(new FormData(f));
 if(f.dataset.f=='chat'&&v.m.trim()){const k=S.q.rm||0;(S.said[k]??=[]).push(v.m.trim());render();document.querySelector('.cv input').focus();const m=document.querySelector('.ms');m.scrollTop=m.scrollHeight}
 if(f.dataset.f=='task'&&v.t.trim()){const nd=add(TODAY,[0,1,7][v.d]);if(S.at){S.at=nd;S.wk=v.d==2?7:0}days.push({t:v.t.trim(),c:+v.c,p:+v.p,s:'todo',d:nd,h:+v.h,i:days.length});days.sort((a,b)=>a.i-b.i);f.closest('dialog').close();render()}});
document.addEventListener('input',e=>{if(e.target.id=='q')showDay()});
document.addEventListener('click',e=>{if(S.bell&&!e.target.closest('.nt')){S.bell=false;render()}});
document.addEventListener('keydown',e=>{if(e.key=='Escape'&&S.bell){S.bell=false;render();document.querySelector('[data-bell]').focus()}});
$app.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const x=b.dataset;
 if('pin' in x){S.pin=!S.pin;try{localStorage.setItem('uiPreviewPin',S.pin?'1':'0')}catch{}const side=b.classList.contains('pin');render();document.querySelector(side?'.pin':'.sw[data-pin]')?.focus({preventScroll:true})}
 else if('bell' in x){S.bell=!S.bell;render();document.querySelector('[data-bell]').focus();e.stopPropagation()}
 else if('new' in x){const d=document.querySelector('#app dialog:not(.dr)');d.showModal();d.querySelector('.ttl').focus()}else if('close' in x)b.closest('dialog').close()
 else if('find' in x){S.focus=true;if(S.tab=='tasks')render();else location.hash=S.d.toUpperCase()+'/tasks'}
 else if('at' in x||'wk' in x){if('wk' in x){S.wk=+x.wk?S.wk+ +x.wk:0;S.at=add(TODAY,S.wk)}else S.at=x.at;render();document.querySelector('wk' in x&&+x.wk?`[data-wk="${x.wk}"]`:`[data-at="${S.at}"]`).focus({preventScroll:true})}
 else if('day' in x){S.day=+x.day?S.day+ +x.day:0;render()}else if('open' in x){S.day=+x.open;S.q.cv=2;render()}
 else if('ok' in x){const t=days[x.ok];t.ok=!t.ok;render();document.querySelector(`[data-ok="${x.ok}"]`)?.focus({preventScroll:true})}
 else if(x.q){S.q[x.q]=+x.v;if(x.q=='cv')S.day=0;if(x.q=='ch')S.q.rm=[S.q.rm||0,4,2,0][x.v];render()}else if(x.cat){S.cat=+x.cat;render()}else if(x.prj){S.prj=+x.prj;render()}
 else if(x.sec){S.q.sec=+x.sec;render();document.getElementById('s'+x.sec).scrollIntoView()}
 else if(b.matches('.ck,.sw'))b.setAttribute('aria-checked',b.getAttribute('aria-checked')!='true');
 else if(b.parentElement.matches('.sgm'))[...b.parentElement.children].forEach(c=>c.setAttribute('aria-pressed',c==b))});
addEventListener('hashchange',route);route();
