-- ============================================================================
-- Green Heights Egypt American Schools (GHE) - Row Level Security Policies (v2)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.current_staff_record()
RETURNS public.staff
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT s.* FROM public.staff s WHERE s.auth_user_id = auth.uid() AND s.is_active = TRUE LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_role_code()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT COALESCE(
    (SELECT r.code FROM public.staff s JOIN public.roles r ON r.id = s.role_id WHERE s.auth_user_id = auth.uid() AND s.is_active = TRUE LIMIT 1),
    (SELECT 'parent' FROM public.parents p WHERE p.auth_user_id = auth.uid() AND p.is_active = TRUE LIMIT 1),
    (SELECT 'student' FROM public.students st WHERE st.auth_user_id = auth.uid() AND st.is_active = TRUE LIMIT 1)
  );
$$;

-- Enable RLS on all sensitive tables
ALTER TABLE public.academic_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grades_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permission_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disciplinary_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disciplinary_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.specialist_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_acknowledgments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_room_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_supervisors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_violations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_grades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ACADEMIC STRUCTURE & SUBJECTS
CREATE POLICY academic_stages_select ON public.academic_stages
FOR SELECT USING (
  public.current_role_code() IN ('dr_dalia', 'control_room', 'reception', 'specialist', 'student_supervisor')
  OR section_id = (SELECT section_id FROM public.current_staff_record())
);

CREATE POLICY grades_select ON public.grades
FOR SELECT USING (
  public.current_role_code() IN ('dr_dalia', 'control_room', 'reception', 'specialist', 'student_supervisor')
  OR section_id = (SELECT section_id FROM public.current_staff_record())
);

CREATE POLICY subjects_select ON public.subjects
FOR SELECT USING (
  public.current_role_code() IN ('dr_dalia', 'control_room')
  OR section_id = (SELECT section_id FROM public.current_staff_record())
);

-- STUDENTS POLICIES (Strict Section Isolation for Directors/Supervisors/Teachers)
CREATE POLICY students_select_policy ON public.students
FOR SELECT USING (
  public.current_role_code() IN ('dr_dalia', 'reception', 'control_room')
  OR (
    public.current_role_code() IN ('american_director', 'private_director', 'subject_supervisor', 'student_supervisor', 'specialist')
    AND section_id = (SELECT section_id FROM public.current_staff_record())
  )
  OR (
    public.current_role_code() = 'teacher'
    AND class_id = ANY((SELECT assigned_class_ids FROM public.current_staff_record()))
  )
  OR (
    public.current_role_code() = 'student'
    AND auth_user_id = auth.uid()
  )
  OR (
    public.current_role_code() = 'parent'
    AND EXISTS (
      SELECT 1 FROM public.parent_students ps
      JOIN public.parents p ON p.id = ps.parent_id
      WHERE ps.student_id = students.id AND p.auth_user_id = auth.uid()
    )
  )
);

-- ATTENDANCE & ACADEMIC GRADES
CREATE POLICY attendance_select_policy ON public.attendance
FOR SELECT USING (
  public.current_role_code() = 'dr_dalia'
  OR (
    public.current_role_code() IN ('american_director', 'private_director', 'student_supervisor')
    AND section_id = (SELECT section_id FROM public.current_staff_record())
  )
  OR (
    public.current_role_code() = 'teacher'
    AND class_id = ANY((SELECT assigned_class_ids FROM public.current_staff_record()))
  )
  OR (
    public.current_role_code() = 'parent'
    AND EXISTS (
      SELECT 1 FROM public.parent_students ps
      JOIN public.parents p ON p.id = ps.parent_id
      WHERE ps.student_id = attendance.student_id AND p.auth_user_id = auth.uid()
    )
  )
);

CREATE POLICY grades_records_select_policy ON public.grades_records
FOR SELECT USING (
  public.current_role_code() IN ('dr_dalia', 'control_room')
  OR (
    public.current_role_code() IN ('american_director', 'private_director', 'subject_supervisor')
    AND section_id = (SELECT section_id FROM public.current_staff_record())
  )
  OR (
    public.current_role_code() = 'teacher'
    AND class_id = ANY((SELECT assigned_class_ids FROM public.current_staff_record()))
  )
  OR (
    public.current_role_code() = 'parent'
    AND is_approved = TRUE
    AND EXISTS (
      SELECT 1 FROM public.parent_students ps
      JOIN public.parents p ON p.id = ps.parent_id
      WHERE ps.student_id = grades_records.student_id AND p.auth_user_id = auth.uid()
    )
  )
  OR (
    public.current_role_code() = 'student'
    AND is_approved = TRUE
    AND EXISTS (SELECT 1 FROM public.students st WHERE st.id = grades_records.student_id AND st.auth_user_id = auth.uid())
  )
);

-- SPECIALIST CASES (Strictly isolated to owning specialist or explicitly delegated specialist)
CREATE POLICY specialist_cases_policy ON public.specialist_cases
FOR ALL USING (
  public.current_role_code() = 'specialist'
  AND (
    specialist_staff_id = (SELECT id FROM public.current_staff_record())
    OR (SELECT id FROM public.current_staff_record()) = ANY(delegated_staff_ids)
  )
);

-- PERMISSIONS POLICIES
CREATE POLICY permissions_select_policy ON public.permissions
FOR SELECT USING (
  public.current_role_code() IN ('dr_dalia', 'reception')
  OR (
    public.current_role_code() IN ('american_director', 'private_director', 'student_supervisor')
    AND section_id = (SELECT section_id FROM public.current_staff_record())
  )
  OR (
    public.current_role_code() = 'parent'
    AND EXISTS (
      SELECT 1 FROM public.parent_students ps
      JOIN public.parents p ON p.id = ps.parent_id
      WHERE ps.student_id = permissions.student_id AND p.auth_user_id = auth.uid()
    )
  )
);

CREATE POLICY permissions_insert_policy ON public.permissions
FOR INSERT WITH CHECK (
  public.current_role_code() IN ('reception', 'american_director', 'private_director')
  OR (
    public.current_role_code() = 'parent'
    AND EXISTS (
      SELECT 1 FROM public.parent_students ps
      JOIN public.parents p ON p.id = ps.parent_id
      WHERE ps.student_id = permissions.student_id AND p.auth_user_id = auth.uid()
    )
  )
);

-- DISCIPLINARY POLICIES
CREATE POLICY disciplinary_select_policy ON public.disciplinary_cases
FOR SELECT USING (
  (public.current_role_code() = 'dr_dalia' AND (escalated_to_dalia = TRUE OR status IN ('approved', 'executed', 'closed')))
  OR public.current_role_code() = 'reception'
  OR (
    public.current_role_code() IN ('american_director', 'private_director', 'student_supervisor')
    AND section_id = (SELECT section_id FROM public.current_staff_record())
  )
  OR (
    public.current_role_code() = 'teacher'
    AND reported_by_staff_id = (SELECT id FROM public.current_staff_record())
  )
  OR (
    public.current_role_code() = 'parent'
    AND status IN ('parent_notified', 'executed', 'closed')
    AND EXISTS (
      SELECT 1 FROM public.parent_students ps
      JOIN public.parents p ON p.id = ps.parent_id
      WHERE ps.student_id = disciplinary_cases.student_id AND p.auth_user_id = auth.uid()
    )
  )
);

-- PARENT NOTIFICATIONS & ACKNOWLEDGMENTS
CREATE POLICY parent_notifications_select ON public.parent_notifications
FOR SELECT USING (
  public.current_role_code() IN ('dr_dalia', 'american_director', 'private_director', 'reception')
  OR EXISTS (
    SELECT 1 FROM public.parents p
    WHERE p.id = parent_notifications.parent_id AND p.auth_user_id = auth.uid()
  )
);

CREATE POLICY parent_acknowledgments_policy ON public.parent_acknowledgments
FOR ALL USING (
  public.current_role_code() IN ('dr_dalia', 'american_director', 'private_director', 'reception', 'student_supervisor')
  OR EXISTS (
    SELECT 1 FROM public.parents p
    WHERE p.id = parent_acknowledgments.parent_id AND p.auth_user_id = auth.uid()
  )
);

-- EXAM CONTROL POLICIES
CREATE POLICY exam_grades_select_policy ON public.exam_grades
FOR SELECT USING (
  public.current_role_code() IN ('dr_dalia', 'control_room')
  OR (
    public.current_role_code() IN ('american_director', 'private_director')
    AND EXISTS (
      SELECT 1 FROM public.exams e
      WHERE e.id = exam_grades.exam_id
      AND e.section_id = (SELECT section_id FROM public.current_staff_record())
    )
  )
  OR (
    public.current_role_code() = 'parent'
    AND is_approved = TRUE
    AND EXISTS (
      SELECT 1 FROM public.parent_students ps
      JOIN public.parents p ON p.id = ps.parent_id
      WHERE ps.student_id = exam_grades.student_id AND p.auth_user_id = auth.uid()
    )
  )
);

-- AUDIT LOGS (Append-only, readable by Dr. Dalia and Section Directors)
CREATE POLICY audit_logs_select_policy ON public.audit_logs
FOR SELECT USING (
  public.current_role_code() IN ('dr_dalia', 'american_director', 'private_director')
);

CREATE POLICY audit_logs_insert_policy ON public.audit_logs
FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
