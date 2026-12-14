-- ============================================================================
-- Green Heights Egypt American Schools (GHE) - Core Database Schema (v2)
-- Compatible with Supabase PostgreSQL 15+
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Roles (11 RBAC Roles)
CREATE TABLE IF NOT EXISTS public.roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL CHECK (code IN (
    'dr_dalia',
    'american_director',
    'private_director',
    'specialist',
    'teacher',
    'subject_supervisor',
    'student_supervisor',
    'reception',
    'control_room',
    'parent',
    'student'
  )),
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Sections (American / Private)
CREATE TABLE IF NOT EXISTS public.sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL CHECK (code IN ('american', 'private')),
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  director_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Departments
CREATE TABLE IF NOT EXISTS public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  section_id UUID REFERENCES public.sections(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Academic Stages (e.g., Grade 10/11/12 for American; KG1/KG2/Primary/Prep for Private)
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

-- 5. Grades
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

-- 6. Classes
CREATE TABLE IF NOT EXISTS public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id UUID NOT NULL REFERENCES public.sections(id) ON DELETE RESTRICT,
  stage_id UUID REFERENCES public.academic_stages(id) ON DELETE SET NULL,
  grade_id UUID REFERENCES public.grades(id) ON DELETE SET NULL,
  grade_level TEXT NOT NULL,
  class_name TEXT NOT NULL,
  academic_year TEXT NOT NULL DEFAULT '2026-2027',
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (section_id, grade_level, class_name, academic_year)
);

-- 7. Staff
CREATE TABLE IF NOT EXISTS public.staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE,
  employee_code TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE,
  phone TEXT,
  role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  section_id UUID REFERENCES public.sections(id) ON DELETE SET NULL,
  department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  is_specialist BOOLEAN NOT NULL DEFAULT FALSE,
  assigned_class_ids UUID[] NOT NULL DEFAULT '{}',
  assigned_stage_ids UUID[] NOT NULL DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. User Role Scopes (Granular Section / Stage / Class / Data Type Permissions)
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

-- 9. Subjects (Dynamic, Admin-Configurable per Section / Stage / Grade)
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

-- 10. Parents
CREATE TABLE IF NOT EXISTS public.parents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE,
  full_name TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE,
  phone TEXT NOT NULL,
  national_id TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Students
CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE,
  student_code TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  section_id UUID NOT NULL REFERENCES public.sections(id) ON DELETE RESTRICT,
  stage_id UUID REFERENCES public.academic_stages(id) ON DELETE SET NULL,
  grade_id UUID REFERENCES public.grades(id) ON DELETE SET NULL,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  grade_level TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Student Enrollments (Historical preservation even when classes archive)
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

-- 13. Parent-Student Links
CREATE TABLE IF NOT EXISTS public.parent_students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID NOT NULL REFERENCES public.parents(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  relationship TEXT NOT NULL DEFAULT 'ولي أمر',
  is_primary BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (parent_id, student_id)
);

-- 14. Daily Student Attendance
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

-- 15. Academic Term Grades Records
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

-- 16. Exit Permissions
CREATE TABLE IF NOT EXISTS public.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  permission_number TEXT UNIQUE NOT NULL,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  section_id UUID NOT NULL REFERENCES public.sections(id) ON DELETE RESTRICT,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL,
  request_source TEXT NOT NULL CHECK (request_source IN ('parent_portal', 'reception_walkin', 'reception_phone')),
  requested_by_name TEXT NOT NULL,
  requested_by_user_id UUID,
  assigned_reviewer_id UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN (
    'new', 'under_review', 'approved', 'rejected', 'handed_over', 'closed'
  )),
  approved_by_id UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  rejection_reason TEXT,
  parent_pickup_signature TEXT,
  handed_over_at TIMESTAMPTZ,
  permission_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. Permission Approvals & Status History
CREATE TABLE IF NOT EXISTS public.permission_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  permission_id UUID NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  actor_staff_id UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  decision_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. Disciplinary Action Types (Configurable)
CREATE TABLE IF NOT EXISTS public.disciplinary_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  description TEXT,
  requires_escalation BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. Disciplinary Cases
CREATE TABLE IF NOT EXISTS public.disciplinary_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_number TEXT UNIQUE NOT NULL,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  section_id UUID NOT NULL REFERENCES public.sections(id) ON DELETE RESTRICT,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  incident_date DATE NOT NULL DEFAULT CURRENT_DATE,
  incident_details TEXT NOT NULL,
  proposed_action_id UUID NOT NULL REFERENCES public.disciplinary_actions(id) ON DELETE RESTRICT,
  reported_by_staff_id UUID NOT NULL REFERENCES public.staff(id) ON DELETE RESTRICT,
  supervisor_notes TEXT,
  student_response TEXT,
  confidential_specialist_notes TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN (
    'new', 'under_review', 'pending_approval', 'approved', 'parent_notified', 'executed', 'closed'
  )),
  escalated_to_dalia BOOLEAN NOT NULL DEFAULT FALSE,
  assigned_approver_role TEXT NOT NULL DEFAULT 'section_director',
  approved_by_staff_id UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  parent_notified_at TIMESTAMPTZ,
  parent_signature TEXT,
  parent_signed_at TIMESTAMPTZ,
  linked_exam_violation_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. Disciplinary Approvals (Immutable History)
CREATE TABLE IF NOT EXISTS public.disciplinary_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.disciplinary_cases(id) ON DELETE CASCADE,
  actor_staff_id UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  action_taken TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 21. Specialist Confidential Cases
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

-- 22. Parent Notifications
CREATE TABLE IF NOT EXISTS public.parent_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID NOT NULL REFERENCES public.parents(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('permission', 'disciplinary', 'exam_result', 'general')),
  reference_id UUID,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 23. Parent Acknowledgments
CREATE TABLE IF NOT EXISTS public.parent_acknowledgments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id UUID REFERENCES public.parent_notifications(id) ON DELETE SET NULL,
  parent_id UUID NOT NULL REFERENCES public.parents(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('permission', 'disciplinary_case')),
  entity_id UUID NOT NULL,
  signature_text TEXT NOT NULL,
  delivery_method TEXT NOT NULL DEFAULT 'portal' CHECK (delivery_method IN ('portal', 'in_person')),
  acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 24. Exams
CREATE TABLE IF NOT EXISTS public.exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_code TEXT UNIQUE NOT NULL,
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  subject_name TEXT NOT NULL,
  section_id UUID NOT NULL REFERENCES public.sections(id) ON DELETE RESTRICT,
  grade_level TEXT NOT NULL,
  exam_date DATE NOT NULL,
  start_time TIME NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
  exam_type TEXT NOT NULL CHECK (exam_type IN ('final', 'midterm', 'monthly', 'practical')),
  max_score NUMERIC(6,2) NOT NULL DEFAULT 100,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'completed', 'results_approved')),
  results_approved_by UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  results_approved_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 25. Exam Rooms
CREATE TABLE IF NOT EXISTS public.exam_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  room_name TEXT NOT NULL,
  location TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 26. Exam Room Students & Seat Numbers
CREATE TABLE IF NOT EXISTS public.exam_room_students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_room_id UUID NOT NULL REFERENCES public.exam_rooms(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  seat_number TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, student_id),
  UNIQUE (exam_id, seat_number)
);

-- 27. Exam Supervisors
CREATE TABLE IF NOT EXISTS public.exam_supervisors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_room_id UUID NOT NULL REFERENCES public.exam_rooms(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES public.staff(id) ON DELETE RESTRICT,
  role_title TEXT NOT NULL DEFAULT 'مراقب لجنة',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_room_id, staff_id)
);

-- 28. Exam Attendance
CREATE TABLE IF NOT EXISTS public.exam_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  exam_room_id UUID NOT NULL REFERENCES public.exam_rooms(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('present', 'absent', 'late')),
  delay_minutes INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  recorded_by UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, student_id)
);

-- 29. Exam Violations
CREATE TABLE IF NOT EXISTS public.exam_violations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  exam_room_id UUID NOT NULL REFERENCES public.exam_rooms(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'reported' CHECK (status IN ('reported', 'under_review', 'linked_to_disciplinary', 'resolved')),
  linked_case_id UUID REFERENCES public.disciplinary_cases(id) ON DELETE SET NULL,
  reported_by UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 30. Exam Grades
CREATE TABLE IF NOT EXISTS public.exam_grades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  score NUMERIC(6,2),
  is_absent BOOLEAN NOT NULL DEFAULT FALSE,
  is_missing BOOLEAN NOT NULL DEFAULT FALSE,
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  entered_by UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, student_id)
);

-- 31. Audit Logs (Append-Only)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  module TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_academic_stages_section ON public.academic_stages(section_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_grades_stage ON public.grades(section_id, stage_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_subjects_section_stage ON public.subjects(section_id, stage_id, status);
CREATE INDEX IF NOT EXISTS idx_students_section_class ON public.students(section_id, class_id);
CREATE INDEX IF NOT EXISTS idx_attendance_section_date ON public.attendance(section_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS idx_grades_records_student ON public.grades_records(student_id, is_approved);
CREATE INDEX IF NOT EXISTS idx_specialist_cases_owner ON public.specialist_cases(specialist_staff_id, section_id);
CREATE INDEX IF NOT EXISTS idx_permissions_section_status ON public.permissions(section_id, status, permission_date DESC);
CREATE INDEX IF NOT EXISTS idx_disciplinary_section_status ON public.disciplinary_cases(section_id, status, escalated_to_dalia);
CREATE INDEX IF NOT EXISTS idx_parent_notifications_parent ON public.parent_notifications(parent_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_exams_section_date ON public.exams(section_id, exam_date);
CREATE INDEX IF NOT EXISTS idx_exam_grades_exam_approved ON public.exam_grades(exam_id, is_approved);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC, module);
