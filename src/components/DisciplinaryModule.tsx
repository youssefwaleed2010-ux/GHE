import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Eye,
  FilePlus2,
  Lock,
  Printer,
  Search,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  DISCIPLINARY_STATUS_LABELS,
  formatArabicDate,
  formatArabicDateTime,
  statusTextColor,
} from '../lib/labels';
import type {
  AcademicStageItem,
  AuthUser,
  ClassItem,
  DisciplinaryActionType,
  DisciplinaryCaseRecord,
  DisciplinaryStatus,
  SectionItem,
  StudentItem,
} from '../types';
import { ConfirmModal } from './ConfirmModal';
import { PrintableDisciplinaryNotice } from './PrintableDisciplinaryNotice';

interface DisciplinaryModuleProps {
  user: AuthUser;
  cases: DisciplinaryCaseRecord[];
  actions: DisciplinaryActionType[];
  students: StudentItem[];
  sections: SectionItem[];
  academicStages?: AcademicStageItem[];
  classes?: ClassItem[];
  onRefresh: () => void;
}

export const DisciplinaryModule: React.FC<DisciplinaryModuleProps> = ({
  user,
  cases,
  actions,
  students,
  sections,
  academicStages = [],
  classes = [],
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<DisciplinaryStatus | 'all'>('all');
  const [sectionFilter, setSectionFilter] = useState<string>('all');

  // New Incident Modal with cascading filter
  const [createOpen, setCreateOpen] = useState(false);
  const [formSectionId, setFormSectionId] = useState<string>(user.sectionId || '');
  const [formStageId, setFormStageId] = useState<string>('');
  const [formClassId, setFormClassId] = useState<string>('');
  const [studentQuery, setStudentQuery] = useState<string>('');
  const [studentId, setStudentId] = useState('');
  const [incidentDate, setIncidentDate] = useState(new Date().toISOString().slice(0, 10));
  const [incidentDetails, setIncidentDetails] = useState('');
  const [proposedActionId, setProposedActionId] = useState('');
  const [supervisorNotesInput, setSupervisorNotesInput] = useState('');
  const [studentResponseInput, setStudentResponseInput] = useState('');
  const [confidentialInput, setConfidentialInput] = useState('');
  const [hasInvestigationInput, setHasInvestigationInput] = useState(false);
  const [investigationReportInput, setInvestigationReportInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Action Types Config Modal
  const [actionsConfigOpen, setActionsConfigOpen] = useState(false);
  const [newActionAr, setNewActionAr] = useState('');
  const [newActionEn, setNewActionEn] = useState('');
  const [newActionDesc, setNewActionDesc] = useState('');
  const [newActionEscalate, setNewActionEscalate] = useState(false);

  // Detail & Print
  const [selected, setSelected] = useState<DisciplinaryCaseRecord | null>(null);
  const [printItem, setPrintItem] = useState<DisciplinaryCaseRecord | null>(null);

  // Transition inputs
  const [editSupNotes, setEditSupNotes] = useState('');
  const [editStudentResponse, setEditStudentResponse] = useState('');
  const [editConfNotes, setEditConfNotes] = useState('');
  const [editHasInvestigation, setEditHasInvestigation] = useState(false);
  const [editInvestigationReport, setEditInvestigationReport] = useState('');
  const [transitionNotes, setTransitionNotes] = useState('');
  const [parentSignature, setParentSignature] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    danger?: boolean;
    payload: Record<string, unknown>;
  } | null>(null);

  // ONLY supervisors and specialists initiate disciplinary incidents and investigations (NOT teachers, NOT Dr. Dalia)
  const canCreate = ['student_supervisor', 'specialist'].includes(user.roleCode);
  const isSectionDirector = ['american_director', 'private_director'].includes(user.roleCode);
  const canManageActions = ['dr_dalia', 'american_director', 'private_director'].includes(
    user.roleCode
  );
  const canViewConfidential = [
    'dr_dalia',
    'student_supervisor',
    'specialist',
    'american_director',
    'private_director',
  ].includes(user.roleCode);

  const cascadingStages = useMemo(
    () =>
      academicStages.filter(
        (st) => !st.is_archived && (!formSectionId || st.section_id === formSectionId)
      ),
    [academicStages, formSectionId]
  );

  const cascadingClasses = useMemo(
    () =>
      classes.filter(
        (cl) =>
          !cl.is_archived &&
          (!formSectionId || cl.section_id === formSectionId) &&
          (!formStageId || cl.stage_id === formStageId)
      ),
    [classes, formSectionId, formStageId]
  );

  const cascadingStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return students.filter((st) => {
      if (formSectionId && st.section_id !== formSectionId) return false;
      if (formStageId && st.stage_id && st.stage_id !== formStageId) return false;
      if (formClassId && st.class_id !== formClassId) return false;
      if (q && !`${st.full_name} ${st.student_code} ${st.class_name || ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [students, formSectionId, formStageId, formClassId, studentQuery]);

  const activeActions = useMemo(() => actions.filter((a) => a.is_active), [actions]);
  const selectedStudent = useMemo(
    () => students.find((s) => s.id === studentId),
    [students, studentId]
  );

  const filteredCases = useMemo(() => {
    return cases.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (sectionFilter !== 'all' && c.section_id !== sectionFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${c.case_number} ${c.student_name} ${c.class_name} ${c.incident_details} ${c.proposed_action_name} ${c.reported_by_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [cases, statusFilter, sectionFilter, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/disciplinary', {
        method: 'POST',
        body: JSON.stringify({
          student_id: studentId,
          incident_date: incidentDate,
          incident_details: incidentDetails,
          proposed_action_id: proposedActionId,
          supervisor_notes: supervisorNotesInput || undefined,
          student_response: studentResponseInput || undefined,
          confidential_specialist_notes: confidentialInput || undefined,
          has_investigation: hasInvestigationInput,
          investigation_report: hasInvestigationInput ? investigationReportInput : undefined,
        }),
      });
      setCreateOpen(false);
      setStudentId('');
      setIncidentDetails('');
      setProposedActionId('');
      setSupervisorNotesInput('');
      setStudentResponseInput('');
      setConfidentialInput('');
      setHasInvestigationInput(false);
      setInvestigationReportInput('');
      onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر تسجيل الواقعة');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddActionType = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/disciplinary/actions', {
        method: 'POST',
        body: JSON.stringify({
          name_ar: newActionAr,
          name_en: newActionEn,
          description: newActionDesc,
          requires_escalation: newActionEscalate,
        }),
      });
      setNewActionAr('');
      setNewActionEn('');
      setNewActionDesc('');
      setNewActionEscalate(false);
      onRefresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'تعذر الإضافة');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActionActive = async (act: DisciplinaryActionType) => {
    await apiRequest(`/api/disciplinary/actions/${act.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active: !act.is_active }),
    });
    onRefresh();
  };

  const executeTransition = async (payload: Record<string, unknown>) => {
    if (!selected) return;
    setSubmitting(true);
    setActionError(null);
    try {
      const res = await apiRequest<{ caseItem: DisciplinaryCaseRecord }>(
        `/api/disciplinary/${selected.id}/transition`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      setSelected(res.caseItem);
      setTransitionNotes('');
      setParentSignature('');
      setConfirmState(null);
      onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر تنفيذ التحديث');
      setConfirmState(null);
    } finally {
      setSubmitting(false);
    }
  };

  const openDetail = (c: DisciplinaryCaseRecord) => {
    setActionError(null);
    setSelected(c);
    setEditSupNotes(c.supervisor_notes || '');
    setEditStudentResponse(c.student_response || '');
    setEditConfNotes(c.confidential_specialist_notes || '');
    setEditHasInvestigation(Boolean(c.has_investigation));
    setEditInvestigationReport(c.investigation_report || '');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#14452F]">الإجراءات التأديبية والانضباط السلوكي</h2>
          <p className="text-xs text-slate-600 mt-1 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#14452F] shrink-0" />
            <span>
              يختص المشرفون والأخصائيون بتسجيل الوقائع وكتابة محاضر التحقيق وإرسالها لمديرة القسم أولًا، وتُرفع إلى د. داليا فوريًا فقط إذا رأت مديرة القسم تصعيدها.
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {canManageActions && (
            <button
              type="button"
              onClick={() => setActionsConfigOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-white border border-[#C5A059] text-[#14452F] text-xs font-bold rounded-lg hover:bg-[#FAF9F6] whitespace-nowrap"
            >
              <Settings className="w-4 h-4" />
              إدارة أنواع الإجراءات
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#14452F] text-white text-sm font-bold rounded-lg hover:bg-[#0E3322] whitespace-nowrap"
            >
              <FilePlus2 className="w-4 h-4" />
              تسجيل واقعة جديدة
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث برقم الحالة، اسم الطالب، الفصل، وصف الواقعة، أو الموظف..."
              className="w-full pr-9 pl-3 py-2 text-sm border border-[#D8DDD8] rounded-lg focus:outline-none focus:border-[#14452F]"
            />
          </div>
          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-[#D8DDD8] rounded-lg bg-white"
          >
            <option value="all">جميع الأقسام</option>
            {sections.map((sec) => (
              <option key={sec.id} value={sec.id}>
                {sec.name_ar}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              'all',
              'new',
              'under_review',
              'pending_approval',
              'approved',
              'parent_notified',
              'executed',
              'closed',
            ] as const
          ).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === st
                  ? 'bg-[#14452F] text-white'
                  : 'bg-[#F4F5F3] text-slate-700 hover:bg-[#E7EAE7]'
              }`}
            >
              {st === 'all' ? 'الكل' : DISCIPLINARY_STATUS_LABELS[st]}
            </button>
          ))}
        </div>
      </div>

      {/* Disciplinary Registry Table */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse min-w-[1150px]">
            <thead>
              <tr className="bg-[#FAF9F6] border-b border-[#E2E5E1] text-xs font-bold text-[#14452F]">
                <th className="py-3 px-3">رقم الحالة</th>
                <th className="py-3 px-3">الطالب والفصل والقسم</th>
                <th className="py-3 px-3">وصف الواقعة</th>
                <th className="py-3 px-3">الإجراء</th>
                <th className="py-3 px-3">تاريخ التسجيل</th>
                <th className="py-3 px-3">الموظف المسؤول</th>
                <th className="py-3 px-3">حالة المراجعة</th>
                <th className="py-3 px-3">المسؤول عن الاعتماد</th>
                <th className="py-3 px-3">إبلاغ ولي الأمر</th>
                <th className="py-3 px-3">توقيع الاستلام</th>
                <th className="py-3 px-3">الملاحظات والمتابعة</th>
                <th className="py-3 px-3">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEEB] text-xs">
              {filteredCases.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-12 text-center text-sm text-slate-500">
                    لا توجد حالات تأديبية مسجلة ضمن معايير البحث وصلاحيات الدور الحالي.
                  </td>
                </tr>
              ) : (
                filteredCases.map((c) => (
                  <tr key={c.id} className="hover:bg-[#FAF9F6]/70">
                    <td className="py-3 px-3 font-mono-num font-bold text-[#14452F] whitespace-nowrap">
                      {c.case_number}
                      {c.has_investigation && (
                        <span className="block text-[10px] text-[#14452F] font-semibold">
                          محضر تحقيق رسمي
                        </span>
                      )}
                      {c.escalated_to_dalia && (
                        <span className="block text-[10px] text-amber-700 font-normal">
                          مصعّدة لـ د. داليا
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-bold text-[#14241C]">{c.student_name}</div>
                      <div className="text-[11px] text-slate-500">
                        {c.class_name} · {c.section_name_ar}
                      </div>
                    </td>
                    <td className="py-3 px-3 max-w-[200px] truncate text-slate-700" title={c.incident_details}>
                      {c.incident_details}
                    </td>
                    <td className="py-3 px-3 font-semibold text-[#14241C] whitespace-nowrap">
                      {c.proposed_action_name}
                    </td>
                    <td className="py-3 px-3 font-mono-num text-slate-600 whitespace-nowrap">
                      {formatArabicDate(c.incident_date)}
                    </td>
                    <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                      {c.reported_by_name}
                    </td>
                    <td className={`py-3 px-3 font-bold whitespace-nowrap ${statusTextColor(c.status)}`}>
                      {DISCIPLINARY_STATUS_LABELS[c.status]}
                    </td>
                    <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                      {c.approved_by_name ||
                        (c.escalated_to_dalia ? 'د. داليا' : 'مديرة القسم')}
                    </td>
                    <td className="py-3 px-3 font-mono-num text-slate-600 whitespace-nowrap">
                      {c.parent_notified_at ? formatArabicDate(c.parent_notified_at) : 'لم يُخطر بعد'}
                    </td>
                    <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                      {c.parent_signature || '—'}
                    </td>
                    <td className="py-3 px-3 max-w-[160px] truncate text-slate-600">
                      {c.supervisor_notes || '—'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetail(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#F4F5F3] hover:bg-[#E7EAE7] text-[#14452F] font-semibold rounded-md"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          إدارة
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintItem(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-[#C5A059] hover:bg-[#FAF9F6] text-[#14452F] font-semibold rounded-md"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          إخطار
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Incident Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white border border-[#D8DDD8] rounded-xl shadow-xl overflow-hidden my-6">
            <div className="px-6 py-4 bg-[#14452F] text-white flex items-center justify-between">
              <h3 className="text-base font-bold">تسجيل واقعة / إحالة تأديبية جديدة</h3>
              <button type="button" onClick={() => setCreateOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-[#FAF9F6] border border-[#E2E5E1] rounded-lg">
                <div>
                  <label className="block text-[11px] font-bold text-[#14452F] mb-1">1. القسم</label>
                  <select
                    value={formSectionId}
                    disabled={Boolean(user.sectionId)}
                    onChange={(e) => {
                      setFormSectionId(e.target.value);
                      setFormStageId('');
                      setFormClassId('');
                      setStudentId('');
                    }}
                    className="w-full px-2.5 py-2 text-xs border border-[#D4D9D4] rounded-lg bg-white disabled:bg-slate-100"
                  >
                    <option value="">كل الأقسام</option>
                    {sections.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        {sec.name_ar}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#14452F] mb-1">2. المرحلة</label>
                  <select
                    value={formStageId}
                    onChange={(e) => {
                      setFormStageId(e.target.value);
                      setFormClassId('');
                      setStudentId('');
                    }}
                    className="w-full px-2.5 py-2 text-xs border border-[#D4D9D4] rounded-lg bg-white"
                  >
                    <option value="">كل المراحل</option>
                    {cascadingStages.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name_en} ({st.name_ar})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#14452F] mb-1">3. الفصل</label>
                  <select
                    value={formClassId}
                    onChange={(e) => {
                      setFormClassId(e.target.value);
                      setStudentId('');
                    }}
                    className="w-full px-2.5 py-2 text-xs border border-[#D4D9D4] rounded-lg bg-white"
                  >
                    <option value="">كل الفصول</option>
                    {cascadingClasses.map((cl) => (
                      <option key={cl.id} value={cl.id}>
                        {cl.class_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1.5">
                  اختيار الطالب (بحث بالاسم أو الكود)
                </label>
                <input
                  type="text"
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder="ابحث باسم الطالب أو كوده..."
                  className="w-full mb-2 px-3 py-1.5 text-xs border border-[#D4D9D4] rounded-lg bg-white"
                />
                <select
                  required
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#D4D9D4] rounded-lg bg-white"
                >
                  <option value="">-- اختر الطالب ({cascadingStudents.length} طالب) --</option>
                  {cascadingStudents.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.full_name} ({st.class_name} · {st.section_name_ar})
                    </option>
                  ))}
                </select>
              </div>

              {selectedStudent && (
                <div className="p-3 bg-[#FAF9F6] border border-[#E2E5E1] rounded-lg grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500">القسم (تلقائي): </span>
                    <span className="font-bold text-[#14452F]">
                      {selectedStudent.section_name_ar}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">الفصل (تلقائي): </span>
                    <span className="font-bold text-[#14452F]">
                      {selectedStudent.class_name}
                    </span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#14452F] mb-1.5">
                    تاريخ الواقعة
                  </label>
                  <input
                    type="date"
                    required
                    value={incidentDate}
                    onChange={(e) => setIncidentDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#14452F] mb-1.5">
                    الإجراء المقترح وفق اللائحة
                  </label>
                  <select
                    required
                    value={proposedActionId}
                    onChange={(e) => setProposedActionId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
                  >
                    <option value="">-- اختر الإجراء --</option>
                    {activeActions.map((act) => (
                      <option key={act.id} value={act.id}>
                        {act.name_ar}
                        {act.requires_escalation ? ' (يتطلب اعتماد د. داليا)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1.5">
                  تفاصيل الواقعة (كتابة يدوية مفتوحة)
                </label>
                <textarea
                  required
                  rows={4}
                  value={incidentDetails}
                  onChange={(e) => setIncidentDetails(e.target.value)}
                  placeholder="صف الواقعة بدقة وموضوعية..."
                  className="w-full px-3 py-2.5 text-sm border border-[#D4D9D4] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1.5">
                  رد الطالب / أقواله (اختياري)
                </label>
                <textarea
                  rows={2}
                  value={studentResponseInput}
                  onChange={(e) => setStudentResponseInput(e.target.value)}
                  placeholder="توثيق إفادة الطالب أو وجهة نظره بإنصاف..."
                  className="w-full px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg"
                />
              </div>

              {canViewConfidential && (
                <div className="space-y-4">
                  <div className="p-3.5 bg-[#FAF9F6] border border-[#C5A059] rounded-lg space-y-2.5">
                    <label className="flex items-center gap-2 text-xs font-bold text-[#14452F]">
                      <input
                        type="checkbox"
                        checked={hasInvestigationInput}
                        onChange={(e) => setHasInvestigationInput(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      إرفاق محضر تحقيق رسمي مكتوب (يُرسل أولًا لمديرة القسم المختص)
                    </label>
                    {hasInvestigationInput && (
                      <textarea
                        required
                        rows={4}
                        value={investigationReportInput}
                        onChange={(e) => setInvestigationReportInput(e.target.value)}
                        placeholder="اكتب نص التحقيق الرسمي بالكامل: ملخص المشكلة، أقوال الأطراف، الملابسات، والتوصية المقترحة لمديرة القسم..."
                        className="w-full px-3 py-2 text-xs border border-[#C5A059] bg-white rounded-lg"
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-[#14452F] mb-1.5">
                        ملاحظات المشرف (اختياري)
                      </label>
                      <textarea
                        rows={2}
                        value={supervisorNotesInput}
                        onChange={(e) => setSupervisorNotesInput(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#14452F] mb-1.5">
                        متابعة الأخصائي السرية (محجوبة عن غير المختصين)
                      </label>
                      <textarea
                        rows={2}
                        value={confidentialInput}
                        onChange={(e) => setConfidentialInput(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-[#C5A059] bg-[#FCFBF7] rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-[#ECEEEB]">
                <span className="text-xs text-slate-500">
                  الموظف المسجل: <strong>{user.fullName}</strong>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="px-4 py-2 text-sm text-slate-700 bg-white border border-[#D8DDD8] rounded-lg"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 text-sm font-bold text-white bg-[#14452F] hover:bg-[#0E3322] rounded-lg"
                  >
                    {submitting ? 'جاري الإرسال...' : 'إرسال للمراجعة والاعتماد'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail & Approval Workflow Modal */}
      {selected && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
          <div className="w-full max-w-3xl bg-white border border-[#D8DDD8] rounded-xl shadow-xl overflow-hidden my-6">
            <div className="px-6 py-4 bg-[#14452F] text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">
                  ملف الحالة التأديبية ({selected.case_number})
                </h3>
                <p className="text-xs text-[#DFC896] mt-0.5">
                  {selected.student_name} · {selected.class_name} · {selected.section_name_ar}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPrintItem(selected)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#C5A059] text-[#14241C] text-xs font-bold rounded-lg"
                >
                  <Printer className="w-3.5 h-3.5" />
                  نموذج الإخطار / PDF
                </button>
                <button type="button" onClick={() => setSelected(null)}>
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
              {actionError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                  {actionError}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#FAF9F6] p-4 rounded-lg border border-[#E2E5E1] text-xs">
                <div>
                  <span className="text-slate-500 block">الحالة الحالية</span>
                  <span className={`font-bold text-sm ${statusTextColor(selected.status)}`}>
                    {DISCIPLINARY_STATUS_LABELS[selected.status]}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">الإجراء المقترح</span>
                  <span className="font-bold text-[#14241C]">{selected.proposed_action_name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">المسجل</span>
                  <span className="font-semibold text-[#14241C]">{selected.reported_by_name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">الاعتماد المطلوب</span>
                  <span className="font-semibold text-[#14452F]">
                    {selected.escalated_to_dalia || selected.requires_escalation
                      ? 'د. داليا (مصعّدة)'
                      : 'مديرة القسم'}
                  </span>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-[#14452F] mb-1.5">وصف الواقعة</h4>
                <p className="text-sm text-[#14241C] p-3.5 bg-white border border-[#E2E5E1] rounded-lg whitespace-pre-wrap">
                  {selected.incident_details}
                </p>
              </div>

              {selected.student_response && !canViewConfidential && (
                <div>
                  <h4 className="text-xs font-bold text-[#14452F] mb-1.5">أقوال الطالب / رده</h4>
                  <p className="text-xs text-[#14241C] p-3 bg-[#FAF9F6] border border-[#E2E5E1] rounded-lg whitespace-pre-wrap">
                    {selected.student_response}
                  </p>
                </div>
              )}

              {/* Official Written Investigation Report Section */}
              {canViewConfidential && (
                <div className="p-4 bg-[#FCFBF7] border border-[#C5A059] rounded-lg space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-[#14452F]">
                      محضر التحقيق الرسمي المكتوب
                    </h4>
                    {['student_supervisor', 'specialist'].includes(user.roleCode) &&
                      !selected.has_investigation &&
                      ['new', 'under_review', 'pending_approval'].includes(selected.status) && (
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14452F]">
                          <input
                            type="checkbox"
                            checked={editHasInvestigation}
                            onChange={(e) => setEditHasInvestigation(e.target.checked)}
                          />
                          إضافة محضر تحقيق لهذه الحالة
                        </label>
                      )}
                  </div>

                  {selected.has_investigation ? (
                    <div className="space-y-1.5">
                      <p className="text-sm text-[#14241C] p-3.5 bg-white border border-[#E2E5E1] rounded-lg whitespace-pre-wrap leading-relaxed">
                        {selected.investigation_report}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {selected.escalated_to_dalia
                          ? `تم تصعيد التحقيق فوريًا إلى د. داليا بواسطة ${selected.escalated_to_dalia_by || 'مديرة القسم'}`
                          : 'مرسل إلى مديرة القسم للمراجعة وتقرير ما إذا كان يتطلب التصعيد إلى د. داليا.'}
                      </p>
                    </div>
                  ) : editHasInvestigation ? (
                    <textarea
                      rows={4}
                      value={editInvestigationReport}
                      onChange={(e) => setEditInvestigationReport(e.target.value)}
                      placeholder="اكتب نص التحقيق الرسمي لإرساله إلى مديرة القسم..."
                      className="w-full px-3 py-2 text-xs border border-[#C5A059] bg-white rounded-lg"
                    />
                  ) : (
                    <p className="text-xs text-slate-500">
                      لا يوجد محضر تحقيق مكتوب مرفق بهذه الحالة حتى الآن.
                    </p>
                  )}
                </div>
              )}

              {/* Confidential Specialist Notes (Only visible to authorized roles!) */}
              {canViewConfidential && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-[#14452F] mb-1">
                      رد الطالب / أقواله الموثقة
                    </label>
                    <textarea
                      rows={2}
                      value={editStudentResponse}
                      onChange={(e) => setEditStudentResponse(e.target.value)}
                      placeholder="توثيق رد الطالب..."
                      className="w-full px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-[#14452F] mb-1">
                        ملاحظات مشرف الطلاب
                      </label>
                      <textarea
                        rows={3}
                        value={editSupNotes}
                        onChange={(e) => setEditSupNotes(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="flex items-center gap-1.5 text-xs font-bold text-[#14452F] mb-1">
                        <Lock className="w-3.5 h-3.5 text-[#C5A059]" />
                        متابعة الأخصائي التربوية السرية
                      </label>
                      <textarea
                        rows={3}
                        value={editConfNotes}
                        onChange={(e) => setEditConfNotes(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-[#C5A059] bg-[#FCFBF7] rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Staff Workflow Controls */}
              {[
                'student_supervisor',
                'specialist',
                'american_director',
                'private_director',
                'dr_dalia',
              ].includes(user.roleCode) && (
                <div className="p-4 bg-[#FCFBF7] border border-[#C5A059]/60 rounded-lg space-y-3">
                  <h4 className="text-xs font-bold text-[#14452F]">إجراءات المراجعة والاعتماد</h4>
                  <input
                    type="text"
                    value={transitionNotes}
                    onChange={(e) => setTransitionNotes(e.target.value)}
                    placeholder="اكتب ملاحظة القرار (تُسجل في السجل غير القابل للمسح)..."
                    className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    {['new', 'under_review', 'pending_approval'].includes(selected.status) &&
                      ['student_supervisor', 'specialist', 'american_director', 'private_director'].includes(
                        user.roleCode
                      ) && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              executeTransition({
                                new_status: 'under_review',
                                supervisor_notes: editSupNotes,
                                student_response: editStudentResponse,
                                confidential_specialist_notes: editConfNotes,
                                has_investigation: editHasInvestigation,
                                investigation_report: editHasInvestigation
                                  ? editInvestigationReport
                                  : undefined,
                                notes:
                                  transitionNotes ||
                                  (editHasInvestigation
                                    ? 'حفظ محضر التحقيق الرسمي وإرساله لمديرة القسم'
                                    : 'تحديث المراجعة والمتابعة التربوية'),
                              })
                            }
                            className="px-3.5 py-2 text-xs font-bold bg-white border border-[#14452F] text-[#14452F] rounded-lg"
                          >
                            {editHasInvestigation && !selected.has_investigation
                              ? 'حفظ وإرسال التحقيق لمديرة القسم'
                              : 'حفظ المراجعة والملاحظات'}
                          </button>
                          {selected.status !== 'pending_approval' && (
                            <button
                              type="button"
                              onClick={() =>
                                executeTransition({
                                  new_status: 'pending_approval',
                                  supervisor_notes: editSupNotes,
                                  student_response: editStudentResponse,
                                  confidential_specialist_notes: editConfNotes,
                                  has_investigation: editHasInvestigation,
                                  investigation_report: editHasInvestigation
                                    ? editInvestigationReport
                                    : undefined,
                                  notes: transitionNotes || 'رفع الحالة لمديرة القسم للمراجعة',
                                })
                              }
                              className="px-3.5 py-2 text-xs font-bold bg-[#F4F5F3] text-[#14452F] border border-[#D8DDD8] rounded-lg"
                            >
                              رفع لمديرة القسم
                            </button>
                          )}
                        </>
                      )}

                    {/* Escalate to Dr. Dalia — STRICTLY Section Directors ONLY */}
                    {isSectionDirector &&
                      !selected.escalated_to_dalia &&
                      ['new', 'under_review', 'pending_approval'].includes(selected.status) && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              open: true,
                              title: 'إرسال فوري إلى د. داليا على السيستم',
                              description: `سيتم إرسال الحالة ${selected.case_number}${
                                selected.has_investigation ? ' ومحضر التحقيق الرسمي' : ''
                              } فورًا إلى د. داليا مع إشعار عاجل على حسابها.`,
                              payload: {
                                escalate_to_dalia: true,
                                supervisor_notes: editSupNotes,
                                student_response: editStudentResponse,
                                confidential_specialist_notes: editConfNotes,
                                notes:
                                  transitionNotes ||
                                  'رأت مديرة القسم تصعيد المشكلة والتحقيق وإرسالها فورًا إلى د. داليا',
                              },
                            })
                          }
                          className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300 rounded-lg hover:bg-amber-100"
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          إرسال فوري إلى د. داليا
                        </button>
                      )}

                    {/* Approve */}
                    {['american_director', 'private_director', 'dr_dalia'].includes(user.roleCode) &&
                      ['new', 'under_review', 'pending_approval'].includes(selected.status) && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              open: true,
                              title: 'تأكيد اعتماد الإجراء التأديبي',
                              description: `هل تؤكد اعتماد إجراء "${selected.proposed_action_name}" للطالب/ة ${selected.student_name}؟ لا يمكن التراجع عن سجل القرار.`,
                              payload: {
                                new_status: 'approved',
                                supervisor_notes: editSupNotes,
                                student_response: editStudentResponse,
                                confidential_specialist_notes: editConfNotes,
                                notes: transitionNotes || 'اعتماد الإجراء وفق اللائحة',
                              },
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#14452F] text-white rounded-lg hover:bg-[#0E3322]"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          اعتماد الإجراء
                        </button>
                      )}

                    {/* Notify Parent */}
                    {selected.status === 'approved' && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            open: true,
                            title: 'إبلاغ ولي الأمر بالإجراء التأديبي',
                            description: `سيتم إرسال إشعار وإتاحة إخطار الإجراء التأديبي لولي أمر الطالب/ة ${selected.student_name}.`,
                            payload: {
                              new_status: 'parent_notified',
                              notes: transitionNotes || 'تم إخطار ولي الأمر رسميًا',
                            },
                          })
                        }
                        className="px-4 py-2 text-xs font-bold bg-[#14452F] text-white rounded-lg"
                      >
                        إبلاغ ولي الأمر وإرسال الإخطار
                      </button>
                    )}

                    {/* Execute & Close */}
                    {['approved', 'parent_notified'].includes(selected.status) && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            open: true,
                            title: 'توثيق تنفيذ الإجراء',
                            description: 'هل تم تنفيذ الإجراء التربوي وفق اللائحة؟',
                            payload: {
                              new_status: 'executed',
                              notes: transitionNotes || 'تم التنفيذ ومتابعة الطالب',
                            },
                          })
                        }
                        className="px-3.5 py-2 text-xs font-bold bg-white border border-[#14452F] text-[#14452F] rounded-lg"
                      >
                        توثيق التنفيذ
                      </button>
                    )}

                    {selected.status === 'executed' && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            open: true,
                            title: 'إغلاق الحالة التأديبية',
                            description: 'سيتم أرشفة الحالة وإغلاقها نهائيًا.',
                            payload: {
                              new_status: 'closed',
                              notes: transitionNotes || 'إغلاق الحالة',
                            },
                          })
                        }
                        className="px-3.5 py-2 text-xs font-bold bg-slate-800 text-white rounded-lg"
                      >
                        إغلاق الحالة
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Parent / Reception Signature Receipt */}
              {(user.roleCode === 'parent' || user.roleCode === 'reception') &&
                ['approved', 'parent_notified', 'executed'].includes(selected.status) &&
                !selected.parent_signature && (
                  <div className="p-4 bg-[#FAF9F6] border border-[#14452F]/30 rounded-lg space-y-3">
                    <h4 className="text-xs font-bold text-[#14452F]">
                      {user.roleCode === 'parent'
                        ? 'تأكيد استلام الإخطار وتوقيع ولي الأمر'
                        : 'تسجيل استلام وتوقيع ولي الأمر حضوريًا بالاستقبال'}
                    </h4>
                    <input
                      type="text"
                      value={parentSignature}
                      onChange={(e) => setParentSignature(e.target.value)}
                      placeholder="اكتب الاسم الكامل لتأكيد استلام الإخطار..."
                      className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        executeTransition({
                          parent_signature: parentSignature,
                        })
                      }
                      className="px-4 py-2 text-xs font-bold bg-[#14452F] text-white rounded-lg"
                    >
                      اعتماد توقيع الاستلام
                    </button>
                  </div>
                )}

              {/* Immutable Decision History */}
              <div>
                <h4 className="text-xs font-bold text-[#14452F] mb-2">
                  سجل القرارات والتعديلات (محفوظ وغير قابل للمسح)
                </h4>
                <div className="border border-[#ECEEEB] rounded-lg divide-y divide-[#ECEEEB]">
                  {selected.approvals.map((ap) => (
                    <div key={ap.id} className="p-3 text-xs flex items-start justify-between gap-3">
                      <div>
                        <p className="font-bold text-[#14241C]">
                          {ap.actor_name} ({ap.actor_role}) —{' '}
                          <span className="text-[#14452F]">
                            {DISCIPLINARY_STATUS_LABELS[ap.new_status]}
                          </span>
                        </p>
                        {ap.notes && <p className="text-slate-600 mt-0.5">{ap.notes}</p>}
                      </div>
                      <span className="font-mono-num text-slate-400 shrink-0">
                        {formatArabicDateTime(ap.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Configurable Action Types Modal */}
      {actionsConfigOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white border border-[#D8DDD8] rounded-xl shadow-xl overflow-hidden my-6">
            <div className="px-6 py-4 bg-[#14452F] text-white flex items-center justify-between">
              <h3 className="text-base font-bold">إدارة أنواع الإجراءات التأديبية وفق لائحة المدرسة</h3>
              <button type="button" onClick={() => setActionsConfigOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              <div className="divide-y divide-[#ECEEEB] border border-[#ECEEEB] rounded-lg">
                {actions.map((act) => (
                  <div key={act.id} className="p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#14241C]">
                        {act.name_ar}
                        {act.requires_escalation && (
                          <span className="text-xs text-amber-700 font-normal mr-2">
                            · يتطلب اعتماد د. داليا
                          </span>
                        )}
                      </p>
                      {act.description && (
                        <p className="text-xs text-slate-500 mt-0.5">{act.description}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleActionActive(act)}
                      className={`px-3 py-1.5 text-xs font-bold rounded-md whitespace-nowrap ${
                        act.is_active
                          ? 'bg-[#14452F]/10 text-[#14452F]'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {act.is_active ? 'مفعّل (إيقاف)' : 'معطّل (تفعيل)'}
                    </button>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddActionType} className="p-4 bg-[#FAF9F6] border border-[#E2E5E1] rounded-lg space-y-3">
                <h4 className="text-xs font-bold text-[#14452F]">إضافة إجراء جديد للائحة</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={newActionAr}
                    onChange={(e) => setNewActionAr(e.target.value)}
                    placeholder="اسم الإجراء بالعربية..."
                    className="px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
                  />
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={newActionEn}
                    onChange={(e) => setNewActionEn(e.target.value)}
                    placeholder="Action Name (English)..."
                    className="px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white text-left"
                  />
                </div>
                <input
                  type="text"
                  value={newActionDesc}
                  onChange={(e) => setNewActionDesc(e.target.value)}
                  placeholder="وصف مختصر وفق لائحة المدرسة..."
                  className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
                />
                <label className="flex items-center gap-2 text-xs font-semibold text-[#14241C]">
                  <input
                    type="checkbox"
                    checked={newActionEscalate}
                    onChange={(e) => setNewActionEscalate(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  يتطلب تصعيدًا واعتمادًا مباشرًا من د. داليا
                </label>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-bold bg-[#14452F] text-white rounded-lg"
                >
                  حفظ الإجراء الجديد
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmState?.open)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        danger={confirmState?.danger}
        busy={submitting}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => confirmState && executeTransition(confirmState.payload)}
      />

      <PrintableDisciplinaryNotice caseItem={printItem} onClose={() => setPrintItem(null)} />
    </div>
  );
};
