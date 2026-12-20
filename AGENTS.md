# UI review

- For any UI task, apply the `ui-ux-pro-max` skill and identify the requested screens and the existing preview before editing.
- Prefer a recognizable, relevant icon over visible text for familiar controls when the icon communicates the action clearly. Give icon-only buttons a Persian accessible name and tooltip. Keep visible text when an icon alone would be ambiguous.
- After completing UI research and before implementing its findings, delegate a read-only review to an independent UI agent. Have it check the proposed changes against the requested scope and flag shared components, CSS selectors, or cache behavior that could affect other screens.
- Before delivery, have the UI agent review the implementation and browser results against the baseline. Verify the changed flow and at least one adjacent screen on mobile and desktop. Fix regressions within scope and report any checks that could not be completed.
- Keep project UI work on `v2-development`. Changes to `main` or the production host require explicit user approval.
- Before any UI modification, visually inspect the applicable approved images in `vira-design/design-references/` and consult `DESIGN-SYSTEM.md` and `DESIGN-AUDIT.md`. Record the references and relevant deviations. Where no specific image exists, record the gap and use the approved shared shell. Seek owner approval for a new visual direction.
- Record functional tests, visual verification and release readiness separately. Code presence alone does not complete a phase. Keep `MASTER_ROADMAP.md` authoritative for phase order and `PROGRESS.md` current for verified results.

# Token-Efficient Development

اصل اجرایی: Minimum Context, Minimum Changes, Maximum Reliability.

## مدیریت Context

- فقط فایل‌های مرتبط را با جستجوی هدفمند پیدا و بررسی کن. فایل‌های طولانی را فقط در محدودهٔ لازم بخوان.
- کل پروژه، اطلاعات و تصمیمات قبلی را بدون ضرورت دوباره بررسی نکن.

## مدیریت تغییرات

- فقط تغییرات مرتبط با درخواست فعلی را اعمال کن. از بازنویسی کامل، بازآرایی غیرضروری و تغییر بی‌دلیل قابلیت‌های سالم خودداری کن.
- قابلیت خارج از محدوده اضافه نکن. وابستگی جدید فقط در صورت ضرورت مجاز است.

## مستندات

- AGENTS.md قوانین دائمی، ARCHITECTURE.md معماری و تصمیمات فنی، PROGRESS.md وضعیت و کارهای انجام‌شده و باقی‌مانده، و TASKS.md وظایف و اولویت‌ها را ثبت می‌کنند.
- مستندات را کوتاه، دقیق و بدون تکرار نگه دار. در پایان هر مرحله فقط بخش‌های تغییرکرده را به‌روزرسانی کن.

## پاسخ‌ها

- پاسخ را کوتاه نگه دار. کد کامل فایل‌ها، توضیح غیرضروری پیش از اجرا و تکرار تصمیمات قبلی را حذف کن.
- برای تغییر جزئی تأیید نگیر. فقط برای مانع اساسی یا تصمیم مهم سؤال بپرس.

## تست‌ها

- ابتدا تست مرتبط را اجرا کن و پس از تکمیل هر ماژول تست یکپارچه انجام بده.
- از GitHub Actions برای تست خودکار استفاده کن. تست‌های سنگین یا موفق را بی‌دلیل تکرار نکن و در صورت شکست فقط بخش مرتبط لاگ را بخوان.

## مراحل توسعه

- پروژه را به ماژول‌های مستقل تقسیم کن. هر بار یک وظیفه را پس از بررسی وضعیت همان وظیفه انجام بده.
- پس از تکمیل و تست، تغییرات را ثبت کن. با اتمام محدوده متوقف شو و بدون دستور کاربر توسعهٔ قابلیت دیگری را آغاز نکن.

## گزارش پایان مرحله

- حداکثر ۱۵۰ کلمه، مگر در صورت ضرورت. فقط تغییرات، فایل‌ها، نتیجهٔ تست، مشکلات باقی‌مانده و شناسهٔ Commit را گزارش کن.

## محدودیت‌های پروژه

- فقط در شاخهٔ v2-development تغییر بده. شاخهٔ main و هاست اصلی را تغییر نده.
- داده‌های کاربران، امنیت، پایداری و معماری و طراحی مورد توافق ViraTask را حفظ کن.

## جزئیات پروژه و پومودورو

- مرجع دسکتاپ `vira-design/design-references/Teal Persian Project Dashboard-1.png` و مرجع موبایل `vira-design/design-references/ViraTask Project Details Dashboard-2.png` است.
- از `icons/pomodoro-icon-192.png` و کنترل‌های مشترک `focus-ui.js` استفاده کنید.
- All Pomodoro-specific launch actions must use the approved Pomodoro logo. Generic timer icons must not replace the official Pomodoro visual identifier.
