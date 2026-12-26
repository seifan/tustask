(function () {
  'use strict';
  const dialog = document.createElement('dialog');
  dialog.id = 'emailDialog';
  dialog.setAttribute('aria-labelledby', 'emailDialogTitle');
  dialog.innerHTML =
    '<h2 id="emailDialogTitle"></h2><p id="emailDialogHelp"></p>' +
    '<form id="emailDialogForm">' +
      '<label id="emailAddressField">ایمیل<input id="emailAddress" type="email" dir="ltr" autocomplete="email" maxlength="190"></label>' +
      '<label id="emailPasswordField"><span id="emailPasswordLabel"></span><input id="emailPassword" type="password" autocomplete="new-password"></label>' +
      '<label id="emailConfirmField">تکرار رمز جدید<input id="emailConfirm" type="password" autocomplete="new-password"></label>' +
      '<p id="emailMessage" class="email-message" role="status" aria-live="polite"></p>' +
      '<div class="email-actions"><button id="emailSubmit" class="add" type="submit">ادامه</button></div>' +
    '</form>' +
    '<button id="emailClose" class="alt" type="button">بستن</button>';
  document.body.append(dialog);
  const get = id => document.getElementById(id);
  const form = get('emailDialogForm');
  const address = get('emailAddress');
  const password = get('emailPassword');
  const confirm = get('emailConfirm');
  const message = get('emailMessage');
  const submit = get('emailSubmit');
  const close = get('emailClose');
  let mode = '', linkToken = '', generation = 0;
  const copy = {
    signup: ['ساخت حساب', 'لینک تأیید را به ایمیلت بفرست تا رمز حساب را تعیین کنی.'],
    reset: ['بازیابی رمز', 'ایمیل تأییدشده حساب را وارد کن.'],
    change: ['تأیید یا تغییر ایمیل', 'ایمیل مقصد و رمز فعلی حساب را وارد کن.'],
    finish_signup: ['تأیید ایمیل و ساخت حساب', 'برای ساخت حساب یک رمز جدید تعیین کن.'],
    finish_reset: ['تعیین رمز جدید', 'رمز جدید حساب را وارد کن.'],
    finish_change: ['تأیید ایمیل حساب', 'برای ثبت ایمیل، رمز فعلی حساب را وارد کن.']
  };
  const errors = {
    email: 'ایمیل معتبر وارد کن.',
    bad_login: 'رمز فعلی درست نیست.',
    closed: 'ساخت حساب جدید بسته است.',
    email_token: 'لینک نامعتبر یا منقضی شده است. دوباره درخواست بده.',
    password_policy: 'رمز باید بین ۸ تا ۷۲ بایت باشد.',
    rate_limit: 'تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کن.',
    email_unavailable: 'ارسال ایمیل روی سرور هنوز تنظیم نشده است.',
    auth: 'دوباره وارد حساب شو.'
  };
  const invalidFields = {
    email: [address], bad_login: [password], password_policy: [password]
  };
  function say(text, success, invalid = []) {
    [address, password, confirm].forEach(field =>
      field.setAttribute('aria-invalid', String(invalid.includes(field))));
    message.textContent = text;
    message.dataset.success = success ? 'true' : 'false';
  }
  function open(next, initial, tokenValue) {
    generation++;
    mode = next;
    linkToken = tokenValue || '';
    form.reset();
    const finish = next.startsWith('finish_');
    const change = next === 'change';
    get('emailDialogTitle').textContent = copy[next][0];
    get('emailDialogHelp').textContent = copy[next][1];
    get('emailAddressField').hidden = finish;
    address.required = !finish;
    address.value = initial || '';
    get('emailPasswordField').hidden = !finish && !change;
    get('emailPasswordLabel').textContent = change || next === 'finish_change' ? 'رمز فعلی' : 'رمز جدید';
    password.autocomplete = change || next === 'finish_change' ? 'current-password' : 'new-password';
    password.required = finish || change;
    const newPassword = next === 'finish_signup' || next === 'finish_reset';
    get('emailConfirmField').hidden = !newPassword;
    confirm.required = newPassword;
    submit.textContent = finish ? 'ثبت' : 'ارسال ایمیل';
    submit.disabled = false;
    form.hidden = false;
    say('', false);
    if (!dialog.open) dialog.showModal();
    (finish ? password : address).focus();
  }
  form.addEventListener('input', () => { if (!submit.disabled) say('', false); });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => {
    if (submit.disabled) event.preventDefault();
  });
  dialog.addEventListener('close', () => {
    generation++;
    linkToken = '';
    password.value = '';
    confirm.value = '';
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const current = generation;
    const finish = mode.startsWith('finish_');
    if ((mode === 'finish_signup' || mode === 'finish_reset') && password.value !== confirm.value) {
      say('تکرار رمز با رمز جدید یکسان نیست.', false, [confirm]);
      return;
    }
    const action = finish ? 'email_complete' :
      mode === 'signup' ? 'register' : mode === 'reset' ? 'email_reset_request' : 'email_change_request';
    const data = finish ? {token_email: linkToken, password: password.value} :
      {email: address.value.trim(), password: password.value};
    submit.disabled = true;
    close.disabled = true;
    say('در حال انجام…', true);
    try {
      const result = await api(action, data);
      if (current !== generation) return;
      if (!result.ok) {
        say(errors[result.j.error] || 'درخواست انجام نشد. دوباره تلاش کن.', false, invalidFields[result.j.error]);
        return;
      }
      password.value = '';
      confirm.value = '';
      if (finish) {
        linkToken = '';
        form.hidden = true;
        get('emailDialogHelp').textContent = result.j.kind === 'reset' ?
          'رمز تغییر کرد. با رمز جدید وارد شو.' : 'ایمیل با موفقیت تأیید شد.';
        if (token && (result.j.kind === 'reset' || result.j.kind === 'change')) {
          try {
            const status = await api('email_status');
            if (status.status === 401) logout(true);
          } catch (_) {}
        }
      } else {
        say('اگر درخواست قابل انجام باشد، لینک به این ایمیل ارسال می‌شود. پوشه هرزنامه را هم بررسی کن.', true);
        submit.textContent = 'ارسال دوباره';
      }
    } catch (_) {
      if (current === generation) say('اتصال به سرور برقرار نشد.', false);
    } finally {
      if (current === generation) {
        submit.disabled = false;
        close.disabled = false;
      }
    }
  });
  get('bReg').addEventListener('click', () => open('signup', get('em').value.trim()));
  get('bForgot').addEventListener('click', () => open('reset', get('em').value.trim()));
  window.ViraEmailAccount = function (profile) {
    if (previewMode || !token) return;
    const status = document.createElement('p');
    status.textContent = 'در حال دریافت وضعیت ایمیل…';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'alt';
    button.textContent = 'تأیید یا تغییر ایمیل';
    button.addEventListener('click', () => open('change', email || ''));
    profile.append(status, button);
    api('email_status').then(result => {
      status.textContent = result.ok ? (result.j.verified ? 'ایمیل تأیید شده است.' : 'ایمیل هنوز تأیید نشده است.') :
        'وضعیت ایمیل در دسترس نیست.';
    }).catch(() => { status.textContent = 'وضعیت ایمیل در دسترس نیست.'; });
  };
  const params = new URLSearchParams(location.hash.slice(1));
  const kind = params.get('email-action');
  if (['signup', 'reset', 'change'].includes(kind)) {
    const value = params.get('token') || '';
    history.replaceState(null, '', location.pathname + location.search);
    if (/^[a-f0-9]{64}$/.test(value)) open('finish_' + kind, '', value);
    else {
      dialog.showModal();
      get('emailDialogTitle').textContent = 'لینک نامعتبر';
      get('emailDialogHelp').textContent = errors.email_token;
      form.hidden = true;
    }
  }
})();
