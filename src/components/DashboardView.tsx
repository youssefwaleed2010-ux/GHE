import React from 'react';
import {
  ArrowLeft,
  Bell,
  Building2,
  CalendarClock,
  CheckSquare,
  ClipboardCheck,
  Eye,
  FileText,
  FileWarning,
  HeartHandshake,
  Landmark,
  ShieldAlert,
  ShoppingBag,
  Users,
} from 'lucide-react';
import type { AuthUser, DashboardStats } from '../types';
import {
  DISCIPLINARY_STATUS_LABELS,
  EXAM_STATUS_LABELS,
  formatArabicDate,
  PERMISSION_STATUS_LABELS,
  statusTextColor,
} from '../lib/labels';

interface DashboardViewProps {
  user: AuthUser;
  stats: DashboardStats | null;
  loading: boolean;
  onNavigate: (tab: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  stats,
  loading,
  onNavigate,
}) => {
  if (loading || !stats) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-[#E2E5E1] rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-white border border-[#E2E5E1] rounded-xl animate-pulse" />
      </div>
    );
  }

  const isDirector = user.roleCode === 'american_director' || user.roleCode === 'private_director';

  return (
    <div className="space-y-6">
      {/* Welcome & Executive Actions Banner */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-4">
          <img
            src="/assets/aistudio/GHE_9e3deda9.jpeg"
            alt="GHE"
            className="w-12 h-12 rounded-full object-contain shrink-0 hidden sm:block"
          />
          <div>
            <p className="text-xs font-semibold text-[#C5A059] mb-1">
              {user.roleNameAr}
              {user.sectionNameAr ? ` · ${user.sectionNameAr}` : ''}
            </p>
            <h2 className="text-xl sm:text-2xl font-bold text-[#14452F]">
              مرحبًا، {user.fullName}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              {user.roleCode === 'dr_dalia'
                ? 'الإدارة العليا للمدرسة: متابعة القسم الأمريكي والقسم الخاص، أداء الإدارات، التحقيقات المصعّدة فوريًا، السوبر ماركت، والاعتمادات النهائية.'
                : isDirector
                ? `لوحة إدارة ${user.sectionNameAr}: متابعة الطلاب والمعلمين والمواد والحضور والأذونات والإجراءات التأديبية والتحقيقات.`
                : user.roleCode === 'teacher'
                ? `مساحة المعلم (${user.departmentNameAr || 'قسم المعلمين'}): إنشاء ملفات PDF تعليمية بشعار المدرسة واستخدام المساعد الذكي.`
                : user.roleCode === 'subject_supervisor'
                ? 'متابعة المراحل والمواد وأعمال المعلمين (ملفات PDF والمساعد الذكي) بشكل إشرافي دون دخول صفحات المعلمين.'
                : user.roleCode === 'specialist'
                ? 'لوحة المتابعة التربوية والنفسية: ملفات الحالات السرية، الأذونات، والإجراءات التأديبية ومحاضر التحقيق.'
                : user.roleCode === 'parent'
                ? 'متابعة طلبات خروج الأبناء، الإخطارات الرسمية، والنتائج المعتمدة من إدارة المدرسة.'
                : user.roleCode === 'supermarket_staff'
                ? 'نظام السوبر ماركت والمقصف المدرسي: نقطة البيع المباشرة، إدارة المخزون، وإغلاق الأرباح اليومية لإرسالها لـ د. داليا.'
                : user.roleCode === 'student'
                ? 'عرض سجل الحضور والنتائج المعتمدة وتقديم طلبات الأذونات.'
                : 'ملخص المهام اليومية والطلبات المرتبطة بصلاحياتك داخل النظام.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {['parent', 'student', 'reception', 'student_supervisor', 'specialist', 'american_director', 'private_director'].includes(
            user.roleCode
          ) && (
            <button
              type="button"
              onClick={() => onNavigate('permissions')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#14452F] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#0E3322] whitespace-nowrap"
            >
              <ClipboardCheck className="w-4 h-4" />
              إدارة الأذونات
            </button>
          )}
          {['student_supervisor', 'specialist', 'american_director', 'private_director', 'dr_dalia'].includes(
            user.roleCode
          ) && (
            <button
              type="button"
              onClick={() => onNavigate('disciplinary')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white text-[#14452F] border border-[#14452F]/30 text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#FAF9F6] whitespace-nowrap"
            >
              <ShieldAlert className="w-4 h-4" />
              الإجراءات التأديبية والتحقيقات
            </button>
          )}
          {user.roleCode === 'teacher' && (
            <button
              type="button"
              onClick={() => onNavigate('teacher_tools')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#14452F] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#0E3322] whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              إنشاء PDF والمساعد الذكي
            </button>
          )}
          {user.roleCode === 'subject_supervisor' && (
            <button
              type="button"
              onClick={() => onNavigate('supervisor_monitor')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#14452F] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#0E3322] whitespace-nowrap"
            >
              <Eye className="w-4 h-4" />
              متابعة نشاط المعلمين
            </button>
          )}
          {user.roleCode === 'specialist' && (
            <button
              type="button"
              onClick={() => onNavigate('specialists')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#14452F] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#0E3322] whitespace-nowrap"
            >
              <HeartHandshake className="w-4 h-4" />
              ملفات الأخصائي السرية
            </button>
          )}
          {['control_room', 'dr_dalia'].includes(user.roleCode) && (
            <button
              type="button"
              onClick={() => onNavigate('control')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white text-[#14452F] border border-[#C5A059] text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#FAF9F6] whitespace-nowrap"
            >
              <CalendarClock className="w-4 h-4" />
              غرفة الكنترول
            </button>
          )}
          {user.roleCode === 'supermarket_staff' && (
            <button
              type="button"
              onClick={() => onNavigate('supermarket')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#14452F] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#0E3322] whitespace-nowrap"
            >
              <ShoppingBag className="w-4 h-4" />
              فتح نقطة بيع السوبر ماركت
            </button>
          )}
          {['dr_dalia', 'american_director', 'private_director'].includes(user.roleCode) && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#FAF9F6] text-[#14452F] border border-[#D8DDD8] text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#F4F5F3] whitespace-nowrap"
            >
              <Users className="w-4 h-4" />
              إدارة الحسابات
            </button>
          )}
        </div>
      </div>

      {/* Urgent Investigation / Escalation Banner for Dr. Dalia & Section Directors */}
      {['dr_dalia', 'american_director', 'private_director'].includes(user.roleCode) &&
        stats.notifications.some((n) => !n.is_read && n.category === 'investigation') && (
          <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Bell className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-amber-900">
                  {stats.notifications.find((n) => !n.is_read && n.category === 'investigation')?.title}
                </p>
                <p className="text-xs text-amber-800 mt-0.5">
                  {stats.notifications.find((n) => !n.is_read && n.category === 'investigation')?.message}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('disciplinary')}
              className="px-4 py-2 bg-[#14452F] text-white text-xs font-bold rounded-lg whitespace-nowrap shrink-0"
            >
              مراجعة التحقيق الآن
            </button>
          </div>
        )}

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.metrics.map((m, idx) => (
          <div
            key={idx}
            className="bg-white border border-[#E2E5E1] rounded-xl p-5 flex flex-col justify-between"
          >
            <p className="text-xs font-semibold text-slate-600">{m.label}</p>
            <div className="mt-3 flex items-baseline justify-between gap-2">
              <span className="text-3xl font-bold text-[#14452F] font-mono-num">
                {m.value}
              </span>
              {m.hint && <span className="text-xs text-slate-500 truncate">{m.hint}</span>}
            </div>
          </div>
        ))}
      </div>

      {/* Dr. Dalia Executive View: American vs Private Sections Comparison + Pending Approvals + Departments + Financial */}
      {user.roleCode === 'dr_dalia' && stats.sectionSummaries && (
        <div className="space-y-6">
          {/* American vs Private Section Comparison Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {stats.sectionSummaries.map((sec) => (
              <div key={sec.sectionId} className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
                <div className="px-5 py-4 bg-[#FAF9F6] border-b border-[#ECEEEB] flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-[#14452F]">{sec.sectionNameAr}</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      مديرة القسم: <strong className="text-[#14241C]">{sec.directorName}</strong>
                    </p>
                  </div>
                  <span className="text-xs font-mono-num font-bold text-[#14452F]">
                    الحضور {sec.attendanceRate}%
                  </span>
                </div>

                <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                  <div>
                    <span className="text-slate-500 block">الطلاب</span>
                    <span className="text-lg font-bold text-[#14452F] font-mono-num">
                      {sec.studentsCount}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">الكادر / المعلمون</span>
                    <span className="text-lg font-bold text-[#14452F] font-mono-num">
                      {sec.staffCount} ({sec.teachersCount})
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">الفصول / المواد</span>
                    <span className="text-lg font-bold text-[#14452F] font-mono-num">
                      {sec.classesCount} · {sec.subjectsCount}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">الأذونات / التأديب</span>
                    <span className="text-lg font-bold text-amber-700 font-mono-num">
                      {sec.pendingPermissions} · {sec.activeDisciplinary}
                    </span>
                  </div>
                </div>

                <div className="px-5 py-3 bg-[#FCFBF7] border-t border-[#ECEEEB] flex items-center justify-between text-xs">
                  <span className="text-slate-600">
                    متوسط التحصيل الأكاديمي:{' '}
                    <strong className="font-mono-num text-[#14452F]">
                      {sec.academicAverage > 0 ? `${sec.academicAverage}%` : 'قيد الرصد'}
                    </strong>
                  </span>
                  <span className="text-slate-600">
                    امتحانات معتمدة:{' '}
                    <strong className="font-mono-num text-[#14452F]">
                      {sec.approvedExamsCount} / {sec.examsCount}
                    </strong>
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Pending Approvals + Department Tracking + Financial Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Decisions Requiring Dr. Dalia Approval */}
            <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#ECEEEB] flex items-center justify-between">
                <h3 className="text-base font-bold text-[#14452F] flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 text-[#C5A059]" />
                  قرارات تنتظر اعتمادك
                </h3>
                <span className="text-xs font-mono-num font-bold text-[#14452F]">
                  {stats.pendingDecisions?.length || 0}
                </span>
              </div>
              <div className="divide-y divide-[#ECEEEB]">
                {!stats.pendingDecisions || stats.pendingDecisions.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    لا توجد قرارات معلقة تتطلب تدخلك حاليًا.
                  </div>
                ) : (
                  stats.pendingDecisions.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onNavigate(d.targetTab)}
                      className="w-full text-right p-4 hover:bg-[#FAF9F6] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#14241C] truncate">{d.title}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">{d.sectionName}</p>
                      </div>
                      <ArrowLeft className="w-4 h-4 text-[#14452F] shrink-0" />
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Departments Tracking */}
            <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#ECEEEB]">
                <h3 className="text-base font-bold text-[#14452F] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#C5A059]" />
                  متابعة الإدارات والأقسام
                </h3>
              </div>
              <div className="divide-y divide-[#ECEEEB]">
                {stats.departmentStatuses?.map((dept) => (
                  <div key={dept.code} className="px-5 py-3.5 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-[#14241C]">{dept.nameAr}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        الكادر: <span className="font-mono-num">{dept.staffCount}</span> · عناصر نشطة:{' '}
                        <span className="font-mono-num">{dept.activeItems}</span>
                      </p>
                    </div>
                    <span className="font-bold text-[#14452F]">{dept.statusLabel}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Financial & Administrative Summary */}
            <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#ECEEEB]">
                <h3 className="text-base font-bold text-[#14452F] flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-[#C5A059]" />
                  الملخص الإداري والمالي
                </h3>
              </div>
              <div className="divide-y divide-[#ECEEEB]">
                {stats.financialSummary?.map((fin) => {
                  const pct = Math.round((fin.collected_or_spent / Math.max(1, fin.planned_amount)) * 100);
                  return (
                    <div key={fin.id} className="p-4 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#14241C]">{fin.section_name_ar}</span>
                        <span className="font-mono-num font-bold text-[#14452F]">{pct}%</span>
                      </div>
                      <p className="text-[11px] text-slate-600">{fin.category}</p>
                      <div className="w-full h-1.5 bg-[#ECEEEB] rounded-full overflow-hidden">
                        <div className="h-full bg-[#14452F]" style={{ width: `${Math.min(100, pct)}%` }} />
                      </div>
                      <p className="text-[11px] text-slate-500 font-mono-num">
                        المحصل: {fin.collected_or_spent.toLocaleString('en-US')} / {fin.planned_amount.toLocaleString('en-US')} ج.م
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          {/* End-of-Day Supermarket Profits Delivered to Dr. Dalia */}
          {stats.supermarketProfitsSummary && (
            <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
              <div className="px-5 py-4 bg-[#FAF9F6] border-b border-[#ECEEEB] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#14452F] flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-[#C5A059]" />
                    تقرير أرباح السوبر ماركت (إغلاق نهاية اليوم)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    تصل تقارير الأرباح اليومية إلى د. داليا تلقائيًا عند إغلاق اليومية من مسؤول السوبر ماركت.
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs">
                  <span>
                    أرباح اليوم:{' '}
                    <strong className="text-base font-mono-num text-[#14452F]">
                      {stats.supermarketProfitsSummary.todayRevenue.toLocaleString('en-US')} ج.م
                    </strong>{' '}
                    ({stats.supermarketProfitsSummary.todaySalesCount} فاتورة)
                  </span>
                  <span
                    className={`font-bold ${
                      stats.supermarketProfitsSummary.todayClosed ? 'text-[#14452F]' : 'text-amber-700'
                    }`}
                  >
                    {stats.supermarketProfitsSummary.todayClosed
                      ? 'تم استلام إغلاق اليوم'
                      : 'بانتظار إغلاق نهاية اليوم'}
                  </span>
                </div>
              </div>
              {stats.supermarketProfitsSummary.closures.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  لم يتم إرسال تقارير إغلاق نهاية اليوم من مسؤول السوبر ماركت حتى الآن.
                </div>
              ) : (
                <div className="divide-y divide-[#ECEEEB]">
                  {stats.supermarketProfitsSummary.closures.map((cl) => (
                    <div key={cl.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-bold text-[#14241C]">
                          يومية تاريخ <span className="font-mono-num">{cl.closure_date}</span> —{' '}
                          <span className="text-[#14452F] font-mono-num">
                            {cl.total_profit.toLocaleString('en-US')} ج.م
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
                          عدد الفواتير: {cl.sales_count} · نقدي: {cl.cash_total} ج.م · بطاقة: {cl.card_total} ج.م · حساب طالب: {cl.student_account_total} ج.م
                        </p>
                      </div>
                      <span className="text-slate-500">أُرسل بواسطة: {cl.closed_by_name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Section Director (Ms. Basma or Private Director): Administrative Summaries from Specialists */}
      {isDirector && stats.directorAdministrativeSummaries && stats.directorAdministrativeSummaries.length > 0 && (
        <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#ECEEEB] flex items-center justify-between">
            <h3 className="text-base font-bold text-[#14452F]">
              ملخصات إدارية واردة من الأخصائيين (غير سرية)
            </h3>
            <span className="text-xs text-slate-500">محجوبة التفاصيل العلاجية لحفظ الخصوصية</span>
          </div>
          <div className="divide-y divide-[#ECEEEB]">
            {stats.directorAdministrativeSummaries.map((item) => (
              <div key={item.caseCode} className="px-5 py-3.5 flex items-start justify-between gap-4 text-xs">
                <div>
                  <p className="font-bold text-[#14241C]">
                    {item.studentName} · <span className="font-mono-num text-[#14452F]">{item.caseCode}</span>
                  </p>
                  <p className="text-slate-600 mt-1">{item.summary}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">الأخصائي: {item.specialistName}</p>
                </div>
                <span className="font-mono-num text-slate-400 whitespace-nowrap">
                  {formatArabicDate(item.sharedAt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Contextual Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Permissions summary */}
        {!['teacher', 'control_room', 'subject_supervisor', 'specialist', 'student', 'supermarket_staff'].includes(user.roleCode) && (
          <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#ECEEEB] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#14452F]">أحدث طلبات الأذونات</h3>
              <button
                type="button"
                onClick={() => onNavigate('permissions')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#14452F] hover:underline whitespace-nowrap"
              >
                عرض السجل الكامل
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>
            {stats.recentPermissions.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                لا توجد طلبات أذونات مسجلة حاليًا ضمن نطاق صلاحياتك.
              </div>
            ) : (
              <div className="divide-y divide-[#ECEEEB]">
                {stats.recentPermissions.map((p) => (
                  <div
                    key={p.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAF9F6]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#14241C] truncate">
                        {p.student_name}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        <span className="font-mono-num">{p.permission_number}</span>
                        {' · '}
                        {p.class_name}
                        {' · '}
                        {p.section_name_ar}
                      </p>
                    </div>
                    <div className="text-left shrink-0">
                      <p className={`text-xs font-bold ${statusTextColor(p.status)}`}>
                        {PERMISSION_STATUS_LABELS[p.status]}
                      </p>
                      <p className="text-xs text-slate-400 font-mono-num mt-0.5">
                        {formatArabicDate(p.permission_date)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Disciplinary summary */}
        {!['teacher', 'control_room', 'subject_supervisor', 'specialist', 'supermarket_staff'].includes(user.roleCode) && (
          <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#ECEEEB] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#14452F]">
                {user.roleCode === 'dr_dalia'
                  ? 'الحالات التأديبية المصعّدة إلى د. داليا'
                  : 'سجل الإجراءات التأديبية'}
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('disciplinary')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#14452F] hover:underline whitespace-nowrap"
              >
                فتح الوحدة
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>
            {stats.recentDisciplinary.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                <FileWarning className="w-6 h-6 text-slate-300 mx-auto mb-2" />
                {user.roleCode === 'dr_dalia'
                  ? 'لا توجد حالات مصعّدة حاليًا — الحالات الروتينية تدار داخل الأقسام.'
                  : 'لا توجد حالات تأديبية مسجلة ضمن نطاقك.'}
              </div>
            ) : (
              <div className="divide-y divide-[#ECEEEB]">
                {stats.recentDisciplinary.map((c) => (
                  <div
                    key={c.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAF9F6]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#14241C] truncate">
                        {c.student_name} — {c.proposed_action_name}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        <span className="font-mono-num">{c.case_number}</span>
                        {' · '}
                        {c.class_name}
                        {' · '}
                        {c.section_name_ar}
                      </p>
                    </div>
                    <div className="text-left shrink-0">
                      <p className={`text-xs font-bold ${statusTextColor(c.status)}`}>
                        {DISCIPLINARY_STATUS_LABELS[c.status]}
                      </p>
                      <p className="text-xs text-slate-400 font-mono-num mt-0.5">
                        {formatArabicDate(c.incident_date)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Control Room / Exams Summary */}
        {['control_room', 'dr_dalia'].includes(user.roleCode) && (
          <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#ECEEEB] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#14452F]">جدول الامتحانات والاعتماد</h3>
              <button
                type="button"
                onClick={() => onNavigate('control')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#14452F] hover:underline whitespace-nowrap"
              >
                إدارة الكنترول
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>
            {stats.upcomingExams.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                لا توجد امتحانات مسجلة بعد.
              </div>
            ) : (
              <div className="divide-y divide-[#ECEEEB]">
                {stats.upcomingExams.map((ex) => (
                  <div
                    key={ex.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAF9F6]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#14241C] truncate">
                        {ex.subject_name}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {ex.section_name_ar} · {ex.grade_level} · {ex.start_time}
                      </p>
                    </div>
                    <div className="text-left shrink-0">
                      <p className={`text-xs font-bold ${statusTextColor(ex.status)}`}>
                        {EXAM_STATUS_LABELS[ex.status]}
                      </p>
                      <p className="text-xs text-slate-400 font-mono-num mt-0.5">
                        {formatArabicDate(ex.exam_date)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Parent Notifications Summary */}
        {(user.roleCode === 'parent' || user.roleCode === 'student') && (
          <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden lg:col-span-2">
            <div className="px-5 py-4 border-b border-[#ECEEEB] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#14452F] flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#C5A059]" />
                أحدث الإشعارات الموجهة إليك
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('parent_results')}
                className="text-xs font-semibold text-[#14452F] hover:underline whitespace-nowrap"
              >
                عرض النتائج المعتمدة
              </button>
            </div>
            {stats.notifications.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                لا توجد إشعارات جديدة حاليًا.
              </div>
            ) : (
              <div className="divide-y divide-[#ECEEEB]">
                {stats.notifications.map((n) => (
                  <div key={n.id} className="px-5 py-3.5 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-[#14241C]">{n.title}</p>
                      <p className="text-xs text-slate-600 mt-1">{n.message}</p>
                    </div>
                    <span className="text-xs text-slate-400 font-mono-num whitespace-nowrap">
                      {formatArabicDate(n.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
