-- ============================================================================
-- Green Heights Egypt American Schools (GHE) - Production Reference Seed (v2)
-- Run after 01_schema.sql and 02_rls_policies.sql
-- ============================================================================

INSERT INTO public.roles (code, name_ar, name_en, description) VALUES
  ('dr_dalia', 'د. داليا — مديرة المدرسة', 'School Director (Dr. Dalia)', 'الإدارة العليا للمدرسة ومتابعة القسمين والحالات المصعّدة واعتماد النتائج'),
  ('american_director', 'مديرة القسم الأمريكي - أ. بسمة', 'American Section Director - Basma', 'إدارة القسم الأمريكي (Grade 10 - Grade 12) بالكامل'),
  ('private_director', 'مديرة القسم الخاص', 'Private Section Director', 'إدارة القسم الخاص (KG1 - Prep 3) بالكامل'),
  ('specialist', 'أخصائي نفسي / اجتماعي / تربوي', 'Specialist', 'متابعة الحالات المحالة وخطط الدعم والجلسات بسرية تامة'),
  ('teacher', 'معلم / معلمة', 'Teacher', 'إدارة الفصول والمواد المسندة ورصد الحضور والإحالات'),
  ('subject_supervisor', 'مشرف مادة', 'Subject Supervisor', 'متابعة المواد الدراسية وأداء المعلمين ضمن القسم'),
  ('student_supervisor', 'مشرف طلاب', 'Student Supervisor', 'الإشراف اليومي ومراجعة الوقائع السلوكية'),
  ('reception', 'موظف الاستقبال', 'Receptionist', 'تسجيل طلبات الأذونات ومتابعة التسليم والزوار'),
  ('control_room', 'موظف الكنترول', 'Control Room Staff', 'إدارة الامتحانات واللجان والحضور ورصد الدرجات'),
  ('parent', 'ولي أمر', 'Parent', 'متابعة الأبناء وطلب الأذونات واستلام الإخطارات والنتائج المعتمدة'),
  ('student', 'طالب', 'Student', 'عرض الجدول الدراسي والنتائج المعتمدة والحضور')
ON CONFLICT (code) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  name_en = EXCLUDED.name_en,
  description = EXCLUDED.description;

INSERT INTO public.sections (code, name_ar, name_en, director_name) VALUES
  ('american', 'القسم الأمريكي (American Section)', 'American Section', 'Ms. Basma'),
  ('private', 'القسم الخاص (Private Section)', 'Private Section', 'Private Section Director')
ON CONFLICT (code) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  name_en = EXCLUDED.name_en,
  director_name = EXCLUDED.director_name;

INSERT INTO public.departments (code, name_ar, name_en) VALUES
  ('exec', 'الإدارة العليا', 'Executive Management'),
  ('american_affairs', 'إدارة القسم الأمريكي', 'American Section Affairs'),
  ('private_affairs', 'إدارة القسم الخاص', 'Private Section Affairs'),
  ('student_affairs', 'شؤون الطلاب والإشراف', 'Student Affairs & Supervision'),
  ('specialist_unit', 'وحدة الأخصائيين والدعم التربوي', 'Specialists & Student Support'),
  ('control', 'إدارة الكنترول والامتحانات', 'Examination Control Room'),
  ('reception_desk', 'الاستقبال وخدمة أولياء الأمور', 'Reception & Parent Services')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.disciplinary_actions (code, name_ar, name_en, description, requires_escalation) VALUES
  ('verbal_warning', 'إنذار شفوي', 'Verbal Warning', 'تنبيه تربوي شفوي للطالب وتوثيقه في السجل', FALSE),
  ('written_warning', 'إنذار كتابي', 'Written Warning', 'إنذار كتابي رسمي يخطر به ولي الأمر', FALSE),
  ('parent_summons', 'استدعاء ولي الأمر', 'Parent Summons', 'دعوة ولي الأمر لمقابلة إدارة القسم', FALSE),
  ('break_measure', 'عقاب من البريك وفق اللائحة', 'Break Period Measure', 'نشاط تربوي أو إشراف موجه خلال فترة الراحة وفق اللائحة', FALSE),
  ('pe_measure', 'إجراء متعلق بحصة PE', 'PE Period Measure', 'إجراء تربوي وتنظيمي أثناء حصة التربية الرياضية وفق اللائحة', FALSE),
  ('suspension', 'الفصل وفق لائحة المدرسة', 'School Suspension', 'فصل مؤقت أو نهائي وفق لائحة الانضباط المعتمدة — يتطلب اعتماد د. داليا', TRUE)
ON CONFLICT (code) DO NOTHING;
