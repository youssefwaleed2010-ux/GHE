import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AcademicGradeRecord,
  AcademicStageItem,
  AuditLogRecord,
  AuthUser,
  ClassItem,
  DailyAttendanceRecord,
  DisciplinaryActionType,
  DisciplinaryCaseRecord,
  ExamAttendanceRecord,
  ExamGradeRecord,
  ExamRecord,
  ExamRoomRecord,
  ExamViolationRecord,
  FinancialOverviewItem,
  GradeItem,
  ParentItem,
  ParentNotificationItem,
  PermissionRecord,
  RoleCode,
  ScheduleEntry,
  SectionCode,
  SectionItem,
  SectionParentMessage,
  SpecialistCaseRecord,
  StaffItem,
  StudentItem,
  SubjectItem,
  SupermarketDailyClosure,
  SupermarketProduct,
  SupermarketSale,
  TeacherActivityItem,
  VisitorRecord,
} from '../src/types';
import { hashPassword } from './auth';

export interface UserCredential {
  userId: string;
  username: string;
  email?: string;
  passwordHash: string;
  user: AuthUser;
}

export interface DatabaseState {
  authInitialized: boolean;
  appMode: 'staging' | 'production';
  sections: SectionItem[];
  departments: { id: string; code: string; name_ar: string; name_en: string }[];
  academicStages: AcademicStageItem[];
  grades: GradeItem[];
  classes: ClassItem[];
  subjects: SubjectItem[];
  staff: StaffItem[];
  parents: ParentItem[];
  students: StudentItem[];
  credentials: UserCredential[];
  dailyAttendance: DailyAttendanceRecord[];
  academicGrades: AcademicGradeRecord[];
  schedules: ScheduleEntry[];
  parentMessages: SectionParentMessage[];
  specialistCases: SpecialistCaseRecord[];
  financialSummary: FinancialOverviewItem[];
  permissions: PermissionRecord[];
  disciplinaryActions: DisciplinaryActionType[];
  disciplinaryCases: DisciplinaryCaseRecord[];
  notifications: ParentNotificationItem[];
  visitors: VisitorRecord[];
  exams: ExamRecord[];
  examRooms: ExamRoomRecord[];
  examAttendance: ExamAttendanceRecord[];
  examViolations: ExamViolationRecord[];
  examGrades: ExamGradeRecord[];
  teacherActivities: TeacherActivityItem[];
  supermarketProducts: SupermarketProduct[];
  supermarketSales: SupermarketSale[];
  supermarketClosures: SupermarketDailyClosure[];
  auditLogs: AuditLogRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'server', '.data');
const DB_FILE = path.join(DATA_DIR, 'ghe-db.json');

let supabaseClient: SupabaseClient | null = null;
export function getSupabaseClient(): SupabaseClient | null {
  if (supabaseClient) return supabaseClient;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) {
    supabaseClient = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return supabaseClient;
  }
  return null;
}

export function isSupabaseConnected(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function uid(): string {
  return crypto.randomUUID();
}

export const ROLE_LABELS: Record<RoleCode, string> = {
  dr_dalia: 'د. داليا — مديرة المدرسة',
  american_director: 'أ. بسمة — مديرة القسم الأمريكي',
  private_director: 'مديرة القسم الخاص',
  specialist: 'أخصائي / متابعة تربوية',
  teacher: 'معلم / معلمة',
  subject_supervisor: 'مشرف مادة',
  student_supervisor: 'مشرف طلاب',
  reception: 'موظف الاستقبال',
  control_room: 'موظف الكنترول',
  supermarket_staff: 'مسؤول السوبر ماركت',
  parent: 'ولي أمر',
  student: 'طالب',
};

function createSeedDatabase(): DatabaseState {
  const secAmId = '11111111-1111-4111-8111-111111111101';
  const secPrivId = '11111111-1111-4111-8111-111111111102';

  const sections: SectionItem[] = [
    {
      id: secAmId,
      code: 'american',
      name_ar: 'القسم الأمريكي (American Section)',
      name_en: 'American Section',
      director_name: 'Ms. Basma',
    },
    {
      id: secPrivId,
      code: 'private',
      name_ar: 'القسم الخاص (Private Section)',
      name_en: 'Private Section',
      director_name: 'Private Section Director',
    },
  ];

  const departments = [
    { id: uid(), code: 'exec', name_ar: 'الإدارة العليا', name_en: 'Executive Management' },
    { id: uid(), code: 'american_affairs', name_ar: 'إدارة القسم الأمريكي', name_en: 'American Section Affairs' },
    { id: uid(), code: 'private_affairs', name_ar: 'إدارة القسم الخاص', name_en: 'Private Section Affairs' },
    { id: uid(), code: 'student_affairs', name_ar: 'شؤون الطلاب والإشراف', name_en: 'Student Affairs & Supervision' },
    { id: uid(), code: 'specialist_unit', name_ar: 'وحدة الأخصائيين والدعم', name_en: 'Specialists Unit' },
    { id: uid(), code: 'control', name_ar: 'إدارة الكنترول والامتحانات', name_en: 'Control Room' },
    { id: uid(), code: 'reception_desk', name_ar: 'الاستقبال وخدمة أولياء الأمور', name_en: 'Reception' },
  ];

  // Academic Stages per Section
  const stgAm10 = '77777777-7777-4777-8777-777777777701';
  const stgAm11 = '77777777-7777-4777-8777-777777777702';
  const stgAm12 = '77777777-7777-4777-8777-777777777703';

  const stgPrKg1 = '77777777-7777-4777-8777-777777777711';
  const stgPrKg2 = '77777777-7777-4777-8777-777777777712';
  const stgPrPrim = '77777777-7777-4777-8777-777777777713';
  const stgPrPrep1 = '77777777-7777-4777-8777-777777777714';
  const stgPrPrep2 = '77777777-7777-4777-8777-777777777715';
  const stgPrPrep3 = '77777777-7777-4777-8777-777777777716';

  const academicStages: AcademicStageItem[] = [
    { id: stgAm10, section_id: secAmId, code: 'G10', name_ar: 'الصف العاشر (Grade 10)', name_en: 'Grade 10', sort_order: 1, is_archived: false },
    { id: stgAm11, section_id: secAmId, code: 'G11', name_ar: 'الصف الحادي عشر (Grade 11)', name_en: 'Grade 11', sort_order: 2, is_archived: false },
    { id: stgAm12, section_id: secAmId, code: 'G12', name_ar: 'الصف الثاني عشر (Grade 12)', name_en: 'Grade 12', sort_order: 3, is_archived: false },
    { id: stgPrKg1, section_id: secPrivId, code: 'KG1', name_ar: 'KG1', name_en: 'KG1', sort_order: 1, is_archived: false },
    { id: stgPrKg2, section_id: secPrivId, code: 'KG2', name_ar: 'KG2', name_en: 'KG2', sort_order: 2, is_archived: false },
    { id: stgPrPrim, section_id: secPrivId, code: 'PRIM', name_ar: 'المرحلة الابتدائية (Primary Stage)', name_en: 'Primary Stage', sort_order: 3, is_archived: false },
    { id: stgPrPrep1, section_id: secPrivId, code: 'PREP1', name_ar: 'الأول الإعدادي (Prep 1)', name_en: 'Prep 1', sort_order: 4, is_archived: false },
    { id: stgPrPrep2, section_id: secPrivId, code: 'PREP2', name_ar: 'الثاني الإعدادي (Prep 2)', name_en: 'Prep 2', sort_order: 5, is_archived: false },
    { id: stgPrPrep3, section_id: secPrivId, code: 'PREP3', name_ar: 'الثالث الإعدادي (Prep 3)', name_en: 'Prep 3', sort_order: 6, is_archived: false },
  ];

  const grdAm10 = '88888888-8888-4888-8888-888888888801';
  const grdAm11 = '88888888-8888-4888-8888-888888888802';
  const grdAm12 = '88888888-8888-4888-8888-888888888803';
  const grdPrKg1 = '88888888-8888-4888-8888-888888888811';
  const grdPrKg2 = '88888888-8888-4888-8888-888888888812';
  const grdPrPrim6 = '88888888-8888-4888-8888-888888888813';
  const grdPrPrep1 = '88888888-8888-4888-8888-888888888814';
  const grdPrPrep2 = '88888888-8888-4888-8888-888888888815';
  const grdPrPrep3 = '88888888-8888-4888-8888-888888888816';

  const grades: GradeItem[] = [
    { id: grdAm10, section_id: secAmId, stage_id: stgAm10, name_ar: 'Grade 10', name_en: 'Grade 10', sort_order: 1, is_archived: false },
    { id: grdAm11, section_id: secAmId, stage_id: stgAm11, name_ar: 'Grade 11', name_en: 'Grade 11', sort_order: 2, is_archived: false },
    { id: grdAm12, section_id: secAmId, stage_id: stgAm12, name_ar: 'Grade 12', name_en: 'Grade 12', sort_order: 3, is_archived: false },
    { id: grdPrKg1, section_id: secPrivId, stage_id: stgPrKg1, name_ar: 'KG1', name_en: 'KG1', sort_order: 1, is_archived: false },
    { id: grdPrKg2, section_id: secPrivId, stage_id: stgPrKg2, name_ar: 'KG2', name_en: 'KG2', sort_order: 2, is_archived: false },
    { id: grdPrPrim6, section_id: secPrivId, stage_id: stgPrPrim, name_ar: 'Primary 6', name_en: 'Primary 6', sort_order: 3, is_archived: false },
    { id: grdPrPrep1, section_id: secPrivId, stage_id: stgPrPrep1, name_ar: 'Prep 1', name_en: 'Prep 1', sort_order: 4, is_archived: false },
    { id: grdPrPrep2, section_id: secPrivId, stage_id: stgPrPrep2, name_ar: 'Prep 2', name_en: 'Prep 2', sort_order: 5, is_archived: false },
    { id: grdPrPrep3, section_id: secPrivId, stage_id: stgPrPrep3, name_ar: 'Prep 3', name_en: 'Prep 3', sort_order: 6, is_archived: false },
  ];

  const cAm10A = '22222222-2222-4222-8222-222222222201';
  const cAm11A = '22222222-2222-4222-8222-222222222202';
  const cAm12A = '22222222-2222-4222-8222-222222222203';
  const cPrKg1 = '22222222-2222-4222-8222-222222222204';
  const cPrPrim6 = '22222222-2222-4222-8222-222222222205';
  const cPrPrep2 = '22222222-2222-4222-8222-222222222206';

  const classes: ClassItem[] = [
    { id: cAm10A, section_id: secAmId, stage_id: stgAm10, grade_id: grdAm10, grade_level: 'Grade 10', class_name: '10-A', academic_year: '2026-2027', is_archived: false },
    { id: cAm11A, section_id: secAmId, stage_id: stgAm11, grade_id: grdAm11, grade_level: 'Grade 11', class_name: '11-A', academic_year: '2026-2027', is_archived: false },
    { id: cAm12A, section_id: secAmId, stage_id: stgAm12, grade_id: grdAm12, grade_level: 'Grade 12', class_name: '12-A', academic_year: '2026-2027', is_archived: false },
    { id: cPrKg1, section_id: secPrivId, stage_id: stgPrKg1, grade_id: grdPrKg1, grade_level: 'KG1', class_name: 'KG1-A', academic_year: '2026-2027', is_archived: false },
    { id: cPrPrim6, section_id: secPrivId, stage_id: stgPrPrim, grade_id: grdPrPrim6, grade_level: 'Primary Stage', class_name: 'Prim 6-A', academic_year: '2026-2027', is_archived: false },
    { id: cPrPrep2, section_id: secPrivId, stage_id: stgPrPrep2, grade_id: grdPrPrep2, grade_level: 'Prep 2', class_name: 'Prep 2-A', academic_year: '2026-2027', is_archived: false },
  ];

  const staffDaliaId = '33333333-3333-4333-8333-333333333301';
  const staffBasmaId = '33333333-3333-4333-8333-333333333302';

  // ONLY Dalia & Basma exist as initial login accounts per user requirement
  const staff: StaffItem[] = [
    {
      id: staffDaliaId,
      employee_code: 'GHE-001',
      full_name: 'Dr. Dalia',
      username: 'Dalia',
      phone: '01000000001',
      role_code: 'dr_dalia',
      role_name_ar: ROLE_LABELS.dr_dalia,
      department_name_ar: 'الإدارة العليا',
      is_specialist: false,
      assigned_class_ids: [],
      assigned_stage_ids: [],
      performance_score: 100,
      is_active: true,
    },
    {
      id: staffBasmaId,
      employee_code: 'GHE-002',
      full_name: 'Basma',
      username: 'Basma',
      phone: '01000000002',
      role_code: 'american_director',
      role_name_ar: ROLE_LABELS.american_director,
      section_id: secAmId,
      section_name_ar: 'القسم الأمريكي (American Section)',
      department_name_ar: 'إدارة القسم الأمريكي',
      is_specialist: false,
      assigned_class_ids: [],
      assigned_stage_ids: [stgAm10, stgAm11, stgAm12],
      performance_score: 98,
      is_active: true,
    },
  ];

  const stu1 = '44444444-4444-4444-8444-444444444401';
  const stu2 = '44444444-4444-4444-8444-444444444402';
  const stu3 = '44444444-4444-4444-8444-444444444403';
  const stu4 = '44444444-4444-4444-8444-444444444404';
  const stu5 = '44444444-4444-4444-8444-444444444405';

  const students: StudentItem[] = [
    {
      id: stu1,
      student_code: 'GHE-AM-1001',
      full_name: 'ياسين أحمد محمد',
      section_id: secAmId,
      section_code: 'american',
      section_name_ar: 'القسم الأمريكي (American Section)',
      stage_id: stgAm10,
      grade_id: grdAm10,
      class_id: cAm10A,
      class_name: '10-A',
      grade_level: 'Grade 10',
      is_active: true,
    },
    {
      id: stu2,
      student_code: 'GHE-AM-1104',
      full_name: 'ليلى شريف حسام',
      section_id: secAmId,
      section_code: 'american',
      section_name_ar: 'القسم الأمريكي (American Section)',
      stage_id: stgAm11,
      grade_id: grdAm11,
      class_id: cAm11A,
      class_name: '11-A',
      grade_level: 'Grade 11',
      is_active: true,
    },
    {
      id: stu3,
      student_code: 'GHE-AM-1208',
      full_name: 'عمر طارق محمود',
      section_id: secAmId,
      section_code: 'american',
      section_name_ar: 'القسم الأمريكي (American Section)',
      stage_id: stgAm12,
      grade_id: grdAm12,
      class_id: cAm12A,
      class_name: '12-A',
      grade_level: 'Grade 12',
      is_active: true,
    },
    {
      id: stu4,
      student_code: 'GHE-PR-2015',
      full_name: 'مريم خالد إبراهيم',
      section_id: secPrivId,
      section_code: 'private',
      section_name_ar: 'القسم الخاص (Private Section)',
      stage_id: stgPrPrim,
      grade_id: grdPrPrim6,
      class_id: cPrPrim6,
      class_name: 'Prim 6-A',
      grade_level: 'Primary Stage',
      is_active: true,
    },
    {
      id: stu5,
      student_code: 'GHE-PR-2044',
      full_name: 'حمزة محمد السيد',
      section_id: secPrivId,
      section_code: 'private',
      section_name_ar: 'القسم الخاص (Private Section)',
      stage_id: stgPrPrep2,
      grade_id: grdPrPrep2,
      class_id: cPrPrep2,
      class_name: 'Prep 2-A',
      grade_level: 'Prep 2',
      is_active: true,
    },
  ];

  const nowIso = new Date().toISOString();

  // Dynamic modifiable subjects (no UI hardcoding — stored & managed in DB)
  const subjects: SubjectItem[] = [
    {
      id: uid(),
      code: 'AM-ENG10',
      name_ar: 'اللغة الإنجليزية والأدب',
      name_en: 'English Literature',
      section_id: secAmId,
      section_name_ar: 'القسم الأمريكي (American Section)',
      stage_id: stgAm10,
      stage_name_en: 'Grade 10',
      grade_id: grdAm10,
      grade_name_ar: 'Grade 10',
      class_id: cAm10A,
      class_name: '10-A',
      status: 'active',
      created_at: nowIso,
    },
    {
      id: uid(),
      code: 'AM-MATH11',
      name_ar: 'الرياضيات المتقدمة',
      name_en: 'Algebra & Calculus',
      section_id: secAmId,
      section_name_ar: 'القسم الأمريكي (American Section)',
      stage_id: stgAm11,
      stage_name_en: 'Grade 11',
      grade_id: grdAm11,
      grade_name_ar: 'Grade 11',
      class_id: cAm11A,
      class_name: '11-A',
      status: 'active',
      created_at: nowIso,
    },
    {
      id: uid(),
      code: 'PR-SCI6',
      name_ar: 'العلوم المتكاملة',
      name_en: 'Science',
      section_id: secPrivId,
      section_name_ar: 'القسم الخاص (Private Section)',
      stage_id: stgPrPrim,
      stage_name_en: 'Primary Stage',
      grade_id: grdPrPrim6,
      grade_name_ar: 'Primary 6',
      class_id: cPrPrim6,
      class_name: 'Prim 6-A',
      status: 'active',
      created_at: nowIso,
    },
    {
      id: uid(),
      code: 'PR-AR8',
      name_ar: 'اللغة العربية',
      name_en: 'Arabic Language',
      section_id: secPrivId,
      section_name_ar: 'القسم الخاص (Private Section)',
      stage_id: stgPrPrep2,
      stage_name_en: 'Prep 2',
      grade_id: grdPrPrep2,
      grade_name_ar: 'Prep 2',
      class_id: cPrPrep2,
      class_name: 'Prep 2-A',
      status: 'active',
      created_at: nowIso,
    },
  ];

  const financialSummary: FinancialOverviewItem[] = [
    {
      id: uid(),
      section_id: secAmId,
      section_name_ar: 'القسم الأمريكي (American Section)',
      category: 'تحصيل المصروفات الدراسية — العام الأكاديمي 2026-2027',
      planned_amount: 4200000,
      collected_or_spent: 3650000,
      notes: 'متابعة التحصيل الفصلي والمنح المعتمدة',
      updated_at: nowIso,
    },
    {
      id: uid(),
      section_id: secPrivId,
      section_name_ar: 'القسم الخاص (Private Section)',
      category: 'تحصيل المصروفات والأنشطة — العام الأكاديمي 2026-2027',
      planned_amount: 3100000,
      collected_or_spent: 2740000,
      notes: 'موقف التحصيل والميزانية التشغيلية للقسم',
      updated_at: nowIso,
    },
  ];

  const disciplinaryActions: DisciplinaryActionType[] = [
    {
      id: '66666666-6666-4666-8666-666666666601',
      code: 'verbal_warning',
      name_ar: 'إنذار شفوي',
      name_en: 'Verbal Warning',
      description: 'تنبيه تربوي شفوي وتوجيه سلوكي وفق لائحة المدرسة',
      requires_escalation: false,
      is_active: true,
    },
    {
      id: '66666666-6666-4666-8666-666666666602',
      code: 'written_warning',
      name_ar: 'إنذار كتابي',
      name_en: 'Written Warning',
      description: 'إنذار كتابي رسمي يوقع عليه ولي الأمر',
      requires_escalation: false,
      is_active: true,
    },
    {
      id: '66666666-6666-4666-8666-666666666603',
      code: 'parent_summons',
      name_ar: 'استدعاء ولي الأمر',
      name_en: 'Parent Summons',
      description: 'دعوة ولي الأمر لاجتماع رسمي مع إدارة القسم',
      requires_escalation: false,
      is_active: true,
    },
    {
      id: '66666666-6666-4666-8666-666666666604',
      code: 'break_measure',
      name_ar: 'عقاب من البريك وفق اللائحة',
      name_en: 'Break Period Measure',
      description: 'تكليف بنشاط تربوي أو إشراف موجه خلال فترة الراحة',
      requires_escalation: false,
      is_active: true,
    },
    {
      id: '66666666-6666-4666-8666-666666666605',
      code: 'pe_measure',
      name_ar: 'إجراء متعلق بحصة PE',
      name_en: 'PE Period Measure',
      description: 'إجراء تنظيمي تربوي أثناء حصة التربية الرياضية وفق اللائحة',
      requires_escalation: false,
      is_active: true,
    },
    {
      id: '66666666-6666-4666-8666-666666666606',
      code: 'suspension',
      name_ar: 'الفصل وفق لائحة المدرسة',
      name_en: 'School Suspension',
      description: 'فصل مؤقت أو نهائي وفق اللائحة — يتطلب تصعيد واعتماد د. داليا',
      requires_escalation: true,
      is_active: true,
    },
  ];

  const credentials: UserCredential[] = staff.map((s) => ({
    userId: s.id,
    username: s.username.toLowerCase(),
    email: s.email,
    passwordHash: '',
    user: {
      id: s.id,
      username: s.username,
      email: s.email,
      fullName: s.full_name,
      roleCode: s.role_code,
      roleNameAr: s.role_name_ar,
      sectionId: s.section_id,
      sectionCode: (s.section_id === secAmId
        ? 'american'
        : s.section_id === secPrivId
        ? 'private'
        : undefined) as SectionCode | undefined,
      sectionNameAr: s.section_name_ar,
      departmentNameAr: s.department_name_ar,
      isSpecialist: s.is_specialist,
      assignedClassIds: s.assigned_class_ids,
      assignedStageIds: s.assigned_stage_ids,
      staffId: s.id,
    },
  }));

  const envMode = process.env.GHE_APP_MODE === 'production' ? 'production' : 'staging';
  const envPass = process.env.GHE_ADMIN_PASSCODE?.trim();
  const authInitialized = Boolean(envPass);
  if (envPass) {
    const hash = hashPassword(envPass);
    credentials.forEach((c) => {
      c.passwordHash = hash;
    });
  }

  const supermarketProducts: SupermarketProduct[] = [
    {
      id: uid(),
      code: 'SM-001',
      name_ar: 'ساندوتش جبنة طازج',
      category: 'مخبوزات وساندوتشات',
      price: 35,
      stock: 40,
      min_stock: 10,
      is_active: true,
      updated_at: nowIso,
    },
    {
      id: uid(),
      code: 'SM-002',
      name_ar: 'مياه معدنية صغيرة',
      category: 'مشروبات',
      price: 10,
      stock: 120,
      min_stock: 25,
      is_active: true,
      updated_at: nowIso,
    },
    {
      id: uid(),
      code: 'SM-003',
      name_ar: 'عصير طبيعي 250 مل',
      category: 'مشروبات',
      price: 25,
      stock: 60,
      min_stock: 15,
      is_active: true,
      updated_at: nowIso,
    },
    {
      id: uid(),
      code: 'SM-004',
      name_ar: 'كرواسون شوكولاتة',
      category: 'مخبوزات وساندوتشات',
      price: 30,
      stock: 35,
      min_stock: 10,
      is_active: true,
      updated_at: nowIso,
    },
    {
      id: uid(),
      code: 'SM-005',
      name_ar: 'دفتر مدرسي GHE مسطر',
      category: 'أدوات مكتبية',
      price: 45,
      stock: 50,
      min_stock: 10,
      is_active: true,
      updated_at: nowIso,
    },
  ];

  return {
    authInitialized,
    appMode: envMode,
    sections,
    departments,
    academicStages,
    grades,
    classes,
    subjects,
    staff,
    parents: [],
    students,
    credentials,
    dailyAttendance: [],
    academicGrades: [],
    schedules: [],
    parentMessages: [],
    specialistCases: [],
    financialSummary,
    permissions: [],
    disciplinaryActions,
    disciplinaryCases: [],
    notifications: [],
    visitors: [],
    exams: [],
    examRooms: [],
    examAttendance: [],
    examViolations: [],
    examGrades: [],
    teacherActivities: [],
    supermarketProducts,
    supermarketSales: [],
    supermarketClosures: [],
    auditLogs: [
      {
        id: uid(),
        actor_name: 'النظام',
        actor_role: 'System',
        module: 'system',
        action: 'initialize',
        entity_type: 'database',
        entity_id: 'init',
        summary: 'تهيئة نظام مدارس جرين هايتس (GHE) — القسم الأمريكي والقسم الخاص',
        created_at: nowIso,
      },
    ],
  };
}

function migrateLegacyStateIfNeeded(raw: DatabaseState): DatabaseState {
  const seed = createSeedDatabase();
  const state: DatabaseState = {
    ...seed,
    ...raw,
    academicStages: Array.isArray(raw.academicStages) && raw.academicStages.length > 0 ? raw.academicStages : seed.academicStages,
    grades: Array.isArray(raw.grades) && raw.grades.length > 0 ? raw.grades : seed.grades,
    subjects: Array.isArray(raw.subjects) ? raw.subjects : seed.subjects,
    dailyAttendance: Array.isArray(raw.dailyAttendance) ? raw.dailyAttendance : [],
    academicGrades: Array.isArray(raw.academicGrades) ? raw.academicGrades : [],
    schedules: Array.isArray(raw.schedules) ? raw.schedules : [],
    parentMessages: Array.isArray(raw.parentMessages) ? raw.parentMessages : [],
    specialistCases: Array.isArray(raw.specialistCases) ? raw.specialistCases : [],
    financialSummary: Array.isArray(raw.financialSummary) && raw.financialSummary.length > 0 ? raw.financialSummary : seed.financialSummary,
    teacherActivities: Array.isArray(raw.teacherActivities) ? raw.teacherActivities : [],
    supermarketProducts:
      Array.isArray(raw.supermarketProducts) && raw.supermarketProducts.length > 0
        ? raw.supermarketProducts
        : seed.supermarketProducts,
    supermarketSales: Array.isArray(raw.supermarketSales) ? raw.supermarketSales : [],
    supermarketClosures: Array.isArray(raw.supermarketClosures) ? raw.supermarketClosures : [],
  };

  // Migrate any legacy 'national' section code to 'private'
  state.sections = state.sections.map((s) =>
    (s.code as string) === 'national'
      ? {
          ...s,
          code: 'private',
          name_ar: 'القسم الخاص (Private Section)',
          name_en: 'Private Section',
          director_name: 'Private Section Director',
        }
      : s
  );
  state.students = state.students.map((st) =>
    (st.section_code as string) === 'national'
      ? { ...st, section_code: 'private', section_name_ar: 'القسم الخاص (Private Section)' }
      : st
  );
  return state;
}

let memoryState: DatabaseState | null = null;

export function loadDb(): DatabaseState {
  if (memoryState) return memoryState;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as DatabaseState;
      memoryState = migrateLegacyStateIfNeeded(raw);
      const envPass = process.env.GHE_ADMIN_PASSCODE?.trim();
      if (envPass) {
        const h = hashPassword(envPass);
        memoryState.authInitialized = true;
        memoryState.credentials.forEach((c) => {
          c.passwordHash = h;
        });
      }
      return memoryState;
    }
  } catch (err) {
    console.error('Failed loading local DB file, creating fresh state:', err);
  }
  memoryState = createSeedDatabase();
  saveDb(memoryState);
  return memoryState;
}

export function saveDb(state: DatabaseState): void {
  memoryState = state;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.error('Error saving DB:', err);
  }
}

export function appendAuditLog(
  db: DatabaseState,
  actor: AuthUser,
  module: string,
  action: string,
  entityType: string,
  entityId: string,
  summary: string
): void {
  const log: AuditLogRecord = {
    id: uid(),
    actor_name: actor.fullName,
    actor_role: actor.roleNameAr,
    module,
    action,
    entity_type: entityType,
    entity_id: entityId,
    summary,
    created_at: new Date().toISOString(),
  };
  db.auditLogs.unshift(log);

  const sb = getSupabaseClient();
  if (sb) {
    void sb.from('audit_logs').insert({
      actor_id: actor.id,
      actor_name: actor.fullName,
      actor_role: actor.roleNameAr,
      module,
      action,
      entity_type: entityType,
      entity_id: entityId,
      summary,
    });
  }
}

export function clearStagingDataForProduction(db: DatabaseState, actor: AuthUser): void {
  db.appMode = 'production';
  db.permissions = [];
  db.disciplinaryCases = [];
  db.notifications = [];
  db.visitors = [];
  db.exams = [];
  db.examRooms = [];
  db.examAttendance = [];
  db.examViolations = [];
  db.examGrades = [];
  db.dailyAttendance = [];
  db.academicGrades = [];
  db.schedules = [];
  db.parentMessages = [];
  db.specialistCases = [];
  db.teacherActivities = [];
  db.supermarketSales = [];
  db.supermarketClosures = [];
  db.students = db.students.filter((s) => !s.id.startsWith('44444444-'));
  db.parents = db.parents.filter((p) => !p.id.startsWith('55555555-'));
  db.credentials = db.credentials.filter((c) => !c.userId.startsWith('55555555-'));
  appendAuditLog(
    db,
    actor,
    'admin',
    'switch_to_production',
    'system',
    'production',
    'تم الانتقال إلى وضع الإنتاج ومسح جميع البيانات التجريبية'
  );
  saveDb(db);
}
