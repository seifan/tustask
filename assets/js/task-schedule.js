// Due dates, reminders and priorities of personal tasks. No DOM access.
// Local values use 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:MM', so they sort as text.
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.TusTaskSchedule=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const DAY_START='09:00',MAX_REMINDERS=10;
  const PRIORITIES=[{id:0,name:'low',label:'پایین'},{id:1,name:'medium',label:'متوسط'},{id:2,name:'high',label:'بالا'},{id:3,name:'urgent',label:'فوری'}];
  const PRESETS=[{before:0,label:'در زمان موعد'},{before:5,label:'۵ دقیقه قبل'},{before:15,label:'۱۵ دقیقه قبل'},{before:30,label:'۳۰ دقیقه قبل'},{before:60,label:'۱ ساعت قبل'},{before:1440,label:'۱ روز قبل'}];
  const pad=n=>String(n).padStart(2,'0');
  const isObject=v=>!!v&&typeof v==='object';

  function parse(value){
    const m=/^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d))?/.exec(String(value||''));
    if(!m)return null;
    const d=new Date(+m[1],m[2]-1,+m[3],+(m[4]||0),+(m[5]||0));
    return d.getMonth()===m[2]-1&&d.getDate()===+m[3]?d:null;
  }
  const day=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const stamp=d=>day(d)+'T'+pad(d.getHours())+':'+pad(d.getMinutes());
  const time=value=>/[T ]\d\d:\d\d/.test(value||'')?value.slice(11,16):'';
  const join=(date,clock)=>date?date+(clock?'T'+clock:''):'';
  function dayFromNow(days,now=new Date()){return day(new Date(now.getFullYear(),now.getMonth(),now.getDate()+days));}
  // A due date without a time counts reminders from the start of the working day.
  function base(due){return due?parse(join(due.slice(0,10),time(due)||DAY_START)):null;}

  function resolve(reminder,due){
    if(!isObject(reminder))return '';
    if(typeof reminder.at==='string'){const d=parse(reminder.at);return d?stamp(d):'';}
    const from=base(due);
    if(!from||!Number.isFinite(reminder.before)||reminder.before<0)return '';
    from.setMinutes(from.getMinutes()-reminder.before);
    return stamp(from);
  }
  function times(due,reminders){
    return [...new Set((reminders||[]).map(r=>resolve(r,due)).filter(Boolean))].sort();
  }
  // Older clients only know reminderAt. When it no longer matches, their edit wins.
  function remindersOf(task){
    const list=Array.isArray(task.reminders)?task.reminders.filter(isObject):[];
    if((times(task.due_at,list)[0]||'')===(task.reminderAt||''))return list;
    return task.reminderAt?[{at:task.reminderAt}]:[];
  }
  const timesOf=task=>times(task.due_at,remindersOf(task));
  function same(a,b){return typeof a.at==='string'?a.at===b.at:a.before===b.before&&typeof b.at!=='string';}
  function add(list,reminder,index=-1){
    const next=list.filter((r,i)=>i===index||!same(r,reminder));
    if(index>=0){const at=next.indexOf(list[index]);next[at]=reminder;return next;}
    return next.length<MAX_REMINDERS?next.concat(reminder):next;
  }
  // Writes the schedule and the derived fields read by the server and older clients.
  function apply(task,due,reminders){
    const list=(reminders||[]).filter(r=>resolve(r,due));
    task.due_at=due||'';task.reminders=list;task.reminderAt=times(due,list)[0]||'';
    for(const key of ['reminderUtc','reminderUtcs','remindedAt','remindedUtc'])delete task[key];
    stampUtc(task);
    return task;
  }
  const utc=value=>{const d=parse(value);return d?d.toISOString():'';};
  function stampUtc(task){
    if(!task.reminderAt)return;
    if(!task.reminderUtc){const value=utc(task.reminderAt);if(value)task.reminderUtc=value;}
    if(!Array.isArray(task.reminders)||task.reminders.length<2)return;
    if(Array.isArray(task.reminderUtcs)&&task.reminderUtcs[0]===task.reminderUtc)return;
    const all=timesOf(task).map(utc);
    if(all.length>1)task.reminderUtcs=all;else delete task.reminderUtcs;
  }
  function nextReminder(task,now=new Date()){
    return timesOf(task).find(at=>parse(at)>now&&at>(task.remindedAt||''))||'';
  }
  function markReminded(task,at){task.remindedAt=at;task.remindedUtc=utc(at);}
  // The next copy of a repeating task keeps the same distances between its dates.
  function shift(task,from,to){
    const days=Math.round((Date.UTC(to.getFullYear(),to.getMonth(),to.getDate())-Date.UTC(from.getFullYear(),from.getMonth(),from.getDate()))/86400000);
    const move=value=>{const d=parse(value);if(!d)return '';d.setDate(d.getDate()+days);return time(value)?stamp(d):day(d);};
    return {due:move(task.due_at),reminders:remindersOf(task).map(r=>typeof r.at==='string'?{at:move(r.at)}:{before:r.before})};
  }
  function isOverdue(task,now=new Date()){
    if(task.status==='done'||!task.due_at)return false;
    return time(task.due_at)?parse(task.due_at)<now:task.due_at.slice(0,10)<day(now);
  }
  const priority=value=>PRIORITIES[Math.min(3,Math.max(0,Math.trunc(Number(value))||0))];
  return {PRIORITIES,PRESETS,DAY_START,MAX_REMINDERS,parse,day,stamp,time,join,dayFromNow,resolve,times,remindersOf,timesOf,same,add,apply,stampUtc,nextReminder,markReminded,shift,isOverdue,priority};
});
