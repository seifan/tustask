/* Chunked chat uploads and downloads. Files never have a public address. */
(function(root){
'use strict';
const RASTER=['image/jpeg','image/png','image/gif','image/webp'];
const uuid=()=>root.crypto.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=root.crypto.getRandomValues(new Uint8Array(1))[0]&15;return (c==='x'?r:(r&3|8)).toString(16);});
function base64(blob){return new Promise((resolve,reject)=>{
 const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',',2)[1]||'');
 reader.onerror=()=>reject(Error('خواندن فایل انجام نشد.'));reader.readAsDataURL(blob);
});}
const bytes=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
async function thumbnail(file){
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();image.src=url;await image.decode();
  const w=image.naturalWidth,h=image.naturalHeight;if(!w||!h||w*h>50000000)return null;
  const scale=Math.min(1,480/Math.max(w,h)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
  const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(image,0,0,canvas.width,canvas.height);
  for(const quality of [.8,.6,.4]){const data=canvas.toDataURL('image/jpeg',quality).split(',')[1];if(data.length<=90000)return data;}
  return null;
 }catch{return null;}finally{URL.revokeObjectURL(url);}
}
// A dropped connection is retried; the same key lets the server continue instead of starting again.
async function steady(run,cancelled,item){
 for(let attempt=0;;attempt++){
  if(cancelled())throw Error('cancelled');
  let timer=0;
  try{
   // A stalled request must not hold up the files waiting behind it.
   return await Promise.race([run(),new Promise((_,reject)=>{item.cancel=()=>reject(Error('cancelled'));timer=setTimeout(()=>reject(Error('ارتباط هنگام ارسال فایل قطع شد.')),120000);})]);
  }catch(error){
   if(attempt>=2||(error.status&&error.status<500&&error.status!==409)||cancelled())throw error;
   await new Promise(done=>setTimeout(done,800*(attempt+1)));
  }finally{clearTimeout(timer);}
 }
}
async function upload(request,room,item,progress){
 const cancelled=()=>item.cancelled,file=item.file;
 const start=await steady(()=>request('upload_start',{room,upload_key:item.key,name:file.name,size:file.size}),cancelled,item);
 item.id=start.file_id;
 if(!start.ready){
  const count=Math.ceil(file.size/start.chunk);
  for(let seq=Math.min(start.next,count);seq<count;seq++){
   progress(seq/count);
   const data=await base64(file.slice(seq*start.chunk,(seq+1)*start.chunk));
   await steady(()=>request('upload_chunk',{file_id:item.id,seq,data}),cancelled,item);
  }
  progress(.98);
  const thumb=root.TusTaskChatCore.isImage(file.name)?await thumbnail(file):null;
  await steady(()=>request('upload_finish',{file_id:item.id,thumb}),cancelled,item);
 }
 progress(1);return item.id;
}
async function download(request,room,message_id,file,progress=()=>{}){
 const parts=[];let count=1,mime='';
 for(let seq=0;seq<count;seq++){
  const part=await request('file',{room,message_id,file_id:file.id,seq});
  parts.push(bytes(part.data));count=part.chunks;mime=part.mime;progress((seq+1)/count);
 }
 // Only plain pictures keep their type. Anything else must never open as a page of this site.
 return new Blob(parts,{type:RASTER.includes(mime)?mime:'application/octet-stream'});
}
function save(blob,name){
 const href=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=href;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),2000);
}
root.TusTaskChatFiles={uuid,upload,download,save};
})(window);
