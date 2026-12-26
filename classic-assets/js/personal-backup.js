(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.ViraPersonalBackup=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const LIMIT=2000000;
  const isObject=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
  const bytes=s=>new TextEncoder().encode(s).length;
  function validate(document){
    if(!Array.isArray(document))throw Error('فهرست وظایف معتبر نیست.');
    const seen=new Set();let meta=false;
    for(const entry of document){
      if(!isObject(entry))throw Error('قالب وظیفه معتبر نیست.');
      if(entry._viratasksMeta===true){
        if(meta||!Array.isArray(entry.categories)||entry.categories.some(c=>typeof c!=='string'))throw Error('دسته‌بندی‌ها معتبر نیستند.');
        meta=true;continue;
      }
      const id=typeof entry.id==='string'||typeof entry.id==='number'?String(entry.id):'';
      if(!id||seen.has(id)||typeof entry.title!=='string')throw Error('شناسه یا عنوان وظیفه معتبر نیست.');
      if(entry.steps!==undefined&&(!Array.isArray(entry.steps)||entry.steps.some(s=>!isObject(s)||typeof s.text!=='string')))throw Error('مراحل وظیفه معتبر نیستند.');
      if(entry.cat!==undefined&&typeof entry.cat!=='string')throw Error('دسته وظیفه معتبر نیست.');
      if(entry.status!==undefined&&!['todo','doing','done'].includes(entry.status))throw Error('وضعیت وظیفه معتبر نیست.');
      // Preview imported content as ordinary data only; never execute scripts or accept arbitrary HTML.
      seen.add(id);
    }
    if(bytes(JSON.stringify(document))>LIMIT)throw Error('حجم وظایف بیش از حد مجاز سرور است.');
    return document;
  }
  function encode(owner,document,now=new Date()){
    validate(document);
    if(typeof owner!=='string'||!owner)throw Error('حساب کاربری مشخص نیست.');
    return JSON.stringify({format:'viratask-personal-backup',version:1,owner,created_at:now.toISOString(),data:document});
  }
  function decode(text,owner){
    if(typeof text!=='string'||bytes(text)>LIMIT+4096)throw Error('حجم فایل پشتیبان بیش از حد مجاز است.');
    let envelope;try{envelope=JSON.parse(text)}catch{throw Error('فایل JSON معتبر نیست.')}
    if(!isObject(envelope)||envelope.format!=='viratask-personal-backup'||envelope.version!==1)throw Error('نسخه فایل پشتیبان قابل شناسایی نیست.');
    if(envelope.owner!==owner)throw Error('فایل پشتیبان متعلق به این حساب نیست.');
    return validate(envelope.data);
  }
  function merge(current,incoming){
    validate(current);validate(incoming);
    const local=current.filter(x=>x._viratasksMeta!==true);
    const ids=new Set(local.map(x=>String(x.id)));
    const newTasks=incoming.filter(x=>x._viratasksMeta!==true&&!ids.has(String(x.id)));
    const categories=[...new Set([...current,...incoming].filter(x=>x._viratasksMeta===true).flatMap(x=>x.categories))];
    const data=local.concat(newTasks,[{_viratasksMeta:true,categories}]);
    validate(data);
    return {data,added:newTasks.length,skipped:incoming.filter(x=>x._viratasksMeta!==true).length-newTasks.length};
  }
  return {encode,decode,merge};
});
