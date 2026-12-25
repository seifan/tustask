/* Reports tab of the design preview. Uses the globals of ui-directions-preview.js at call time.
   Numbers come from the demo account, frozen on 4 Dey 1405. */
window.reportsPage=(()=>{
'use strict';
const F={r:'all',c:'-1',pr:'all',p:'-1',table:false,all:false};
let lists=[],csvRows=[];

/* ---------- data ---------- */
// Open tasks beyond the eight days of the task list: title | category | priority | status | created | due
const REST=`به‌روزرسانی برنامه پروژه‌ها|4|1|todo|2026-12-24|2027-01-02
بررسی وضعیت وصله امنیتی سرورها|1|1|todo|2026-12-24|2027-01-02
مطالعه مقاله فناوری اطلاعات|6|1|todo|2026-12-24|2027-01-02
بازبینی گزارش ورودهای ناموفق|1|0|doing|2026-12-24|2027-01-02
به‌روزرسانی نقشه VLAN|0|2|todo|2026-12-24|2027-01-03
مرتب‌سازی مستندات پورت‌های شبکه|0|1|todo|2026-12-24|2027-01-03
مرور برنامه کاری فردا|6|2|todo|2026-12-24|2027-01-03
مرور یک دوره آموزشی مجازی‌سازی|5|1|todo|2026-12-24|2027-01-03
مرور تقویم کاری ماه آینده|6|0|todo|2026-12-24|2027-01-04
جمع‌بندی اهداف هفتگی|6|2|todo|2026-12-24|2027-01-04
کنترل رمزهای حساب سرویس آزمایشی|1|1|doing|2026-12-24|2027-01-04
تهیه چک‌لیست تحویل تجهیزات|5|1|todo|2026-12-24|2027-01-04
هماهنگی ارائه وضعیت به مدیریت|4|2|doing|2026-09-30|2026-09-30
بازبینی دستورالعمل مدیریت رمز|5|0|todo|2026-10-18|2026-10-18
کنترل ظرفیت لینک اینترنت اصلی|0|1|doing|2026-11-04|2026-11-04
هماهنگی تحویل لپ‌تاپ کارمند جدید|2|0|todo|2026-11-22|2026-11-22
مرور بودجه ماهانه فناوری|4|2|doing|2026-12-09|2026-12-09`.split('\n').map(l=>{const[t,c,p,st,cr,due]=l.split('|');return{t,c:+c,p:+p,st,cr,due}});
// Finished tasks: title | category | priority | day (created, due and finished) | hours from created to finished
const DONE=`تهیه گزارش مصرف پهنای باند|0|1|2026-09-27|2
آماده‌سازی آموزش امنیت اطلاعات|5|1|2026-10-04|6
آموزش کاربرد VPN سازمانی|2|2|2026-10-07|8
بازبینی قوانین دسترسی فایروال|1|1|2026-10-11|2
مرور مستندات سیستم تیکتینگ|5|2|2026-10-14|4
مستندسازی فرایند ورود کاربر|5|2|2026-10-21|8
تست لینک پشتیبان اینترنت|0|1|2026-10-25|2
آماده‌سازی گزارش هفتگی IT|4|0|2026-10-28|4
تست بازیابی فایل آزمایشی|3|1|2026-11-01|6
تهیه صورتجلسه کمیته فناوری|4|0|2026-11-08|2
بازبینی فرم درخواست خدمات IT|2|1|2026-11-11|4
پیگیری خرید تجهیزات شبکه|4|1|2026-11-15|6
پیگیری درخواست مرخصی آموزشی|6|1|2026-11-18|8
پایش مصرف حافظه ماشین مجازی|3|2|2026-11-25|4
تنظیم یادداشت‌های جلسه|6|1|2026-11-29|6
بررسی وضعیت آنتی‌ویروس کلاینت‌ها|1|0|2026-12-02|8
به‌روزرسانی راهنمای پشتیبان‌گیری|5|1|2026-12-06|2
بازبینی گواهی‌های SSL|1|1|2026-12-13|6
کنترل زمان همگام‌سازی سرورها|3|1|2026-12-16|8
بازبینی آدرس‌های IP رزرو شده|0|1|2026-12-20|2
مرتب‌سازی میز کار و ابزارها|6|1|2026-12-24|4`.split('\n').map(l=>{const[t,c,p,d,hr]=l.split('|');return{t,c:+c,p:+p,st:'done',cr:d,due:d,dn:d,hr:+hr}});
const FIRST='2026-09-26';
const focus=Array.from({length:90},(_,i)=>({i,m:[25,30,45,20][i%4]})); // one session a day up to yesterday
const personal=()=>[...days.map(t=>({t:t.t,c:t.c,p:t.p,st:t.ok?'done':t.s,cr:t.i<32?'2026-12-24':TODAY,due:t.d,dn:t.ok?TODAY:null})),...REST,...DONE];
// Each project stage has two steps: the first belongs to the owner of the stage, the second to the next person
const projectTasks=()=>projects.flatMap((p,pi)=>{let k=0;return p.ph.flatMap((f,fi)=>f.ts.flatMap(t=>{
  const a=p.crew[k%7],b=p.crew[(k+1)%7],pr=[1,2,3,2][k%4];k++;
  const row=(title,who,st,stage)=>({t:title,who,st,stage,pi,fi,p:pr,cr:p.s,start:t.s,due:t.due,dn:st=='done'?t.due:null});
  return[row(t.t,t.who,t.st,true),row('اجرا: '+t.t,[a],t.st,false),row('کنترل و تحویل: '+t.t,[b],t.st=='doing'?'todo':t.st,false)]}))});

/* ---------- small helpers ---------- */
const PR=['پایین','متوسط','بالا','فوری'],SN={done:'تکمیل‌شده',doing:'در حال انجام',todo:'در انتظار'},SC={done:'var(--ok)',doing:'var(--go)',todo:'var(--rest)'};
const gap=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/864e5);
const f1=n=>fa(Math.round(n*10)/10).replace('.','٫');
const pct=(a,b)=>b?Math.round(a/b*100):0;
const sum=a=>a.reduce((x,y)=>x+y,0);
const by=(l,st)=>l.filter(t=>t.st==st);
const late=t=>t.st!='done'&&t.due<TODAY;
const wd=d=>J(d,{weekday:'long'});
const drill=(title,l)=>lists.push([title,l])-1;
const RANGES=[['all','همه زمان‌ها'],['7','۷ روز اخیر'],['m','ماه جاری'],['30','۳۰ روز اخیر'],['90','۹۰ روز اخیر']];
const from=r=>r=='all'?null:r=='m'?'2026-12-22':add(TODAY,1-r);
const inside=(d,a,b=TODAY)=>!!d&&(!a||d>=a)&&d<=b;
const match=(t,a)=>!a||[t.cr,t.dn,t.due,t.start].some(d=>inside(d,a))||!!t.start&&t.start<=TODAY&&t.due>=a;
const buckets=a=>{const n=gap(a,TODAY)+1,s=Math.ceil(n/7);return Array.from({length:Math.ceil(n/s)},(_,i)=>{const x=add(a,i*s),y=add(x,s-1);return{a:x,b:y>TODAY?TODAY:y,s}})};
const blabel=b=>b.a==b.b?`${wd(b.a)} ${dm(b.a)}`:`${dm(b.a)} تا ${dm(b.b)}`;
const sel=(k,label,opts)=>`<select data-rf="${k}" aria-label="${label}">${opts.map(o=>`<option value="${o[0]}" ${String(o[0])==F[k]?'selected':''}>${o[1]}</option>`).join('')}</select>`;
const card=(title,note,body)=>`<section class="box"><h2>${title}</h2>${note?`<p class="meta">${note}</p>`:''}${body}</section>`;
const table=(h,rows,cls='')=>`<div class="rtw"><table class="rt ${cls}"><thead><tr>${h.map(x=>`<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const legend=a=>`<div class="lg">${a.map(([n,c])=>`<span><i class="sqr" style="background:${c}"></i>${n}</span>`).join('')}</div>`;
const none=t=>`<p class="sec" style="padding:16px 0">${t}</p>`;
const kpi=(label,val,note,hue,dr)=>`<${dr==null?'div':`button data-dr="${dr}"`} ${hue?`style="--h:var(--${hue})"`:''}><span class="meta">${label}</span><b>${val}</b><span class="meta">${note||''}</span></${dr==null?'div':'button'}>`;
const flag=p=>p>=2?`<span class="flag">${ic('flag')}${PR[p]}</span>`:`<span class="meta">${PR[p]}</span>`;
const state=s=>`<span class="st ${s}">${SN[s]}</span>`;

/* ---------- charts ---------- */
const scaleOf=m=>{const s=[1,2,5,10,20,25,50,100].find(x=>m/x<=4)||200;return{top:Math.max(s,Math.ceil(m/s)*s),s}};
const grid=(top,s,u='')=>Array.from({length:Math.floor(top/s)},(_,i)=>(i+1)*s).map(v=>`<span class="g" style="bottom:${v/top*100}%"><span>${fa(v)}${u}</span></span>`).join('');
// groups: [{x: axis label, name, v:[...], dr:[...]}], series: [[name, colour]]
function columns(groups,series,{stack,avg,unit='',cap,h=200,every=1}={}){
  if(F.table)return table(['دوره',...series.map(s=>s[0])],groups.map(g=>[g.name,...g.v.map(v=>f1(v))]));
  const{top,s}=scaleOf(Math.max(1,...groups.map(g=>stack?sum(g.v):Math.max(...g.v))));
  return `<div class="ch" style="--n:${groups.length};height:${h}px">${grid(top,s)}${avg?`<span class="av" style="bottom:${avg/top*100}%"><span>میانگین ${f1(avg)}</span></span>`:''}${groups.map(g=>`<div class="gg ${stack?'sk':''}">${g.v.map((v,i)=>{if(!v&&stack)return'';const tip=`${g.name}: ${f1(v)} ${series.length>1?series[i][0]:''}${unit}`,on=g.dr&&v;return`<${on?`button data-dr="${g.dr[i]}"`:'span'} class="br${v?'':' z'}" ${on?'':'role="img"'} aria-label="${tip}" data-tt="${tip}" style="height:${v/top*100}%;--h:${series[i][1]}">${cap&&v?`<small>${f1(v)}</small>`:''}</${on?'button':'span'}>`}).join('')}</div>`).join('')}</div>
  <div class="xs" style="--n:${groups.length}">${groups.map((g,i)=>`<span>${i%every?'':g.x}</span>`).join('')}</div>${series.length>1?legend(series):''}`;
}
// Lines run right to left. points: x and y from 0 to 1
const path=p=>p.map((q,i)=>`${i?'L':'M'}${(100-q[0]*100).toFixed(2)} ${(100-q[1]*100).toFixed(2)}`).join('');
const plot=(inner,hits,marks,h=200)=>`<div class="ch ln2" style="--n:${hits.length};height:${h}px">${marks}<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${inner}</svg>${hits.map(x=>`<span class="hit" data-tt="${x[0]}" style="--y:${x[1]*100}%"></span>`).join('')}</div>`;
function ring(l,title){
  const n=l.length;let off=0;const seg=['done','doing','todo'].map(s=>{const v=by(l,s).length/(n||1)*100,o=off;off+=v;return v?`<circle cx="21" cy="21" r="15.915" stroke="${SC[s]}" stroke-dasharray="${Math.max(.5,v-.9)} ${100-Math.max(.5,v-.9)}" stroke-dashoffset="${-o}"/>`:''}).join('');
  return card(title,'',`<div class="rg"><div class="rgc"><svg viewBox="0 0 42 42" role="img" aria-label="${fa(pct(by(l,'done').length,n))} درصد تکمیل‌شده">${seg}</svg><div><b class="dn">${fa(pct(by(l,'done').length,n))}٪</b><span class="meta">تکمیل‌شده</span></div></div>
  <div class="rgl">${['done','doing','todo'].map(s=>{const x=by(l,s);return`<button data-dr="${drill(SN[s],x)}"><i class="sqr" style="--h:${SC[s]}"></i>${SN[s]}<span class="meta">${fa(pct(x.length,n))}٪</span><b>${fa(x.length)}</b></button>`}).join('')}</div></div>`);
}
const split=(l,name)=>`<span class="sp" role="img" aria-label="${name}" data-tt="${name}: ${['done','doing','todo'].map(s=>`${fa(by(l,s).length)} ${SN[s]}`).join('، ')}">${['done','doing','todo'].map(s=>{const n=by(l,s).length;return n?`<i style="flex:${n};background:${SC[s]}"></i>`:''}).join('')}</span>`;

/* ---------- personal ---------- */
function personalReport(){
  const a=from(F.r),cat=+F.c,raw=personal().filter(t=>cat<0||t.c==cat),l=raw.filter(t=>match(t,a)),done=by(l,'done'),open=l.filter(t=>t.st!='done');
  const lateL=raw.filter(late).sort((x,y)=>x.due<y.due?-1:1),timed=done.filter(t=>t.hr),fx=focus.map(x=>({d:add(FIRST,x.i),m:x.m})),fl=fx.filter(x=>inside(x.d,a)),mins=sum(fl.map(x=>x.m));
  csvRows=l.map(t=>[t.t,cats[t.c],SN[t.st],PR[t.p],dm(t.due),t.dn?dm(t.dn):'']);
  // Compared with the period of the same length just before, when there is data for it
  const len=a&&gap(a,TODAY)+1,pa=a&&add(a,-len),pb=a&&add(a,-1),cmp=pa&&pa>=FIRST,delta=(now,was,u)=>now==was?'برابر با دوره قبل':`${f1(Math.abs(now-was))} ${u} ${now>was?'بیشتر':'کمتر'} از دوره قبل`;
  const dWas=raw.filter(t=>t.st=='done'&&inside(t.dn,pa,pb)).length,fWas=sum(fx.filter(x=>inside(x.d,pa,pb)).map(x=>x.m))/60;
  const cr=(x,y)=>raw.filter(t=>inside(t.cr,x,y)),dn=(x,y)=>raw.filter(t=>t.st=='done'&&inside(t.dn,x,y));

  const bs=buckets(a||'2026-09-27');
  const trend=columns(bs.map(b=>{const n=blabel(b),x=dn(b.a,b.b),y=cr(b.a,b.b);return{x:b.s==1?wd(b.a):dm(b.a),name:n,v:[x.length,y.length],dr:[drill('تکمیل‌شده، '+n,x),drill('ایجادشده، '+n,y)]}}),[['تکمیل‌شده','var(--ok)'],['ایجادشده','var(--rest)']],{cap:true,h:220});

  const cg=cats.map((n,i)=>({n,i,l:l.filter(t=>t.c==i)})).filter(g=>g.l.length).sort((x,y)=>by(y.l,'done').length/y.l.length-by(x.l,'done').length/x.l.length);
  const catCard=card('عملکرد دسته‌بندی‌ها','بیشترین پیشرفت اول است',cg.length?`<div class="rl">${cg.map(g=>{const d=by(g.l,'done'),h=d.filter(t=>t.hr),o=g.l.filter(late).length;return`<button class="ro ca" data-dr="${drill(g.n,g.l)}"><span><i class="sqr" style="${hv(g.i)}"></i>${g.n}</span>${split(g.l,g.n)}<span class="num">${fa(d.length)} از ${fa(g.l.length)}</span><span class="meta">${h.length?`هر کار ${f1(sum(h.map(t=>t.hr))/h.length)} ساعت`:''}${h.length&&o?'، ':''}${o?`<span class="bad">${fa(o)} عقب‌افتاده</span>`:''}</span></button>`}).join('')}</div>${legend(['done','doing','todo'].map(s=>[SN[s],SC[s]]))}`:none('در این بازه وظیفه‌ای نیست'));

  const up=Array.from({length:14},(_,i)=>add(TODAY,i)),openAll=raw.filter(t=>t.st!='done'),P3=[['بالا و فوری','var(--c1)',t=>t.p>=2],['متوسط','var(--mid)',t=>t.p==1],['پایین','var(--rest)',t=>!t.p]];
  const load=columns(up.map(d=>{const x=openAll.filter(t=>t.due==d);return{x:J(d,{day:'numeric'}),name:d==TODAY?'امروز':`${wd(d)} ${dm(d)}`,v:P3.map(p=>x.filter(p[2]).length),dr:P3.map(p=>drill(`${wd(d)} ${dm(d)}، اولویت ${p[0]}`,x.filter(p[2])))}}),P3,{stack:true});

  const lateCard=card('سررسید گذشته',lateL.length?'قدیمی‌ترین اول است، مستقل از بازه گزارش':'',lateL.length?table(['وظیفه','دسته‌بندی','سررسید','تأخیر','اولویت','وضعیت'],lateL.map(t=>[t.t,chip(t.c),dm(t.due),`<b class="bad">${fa(gap(t.due,TODAY))} روز</b>`,flag(t.p),state(t.st)]),'lt'):none('هیچ وظیفه‌ای از موعد خود نگذشته است'));

  const fb=buckets(a||FIRST),fv=fb.map(b=>{const n=fx.filter(x=>inside(x.d,b.a,b.b));return n.length?sum(n.map(x=>x.m))/n.length:0}),avg=fl.length?mins/fl.length:0;
  const foc=columns(fb.map((b,i)=>({x:b.s==1?wd(b.a):dm(b.a),name:blabel(b),v:[fv[i]]})),[[fb[0].s==1?'دقیقه':'میانگین دقیقه در روز','var(--foc)']],{avg,unit:'دقیقه'});
  const cell=(w,d)=>{const x=add(FIRST,w*7+d),m=fx.find(f=>f.d==x)?.m;return x>TODAY?'<i class="no"></i>':`<i style="--k:${m?[0,28,48,74,100][Math.min(4,Math.ceil((m-5)/10))]:0}%" data-tt="${wd(x)} ${dm(x)}: ${m?fa(m)+' دقیقه':'بدون تمرکز'}"></i>`};
  const wds=['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه'],heat=F.table?table(['روز هفته','مجموع دقیقه'],wds.map((n,i)=>[n,fa(sum(fx.filter((_,k)=>k%7==i).map(x=>x.m)))])):`<div class="ht">${wds.map((n,d)=>`<span class="meta">${n}</span>${Array.from({length:13},(_,w)=>cell(w,d)).join('')}`).join('')}</div><div class="hk meta">کمتر ${[0,28,48,74,100].map(k=>`<i style="--k:${k}%"></i>`).join('')} بیشتر</div>`;

  const a0=a||'2026-09-27',N=gap(a0,TODAY),line=Array.from({length:N+1},(_,i)=>{const d=add(a0,i);return{d,n:raw.filter(t=>t.cr<=d&&!(t.dn&&t.dn<=d)).length}}),sc=scaleOf(Math.max(...line.map(x=>x.n),1)),lp=line.map((x,i)=>[N?i/N:0,x.n/sc.top]);
  const back=F.table?table(['پایان دوره','کار باز'],bs.map(b=>[dm(b.b),fa(line.find(x=>x.d==b.b).n)])):plot(`<path d="${path(lp)}L0 100L100 100Z" fill="var(--acc)" fill-opacity=".1"/><path d="${path(lp)}" class="l" stroke="var(--acc)"/>`,line.map((x,i)=>[`${dm(x.d)}: ${fa(x.n)} کار باز`,lp[i][1]]),grid(sc.top,sc.s))+`<div class="xe"><span>${dm(a0)}</span><span>${dm(TODAY)}</span></div>`;
  const prio=card('کارهای باز بر اساس اولویت','',`<div class="rl">${[3,2,1,0].map(p=>{const x=open.filter(t=>t.p==p),m=Math.max(1,...[0,1,2,3].map(q=>open.filter(t=>t.p==q).length));return`<button class="ro pr2" data-dr="${drill('اولویت '+PR[p],x)}"><span>${PR[p]}</span><span class="sp1"><i style="width:${x.length/m*100}%;background:${p>=2?'var(--c1)':p?'var(--mid)':'var(--rest)'}"></i></span><span class="num">${fa(x.length)}</span></button>`}).join('')}</div>`);

  const low=cg.at(-1),hot=up.map(d=>[d,openAll.filter(t=>t.due==d&&t.p>=2).length]).sort((x,y)=>y[1]-x[1])[0],tips=[];
  if(lateL.length)tips.push(['var(--c1)',`${fa(lateL.length)} وظیفه از موعد گذشته است؛ قدیمی‌ترین آن «${esc(lateL[0].t)}» با ${fa(gap(lateL[0].due,TODAY))} روز تأخیر`]);
  if(low&&cg.length>1)tips.push([`var(--c${low.i})`,`دسته «${low.n}» عقب‌تر از بقیه است: ${by(low.l,'done').length?`${fa(by(low.l,'done').length)} کار از ${fa(low.l.length)} تمام شده`:`هنوز هیچ‌یک از ${fa(low.l.length)} کار تمام نشده`}`]);
  if(hot[1])tips.push(['var(--go)',`${hot[0]==TODAY?'امروز':`${wd(hot[0])} ${dm(hot[0])}`} بیشترین کار مهم را دارد: ${fa(hot[1])} وظیفه با اولویت بالا`]);

  return{filters:sel('c','دسته‌بندی',[['-1','همه دسته‌بندی‌ها'],...cats.map((c,i)=>[i,c])])+sel('r','بازه گزارش',RANGES),
  body:`<div class="nums n5">${kpi('کل وظایف',fa(l.length),`${fa(open.length)} کار باز`,'',drill('کل وظایف',l))}${kpi('تکمیل‌شده',fa(done.length),cmp?delta(done.length,dWas,'مورد'):`${fa(pct(done.length,l.length))}٪ از کل`,'c5',drill('تکمیل‌شده',done))}${kpi('سررسید گذشته',fa(lateL.length),lateL.length?`تا ${fa(gap(lateL[0].due,TODAY))} روز تأخیر`:'همه به‌موقع',lateL.length?'c1':'',drill('سررسید گذشته',lateL))}${kpi('میانگین زمان انجام',timed.length?f1(sum(timed.map(t=>t.hr))/timed.length):'۰','ساعت از ثبت تا پایان')}${kpi('زمان تمرکز',f1(mins/60),cmp?delta(mins/60,fWas,'ساعت'):`ساعت در ${fa(fl.length)} جلسه`,'c0')}</div>
  ${tips.length?`<section class="box gl"><h2>در یک نگاه</h2><ul>${tips.map(t=>`<li><i class="sqr" style="--h:${t[0]}"></i><span>${t[1]}</span></li>`).join('')}</ul></section>`:''}
  <div class="rp">${card('روند انجام وظایف','برای دیدن وظایف هر دوره روی ستون آن بزنید',trend)}${ring(l,'وضعیت وظایف')}</div>
  <div class="tms">${catCard}${card('بار کاری دو هفته آینده','وظایف باز هر روز، مستقل از بازه گزارش',load)}</div>
  ${lateCard}
  <div class="rp">${card('زمان تمرکز',fb[0].s==1?'دقیقه در هر روز':'میانگین دقیقه در روز، برای هر دوره',foc)}${card('تقویم تمرکز','۱۳ هفته اخیر، ۹۰ روز پیاپی',heat)}</div>
  <div class="rp">${card('کارهای باز در طول زمان','تعداد وظایف تمام‌نشده در پایان هر روز',back)}${prio}</div>
  <p class="meta">بازه، وظایفی را نشان می‌دهد که تاریخ ایجاد، تکمیل یا سررسید آن‌ها در آن باشد. زمان تمرکز به دسته‌بندی وابسته نیست</p>`};
}

/* ---------- projects ---------- */
function projectReport(){
  const a=from(F.pr),one=+F.p,ps=projects.map((p,i)=>({p,i})).filter(x=>one<0||x.i==one),all=projectTasks().filter(t=>one<0||t.pi==one),l=all.filter(t=>match(t,a)),done=by(l,'done'),lateL=l.filter(late);
  const prog=Math.round(sum(ps.map(x=>x.p.p))/ps.length),soonEnd=add(TODAY,14),soon=all.filter(t=>t.stage&&t.st!='done'&&t.due>=TODAY).sort((x,y)=>x.due<y.due?-1:1),soon14=soon.filter(t=>t.due<=soonEnd);
  csvRows=l.map(t=>[t.t,projects[t.pi].t,SN[t.st],PR[t.p],dm(t.due),t.dn?dm(t.dn):'']);
  const planAt=(i,d)=>{const s=all.filter(t=>t.pi==i&&t.stage);return pct(s.filter(t=>t.due<=d).length,s.length)},doneAt=(i,d)=>{const s=all.filter(t=>t.pi==i&&t.stage);return pct(s.filter(t=>t.dn&&t.dn<=d).length,s.length)};
  const gapText=(r,p)=>r==p?'<b class="ok2">مطابق برنامه</b>':r>p?`<b class="ok2">${fa(r-p)}٪ جلوتر</b>`:`<b class="bad">${fa(p-r)}٪ عقب‌تر</b>`;
  const over=card('وضعیت پروژه‌ها','خط روی نوار، پیشرفتی است که تا امروز باید به دست می‌آمد',`<div class="rl">${ps.map(({p,i})=>{const plan=planAt(i,TODAY);return`<div class="pjr" style="${hv(p.h)}"><div><a href="#${S.d.toUpperCase()}/projects"><b>${p.t}</b></a><span class="pc">${fa(p.p)}٪</span></div><span class="pb" role="img" aria-label="پیشرفت ${fa(p.p)} درصد، برنامه ${fa(plan)} درصد" data-tt="پیشرفت ${fa(p.p)}٪، برنامه تا امروز ${fa(plan)}٪"><i style="width:${p.p}%"></i><u style="inset-inline-start:${plan}%"></u></span><div class="meta"><span>${gapText(p.p,plan)}</span><span>مهلت ${dm(p.due)}، ${fa(gap(TODAY,p.due))} روز مانده</span><span class="mg">${face('demotus')}<bdi>demotus</bdi></span></div></div>`}).join('')}</div>`);

  const curve=({p,i})=>{const T=gap(p.s,p.due),st=all.filter(t=>t.pi==i&&t.stage),x=d=>gap(p.s,d)/T,plan=[[0,0],...st.map((t,k)=>[x(t.due),(k+1)/st.length])],dn=st.filter(t=>t.dn),act=[[0,0],...dn.map((t,k)=>[x(t.due),(k+1)/st.length]),[x(TODAY),dn.length/st.length]],n=Math.ceil(T/4);
    const body=F.table?table(['پایان فاز','برنامه','انجام‌شده'],p.ph.map(f=>[`${f.t}، ${dm(f.due)}`,fa(planAt(i,f.due))+'٪',f.due<=TODAY?fa(doneAt(i,f.due))+'٪':'هنوز نرسیده'])):plot(`<path d="${path(act)}L${100-act.at(-1)[0]*100} 100L100 100Z" fill="var(--h)" fill-opacity=".12"/><path d="${path(plan)}" class="l pl"/><path d="${path(act)}" class="l" stroke="var(--h)"/>`,Array.from({length:n},(_,k)=>{const d=add(p.s,Math.min(T,k*4+2)),q=planAt(i,d);return[`${dm(d)}: برنامه ${fa(q)}٪${d<=TODAY?`، انجام‌شده ${fa(doneAt(i,d))}٪`:''}`,q/100]}),grid(100,25,'٪')+`<span class="now" style="inset-inline-start:calc(32px + (100% - 32px)*${x(TODAY)})"><span>امروز</span></span>`,190)+`<div class="xe"><span>${dm(p.s)}</span><span>${dm(p.due)}</span></div>`;
    return`<section class="box" style="${hv(p.h)}"><h2>برنامه و واقعیت، ${p.cat}</h2><p class="meta">درصد مراحل تمام‌شده از ابتدای پروژه</p>${body}${legend([['انجام‌شده','var(--h)'],['برنامه','var(--mid)']])}</section>`};
  const phases=({p,i})=>`<section class="box" style="${hv(p.h)}"><h2>پیشرفت فازها، ${p.cat}</h2><div class="rl">${p.ph.map((f,k)=>{const x=l.filter(t=>t.pi==i&&t.fi==k);return`<button class="ro fz" data-dr="${drill(f.t,x)}"><span>${f.t}<span class="meta">${dm(f.s)} تا ${dm(f.due)}</span></span><span class="sp1"><i style="width:${f.p}%"></i></span><span class="num">${fa(f.p)}٪</span></button>`}).join('')}</div></section>`;

  const ppl=people.map(u=>({u,l:l.filter(t=>t.who.includes(u))})).filter(x=>x.l.length).map(x=>({...x,o:x.l.filter(t=>t.st!='done').length})).sort((x,y)=>y.o-x.o||y.l.length-x.l.length),mx=Math.max(1,...ppl.map(x=>x.l.length)),shown=F.all?ppl:ppl.slice(0,8);
  const team=card('بار کاری اعضا','بیشترین کار باز اول است',ppl.length?`<div class="rl">${shown.map(x=>`<button class="ro me2" data-dr="${drill(x.u,x.l)}">${face(x.u)}<bdi>${x.u}</bdi><span style="width:${x.l.length/mx*100}%">${split(x.l,x.u)}</span><span class="num">${fa(x.o)} باز</span><span class="meta">${fa(x.l.length-x.o)} از ${fa(x.l.length)} تمام</span></button>`).join('')}</div>${ppl.length>8?`<button class="btn" data-rx="all" style="margin-top:12px">${F.all?'نمایش کمتر':`نمایش همه ${fa(ppl.length)} نفر`}</button>`:''}${legend(['done','doing','todo'].map(s=>[SN[s],SC[s]]))}`:none('در این بازه کاری نیست'));
  const next=card('مهلت‌های پیش رو','مراحل بعدی پروژه‌ها',`<ul class="nx">${soon.slice(0,7).map(t=>`<li style="${hv(projects[t.pi].h)}"><span class="cd2"><b class="dn">${fa(gap(TODAY,t.due))}</b><span class="meta">روز</span></span><div>${t.t}<div class="meta">${dm(t.due)}، ${projects[t.pi].cat}</div></div>${faces(t.who)}</li>`).join('')}</ul>`);

  const tips=[],bad=ps.filter(x=>x.p.p<planAt(x.i,TODAY)),busy=ppl.filter(x=>x.u!='demotus')[0];
  tips.push(bad.length?['var(--c1)',`${bad.map(x=>`«${x.p.t}»`).join(' و ')} از برنامه عقب است`]:['var(--ok)',ps.length>1?'هر دو پروژه مطابق برنامه پیش می‌روند و کار عقب‌افتاده‌ای ندارند':'پروژه مطابق برنامه پیش می‌رود و کار عقب‌افتاده‌ای ندارد']);
  if(soon[0])tips.push(['var(--go)',`نزدیک‌ترین مهلت «${soon[0].t}» است: ${dm(soon[0].due)}، ${fa(gap(TODAY,soon[0].due))} روز دیگر`]);
  if(busy&&ppl.filter(x=>x.u!='demotus'&&x.o==busy.o).length==1)tips.push(['var(--rest)',`<bdi>${busy.u}</bdi> بین اعضای تیم بیشترین کار باز را دارد: ${fa(busy.o)} کار`]);

  return{filters:sel('p','پروژه',[['-1','همه پروژه‌ها'],...projects.map((p,i)=>[i,p.t])])+sel('pr','بازه گزارش',RANGES),
  body:`<div class="nums n5">${kpi('پروژه‌های فعال',fa(ps.length),`${fa(ppl.length)} نفر درگیر`)}${kpi('پیشرفت کل',fa(prog)+'٪',ps.length>1?'میانگین پروژه‌ها':'پیشرفت پروژه')}${kpi('کارهای تمام‌شده',fa(done.length),`از ${fa(l.length)} کار`,'c5',drill('کارهای تمام‌شده',done))}${kpi('تحویل به‌موقع',done.length?fa(pct(done.filter(t=>t.dn<=t.due).length,done.length))+'٪':'۰',lateL.length?`${fa(lateL.length)} کار عقب‌افتاده`:'بدون کار عقب‌افتاده','c5')}${kpi('مهلت تا دو هفته',fa(soon14.length),'مرحله پیش رو','c6',drill('مهلت تا دو هفته آینده',soon14))}</div>
  <section class="box gl"><h2>در یک نگاه</h2><ul>${tips.map(t=>`<li><i class="sqr" style="--h:${t[0]}"></i><span>${t[1]}</span></li>`).join('')}</ul></section>
  <div class="rp">${over}${ring(l,'وضعیت کارهای پروژه')}</div>
  <div class="tms">${ps.map(curve).join('')}</div>
  <div class="tms">${ps.map(phases).join('')}</div>
  <div class="rp">${team}${next}</div>
  <p class="meta">شمار کارها شامل مراحل و زیرمرحله‌هاست. بازه روی شمار کارها، اعضا و وضعیت‌ها اثر دارد؛ پیشرفت پروژه، فاز و مهلت‌ها همیشه وضعیت امروز است</p>`};
}

/* ---------- page and events ---------- */
document.addEventListener('change',e=>{const k=e.target.dataset?.rf;if(!k)return;F[k]=e.target.value;render();document.querySelector(`[data-rf="${k}"]`)?.focus({preventScroll:true})});
const say=s=>String(s).replace(/<[^>]+>/g,'');
document.addEventListener('click',e=>{
  const out=document.querySelector('.ex[open]');if(out&&!out.contains(e.target))out.open=false;
  const b=e.target.closest('[data-dr],[data-rx]');if(!b)return;const x=b.dataset.rx,dl=document.querySelector('dialog.dr');
  if(b.dataset.dr){const[title,l]=lists[b.dataset.dr],proj=S.q.rp==1;
    dl.innerHTML=`<div class="drh"><h2>${esc(title)} <span class="meta">${fa(l.length)} مورد</span></h2><button class="btn" data-rx="close">بستن</button></div>${l.length?table(['عنوان',proj?'پروژه':'دسته‌بندی','سررسید','اولویت','وضعیت'],l.map(t=>[esc(t.t),proj?`<span class="chip" style="${hv(projects[t.pi].h)}">${projects[t.pi].cat}</span>`:chip(t.c),`<span class="nw">${dm(t.due)}</span>`,flag(t.p),state(t.st)])):none('موردی نیست')}`;dl.showModal()}
  else if(x=='close')dl.close();
  else if(x=='all'||x=='table'){F[x]=!F[x];render();document.querySelector(`[data-rx="${x}"]`)?.focus({preventScroll:true})}
  else if(x=='print'){document.querySelector('.ex').open=false;window.print()}
  else if(x=='csv'){document.querySelector('.ex').open=false;const rows=[['عنوان',S.q.rp==1?'پروژه':'دسته‌بندی','وضعیت','اولویت','سررسید','تاریخ تکمیل'],...csvRows],safe=v=>'"'+String(v).replace(/^[\s]*[=+@-]/,"'$&").replace(/"/g,'""')+'"',u=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(safe).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})),l=document.createElement('a');l.href=u;l.download='TusTask-report.csv';l.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
});
// One tooltip for every mark; the same numbers are in the table view
const tip=document.createElement('div');tip.className='tt';tip.hidden=true;document.body.append(tip);
const showTip=e=>{const m=e.target.closest?.('[data-tt]');if(!m){tip.hidden=true;return}tip.textContent=say(m.dataset.tt);tip.hidden=false;const r=m.getBoundingClientRect(),w=tip.offsetWidth,y=m.style.getPropertyValue('--y'),t=y?r.bottom-r.height*parseFloat(y)/100:r.top;tip.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+'px';tip.style.top=Math.max(8,t-tip.offsetHeight-10)+'px'};
document.addEventListener('mouseover',showTip);document.addEventListener('focusin',showTip);document.addEventListener('scroll',()=>{tip.hidden=true},{passive:true});

return()=>{
  lists=[];tip.hidden=true;const r=S.q.rp==1?projectReport():personalReport();
  return head('گزارشات','',`<details class="ex"><summary class="btn">خروجی</summary><div class="pop"><button data-rx="csv">فایل Excel یا CSV</button><button data-rx="print">چاپ یا ذخیره PDF</button></div></details>`)+`<div class="rf">${seg('rp',['وظایف شخصی','پروژه‌ها'])}<div>${r.filters}<button class="btn" data-rx="table" aria-pressed="${F.table}">نمای جدول</button></div></div><div class="rs">${r.body}</div><dialog class="dr" aria-label="جزئیات گزارش"></dialog>`;
};
})();
