# وضعیت توسعه

## وضعیت مخزن بر اساس GitHub — ۲۴ دسامبر ۲۰۲۶

- هر ۱۴ درخواست ادغام بسته و ادغام شده‌اند و Issue باز وجود ندارد. درخواست ۱۴ (۲۴ دسامبر) کارهای `v2-development` تا پیام‌های دسکتاپ (`48d8391`) را به `main` رساند.
- `v2-development` (`099780d`) فقط یک کامیت ادغام‌نشده در `main` (`9bc72de`) دارد: انیمیشن صفحهٔ ورود. ادغام آزمایشی آن فقط در `sw.js` تعارض دارد.
- آخرین اجرای CI هر دو شاخه موفق است. در درخواست ۱۴ آزمون API پیام‌ها و آزمون مرورگر آن با دادهٔ نمایشی گذشتند. وضعیت هاست اصلی بررسی نشده است.
- پیش از اصلاح، هر هشت اجرای CI این شاخه از `6cb6d25` تا `e36523f` شکست خوردند، چون SQL نصب و ارتقا هفت جدول و ده ستون مورد نیاز کد را نداشت.
- چیدمان ریشه مرتب شد: اسکریپت‌ها در `assets/js/`، سبک‌ها در `assets/css/` و ماژول‌های API در `lib/api/`. ۴۶ آزمون واحد، `tests/projects.mjs`، یادآوری‌ها و آزمون مرورگر تقویم و ارجاعات موفق بودند. `http-smoke`، `focus-api`، `personal-sync-api` و `team-management-completion` (ثبت‌نام با نام غیرایمیلی) و `mobile-task-editor` (نبود `#bPreview`) پیش از این تغییر هم ناموفق بودند.
- رفع شد: `database/008_project_structure.sql` به نصب و ارتقا و مهاجرت‌های ۰۰۶ و ۰۰۷ به ارتقا اضافه شدند. `tests/projects.mjs` با پوشش تازهٔ مرحله و دعوت مرحله، و `tests/reminders.php` روی MySQL 8.0 و MariaDB 11.4 گذشتند. CI اکنون طرح پایگاه را با `tools/check-database.php` بررسی می‌کند.
- ۴۶ آزمون واحد بدون پایگاه داده و `tests/task-tools.mjs` روی این شاخه به‌صورت محلی گذشتند. `tests/mobile-task-editor.test.cjs` به‌دلیل نصب نبودن Playwright اجرا نشد. آزمون‌های PHP، پایگاه داده و مرورگر در این بازبینی اجرا نشدند.
- درخواست ۱۰ (تقسیم `projects-ui.js`) در شاخهٔ `refactor/extract-inline-script` ادغام شد و به `main` نرسید. توضیح `workspace-core.js` و فایل‌های همراه آن در `CLAUDE.md` با کد فعلی مطابقت ندارد.
- رفع شد: `focus-api`، `personal-sync-api`، `team-management-completion` و `http-smoke` حساب آزمایشی را با `tests/test-account.mjs` می‌سازند. هر چهار آزمون می‌گذرند.
- رفع شد: قاعدهٔ «عضویت تیم فقط با پذیرش دعوت» (`79ec0f3`) که در انتقال `6cb6d25` حذف شده بود، در API و رابط تیم بازگردانده شد. `http-smoke` و همهٔ آزمون‌های API روی MariaDB محلی گذشتند. ساخت تیم، دعوت، لغو و پذیرش در مرورگر با عرض ۱۴۴۰ و ۳۹۰ بررسی شد؛ بازبینی مستقل رابط انجام نشده است. عضویت‌هایی که پیش از این اصلاح بدون رضایت ساخته شده‌اند تغییر نکرده‌اند.
- رفع شد: ویرایشگر پایدار وظیفه (`a9e67ae`) که در انتقال `6cb6d25` حذف شده بود بازگردانده شد: فرم تمام‌صفحه در موبایل، ذخیره در بالا، حفظ متن هنگام بازترسیم و پرسش پیش از بستن پیش‌نویس. وظیفهٔ تازهٔ تقویم که فقط یادآوری پیش‌فرض دارد پیش‌نویس حساب نمی‌شود. آزمون‌های مرورگر ویرایشگر، تقویم و ارجاعات و ذخیرهٔ واقعی روی سرور در موبایل و دسکتاپ گذشتند؛ بازبینی مستقل رابط و آزمون روی گوشی واقعی انجام نشده است.
- گام بعدی: آزمون زندهٔ پیام‌ها و آماده‌سازی مهاجرت‌های ۰۰۶ تا ۰۰۹ برای محیط مقصد.

- ترتیب فازها در [نقشهٔ راه محصول](MASTER_ROADMAP.md) نگهداری می‌شود. پیشنهاد فاز ۶ در انتظار تأیید است.
- کنترل نسخهٔ وظایف شخصی، ادغام تغییرات مستقل و بررسی تعارض پیش از ذخیره پیاده‌سازی شد.
- فاز ۵ حالت تمرکز اجرا شد. تایمرهای تمرکز و استراحت، توقف و ادامه، تنظیم مدت، اتصال به وظایف و تاریخچهٔ جلسه‌ها در دسترس‌اند.
- بازیابی پس از بارگذاری مجدد، رابط موبایل و دسکتاپ و ثبت امن و یکتای جلسه‌ها با دادهٔ آزمایشی بررسی شدند.
- فاز ۴ روی شاخهٔ v2-development پیاده‌سازی شد. ممیزی ۱۶ دسامبر اختلاف‌هایی با مراجع تأییدشده نشان داد که در [ممیزی طراحی](DESIGN-AUDIT.md) ثبت شده‌اند.
- آزمون مرورگر با دادهٔ مصنوعی در عرض‌های ۳۶۰ تا ۱۴۴۰ پیکسل، ایجاد و تکمیل وظیفه، مسیرهای پروژه و تیم، جست‌وجو، تقویم و تنظیم پوسته را پوشش داد.
- بررسی معماری فاز ۳ و آزمون محلی نمای دسکتاپ و موبایل انجام شد. مقایسهٔ Pomodoro به دسترسی سورس وابسته است.
- فاز ۱ مدیریت تیم پیاده‌سازی شد. تست یکپارچهٔ تیم و دسترسی روی MariaDB محلی با دادهٔ مصنوعی انجام شد.

- در شاخهٔ v2-development، دعوت اعضای تیم هنگام ساخت پروژه با دعوت بر اساس نام کاربری ادغام می‌شود. واگذاری پس از پذیرش دعوت فعال می‌شود.
- بررسی نحو PHP و JavaScript و تست یکپارچهٔ tests/projects.mjs روی MariaDB محلی با دادهٔ مصنوعی موفق بودند. آزمون کار تیمی مجوز دسترسی، بازگشت تراکنش و یکتایی دعوت را پوشش داد.
- API کار تیمی، جداول وابسته و تست‌های یکپارچه در شاخهٔ v2-development ثبت شدند.
- فرم پروژه انتخاب اعضای تیم، افزودن مرحله، مهلت شمسی، توضیحات و یک پیوست را پشتیبانی می‌کند. آزمون محلی هر سه عضو تیم طراحی سایت، واگذاری، مشاهدهٔ پروژه و بازیابی پیوست را تأیید کرد.

- رابط مدیریت تیم و گردش ساخت، عضویت، نقش‌ها و پیوند پروژه با دادهٔ آزمایشی در دسکتاپ و موبایل بررسی شدند. تصویر مستقل فرم و نمای دسکتاپ تیم در مراجع موجود نبود.

## بازبینی ۱۶ دسامبر ۲۰۲۶

- مبنای فازها [نقشهٔ راه](MASTER_ROADMAP.md) است. فاز ۶ فقط پیشنهاد معماری دارد. همگام‌سازی وظایف و تاریخچهٔ پومودورو ثبت زمان کاری را پیاده نمی‌کنند.
- فاز ۱ در محیط محلی با طرح رسمی V2 و مهاجرت‌های ۰۰۳ و ۰۰۴ آزموده شد. ساخت، ویرایش، اعضا، نقش‌ها و ارتباط پروژه در API و رابط دسکتاپ و موبایل موفق بودند. با حذف ۰۰۳، درخواست فهرست اعضا و ایجاد تیم هر دو خطای ۵۰۰ دادند. علت محیط گزارش‌شده بدون بررسی همان محیط قطعی نیست.
- نقص تأییدشده در فهرست پروژه‌های دارای دسترسی تیمی، نبود نام پیوست است. آزمون اصلی پیوست شکست خورد. در اجرای تشخیصی با کنار گذاشتن همین شرط، تخصیص و دریافت فایل موفق بودند.
- آزمون‌های پروژه و مجوز، مدیریت تیم، نقش فضای کاری، رابط تیم، هسته و API تمرکز، همگام‌سازی و تعارض موفق بودند. ساخت، بازیابی، تکمیل وظیفه و حذف دسته در مرورگر محلی نیز موفق بود. چرخهٔ ورود، خروج و رد نشست باطل‌شده تأیید شد.
- خروج توکن جاری را باطل می‌کند. در مسیر احراز هویت بررسی‌شده، انقضای خودکار توکن اعمال نمی‌شود و پیش از انتشار باید ارزیابی شود.
- آزمون اصلی ابزار وظایف به‌دلیل شبیه‌ساز ناقص DOM شکست خورد. اجرای موقت با شبیه‌ساز سازگار موفق بود. آزمون مرورگر قدیمی روی انتخابگر فهرست تیم متوقف شد. فایل آزمون‌ها تغییر نکرد.
- مهاجرت‌های ۰۰۳ و ۰۰۴ روی دادهٔ مصنوعی، بازپخش و بازیابی پشتیبان پیش از ۰۰۳ بررسی شدند. وضعیت محیط مقصد و آمادگی انتشار تأیید نشده است. جزئیات بصری در [ممیزی طراحی](DESIGN-AUDIT.md) و معیارها در [استاندارد طراحی](DESIGN-SYSTEM.md) آمده‌اند.
- پیش‌نیازها، ریسک‌ها و روش بازگشت در [آمادگی مهاجرت](MIGRATION-READINESS.md) ثبت شده‌اند.

### جزئیات پروژه و هویت پومودورو

- جدول دسکتاپ، کارت موبایل، شاخص‌های واقعی، فیلتر مراحل و تب‌ها پیاده‌سازی شدند. ایجاد و ویرایش مرحله، شرح و مهلت پروژه، اعضا، پیوست، بایگانی و حذف از مسیرهای موجود استفاده می‌کنند.
- نشان پومودورو با کنترل مشترک در داشبورد، وظایف شخصی و مراحل پروژه، تایمر شناور، تنظیمات و تاریخچه نمایش داده می‌شود.
- محدودیت‌های قابلیت و مقایسهٔ بصری در `DESIGN-AUDIT.md` ثبت می‌شوند.
- آزمون مرورگر روی دادهٔ نمایشی در ۳۶۰، ۳۹۰، ۴۳۰، ۷۶۸، ۱۰۲۴، ۱۴۴۰ و ۱۹۲۰ پیکسل بدون سرریز افقی گذشت. محاسبهٔ پیشرفت، جست‌وجو، شروع و توقف موقت پومودورو و تصاویر مجاور داشبورد و وظایف بازبینی شدند.
- آزمون API پروژهٔ خالی، ساخت و ویرایش و تکمیل مرحله، پیوست مستقیم و تیمی، و دسترسی نقش‌ها گذشت. سه آزمون موتور پومودورو گذشتند.
- نماهای واقعی در پوشهٔ محلی `redesign-results/project-details-152751` ثبت شدند. تأیید انتشار در انتظار بازبینی است.

## یکپارچه‌سازی انتشار با main — ۱۹ دسامبر ۲۰۲۶

- مسیر فعلی انقضای نشست، محدودیت ورود، رضایت عضویت تیم و تنظیمات امن هاست را از main حفظ می‌کند. یادداشت نبود انقضای توکن در بازبینی پیشین به نسخهٔ قبل از این یکپارچه‌سازی مربوط است.
- نصب تازه و اجرای دوبارهٔ ارتقا از دادهٔ مصنوعی V1 روی MariaDB محلی موفق بود. آزمون‌های پروژه و پیوست، پومودورو، همگام‌سازی شخصی، یادآورها و پذیرش دعوت تیم گذشتند.
- در Chrome، داشبورد و مسیرهای مجاور در پنج عرض صفحه بررسی شدند. کارت «وظایف امروز» تا ۹۰۰ پیکسل سه ردیف و در عرض بیش از آن پنج ردیف نشان داد. آزمون رابط تیم در دسکتاپ و موبایل هم گذشت.
- پایگاه داده و تنظیمات محیط مقصد هنوز بررسی نشده‌اند. برای انتشار، پیش‌نیازهای [آمادگی مهاجرت](MIGRATION-READINESS.md) و [راهنمای میزبانی](docs/DEPLOY_FA.md) باقی‌اند.


- ۲۰۲۶-۱۲-۲۳: سورس بستهٔ app مورخ ۲۱ دسامبر به شاخهٔ توسعه منتقل شد. ثبت و آزمون اولیهٔ JavaScript (۸ تست بکاپ/همگام‌سازی) انجام شده؛ بررسی PHP، مهاجرت کامل ساختار پروژه و احراز هویت ایمیلی/گوگل و تست یکپارچهٔ مرورگر و دیتابیس هنوز لازم است. فایل‌های محرمانهٔ هاست و بسته‌های ZIP منتقل نشدند. کنترل انقضای نشست، محدودیت تلاش ورود و هدرهای امنیتی قبلی حفظ شدند. تغییرات اختصاصی دمو جزو این انتقال نیستند.


## بستهٔ دمو — ۲۳ دسامبر ۲۰۲۶

- ساختار ۴۷ جدول بدون دادهٔ واقعی و دادهٔ مصنوعی به پوشهٔ `demo/` اضافه شد. نصب صرفاً در دیتابیس مستقل دمو انجام شود.
- ۱۵ تصویر نمایشی، ساختار پروژه بدون نام کنار عکس، تصاویر مسئولان در گانت و جابه‌جایی اعلان دسکتاپ اضافه شدند. تصاویر از روی نام کاربری دمو تطبیق داده می‌شوند.
- بررسی نحو JavaScript، تطابق ستون‌های INSERT با ساختار و تطابق نام‌های ۱۵ تصویر با حساب‌های دمو انجام شد. تست PHP، MySQL و مرورگر در این محیط انجام نشده است.


## گزارش‌های شخصی و پروژه — ۲۳ دسامبر ۲۰۲۶

- طراحی تازه مطابق دو طرح پیشنهادی مالک، با پوستهٔ فعلی و مراجع dashboard-web، dashboard-mobile و other-pages. تب‌ها، فیلترها، نمودارها، جزئیات، CSV با BOM و چاپ/ذخیرهٔ PDF پیاده‌سازی شدند؛ داده‌های نمایشی فقط در HTML پیش‌نمایش آفلاین استفاده می‌شوند.
- پیشرفت فاز و پروژه از API ساختار مجاز گرفته می‌شود؛ وضعیت‌ها فعلی هستند، نه بازسازی تاریخی. بازهٔ پیش‌فرض همه زمان‌هاست. نمودار تمرکز از endpoint احراز هویت‌شدهٔ جدید (حداکثر ۵۰۰۰ جلسه با اعلام محدودیت) خوانده می‌شود. 
- ۱۴ آزمون واحد (۶ آزمون گزارش و ۸ آزمون قبلی) و اجرای شبیه‌سازی DOM موفق؛ بازبینی مستقل استاتیک انجام شد. تست بصری مرورگر دسکتاپ/موبایل و PHP/MySQL در محیط اجرا به‌علت نبود runtime تأیید نشده است. پیش‌نمایش توسط مالک تأیید شد؛ انتشار روی هاست هنوز انجام نشده است.


### Settings tabs and personalization
- Eight RTL tabs: account/security, appearance, start page, workflow, reports, notifications/focus, data/sync, help.
- Private authenticated avatar upload/removal, migration `database/006_user_avatars.sql` for existing databases.
- Appearance, start page and report display preferences are stored by account on the current browser. Report CSV remains a complete export.
- Custom labels for personal tasks and project task progress are mapped to canonical todo/doing/done, preserving completion/dependency logic. Project labels are browser-local, not shared team workflow definitions. Deleting a label replaces it with the first same-type label; label type cannot be changed after creation.
- No deployment or migration was executed. PHP/database and real browser integration still need staging validation.

### Shared personal preferences and project workflow
- `database/007_shared_preferences.sql` adds three tables; apply after 006 before deploying PHP/JS. Fresh installs include them. Canonical statuses and task completion/dependency rules remain unchanged.
- Account preferences (theme, accent, font, home, report filters/metrics, personal status definitions) are loaded after sign-in and on return/connection; saved on the authenticated account with revision conflict protection. Browser storage is only a per-account cache. Existing local personal preferences are imported once if the account has no server record. Legacy browser-only project labels are preserved locally but not silently published to teams.
- Project labels and workflow are shared: authorized project editors manage definitions, members with completion/assignment permissions can use them, and removal remaps labels to a same-type status. Both hierarchy and assigned/legacy project task endpoints use server data.
- PHP integration test: `php tests/preferences-api.test.php`. HTTP integration test is opt-in and accepts seeded test account sessions, project and task via environment variables on an isolated loopback server only. Production deployment, PHP validation and MariaDB integration have not been run in this workspace.

### Desktop / Windows PWA work calendar
- Approved visual direction: the owner's dark teal work-calendar preview; existing repository references `dashboard-web.png` and `dashboard-mobile.png`, and DESIGN-SYSTEM/DESIGN-AUDIT checked. No separate calendar reference existed in the repo. No native Windows target exists; this is the shared installable PWA, desktop-first with mobile agenda stacked.
- New scoped `calendar-ui.js/css`: Saturday-first Jalali monthly grid, weekly/day/list modes, day agenda, actual task data, status/priority/project filters, undated tasks in list, today/previous/next and refresh. Personal task creation uses the existing form with the selected date and editable 09:00 reminder. Project tasks open the existing project hierarchy; no new API/schema changes. Calendar nav selected state and service worker cache updated.
- Functional verification: 7 calendar tests, 35 total local CJS unit/DOM tests passed; inline and modified JS syntax checked. Independent read-only UI review completed and feedback incorporated.
- Visual/release verification: browser executable is not installed in this workspace; real 1440/390 rendering and adjacent screen checks remain unverified. Added opt-in `node --test tests/calendar-browser.cjs` for the two viewport checks (Playwright Chromium required). ui-ux-pro-max skill was not installed; design references/documentation and independent review used instead. No deployment, no change to main.

### Workflow navigation cleanup
- Removed the standalone workflow entry from desktop/mobile navigation and the hidden dashboard launcher. Existing process workspaces, creation and invitation actions remain accessible under Projects → فرایندها. Legacy saved navigation is redirected there. Personal/project status editing, server permissions, dependencies and data are unchanged; service-worker cache advanced to 48.
- Visual references reviewed: dashboard-web, dashboard-mobile, other-pages. No standalone process reference exists; reused the approved shared workspace controls. Independent pre/post UI review found no blocking regression. UI-UX-Pro-Max skill was unavailable in this environment.
- Functional verification: 28 Node tests passed (including 3 new navigation regressions); JS syntax checks passed. Browser verification at desktop/mobile sizes was attempted but Chromium's executable is missing. Real PHP/database, installed Windows PWA and production deployment were not verified.

### ارجاع‌های من – نمای دسکتاپ (۲۴ دسامبر ۲۰۲۶)
- طرح مستقل تأییدشدهٔ مالک با چهار شاخص، تب‌های دریافتی/ارسالی، جست‌وجو، فیلتر وضعیت، مهلت و جزئیات بازشونده؛ تغییر وضعیت دریافتی از کنترل فعلی و ارجاع جدید از مسیر پروژهٔ موجود. نمای موبایل و فهرست وظایف شخصی حفظ شدند. کش نسخه ۴۹.
- API فقط‌خواندنی `v2_assignment_overview` با کنترل دسترسی پروژه و وضعیت‌های سفارشی؛ دادهٔ تاریخی ارجاع‌دهنده موجود نیست، ایجادکننده با برچسب دقیق نمایش داده می‌شود و ارسالی‌ها وظایف ایجادشده توسط کاربر و واگذارشده به دیگران هستند. بدون تغییر اسکیمای پایگاه داده.
- مراجع بصری: `dashboard-web.png` برای پوستهٔ مشترک و طرح تأییدشدهٔ ارجاع‌ها؛ تصویر مستقل قدیمی این صفحه وجود ندارد. رنگ فعال از تنظیمات مشترک برنامه پیروی می‌کند. بازبینی مستقل کد انجام شد؛ مهارت ui-ux-pro-max در محیط موجود نبود.
- تست عملکردی: ۲۵ بررسی Node موفق (۲ اختصاصی و ۲۳ آزمون مرتبط قبلی). آزمون API در مجموعهٔ CI و آزمون مرورگر دو اندازه اضافه شد؛ PHP/MariaDB و Chromium اجرایی در محیط فعلی در دسترس نبودند و بررسی زنده و بصری نهایی انجام نشده است. آمادهٔ انتشار تولیدی تأیید نشده است.

### رنگ و خطای فیلدهای ورود (۲۴ دسامبر ۲۰۲۶)
- فیلد رمز و فیلدهای پنجرهٔ ایمیل رنگ پیش‌فرض مرورگر را داشتند؛ اکنون همهٔ فیلدها از توکن‌های مشترک استفاده می‌کنند. خطای ورود حاشیهٔ هر دو فیلد را قرمز می‌کند، فیلد خالی جداگانه مشخص می‌شود و با ویرایش پاک می‌شود. متن فیلدها راست‌چین است. نسخهٔ کش ۵۴.
- مراجع: `other-pages.png` و DESIGN-SYSTEM؛ تصویر مستقلی برای صفحهٔ ورود وجود ندارد و مهارت ui-ux-pro-max در محیط موجود نبود.
- تست عملکردی: ۴۶ تست Node، آزمون HTTP و بررسی Chrome در موبایل و دسکتاپ با هر دو تم موفق بودند. منتشر نشده است.

### بازطراحی صفحهٔ ورود (۲۴ دسامبر ۲۰۲۶)
- مالک از سه طرح پیشنهادی، طرح دو بخشی را انتخاب کرد: پنل معرفی کنار فرم در دسکتاپ و سربرگ فشرده در موبایل، یک دکمهٔ اصلی، دکمهٔ گوگل با نشان، پیوند بازیابی رمز و ساخت حساب، و نمایش/پنهان کردن رمز. استایل‌ها در `assets/css/login.css` هستند. نسخهٔ کش ۵۵.
- مسیرهای ورود، ساخت حساب، بازیابی، گوگل و پشتیبانی تغییری نکردند.
- بررسی Chrome در ۱۲۸۰، ۳۹۰، ۳۲۰ و موبایل افقی با هر دو تم و ۴۶ تست Node موفق بودند. منتشر نشده است.

## پیام‌های دسکتاپ (۲۴ دسامبر ۲۰۲۶)
- ادغام با آخرین بازآرایی فایل‌ها: مسیرهای assets و lib/api، مهاجرت 009 و کش 56؛ اصلاحات قبلی ورود و ارجاع‌ها حفظ شدند.
- منوی پیام‌ها و پنجرهٔ شناور با مکالمات مشترک، شمارندهٔ خوانده‌نشده، جست‌وجوی عنوان، ارسال متن و تاریخچه اضافه شدند. موبایل مسیر جدید ندارد.
- API با عضویت جاری تیم/پروژه و هم‌تیمی مشترک کنترل می‌شود؛ اعضای فعلی به تاریخچهٔ قبلی اتاق دسترسی دارند. همگام‌سازی هر ۱۰ ثانیه و فقط در دسکتاپ فعال است. جداول chat_messages/chat_reads در نصب و ارتقا وجود دارند.
- آزمون وضعیت چت (ارسال آزمایشی، انتقال صفحه، تغییر حساب و موبایل)، نحو JS و ۱۹ آزمون رگرسیون تنظیمات، گردش کار، تقویم و گزارش موفق بود. آزمون مرورگر و API چت تهیه شدند؛ اجرای محلی مرورگر به علت نبود باینری Chromium و API به علت نبود PHP/MariaDB ممکن نبود. تأیید انتشار و آزمون زنده باقی است.
- به‌روزرسانی: آزمون API و آزمون مرورگر پیام‌ها بعداً در CI درخواست ۱۴ گذشتند. آزمون زنده با حساب‌های واقعی باقی است.

### نسخه و پشتیبانی در صفحهٔ ورود (۲۴ دسامبر ۲۰۲۶)
- برچسب `v.2` به گوشهٔ پایین چپ صفحه رفت و نشان 🎧 کنار «پیام به پشتیبانی» اضافه شد. نسخهٔ کش ۵۸.
- ۴۷ تست Node و بررسی Chrome در ۱۲۸۰، ۳۹۰، ۳۲۰ و موبایل افقی، همراه پنجرهٔ پشتیبانی و داشبورد، موفق بودند. بازبینی مستقل رابط انجام نشد. منتشر نشده است.
- `sw.js` سبک‌ها و اسکریپت‌ها را ابتدا از شبکه می‌گیرد و فقط هنگام قطعی از کش می‌خواند تا صفحهٔ تازه با CSS قدیمی نمایش داده نشود. تصاویر همچنان ابتدا از کش خوانده می‌شوند. `tests/service-worker.test.cjs` و آزمون Chrome با سرور روشن و خاموش این رفتار را بررسی کردند.

### لوگو و حالت روشن صفحهٔ ورود (۲۴ دسامبر ۲۰۲۶)
- لوگوی اصلی TusTask بالای «ورود به حساب» قرار گرفت و عنوان وسط‌چین شد. طرح دو بخشی مصوب حفظ شد؛ سربرگ موبایل و فاصله‌ها در صفحه‌های کوتاه فشرده‌تر شدند. نسخهٔ کش ۵۹.
- صفحهٔ ورود پیش از این همیشه تیره بود، چون بدون حساب پوسته‌ای ذخیره نیست. اکنون این صفحه و پنجره‌های بازیابی و پشتیبانی آن از پوستهٔ دستگاه پیروی می‌کنند. گزینهٔ «پیش‌فرض دستگاه» داخل برنامه همچنان تیره است.
- مراجع: `other-pages.png` و DESIGN-SYSTEM؛ تصویر مستقلی برای صفحهٔ ورود وجود ندارد و مهارت ui-ux-pro-max در محیط موجود نبود.
- تست عملکردی: ۵۰ تست Node و `task-tools` موفق بودند. بررسی بصری: Chromium در هفت اندازه از ۳۲۰ تا ۱۴۴۰ با هر دو تم، و خطای ورود، پنجره‌ها و داشبورد در ۳۲۰، ۳۹۰ و ۱۴۴۰. روی گوشی واقعی بررسی و منتشر نشده است.

### وظایف ارجاعی در «وظایف من» (۲۴ دسامبر ۲۰۲۶)
- فهرست وظایف ارجاعی بازطراحی شد: تصویر ارجاع‌دهنده، پروژه، زیروظایف، پیشرفت، مهلت، اولویت، نشان عقب‌افتاده، گروه‌بندی پروژه/وضعیت/اولویت و تغییر فوری وضعیت. وظایف تکمیل‌شده در یک گروه بسته هستند. همین فهرست در «ارجاع‌های من» موبایل نیز هست؛ نمای دسکتاپ آن صفحه تغییر نکرد. نسخهٔ کش ۶۰.
- ارجاع‌دهنده از این پس در اعلان `task_assigned` ثبت می‌شود (بدون تغییر اسکیما). برای ارجاع‌های قدیمی تصویر ایجادکننده با همین برچسب نمایش داده می‌شود. تصویر فقط برای کسی خوانده می‌شود که از آن فرد وظیفه گرفته است.
- مراجع: `my-tasks.png` و `dashboard-web.png`. انحراف: گروه‌بندی زمانی مرجع جای خود را به گروه‌بندی درخواستی داد. مهارت ui-ux-pro-max در محیط موجود نبود.
- تست عملکردی: تست‌های Node، آزمون HTTP، پنج آزمون API چندکاربره روی MariaDB و آزمون مرورگر ارجاع‌ها موفق بودند. بررسی بصری: Chrome در ۱۴۴۰، ۱۰۰۰، ۳۹۰ و ۳۲۰ با دادهٔ آزمایشی. روی گوشی واقعی بررسی و منتشر نشده است.

### پنل نجومی صفحهٔ ورود مطابق تصویر مالک (۲۴ دسامبر ۲۰۲۶)
- مرجع: تصویر ارسالی مالک. پنل راست با اسطرلاب برداری تازه (`icons/login-astrolabe.svg`)، صورت فلکی، ستاره‌ها، رنگ زمینه و متن دوخطی بازسازی شد. فرم ورود، لوگو و پوستهٔ دستگاه تغییری نکردند. نسخهٔ کش ۶۱.
- انحراف: در موبایل همان عناصر کوچک‌تر و کم‌رنگ‌ترند تا متن خوانا بماند.
- بررسی: Chromium در هفت اندازه از ۳۲۰ تا ۱۴۴۰ با هر دو تم، خطای ورود و پنجره‌ها، و ۲۲ تست مرتبط Node موفق بودند. روی گوشی واقعی بررسی و منتشر نشده است.

### تب فعالیت‌های پروژه (۲۴ دسامبر ۲۰۲۶)
- فهرست تکمیل‌ها جای خود را به خط زمانی داد: تصویر کاربر، نشان هر نوع فعالیت، گروه‌بندی روزانه، ساعت، مقدار قبلی و جدید، جست‌وجو، فیلتر کاربر و نوع، و بارگذاری مرحله‌ای. نسخهٔ کش ۶۲.
- هر تغییر پروژه پیش و پس از ذخیره مقایسه و جزئیات آن در همان تراکنش در `activity_logs` ثبت می‌شود (`lib/api/project-activity-api.php`، بدون تغییر اسکیما). کامنت‌ها و تکمیل‌های قدیمی از جدول‌های موجود خوانده می‌شوند. رویدادهای قدیمی مقدار قبلی ندارند و ثبت‌کنندهٔ تکمیل‌های قدیمی نامشخص است. اتصال پروژه به تیم در این تاریخچه ثبت نمی‌شود.
- مراجع: هر دو تصویر جزئیات پروژه. تصویر مستقلی برای این تب وجود ندارد و مهارت ui-ux-pro-max در محیط موجود نبود. بازبینی مستقل رابط پیش و پس از پیاده‌سازی انجام شد.
- تست عملکردی: تست‌های Node، آزمون HTTP، شش آزمون API چندکاربره روی MySQL 8 و MariaDB و آزمون مرورگر موفق بودند. بررسی بصری: Chrome در ۱۴۴۰، ۱۰۰۰، ۳۹۰ و ۳۲۰. روی گوشی واقعی بررسی و منتشر نشده است.
