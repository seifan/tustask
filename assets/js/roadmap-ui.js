// Roadmap design: colours by category and project, the phase timeline and the week strip.
// The first part is free of DOM access and tested in Node; chart() builds elements.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.TusTaskRoadmap=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const HUES=7,DAY=864e5,PROJECT_ORDER=[0,4,3,5,1,2,6];
  const fold=value=>String(value||'').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,'').toLowerCase();
  const digits=value=>String(value).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
  const pad=n=>String(n).padStart(2,'0');
  const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const dayOf=value=>/^\d{4}-\d\d-\d\d/.test(value||'')?String(value).slice(0,10):'';
  // Day numbers in UTC, so a daylight-saving change never shifts a bar.
  const number=value=>Math.round(Date.parse(dayOf(value)+'T00:00:00Z')/DAY);
  const fromNumber=n=>new Date(n*DAY).toISOString().slice(0,10);
  const addDays=(value,count)=>fromNumber(number(value)+count);
  const jalali=(value,options)=>new Intl.DateTimeFormat('fa-IR-u-ca-persian',{timeZone:'UTC',...options}).format(new Date(dayOf(value)+'T12:00:00Z'));
  const dayMonth=value=>jalali(value,{day:'numeric'})+' '+jalali(value,{month:'long'});

  const projectHue=id=>'var(--c'+PROJECT_ORDER[Math.abs(Math.trunc(Number(id))||0)%HUES]+')';
  // A category keeps its colour while its place in the saved list stays the same.
  function categoryHue(names,name){
    const at=(names||[]).findIndex(item=>fold(item)===fold(name));
    return at<0?'var(--vt-muted)':'var(--c'+at%HUES+')';
  }
  const statusOf=value=>value==='done'||value==='doing'?value:'todo';

  // Reads the project_structure_get answer. Subtasks are part of their task's bar.
  function model(structure){
    const project=structure.project||{},tasks=(structure.tasks||[]).filter(task=>!task.parent_id);
    const people=(structure.assignment_members||[]).filter(member=>!Number(member.pending));
    const owners=id=>people.filter(member=>(structure.assignments||[]).some(link=>String(link.task_id)===String(id)&&String(link.user_id)===String(member.user_id)));
    const lane=(title,list,phase)=>{
      const items=list.map(task=>{
        const end=dayOf(task.effective_end||task.effective_start),start=dayOf(task.effective_start||task.effective_end);
        return {id:task.id,title:task.title,start:start<=end?start:end,end,status:statusOf(task.effective_status),owners:owners(task.id)};
      }).filter(task=>task.end).sort((a,b)=>a.start.localeCompare(b.start)||a.end.localeCompare(b.end));
      const starts=[...items.map(t=>t.start),dayOf(phase?.start_on)].filter(Boolean).sort(),ends=[...items.map(t=>t.end),dayOf(phase?.end_on)].filter(Boolean).sort();
      const done=list.filter(t=>statusOf(t.effective_status)==='done').length;
      const progress=phase?.progress!=null?Math.round(Number(phase.progress)):list.length?Math.round(done/list.length*100):0;
      const started=list.some(t=>statusOf(t.effective_status)!=='todo');
      return {title,tasks:items,start:starts[0]||'',end:ends.at(-1)||'',progress,total:list.length,done,current:started&&progress<100};
    };
    const phases=(structure.phases||[]).slice().sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0));
    const known=new Set(phases.map(phase=>String(phase.id)));
    const loose=tasks.filter(task=>!known.has(String(task.phase_id)));
    const lanes=phases.map(phase=>lane(phase.title,tasks.filter(task=>String(task.phase_id)===String(phase.id)),phase));
    if(loose.length)lanes.push(lane(phases.length?'بدون فاز':'مرحله‌ها',loose));
    const dates=lanes.flatMap(l=>[l.start,l.end]).concat(dayOf(project.start_on),dayOf(project.due_at)).filter(Boolean).sort();
    return {id:project.id,title:project.title,progress:Math.round(Number(project.progress)||0),start:dates[0]||'',end:dates.at(-1)||'',lanes,
      members:people};
  }
  // Tasks that overlap go to separate rows inside the lane, at most three.
  function rows(tasks,limit=3){
    const ends=[];
    return tasks.map(task=>{
      let at=ends.findIndex(end=>end<task.start);
      if(at<0)at=ends.length<limit?ends.length:ends.indexOf([...ends].sort()[0]);
      ends[at]=!ends[at]||task.end>ends[at]?task.end:ends[at];
      return at;
    });
  }
  // One scale for all projects. Very long plans show the part around today.
  function scale(models,today){
    const dates=models.flatMap(m=>[m.start,m.end]).filter(Boolean).sort();
    let from=number(dates[0]||addDays(today,-30)),to=number(dates.at(-1)||addDays(today,60))+1;
    const now=number(today);
    from=Math.min(from,now-3);to=Math.max(to,now+4);
    if(to-from<45)to=from+45;
    if(to-from>400){from=Math.max(from,now-150);to=Math.min(to,from+400);}
    const edge=Math.max(2,Math.round((to-from)*.02));from-=edge;to+=edge;
    const span=to-from,at=value=>(number(value)-from)/span*100;
    const months=[];
    for(let n=from;n<to;n++){
      const day=fromNumber(n);
      if(jalali(day,{day:'numeric'})==='۱'||n===from)months.push({day,at:(n-from)/span*100,label:jalali(day,{month:'long'})});
    }
    if(months[1]&&months[1].at<8)months.shift();
    const width=100/span;
    return {from:fromNumber(from),to:fromNumber(to),months,today:at(today)+width/2,
      box(start,end){
        const left=Math.max(0,at(start)),right=Math.min(100,at(end)+width);
        return right<=0||left>=100?null:{left,width:Math.max(right-left,.6)};
      }};
  }
  function week(today,offset){return Array.from({length:7},(_,i)=>addDays(today,offset+i));}
  // The offset that keeps the chosen day visible, moving by whole weeks from today.
  const weekOffset=(today,day)=>Math.floor((number(day)-number(today))/7)*7;

  function make(tag,className,text){const node=document.createElement(tag);if(className)node.className=className;if(text!=null)node.textContent=text;return node;}
  const percent=n=>digits(n)+'٪';
  // options: today, detail (one row per task), hue(model), avatar(member), open(model,taskId), loading(model)
  function chart(models,options){
    const axis=scale(models,options.today),box=make('div','rm-chart'+(options.detail?' rm-detail':''));
    const place=(node,area)=>{node.style.insetInlineStart=area.left+'%';node.style.width=area.width+'%';return node;};
    const line=()=>{const now=make('span','rm-now');now.style.insetInlineStart=axis.today+'%';return now;};
    const track=()=>{const node=make('div','rm-track');for(const month of axis.months)if(month.at>0){const rule=make('i','rm-rule');rule.style.insetInlineStart=month.at+'%';node.append(rule);}return node;};
    const head=make('div','rm-head'),months=make('div','rm-track');
    const step=Math.ceil(axis.months.length/8);
    axis.months.forEach((month,index)=>{
      if(index%step||month.at>95||Math.abs(month.at-axis.today)<7&&index)return;
      const label=make('span','rm-month',month.label);label.style.insetInlineStart=month.at+'%';months.append(label);
    });
    const now=make('span','rm-today',dayMonth(options.today));now.style.insetInlineStart=axis.today+'%';months.append(now);
    head.setAttribute('aria-hidden','true');head.append(make('span'),months);box.append(head);
    for(const project of models){
      const group=make('section','rm-project');group.style.setProperty('--h',options.hue(project));
      if(!options.detail){
        const title=make('header','rm-title'),name=make('h3'),open=make('button','',project.title);open.type='button';open.onclick=()=>options.open(project);
        name.append(open);title.append(name,make('b','rm-percent',percent(project.progress)));
        if(options.avatar&&project.members.length){
          const faces=make('span','rm-faces');
          for(const member of project.members.slice(0,5))faces.append(options.avatar(member));
          if(project.members.length>5)faces.append(make('span','rm-more','+'+digits(project.members.length-5)));
          title.append(faces);
        }
        group.append(title);
      }
      const bar=(task,row,count)=>{
        const area=axis.box(task.start,task.end);if(!area)return null;
        const node=place(make('span','rm-bar'),area);node.dataset.status=task.status;node.title=task.title+'، تا '+dayMonth(task.end);
        if(count>1){const tall=count===2?12:8;node.style.top=(6+row*(tall+2))+'px';node.style.height=tall+'px';}
        node.onclick=()=>options.open(project,task.id);return node;
      };
      for(const lane of project.lanes){
        const row=make('div','rm-lane'),name=make('span','rm-name',lane.title),track1=track();
        name.title=lane.title;
        if(lane.current)row.dataset.current='true';
        row.setAttribute('role','group');
        row.setAttribute('aria-label',[lane.title,percent(lane.progress),lane.start?dayMonth(lane.start)+' تا '+dayMonth(lane.end):'بدون تاریخ'].join('، '));
        const area=lane.start&&axis.box(lane.start,lane.end);
        if(!area)track1.append(make('span','rm-none','بدون تاریخ'));
        else if(options.detail||!lane.tasks.length||lane.tasks.length>12){
          const sum=place(make('span','rm-sum'),area);sum.style.setProperty('--p',lane.progress+'%');sum.title=lane.title+'، '+percent(lane.progress);track1.append(sum);
        }else{
          const at=rows(lane.tasks),count=Math.max(...at)+1;
          lane.tasks.forEach((task,index)=>{const node=bar(task,at[index],count);if(node)track1.append(node);});
        }
        track1.append(line());row.append(name,track1);group.append(row);
        if(!options.detail)continue;
        row.classList.add('rm-phase');
        for(const task of lane.tasks){
          const item=make('div','rm-lane'),open=make('button','rm-name',task.title),track2=track(),node=bar(task);
          open.type='button';open.title=task.title;open.onclick=()=>options.open(project,task.id);
          if(task.status==='doing')item.dataset.current='true';
          if(node)track2.append(node);track2.append(line());item.append(open,track2);group.append(item);
        }
      }
      if(!project.lanes.length)group.append(make('p','rm-empty',options.loading?.(project)||'هنوز مرحله‌ای زمان‌بندی نشده است.'));
      box.append(group);
    }
    const key=make('div','rm-key');
    for(const [status,label] of [['done','تکمیل شده'],['doing','در حال انجام'],['todo','در انتظار']]){
      const mark=make('i','rm-bar');mark.dataset.status=status;const item=make('span','',label);item.prepend(mark);key.append(item);
    }
    box.append(key);return box;
  }
  // The label of a day in the strip or a group heading.
  const dayName=(day,today)=>day===today?'امروز':day===addDays(today,1)?'فردا':day===addDays(today,-1)?'دیروز':jalali(day,{weekday:'long'});
  return {HUES,projectHue,categoryHue,model,rows,scale,week,weekOffset,addDays,dayOf,dayMonth,dayName,iso,jalali,digits,chart};
});
