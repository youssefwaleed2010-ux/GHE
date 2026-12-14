import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FilePlus2,
  Printer,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  formatArabicDate,
  formatArabicDateTime,
  PERMISSION_SOURCE_LABELS,
  PERMISSION_STATUS_LABELS,
  statusTextColor,
} from '../lib/labels';
import type {
  AcademicStageItem,
  AuthUser,
  ClassItem,
  PermissionRecord,
  PermissionStatus,
  SectionItem,
  StudentItem,
} from '../types';
import { ConfirmModal } from './ConfirmModal';
import { PrintableExitPermission } from './PrintableExitPermission';

interface PermissionsModuleProps {
  user: AuthUser;
  permissions: PermissionRecord[];
  students: StudentItem[];
  sections: SectionItem[];
  academicStages?: AcademicStageItem[];
  classes: ClassItem[];
  onRefresh: () => void;
}

export const PermissionsModule: React.FC<PermissionsModuleProps> = ({
  user,
  permissions,
  students,
  sections,
  academicStages = [],
  classes,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<PermissionStatus | 'all'>('all');
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');

  // Create form modal with cascading Section -> Stage -> Class -> Student selection
  const [createOpen, setCreateOpen] = useState(false);
  const [formSectionId, setFormSectionId] = useState<string>(user.sectionId || '');
  const [formStageId, setFormStageId] = useState<string>('');
  const [formClassId, setFormClassId] = useState<string>('');
  const [studentQuery, setStudentQuery] = useState<string>('');
  const [studentId, setStudentId] = useState('');
  const [reason, setReason] = useState('');
  const [requestSource, setRequestSource] = useState<'reception_walkin' | 'reception_phone'>(
    'reception_walkin'
  );
  const [permissionDate, setPermissionDate] = useState(new Date().toISOString().slice(0, 10));
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Selected permission detail & print
  const [selected, setSelected] = useState<PermissionRecord | null>(null);
  const [printItem, setPrintItem] = useState<PermissionRecord | null>(null);

  // Transition state & confirmation
  const [decisionNotes, setDecisionNotes] = useState('');
  const [pickupSignature, setPickupSignature] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    danger?: boolean;
    targetStatus: PermissionStatus;
  } | null>(null);

  const canCreate = [
    'parent',
    'student',
    'reception',
    'student_supervisor',
    'specialist',
    'american_director',
    'private_director',
  ].includes(user.roleCode);
  const canApprove = [
    'american_director',
    'private_director',
    'student_supervisor',
    'specialist',
  ].includes(user.roleCode);
  const canHandover = [
    'reception',
    'student_supervisor',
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
        (c) =>
          !c.is_archived &&
          (!formSectionId || c.section_id === formSectionId) &&
          (!formStageId || c.stage_id === formStageId)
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

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === studentId),
    [students, studentId]
  );

  const filteredPermissions = useMemo(() => {
    return permissions.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (sectionFilter !== 'all' && p.section_id !== sectionFilter) return false;
      if (classFilter !== 'all' && p.class_id !== classFilter) return false;
      if (dateFilter && p.permission_date !== dateFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${p.permission_number} ${p.student_name} ${p.class_name} ${p.reason} ${p.requested_by_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [permissions, statusFilter, sectionFilter, classFilter, dateFilter, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/permissions', {
        method: 'POST',
        body: JSON.stringify({
          student_id: studentId,
          reason,
          request_source:
            user.roleCode === 'parent' || user.roleCode === 'student'
              ? 'parent_portal'
              : requestSource,
          permission_date: permissionDate,
        }),
      });
      setCreateOpen(false);
      setStudentId('');
      setReason('');
      onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر إرسال طلب الإذن');
    } finally {
      setSubmitting(false);
    }
  };

  const executeTransition = async (targetStatus: PermissionStatus) => {
    if (!selected) return;
    setSubmitting(true);
    setActionError(null);
    try {
      const res = await apiRequest<{ permission: PermissionRecord }>(
        `/api/permissions/${selected.id}/transition`,
        {
          method: 'POST',
          body: JSON.stringify({
            new_status: targetStatus,
            decision_notes: decisionNotes || undefined,
            parent_pickup_signature:
              targetStatus === 'handed_over' ? pickupSignature : undefined,
          }),
        }
      );
      setSelected(res.permission);
      setDecisionNotes('');
      setPickupSignature('');
      setConfirmState(null);
      onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر تحديث حالة الطلب');
      setConfirmState(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#14452F]">إدارة الأذونات — خروج الطلاب</h2>
          <p className="text-xs text-slate-600 mt-1">
            يقدّم الطلب ولي الأمر أو المشرفون والأخصائيون والاستقبال، وتُحال الطلبات تلقائيًا لإدارة القسم المختص (الأمريكي أو الخاص) دون تحويلها إلى د. داليا.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#14452F] text-white text-sm font-bold rounded-lg hover:bg-[#0E3322] whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-4 h-4" />
            تسجيل طلب إذن جديد
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث برقم الإذن، اسم الطالب، الفصل، أو السبب..."
              className="w-full pr-9 pl-3 py-2 text-sm border border-[#D8DDD8] rounded-lg focus:outline-none focus:border-[#14452F]"
            />
          </div>

          <select
            value={sectionFilter}
            onChange={(e) => {
              setSectionFilter(e.target.value);
              setClassFilter('all');
            }}
            className="px-3 py-2 text-sm border border-[#D8DDD8] rounded-lg bg-white focus:outline-none focus:border-[#14452F]"
          >
            <option value="all">جميع الأقسام</option>
            {sections.map((sec) => (
              <option key={sec.id} value={sec.id}>
                {sec.name_ar}
              </option>
            ))}
          </select>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-[#D8DDD8] rounded-lg bg-white focus:outline-none focus:border-[#14452F]"
          >
            <option value="all">جميع الفصول</option>
            {classes
              .filter((c) => sectionFilter === 'all' || c.section_id === sectionFilter)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.class_name} ({c.grade_level})
                </option>
              ))}
          </select>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-[#D8DDD8] rounded-lg bg-white font-mono-num focus:outline-none focus:border-[#14452F]"
          />
        </div>

        {/* Status Segmented Filter */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {(
            ['all', 'new', 'under_review', 'approved', 'rejected', 'handed_over', 'closed'] as const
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
              {st === 'all' ? 'الكل' : PERMISSION_STATUS_LABELS[st]}
            </button>
          ))}
        </div>
      </div>

      {/* Permissions Registry Table */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse min-w-[1050px]">
            <thead>
              <tr className="bg-[#FAF9F6] border-b border-[#E2E5E1] text-xs font-bold text-[#14452F]">
                <th className="py-3 px-3">رقم الإذن</th>
                <th className="py-3 px-3">اسم الطالب</th>
                <th className="py-3 px-3">الفصل والقسم</th>
                <th className="py-3 px-3">سبب الإذن</th>
                <th className="py-3 px-3">تاريخ التقديم</th>
                <th className="py-3 px-3">مقدم الطلب</th>
                <th className="py-3 px-3">المسؤول عن المراجعة</th>
                <th className="py-3 px-3">حالة الطلب</th>
                <th className="py-3 px-3">تاريخ الموافقة</th>
                <th className="py-3 px-3">توقيع ولي الأمر</th>
                <th className="py-3 px-3">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEEB] text-xs">
              {filteredPermissions.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-sm text-slate-500">
                    لا توجد طلبات أذونات مطابقة لمعايير البحث الحالية.
                  </td>
                </tr>
              ) : (
                filteredPermissions.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAF9F6]/70">
                    <td className="py-3 px-3 font-mono-num font-semibold text-[#14452F] whitespace-nowrap">
                      {p.permission_number}
                    </td>
                    <td className="py-3 px-3 font-bold text-[#14241C] whitespace-nowrap">
                      {p.student_name}
                    </td>
                    <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                      {p.class_name} · {p.section_name_ar}
                    </td>
                    <td className="py-3 px-3 text-slate-700 max-w-[200px] truncate" title={p.reason}>
                      {p.reason}
                    </td>
                    <td className="py-3 px-3 font-mono-num text-slate-600 whitespace-nowrap">
                      {formatArabicDate(p.permission_date)}
                    </td>
                    <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                      <div>{p.requested_by_name}</div>
                      <div className="text-[11px] text-slate-400">
                        {PERMISSION_SOURCE_LABELS[p.request_source]}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                      {p.assigned_reviewer_name || 'إدارة القسم'}
                    </td>
                    <td className={`py-3 px-3 font-bold whitespace-nowrap ${statusTextColor(p.status)}`}>
                      {PERMISSION_STATUS_LABELS[p.status]}
                    </td>
                    <td className="py-3 px-3 font-mono-num text-slate-600 whitespace-nowrap">
                      {formatArabicDate(p.approved_at)}
                    </td>
                    <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                      {p.parent_pickup_signature || '—'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setSelected(p);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#F4F5F3] hover:bg-[#E7EAE7] text-[#14452F] font-semibold rounded-md"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          تفاصيل
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintItem(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-[#C5A059] hover:bg-[#FAF9F6] text-[#14452F] font-semibold rounded-md"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          نموذج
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

      {/* Create Permission Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-lg bg-white border border-[#D8DDD8] rounded-xl shadow-xl overflow-hidden">
            <div className="px-6 py-4 bg-[#14452F] text-white flex items-center justify-between">
              <h3 className="text-base font-bold">تسجيل طلب إذن خروج طالب</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-white/80 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-800">
                  {formError}
                </div>
              )}

              {user.roleCode !== 'parent' && user.roleCode !== 'student' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-[#FAF9F6] border border-[#E2E5E1] rounded-lg">
                  <div>
                    <label className="block text-[11px] font-bold text-[#14452F] mb-1">
                      1. القسم
                    </label>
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
                    <label className="block text-[11px] font-bold text-[#14452F] mb-1">
                      2. المرحلة
                    </label>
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
                    <label className="block text-[11px] font-bold text-[#14452F] mb-1">
                      3. الفصل
                    </label>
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
              )}

              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1.5">
                  اختيار الطالب {user.roleCode !== 'parent' && user.roleCode !== 'student' && '(بحث بالاسم أو الكود)'}
                </label>
                {user.roleCode !== 'parent' && user.roleCode !== 'student' && (
                  <input
                    type="text"
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.target.value)}
                    placeholder="اكتب جزءًا من اسم الطالب أو كوده للتصفية..."
                    className="w-full mb-2 px-3 py-1.5 text-xs border border-[#D4D9D4] rounded-lg bg-white"
                  />
                )}
                <select
                  required
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#D4D9D4] rounded-lg bg-white focus:outline-none focus:border-[#14452F]"
                >
                  <option value="">
                    -- اختر الطالب ({cascadingStudents.length} طالب متاح) --
                  </option>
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
                    تاريخ الإذن
                  </label>
                  <input
                    type="date"
                    required
                    value={permissionDate}
                    onChange={(e) => setPermissionDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg font-mono-num"
                  />
                </div>

                {user.roleCode !== 'parent' && user.roleCode !== 'student' && (
                  <div>
                    <label className="block text-xs font-bold text-[#14452F] mb-1.5">
                      مصدر تسجيل الطلب
                    </label>
                    <select
                      value={requestSource}
                      onChange={(e) =>
                        setRequestSource(
                          e.target.value as 'reception_walkin' | 'reception_phone'
                        )
                      }
                      className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
                    >
                      <option value="reception_walkin">حضوري / عبر المشرف أو الأخصائي</option>
                      <option value="reception_phone">وارد هاتفيًا</option>
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1.5">
                  سبب الإذن (كتابة مفتوحة)
                </label>
                <textarea
                  required
                  rows={4}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="اكتب سبب خروج الطالب بالتفصيل..."
                  className="w-full px-3 py-2.5 text-sm border border-[#D4D9D4] rounded-lg focus:outline-none focus:border-[#14452F]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#ECEEEB]">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-[#D8DDD8] rounded-lg"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-bold text-white bg-[#14452F] hover:bg-[#0E3322] rounded-lg disabled:opacity-60"
                >
                  {submitting ? 'جاري الإرسال...' : 'تقديم طلب الإذن'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail & Workflow Modal */}
      {selected && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white border border-[#D8DDD8] rounded-xl shadow-xl overflow-hidden my-6">
            <div className="px-6 py-4 bg-[#14452F] text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">
                  تفاصيل إذن خروج ({selected.permission_number})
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
                  طباعة / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="text-white/80 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {actionError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                  {actionError}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs bg-[#FAF9F6] p-4 rounded-lg border border-[#E2E5E1]">
                <div>
                  <span className="text-slate-500 block">الحالة الحالية</span>
                  <span className={`font-bold text-sm ${statusTextColor(selected.status)}`}>
                    {PERMISSION_STATUS_LABELS[selected.status]}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">مقدم الطلب</span>
                  <span className="font-bold text-[#14241C]">{selected.requested_by_name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">المسؤول المختص</span>
                  <span className="font-bold text-[#14241C]">
                    {selected.assigned_reviewer_name || 'مديرة القسم'}
                  </span>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-[#14452F] mb-1.5">سبب الإذن</h4>
                <p className="text-sm text-[#14241C] p-3.5 bg-white border border-[#E2E5E1] rounded-lg whitespace-pre-wrap">
                  {selected.reason}
                </p>
              </div>

              {/* Approval Controls */}
              {canApprove && ['new', 'under_review'].includes(selected.status) && (
                <div className="p-4 border border-[#C5A059]/60 rounded-lg bg-[#FCFBF7] space-y-3">
                  <h4 className="text-xs font-bold text-[#14452F]">مراجعة واعتماد الطلب</h4>
                  <input
                    type="text"
                    value={decisionNotes}
                    onChange={(e) => setDecisionNotes(e.target.value)}
                    placeholder="ملاحظات المراجعة أو سبب الرفض (اختياري عند الموافقة)..."
                    className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    {selected.status === 'new' && (
                      <button
                        type="button"
                        onClick={() => executeTransition('under_review')}
                        className="px-3.5 py-2 text-xs font-bold bg-white border border-[#14452F] text-[#14452F] rounded-lg hover:bg-[#FAF9F6]"
                      >
                        وضع قيد المراجعة
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          open: true,
                          title: 'تأكيد الموافقة على إذن الخروج',
                          description: `هل تؤكد الموافقة على خروج الطالب/ة ${selected.student_name}؟ سيتم إرسال إشعار فوري لولي الأمر.`,
                          targetStatus: 'approved',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#14452F] text-white rounded-lg hover:bg-[#0E3322]"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      اعتماد والموافقة
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          open: true,
                          title: 'تأكيد رفض طلب الإذن',
                          description: `هل أنت متأكد من رفض طلب إذن الخروج رقم ${selected.permission_number}؟`,
                          danger: true,
                          targetStatus: 'rejected',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-red-700 text-white rounded-lg hover:bg-red-800"
                    >
                      <XCircle className="w-4 h-4" />
                      رفض الطلب
                    </button>
                  </div>
                </div>
              )}

              {/* Handover & Signature Controls */}
              {canHandover && selected.status === 'approved' && (
                <div className="p-4 border border-[#14452F]/30 rounded-lg bg-[#FAF9F6] space-y-3">
                  <h4 className="text-xs font-bold text-[#14452F]">
                    تسليم الطالب وتوثيق توقيع ولي الأمر عند الاستلام
                  </h4>
                  <input
                    type="text"
                    value={pickupSignature}
                    onChange={(e) => setPickupSignature(e.target.value)}
                    placeholder="اكتب اسم ولي الأمر أو المستلم وتوقيعه الإلكتروني..."
                    className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        open: true,
                        title: 'تأكيد تسليم إذن الخروج',
                        description: 'سيتم تسجيل توقيع ولي الأمر وتحديث حالة الإذن إلى "تم التسليم".',
                        targetStatus: 'handed_over',
                      })
                    }
                    className="px-4 py-2 text-xs font-bold bg-[#14452F] text-white rounded-lg hover:bg-[#0E3322]"
                  >
                    تسجيل التوقيع وتأكيد التسليم
                  </button>
                </div>
              )}

              {canHandover && selected.status === 'handed_over' && (
                <button
                  type="button"
                  onClick={() =>
                    setConfirmState({
                      open: true,
                      title: 'إغلاق سجل الإذن',
                      description: 'هل تريد إغلاق هذا الطلب أرشيفيًا؟',
                      targetStatus: 'closed',
                    })
                  }
                  className="px-4 py-2 text-xs font-bold bg-slate-800 text-white rounded-lg"
                >
                  إغلاق الطلب نهائيًا
                </button>
              )}

              {/* Audit Timeline */}
              <div>
                <h4 className="text-xs font-bold text-[#14452F] mb-2">سجل تغييرات الحالة</h4>
                <div className="border border-[#ECEEEB] rounded-lg divide-y divide-[#ECEEEB]">
                  {selected.approvals.map((ap) => (
                    <div key={ap.id} className="p-3 text-xs flex items-start justify-between gap-3">
                      <div>
                        <p className="font-bold text-[#14241C]">
                          {ap.actor_name} ({ap.actor_role}) —{' '}
                          <span className="text-[#14452F]">
                            {PERMISSION_STATUS_LABELS[ap.new_status]}
                          </span>
                        </p>
                        {ap.decision_notes && (
                          <p className="text-slate-600 mt-0.5">{ap.decision_notes}</p>
                        )}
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

      <ConfirmModal
        open={Boolean(confirmState?.open)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        danger={confirmState?.danger}
        busy={submitting}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => confirmState && executeTransition(confirmState.targetStatus)}
      />

      <PrintableExitPermission permission={printItem} onClose={() => setPrintItem(null)} />
    </div>
  );
};
