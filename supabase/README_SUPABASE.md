# دليل إعداد وربط قاعدة بيانات Supabase لنظام مدارس جرين هايتس (GHE)

## الخطوة 1: إنشاء مشروع Supabase
1. افتح لوحة تحكم [Supabase](https://supabase.com/dashboard) وأنشئ مشروعًا جديدًا باسم `GHE-School-Portal`.
2. احتفظ بالقيم التالية من **Project Settings → API**:
   - `SUPABASE_URL` (رابط المشروع)
   - `SUPABASE_SERVICE_ROLE_KEY` (مفتاح الخدمة السري — يُحفظ في بيئة الخادم فقط)
   - `VITE_SUPABASE_ANON_KEY` (المفتاح العام)

## الخطوة 2: تنفيذ ملفات SQL بالترتيب
من القائمة الجانبية في Supabase، افتح **SQL Editor** ونفذ الملفات التالية بالترتيب (أو استخدم `04_migration_v2.sql` عند الترقية من الإصدار الأول):

1. **`supabase/01_schema.sql`**  
   ينشئ جميع الجداول المطلوبة (الأقسام الأمريكي والخاص، المراحل والصفوف والفصول، المواد الديناميكية، الصلاحيات الـ 11، الحضور اليومي، الدرجات، الأذونات، الإجراءات التأديبية، ملفات الأخصائيين السرية، الكنترول والامتحانات، وسجل المراجعة Audit Logs).
2. **`supabase/02_rls_policies.sql`**  
   يفعّل **Row Level Security (RLS)** للفصل التام بين القسم الأمريكي والقسم الخاص وحماية سرية ملفات الأخصائيين.
3. **`supabase/03_seed_production.sql`**  
   يضيف الأدوار الـ 11، القسم الأمريكي (`american`) والقسم الخاص (`private`)، الإدارات، وأنواع الإجراءات التأديبية الأساسية المعتمدة وفق لائحة المدرسة.

## الخطوة 3: ضبط متغيرات البيئة (Environment Variables)
في إعدادات الخادم (أو ملف `.env` في بيئة التشغيل الآمنة)، أضف:
```env
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
GHE_APP_MODE=production
```

> **ملاحظة أمنية مهمة:** لا تقم أبدًا بوضع `SUPABASE_SERVICE_ROLE_KEY` في كود الواجهة الأمامية أو أي متغير يبدأ بـ `VITE_`. يقوم الخادم الخلفي (`server.ts`) بتنفيذ العمليات ذات الصلاحيات المرتفعة بشكل آمن بعد التحقق من الجلسة وصلاحيات الدور والقسم (RBAC).
