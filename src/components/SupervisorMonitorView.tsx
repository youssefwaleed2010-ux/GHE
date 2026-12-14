import React, { useEffect, useState } from 'react';
import { Eye, FileText, Search, Sparkles, Users } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatArabicDateTime } from '../lib/labels';
import type { TeacherActivityItem } from '../types';

interface MonitoredTeacherSummary {
  id: string;
  full_name: string;
  employee_code: string;
  department_name_ar: string;
  section_name_ar: string;
  pdf_count: number;
  ai_count: number;
  last_activity_at: string | null;
}

export const SupervisorMonitorView: React.FC = () => {
  const [teachers, setTeachers] = useState<MonitoredTeacherSummary[]>([]);
  const [activities, setActivities] = useState<TeacherActivityItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadMonitor() {
      setLoading(true);
      try {
        const res = await apiRequest<{
          teachers: MonitoredTeacherSummary[];
          activities: TeacherActivityItem[];
        }>('/api/supervisor/teacher-activities');
        setTeachers(res.teachers || []);
        setActivities(res.activities || []);
      } catch (err) {
        console.error('Failed loading supervisor monitor:', err);
      } finally {
        setLoading(false);
      }
    }
    loadMonitor();
  }, []);

  const filteredTeachers = teachers.filter((t) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return `${t.full_name} ${t.employee_code} ${t.department_name_ar}`.toLowerCase().includes(q);
  });

  const filteredActivities = activities.filter((a) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return `${a.teacher_name} ${a.teacher_department} ${a.title} ${a.subject_or_class}`
      .toLowerCase()
      .includes(q);
  });

  const totalPdfs = teachers.reduce((acc, t) => acc + t.pdf_count, 0);
  const totalAi = teachers.reduce((acc, t) => acc + t.ai_count, 0);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E5E1] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#14452F] flex items-center gap-2">
            <Eye className="w-5 h-5 text-[#C5A059]" />
            متابعة إنتاجية المعلمين (عرض إشرافي فقط)
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            يمكن لمشرف المادة متابعة ملفات الـ PDF واستخدامات المساعد الذكي لكل معلم وتخصصه دون الدخول إلى صفحة المعلم الخاصة.
          </p>
        </div>

        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث باسم المعلم، التخصص، أو العنوان..."
            className="w-full pr-9 pl-3 py-2 text-sm border border-[#D8DDD8] rounded-lg focus:outline-none focus:border-[#14452F]"
          />
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#14452F]" />
            المعلمون ضمن نطاق المتابعة
          </p>
          <p className="text-3xl font-bold text-[#14452F] font-mono-num mt-2">{teachers.length}</p>
        </div>
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-[#14452F]" />
            ملفات PDF المنشأة
          </p>
          <p className="text-3xl font-bold text-[#14452F] font-mono-num mt-2">{totalPdfs}</p>
        </div>
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#C5A059]" />
            استخدامات المساعد الذكي
          </p>
          <p className="text-3xl font-bold text-[#14452F] font-mono-num mt-2">{totalAi}</p>
        </div>
      </div>

      {/* Teachers Summary Table */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#ECEEEB]">
          <h3 className="text-base font-bold text-[#14452F]">ملخص نشاط المعلمين حسب القسم والتخصص</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs border-collapse">
            <thead>
              <tr className="bg-[#FAF9F6] border-b border-[#E2E5E1] text-[#14452F] font-bold">
                <th className="py-3 px-4">الكود</th>
                <th className="py-3 px-4">اسم المعلم</th>
                <th className="py-3 px-4">قسم المعلم (المكتوب بالحساب)</th>
                <th className="py-3 px-4">المرحلة / القسم</th>
                <th className="py-3 px-4">ملفات PDF</th>
                <th className="py-3 px-4">المساعد الذكي</th>
                <th className="py-3 px-4">آخر نشاط</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEEB]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    جاري تحميل بيانات المتابعة...
                  </td>
                </tr>
              ) : filteredTeachers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    لا يوجد معلمون مسجلون ضمن نطاق المتابعة حاليًا.
                  </td>
                </tr>
              ) : (
                filteredTeachers.map((t) => (
                  <tr key={t.id} className="hover:bg-[#FAF9F6]">
                    <td className="py-3 px-4 font-mono-num font-semibold text-[#14452F]">
                      {t.employee_code}
                    </td>
                    <td className="py-3 px-4 font-bold text-[#14241C]">{t.full_name}</td>
                    <td className="py-3 px-4 font-semibold text-[#14452F]">{t.department_name_ar}</td>
                    <td className="py-3 px-4 text-slate-600">{t.section_name_ar || 'عام'}</td>
                    <td className="py-3 px-4 font-mono-num font-bold text-[#14452F]">{t.pdf_count}</td>
                    <td className="py-3 px-4 font-mono-num font-bold text-[#8A671F]">{t.ai_count}</td>
                    <td className="py-3 px-4 font-mono-num text-slate-500">
                      {t.last_activity_at ? formatArabicDateTime(t.last_activity_at) : 'لا يوجد بعد'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Chronological Read-Only Activity Log */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#ECEEEB] flex items-center justify-between">
          <h3 className="text-base font-bold text-[#14452F]">السجل التفصيلي لأعمال المعلمين (للمتابعة فقط)</h3>
          <span className="text-xs font-mono-num text-slate-500">{filteredActivities.length} نشاط</span>
        </div>
        {filteredActivities.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            لا توجد أنشطة مسجلة من المعلمين حتى الآن.
          </div>
        ) : (
          <div className="divide-y divide-[#ECEEEB]">
            {filteredActivities.map((act) => (
              <div key={act.id} className="p-4 hover:bg-[#FAF9F6] space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                        act.activity_type === 'pdf_created'
                          ? 'bg-[#14452F]/10 text-[#14452F]'
                          : 'bg-[#C5A059]/20 text-[#8A671F]'
                      }`}
                    >
                      {act.activity_type === 'pdf_created' ? 'إنشاء ملف PDF' : 'المساعد الذكي'}
                    </span>
                    <span className="text-sm font-bold text-[#14241C]">{act.teacher_name}</span>
                    <span className="text-xs text-slate-500">({act.teacher_department})</span>
                  </div>
                  <span className="text-xs font-mono-num text-slate-400">
                    {formatArabicDateTime(act.created_at)}
                  </span>
                </div>
                <p className="text-xs font-bold text-[#14452F]">
                  {act.title} · <span className="text-slate-600 font-normal">{act.subject_or_class}</span>
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">{act.content_preview}...</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
