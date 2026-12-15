# معماری ViraTask V2

- رابط نصب‌پذیر وب در index.html قرار دارد. projects-ui.js رابط پروژه، کار تیمی و گردش کار را مدیریت می‌کند.
- api.php نقطهٔ ورود PHP است و عملیات همکاری را به projects-api.php می‌سپارد. احراز هویت و مجوز عضویت در سرور بررسی می‌شوند.
- database/v2.sql جداول V2 را به پایگاه دادهٔ MySQL اضافه می‌کند. workspace_kinds نوع فضای مشترک را مشخص می‌کند.
- tests/router.php و tests/projects.mjs API چندکاربره را با دادهٔ آزمایشی بررسی می‌کنند. GitHub Actions تست‌های شاخهٔ v2-development را اجرا می‌کند.
