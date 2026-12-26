// Presentation only. Classic rendering, data, drag handlers and navigation stay in place.
(function () {
  if (document.documentElement.dataset.appTemplate!=='glass' || window.TusTaskGlassMotion?.enabled) return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const running=new Set();
  let timer;
  function stop(){
    for(const animation of running) animation.cancel();
    running.clear();
  }
  function animate(el,frames,options){
    if (!el.animate) return;
    const animation=el.animate(frames,options);
    running.add(animation);
    animation.finished.then(()=>running.delete(animation),()=>running.delete(animation));
  }
  function play(){
    if(reduced.matches) return;
    stop();
    const app=document.querySelector('#app:not([hidden])');
    if(!app) return;
    const visible=el=>el.getClientRects().length>0 && !el.closest('[hidden]');
    const panels=[...app.querySelectorAll(
      '.vt-stat,.vt-panel,.project-card,.team-card,.workspace-section,.project-sheet,.project-gantt-scroll'
    )].filter(visible).filter(el=>!el.parentElement.closest('.vt-panel,.project-card,.team-card'));
    panels.forEach((el,i)=>animate(el,
      [{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],
      {duration:500,delay:Math.min(i*55,320),easing:'cubic-bezier(.22,1,.36,1)',fill:'backwards'}));
    [...app.querySelectorAll('.vt-week-day i,.vt-bar i')].filter(visible).forEach((el,i)=>
      animate(el,el.closest('.vt-week-day') ?
        [{transform:'scaleY(0)',transformOrigin:'bottom'},{transform:'scaleY(1)',transformOrigin:'bottom'}] :
        [{transform:'scaleX(0)',transformOrigin:'right'},{transform:'scaleX(1)',transformOrigin:'right'}],
        {duration:760,delay:Math.min(i*40,280),easing:'ease-out',fill:'backwards'}));
    [...app.querySelectorAll('.project-gantt-bar')].filter(visible).forEach((el,i)=>
      animate(el,[{clipPath:'inset(0 0 0 100%)'},{clipPath:'inset(0 0 0 0)'}],
        {duration:620,delay:Math.min(i*35,250),easing:'ease-out',fill:'backwards'}));
  }
  function schedule(){clearTimeout(timer);timer=setTimeout(()=>requestAnimationFrame(play),100);}
  // React to page visibility and dashboard replacement, avoiding live data updates.
  const observer=new MutationObserver(records=>{
    if(records.some(r=>r.type==='attributes' &&
      (r.target.id==='app' || r.target.parentElement?.id==='app') ||
      r.type==='childList' && [...r.addedNodes].some(n=>n.nodeType===1 &&
        (n.classList.contains('vt-dash') || n.classList.contains('vt-dash-grid'))))) schedule();
  });
  const app=document.querySelector('#app');
  if(app) observer.observe(app,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-vt-route],[role="tab"],.tabbar button,.project-stage-subtask-toggle')) schedule();
  });
  reduced.addEventListener('change',()=>{if(reduced.matches)stop();});
  schedule();
})();
