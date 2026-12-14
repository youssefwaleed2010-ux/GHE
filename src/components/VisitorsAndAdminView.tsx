import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  KeyRound,
  LogOut,
  Plus,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatArabicDateTime } from '../lib/labels';
import type {
  AcademicStageItem,
  AuditLogRecord,
  AuthUser,
  ClassItem,
  RoleCode,
  SectionItem,
  StaffItem,
  StudentItem,
  VisitorRecord,
} from '../types';
import { ConfirmModal } from './ConfirmModal';

export const VisitorsLogView: React.FC<{ sections: SectionItem[] }> = ({ sections }) => {
  const [visitors, setVisitors] = useState<VisitorRecord[]>([]);
  const [visitorName, setVisitorName] = useState('');
  const [phone, setPhone] = useState('');
  const [purpose, setPurpose] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [relatedStudent, setRelatedStudent] = useState('');
  const [busy, setBusy] = useState(false);

  const loadVisitors = async () => {
    const res = await apiRequest<{ visitors: VisitorRecord[] }>('/api/visitors');
    setVisitors(res.visitors);
  };

  useEffect(() => {
    loadVisitors();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/visitors', {
        method: 'POST',
        body: JSON.stringify({
          visitor_name: visitorName,
          phone,
          purpose,
          section_id: sectionId || undefined,
          related_student_name: relatedStudent || undefined,
        }),
      });
      setVisitorName('');
      setPhone('');
      setPurpose('');
      setRelatedStudent('');
      await loadVisitors();
    } finally {
      setBusy(false);
    }
  };

  const handleCheckout = async (id: string) => {
    await apiRequest(`/api/visitors/${id}/checkout`, { method: 'POST' });
    await loadVisitors();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleAdd}
        className="lg:col-span-4 bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-3.5 h-fit"
      >
        <h3 className="text-base font-bold text-[#14452F]">تسجيل دخول زائر</h3>
        <input
          type="text"
          required
          value={visitorName}
          onChange={(e) => setVisitorName(e.target.value)}
          placeholder="اسم الزائر بالكامل..."
          className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg"
        />
        <input
          type="text"
          required
          dir="ltr"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="01xxxxxxxxx"
          className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg font-mono-num text-left"
        />
        <input
          type="text"
          required
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
          placeholder="سبب الزيارة..."
          className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg"
        />
        <select
          value={sectionId}
          onChange={(e) => setSectionId(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
        >
          <option value="">-- القسم المعني (اختياري) --</option>
          {sections.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name_ar}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={relatedStudent}
          onChange={(e) => setRelatedStudent(e.target.value)}
          placeholder="اسم الطالب (إن وجد)..."
          className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg"
        />
        <button
          type="submit"
          disabled={busy}
          className="w-full py-2.5 bg-[#14452F] text-white text-sm font-bold rounded-lg inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          تسجيل دخول الزائر
        </button>
      </form>

      <div className="lg:col-span-8 bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#ECEEEB]">
          <h3 className="text-base font-bold text-[#14452F]">سجل الزوار</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs border-collapse">
            <thead>
              <tr className="bg-[#FAF9F6] border-b border-[#E2E5E1] text-[#14452F] font-bold">
                <th className="py-3 px-3">اسم الزائر</th>
                <th className="py-3 px-3">الهاتف</th>
                <th className="py-3 px-3">السبب</th>
                <th className="py-3 px-3">وقت الدخول</th>
                <th className="py-3 px-3">المغادرة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEEB]">
              {visitors.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                    لا يوجد زوار مسجلون اليوم.
                  </td>
                </tr>
              ) : (
                visitors.map((v) => (
                  <tr key={v.id}>
                    <td className="py-3 px-3 font-bold">{v.visitor_name}</td>
                    <td className="py-3 px-3 font-mono-num">{v.phone}</td>
                    <td className="py-3 px-3">
                      {v.purpose}
                      {v.related_student_name && (
                        <span className="block text-[11px] text-slate-500">
                          الطالب: {v.related_student_name}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono-num">
                      {formatArabicDateTime(v.check_in_at)}
                    </td>
                    <td className="py-3 px-3">
                      {v.check_out_at ? (
                        <span className="font-mono-num text-slate-500">
                          {formatArabicDateTime(v.check_out_at)}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleCheckout(v.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#F4F5F3] text-[#14452F] font-bold rounded"
                        >
                          <LogOut className="w-3 h-3" />
                          تسجيل خروج
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

interface AdminAndAuditProps {
  user: AuthUser;
  appMode: 'staging' | 'production';
  supabaseConnected: boolean;
  sections: SectionItem[];
  academicStages?: AcademicStageItem[];
  classes: ClassItem[];
  staff: StaffItem[];
  students: StudentItem[];
  onRefresh: () => void;
}

export const AdminAndAuditView: React.FC<AdminAndAuditProps> = ({
  user,
  appMode,
  supabaseConnected,
  sections,
  academicStages = [],
  classes,
  staff,
  students,
  onRefresh,
}) => {
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [prodConfirmOpen, setProdConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isExecutiveDirector = user.roleCode === 'dr_dalia';

  // Add Staff form
  const [stName, setStName] = useState('');
  const [stUsername, setStUsername] = useState('');
  const [stPassword, setStPassword] = useState('');
  const [stRole, setStRole] = useState<Exclude<RoleCode, 'parent' | 'student'>>('teacher');
  const [stSectionId, setStSectionId] = useState(user.sectionId || sections[0]?.id || '');
  const [stDepartment, setStDepartment] = useState('');
  const [stClassIds, setStClassIds] = useState<string[]>([]);
  const [stStageIds, setStStageIds] = useState<string[]>([]);

  // Add Parent form
  const [prName, setPrName] = useState('');
  const [prUsername, setPrUsername] = useState('');
  const [prPhone, setPrPhone] = useState('');
  const [prPassword, setPrPassword] = useState('');
  const [prStudentIds, setPrStudentIds] = useState<string[]>([]);

  // Reset password form
  const [pwdUsername, setPwdUsername] = useState('');
  const [pwdNew, setPwdNew] = useState('');

  const loadLogs = async () => {
    const res = await apiRequest<{ logs: AuditLogRecord[] }>('/api/audit-logs');
    setLogs(res.logs);
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await apiRequest('/api/staff', {
        method: 'POST',
        body: JSON.stringify({
          full_name: stName,
          username: stUsername.trim(),
          password: stPassword,
          role_code: stRole,
          section_id: user.sectionId || stSectionId || undefined,
          department_name_ar: stDepartment.trim() || undefined,
          is_specialist: stRole === 'specialist',
          assigned_class_ids: stRole === 'teacher' ? stClassIds : [],
          assigned_stage_ids: stStageIds,
        }),
      });
      setStName('');
      setStUsername('');
      setStPassword('');
      setStDepartment('');
      setStClassIds([]);
      setStStageIds([]);
      setStatusMsg('تم إنشاء حساب الموظف وتفعيل صلاحياته بنجاح.');
      onRefresh();
      await loadLogs();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر إنشاء الحساب');
    } finally {
      setBusy(false);
    }
  };

  const handleAddParent = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await apiRequest('/api/parents', {
        method: 'POST',
        body: JSON.stringify({
          full_name: prName,
          username: prUsername.trim(),
          phone: prPhone,
          password: prPassword,
          student_ids: prStudentIds,
        }),
      });
      setPrName('');
      setPrUsername('');
      setPrPhone('');
      setPrPassword('');
      setPrStudentIds([]);
      setStatusMsg('تم إنشاء حساب ولي الأمر وربطه بالطلاب المختارين.');
      onRefresh();
      await loadLogs();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر إنشاء حساب ولي الأمر');
    } finally {
      setBusy(false);
    }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await apiRequest('/api/admin/set-password', {
        method: 'POST',
        body: JSON.stringify({
          username: pwdUsername.trim(),
          password: pwdNew,
        }),
      });
      setPwdUsername('');
      setPwdNew('');
      setStatusMsg('تم تحديث كلمة مرور الحساب بنجاح.');
      await loadLogs();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث كلمة المرور');
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchProduction = async () => {
    setBusy(true);
    try {
      await apiRequest('/api/admin/switch-to-production', { method: 'POST' });
      setProdConfirmOpen(false);
      setStatusMsg('تم الانتقال إلى وضع الإنتاج ومسح جميع البيانات التجريبية بنجاح.');
      onRefresh();
      await loadLogs();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Supabase & Production Mode Card */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-[#14452F] flex items-center gap-2">
            <Database className="w-5 h-5 text-[#C5A059]" />
            إدارة النظام، الصلاحيات، وسجل المراجعة (Audit Logs)
          </h2>
          <p className="text-xs text-slate-600">
            حالة قاعدة البيانات:{' '}
            <strong className="text-[#14452F]">
              {supabaseConnected
                ? 'متصل بقاعدة بيانات Supabase الحية'
                : 'وضع التخزين المحلي الآمن (جاهز للربط مع Supabase عبر ملفات /supabase/*.sql)'}
            </strong>{' '}
            · وضع التشغيل: <strong>{appMode === 'production' ? 'الإنتاج (Production)' : 'الاختبار (Staging)'}</strong>
          </p>
        </div>

        {user.roleCode === 'dr_dalia' && appMode === 'staging' && (
          <button
            type="button"
            onClick={() => setProdConfirmOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-700 hover:bg-red-800 text-white text-xs font-bold rounded-lg whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="w-4 h-4" />
            الانتقال إلى وضع الإنتاج ومسح البيانات التجريبية
          </button>
        )}
      </div>

      {statusMsg && (
        <div className="p-3.5 bg-[#14452F]/5 border border-[#14452F]/25 rounded-lg text-xs font-bold text-[#14452F] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs font-bold text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Account Provisioning */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleAddStaff}
          className="bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-3"
        >
          <h3 className="text-base font-bold text-[#14452F] flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#C5A059]" />
            إضافة موظف جديد وتحديد دوره وقسمه وصلاحياته
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={stName}
              onChange={(e) => setStName(e.target.value)}
              placeholder="الاسم الكامل..."
              className="px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg"
            />
            <input
              type="text"
              required
              dir="ltr"
              value={stUsername}
              onChange={(e) => setStUsername(e.target.value)}
              placeholder="Username (English)"
              className="px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg text-left font-mono-num"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={stRole}
              onChange={(e) => setStRole(e.target.value as Exclude<RoleCode, 'parent' | 'student'>)}
              className="px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg bg-white"
            >
              <option value="teacher">معلم / معلمة</option>
              <option value="subject_supervisor">مشرف مادة</option>
              <option value="student_supervisor">مشرف طلاب</option>
              <option value="specialist">أخصائي نفسي / اجتماعي</option>
              <option value="reception">موظف الاستقبال</option>
              {isExecutiveDirector && (
                <>
                  <option value="control_room">موظف الكنترول</option>
                  <option value="supermarket_staff">مسؤول السوبر ماركت</option>
                  <option value="american_director">مديرة القسم الأمريكي</option>
                  <option value="private_director">مديرة القسم الخاص</option>
                  <option value="dr_dalia">مديرة المدرسة العليا</option>
                </>
              )}
            </select>
            <select
              value={user.sectionId || stSectionId}
              disabled={Boolean(user.sectionId) || stRole === 'american_director' || stRole === 'private_director'}
              onChange={(e) => {
                setStSectionId(e.target.value);
                setStClassIds([]);
                setStStageIds([]);
              }}
              className="px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg bg-white disabled:bg-slate-100"
            >
              <option value="">عام (جميع الأقسام)</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name_ar}
                </option>
              ))}
            </select>
            <input
              type="password"
              required
              minLength={6}
              dir="ltr"
              value={stPassword}
              onChange={(e) => setStPassword(e.target.value)}
              placeholder="كلمة المرور (6+)"
              className="px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg text-left"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#14452F] mb-1">
              {stRole === 'teacher'
                ? 'قسم / تخصص المعلم (تكتبه الإدارة يدويًا، مثال: English / Math / Science)'
                : 'الإدارة / القسم التابع له (اختياري)'}
            </label>
            <input
              type="text"
              required={stRole === 'teacher'}
              value={stDepartment}
              onChange={(e) => setStDepartment(e.target.value)}
              placeholder={
                stRole === 'teacher'
                  ? 'اكتب قسم المعلم يدويًا (مثال: English Department، الرياضيات، العلوم)...'
                  : 'مثال: الرعاية الطلابية، الشؤون الإدارية...'
              }
              className="w-full px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg"
            />
          </div>

          {stRole === 'teacher' && (
            <div>
              <p className="text-xs font-bold text-[#14452F] mb-1">الفصول المسندة للمعلم:</p>
              <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto">
                {classes
                  .filter((c) => !c.is_archived && (!stSectionId || c.section_id === stSectionId))
                  .map((c) => (
                    <label key={c.id} className="inline-flex items-center gap-1.5 text-xs bg-[#FAF9F6] px-2.5 py-1 border border-[#E2E5E1] rounded">
                      <input
                        type="checkbox"
                        checked={stClassIds.includes(c.id)}
                        onChange={(e) => {
                          if (e.target.checked) setStClassIds((p) => [...p, c.id]);
                          else setStClassIds((p) => p.filter((x) => x !== c.id));
                        }}
                      />
                      {c.class_name}
                    </label>
                  ))}
              </div>
            </div>
          )}

          {['subject_supervisor', 'student_supervisor', 'specialist'].includes(stRole) &&
            academicStages.length > 0 && (
              <div>
                <p className="text-xs font-bold text-[#14452F] mb-1">المراحل المسندة (اختياري):</p>
                <div className="flex flex-wrap gap-2">
                  {academicStages
                    .filter((st) => !st.is_archived && (!stSectionId || st.section_id === stSectionId))
                    .map((st) => (
                      <label key={st.id} className="inline-flex items-center gap-1.5 text-xs bg-[#FAF9F6] px-2.5 py-1 border border-[#E2E5E1] rounded">
                        <input
                          type="checkbox"
                          checked={stStageIds.includes(st.id)}
                          onChange={(e) => {
                            if (e.target.checked) setStStageIds((p) => [...p, st.id]);
                            else setStStageIds((p) => p.filter((x) => x !== st.id));
                          }}
                        />
                        {st.name_en}
                      </label>
                    ))}
                </div>
              </div>
            )}

          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 bg-[#14452F] text-white text-xs font-bold rounded-lg"
          >
            إنشاء حساب الموظف
          </button>
        </form>

        <form
          onSubmit={handleAddParent}
          className="bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-3"
        >
          <h3 className="text-base font-bold text-[#14452F] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#C5A059]" />
            إنشاء حساب ولي أمر وربطه بالأبناء
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={prName}
              onChange={(e) => setPrName(e.target.value)}
              placeholder="اسم ولي الأمر..."
              className="px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg"
            />
            <input
              type="text"
              required
              dir="ltr"
              value={prPhone}
              onChange={(e) => setPrPhone(e.target.value)}
              placeholder="01xxxxxxxxx"
              className="px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg font-mono-num text-left"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              dir="ltr"
              value={prUsername}
              onChange={(e) => setPrUsername(e.target.value)}
              placeholder="Username (English)"
              className="px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg text-left font-mono-num"
            />
            <input
              type="password"
              required
              minLength={6}
              dir="ltr"
              value={prPassword}
              onChange={(e) => setPrPassword(e.target.value)}
              placeholder="كلمة المرور (6+)"
              className="px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg text-left"
            />
          </div>
          <div>
            <p className="text-xs font-bold text-[#14452F] mb-1">ربط الأبناء:</p>
            <div className="max-h-24 overflow-y-auto flex flex-wrap gap-2 border border-[#ECEEEB] rounded-lg p-2">
              {students.map((s) => (
                <label key={s.id} className="inline-flex items-center gap-1.5 text-xs bg-[#FAF9F6] px-2 py-1 rounded border border-[#E2E5E1]">
                  <input
                    type="checkbox"
                    checked={prStudentIds.includes(s.id)}
                    onChange={(e) => {
                      if (e.target.checked) setPrStudentIds((p) => [...p, s.id]);
                      else setPrStudentIds((p) => p.filter((x) => x !== s.id));
                    }}
                  />
                  {s.full_name}
                </label>
              ))}
            </div>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 bg-[#14452F] text-white text-xs font-bold rounded-lg"
          >
            إنشاء حساب ولي الأمر
          </button>
        </form>
      </div>

      {/* Password Reset Card */}
      <form
        onSubmit={handleSetPassword}
        className="bg-white border border-[#E2E5E1] rounded-xl p-5 flex flex-col md:flex-row md:items-end gap-3"
      >
        <div className="flex-1">
          <h3 className="text-sm font-bold text-[#14452F] flex items-center gap-1.5 mb-2">
            <KeyRound className="w-4 h-4 text-[#C5A059]" />
            تعيين أو تحديث كلمة مرور حساب مستخدم
          </h3>
          <input
            type="text"
            required
            dir="ltr"
            value={pwdUsername}
            onChange={(e) => setPwdUsername(e.target.value)}
            placeholder="Username"
            className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg text-left font-mono-num"
          />
        </div>
        <div className="flex-1">
          <label className="block text-xs font-bold text-[#14452F] mb-1">كلمة المرور الجديدة</label>
          <input
            type="password"
            required
            minLength={6}
            dir="ltr"
            value={pwdNew}
            onChange={(e) => setPwdNew(e.target.value)}
            placeholder="New Password (6+)"
            className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg text-left"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="px-4 py-2.5 bg-[#14452F] text-white text-xs font-bold rounded-lg whitespace-nowrap"
        >
          تحديث كلمة المرور
        </button>
      </form>

      {/* Staff Directory */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#ECEEEB]">
          <h3 className="text-base font-bold text-[#14452F]">الهيكل الإداري والصلاحيات المسجلة</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs border-collapse">
            <thead>
              <tr className="bg-[#FAF9F6] border-b border-[#E2E5E1] text-[#14452F] font-bold">
                <th className="py-3 px-3">الكود</th>
                <th className="py-3 px-3">الاسم</th>
                <th className="py-3 px-3">اسم المستخدم</th>
                <th className="py-3 px-3">الدور الوظيفي</th>
                <th className="py-3 px-3">القسم / الإدارة</th>
                <th className="py-3 px-3">مؤشر الأداء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEEB]">
              {staff.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 px-3 font-mono-num font-semibold text-[#14452F]">
                    {s.employee_code}
                  </td>
                  <td className="py-2.5 px-3 font-bold">{s.full_name}</td>
                  <td className="py-2.5 px-3 font-mono-num" dir="ltr">
                    {s.username}
                  </td>
                  <td className="py-2.5 px-3">{s.role_name_ar}</td>
                  <td className="py-2.5 px-3">
                    <span>{s.section_name_ar || 'عام (جميع الأقسام)'}</span>
                    {s.department_name_ar && (
                      <span className="block text-[11px] font-semibold text-[#14452F]">
                        {s.department_name_ar}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 font-mono-num font-bold text-[#14452F]">
                    {s.performance_score !== undefined ? `${s.performance_score}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Logs */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#ECEEEB]">
          <h3 className="text-base font-bold text-[#14452F]">سجل المراجعة والاعتمادات (Audit Logs)</h3>
        </div>
        <div className="overflow-x-auto max-h-[380px]">
          <table className="w-full text-right text-xs border-collapse">
            <thead>
              <tr className="bg-[#FAF9F6] border-b border-[#E2E5E1] text-[#14452F] font-bold">
                <th className="py-3 px-3">التوقيت</th>
                <th className="py-3 px-3">المستخدم</th>
                <th className="py-3 px-3">الوحدة</th>
                <th className="py-3 px-3">البيان</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEEB]">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5 px-3 font-mono-num text-slate-500 whitespace-nowrap">
                    {formatArabicDateTime(l.created_at)}
                  </td>
                  <td className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    {l.actor_name} ({l.actor_role})
                  </td>
                  <td className="py-2.5 px-3 font-mono-num text-[#14452F]">{l.module}</td>
                  <td className="py-2.5 px-3 text-slate-700">{l.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={prodConfirmOpen}
        title="تأكيد الانتقال إلى وضع الإنتاج"
        description="سيتم مسح جميع طلبات الأذونات والحالات التأديبية والامتحانات والطلاب التجريبيين نهائيًا، وإخفاء دليل حسابات الاختبار. الإعدادات الأساسية والأقسام وقواعد الإجراءات ستبقى كما هي."
        confirmLabel="نعم، انتقل للإنتاج وامسح البيانات التجريبية"
        danger
        busy={busy}
        onCancel={() => setProdConfirmOpen(false)}
        onConfirm={handleSwitchProduction}
      />
    </div>
  );
};
