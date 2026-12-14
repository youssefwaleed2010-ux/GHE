import React, { useEffect, useMemo, useState } from 'react';
import { Award, GraduationCap, Plus, Search, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { EXAM_TYPE_LABELS, formatArabicDate } from '../lib/labels';
import type {
  AcademicGradeRecord,
  AuthUser,
  ClassItem,
  ExamGradeRecord,
  ParentItem,
  SectionItem,
  StudentItem,
} from '../types';

interface StudentsViewProps {
  user: AuthUser;
  students: StudentItem[];
  sections?: SectionItem[];
  classes: ClassItem[];
  parents: ParentItem[];
  onRefresh: () => void;
}

export const StudentsDirectoryView: React.FC<StudentsViewProps> = ({
  user,
  students,
  sections = [],
  classes,
  parents,
  onRefresh,
}) => {
  const activeClasses = useMemo(() => classes.filter((c) => !c.is_archived), [classes]);
  const [search, setSearch] = useState('');
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [addOpen, setAddOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [studentCode, setStudentCode] = useState('');
  const [classId, setClassId] = useState(activeClasses[0]?.id || classes[0]?.id || '');
  const [parentId, setParentId] = useState('');
  const [studentUsername, setStudentUsername] = useState('');
  const [studentPassword, setStudentPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const canAdd = ['dr_dalia', 'american_director', 'private_director', 'reception'].includes(
    user.roleCode
  );

  const filtered = students.filter((s) => {
    if (sectionFilter !== 'all' && s.section_id !== sectionFilter) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return `${s.full_name} ${s.student_code} ${s.class_name} ${s.section_name_ar}`
      .toLowerCase()
      .includes(q);
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiRequest('/api/students', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName,
          student_code: studentCode,
          class_id: classId,
          parent_id: parentId || undefined,
          username: studentUsername.trim() || undefined,
          password: studentPassword.trim() || undefined,
        }),
      });
      setAddOpen(false);
      setFullName('');
      setStudentCode('');
      setStudentUsername('');
      setStudentPassword('');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إضافة الطالب');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E5E1] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#14452F]">
            {user.roleCode === 'parent' ? 'بيانات الأبناء المسجلين' : 'دليل الطلاب والفصول'}
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            {user.roleCode === 'teacher'
              ? 'يعرض هذا السجل الطلاب التابعين للفصول المسندة إليك فقط.'
              : user.roleCode === 'parent'
              ? 'تعرض هذه الصفحة بيانات أبنائك المرتبطين بحسابك فقط.'
              : user.roleCode === 'student'
              ? 'بيانات القيد الدراسي الخاصة بك في المدرسة.'
              : 'سجل الطلاب المعتمد حسب صلاحيات القسم والدور.'}
          </p>
        </div>

        {canAdd && (
          <button
            type="button"
            onClick={() => {
              setError(null);
              if (!classId && activeClasses[0]) setClassId(activeClasses[0].id);
              setAddOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#14452F] text-white text-sm font-bold rounded-lg hover:bg-[#0E3322] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            إضافة طالب جديد
          </button>
        )}
      </div>

      <div className="bg-white border border-[#E2E5E1] rounded-xl p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث باسم الطالب أو الكود أو الفصل..."
            className="w-full pr-9 pl-3 py-2 text-sm border border-[#D8DDD8] rounded-lg"
          />
        </div>
        {sections.length > 1 && (
          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-[#D8DDD8] rounded-lg bg-white"
          >
            <option value="all">جميع الأقسام</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name_ar}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs border-collapse">
            <thead>
              <tr className="bg-[#FAF9F6] border-b border-[#E2E5E1] text-[#14452F] font-bold">
                <th className="py-3 px-4">كود الطالب</th>
                <th className="py-3 px-4">الاسم الكامل</th>
                <th className="py-3 px-4">القسم</th>
                <th className="py-3 px-4">المرحلة / الصف</th>
                <th className="py-3 px-4">الفصل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEEB]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                    لا توجد سجلات طلاب مطابقة.
                  </td>
                </tr>
              ) : (
                filtered.map((st) => (
                  <tr key={st.id} className="hover:bg-[#FAF9F6]/70">
                    <td className="py-3 px-4 font-mono-num font-bold text-[#14452F]">
                      {st.student_code}
                    </td>
                    <td className="py-3 px-4 font-bold text-[#14241C] flex items-center gap-2">
                      <GraduationCap className="w-4 h-4 text-[#C5A059] shrink-0" />
                      <span>{st.full_name}</span>
                      {st.username && (
                        <span className="text-[11px] font-normal text-slate-500 font-mono-num" dir="ltr">
                          ({st.username})
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">{st.section_name_ar}</td>
                    <td className="py-3 px-4">{st.grade_level}</td>
                    <td className="py-3 px-4 font-semibold">{st.class_name}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {addOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
          <div className="w-full max-w-md bg-white border border-[#D8DDD8] rounded-xl shadow-xl overflow-hidden my-6">
            <div className="px-6 py-4 bg-[#14452F] text-white flex items-center justify-between">
              <h3 className="text-base font-bold">إضافة طالب جديد</h3>
              <button type="button" onClick={() => setAddOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="p-6 space-y-4">
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">اسم الطالب</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">كود الطالب</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={studentCode}
                  onChange={(e) => setStudentCode(e.target.value)}
                  placeholder="GHE-AM-1200"
                  className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg font-mono-num text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">الفصل والقسم</label>
                <select
                  required
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
                >
                  {activeClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.class_name} ({c.grade_level})
                    </option>
                  ))}
                </select>
              </div>
              {parents.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-[#14452F] mb-1">
                    ربط بحساب ولي أمر (اختياري)
                  </label>
                  <select
                    value={parentId}
                    onChange={(e) => setParentId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
                  >
                    <option value="">-- بدون ربط حاليًا --</option>
                    {parents.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name} ({p.phone})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="p-3 bg-[#FAF9F6] border border-[#E2E5E1] rounded-lg space-y-2">
                <p className="text-[11px] font-bold text-[#14452F]">
                  إنشاء حساب بوابة للطالب (اختياري)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={studentUsername}
                    onChange={(e) => setStudentUsername(e.target.value)}
                    placeholder="Username (English)"
                    className="px-2.5 py-1.5 text-xs border border-[#D4D9D4] rounded-lg text-left font-mono-num bg-white"
                  />
                  <input
                    type="password"
                    dir="ltr"
                    minLength={6}
                    value={studentPassword}
                    onChange={(e) => setStudentPassword(e.target.value)}
                    placeholder="Password (6+)"
                    className="px-2.5 py-1.5 text-xs border border-[#D4D9D4] rounded-lg text-left bg-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="px-4 py-2 text-sm border border-[#D8DDD8] rounded-lg"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-sm font-bold bg-[#14452F] text-white rounded-lg"
                >
                  حفظ الطالب
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export const ParentResultsView: React.FC = () => {
  const [results, setResults] = useState<ExamGradeRecord[]>([]);
  const [termResults, setTermResults] = useState<AcademicGradeRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ results: ExamGradeRecord[]; termResults?: AcademicGradeRecord[] }>(
      '/api/parent/results'
    )
      .then((res) => {
        setResults(res.results || []);
        setTermResults(res.termResults || []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E5E1] rounded-xl p-5">
        <h2 className="text-xl font-bold text-[#14452F]">النتائج النهائية المعتمدة</h2>
        <p className="text-xs text-slate-600 mt-1">
          تظهر هنا فقط النتائج والدرجات التي تم اعتمادها رسميًا من إدارة القسم والقيادة المدرسية.
        </p>
      </div>

      {/* Control Room Exam Results */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#FAF9F6] border-b border-[#E2E5E1]">
          <h3 className="text-sm font-bold text-[#14452F]">نتائج اختبارات الكنترول المعتمدة</h3>
        </div>
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">جاري تحميل النتائج...</div>
        ) : results.length === 0 ? (
          <div className="p-10 text-center">
            <Award className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-700">لا توجد نتائج امتحانات معتمدة متاحة حاليًا</p>
            <p className="text-xs text-slate-500 mt-1">
              ستظهر نتائج الاختبارات هنا فور اعتمادها من الإدارة المختصة.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead>
                <tr className="bg-[#FAF9F6] border-b border-[#E2E5E1] text-[#14452F] font-bold">
                  <th className="py-3 px-4">اسم الطالب</th>
                  <th className="py-3 px-4">المادة</th>
                  <th className="py-3 px-4">نوع الامتحان</th>
                  <th className="py-3 px-4">الدرجة</th>
                  <th className="py-3 px-4">تاريخ الاعتماد</th>
                  <th className="py-3 px-4">المعتمد</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEEB]">
                {results.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 font-bold text-[#14241C]">{r.student_name}</td>
                    <td className="py-3 px-4 font-semibold">{r.exam_subject}</td>
                    <td className="py-3 px-4">
                      {r.exam_type ? EXAM_TYPE_LABELS[r.exam_type] : 'امتحان'}
                    </td>
                    <td className="py-3 px-4 font-mono-num font-bold text-[#14452F] text-sm">
                      {r.is_absent ? 'غائب' : `${r.score} / ${r.max_score || 100}`}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-slate-600">
                      {formatArabicDate(r.approved_at)}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{r.approved_by_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Approved Term / Continuous Assessment Grades */}
      {termResults.length > 0 && (
        <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#FAF9F6] border-b border-[#E2E5E1]">
            <h3 className="text-sm font-bold text-[#14452F]">التقييمات الدورية والدرجات الفصلية المعتمدة</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead>
                <tr className="bg-[#FAF9F6] border-b border-[#E2E5E1] text-[#14452F] font-bold">
                  <th className="py-3 px-4">الطالب</th>
                  <th className="py-3 px-4">المادة</th>
                  <th className="py-3 px-4">الفترة</th>
                  <th className="py-3 px-4">الدرجة</th>
                  <th className="py-3 px-4">ملاحظات المعلم</th>
                  <th className="py-3 px-4">المعتمد</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEEB]">
                {termResults.map((g) => (
                  <tr key={g.id}>
                    <td className="py-3 px-4 font-bold text-[#14241C]">{g.student_name}</td>
                    <td className="py-3 px-4 font-semibold">{g.subject_name}</td>
                    <td className="py-3 px-4">{g.term}</td>
                    <td className="py-3 px-4 font-mono-num font-bold text-[#14452F]">
                      {g.score} / {g.max_score}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{g.teacher_notes || '—'}</td>
                    <td className="py-3 px-4 text-slate-700">{g.approved_by_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

