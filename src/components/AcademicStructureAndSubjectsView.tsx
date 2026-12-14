import React, { useMemo, useState } from 'react';
import {
  Archive,
  BookOpen,
  Edit3,
  Layers,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type {
  AcademicStageItem,
  AuthUser,
  ClassItem,
  GradeItem,
  SectionItem,
  StaffItem,
  SubjectItem,
} from '../types';

interface AcademicStructureAndSubjectsProps {
  user: AuthUser;
  sections: SectionItem[];
  stages: AcademicStageItem[];
  grades: GradeItem[];
  classes: ClassItem[];
  subjects: SubjectItem[];
  staff: StaffItem[];
  onRefresh: () => void;
}

export const AcademicStructureAndSubjectsView: React.FC<AcademicStructureAndSubjectsProps> = ({
  user,
  sections,
  stages,
  grades,
  classes,
  subjects,
  staff,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<'subjects' | 'structure'>('subjects');
  const [selectedSectionId, setSelectedSectionId] = useState<string>(
    user.sectionId || sections[0]?.id || ''
  );
  const [selectedStageId, setSelectedStageId] = useState<string>('');
  const [showArchived, setShowArchived] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Subject form
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [subjCode, setSubjCode] = useState('');
  const [subjNameAr, setSubjNameAr] = useState('');
  const [subjNameEn, setSubjNameEn] = useState('');
  const [subjStageId, setSubjStageId] = useState('');
  const [subjGradeId, setSubjGradeId] = useState('');
  const [subjClassId, setSubjClassId] = useState('');
  const [subjTeacherId, setSubjTeacherId] = useState('');

  // Structure forms (Stage, Grade, Class)
  const [stgCode, setStgCode] = useState('');
  const [stgNameAr, setStgNameAr] = useState('');
  const [stgNameEn, setStgNameEn] = useState('');

  const [grdStageId, setGrdStageId] = useState('');
  const [grdNameAr, setGrdNameAr] = useState('');
  const [grdNameEn, setGrdNameEn] = useState('');

  const [clsStageId, setClsStageId] = useState('');
  const [clsGradeId, setClsGradeId] = useState('');
  const [clsName, setClsName] = useState('');
  const [clsYear, setClsYear] = useState('2026-2027');

  const canManageStructure = ['dr_dalia', 'american_director', 'private_director'].includes(
    user.roleCode
  );
  const canManageSubjects = [
    'dr_dalia',
    'american_director',
    'private_director',
    'subject_supervisor',
  ].includes(user.roleCode);

  const sectionStages = useMemo(
    () =>
      stages.filter(
        (st) => st.section_id === selectedSectionId && (showArchived || !st.is_archived)
      ),
    [stages, selectedSectionId, showArchived]
  );

  const sectionGrades = useMemo(
    () =>
      grades.filter(
        (g) =>
          g.section_id === selectedSectionId &&
          (!selectedStageId || g.stage_id === selectedStageId) &&
          (showArchived || !g.is_archived)
      ),
    [grades, selectedSectionId, selectedStageId, showArchived]
  );

  const sectionClasses = useMemo(
    () =>
      classes.filter(
        (c) =>
          c.section_id === selectedSectionId &&
          (!selectedStageId || c.stage_id === selectedStageId) &&
          (showArchived || !c.is_archived)
      ),
    [classes, selectedSectionId, selectedStageId, showArchived]
  );

  const filteredSubjects = useMemo(
    () =>
      subjects.filter((sb) => {
        if (selectedSectionId && sb.section_id !== selectedSectionId) return false;
        if (selectedStageId && sb.stage_id && sb.stage_id !== selectedStageId) return false;
        if (!showArchived && sb.status === 'archived') return false;
        return true;
      }),
    [subjects, selectedSectionId, selectedStageId, showArchived]
  );

  const sectionTeachers = useMemo(
    () =>
      staff.filter(
        (s) =>
          s.role_code === 'teacher' && (!s.section_id || s.section_id === selectedSectionId)
      ),
    [staff, selectedSectionId]
  );

  const resetSubjectForm = () => {
    setEditingSubjectId(null);
    setSubjCode('');
    setSubjNameAr('');
    setSubjNameEn('');
    setSubjStageId('');
    setSubjGradeId('');
    setSubjClassId('');
    setSubjTeacherId('');
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    setBusy(true);
    try {
      if (editingSubjectId) {
        await apiRequest(`/api/subjects/${editingSubjectId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name_ar: subjNameAr,
            name_en: subjNameEn,
            stage_id: subjStageId || undefined,
            grade_id: subjGradeId || undefined,
            class_id: subjClassId || undefined,
            teacher_staff_id: subjTeacherId || undefined,
          }),
        });
        setMsg('تم تحديث بيانات المادة الدراسية بنجاح.');
      } else {
        await apiRequest('/api/subjects', {
          method: 'POST',
          body: JSON.stringify({
            code: subjCode,
            name_ar: subjNameAr,
            name_en: subjNameEn,
            section_id: selectedSectionId,
            stage_id: subjStageId || undefined,
            grade_id: subjGradeId || undefined,
            class_id: subjClassId || undefined,
            teacher_staff_id: subjTeacherId || undefined,
          }),
        });
        setMsg('تمت إضافة المادة الدراسية بنجاح.');
      }
      resetSubjectForm();
      onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'تعذر حفظ المادة');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSubjectArchive = async (sb: SubjectItem) => {
    setBusy(true);
    try {
      await apiRequest(`/api/subjects/${sb.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: sb.status === 'active' ? 'archived' : 'active' }),
      });
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSubject = async (sb: SubjectItem) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiRequest<{ archived: boolean }>(`/api/subjects/${sb.id}`, {
        method: 'DELETE',
      });
      setMsg(
        res.archived
          ? `تمت أرشفة المادة "${sb.name_ar}" حفاظًا على سجلات الدرجات والامتحانات المرتبطة بها.`
          : `تم حذف المادة "${sb.name_ar}" نهائيًا.`
      );
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleCreateStage = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await apiRequest('/api/academic/stages', {
        method: 'POST',
        body: JSON.stringify({
          section_id: selectedSectionId,
          code: stgCode,
          name_ar: stgNameAr,
          name_en: stgNameEn,
          sort_order: sectionStages.length + 1,
        }),
      });
      setStgCode('');
      setStgNameAr('');
      setStgNameEn('');
      setMsg('تمت إضافة المرحلة الدراسية بنجاح.');
      onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'تعذر إضافة المرحلة');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await apiRequest('/api/academic/grades', {
        method: 'POST',
        body: JSON.stringify({
          section_id: selectedSectionId,
          stage_id: grdStageId,
          name_ar: grdNameAr,
          name_en: grdNameEn,
          sort_order: sectionGrades.length + 1,
        }),
      });
      setGrdNameAr('');
      setGrdNameEn('');
      setMsg('تمت إضافة الصف الدراسي بنجاح.');
      onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'تعذر إضافة الصف');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await apiRequest('/api/academic/classes', {
        method: 'POST',
        body: JSON.stringify({
          section_id: selectedSectionId,
          stage_id: clsStageId,
          grade_id: clsGradeId || undefined,
          class_name: clsName,
          academic_year: clsYear,
        }),
      });
      setClsName('');
      setMsg('تم إنشاء الفصل وربطه بالقسم والمرحلة بنجاح.');
      onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'تعذر إنشاء الفصل');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleClassArchive = async (cls: ClassItem) => {
    await apiRequest(`/api/academic/classes/${cls.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_archived: !cls.is_archived }),
    });
    onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* Header + Section Filter */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#14452F]">
              المراحل والصفوف والفصول والمواد الدراسية
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              إدارة ديناميكية لهيكل القسم الأمريكي والقسم الخاص والمواد الدراسية دون بيانات ثابتة، مع حفظ السجلات التاريخية عند الأرشفة.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSubTab('subjects')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg ${
                subTab === 'subjects'
                  ? 'bg-[#14452F] text-white'
                  : 'bg-[#F4F5F3] text-slate-700'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              إدارة المواد الدراسية
            </button>
            <button
              type="button"
              onClick={() => setSubTab('structure')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg ${
                subTab === 'structure'
                  ? 'bg-[#14452F] text-white'
                  : 'bg-[#F4F5F3] text-slate-700'
              }`}
            >
              <Layers className="w-4 h-4" />
              المراحل والصفوف والفصول
            </button>
          </div>
        </div>

        {/* Cascading Section & Stage Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[#ECEEEB]">
          <div>
            <label className="block text-xs font-bold text-[#14452F] mb-1">القسم</label>
            <select
              value={selectedSectionId}
              disabled={sections.length <= 1}
              onChange={(e) => {
                setSelectedSectionId(e.target.value);
                setSelectedStageId('');
                setSubjStageId('');
                setSubjGradeId('');
                setSubjClassId('');
              }}
              className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white disabled:bg-[#FAF9F6]"
            >
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name_ar}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#14452F] mb-1">
              تصفية حسب المرحلة
            </label>
            <select
              value={selectedStageId}
              onChange={(e) => setSelectedStageId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
            >
              <option value="">جميع مراحل القسم</option>
              {stages
                .filter((st) => st.section_id === selectedSectionId)
                .map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name_en} — {st.name_ar}
                  </option>
                ))}
            </select>
          </div>

          <div className="flex items-end pb-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#14241C] cursor-pointer">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
              />
              عرض السجلات المؤرشفة
            </label>
          </div>
        </div>
      </div>

      {msg && (
        <div className="p-3.5 bg-[#14452F]/5 border border-[#14452F]/25 rounded-lg text-xs font-bold text-[#14452F]">
          {msg}
        </div>
      )}
      {err && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs font-bold text-red-800">
          {err}
        </div>
      )}

      {/* TAB 1: DYNAMIC SUBJECTS */}
      {subTab === 'subjects' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {canManageSubjects && (
            <form
              onSubmit={handleSaveSubject}
              className="lg:col-span-4 bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-3 h-fit"
            >
              <h3 className="text-base font-bold text-[#14452F]">
                {editingSubjectId ? 'تعديل المادة الدراسية' : 'إضافة مادة دراسية جديدة'}
              </h3>

              {!editingSubjectId && (
                <div>
                  <label className="block text-xs font-bold text-[#14452F] mb-1">كود المادة</label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={subjCode}
                    onChange={(e) => setSubjCode(e.target.value)}
                    placeholder="AM-BIO10"
                    className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg font-mono-num text-left"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">
                  اسم المادة (بالعربية)
                </label>
                <input
                  type="text"
                  required
                  value={subjNameAr}
                  onChange={(e) => setSubjNameAr(e.target.value)}
                  placeholder="مثال: الأحياء"
                  className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">
                  Subject Name (English)
                </label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={subjNameEn}
                  onChange={(e) => setSubjNameEn(e.target.value)}
                  placeholder="Biology"
                  className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg text-left"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#14452F] mb-1">المرحلة</label>
                  <select
                    value={subjStageId}
                    onChange={(e) => {
                      setSubjStageId(e.target.value);
                      setSubjGradeId('');
                      setSubjClassId('');
                    }}
                    className="w-full px-2.5 py-2 text-xs border border-[#D4D9D4] rounded-lg bg-white"
                  >
                    <option value="">كل المراحل</option>
                    {sectionStages.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name_en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#14452F] mb-1">الفصل</label>
                  <select
                    value={subjClassId}
                    onChange={(e) => setSubjClassId(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-[#D4D9D4] rounded-lg bg-white"
                  >
                    <option value="">كل الفصول</option>
                    {classes
                      .filter(
                        (c) =>
                          c.section_id === selectedSectionId &&
                          !c.is_archived &&
                          (!subjStageId || c.stage_id === subjStageId)
                      )
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.class_name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">
                  إسناد إلى معلم (اختياري)
                </label>
                <select
                  value={subjTeacherId}
                  onChange={(e) => setSubjTeacherId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
                >
                  <option value="">-- لم يُحدد معلم بعد --</option>
                  {sectionTeachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 py-2.5 bg-[#14452F] text-white text-xs font-bold rounded-lg hover:bg-[#0E3322] inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  {editingSubjectId ? 'حفظ التعديلات' : 'إضافة المادة'}
                </button>
                {editingSubjectId && (
                  <button
                    type="button"
                    onClick={resetSubjectForm}
                    className="px-3 py-2.5 text-xs border border-[#D8DDD8] rounded-lg"
                  >
                    إلغاء
                  </button>
                )}
              </div>
            </form>
          )}

          <div
            className={`${
              canManageSubjects ? 'lg:col-span-8' : 'lg:col-span-12'
            } bg-white border border-[#E2E5E1] rounded-xl overflow-hidden`}
          >
            <div className="px-5 py-4 border-b border-[#ECEEEB] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#14452F]">
                المواد الدراسية المسجلة ({filteredSubjects.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="bg-[#FAF9F6] border-b border-[#E2E5E1] text-[#14452F] font-bold">
                    <th className="py-3 px-3">الكود</th>
                    <th className="py-3 px-3">المادة</th>
                    <th className="py-3 px-3">المرحلة / الفصل</th>
                    <th className="py-3 px-3">المعلم المسند</th>
                    <th className="py-3 px-3">الحالة</th>
                    {canManageSubjects && <th className="py-3 px-3">إجراءات</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEB]">
                  {filteredSubjects.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                        لا توجد مواد دراسية مطابقة للتصفية الحالية.
                      </td>
                    </tr>
                  ) : (
                    filteredSubjects.map((sb) => (
                      <tr key={sb.id} className="hover:bg-[#FAF9F6]/70">
                        <td className="py-3 px-3 font-mono-num font-bold text-[#14452F]">
                          {sb.code}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-[#14241C]">{sb.name_ar}</div>
                          <div className="text-[11px] text-slate-500" dir="ltr">
                            {sb.name_en}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          {sb.stage_name_en || 'كل المراحل'}
                          {sb.class_name ? ` · ${sb.class_name}` : ''}
                        </td>
                        <td className="py-3 px-3">{sb.teacher_name || 'غير محدد'}</td>
                        <td className="py-3 px-3 font-bold">
                          <span
                            className={
                              sb.status === 'active' ? 'text-[#14452F]' : 'text-slate-400'
                            }
                          >
                            {sb.status === 'active' ? 'مفعّلة' : 'مؤرشفة'}
                          </span>
                        </td>
                        {canManageSubjects && (
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSubjectId(sb.id);
                                  setSubjNameAr(sb.name_ar);
                                  setSubjNameEn(sb.name_en);
                                  setSubjStageId(sb.stage_id || '');
                                  setSubjClassId(sb.class_id || '');
                                  setSubjTeacherId(sb.teacher_staff_id || '');
                                }}
                                className="p-1.5 bg-[#F4F5F3] hover:bg-[#E7EAE7] text-[#14452F] rounded"
                                title="تعديل"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleSubjectArchive(sb)}
                                className="p-1.5 bg-[#F4F5F3] hover:bg-[#E7EAE7] text-amber-700 rounded"
                                title={sb.status === 'active' ? 'أرشفة' : 'استعادة'}
                              >
                                {sb.status === 'active' ? (
                                  <Archive className="w-3.5 h-3.5" />
                                ) : (
                                  <RotateCcw className="w-3.5 h-3.5" />
                                )}
                              </button>
                              {canManageStructure && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSubject(sb)}
                                  className="p-1.5 bg-red-50 hover:bg-red-100 text-red-700 rounded"
                                  title="حذف / أرشفة"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ACADEMIC STAGES, GRADES & CLASSES */}
      {subTab === 'structure' && (
        <div className="space-y-6">
          {canManageStructure && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Create Stage */}
              <form
                onSubmit={handleCreateStage}
                className="bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-3"
              >
                <h3 className="text-sm font-bold text-[#14452F]">إضافة مرحلة دراسية</h3>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={stgCode}
                  onChange={(e) => setStgCode(e.target.value)}
                  placeholder="Code (e.g. G9 / KG3)"
                  className="w-full px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg font-mono-num text-left"
                />
                <input
                  type="text"
                  required
                  value={stgNameAr}
                  onChange={(e) => setStgNameAr(e.target.value)}
                  placeholder="اسم المرحلة بالعربية"
                  className="w-full px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg"
                />
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={stgNameEn}
                  onChange={(e) => setStgNameEn(e.target.value)}
                  placeholder="Stage Name (English)"
                  className="w-full px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg text-left"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2 bg-[#14452F] text-white text-xs font-bold rounded-lg"
                >
                  حفظ المرحلة
                </button>
              </form>

              {/* Create Grade */}
              <form
                onSubmit={handleCreateGrade}
                className="bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-3"
              >
                <h3 className="text-sm font-bold text-[#14452F]">إضافة صف دراسي ضمن مرحلة</h3>
                <select
                  required
                  value={grdStageId}
                  onChange={(e) => setGrdStageId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg bg-white"
                >
                  <option value="">-- اختر المرحلة --</option>
                  {sectionStages.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name_en} ({st.name_ar})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={grdNameAr}
                  onChange={(e) => setGrdNameAr(e.target.value)}
                  placeholder="اسم الصف بالعربية (مثال: الخامس الابتدائي)"
                  className="w-full px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg"
                />
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={grdNameEn}
                  onChange={(e) => setGrdNameEn(e.target.value)}
                  placeholder="Grade Name (e.g. Primary 5)"
                  className="w-full px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg text-left"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2 bg-[#14452F] text-white text-xs font-bold rounded-lg"
                >
                  حفظ الصف
                </button>
              </form>

              {/* Create Class */}
              <form
                onSubmit={handleCreateClass}
                className="bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-3"
              >
                <h3 className="text-sm font-bold text-[#14452F]">إضافة فصل دراسي جديد</h3>
                <select
                  required
                  value={clsStageId}
                  onChange={(e) => {
                    setClsStageId(e.target.value);
                    setClsGradeId('');
                  }}
                  className="w-full px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg bg-white"
                >
                  <option value="">-- اختر المرحلة --</option>
                  {sectionStages.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name_en}
                    </option>
                  ))}
                </select>
                <select
                  value={clsGradeId}
                  onChange={(e) => setClsGradeId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg bg-white"
                >
                  <option value="">-- الصف (اختياري) --</option>
                  {grades
                    .filter((g) => g.section_id === selectedSectionId && (!clsStageId || g.stage_id === clsStageId))
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name_en}
                      </option>
                    ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={clsName}
                    onChange={(e) => setClsName(e.target.value)}
                    placeholder="اسم الفصل (10-B)"
                    className="px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={clsYear}
                    onChange={(e) => setClsYear(e.target.value)}
                    className="px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg font-mono-num text-left"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2 bg-[#14452F] text-white text-xs font-bold rounded-lg"
                >
                  إنشاء الفصل
                </button>
              </form>
            </div>
          )}

          {/* Stages & Classes Tables */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#ECEEEB]">
                <h3 className="text-base font-bold text-[#14452F]">
                  المراحل والصفوف الدراسية ({sectionStages.length})
                </h3>
              </div>
              <div className="divide-y divide-[#ECEEEB]">
                {sectionStages.map((st) => {
                  const stGrades = grades.filter((g) => g.stage_id === st.id);
                  return (
                    <div key={st.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-bold text-[#14241C]">
                          {st.name_en} — {st.name_ar}
                        </p>
                        <p className="text-slate-500 mt-1">
                          الصفوف: {stGrades.map((g) => g.name_en).join(' · ') || '—'}
                        </p>
                      </div>
                      <span className="font-mono-num font-bold text-[#14452F]">{st.code}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#ECEEEB]">
                <h3 className="text-base font-bold text-[#14452F]">
                  الفصول الدراسية ({sectionClasses.length})
                </h3>
              </div>
              <div className="divide-y divide-[#ECEEEB]">
                {sectionClasses.map((cls) => (
                  <div key={cls.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-[#14241C]">
                        {cls.class_name} · <span className="text-slate-600">{cls.grade_level}</span>
                      </p>
                      <p className="text-slate-400 font-mono-num mt-0.5">{cls.academic_year}</p>
                    </div>
                    {canManageStructure && (
                      <button
                        type="button"
                        onClick={() => handleToggleClassArchive(cls)}
                        className={`px-3 py-1.5 rounded-md font-bold ${
                          cls.is_archived
                            ? 'bg-slate-100 text-slate-600'
                            : 'bg-[#FAF9F6] border border-[#D8DDD8] text-[#14452F]'
                        }`}
                      >
                        {cls.is_archived ? 'استعادة الفصل' : 'أرشفة الفصل'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
