export type RoleCode =
  | 'dr_dalia'
  | 'american_director'
  | 'private_director'
  | 'specialist'
  | 'teacher'
  | 'subject_supervisor'
  | 'student_supervisor'
  | 'reception'
  | 'control_room'
  | 'supermarket_staff'
  | 'parent'
  | 'student';

export type SectionCode = 'american' | 'private';

export type PermissionStatus =
  | 'new'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'handed_over'
  | 'closed';

export type DisciplinaryStatus =
  | 'new'
  | 'under_review'
  | 'pending_approval'
  | 'approved'
  | 'parent_notified'
  | 'executed'
  | 'closed';

export type ExamType = 'final' | 'midterm' | 'monthly' | 'practical';
export type ExamStatus = 'scheduled' | 'in_progress' | 'completed' | 'results_approved';
export type AttendanceStatus = 'present' | 'absent' | 'late';
export type DailyAttendanceStatus = 'present' | 'absent' | 'late' | 'excused';
export type ViolationStatus = 'reported' | 'under_review' | 'linked_to_disciplinary' | 'resolved';

export interface RolePermissionScope {
  id: string;
  section_id?: string;
  stage_id?: string;
  class_id?: string;
  data_scope: 'all' | 'academic' | 'permissions' | 'disciplinary' | 'control' | 'specialist';
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_approve: boolean;
}

export interface AuthUser {
  id: string;
  username: string;
  email?: string;
  fullName: string;
  roleCode: RoleCode;
  roleNameAr: string;
  sectionId?: string;
  sectionCode?: SectionCode;
  sectionNameAr?: string;
  departmentNameAr?: string;
  isSpecialist?: boolean;
  assignedClassIds?: string[];
  assignedStageIds?: string[];
  permissionScopes?: RolePermissionScope[];
  parentId?: string;
  studentId?: string;
  staffId?: string;
}

export interface SectionItem {
  id: string;
  code: SectionCode;
  name_ar: string;
  name_en: string;
  director_name: string;
}

export interface AcademicStageItem {
  id: string;
  section_id: string;
  code: string;
  name_ar: string;
  name_en: string;
  sort_order: number;
  is_archived: boolean;
}

export interface GradeItem {
  id: string;
  section_id: string;
  stage_id: string;
  name_ar: string;
  name_en: string;
  sort_order: number;
  is_archived: boolean;
}

export interface ClassItem {
  id: string;
  section_id: string;
  stage_id?: string;
  grade_id?: string;
  grade_level: string;
  class_name: string;
  academic_year: string;
  is_archived?: boolean;
}

export interface SubjectItem {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  section_id: string;
  section_name_ar?: string;
  stage_id?: string;
  stage_name_en?: string;
  grade_id?: string;
  grade_name_ar?: string;
  class_id?: string;
  class_name?: string;
  teacher_staff_id?: string;
  teacher_name?: string;
  status: 'active' | 'archived';
  created_at: string;
}

export interface StudentItem {
  id: string;
  student_code: string;
  full_name: string;
  username?: string;
  section_id: string;
  section_code?: SectionCode;
  section_name_ar?: string;
  stage_id?: string;
  grade_id?: string;
  class_id: string;
  class_name?: string;
  grade_level: string;
  is_active: boolean;
}

export interface StaffItem {
  id: string;
  employee_code: string;
  full_name: string;
  username: string;
  email?: string;
  phone?: string;
  role_code: RoleCode;
  role_name_ar: string;
  section_id?: string;
  section_name_ar?: string;
  department_name_ar?: string;
  is_specialist: boolean;
  assigned_class_ids: string[];
  assigned_stage_ids?: string[];
  permission_scopes?: RolePermissionScope[];
  performance_score?: number;
  is_active: boolean;
}

export interface ParentItem {
  id: string;
  full_name: string;
  username: string;
  email?: string;
  phone: string;
  student_ids: string[];
  is_active: boolean;
}

export interface DailyAttendanceRecord {
  id: string;
  student_id: string;
  student_name: string;
  student_code: string;
  section_id: string;
  section_name_ar: string;
  class_id: string;
  class_name: string;
  grade_level: string;
  attendance_date: string;
  status: DailyAttendanceStatus;
  notes?: string;
  recorded_by_name: string;
  recorded_at: string;
}

export interface AcademicGradeRecord {
  id: string;
  student_id: string;
  student_name: string;
  student_code: string;
  section_id: string;
  section_name_ar: string;
  class_id: string;
  class_name: string;
  subject_id?: string;
  subject_name: string;
  term: string;
  score: number;
  max_score: number;
  teacher_notes?: string;
  is_approved: boolean;
  approved_by_name?: string;
  approved_at?: string;
  recorded_by_name: string;
  created_at: string;
}

export interface ScheduleEntry {
  id: string;
  section_id: string;
  section_name_ar: string;
  stage_id?: string;
  class_id: string;
  class_name: string;
  subject_id?: string;
  subject_name: string;
  teacher_staff_id?: string;
  teacher_name?: string;
  day_of_week: string;
  period_time: string;
  room_name?: string;
}

export interface SectionParentMessage {
  id: string;
  section_id: string;
  section_name_ar: string;
  parent_id: string;
  parent_name: string;
  student_id: string;
  student_name: string;
  sender_name: string;
  sender_role: string;
  subject: string;
  body: string;
  created_at: string;
}

export interface SpecialistSession {
  id: string;
  session_date: string;
  session_type: 'individual' | 'observation' | 'parent_meeting' | 'follow_up';
  summary_note: string;
  recorded_by_name: string;
  created_at: string;
}

export interface SpecialistParentAppointment {
  id: string;
  appointment_date: string;
  appointment_time: string;
  parent_name: string;
  purpose: string;
  status: 'scheduled' | 'completed' | 'cancelled';
}

export interface SpecialistCaseRecord {
  id: string;
  case_code: string;
  student_id: string;
  student_name: string;
  student_code: string;
  section_id: string;
  section_name_ar: string;
  class_name: string;
  specialist_staff_id: string;
  specialist_name: string;
  delegated_staff_ids: string[];
  referral_source: string;
  case_title: string;
  progress_status: 'active' | 'monitoring' | 'resolved' | 'closed';
  confidential_notes: string;
  support_plan: string;
  sessions: SpecialistSession[];
  parent_appointments: SpecialistParentAppointment[];
  non_sensitive_summary?: string;
  shared_with_director_at?: string;
  created_at: string;
  updated_at: string;
}

export interface FinancialOverviewItem {
  id: string;
  section_id: string;
  section_name_ar: string;
  category: string;
  planned_amount: number;
  collected_or_spent: number;
  notes: string;
  updated_at: string;
}

export interface PermissionApprovalLog {
  id: string;
  permission_id: string;
  actor_name: string;
  actor_role: string;
  previous_status: PermissionStatus | null;
  new_status: PermissionStatus;
  decision_notes?: string;
  created_at: string;
}

export interface PermissionRecord {
  id: string;
  permission_number: string;
  student_id: string;
  student_name: string;
  section_id: string;
  section_code: SectionCode;
  section_name_ar: string;
  stage_id?: string;
  class_id: string;
  class_name: string;
  grade_level: string;
  reason: string;
  request_source: 'parent_portal' | 'reception_walkin' | 'reception_phone';
  requested_by_name: string;
  assigned_reviewer_id?: string;
  assigned_reviewer_name?: string;
  status: PermissionStatus;
  approved_by_name?: string;
  approved_at?: string;
  rejection_reason?: string;
  parent_pickup_signature?: string;
  handed_over_at?: string;
  permission_date: string;
  created_at: string;
  updated_at: string;
  approvals: PermissionApprovalLog[];
}

export interface DisciplinaryActionType {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  description?: string;
  requires_escalation: boolean;
  is_active: boolean;
}

export interface DisciplinaryApprovalLog {
  id: string;
  case_id: string;
  actor_name: string;
  actor_role: string;
  previous_status: DisciplinaryStatus | null;
  new_status: DisciplinaryStatus;
  action_taken?: string;
  notes?: string;
  created_at: string;
}

export interface DisciplinaryCaseRecord {
  id: string;
  case_number: string;
  student_id: string;
  student_name: string;
  section_id: string;
  section_code: SectionCode;
  section_name_ar: string;
  stage_id?: string;
  class_id: string;
  class_name: string;
  grade_level: string;
  incident_date: string;
  incident_details: string;
  proposed_action_id: string;
  proposed_action_name: string;
  requires_escalation: boolean;
  reported_by_staff_id: string;
  reported_by_name: string;
  supervisor_notes?: string;
  student_response?: string;
  confidential_specialist_notes?: string;
  status: DisciplinaryStatus;
  escalated_to_dalia: boolean;
  assigned_approver_role: string;
  has_investigation?: boolean;
  investigation_report?: string;
  investigation_submitted_at?: string;
  sent_to_section_director_at?: string;
  escalated_to_dalia_by?: string;
  escalated_to_dalia_at?: string;
  approved_by_name?: string;
  approved_at?: string;
  parent_notified_at?: string;
  parent_signature?: string;
  parent_signed_at?: string;
  linked_exam_violation_id?: string;
  created_at: string;
  updated_at: string;
  approvals: DisciplinaryApprovalLog[];
}

export interface ParentNotificationItem {
  id: string;
  parent_id: string;
  student_id: string;
  student_name?: string;
  recipient_role?: RoleCode;
  section_id?: string;
  category: 'permission' | 'disciplinary' | 'exam_result' | 'investigation' | 'supermarket_profit' | 'general';
  reference_id?: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface TeacherActivityItem {
  id: string;
  teacher_staff_id: string;
  teacher_name: string;
  teacher_department: string;
  section_id?: string;
  section_name_ar?: string;
  activity_type: 'pdf_created' | 'ai_assistant';
  title: string;
  subject_or_class: string;
  content_preview: string;
  full_content?: string;
  created_at: string;
}

export interface SupermarketProduct {
  id: string;
  code: string;
  name_ar: string;
  category: string;
  price: number;
  stock: number;
  min_stock: number;
  is_active: boolean;
  updated_at: string;
}

export interface SupermarketSaleItem {
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface SupermarketSale {
  id: string;
  receipt_number: string;
  buyer_type: 'student' | 'staff' | 'cash';
  buyer_id?: string;
  buyer_name: string;
  section_id?: string;
  section_name_ar?: string;
  items: SupermarketSaleItem[];
  total_amount: number;
  payment_method: 'cash' | 'card' | 'student_account';
  cashier_name: string;
  created_at: string;
}

export interface SupermarketDailyClosure {
  id: string;
  closure_date: string;
  total_profit: number;
  sales_count: number;
  cash_total: number;
  card_total: number;
  student_account_total: number;
  closed_by_name: string;
  closed_at: string;
}

export interface VisitorRecord {
  id: string;
  visitor_name: string;
  phone: string;
  national_id?: string;
  purpose: string;
  section_id?: string;
  section_name_ar?: string;
  related_student_name?: string;
  check_in_at: string;
  check_out_at?: string;
  recorded_by_name: string;
}

export interface ExamRecord {
  id: string;
  exam_code: string;
  subject_id?: string;
  subject_name: string;
  section_id: string;
  section_code: SectionCode;
  section_name_ar: string;
  grade_level: string;
  exam_date: string;
  start_time: string;
  duration_minutes: number;
  exam_type: ExamType;
  max_score: number;
  status: ExamStatus;
  results_approved_by_name?: string;
  results_approved_at?: string;
  created_at: string;
}

export interface ExamRoomRecord {
  id: string;
  exam_id: string;
  room_name: string;
  location: string;
  capacity: number;
  students: {
    id: string;
    student_id: string;
    student_code: string;
    student_name: string;
    class_name: string;
    seat_number: string;
  }[];
  supervisors: {
    id: string;
    staff_id: string;
    staff_name: string;
    role_title: string;
  }[];
}

export interface ExamAttendanceRecord {
  id: string;
  exam_id: string;
  exam_room_id: string;
  room_name?: string;
  student_id: string;
  student_name: string;
  student_code: string;
  seat_number?: string;
  status: AttendanceStatus;
  delay_minutes: number;
  notes?: string;
  recorded_by_name?: string;
  recorded_at: string;
}

export interface ExamViolationRecord {
  id: string;
  exam_id: string;
  exam_subject: string;
  exam_room_id: string;
  room_name: string;
  student_id: string;
  student_name: string;
  section_name_ar: string;
  class_name: string;
  details: string;
  status: ViolationStatus;
  linked_case_id?: string;
  linked_case_number?: string;
  reported_by_name: string;
  created_at: string;
}

export interface ExamGradeRecord {
  id: string;
  exam_id: string;
  exam_subject?: string;
  exam_type?: ExamType;
  max_score?: number;
  student_id: string;
  student_code: string;
  student_name: string;
  class_name: string;
  section_name_ar?: string;
  score: number | null;
  is_absent: boolean;
  is_missing: boolean;
  is_approved: boolean;
  approved_by_name?: string;
  approved_at?: string;
  updated_at: string;
}

export interface AuditLogRecord {
  id: string;
  actor_name: string;
  actor_role: string;
  module: string;
  action: string;
  entity_type: string;
  entity_id: string;
  summary: string;
  created_at: string;
}

export interface SectionExecutiveSummary {
  sectionId: string;
  sectionCode: SectionCode;
  sectionNameAr: string;
  sectionNameEn: string;
  directorName: string;
  studentsCount: number;
  staffCount: number;
  teachersCount: number;
  classesCount: number;
  subjectsCount: number;
  attendanceRate: number;
  pendingPermissions: number;
  activeDisciplinary: number;
  examsCount: number;
  approvedExamsCount: number;
  academicAverage: number;
}

export interface DashboardStats {
  roleCode: RoleCode;
  appMode: 'staging' | 'production';
  supabaseConnected: boolean;
  metrics: {
    label: string;
    value: number | string;
    hint?: string;
  }[];
  recentPermissions: PermissionRecord[];
  recentDisciplinary: DisciplinaryCaseRecord[];
  upcomingExams: ExamRecord[];
  notifications: ParentNotificationItem[];
  sectionSummaries?: SectionExecutiveSummary[];
  pendingDecisions?: {
    id: string;
    type: 'disciplinary' | 'exam_results' | 'academic_grades';
    title: string;
    sectionName: string;
    targetTab: string;
    createdAt: string;
  }[];
  departmentStatuses?: {
    code: string;
    nameAr: string;
    activeItems: number;
    staffCount: number;
    statusLabel: string;
  }[];
  financialSummary?: FinancialOverviewItem[];
  directorAdministrativeSummaries?: {
    caseCode: string;
    studentName: string;
    sectionNameAr: string;
    specialistName: string;
    summary: string;
    sharedAt: string;
  }[];
  supermarketProfitsSummary?: {
    todayRevenue: number;
    todaySalesCount: number;
    totalAllTimeRevenue: number;
    todayClosed: boolean;
    closures: SupermarketDailyClosure[];
  };
}
