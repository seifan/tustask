(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else root.TusTaskProfileAvatar=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const maxBytes=8*1024*1024,types=['image/jpeg','image/png','image/webp'];
 function validFile(file){return Boolean(file&&types.includes(file.type)&&file.size>0&&file.size<=maxBytes);}
 function validBase64(s){return typeof s==='string'&&s.length>0&&s.length<=160000&&/^[A-Za-z0-9+/]+={0,2}$/.test(s);}
 async function encode(file){
   if(!validFile(file))throw Error('تصویر JPEG، PNG یا WebP با حجم حداکثر ۸ مگابایت انتخاب کنید.');
   const u=URL.createObjectURL(file);
   try{
      const image=new Image();image.src=u;await image.decode();
      const w=image.naturalWidth,h=image.naturalHeight;
      if(!w||!h||w*h>40000000)throw Error('ابعاد تصویر بیش از حد مجاز است.');
      const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
      const ctx=canvas.getContext('2d');if(!ctx)throw Error('پردازش تصویر در این مرورگر ممکن نیست.');
      ctx.fillStyle='#ffffff';ctx.fillRect(0,0,256,256);
      const crop=Math.min(w,h);ctx.drawImage(image,(w-crop)/2,(h-crop)/2,crop,crop,0,0,256,256);
      const uri=canvas.toDataURL('image/jpeg',.85),base64=uri.split(',')[1];
      if(!uri.startsWith('data:image/jpeg;base64,')||!validBase64(base64))throw Error('تصویر قابل ذخیره نیست.');
      return base64;
   } finally {URL.revokeObjectURL(u);}
 }
 function source(s){return validBase64(s)?'data:image/jpeg;base64,'+s:null;}
 return {validFile,validBase64,encode,source};
});
