import React, { useEffect, useState } from 'react';
import {
  CalendarPlus,
  FilePlus2,
  Lock,
  Send,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  formatArabicDate,
  SPECIALIST_PROGRESS_LABELS,
  statusTextColor,
} from '../lib/labels';
import type {
  AuthUser,
  SpecialistCaseRecord,
  StaffItem,
  StudentItem,
} from '../types';

interface SpecialistsModuleProps {
  user: AuthUser;
  students: StudentItem[];
  staff: StaffItem[];
}

export const SpecialistsModule: React.FC<SpecialistsModuleProps> = ({
  user,
  students,
  staff,
}) => {
  const [cases, setCases] = useState<SpecialistCaseRecord[]>([]);
  const [selected, setSelected] = useState<SpecialistCaseRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Create case state
  const [createOpen, setCreateOpen] = useState(false);
  const [studentId, setStudentId] = useState('');
  const [referralSource, setReferralSource] = useState('إحالة من مديرة القسم');
  const [caseTitle, setCaseTitle] = useState('');
  const [confNotes, setConfNotes] = useState('');
  const [supportPlan, setSupportPlan] = useState('');

  // Edit active case
  const [editNotes, setEditNotes] = useState('');
  const [editPlan, setEditPlan] = useState('');
  const [editProgress, setEditProgress] = useState<'active' | 'monitoring' | 'resolved' | 'closed'>('active');

  // New session
  const [sessDate, setSessDate] = useState(new Date().toISOString().slice(0, 10));
  const [sessType, setSessType] = useState<'individual' | 'observation' | 'parent_meeting' | 'follow_up'>('individual');
  const [sessNote, setSessNote] = useState('');

  // Parent appointment
  const [appDate, setAppDate] = useState(new Date().toISOString().slice(0, 10));
  const [appTime, setAppTime] = useState('10:30');
  const [appParentName, setAppParentName] = useState('');
  const [appPurpose, setAppPurpose] = useState('');

  // Non-sensitive summary to director
  const [adminSummary, setAdminSummary] = useState('');

  const loadCases = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ cases: SpecialistCaseRecord[] }>('/api/specialists/cases');
      setCases(res.cases);
      if (selected) {
        const refreshed = res.cases.find((x) => x.id === selected.id) || null;
        setSelected(refreshed);
      }
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'تعذر تحميل ملفات المتابعة');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCases();
  }, []);

  const selectCase = (c: SpecialistCaseRecord) => {
    setSelected(c);
    setEditNotes(c.confidential_notes);
    setEditPlan(c.support_plan);
    setEditProgress(c.progress_status);
    setAdminSummary(c.non_sensitive_summary || '');
    setMsg(null);
    setErr(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await apiRequest('/api/specialists/cases', {
        method: 'POST',
        body: JSON.stringify({
          student_id: studentId,
          referral_source: referralSource,
          case_title: caseTitle,
          confidential_notes: confNotes,
          support_plan: supportPlan,
        }),
      });
      setCreateOpen(false);
      setStudentId('');
      setCaseTitle('');
      setConfNotes('');
      setSupportPlan('');
      setMsg('تم فتح ملف المتابعة السري وتسجيله في سجل التدقيق.');
      await loadCases();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'تعذر فتح الملف');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateFile = async () => {
    if (!selected) return;
    setBusy(true);
    setErr(null);
    try {
      await apiRequest(`/api/specialists/cases/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          progress_status: editProgress,
          confidential_notes: editNotes,
          support_plan: editPlan,
        }),
      });
      setMsg('تم حفظ الملاحظات السرية وخطة الدعم وتوثيق التعديل في سجل المراجعة.');
      await loadCases();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'تعذر تحديث الملف');
    } finally {
      setBusy(false);
    }
  };

  const handleAddSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    try {
      await apiRequest(`/api/specialists/cases/${selected.id}/sessions`, {
        method: 'POST',
        body: JSON.stringify({
          session_date: sessDate,
          session_type: sessType,
          summary_note: sessNote,
        }),
      });
      setSessNote('');
      setMsg('تم تسجيل جلسة المتابعة في الملف السري.');
      await loadCases();
    } finally {
      setBusy(false);
    }
  };

  const handleAddAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    try {
      await apiRequest(`/api/specialists/cases/${selected.id}/appointments`, {
        method: 'POST',
        body: JSON.stringify({
          appointment_date: appDate,
          appointment_time: appTime,
          parent_name: appParentName,
          purpose: appPurpose,
        }),
      });
      setAppParentName('');
      setAppPurpose('');
      setMsg('تمت جدولة موعد مقابلة ولي الأمر.');
      await loadCases();
    } finally {
      setBusy(false);
    }
  };

  const handleShareSummary = async () => {
    if (!selected || !adminSummary.trim()) return;
    setBusy(true);
    try {
      await apiRequest(`/api/specialists/cases/${selected.id}/share-summary`, {
        method: 'POST',
        body: JSON.stringify({ non_sensitive_summary: adminSummary }),
      });
      setMsg('تم إرسال الملخص الإداري غير الحساس لمديرة القسم مع الإبقاء على سرية الملاحظات.');
      await loadCases();
    } finally {
      setBusy(false);
    }
  };

  const otherSpecialists = staff.filter(
    (s) => s.role_code === 'specialist' && s.id !== (user.staffId || user.id)
  );

  return (
    <div className="space-y-6">
      {/* Privacy Header */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#14452F] flex items-center gap-2">
            <Lock className="w-5 h-5 text-[#C5A059]" />
            لوحة الأخصائي — ملفات المتابعة والدعم السرية
          </h2>
          <p className="text-xs text-slate-600 mt-1 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#14452F] shrink-0" />
            <span>
              تظهر هنا فقط الحالات المسندة إلى <strong>{user.fullName}</strong>. جميع الملاحظات السرية محجوبة عن المعلمين ولا يُشارك مع إدارة القسم سوى الملخص الإداري غير الحساس عند إرساله، مع تسجيل كل دخول أو تعديل في سجل التدقيق.
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen((p) => !p)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#14452F] text-white text-xs font-bold rounded-lg hover:bg-[#0E3322] whitespace-nowrap shrink-0"
        >
          <FilePlus2 className="w-4 h-4" />
          فتح ملف متابعة جديد
        </button>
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

      {createOpen && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-[#C5A059] rounded-xl p-5 space-y-4"
        >
          <h3 className="text-base font-bold text-[#14452F]">إنشاء ملف متابعة سري جديد</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              required
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg bg-white"
            >
              <option value="">-- اختر الطالب المحال --</option>
              {students.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.full_name} ({st.class_name} · {st.section_name_ar})
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={referralSource}
              onChange={(e) => setReferralSource(e.target.value)}
              placeholder="مصدر الإحالة..."
              className="px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg"
            />
            <input
              type="text"
              required
              value={caseTitle}
              onChange={(e) => setCaseTitle(e.target.value)}
              placeholder="عنوان الحالة / سبب المتابعة..."
              className="px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <textarea
              rows={3}
              value={confNotes}
              onChange={(e) => setConfNotes(e.target.value)}
              placeholder="الملاحظات السرية للأخصائي (خاصة بك فقط)..."
              className="px-3 py-2 text-xs border border-[#C5A059] bg-[#FCFBF7] rounded-lg"
            />
            <textarea
              rows={3}
              value={supportPlan}
              onChange={(e) => setSupportPlan(e.target.value)}
              placeholder="خطة الدعم التربوي / النفسي المقترحة..."
              className="px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-xs border border-[#D8DDD8] rounded-lg"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 text-xs font-bold bg-[#14452F] text-white rounded-lg"
            >
              حفظ الملف السري
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Assigned Cases List */}
        <div className="lg:col-span-4 bg-white border border-[#E2E5E1] rounded-xl overflow-hidden h-fit">
          <div className="px-5 py-4 border-b border-[#ECEEEB]">
            <h3 className="text-base font-bold text-[#14452F]">
              الحالات المحالة إليك ({cases.length})
            </h3>
          </div>
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">جاري التحميل...</div>
          ) : cases.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              لا توجد حالات مسندة إليك حاليًا.
            </div>
          ) : (
            <div className="divide-y divide-[#ECEEEB]">
              {cases.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => selectCase(c)}
                  className={`w-full text-right p-4 hover:bg-[#FAF9F6] block ${
                    selected?.id === c.id ? 'bg-[#14452F]/[0.05]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-xs font-bold text-[#14452F]">
                      {c.case_code}
                    </span>
                    <span className={`text-[11px] font-bold ${statusTextColor(c.progress_status)}`}>
                      {SPECIALIST_PROGRESS_LABELS[c.progress_status]}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-[#14241C] mt-1">{c.student_name}</p>
                  <p className="text-xs text-slate-600 mt-0.5 truncate">{c.case_title}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {c.class_name} · {c.sessions.length} جلسة
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Selected Case Workspace */}
        <div className="lg:col-span-8 space-y-6">
          {!selected ? (
            <div className="bg-white border border-[#E2E5E1] rounded-xl p-12 text-center text-sm text-slate-500">
              اختر ملف حالة من القائمة لاستعراض التفاصيل السرية وجلسات المتابعة وخطط الدعم.
            </div>
          ) : (
            <>
              <div className="bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#ECEEEB]">
                  <div>
                    <h3 className="text-base font-bold text-[#14452F]">
                      {selected.student_name} — {selected.case_title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      <span className="font-mono-num">{selected.case_code}</span> · {selected.class_name} · مصدر الإحالة: {selected.referral_source}
                    </p>
                  </div>
                  <select
                    value={editProgress}
                    onChange={(e) =>
                      setEditProgress(
                        e.target.value as 'active' | 'monitoring' | 'resolved' | 'closed'
                      )
                    }
                    className="px-3 py-1.5 text-xs font-bold border border-[#D4D9D4] rounded-lg bg-white"
                  >
                    <option value="active">متابعة نشطة</option>
                    <option value="monitoring">تحت الملاحظة</option>
                    <option value="resolved">تحسن ملحوظ</option>
                    <option value="closed">مغلق</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-bold text-[#14452F] mb-1">
                      <Lock className="w-3.5 h-3.5 text-[#C5A059]" />
                      ملاحظات الأخصائي السرية (غير مرئية للمعلمين)
                    </label>
                    <textarea
                      rows={4}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-[#C5A059] bg-[#FCFBF7] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#14452F] mb-1">
                      خطة الدعم والتدخل التربوي
                    </label>
                    <textarea
                      rows={4}
                      value={editPlan}
                      onChange={(e) => setEditPlan(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  {otherSpecialists.length > 0 && (
                    <div className="flex items-center gap-2 text-xs">
                      <UserCheck className="w-4 h-4 text-[#14452F]" />
                      <span className="font-semibold">تفويض أخصائي آخر:</span>
                      {otherSpecialists.map((sp) => (
                        <label key={sp.id} className="inline-flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={selected.delegated_staff_ids.includes(sp.id)}
                            onChange={async (e) => {
                              const next = e.target.checked
                                ? [...selected.delegated_staff_ids, sp.id]
                                : selected.delegated_staff_ids.filter((x) => x !== sp.id);
                              await apiRequest(`/api/specialists/cases/${selected.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ delegated_staff_ids: next }),
                              });
                              await loadCases();
                            }}
                          />
                          {sp.full_name}
                        </label>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleUpdateFile}
                    className="px-4 py-2 bg-[#14452F] text-white text-xs font-bold rounded-lg"
                  >
                    حفظ التعديلات السرية
                  </button>
                </div>

                {/* Share Non-Sensitive Summary to Director */}
                <div className="pt-4 border-t border-[#ECEEEB] space-y-2">
                  <label className="block text-xs font-bold text-[#14452F]">
                    إرسال ملخص إداري غير حساس لمديرة القسم (توصيات عامة فقط بدون أسرار الحالة)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={adminSummary}
                      onChange={(e) => setAdminSummary(e.target.value)}
                      placeholder="مثال: الطالب يلتزم بخطة المتابعة الأسبوعية وتُنصح إدارة الفصل بالتشجيع الإيجابي..."
                      className="flex-1 px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleShareSummary}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#C5A059] text-[#14452F] text-xs font-bold rounded-lg whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      إرسال لمديرة القسم
                    </button>
                  </div>
                </div>
              </div>

              {/* Follow-up Sessions & Parent Meetings */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-3">
                  <h4 className="text-sm font-bold text-[#14452F]">جلسات المتابعة الموثقة</h4>
                  <form onSubmit={handleAddSession} className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        required
                        value={sessDate}
                        onChange={(e) => setSessDate(e.target.value)}
                        className="px-2.5 py-1.5 text-xs border border-[#D4D9D4] rounded-lg font-mono-num"
                      />
                      <select
                        value={sessType}
                        onChange={(e) =>
                          setSessType(
                            e.target.value as 'individual' | 'observation' | 'parent_meeting' | 'follow_up'
                          )
                        }
                        className="px-2.5 py-1.5 text-xs border border-[#D4D9D4] rounded-lg bg-white"
                      >
                        <option value="individual">جلسة فردية</option>
                        <option value="observation">ملاحظة صفية</option>
                        <option value="follow_up">متابعة خطة الدعم</option>
                        <option value="parent_meeting">مقابلة ولي أمر</option>
                      </select>
                    </div>
                    <input
                      type="text"
                      required
                      value={sessNote}
                      onChange={(e) => setSessNote(e.target.value)}
                      placeholder="ملخص الجلسة..."
                      className="w-full px-3 py-1.5 text-xs border border-[#D4D9D4] rounded-lg"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2 bg-[#14452F] text-white text-xs font-bold rounded-lg"
                    >
                      إضافة جلسة
                    </button>
                  </form>
                  <div className="divide-y divide-[#ECEEEB] max-h-48 overflow-y-auto">
                    {selected.sessions.map((s) => (
                      <div key={s.id} className="py-2.5 text-xs">
                        <p className="font-mono-num text-[11px] text-[#14452F] font-bold">
                          {formatArabicDate(s.session_date)}
                        </p>
                        <p className="text-slate-700 mt-0.5">{s.summary_note}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-3">
                  <h4 className="text-sm font-bold text-[#14452F] flex items-center gap-1.5">
                    <CalendarPlus className="w-4 h-4 text-[#C5A059]" />
                    مواعيد مقابلات أولياء الأمور
                  </h4>
                  <form onSubmit={handleAddAppointment} className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        required
                        value={appDate}
                        onChange={(e) => setAppDate(e.target.value)}
                        className="px-2.5 py-1.5 text-xs border border-[#D4D9D4] rounded-lg font-mono-num"
                      />
                      <input
                        type="time"
                        required
                        value={appTime}
                        onChange={(e) => setAppTime(e.target.value)}
                        className="px-2.5 py-1.5 text-xs border border-[#D4D9D4] rounded-lg font-mono-num"
                      />
                    </div>
                    <input
                      type="text"
                      required
                      value={appParentName}
                      onChange={(e) => setAppParentName(e.target.value)}
                      placeholder="اسم ولي الأمر..."
                      className="w-full px-3 py-1.5 text-xs border border-[#D4D9D4] rounded-lg"
                    />
                    <input
                      type="text"
                      required
                      value={appPurpose}
                      onChange={(e) => setAppPurpose(e.target.value)}
                      placeholder="هدف المقابلة..."
                      className="w-full px-3 py-1.5 text-xs border border-[#D4D9D4] rounded-lg"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2 bg-[#14452F] text-white text-xs font-bold rounded-lg"
                    >
                      جدولة الموعد
                    </button>
                  </form>
                  <div className="divide-y divide-[#ECEEEB] max-h-48 overflow-y-auto">
                    {selected.parent_appointments.map((a) => (
                      <div key={a.id} className="py-2.5 text-xs">
                        <p className="font-bold text-[#14241C]">
                          {a.parent_name} ·{' '}
                          <span className="font-mono-num text-[#14452F]">
                            {formatArabicDate(a.appointment_date)} ({a.appointment_time})
                          </span>
                        </p>
                        <p className="text-slate-600 mt-0.5">{a.purpose}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
