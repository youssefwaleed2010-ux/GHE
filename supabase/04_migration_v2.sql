-- ============================================================================
-- Green Heights Egypt American Schools (GHE) - Incremental Migration v2
-- Run on existing v1 Supabase databases WITHOUT dropping existing data
-- ============================================================================

-- 1. Expand roles constraint and migrate national_director if needed
ALTER TABLE public.roles DROP CONSTRAINT IF EXISTS roles_code_check;
ALTER TABLE public.roles ADD CONSTRAINT roles_code_check CHECK (code IN (
  'dr_dalia', 'american_director', 'private_director', 'specialist',
  'teacher', 'subject_supervisor', 'student_supervisor', 'reception',
  'control_room', 'parent', 'student'
));

-- 2. Migrate 'national' section to 'private' safely
ALTER TABLE public.sections DROP CONSTRAINT IF EXISTS sections_code_check;
UPDATE public.sections SET code = 'private', name_ar = 'القسم الخاص (Private Section)', name_en = 'Private Section', director_name = 'Private Section Director' WHERE code = 'national';
ALTER TABLE public.sections ADD CONSTRAINT sections_code_check CHECK (code IN ('american', 'private'));

-- 3. Add academic_stages, grades, subjects, user_roles, student_enrollments, attendance, grades_records, specialist_cases
CREATE TABLE IF NOT EXISTS public.academic_stages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id UUID NOT NULL REFERENCES public.sections(id) ON DELETE RESTRICT,
  code TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (section_id, code)
);

CREATE TABLE IF NOT EXISTS public.grades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id UUID NOT NULL REFERENCES public.sections(id) ON DELETE RESTRICT,
  stage_id UUID NOT NULL REFERENCES public.academic_stages(id) ON DELETE RESTRICT,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (section_id, stage_id, name_en)
);

ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS stage_id UUID REFERENCES public.academic_stages(id) ON DELETE SET NULL;
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS grade_id UUID REFERENCES public.grades(id) ON DELETE SET NULL;
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.students ADD COLUMN IF NOT EXISTS auth_user_id UUID UNIQUE;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS stage_id UUID REFERENCES public.academic_stages(id) ON DELETE SET NULL;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS grade_id UUID REFERENCES public.grades(id) ON DELETE SET NULL;

ALTER TABLE public.staff ADD COLUMN IF NOT EXISTS assigned_stage_ids UUID[] NOT NULL DEFAULT '{}';
ALTER TABLE public.disciplinary_cases ADD COLUMN IF NOT EXISTS student_response TEXT;

CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID,
  staff_id UUID REFERENCES public.staff(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  section_id UUID REFERENCES public.sections(id) ON DELETE CASCADE,
  stage_id UUID REFERENCES public.academic_stages(id) ON DELETE SET NULL,
  class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL,
  data_scope TEXT NOT NULL DEFAULT 'all',
  can_view BOOLEAN NOT NULL DEFAULT TRUE,
  can_create BOOLEAN NOT NULL DEFAULT FALSE,
  can_edit BOOLEAN NOT NULL DEFAULT FALSE,
  can_approve BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  section_id UUID NOT NULL REFERENCES public.sections(id) ON DELETE RESTRICT,
  stage_id UUID REFERENCES public.academic_stages(id) ON DELETE SET NULL,
  grade_id UUID REFERENCES public.grades(id) ON DELETE SET NULL,
  class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL,
  teacher_staff_id UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (section_id, code)
);

ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.student_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  section_id UUID NOT NULL REFERENCES public.sections(id) ON DELETE RESTRICT,
  stage_id UUID REFERENCES public.academic_stages(id) ON DELETE SET NULL,
  grade_id UUID REFERENCES public.grades(id) ON DELETE SET NULL,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  academic_year TEXT NOT NULL DEFAULT '2026-2027',
  is_current BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  section_id UUID NOT NULL REFERENCES public.sections(id) ON DELETE RESTRICT,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  attendance_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL CHECK (status IN ('present', 'absent', 'late', 'excused')),
  notes TEXT,
  recorded_by_staff_id UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, attendance_date)
);

CREATE TABLE IF NOT EXISTS public.grades_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  section_id UUID NOT NULL REFERENCES public.sections(id) ON DELETE RESTRICT,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  subject_name TEXT NOT NULL,
  term TEXT NOT NULL,
  score NUMERIC(6,2) NOT NULL,
  max_score NUMERIC(6,2) NOT NULL DEFAULT 100,
  teacher_notes TEXT,
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  approved_by_staff_id UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.specialist_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_code TEXT UNIQUE NOT NULL,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  section_id UUID NOT NULL REFERENCES public.sections(id) ON DELETE RESTRICT,
  specialist_staff_id UUID NOT NULL REFERENCES public.staff(id) ON DELETE RESTRICT,
  delegated_staff_ids UUID[] NOT NULL DEFAULT '{}',
  referral_source TEXT NOT NULL,
  case_title TEXT NOT NULL,
  progress_status TEXT NOT NULL DEFAULT 'active' CHECK (progress_status IN ('active', 'monitoring', 'resolved', 'closed')),
  confidential_notes TEXT NOT NULL DEFAULT '',
  support_plan TEXT NOT NULL DEFAULT '',
  sessions JSONB NOT NULL DEFAULT '[]'::jsonb,
  parent_appointments JSONB NOT NULL DEFAULT '[]'::jsonb,
  non_sensitive_summary TEXT,
  shared_with_director_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
