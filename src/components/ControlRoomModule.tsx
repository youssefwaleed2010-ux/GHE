import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Plus,
  Printer,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  ATTENDANCE_STATUS_LABELS,
  EXAM_STATUS_LABELS,
  EXAM_TYPE_LABELS,
  formatArabicDate,
  statusTextColor,
  VIOLATION_STATUS_LABELS,
} from '../lib/labels';
import type {
  AcademicStageItem,
  AttendanceStatus,
  AuthUser,
  ExamAttendanceRecord,
  ExamGradeRecord,
  ExamRecord,
  ExamRoomRecord,
  ExamType,
  ExamViolationRecord,
  SectionItem,
  StaffItem,
  StudentItem,
  SubjectItem,
} from '../types';
import { ConfirmModal } from './ConfirmModal';

type ControlTab =
  | 'overview'
  | 'exams'
  | 'rooms'
  | 'attendance'
  | 'violations'
  | 'grades'
  | 'approval';

interface ControlRoomModuleProps {
  user: AuthUser;
  students: StudentItem[];
  sections: SectionItem[];
  staff: StaffItem[];
  subjects?: SubjectItem[];
  academicStages?: AcademicStageItem[];
  onRefreshParent: () => void;
}

export const ControlRoomModule: React.FC<ControlRoomModuleProps> = ({
  user,
  students,
  sections,
  staff,
  subjects = [],
  academicStages = [],
  onRefreshParent,
}) => {
  const [tab, setTab] = useState<ControlTab>('overview');
  const [loading, setLoading] = useState(true);
  const [exams, setExams] = useState<ExamRecord[]>([]);
  const [rooms, setRooms] = useState<ExamRoomRecord[]>([]);
  const [attendance, setAttendance] = useState<ExamAttendanceRecord[]>([]);
  const [violations, setViolations] = useState<ExamViolationRecord[]>([]);
  const [grades, setGrades] = useState<ExamGradeRecord[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create Exam form
  const [exSubjectId, setExSubjectId] = useState('');
  const [exSubject, setExSubject] = useState('');
  const [exSectionId, setExSectionId] = useState(user.sectionId || sections[0]?.id || '');
  const [exGradeLevel, setExGradeLevel] = useState('');
  const [exDate, setExDate] = useState(new Date().toISOString().slice(0, 10));
  const [exTime, setExTime] = useState('09:00');
  const [exDuration, setExDuration] = useState(90);
  const [exType, setExType] = useState<ExamType>('final');
  const [exMaxScore, setExMaxScore] = useState(100);

  // Create Room form
  const [rmExamId, setRmExamId] = useState('');
  const [rmName, setRmName] = useState('');
  const [rmLocation, setRmLocation] = useState('');
  const [rmCapacity, setRmCapacity] = useState(20);
  const [rmStartSeat, setRmStartSeat] = useState(1001);
  const [rmStudentIds, setRmStudentIds] = useState<string[]>([]);
  const [rmSupervisorIds, setRmSupervisorIds] = useState<string[]>([]);

  // Attendance form
  const [attExamId, setAttExamId] = useState('');
  const [attRoomId, setAttRoomId] = useState('');
  const [attStudentId, setAttStudentId] = useState('');
  const [attStatus, setAttStatus] = useState<AttendanceStatus>('present');
  const [attDelay, setAttDelay] = useState(0);
  const [attNotes, setAttNotes] = useState('');

  // Violation form
  const [violExamId, setViolExamId] = useState('');
  const [violRoomId, setViolRoomId] = useState('');
  const [violStudentId, setViolStudentId] = useState('');
  const [violDetails, setViolDetails] = useState('');

  // Grades state
  const [gradeExamId, setGradeExamId] = useState('');
  const [gradeDrafts, setGradeDrafts] = useState<
    Record<string, { score: string; is_absent: boolean }>
  >({});

  // Approval confirmation
  const [approveExamTarget, setApproveExamTarget] = useState<ExamRecord | null>(null);
  const [busy, setBusy] = useState(false);

  const canApproveResults = ['dr_dalia', 'american_director', 'private_director'].includes(
    user.roleCode
  );

  const sectionActiveSubjects = useMemo(
    () =>
      subjects.filter(
        (sb) => sb.status === 'active' && (!exSectionId || sb.section_id === exSectionId)
      ),
    [subjects, exSectionId]
  );

  const sectionActiveStages = useMemo(
    () =>
      academicStages.filter(
        (st) => !st.is_archived && (!exSectionId || st.section_id === exSectionId)
      ),
    [academicStages, exSectionId]
  );

  const fetchControlData = async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{
        exams: ExamRecord[];
        rooms: ExamRoomRecord[];
        attendance: ExamAttendanceRecord[];
        violations: ExamViolationRecord[];
        grades: ExamGradeRecord[];
      }>('/api/control/overview');
      setExams(data.exams);
      setRooms(data.rooms);
      setAttendance(data.attendance);
      setViolations(data.violations);
      setGrades(data.grades);
      if (!rmExamId && data.exams[0]) setRmExamId(data.exams[0].id);
      if (!attExamId && data.exams[0]) setAttExamId(data.exams[0].id);
      if (!violExamId && data.exams[0]) setViolExamId(data.exams[0].id);
      if (!gradeExamId && data.exams[0]) setGradeExamId(data.exams[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل بيانات الكنترول');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchControlData();
  }, []);

  // Initialize grade drafts when gradeExamId or grades change
  const selectedGradeExam = useMemo(
    () => exams.find((e) => e.id === gradeExamId),
    [exams, gradeExamId]
  );

  const examStudentsForGrades = useMemo(() => {
    if (!selectedGradeExam) return [];
    // Students in rooms for this exam OR students matching section & grade_level
    const roomStuIds = new Set(
      rooms
        .filter((r) => r.exam_id === selectedGradeExam.id)
        .flatMap((r) => r.students.map((s) => s.student_id))
    );
    const matching = students.filter(
      (s) =>
        roomStuIds.has(s.id) ||
        (s.section_id === selectedGradeExam.section_id &&
          s.grade_level === selectedGradeExam.grade_level)
    );
    return matching;
  }, [selectedGradeExam, rooms, students]);

  useEffect(() => {
    if (!gradeExamId) return;
    const next: Record<string, { score: string; is_absent: boolean }> = {};
    examStudentsForGrades.forEach((st) => {
      const existing = grades.find(
        (g) => g.exam_id === gradeExamId && g.student_id === st.id
      );
      next[st.id] = {
        score:
          existing && existing.score !== null && existing.score !== undefined
            ? String(existing.score)
            : '',
        is_absent: existing?.is_absent || false,
      };
    });
    setGradeDrafts(next);
  }, [gradeExamId, grades, examStudentsForGrades]);

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await apiRequest('/api/control/exams', {
        method: 'POST',
        body: JSON.stringify({
          subject_id: exSubjectId || undefined,
          subject_name: exSubject,
          section_id: exSectionId,
          grade_level: exGradeLevel,
          exam_date: exDate,
          start_time: exTime,
          duration_minutes: Number(exDuration),
          exam_type: exType,
          max_score: Number(exMaxScore),
        }),
      });
      setExSubjectId('');
      setExSubject('');
      setExGradeLevel('');
      setMessage('تم إنشاء الامتحان وإضافته إلى الجدول بنجاح.');
      await fetchControlData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إنشاء الامتحان');
    } finally {
      setBusy(false);
    }
  };

  const handleExamStatusChange = async (examId: string, status: 'scheduled' | 'in_progress' | 'completed') => {
    setError(null);
    try {
      await apiRequest(`/api/control/exams/${examId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await fetchControlData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحديث الحالة');
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await apiRequest('/api/control/rooms', {
        method: 'POST',
        body: JSON.stringify({
          exam_id: rmExamId,
          room_name: rmName,
          location: rmLocation,
          capacity: Number(rmCapacity),
          starting_seat_number: Number(rmStartSeat),
          student_ids: rmStudentIds,
          supervisor_staff_ids: rmSupervisorIds,
        }),
      });
      setRmName('');
      setRmLocation('');
      setRmStudentIds([]);
      setRmSupervisorIds([]);
      setMessage('تم إنشاء اللجنة وتوزيع الطلاب وأرقام الجلوس والمراقبين.');
      await fetchControlData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إنشاء اللجنة');
    } finally {
      setBusy(false);
    }
  };

  const handleRecordAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await apiRequest('/api/control/attendance', {
        method: 'POST',
        body: JSON.stringify({
          exam_id: attExamId,
          exam_room_id: attRoomId,
          student_id: attStudentId,
          status: attStatus,
          delay_minutes: attStatus === 'late' ? Number(attDelay) : 0,
          notes: attNotes,
        }),
      });
      setAttNotes('');
      setMessage('تم تسجيل حالة الحضور في كشف اللجنة.');
      await fetchControlData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الحضور');
    } finally {
      setBusy(false);
    }
  };

  const handleLogViolation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await apiRequest('/api/control/violations', {
        method: 'POST',
        body: JSON.stringify({
          exam_id: violExamId,
          exam_room_id: violRoomId,
          student_id: violStudentId,
          details: violDetails,
        }),
      });
      setViolDetails('');
      setMessage('تم تسجيل المخالفة الامتحانية بنجاح.');
      await fetchControlData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل المخالفة');
    } finally {
      setBusy(false);
    }
  };

  const handleEscalateViolation = async (violationId: string) => {
    setError(null);
    setMessage(null);
    try {
      const res = await apiRequest<{ caseItem: { case_number: string } }>(
        `/api/control/violations/${violationId}/escalate`,
        { method: 'POST' }
      );
      setMessage(`تم ربط المخالفة الامتحانية بنظام الإجراءات التأديبية (${res.caseItem.case_number}).`);
      await fetchControlData();
      onRefreshParent();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر ربط المخالفة');
    }
  };

  const handleSaveGrades = async () => {
    if (!gradeExamId) return;
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const entries = examStudentsForGrades.map((st) => {
        const draft = gradeDrafts[st.id] || { score: '', is_absent: false };
        const parsedScore =
          draft.score.trim() === '' || draft.is_absent ? null : Number(draft.score);
        return {
          student_id: st.id,
          score: parsedScore !== null && !Number.isNaN(parsedScore) ? parsedScore : null,
          is_absent: draft.is_absent,
        };
      });
      await apiRequest('/api/control/grades', {
        method: 'POST',
        body: JSON.stringify({ exam_id: gradeExamId, entries }),
      });
      setMessage('تم حفظ الدرجات ومراجعة النواقص بنجاح.');
      await fetchControlData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ الدرجات');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadTemplate = () => {
    if (!selectedGradeExam) return;
    const rows = examStudentsForGrades.map((st) => ({
      student_code: st.student_code,
      student_name: st.full_name,
      class_name: st.class_name || st.grade_level,
      score: gradeDrafts[st.id]?.score || '',
      absent: gradeDrafts[st.id]?.is_absent ? 'YES' : 'NO',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Grades');
    XLSX.writeFile(wb, `${selectedGradeExam.exam_code}_grades_template.xlsx`);
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedGradeExam) return;
    setError(null);
    setMessage(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

      const nextDrafts = { ...gradeDrafts };
      let matched = 0;
      rows.forEach((row) => {
        const code = String(row.student_code || row['كود الطالب'] || '').trim();
        const student = examStudentsForGrades.find((s) => s.student_code === code);
        if (!student) return;
        const absentRaw = String(row.absent || row['غائب'] || '').toUpperCase();
        const isAbsent = absentRaw === 'YES' || absentRaw === 'TRUE' || absentRaw === '1' || absentRaw === 'نعم';
        const rawScore = row.score ?? row['الدرجة'];
        nextDrafts[student.id] = {
          score: isAbsent || rawScore === undefined || rawScore === null ? '' : String(rawScore),
          is_absent: isAbsent,
        };
        matched++;
      });
      setGradeDrafts(nextDrafts);
      setMessage(`تم استيراد درجات ${matched} طالب من ملف Excel. اضغط "حفظ الدرجات" لاعتماد الإدخال.`);
    } catch {
      setError('تعذر قراءة ملف Excel. تأكد من استخدام النموذج المعتمد.');
    } finally {
      e.target.value = '';
    }
  };

  const handleApproveExamResults = async () => {
    if (!approveExamTarget) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await apiRequest(`/api/control/exams/${approveExamTarget.id}/approve-results`, {
        method: 'POST',
      });
      setMessage(`تم الاعتماد النهائي لنتائج امتحان ${approveExamTarget.subject_name} وإتاحتها لأولياء الأمور.`);
      setApproveExamTarget(null);
      await fetchControlData();
      onRefreshParent();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر اعتماد النتائج');
      setApproveExamTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const controlKpis = useMemo(() => {
    const totalRoomStudents = rooms.reduce((acc, r) => acc + r.students.length, 0);
    return [
      { label: 'عدد الامتحانات', value: exams.length },
      { label: 'الامتحانات القادمة', value: exams.filter((e) => e.status === 'scheduled').length },
      { label: 'عدد اللجان', value: rooms.length },
      { label: 'الطلاب الموزعين', value: totalRoomStudents },
      { label: 'حالات الغياب', value: attendance.filter((a) => a.status === 'absent').length },
      {
        label: 'نتائج غير معتمدة',
        value: exams.filter((e) => e.status !== 'results_approved').length,
      },
    ];
  }, [exams, rooms, attendance]);

  const missingGradesForExam = useMemo(() => {
    if (!gradeExamId) return [];
    return examStudentsForGrades.filter((st) => {
      const d = gradeDrafts[st.id];
      return !d || (!d.is_absent && d.score.trim() === '');
    });
  }, [examStudentsForGrades, gradeDrafts, gradeExamId]);

  const TABS: { id: ControlTab; label: string }[] = [
    { id: 'overview', label: '1. لوحة التحكم' },
    { id: 'exams', label: '2. إدارة الامتحانات' },
    { id: 'rooms', label: '3. إدارة اللجان' },
    { id: 'attendance', label: '4. الحضور والغياب' },
    { id: 'violations', label: '5. المخالفات الامتحانية' },
    { id: 'grades', label: '6. رصد الدرجات' },
    { id: 'approval', label: '7. اعتماد النتائج' },
  ];

  return (
    <div className="space-y-6">
      {/* Header + 7 Sub-page Navigation */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-4 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#14452F]">إدارة الكنترول والامتحانات</h2>
            <p className="text-xs text-slate-600 mt-1">
              الامتحانات، اللجان وأرقام الجلوس، الحضور والغياب، المخالفات، رصد الدرجات (Excel)، والاعتماد النهائي.
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-[#C5A059] text-[#14452F] text-xs font-bold rounded-lg hover:bg-[#FAF9F6] whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" />
            طباعة الكشف الحالي
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#ECEEEB]">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'bg-[#14452F] text-white'
                  : 'bg-[#F4F5F3] text-slate-700 hover:bg-[#E7EAE7]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {message && (
        <div className="p-3.5 bg-[#14452F]/5 border border-[#14452F]/25 rounded-lg text-xs font-bold text-[#14452F] no-print">
          {message}
        </div>
      )}
      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs font-bold text-red-800 no-print">
          {error}
        </div>
      )}

      {/* 1. CONTROL OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {controlKpis.map((k, idx) => (
              <div
                key={idx}
                className="bg-white border border-[#E2E5E1] rounded-xl p-4 flex flex-col justify-between"
              >
                <p className="text-xs font-semibold text-slate-600">{k.label}</p>
                <span className="text-2xl font-bold text-[#14452F] font-mono-num mt-2">
                  {loading ? '—' : k.value}
                </span>
              </div>
            ))}
          </div>

          <div className="bg-white border border-[#E2E5E1] rounded-xl p-5">
            <h3 className="text-base font-bold text-[#14452F] mb-3">حالة الامتحانات الحالية</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FAF9F6] border-b border-[#E2E5E1] text-[#14452F] font-bold">
                    <th className="py-2.5 px-3">الكود</th>
                    <th className="py-2.5 px-3">المادة</th>
                    <th className="py-2.5 px-3">القسم والصف</th>
                    <th className="py-2.5 px-3">التاريخ والموعد</th>
                    <th className="py-2.5 px-3">النوع</th>
                    <th className="py-2.5 px-3">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEB]">
                  {exams.map((ex) => (
                    <tr key={ex.id}>
                      <td className="py-2.5 px-3 font-mono-num font-bold text-[#14452F]">
                        {ex.exam_code}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#14241C]">{ex.subject_name}</td>
                      <td className="py-2.5 px-3">
                        {ex.section_name_ar} · {ex.grade_level}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num">
                        {formatArabicDate(ex.exam_date)} · {ex.start_time}
                      </td>
                      <td className="py-2.5 px-3">{EXAM_TYPE_LABELS[ex.exam_type]}</td>
                      <td className={`py-2.5 px-3 font-bold ${statusTextColor(ex.status)}`}>
                        {EXAM_STATUS_LABELS[ex.status]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. EXAMS MANAGEMENT */}
      {tab === 'exams' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateExam}
            className="lg:col-span-4 bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-3.5 h-fit no-print"
          >
            <h3 className="text-base font-bold text-[#14452F]">إنشاء امتحان جديد</h3>
            <div>
              <label className="block text-xs font-bold text-[#14452F] mb-1">المادة الدراسية</label>
              {sectionActiveSubjects.length > 0 && (
                <select
                  value={exSubjectId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setExSubjectId(id);
                    const found = sectionActiveSubjects.find((s) => s.id === id);
                    if (found) setExSubject(found.name_en || found.name_ar);
                  }}
                  className="w-full mb-2 px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
                >
                  <option value="">-- اختر من المواد المسجلة (أو اكتب يدويًا) --</option>
                  {sectionActiveSubjects.map((sb) => (
                    <option key={sb.id} value={sb.id}>
                      {sb.name_ar} — {sb.name_en} ({sb.code})
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                required
                value={exSubject}
                onChange={(e) => setExSubject(e.target.value)}
                placeholder="اسم المادة في جدول الامتحان..."
                className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">القسم</label>
                <select
                  required
                  value={exSectionId}
                  disabled={Boolean(user.sectionId)}
                  onChange={(e) => {
                    setExSectionId(e.target.value);
                    setExSubjectId('');
                  }}
                  className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white disabled:bg-slate-100"
                >
                  {sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name_ar}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">المرحلة / الصف</label>
                {sectionActiveStages.length > 0 ? (
                  <select
                    required
                    value={exGradeLevel}
                    onChange={(e) => setExGradeLevel(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
                  >
                    <option value="">-- اختر المرحلة --</option>
                    {sectionActiveStages.map((st) => (
                      <option key={st.id} value={st.name_en}>
                        {st.name_en} ({st.name_ar})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    value={exGradeLevel}
                    onChange={(e) => setExGradeLevel(e.target.value)}
                    placeholder="Grade 10 / Prep 1"
                    className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg"
                  />
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">التاريخ</label>
                <input
                  type="date"
                  required
                  value={exDate}
                  onChange={(e) => setExDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">الموعد</label>
                <input
                  type="time"
                  required
                  value={exTime}
                  onChange={(e) => setExTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg font-mono-num"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">المدة (د)</label>
                <input
                  type="number"
                  min={15}
                  value={exDuration}
                  onChange={(e) => setExDuration(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-sm border border-[#D4D9D4] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">النوع</label>
                <select
                  value={exType}
                  onChange={(e) => setExType(e.target.value as ExamType)}
                  className="w-full px-2 py-2 text-xs border border-[#D4D9D4] rounded-lg bg-white"
                >
                  {Object.entries(EXAM_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">الدرجة</label>
                <input
                  type="number"
                  min={10}
                  value={exMaxScore}
                  onChange={(e) => setExMaxScore(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-sm border border-[#D4D9D4] rounded-lg font-mono-num"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 bg-[#14452F] text-white text-sm font-bold rounded-lg hover:bg-[#0E3322] inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              إضافة الامتحان
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#ECEEEB]">
              <h3 className="text-base font-bold text-[#14452F]">جدول الامتحانات المسجلة</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="bg-[#FAF9F6] border-b border-[#E2E5E1] text-[#14452F] font-bold">
                    <th className="py-3 px-3">الكود</th>
                    <th className="py-3 px-3">المادة</th>
                    <th className="py-3 px-3">القسم / الصف</th>
                    <th className="py-3 px-3">الموعد والمدة</th>
                    <th className="py-3 px-3">النوع</th>
                    <th className="py-3 px-3">الحالة وتحديثها</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEB]">
                  {exams.map((ex) => (
                    <tr key={ex.id}>
                      <td className="py-3 px-3 font-mono-num font-bold text-[#14452F]">
                        {ex.exam_code}
                      </td>
                      <td className="py-3 px-3 font-bold">{ex.subject_name}</td>
                      <td className="py-3 px-3">
                        {ex.section_name_ar} · {ex.grade_level}
                      </td>
                      <td className="py-3 px-3 font-mono-num">
                        {formatArabicDate(ex.exam_date)} · {ex.start_time} ({ex.duration_minutes} د)
                      </td>
                      <td className="py-3 px-3">{EXAM_TYPE_LABELS[ex.exam_type]}</td>
                      <td className="py-3 px-3">
                        {ex.status === 'results_approved' ? (
                          <span className="font-bold text-[#14452F]">تم اعتماد النتائج</span>
                        ) : (
                          <select
                            value={ex.status}
                            onChange={(e) =>
                              handleExamStatusChange(
                                ex.id,
                                e.target.value as 'scheduled' | 'in_progress' | 'completed'
                              )
                            }
                            className="px-2 py-1 text-xs border border-[#D8DDD8] rounded bg-white"
                          >
                            <option value="scheduled">مجدول</option>
                            <option value="in_progress">جاري التنفيذ</option>
                            <option value="completed">منتهي (جاهز للاعتماد)</option>
                          </select>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. EXAM ROOMS & SEAT NUMBERS */}
      {tab === 'rooms' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateRoom}
            className="lg:col-span-5 bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-3.5 h-fit no-print"
          >
            <h3 className="text-base font-bold text-[#14452F]">إنشاء لجنة وتوزيع أرقام الجلوس</h3>
            <div>
              <label className="block text-xs font-bold text-[#14452F] mb-1">الامتحان</label>
              <select
                required
                value={rmExamId}
                onChange={(e) => setRmExamId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
              >
                <option value="">-- اختر الامتحان --</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.subject_name} ({ex.grade_level})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">اسم اللجنة</label>
                <input
                  type="text"
                  required
                  value={rmName}
                  onChange={(e) => setRmName(e.target.value)}
                  placeholder="لجنة 102"
                  className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">المكان / القاعة</label>
                <input
                  type="text"
                  required
                  value={rmLocation}
                  onChange={(e) => setRmLocation(e.target.value)}
                  placeholder="الدور الأول - قاعة 102"
                  className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">السعة</label>
                <input
                  type="number"
                  min={1}
                  value={rmCapacity}
                  onChange={(e) => setRmCapacity(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">بدء رقم الجلوس</label>
                <input
                  type="number"
                  min={1}
                  value={rmStartSeat}
                  onChange={(e) => setRmStartSeat(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg font-mono-num"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#14452F] mb-1">توزيع الطلاب على اللجنة</label>
              <div className="max-h-36 overflow-y-auto border border-[#D4D9D4] rounded-lg p-2 space-y-1">
                {students.map((st) => (
                  <label key={st.id} className="flex items-center gap-2 text-xs py-1 px-1 hover:bg-[#FAF9F6] rounded">
                    <input
                      type="checkbox"
                      checked={rmStudentIds.includes(st.id)}
                      onChange={(e) => {
                        if (e.target.checked) setRmStudentIds((p) => [...p, st.id]);
                        else setRmStudentIds((p) => p.filter((id) => id !== st.id));
                      }}
                    />
                    <span>
                      {st.full_name} ({st.class_name})
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#14452F] mb-1">تسجيل المراقبين</label>
              <div className="max-h-28 overflow-y-auto border border-[#D4D9D4] rounded-lg p-2 space-y-1">
                {staff.map((stf) => (
                  <label key={stf.id} className="flex items-center gap-2 text-xs py-1 px-1">
                    <input
                      type="checkbox"
                      checked={rmSupervisorIds.includes(stf.id)}
                      onChange={(e) => {
                        if (e.target.checked) setRmSupervisorIds((p) => [...p, stf.id]);
                        else setRmSupervisorIds((p) => p.filter((id) => id !== stf.id));
                      }}
                    />
                    <span>{stf.full_name}</span>
                  </label>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 bg-[#14452F] text-white text-sm font-bold rounded-lg hover:bg-[#0E3322]"
            >
              حفظ اللجنة وتوليد أرقام الجلوس
            </button>
          </form>

          {/* Printable Room Rosters */}
          <div className="lg:col-span-7 space-y-4">
            {rooms.map((rm) => {
              const ex = exams.find((e) => e.id === rm.exam_id);
              return (
                <div key={rm.id} className="bg-white border border-[#E2E5E1] rounded-xl p-5 print-sheet">
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#ECEEEB]">
                    <div>
                      <h4 className="text-base font-bold text-[#14452F]">{rm.room_name}</h4>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {ex?.subject_name} · المكان: {rm.location} · السعة:{' '}
                        <span className="font-mono-num">{rm.capacity}</span>
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        المراقبون:{' '}
                        {rm.supervisors.map((s) => s.staff_name).join('، ') || 'غير محدد'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="no-print inline-flex items-center gap-1 px-3 py-1.5 bg-[#FAF9F6] border border-[#C5A059] text-[#14452F] text-xs font-bold rounded-lg"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      طباعة كشف اللجنة
                    </button>
                  </div>

                  <table className="w-full text-right text-xs mt-3 border-collapse">
                    <thead>
                      <tr className="bg-[#FAF9F6] border-b border-[#E2E5E1] text-[#14452F] font-bold">
                        <th className="py-2 px-2">رقم الجلوس</th>
                        <th className="py-2 px-2">كود الطالب</th>
                        <th className="py-2 px-2">اسم الطالب</th>
                        <th className="py-2 px-2">الفصل</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEEEB]">
                      {rm.students.map((st) => (
                        <tr key={st.id}>
                          <td className="py-2 px-2 font-mono-num font-bold text-[#14452F]">
                            {st.seat_number}
                          </td>
                          <td className="py-2 px-2 font-mono-num text-slate-600">
                            {st.student_code}
                          </td>
                          <td className="py-2 px-2 font-semibold">{st.student_name}</td>
                          <td className="py-2 px-2">{st.class_name}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. ATTENDANCE & ABSENCE */}
      {tab === 'attendance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleRecordAttendance}
            className="lg:col-span-4 bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-3.5 h-fit no-print"
          >
            <h3 className="text-base font-bold text-[#14452F]">تسجيل الحضور والغياب والتأخير</h3>
            <div>
              <label className="block text-xs font-bold text-[#14452F] mb-1">الامتحان</label>
              <select
                required
                value={attExamId}
                onChange={(e) => {
                  setAttExamId(e.target.value);
                  setAttRoomId('');
                }}
                className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
              >
                <option value="">-- اختر الامتحان --</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.subject_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#14452F] mb-1">اللجنة</label>
              <select
                required
                value={attRoomId}
                onChange={(e) => setAttRoomId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
              >
                <option value="">-- اختر اللجنة --</option>
                {rooms
                  .filter((r) => !attExamId || r.exam_id === attExamId)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.room_name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#14452F] mb-1">الطالب</label>
              <select
                required
                value={attStudentId}
                onChange={(e) => setAttStudentId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
              >
                <option value="">-- اختر الطالب --</option>
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.full_name} ({st.class_name})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">الحالة</label>
                <select
                  value={attStatus}
                  onChange={(e) => setAttStatus(e.target.value as AttendanceStatus)}
                  className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
                >
                  <option value="present">حاضر</option>
                  <option value="absent">غائب</option>
                  <option value="late">متأخر</option>
                </select>
              </div>
              {attStatus === 'late' && (
                <div>
                  <label className="block text-xs font-bold text-[#14452F] mb-1">دقائق التأخير</label>
                  <input
                    type="number"
                    min={1}
                    value={attDelay}
                    onChange={(e) => setAttDelay(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg font-mono-num"
                  />
                </div>
              )}
            </div>
            <input
              type="text"
              value={attNotes}
              onChange={(e) => setAttNotes(e.target.value)}
              placeholder="ملاحظات الحضور (اختياري)..."
              className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 bg-[#14452F] text-white text-sm font-bold rounded-lg"
            >
              حفظ في كشف الحضور
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-[#E2E5E1] rounded-xl overflow-hidden print-sheet">
            <div className="px-5 py-4 border-b border-[#ECEEEB] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#14452F]">كشف الحضور والغياب الامتحاني</h3>
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print inline-flex items-center gap-1 px-3 py-1.5 bg-[#FAF9F6] border border-[#C5A059] text-xs font-bold text-[#14452F] rounded-lg"
              >
                <Printer className="w-3.5 h-3.5" />
                استخراج / طباعة الكشف
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="bg-[#FAF9F6] border-b border-[#E2E5E1] text-[#14452F] font-bold">
                    <th className="py-3 px-3">الطالب</th>
                    <th className="py-3 px-3">رقم الجلوس</th>
                    <th className="py-3 px-3">اللجنة</th>
                    <th className="py-3 px-3">الحالة</th>
                    <th className="py-3 px-3">التأخير</th>
                    <th className="py-3 px-3">ملاحظات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEB]">
                  {attendance.map((a) => (
                    <tr key={a.id}>
                      <td className="py-3 px-3 font-bold">{a.student_name}</td>
                      <td className="py-3 px-3 font-mono-num">{a.seat_number || '—'}</td>
                      <td className="py-3 px-3">{a.room_name}</td>
                      <td className={`py-3 px-3 font-bold ${statusTextColor(a.status)}`}>
                        {ATTENDANCE_STATUS_LABELS[a.status]}
                      </td>
                      <td className="py-3 px-3 font-mono-num">
                        {a.delay_minutes > 0 ? `${a.delay_minutes} دقيقة` : '—'}
                      </td>
                      <td className="py-3 px-3 text-slate-600">{a.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 5. EXAM VIOLATIONS */}
      {tab === 'violations' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleLogViolation}
            className="lg:col-span-4 bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-3.5 h-fit no-print"
          >
            <h3 className="text-base font-bold text-[#14452F]">تسجيل مخالفة امتحانية</h3>
            <div>
              <label className="block text-xs font-bold text-[#14452F] mb-1">الامتحان</label>
              <select
                required
                value={violExamId}
                onChange={(e) => setViolExamId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
              >
                <option value="">-- اختر الامتحان --</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.subject_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#14452F] mb-1">اللجنة</label>
              <select
                required
                value={violRoomId}
                onChange={(e) => setViolRoomId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
              >
                <option value="">-- اختر اللجنة --</option>
                {rooms
                  .filter((r) => !violExamId || r.exam_id === violExamId)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.room_name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#14452F] mb-1">الطالب</label>
              <select
                required
                value={violStudentId}
                onChange={(e) => setViolStudentId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
              >
                <option value="">-- اختر الطالب --</option>
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.full_name} ({st.class_name})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#14452F] mb-1">تفاصيل الواقعة</label>
              <textarea
                required
                rows={4}
                value={violDetails}
                onChange={(e) => setViolDetails(e.target.value)}
                placeholder="اكتب تفاصيل المخالفة الامتحانية بدقة..."
                className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 bg-[#14452F] text-white text-sm font-bold rounded-lg"
            >
              تسجيل المخالفة
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#ECEEEB]">
              <h3 className="text-base font-bold text-[#14452F]">سجل المخالفات الامتحانية</h3>
            </div>
            <div className="divide-y divide-[#ECEEEB]">
              {violations.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  لا توجد مخالفات امتحانية مرصودة.
                </div>
              ) : (
                violations.map((v) => (
                  <div key={v.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#14241C]">
                        {v.student_name} · {v.class_name} ({v.exam_subject})
                      </p>
                      <p className="text-xs text-slate-600 mt-1">{v.details}</p>
                      <p className="text-[11px] text-slate-500 mt-1">
                        اللجنة: {v.room_name} · الحالة: <strong>{VIOLATION_STATUS_LABELS[v.status]}</strong>
                        {v.linked_case_number && (
                          <span className="text-[#14452F] font-mono-num mr-2">
                            · رقم الحالة التأديبية: {v.linked_case_number}
                          </span>
                        )}
                      </p>
                    </div>
                    {!v.linked_case_id && (
                      <button
                        type="button"
                        onClick={() => handleEscalateViolation(v.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold rounded-lg whitespace-nowrap shrink-0"
                      >
                        <ShieldAlert className="w-4 h-4" />
                        ربط بالإجراءات التأديبية
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6. GRADES ENTRY & EXCEL IMPORT */}
      {tab === 'grades' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E5E1] rounded-xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 no-print">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">اختر الامتحان لرصد الدرجات</label>
                <select
                  value={gradeExamId}
                  onChange={(e) => setGradeExamId(e.target.value)}
                  className="px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white min-w-[240px]"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.subject_name} ({ex.grade_level})
                    </option>
                  ))}
                </select>
              </div>
              {missingGradesForExam.length > 0 && (
                <div className="mt-4 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-xs font-bold text-amber-800 inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  <span>تنبيه: يوجد {missingGradesForExam.length} درجة ناقصة لم تُرصد</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#D8DDD8] text-xs font-bold text-[#14452F] rounded-lg hover:bg-[#FAF9F6]"
              >
                <Download className="w-4 h-4" />
                تحميل نموذج Excel
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#F4F5F3] border border-[#D8DDD8] text-xs font-bold text-[#14452F] rounded-lg hover:bg-[#E7EAE7] cursor-pointer">
                <Upload className="w-4 h-4" />
                استيراد من Excel
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleImportExcel}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                disabled={busy || selectedGradeExam?.status === 'results_approved'}
                onClick={handleSaveGrades}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#14452F] text-white text-xs font-bold rounded-lg hover:bg-[#0E3322] disabled:opacity-50"
              >
                <FileSpreadsheet className="w-4 h-4" />
                حفظ الدرجات
              </button>
            </div>
          </div>

          <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden print-sheet">
            <div className="px-5 py-4 border-b border-[#ECEEEB] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#14452F]">
                كشف رصد الدرجات — {selectedGradeExam?.subject_name || ''} (النهاية العظمى:{' '}
                <span className="font-mono-num">{selectedGradeExam?.max_score || 100}</span>)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="bg-[#FAF9F6] border-b border-[#E2E5E1] text-[#14452F] font-bold">
                    <th className="py-3 px-3">كود الطالب</th>
                    <th className="py-3 px-3">اسم الطالب</th>
                    <th className="py-3 px-3">الفصل</th>
                    <th className="py-3 px-3">الدرجة</th>
                    <th className="py-3 px-3">غائب</th>
                    <th className="py-3 px-3">حالة الرصد</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEB]">
                  {examStudentsForGrades.map((st) => {
                    const draft = gradeDrafts[st.id] || { score: '', is_absent: false };
                    const isMissing = !draft.is_absent && draft.score.trim() === '';
                    const locked = selectedGradeExam?.status === 'results_approved';
                    return (
                      <tr key={st.id}>
                        <td className="py-2.5 px-3 font-mono-num text-[#14452F] font-semibold">
                          {st.student_code}
                        </td>
                        <td className="py-2.5 px-3 font-bold">{st.full_name}</td>
                        <td className="py-2.5 px-3">{st.class_name}</td>
                        <td className="py-2.5 px-3">
                          <input
                            type="number"
                            min={0}
                            max={selectedGradeExam?.max_score || 100}
                            disabled={draft.is_absent || locked}
                            value={draft.is_absent ? '' : draft.score}
                            onChange={(e) =>
                              setGradeDrafts((prev) => ({
                                ...prev,
                                [st.id]: { ...draft, score: e.target.value },
                              }))
                            }
                            className="w-24 px-2.5 py-1.5 border border-[#D4D9D4] rounded font-mono-num disabled:bg-slate-100"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="checkbox"
                            disabled={locked}
                            checked={draft.is_absent}
                            onChange={(e) =>
                              setGradeDrafts((prev) => ({
                                ...prev,
                                [st.id]: {
                                  score: e.target.checked ? '' : draft.score,
                                  is_absent: e.target.checked,
                                },
                              }))
                            }
                          />
                        </td>
                        <td className="py-2.5 px-3 font-bold">
                          {locked ? (
                            <span className="text-[#14452F]">معتمد نهائيًا</span>
                          ) : draft.is_absent ? (
                            <span className="text-red-700">غائب</span>
                          ) : isMissing ? (
                            <span className="text-amber-700">درجة ناقصة</span>
                          ) : (
                            <span className="text-[#14452F]">مرصودة</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 7. RESULTS APPROVAL */}
      {tab === 'approval' && (
        <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#ECEEEB]">
            <h3 className="text-base font-bold text-[#14452F]">اعتماد النتائج النهائية</h3>
            <p className="text-xs text-slate-600 mt-1">
              لا تظهر أي نتيجة نهائية لولي الأمر قبل اعتمادها من المسؤول المخول (د. داليا أو مديرة القسم المختصة). لا يملك موظف الكنترول صلاحية الاعتماد النهائي.
            </p>
          </div>
          <div className="divide-y divide-[#ECEEEB]">
            {exams.map((ex) => {
              const exGrades = grades.filter((g) => g.exam_id === ex.id);
              const missing = exGrades.filter((g) => g.is_missing).length;
              return (
                <div
                  key={ex.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                >
                  <div>
                    <p className="text-sm font-bold text-[#14241C]">
                      {ex.subject_name} · {ex.grade_level} ({ex.section_name_ar})
                    </p>
                    <p className="text-xs text-slate-600 mt-1">
                      عدد الدرجات المرصودة:{' '}
                      <strong className="font-mono-num">{exGrades.length}</strong> · الدرجات الناقصة:{' '}
                      <strong className="font-mono-num">{missing}</strong> · الحالة:{' '}
                      <strong className={statusTextColor(ex.status)}>
                        {EXAM_STATUS_LABELS[ex.status]}
                      </strong>
                    </p>
                    {ex.results_approved_by_name && (
                      <p className="text-xs text-[#14452F] mt-1 font-semibold">
                        اعتمدتها: {ex.results_approved_by_name} بتاريخ{' '}
                        {formatArabicDate(ex.results_approved_at)}
                      </p>
                    )}
                  </div>

                  {ex.status !== 'results_approved' && (
                    <div className="shrink-0">
                      {canApproveResults ? (
                        <button
                          type="button"
                          onClick={() => setApproveExamTarget(ex)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#14452F] text-white text-xs font-bold rounded-lg hover:bg-[#0E3322]"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          اعتماد النتائج وإعلانها لأولياء الأمور
                        </button>
                      ) : (
                        <span className="text-xs text-slate-500 font-semibold">
                          بانتظار اعتماد مديرة القسم أو د. داليا
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(approveExamTarget)}
        title="تأكيد الاعتماد النهائي للنتائج"
        description={`سيتم اعتماد نتائج امتحان "${approveExamTarget?.subject_name}" وإظهارها فورًا في حسابات أولياء الأمور. لا يمكن تعديل الدرجات بعد الاعتماد.`}
        busy={busy}
        onCancel={() => setApproveExamTarget(null)}
        onConfirm={handleApproveExamResults}
      />
    </div>
  );
};
