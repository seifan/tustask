// Windows installed PWA and the loopback Windows preview only.
(() => {
  const html=document.documentElement;
  const windows=/Windows|Win32|Win64/i.test(navigator.userAgentData?.platform||navigator.platform||navigator.userAgent);
  const standalone=matchMedia('(display-mode: standalone)').matches;
  const preview=['localhost','127.0.0.1'].includes(location.hostname)&&location.port==='18775';
  const enabled=html.dataset.appTemplate==='glass' && windows && (standalone||preview);
  window.TusTaskGlassMotion={enabled};
  if(!enabled)return;
  html.dataset.glassMotion='windows';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const running=new Set();
  const ease='cubic-bezier(.22,1,.36,1)';
  const tabSelector='.project-detail-tabs,.pref-tabs,.rp-tabs,.team-tabs,.tt-assign-tabs,#tabs,[role="tablist"]';
  const navSelector='[data-vt-route],.vt-nav button,.vt-extra button';
  const rowsSelector='.card,.project-task,.at-row,.pm-row:not(.pm-headings),.team-row,.vt-task-row,tbody tr';
  const asyncPaneSelector='.project-activity,.project-structure-pane';
  const asyncRowsSelector='.project-tree-head,.project-tree-row,.pa-day > h3,.pa-item';
  const cardSelector='.vt-stat,.vt-panel,.project-card,.team-card,.ts-settings-card,.rp-card,.project-sheet,.project-gantt-scroll';
  const paneSelector='.pref-panel,.rp-body,.project-detail-stages,.project-timeline-pane,.project-members';
  let frame=0, until=0, kind='page', seen=new WeakSet(), revealed=new Set();
  let activeAsyncPane=null, asyncRowsSeen=new WeakSet();
  function stop(){
    for(const animation of running)animation.cancel();
    running.clear();
  }
  function animate(el,frames,options){
    if(!el.animate)return null;
    const a=el.animate(frames,{easing:ease,fill:'backwards',...options});
    running.add(a);
    a.finished.then(()=>running.delete(a),()=>running.delete(a));
    return a;
  }
  function isVisible(el){
    return !el.closest('[hidden]') && el.getClientRects().length>0 &&
      getComputedStyle(el).visibility!=='hidden';
  }
  function visible(el){return isVisible(el)&&!el.closest('#dashboard');}
  function begin(type){
    stop();
    kind=type;
    seen=new WeakSet();
    revealed.clear();
    until=performance.now()+3500;
    schedule();
  }
  function schedule(){
    if(!frame)frame=requestAnimationFrame(()=>{frame=0;paint();});
  }
  function enter(el,delay,duration,scale=false){
    animate(el,[{opacity:0,transform:'translateY(8px)'+(scale?' scale(.995)':'')},
      {opacity:1,transform:'translateY(0)'+(scale?' scale(1)':'')}],{duration,delay});
  }
  function count(el,delay=0,duration=850){
    const original=el.textContent;
    const match=original.match(/([۰-۹٠-٩0-9]+(?:[٬,][۰-۹٠-٩0-9]{3})*(?:[٫.][۰-۹٠-٩0-9]+)?)/);
    if(!match || /[۰-۹٠-٩0-9]/.test(original.replace(match[1],'')))return;
    const normal=match[1].replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)))
      .replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[٬,]/g,'').replace('٫','.');
    const value=Number(normal);
    if(!Number.isFinite(value)||value===0)return;
    const decimals=normal.includes('.')?normal.split('.')[1].length:0;
    const format=new Intl.NumberFormat('fa-IR',{maximumFractionDigits:decimals,useGrouping:/[٬,]/.test(match[1])});
    let last=original,id=0,start=performance.now()+delay;
    function tick(now){
      if(!el.isConnected || el.textContent!==last || reduced.matches || now>=start+duration){
        if(el.textContent===last)el.textContent=original;
        running.delete(handle);
        return;
      }
      if(now>=start){
        const p=Math.min(1,(now-start)/duration);
        last=original.replace(match[1],format.format(value*(1-(1-p)**3)));
        el.textContent=last;
      }
      id=requestAnimationFrame(tick);
    }
    const handle={cancel(){cancelAnimationFrame(id);if(el.textContent===last)el.textContent=original;}};
    running.add(handle);
    id=requestAnimationFrame(tick);
  }
  function chart(root,offset,includeDashboard=false,speed=1){
    const ms=n=>Math.round(n*speed);
    const select=s=>[...root.querySelectorAll(s)].filter(el=>
      isVisible(el)&&(includeDashboard||!el.closest('#dashboard')));
    select('.rp-line polyline,.rp-line path').forEach(el=>{
      if(seen.has(el))return;
      seen.add(el);
      el.setAttribute('pathLength','1');
      animate(el,[{strokeDasharray:'1',strokeDashoffset:'1'},
        {strokeDasharray:'1',strokeDashoffset:'0'}],{duration:ms(940),delay:offset});
    });
    select('.rp-line polygon').forEach(el=>{
      if(seen.has(el))return;
      seen.add(el);
      animate(el,[{opacity:0},{opacity:Number(el.getAttribute('opacity')||1)}],{duration:ms(940),delay:offset});
    });
    select('.vt-week-day i,.rp-column').forEach((el,i)=>{
      if(seen.has(el))return;
      seen.add(el);
      animate(el,[{transform:'scaleY(0)',transformOrigin:'bottom'},
        {transform:'scaleY(1)',transformOrigin:'bottom'}],
        {duration:ms(840),delay:offset+ms(Math.min(i*45,360))});
    });
    select('.vt-ring,.rp-ring').forEach(el=>{
      if(seen.has(el))return;
      seen.add(el);
      animate(el,[{'--glass-reveal':'0'},{'--glass-reveal':'1'}],{duration:ms(1100),delay:offset});
      const number=el.querySelector('strong');
      if(number)count(number,offset,ms(850));
      const legend=el.parentElement?.querySelector('.vt-legend,.rp-legend');
      if(legend)[...legend.children].forEach((item,i)=>enter(item,offset+ms(i*85),ms(420)));
    });
    select('.vt-bar i,.project-gantt-bar,progress').forEach(el=>{
      if(seen.has(el))return;
      seen.add(el);
      animate(el,[{transform:'scaleX(0)',transformOrigin:'right'},
        {transform:'scaleX(1)',transformOrigin:'right'}],{duration:ms(820),delay:offset});
    });
  }
  function paintAsyncRows(root){
    const pane=[...root.querySelectorAll(asyncPaneSelector)].find(visible);
    if(pane!==activeAsyncPane){
      activeAsyncPane=pane;
      asyncRowsSeen=new WeakSet();
    }
    if(!pane)return;
    const added=[...pane.querySelectorAll(asyncRowsSelector)].filter(el=>visible(el)&&!asyncRowsSeen.has(el));
    added.forEach((el,i)=>{
      asyncRowsSeen.add(el);
      enter(el,Math.min(i*60,420),420);
    });
  }
  function paint(){
    if(reduced.matches)return;
    const root=document.querySelector('#app:not([hidden])');
    if(!root)return;
    paintAsyncRows(root);
    if(performance.now()>until)return;
    const rows=[...root.querySelectorAll(rowsSelector)].filter(visible);
    if(kind==='tab'||kind==='filter'){
      const candidates=[...new Set([...root.querySelectorAll(paneSelector),...revealed])].filter(el=>
        visible(el)&&!el.closest('.vt-header,.vt-sidebar,'+asyncPaneSelector)&&!el.querySelector(tabSelector));
      const panes=candidates.filter(el=>!candidates.some(parent=>parent!==el&&parent.contains(el)));
      for(const el of panes)if(!seen.has(el)&&!el.querySelector(tabSelector)){
        seen.add(el);
        animate(el,[{opacity:0},{opacity:1}],{duration:420});
      }
      revealed.clear();
    }
    rows.forEach((el,i)=>{
      if(seen.has(el)||el.closest(tabSelector))return;
      seen.add(el);
      enter(el,Math.min(i*60,420),420);
    });
    if(kind==='page'){
      const cards=[...root.querySelectorAll(cardSelector)].filter(visible)
        .filter(el=>!el.parentElement.closest(cardSelector)&&!el.querySelector(tabSelector));
      cards.forEach((el,i)=>{
        if(seen.has(el))return;
        seen.add(el);enter(el,Math.min(i*85,510),620,true);
      });
    }
    root.querySelectorAll('.vt-stat strong,.rp-stat strong').forEach(el=>{
      if(visible(el)&&!seen.has(el)){seen.add(el);count(el);}
    });
    const charts=[...root.querySelectorAll('.rp-card,.vt-progress,.vt-weekly')].filter(visible);
    charts.forEach((el,i)=>chart(el,Math.min(i*260,1040)));
    chart(root,0);
  }
  // Typed input and scroll never wait for an animation.
  document.addEventListener('click',event=>{
    const target=event.target.closest('button,a,select,[role="tab"]');
    if(!target)return;
    if(target.closest(tabSelector)||target.matches('.rp-tab,.tab'))begin('tab');
    else if(target.closest(navSelector))begin('page');
    else if(target.closest('#chips,.tt-assign-tabs,.at-tools,.rp-filters') ||
      target.matches('.task-group-toggle'))begin('filter');
  },true);
  document.addEventListener('change',event=>{
    if(event.target.matches('select')&&event.target.closest('#app'))begin('filter');
  },true);
  const app=document.querySelector('#app');
  if(app){
    new MutationObserver(records=>{
      if(kind==='tab')for(const r of records)if(r.type==='attributes'&&!r.target.hidden &&
        r.target!==app && !r.target.matches(tabSelector) && !r.target.querySelector(tabSelector))revealed.add(r.target);
      if(records.some(r=>r.type==='attributes'||[...r.addedNodes].some(n=>n.nodeType===1)))schedule();
    }).observe(app,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
    new MutationObserver(()=>{if(!app.hidden)begin('page');else stop();})
      .observe(app,{attributes:true,attributeFilter:['hidden']});
  }
  reduced.addEventListener('change',()=>{if(reduced.matches)stop();});
  window.TusTaskGlassMotion.dashboardStart=()=>{stop();seen=new WeakSet();};
  window.TusTaskGlassMotion.dashboardDetails=(section,delay)=>{
    if(reduced.matches)return;
    section.querySelectorAll('.vt-stat strong').forEach(el=>count(el,delay,450));
    chart(section,delay,true,.55);
  };
  try{CSS.registerProperty({name:'--glass-reveal',syntax:'<number>',inherits:false,initialValue:'1'});}catch{}
  begin('page');
})();
