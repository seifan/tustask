// Dashboard-only preview of sequential section entrances.
(() => {
  const motion=window.TusTaskGlassMotion;
  if(!motion?.enabled)return;
  const dashboard=document.getElementById('dashboard');
  if(!dashboard)return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const key='tustask-glass-dashboard-sequence';
  let enabled=true,pending=false,animations=[];
  try{enabled=localStorage.getItem(key)!=='off';}catch{}
  function cancel(){
    for(const a of animations)a.cancel();
    animations=[];
  }
  function toggle(){
    const heading=dashboard.querySelector('.vt-dash-heading');
    if(!heading)return;
    let button=heading.querySelector('.glass-dashboard-sequence');
    if(!button){
      button=document.createElement('button');
      button.type='button';
      button.className='glass-dashboard-sequence';
      button.textContent='نمایش ترتیبی';
      button.title='فعال یا غیرفعال کردن نمایش ترتیبی داشبورد';
      button.addEventListener('click',()=>{
        enabled=!enabled;
        try{localStorage.setItem(key,enabled?'on':'off');}catch{}
        button.setAttribute('aria-pressed',String(enabled));
        cancel();motion.dashboardStart();
        if(enabled)play();
      });
      heading.append(button);
    }
    button.setAttribute('aria-pressed',String(enabled));
  }
  function play(){
    cancel();
    motion.dashboardStart();
    toggle();
    if(!enabled||reduced.matches||dashboard.hidden)return;
    const sections=[...dashboard.querySelectorAll('.vt-dash-heading,.vt-stats,.vt-dash-grid > .vt-panel')]
      .filter(el=>el.getClientRects().length)
      .map(el=>({el,rect:el.getBoundingClientRect()}))
      .sort((a,b)=>Math.abs(a.rect.top-b.rect.top)>12?
        a.rect.top-b.rect.top:b.rect.right-a.rect.right);
    const start=document.timeline.currentTime;
    let delay=0;
    for(const {el} of sections){
      const duration=el.classList.contains('vt-dash-heading')?220:300;
      const a=el.animate([
        {opacity:0,transform:'translateY(6px)'},
        {opacity:1,transform:'translateY(0)'}
      ],{duration,delay,easing:'cubic-bezier(.22,.7,.24,1)',fill:'backwards'});
      if(start!==null)a.startTime=start;
      animations.push(a);
      motion.dashboardDetails(el,delay);
      // Adjacent entrances overlap to keep the reveal continuous.
      delay+=110;
    }
  }
  document.addEventListener('tustask:dashboard-open',()=>{
    pending=!dashboard.querySelector('.vt-stats');
    if(!pending)play();
  });
  document.addEventListener('tustask:dashboard-ready',()=>{
    toggle();
    if(pending&&!dashboard.hidden){pending=false;play();}
  });
  new MutationObserver(()=>{
    if(dashboard.hidden){pending=false;cancel();}
  }).observe(dashboard,{attributes:true,attributeFilter:['hidden']});
  reduced.addEventListener('change',()=>{if(reduced.matches){cancel();motion.dashboardStart();}});
})();
