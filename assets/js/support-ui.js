(function () {
'use strict';
const dialog = $('supportDialog');
const adminControls = [$('supportAdmin'), $('supportDashboard')];
const errors = {
  rate_limit: 'تعداد پیام‌ها زیاد است. ساعتی دیگر دوباره تلاش کنید.',
  support_unavailable: 'پشتیبانی هنوز فعال نشده است.',
  bad_login: 'رمز فعلی مدیر صحیح نیست.',
  invalid_reset: 'رمز جدید باید ۱۲ تا ۷۲ بایت باشد و برای حساب دیگری ثبت شود.',
  forbidden: 'دسترسی به پنل پشتیبانی ندارید.',
  auth: 'برای ادامه دوباره وارد شوید.'
};
async function request(action, data) {
  const session = token;
  const result = await api('support_' + action, data);
  if (action !== 'submit' && session !== token) throw new Error(errors.auth);
  if (!result.ok) throw new Error(errors[result.j.error] || 'عملیات انجام نشد. دوباره تلاش کنید.');
  return result.j;
}
function close() {
  dialog.close();
}
dialog.addEventListener('close', () => {
  if (location.hash === '#support') history.replaceState(null, '', location.pathname + location.search);
});
function button(text, action) {
  return el('button', {class:'alt', type:'button', text, onclick:action});
}
function start(title) {
  dialog.classList.remove('support-compose');
  dialog.replaceChildren(el('h2', {id:'supportTitle',text:title}), button('بستن',close));
  if (!dialog.open) dialog.showModal();
}
function field(label, input) {
  return el('label', {}, [document.createTextNode(label),input]);
}
function form(fields, label, action) {
  const submit = el('button', {class:'add',type:'submit',text:label});
  const status = el('p', {class:'msg',role:'status'});
  const view = el('form', {}, [...fields,submit,status]);
  view.addEventListener('submit',async event => {
    event.preventDefault();
    submit.disabled = true;
    status.textContent = '';
    status.removeAttribute('data-success');
    try { await action(status); }
    catch (error) { status.textContent = error.message; }
    finally { submit.disabled = false; }
  });
  dialog.append(view);
}
function message() {
  dialog.classList.add('support-compose');
  dialog.replaceChildren(el('header', {}, [
    el('h2', {id:'supportTitle',text:'پیام به پشتیبانی'}),
    el('button', {class:'ghost',type:'button','aria-label':'بستن',text:'×',onclick:close})
  ]));
  const contact = el('input',{type:'text',required:'',maxlength:'190',autocomplete:'off',dir:'auto'});
  const text = el('textarea',{required:'',maxlength:'2000',rows:'5','aria-describedby':'supportMessageHint'});
  const hint = el('p',{id:'supportMessageHint',text:'در متن پیام رمز عبور ننویسید.'});
  form([field('ایمیل یا شماره تماس برای پاسخ',contact),field('متن پیام',text),hint],'ارسال پیام',async status => {
    const data = await request('submit',{contact:contact.value,message:text.value});
    status.setAttribute('data-success','');
    status.textContent = 'پیام ثبت شد. شمارهٔ ثبت: ' + fa(data.id) + '. پشتیبان می‌تواند از راه تماس ثبت‌شده با شما ارتباط بگیرد.';
    text.value = '';
  });
  if (!dialog.open) dialog.showModal();
}
let panelRequest = 0;
async function openAdmin(after=0,before=0) {
  const id = ++panelRequest;
  start('پنل مدیریت و پشتیبانی');
  try {
    const data = await request('list',{after,before});
    if (!dialog.open || id !== panelRequest) return;
    const users = el('section',{},[el('h3',{text:'کاربران'})]);
    const messages = el('section',{},[el('h3',{text:'پیام‌های دریافتی'})]);
    for (const user of data.users) {
      const row = el('article',{},[el('strong',{text:user.username+' '})]);
      if (user.id !== data.admin_id) row.append(button('بازنشانی رمز',() => resetPassword(user)));
      users.append(row);
    }
    if (after) users.append(button('ابتدای فهرست', () => openAdmin(0,before)));
    if (data.more_users) users.append(button('کاربران بعدی', () => openAdmin(data.users.at(-1).id,before)));
    for (const item of data.messages) {
      messages.append(el('article',{},[
        el('strong',{text:'#'+fa(item.id)+' · '+item.contact}),
        el('p',{text:item.message})
      ]));
    }
    if (!data.messages.length) messages.append(el('p',{text:'پیامی ثبت نشده است.'}));
    if (before) messages.append(button('جدیدترین پیام‌ها',() => openAdmin(after,0)));
    if (data.more_messages) messages.append(button('پیام‌های قدیمی‌تر',() => openAdmin(after,data.messages.at(-1).id)));
    dialog.append(users,messages);
  } catch (error) {
    if (dialog.open && id === panelRequest) dialog.append(el('p',{role:'status',text:error.message}));
  }
}
function resetPassword(user) {
  ++panelRequest;
  start('بازنشانی رمز '+user.username);
  dialog.append(button('بازگشت به کاربران',() => openAdmin()));
  const current = el('input',{type:'password',required:'',autocomplete:'current-password'});
  const password = el('input',{type:'password',required:'',minlength:'12',maxlength:'72',autocomplete:'new-password'});
  const confirm = el('input',{type:'password',required:'',autocomplete:'new-password'});
  form([field('رمز فعلی حساب مدیر',current),field('رمز جدید کاربر',password),field('تکرار رمز جدید',confirm)],'ثبت رمز و پایان نشست‌های قبلی',async status => {
    if (password.value !== confirm.value) throw new Error('تکرار رمز با رمز جدید یکسان نیست.');
    await request('reset',{user_id:user.id,admin_password:current.value,new_password:password.value});
    current.value = password.value = confirm.value = '';
    status.textContent = 'رمز جدید ثبت و نشست‌های قبلی کاربر بسته شدند.';
  });
}
async function refreshAccess() {
  ++panelRequest;
  for (const control of adminControls) control.hidden = true;
  if (dialog.open && location.hash !== '#support') close();
  if (!token || previewMode) return;
  try {
    const {admin} = await request('access');
    for (const control of adminControls) control.hidden = !admin;
  } catch {
    // The controls remain hidden when access cannot be verified.
  }
}
function followLink() {
  if (location.hash === '#support') message();
}
$('supportLink').addEventListener('click', event => {
  event.preventDefault();
  if (location.hash === '#support') followLink();
  else location.hash = 'support';
});
for (const control of adminControls) control.addEventListener('click',() => openAdmin());
window.addEventListener('hashchange',followLink);
document.addEventListener('viratask-session',refreshAccess);
refreshAccess();
followLink();
})();
