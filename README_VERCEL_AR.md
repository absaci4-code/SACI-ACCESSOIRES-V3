# نشر SACI ACCESSOIRES على GitHub وVercel

## قبل النشر
- لا ترفع ملف `.env` أو أي Bot Token أو كلمة مرور أو `DATABASE_URL` إلى GitHub.
- هذا الإصدار يضيف نقطة دخول Express في جذر المشروع (`index.mjs`) ويصدر التطبيق لـVercel.
- يتم تعطيل Telegram long polling داخل Vercel؛ استخدم Webhook عبر HTTPS من لوحة الإدارة.
- ملفات الواجهة تبقى داخل `public/` ليخدمها Vercel كملفات ثابتة.
- ملف `.npmrc` المحلي مستثنى عبر `.gitignore` لأنه يحتوي مسار ذاكرة مؤقتة خاصاً بجهاز Windows.

## GitHub
1. أنشئ مستودعاً جديداً باسم `saci-accessoires-v3` من https://github.com/new، ويفضل أن يكون Private، ولا تضف README أو .gitignore تلقائياً (المشروع يحتوي ملفاته).
2. فك الحزمة في مجلد مستقل مثل `D:\SACI_V3_1_4_VERCEL` وافتح PowerShell داخله.
3. تحقق من وجود Git بالأمر `git --version`. إذا لم يكن موجوداً، ثبّت Git for Windows من https://git-scm.com/download/win ثم افتح PowerShell جديداً.
4. شغّل `PUSH_TO_GITHUB.ps1` في PowerShell باستخدام `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\PUSH_TO_GITHUB.ps1`، ثم الصق رابط HTTPS للمستودع الفارغ الذي أنشأته. سيطلب منك تأكيداً قبل الرفع.
5. السكربت يتأكد من أن `.env` و`.npmrc` و`node_modules` ليست ضمن الملفات المرفوعة. لا تتجاوز هذا الفحص.

## Vercel
1. افتح https://vercel.com/new وسجّل الدخول بحساب GitHub، ثم اختر المستودع الذي رفعته.
2. اختر مستودع `saci-accessoires`، واترك Root Directory في جذر المستودع.
3. لا تضع Build Command أو Output Directory مخصصين؛ اترك Vercel يكتشف تطبيق Express.
4. أضف Environment Variables في Project Settings قبل اعتماد النشر أو أعد النشر بعدها:
   - `NODE_ENV` = `production`
   - `DATABASE_URL` = رابط Neon PostgreSQL الحالي (أدخله في لوحة Vercel فقط).
   - `APP_ENCRYPTION_KEY` = نفس القيمة الحالية من ملف `.env` المحلي؛ لا تولّد مفتاحاً جديداً لأن التوكنات المخزنة مشفرة به.
   - `TELEGRAM_WEBHOOK_SECRET` = سر عشوائي قوي جديد، يتم توليده محلياً وعدم نشره.
   - `PUBLIC_BASE_URL` = رابط الإنتاج النهائي مثل `https://your-project.vercel.app` بعد معرفة الدومين.
5. بعد النشر، افتح `/api/health` وتأكد من أن `ok` تساوي `true`.
6. افتح `/admin`، سجّل الدخول، ثم من إعدادات Telegram فعّل Webhook. لا تستخدم Local Polling على Vercel.

## تنبيه بشأن المجاني
خطة Vercel Hobby مجانية لكنها مخصصة للاستخدام الشخصي أو غير التجاري فقط حسب شروط Vercel. متجر يبيع منتجات ويستقبل طلبات تجارية يحتاج خطة تسمح بالاستخدام التجاري (مثل Pro) أو مزود استضافة آخر مناسب. لا تعتبر نشر المتجر على Hobby موافقة على استخدام تجاري.

## Telegram على Vercel
Vercel يشغّل Express كـ Function ولا يشغّل حلقة `getUpdates` مستمرة. لذلك يجب تفعيل Telegram Webhook بعد نشر HTTPS، مع ضبط `PUBLIC_BASE_URL` و`TELEGRAM_WEBHOOK_SECRET`.
