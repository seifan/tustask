// تنظیمات حساب، پوسته و پشتیبان‌گیری وظایف شخصی.
(function () {
'use strict';
const V2 = window.ViraV2;
const {button, node, panel, reset, select} = V2;
$('accountOpen').onclick = () => {
  reset('تنظیمات');
  panel.append(node('p','مدیریت حساب کاربری و ظاهر برنامه'));
  const profile=el('section',{class:'workspace-section'},[
    node('h3','حساب کاربری'),node('p',email||'پیش‌نمایش')
  ]);
  const theme = select('پوسته', [['','پیش‌فرض دستگاه'],['dark','تاریک'],['light','روشن']]);
  theme.value = document.documentElement.dataset.theme || '';
  theme.onchange = () => {
    if (theme.value) document.documentElement.dataset.theme = theme.value;
    else delete document.documentElement.dataset.theme;
    lset('viratask-theme', theme.value);
  };
  const appearance=el('section',{class:'workspace-section'},[
    node('h3','ظاهر و نمایش'),el('label',{},[node('span','پوسته'),theme])
  ]);
  const session=el('section',{class:'workspace-section'},[
    node('h3','نشست کاربری'),button('خروج از حساب',()=>$('bOut').click())
  ]);
  const backupStatus=node('p','فایل شامل وظایف شخصی و دسته‌بندی‌ها است؛ رمز عبور، توکن ورود، پروژه‌ها و جلسات تمرکز در آن قرار نمی‌گیرد.');
  const backupFile=el('input',{type:'file',accept:'.json,application/json','aria-label':'انتخاب فایل پشتیبان',hidden:''});
  const owner=previewMode?'preview':email;
  const download=button('دریافت پشتیبان وظایف شخصی',()=>{
    const contents=ViraPersonalBackup.encode(owner,packedTasks());
    const href=URL.createObjectURL(new Blob([contents],{type:'application/json'}));
    const a=el('a',{href,download:'viratask-personal-backup-'+new Date().toISOString().slice(0,10)+'.json'});
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(href),30000);
    backupStatus.textContent='فایل پشتیبان آماده دانلود است. آن را در جای امن نگه دارید.';
  });
  const restore=button('بازیابی وظایف از فایل',()=>backupFile.click());
  backupFile.addEventListener('change',async()=>{
    const file=backupFile.files[0];backupFile.value='';
    if(!file)return;
    try{
      if(file.size>2004096)throw Error('حجم فایل پشتیبان بیش از حد مجاز است.');
      const incoming=ViraPersonalBackup.decode(await file.text(),owner);
      if(owner!==(previewMode?'preview':email)||!previewMode&&!token)throw Error('نشست کاربری تغییر کرده است.');
      const merged=ViraPersonalBackup.merge(packedTasks(),incoming);
      if(!confirm(fa(merged.added)+' وظیفه جدید اضافه می‌شود؛ وظایف موجود بازنویسی نمی‌شوند. ادامه دهیم؟'))return;
      tasks=norm(merged.data);save(true);render();
      backupStatus.textContent=fa(merged.added)+' وظیفه بازیابی شد. '+fa(merged.skipped)+' وظیفه تکراری بدون تغییر ماند.';
    }catch(error){backupStatus.textContent=error.message||'بازیابی انجام نشد.';}
  });
  const backup=el('section',{class:'workspace-section'},[node('h3','پشتیبان‌گیری وظایف شخصی'),backupStatus,download,restore,backupFile]);
  panel.append(profile,appearance,backup,session);
};
const savedTheme = lget('viratask-theme');
if (savedTheme === 'dark' || savedTheme === 'light') document.documentElement.dataset.theme = savedTheme;
})();
