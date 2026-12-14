import type {
  AttendanceStatus,
  DailyAttendanceStatus,
  DisciplinaryStatus,
  ExamStatus,
  ExamType,
  PermissionStatus,
  RoleCode,
  ViolationStatus,
} from '../types';

export const ROLE_DISPLAY_LABELS: Record<RoleCode, string> = {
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

export const PERMISSION_STATUS_LABELS: Record<PermissionStatus, string> = {
  new: 'جديد',
  under_review: 'قيد المراجعة',
  approved: 'تمت الموافقة',
  rejected: 'مرفوض',
  handed_over: 'تم التسليم',
  closed: 'مغلق',
};

export const PERMISSION_SOURCE_LABELS: Record<
  'parent_portal' | 'reception_walkin' | 'reception_phone',
  string
> = {
  parent_portal: 'حساب ولي الأمر',
  reception_walkin: 'استقبال (حضوري)',
  reception_phone: 'استقبال (هاتفي)',
};

export const DISCIPLINARY_STATUS_LABELS: Record<DisciplinaryStatus, string> = {
  new: 'جديدة',
  under_review: 'قيد المراجعة',
  pending_approval: 'بانتظار الاعتماد',
  approved: 'معتمدة',
  parent_notified: 'تم إخطار ولي الأمر',
  executed: 'تم التنفيذ',
  closed: 'مغلقة',
};

export const EXAM_TYPE_LABELS: Record<ExamType, string> = {
  final: 'نهائي',
  midterm: 'منتصف الفصل',
  monthly: 'شهري',
  practical: 'عملي',
};

export const EXAM_STATUS_LABELS: Record<ExamStatus, string> = {
  scheduled: 'مجدول',
  in_progress: 'جاري التنفيذ',
  completed: 'منتهي (بانتظار الاعتماد)',
  results_approved: 'تم اعتماد النتائج',
};

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: 'حاضر',
  absent: 'غائب',
  late: 'متأخر',
};

export const DAILY_ATTENDANCE_LABELS: Record<DailyAttendanceStatus, string> = {
  present: 'حاضر',
  absent: 'غائب',
  late: 'متأخر',
  excused: 'غياب بعذر',
};

export const VIOLATION_STATUS_LABELS: Record<ViolationStatus, string> = {
  reported: 'مرصودة',
  under_review: 'قيد المراجعة',
  linked_to_disciplinary: 'محالة للإجراءات التأديبية',
  resolved: 'تمت المعالجة',
};

export const SPECIALIST_PROGRESS_LABELS: Record<
  'active' | 'monitoring' | 'resolved' | 'closed',
  string
> = {
  active: 'متابعة نشطة',
  monitoring: 'تحت الملاحظة',
  resolved: 'تحسن ملحوظ',
  closed: 'مغلق',
};

export function formatArabicDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('ar-EG', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

export function formatArabicDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('ar-EG', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function statusTextColor(status: string): string {
  if (
    ['approved', 'handed_over', 'executed', 'results_approved', 'present', 'resolved'].includes(
      status
    )
  ) {
    return 'text-[#14452F]';
  }
  if (['rejected', 'absent', 'reported'].includes(status)) {
    return 'text-red-700';
  }
  if (
    [
      'under_review',
      'pending_approval',
      'late',
      'in_progress',
      'parent_notified',
      'monitoring',
      'excused',
    ].includes(status)
  ) {
    return 'text-amber-700';
  }
  return 'text-slate-600';
}
