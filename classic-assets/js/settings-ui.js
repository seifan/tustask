(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.TusTaskSettings=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const themes=[['','پیش‌فرض دستگاه','system'],['light','روشن','light'],['dark','تاریک','dark']];
  function mount(ctx){
    const d=ctx.panel.ownerDocument||document;
    const e=(tag,cls,text)=>{const n=d.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
    const action=(text,fn,cls='')=>{const b=e('button','ts-settings-action '+cls,text);b.type='button';b.onclick=async()=>{if(!ctx.active())return;b.disabled=true;try{await fn(b);}catch(error){notify(error.message||'عملیات انجام نشد.',true);}finally{b.disabled=false;}};return b;};
    const icon=name=>{const i=e('span','ts-settings-icon');i.append(ctx.icon(name));return i;};
    const page=e('div','ts-settings');page.dir='rtl';
    const notify=(message,error=false)=>{notice.textContent=message;notice.dataset.error=String(error);};
    const notice=e('div','ts-settings-notice');notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
    const grid=e('div','ts-settings-grid');
    function card(title,iconName){
      const section=e('section','ts-settings-card');
      const head=e('header','ts-settings-card-head');head.append(icon(iconName),e('h3','',title));section.append(head);grid.append(section);return section;
    }
    function row(section,title,detail,control){
      const line=e('div','ts-settings-row'),copy=e('div','ts-settings-copy');copy.append(e('strong','',title),e('small','',detail));line.append(copy);if(control)line.append(control);section.append(line);return line;
    }
    const account=e('section','ts-settings-profile');
    function portrait(){const a=ctx.avatar()||e('span','ts-settings-avatar',String(ctx.account||'؟').slice(0,1).toUpperCase());a.classList.add('ts-settings-avatar');return a;}
    let avatar=portrait();
    const identity=e('div','ts-settings-identity');identity.append(e('span','ts-settings-sub','حساب کاربری'),e('h3','',ctx.account||'پیش‌نمایش'));
    const avatarActions=e('div','ts-avatar-actions');
    const avatarInput=e('input','ts-settings-file');avatarInput.type='file';avatarInput.accept='image/jpeg,image/png,image/webp';avatarInput.hidden=true;
    const choose=action('تغییر عکس',()=>avatarInput.click(),'ts-avatar-choose');
    const remove=action('حذف عکس',async()=>{if(ctx.confirm('عکس شخصی از حساب حذف شود؟')){await ctx.removeAvatar();notify('عکس پروفایل حذف شد.');}},'ts-avatar-remove');
    const refreshPortrait=()=>{const replacement=portrait();avatar.replaceWith(replacement);avatar=replacement;remove.hidden=!ctx.hasAvatar?.();};
    remove.hidden=!ctx.hasAvatar?.();
    avatarActions.append(choose,remove,avatarInput);
    if(ctx.chooseAvatar){identity.append(avatarActions,e('small','ts-settings-sub','JPG، PNG یا WebP · حداکثر ۸ مگابایت'));}
    if(!ctx.signedIn){choose.disabled=true;remove.disabled=true;}
    avatarInput.onchange=async()=>{const file=avatarInput.files?.[0];avatarInput.value='';if(!file||!ctx.active())return;choose.disabled=true;remove.disabled=true;
      try{await ctx.chooseAvatar(file);if(ctx.active())notify('عکس پروفایل ذخیره شد.');}catch(error){if(ctx.active())notify(error.message,true);}finally{choose.disabled=!ctx.signedIn;remove.disabled=!ctx.signedIn;}
    };
    ctx.watchAvatar?.(refreshPortrait);
    const emailPanel=e('div','ts-settings-email');
    if(ctx.signedIn){ctx.emailAccount(emailPanel);}else emailPanel.append(e('p','','برای مدیریت ایمیل وارد حساب شوید.'));
    account.append(avatar,identity,emailPanel);page.append(account,notice,grid);
    const appearance=card('ظاهر و نمایش','settings'), themeChoices=e('div','ts-theme-choices');
    const themeButtons=[];
    for(const [value,label,kind] of themes){
      const b=action('',async()=>{await ctx.setTheme(value);updateTheme();});
      b.classList.add('ts-theme-choice');b.dataset.themeChoice=value;b.setAttribute('aria-label',label);
      const thumbnail=e('span','ts-theme-thumbnail '+kind),mini=e('span','ts-theme-mini');
      mini.append(e('i'),e('i'),e('i'));thumbnail.append(e('span','ts-theme-sidebar'),mini);
      b.append(thumbnail,e('span','ts-theme-label',label));themeChoices.append(b);themeButtons.push(b);
    }
    const updateTheme=()=>themeButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.themeChoice===ctx.getTheme())));
    appearance.append(e('p','ts-settings-sub','پوسته دلخواه برنامه را انتخاب کنید.'),themeChoices);updateTheme();
    if (ctx.template) {
    const templateOptions=e('div','ts-template-options');
    const templateButtons=[];
    let selected=ctx.template.read();
    const updateTemplate=()=>templateButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.template===selected)));
    for(const [value,label] of [['modern','قالب جدید'],['classic','قالب کلاسیک'],['glass','قالب شیشه‌ای']]){
      const choice=action(label,()=>{selected=value;if(value!=='glass')ctx.template.save(value);updateTemplate();});
      choice.dataset.template=value;templateButtons.push(choice);templateOptions.append(choice);
    }
    updateTemplate();
    appearance.append(e('h4','','قالب برنامه'),templateOptions,action('ذخیره قالب',()=>{
      ctx.template.save(selected);
      notify('قالب برنامه ذخیره شد.');
    },'pref-primary'));
    if(ctx.template.current()==='glass'){
      const palette=e('div','glass-palette');
      const input=e('input');input.type='color';input.value=ctx.template.getColor();
      input.setAttribute('aria-label','رنگ دلخواه قالب شیشه‌ای');
      const buttons=[];
      const update=()=>buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.color===ctx.template.getColor())));
      for(const [label,color] of [['زمردی','#008c65'],['آبی','#2563eb'],['فیروزه‌ای','#008d83'],['یاسی','#7855bd'],['کهربایی','#a65c00']]){
        const b=action(label,()=>{ctx.template.setColor(color);input.value=color;update();});
        b.dataset.color=color;b.style.setProperty('--swatch',color);buttons.push(b);palette.append(b);
      }
      input.oninput=()=>{ctx.template.setColor(input.value);update();};palette.append(input);update();
      appearance.append(e('h4','','رنگ قالب شیشه‌ای'),palette);
    }
    }
    const security=card('حساب و امنیت','team');
    row(security,'بازیابی رمز عبور','ارسال لینک به ایمیل تأییدشده حساب',action('بازیابی رمز',ctx.resetPassword));
    row(security,'نشست فعلی','خروج از حساب در همین دستگاه',action('خروج از حساب',()=>{if(ctx.confirm('از حساب کاربری خارج شوید؟'))ctx.logout();},'ts-danger'));
    const alerts=card('اعلان‌ها و تمرکز','activity');
    const alertState=e('small','ts-settings-sub');
    const refreshAlerts=()=>{const s=ctx.notifications();alertState.textContent=s.description;};
    const alertControl=action('تنظیم اعلان‌ها',async()=>{await ctx.enableAlerts();refreshAlerts();});
    row(alerts,'یادآوری وظایف','اعلان‌های مرورگر برای موعدهای ثبت‌شده',alertControl);
    alerts.append(alertState);refreshAlerts();
    row(alerts,'پومودورو','مدت جلسات تمرکز، استراحت و تاریخچه',action('تنظیم تایمر',ctx.openFocus));
    const data=card('داده‌ها و همگام‌سازی','reports');
    const syncState=e('small','ts-settings-sub ts-sync-state');
    const refreshSync=()=>{const s=ctx.syncState();syncState.textContent=s.label;syncState.dataset.state=s.state;};
    const syncButton=action('همگام‌سازی',async()=>{try{notify('در حال بررسی ارتباط و داده‌ها…');await ctx.sync();if(ctx.active()){refreshSync();notify(ctx.syncState().label);}}catch(error){notify(error.message,true);}});
    row(data,'همگام‌سازی وظایف شخصی','ارسال تغییرات محلی و دریافت داده از سرور',syncButton);data.append(syncState);refreshSync();
    const exportBtn=action('دریافت فایل',()=>{ctx.exportBackup();notify('فایل پشتیبان وظایف شخصی آماده شد.');});
    row(data,'نسخه پشتیبان شخصی','خروجی JSON از وظایف و دسته‌بندی‌ها',exportBtn);
    const file=e('input','ts-settings-file');file.type='file';file.accept='.json,application/json';file.hidden=true;
    const importBtn=action('انتخاب فایل',()=>file.click());
    file.onchange=async()=>{const f=file.files?.[0];file.value='';if(!f||!ctx.active())return;
      try{if(f.size>2004096)throw Error('حجم فایل بیش از حد مجاز است.');const raw=await f.text();if(!ctx.active())return;
        const preview=ctx.inspectBackup(raw);
        if(!ctx.confirm('افزودن '+Number(preview.added).toLocaleString('fa-IR')+' وظیفه جدید؟ وظایف موجود جایگزین نمی‌شوند.'))return;
        if(!ctx.active())return;const result=ctx.restoreBackup(raw);notify(Number(result.added).toLocaleString('fa-IR')+' وظیفه اضافه شد؛ موارد موجود حفظ شدند.');refreshSync();
      }catch(error){notify(error.message,true);}
    };
    row(data,'بازیابی فایل پشتیبان','افزودن موارد جدید بدون جایگزینی وظایف موجود',importBtn);data.append(file);
    for(const b of [syncButton,exportBtn,importBtn])if(!ctx.signedIn){b.disabled=true;b.title='ابتدا وارد حساب شوید.';}
    const help=card('راهنمای برنامه','home');help.classList.add('ts-settings-full');
    row(help,'ارتباط با پشتیبانی','ارسال پیام و گزارش مشکل',action('تماس با پشتیبانی',ctx.support));
    row(help,'TusTask','مدیریت وظایف و پروژه‌ها');
    ctx.panel.append(page);
    return page;
  }
  return {mount,themes};
});
