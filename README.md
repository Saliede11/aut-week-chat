# سرور چت برنامه هفتگی (Cloudflare Workers)

این پوشه فقط «سرور» چت است. کد روی GitHub می‌ماند و با GitHub Actions روی Cloudflare (طرح رایگان) منتشر می‌شود.

## چه چیزی نگه داشته می‌شود
- هر پیام: نام مستعار، متن، زمان. ۲۴ ساعت بعد کاملاً پاک می‌شود.
- هر دستگاه: یک شناسهٔ تصادفی، نوع (android/ios/web)، نسخهٔ سیستم‌عامل، نسخهٔ برنامه، اولین و آخرین زمان دیده‌شدن، نام مستعار، سهمیهٔ امروز.
- شمارهٔ دانشجویی، نام، ایمیل، رمز، داده‌های سایت دانشگاه و نشانی IP **هرگز** ذخیره یا فرستاده نمی‌شود. برای کند کردن ثبت‌نام انبوه فقط یک هش یک‌روزه از نشانی شبکه شمرده می‌شود که روز بعد پاک می‌شود.
- سازنده فقط آمار و فهرست دستگاه‌ها را می‌بیند (بدون نام مستعار و بدون متن پیام).

## قواعد
- هر دستگاه روزی ۱۰۰ نویسه (سهمیه از نیمه‌شب تهران تازه می‌شود)، هر پیام حداکثر ۱۰۰ نویسه، فاصلهٔ ۲ ثانیه بین پیام‌ها.
- لینک و آیدی ممنوع است. نام مستعار یکتاست (۲ تا ۲۰ نویسه).
- با ۳ گزارش از ۳ دستگاه متفاوت، پیام برای همه پنهان می‌شود.

## راه‌اندازی (یک‌بار)
۱. در cloudflare.com حساب رایگان بسازید (کارت بانکی لازم نیست).
۲. Cloudflare ← My Profile ← API Tokens ← Create Token ← قالب «Edit Cloudflare Workers» ← ساخت. توکن را کپی کنید. «Account ID» را از صفحهٔ Workers & Pages (ستون سمت راست) کپی کنید.
۳. در GitHub مخزن **عمومی** `aut-week-chat` بسازید و همین فایل‌ها را در آن بگذارید. فایل `.github/workflows/deploy.yml` را با Add file ← Create new file و نوشتن همین مسیر بسازید و متنش را بچسبانید.
۴. در مخزن: Settings ← Secrets and variables ← Actions ← New repository secret، سه تا بسازید:
   - `CLOUDFLARE_API_TOKEN` (توکن مرحلهٔ ۲)
   - `CLOUDFLARE_ACCOUNT_ID` (مرحلهٔ ۲)
   - `ADMIN_KEY` (یک رمز بلند و تصادفی، حداقل ۳۰ نویسه؛ فقط خودتان می‌دانید)
۵. در Actions گردش‌کار «Deploy chat server» را Run کنید. سبز شد یعنی منتشر شده.
۶. در Cloudflare ← Workers & Pages اگر خواست، یک زیردامنهٔ workers.dev انتخاب کنید. آدرس سرور: `https://aut-week-chat.<زیردامنه>.workers.dev`
۷. آزمون: آدرس بالا + `/health` را در مرورگر باز کنید؛ باید `{"ok":true,...}` ببینید.

## دیدن آمار (فقط سازنده، در PowerShell ویندوز)
```
Invoke-RestMethod https://ADDRESS/admin/stats -Headers @{Authorization="Bearer ADMIN_KEY"}
Invoke-RestMethod https://ADDRESS/admin/devices -Headers @{Authorization="Bearer ADMIN_KEY"}
```
مسدود کردن نویسندهٔ یک پیام بدون دیدن هویتش: بدنهٔ `{"messageId":123}` به `/admin/ban`.

## واسط برای برنامه
`POST /v1/register` ← توکن؛ بقیه با هدر `Authorization: Bearer TOKEN`:
`GET /v1/me`، `POST /v1/nick`، `GET /v1/messages?since=ID`، `POST /v1/messages`، `POST /v1/report`، و `WebSocket /v1/ws` (پیام اول `{"t":"auth","token":...}`).
