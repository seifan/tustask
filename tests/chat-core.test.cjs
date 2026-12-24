const test=require('node:test'),assert=require('node:assert/strict'),C=require('../assets/js/chat-core.js');
const noon=new Date(2026,11,24,12).getTime()/1000;
const msg=(id,sender,at,extra={})=>({id,sender_id:sender,at,body:'م'+id,rev:id,reply:null,deleted:false,files:[],...extra});
test('merge applies edits, appends new messages and ignores rows outside the window',()=>{
 const list=[msg(10,1,noon),msg(11,2,noon,{reply:{id:10,body:'م10',deleted:false}})];
 let r=C.merge(list,[msg(10,1,noon,{rev:20,body:'تازه'}),msg(3,1,noon,{rev:21}),msg(12,2,noon,{rev:22})]);
 assert.deepEqual(r.messages.map(m=>m.id),[10,11,12]);assert.equal(r.messages[0].body,'تازه');assert.equal(r.messages[1].reply.body,'تازه');assert.deepEqual(r.added.map(m=>m.id),[12]);
 assert.equal(C.merge(r.messages,[msg(10,1,noon,{rev:5,body:'قدیمی'})]).messages[0].body,'تازه');
 r=C.merge(list,[msg(12,2,noon,{rev:22})],false);assert.deepEqual([r.messages.length,r.added.length],[2,0]);
});
test('layout groups by sender, time and day and draws one unread line',()=>{
 const rows=C.layout([msg(1,2,noon-86400),msg(2,2,noon),msg(3,2,noon+60),msg(4,2,noon+900),msg(5,1,noon+910)],1,2);
 assert.deepEqual(rows.map(r=>r.type),['day','message','day','message','unread','message','message','message']);
 assert.deepEqual(rows.filter(r=>r.message).map(r=>[r.first,r.last]),[[true,true],[true,false],[true,true],[true,true],[true,true]]);
 assert.equal(new Set(rows.map(r=>r.key)).size,rows.length);
 assert.ok(!C.layout([msg(9,1,noon)],1,2).some(r=>r.type==='unread'));
});
test('day labels are relative, then Jalali',()=>{
 assert.equal(C.dayLabel(noon,noon),'امروز');assert.equal(C.dayLabel(noon-86400,noon),'دیروز');
 assert.match(C.dayLabel(noon-86400*4,noon),/آذر|دی/);assert.match(C.dayLabel(noon-86400*500,noon),/۱۴۰/);
});
test('receipts need everyone else',()=>{
 const p=(id,delivered,read)=>({id,delivered,read}),m={id:5};
 assert.equal(C.receipt(m,[p(1,0,0),p(2,5,5),p(3,4,0)],1),'sent');assert.equal(C.receipt(m,[p(2,5,5),p(3,5,0)],1),'delivered');
 assert.equal(C.receipt(m,[p(2,5,5),p(3,9,9)],1),'read');assert.equal(C.receipt(m,[p(1,9,9)],1),'sent');
});
test('links and mentions are parsed without trusting other schemes',()=>{
 const t=C.tokens('ببین https://a.ir/x_(y)، و (http://b.ir). javascript:alert(1) @ali و x@ali',[{id:1,name:'ali'}]);
 assert.deepEqual(t.filter(x=>x.type==='link').map(x=>x.value),['https://a.ir/x_(y)','http://b.ir']);
 assert.equal(t.filter(x=>x.type==='mention').length,1);
 assert.equal(t.map(x=>x.value).join(''),'ببین https://a.ir/x_(y)، و (http://b.ir). javascript:alert(1) @ali و x@ali');
 assert.equal(C.tokens('https://').every(x=>x.type==='text'),true);assert.deepEqual(C.tokens(''),[]);
});
test('files and mention queries',()=>{
 assert.equal(C.checkFile({name:'گزارش.PDF',size:10}),'');
 for(const f of [{name:'a.svg',size:1},{name:'a.pdf.exe',size:1},{name:'a.pdf',size:0},{name:'a.pdf',size:C.MAX_BYTES+1}])assert.ok(C.checkFile(f));
 assert.deepEqual(C.mentionQuery('سلام @al',8),{start:5,query:'al'});assert.equal(C.mentionQuery('a@al',4),null);
 assert.equal(C.size(1536*1024),'۱٫۵ مگابایت');
});
