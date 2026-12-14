import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  FilePlus2,
  FileText,
  Printer,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatArabicDate, formatArabicDateTime } from '../lib/labels';
import type {
  AuthUser,
  ClassItem,
  SubjectItem,
  TeacherActivityItem,
} from '../types';

interface TeacherWorkspaceModuleProps {
  user: AuthUser;
  subjects: SubjectItem[];
  classes: ClassItem[];
}

const TASK_TYPES = [
  'تحضير درس',
  'ورقة عمل',
  'اختبار قصير',
  'تبسيط مفهوم',
  'خطة مراجعة',
] as const;

export const TeacherWorkspaceModule: React.FC<TeacherWorkspaceModuleProps> = ({
  user,
  subjects,
  classes,
}) => {
  const [subTab, setSubTab] = useState<'pdf' | 'ai'>('pdf');
  const [activities, setActivities] = useState<TeacherActivityItem[]>([]);
  const [loading, setLoading] = useState(true);

  // PDF Creator state
  const [pdfTitle, setPdfTitle] = useState('');
  const [pdfSubject, setPdfSubject] = useState(user.departmentNameAr || '');
  const [pdfContent, setPdfContent] = useState('');
  const [savingPdf, setSavingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const [printDoc, setPrintDoc] = useState<{
    title: string;
    subjectOrClass: string;
    content: string;
    createdAt: string;
  } | null>(null);

  // Gemini AI Assistant state
  const [taskType, setTaskType] = useState<string>('تحضير درس');
  const [aiSubject, setAiSubject] = useState(user.departmentNameAr || '');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiReply, setAiReply] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const loadWorkspace = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ activities: TeacherActivityItem[] }>('/api/teacher/workspace');
      setActivities(res.activities || []);
    } catch (err) {
      console.error('Failed loading teacher workspace:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, []);

  const quickSuggestions = useMemo(() => {
    const out: string[] = [];
    if (user.departmentNameAr) out.push(user.departmentNameAr);
    subjects
      .filter((s) => s.status === 'active' && (!user.sectionId || s.section_id === user.sectionId))
      .slice(0, 6)
      .forEach((s) => out.push(`${s.name_ar}${s.class_name ? ` — ${s.class_name}` : ''}`));
    classes
      .filter((c) => !c.is_archived && (!user.sectionId || c.section_id === user.sectionId))
      .slice(0, 4)
      .forEach((c) => {
        if (!out.includes(c.class_name)) out.push(c.class_name);
      });
    return Array.from(new Set(out));
  }, [user.departmentNameAr, user.sectionId, subjects, classes]);

  const handleSaveAndPrintPdf = async (e: React.FormEvent, shouldPrint: boolean) => {
    e.preventDefault();
    setPdfError(null);
    setPdfNotice(null);
    setSavingPdf(true);
    try {
      const res = await apiRequest<{ activity: TeacherActivityItem }>('/api/teacher/pdf', {
        method: 'POST',
        body: JSON.stringify({
          title: pdfTitle,
          subject_or_class: pdfSubject,
          content: pdfContent,
        }),
      });
      setActivities((prev) => [res.activity, ...prev]);
      setPdfNotice('تم حفظ ملف PDF التعليمي وإدراجه في سجل الأنشطة.');
      if (shouldPrint) {
        setPrintDoc({
          title: res.activity.title,
          subjectOrClass: res.activity.subject_or_class,
          content: res.activity.full_content || pdfContent,
          createdAt: res.activity.created_at,
        });
      }
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'تعذر حفظ ملف PDF');
    } finally {
      setSavingPdf(false);
    }
  };

  const handleAskAi = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiError(null);
    setAiBusy(true);
    try {
      const res = await apiRequest<{ reply: string; activity: TeacherActivityItem }>(
        '/api/teacher/ai-assistant',
        {
          method: 'POST',
          body: JSON.stringify({
            prompt: aiPrompt,
            subject_or_class: aiSubject,
            task_type: taskType,
          }),
        }
      );
      setAiReply(res.reply);
      if (res.activity) {
        setActivities((prev) => [res.activity, ...prev]);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'تعذر الاتصال بالمساعد الذكي');
    } finally {
      setAiBusy(false);
    }
  };

  const handleTransferAiToPdf = () => {
    if (!aiReply.trim()) return;
    setPdfTitle(aiPrompt.trim() ? `${taskType}: ${aiPrompt.trim().slice(0, 60)}` : taskType);
    setPdfSubject(aiSubject.trim() || user.departmentNameAr || 'المادة الدراسية');
    setPdfContent(aiReply);
    setSubTab('pdf');
    setPdfNotice('تم نقل المحتوى إلى منشئ ملف PDF — يمكنك التعديل ثم الحفظ أو الطباعة.');
  };

  const pdfCount = activities.filter((a) => a.activity_type === 'pdf_created').length;
  const aiCount = activities.filter((a) => a.activity_type === 'ai_assistant').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#14452F]">
            مساحة المعلم — إنشاء ملفات PDF والمساعد الذكي
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            القسم / التخصص: <strong className="text-[#14452F]">{user.departmentNameAr || 'قسم المعلمين'}</strong>
            {user.sectionNameAr ? ` · ${user.sectionNameAr}` : ''} · جميع الملفات الجاهزة للطباعة تحمل شعار المدرسة الرسمي GHE.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('pdf')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold rounded-lg transition-colors whitespace-nowrap ${
              subTab === 'pdf'
                ? 'bg-[#14452F] text-white'
                : 'bg-[#FAF9F6] text-[#14452F] border border-[#D8DDD8]'
            }`}
          >
            <FileText className="w-4 h-4" />
            منشئ ملفات PDF ({pdfCount})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('ai')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold rounded-lg transition-colors whitespace-nowrap ${
              subTab === 'ai'
                ? 'bg-[#14452F] text-white'
                : 'bg-[#FAF9F6] text-[#14452F] border border-[#C5A059]'
            }`}
          >
            <Sparkles className="w-4 h-4 text-[#C5A059]" />
            المساعد الذكي للمعلم ({aiCount})
          </button>
        </div>
      </div>

      {/* Sub-Tab 1: Teacher PDF Creator */}
      {subTab === 'pdf' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => handleSaveAndPrintPdf(e, true)}
            className="lg:col-span-7 bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#ECEEEB] pb-3">
              <h3 className="text-base font-bold text-[#14452F] flex items-center gap-2">
                <FilePlus2 className="w-4 h-4 text-[#C5A059]" />
                إعداد مستند / ورقة عمل / اختبار بصيغة PDF
              </h3>
              <button
                type="button"
                onClick={() =>
                  setPrintDoc({
                    title: pdfTitle || 'نموذج ورقة عمل تعليمية',
                    subjectOrClass: pdfSubject || user.departmentNameAr || 'المادة الدراسية',
                    content: pdfContent || 'محتوى المستند التعليمي...',
                    createdAt: new Date().toISOString(),
                  })
                }
                className="text-xs font-bold text-[#14452F] hover:underline whitespace-nowrap"
              >
                معاينة سريعة للطباعة
              </button>
            </div>

            {pdfError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-semibold text-red-800">
                {pdfError}
              </div>
            )}
            {pdfNotice && (
              <div className="p-3 bg-[#14452F]/5 border border-[#14452F]/25 rounded-lg text-xs font-semibold text-[#14452F]">
                {pdfNotice}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1.5">
                  عنوان الملف التعليمي
                </label>
                <input
                  type="text"
                  required
                  value={pdfTitle}
                  onChange={(e) => setPdfTitle(e.target.value)}
                  placeholder="مثال: ورقة عمل — قواعد الوحدة الثالثة"
                  className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg focus:outline-none focus:border-[#14452F]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1.5">
                  المادة أو الفصل
                </label>
                <input
                  type="text"
                  required
                  value={pdfSubject}
                  onChange={(e) => setPdfSubject(e.target.value)}
                  placeholder="مثال: English — Grade 10A"
                  className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg focus:outline-none focus:border-[#14452F]"
                />
              </div>
            </div>

            {quickSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 ml-1">اختيار سريع:</span>
                {quickSuggestions.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setPdfSubject(item)}
                    className="px-2.5 py-1 text-[11px] bg-[#FAF9F6] border border-[#E2E5E1] rounded-md text-[#14452F] hover:bg-[#F4F5F3]"
                  >
                    {item}
                  </button>
                ))}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#14452F] mb-1.5">
                محتوى المستند (الأسئلة، الشرح، أو الملاحظات)
              </label>
              <textarea
                required
                rows={10}
                value={pdfContent}
                onChange={(e) => setPdfContent(e.target.value)}
                placeholder="اكتب محتوى الورقة التعليمية أو الصق ناتج المساعد الذكي هنا..."
                className="w-full px-3.5 py-3 text-sm leading-relaxed border border-[#D4D9D4] rounded-lg focus:outline-none focus:border-[#14452F]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#ECEEEB]">
              <button
                type="button"
                disabled={savingPdf || !pdfTitle.trim() || !pdfSubject.trim() || pdfContent.trim().length < 10}
                onClick={(e) => handleSaveAndPrintPdf(e, false)}
                className="px-4 py-2.5 text-xs font-bold bg-white border border-[#14452F] text-[#14452F] rounded-lg hover:bg-[#FAF9F6] disabled:opacity-50"
              >
                حفظ في السجل فقط
              </button>
              <button
                type="submit"
                disabled={savingPdf}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-bold bg-[#14452F] text-white rounded-lg hover:bg-[#0E3322] disabled:opacity-60"
              >
                <Printer className="w-4 h-4" />
                {savingPdf ? 'جاري التجهيز...' : 'حفظ وطباعة / تصدير PDF'}
              </button>
            </div>
          </form>

          {/* Live GHE Document Card Preview */}
          <div className="lg:col-span-5 bg-white border border-[#E2E5E1] rounded-xl p-5 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#14452F] mb-3">معاينة ترويسة ملف PDF الرسمي</h3>
              <div className="border-2 border-[#C5A059] rounded-lg p-4 bg-[#FCFBF7] space-y-3">
                <div className="flex items-center justify-between border-b border-[#C5A059]/60 pb-3">
                  <div className="flex items-center gap-2.5">
                    <img
                      src="/assets/aistudio/GHE_9e3deda9.jpeg"
                      alt="GHE"
                      className="w-12 h-12 rounded-full object-contain"
                    />
                    <div>
                      <p dir="ltr" className="text-[11px] font-bold text-[#14452F] text-left">
                        GREEN HEIGHTS EGYPT
                      </p>
                      <p className="text-xs font-bold text-[#14452F]">مدارس جرين هايتس الأمريكية</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono-num text-slate-600">
                    {formatArabicDate(new Date().toISOString())}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-white/80 p-2.5 rounded border border-[#E2E5E1]">
                  <div>
                    <span className="text-slate-500">المعلم/ة: </span>
                    <strong className="text-[#14241C]">{user.fullName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">القسم: </span>
                    <strong className="text-[#14452F]">{user.departmentNameAr || 'المعلمون'}</strong>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-500">المادة / الفصل: </span>
                    <strong className="text-[#14241C]">{pdfSubject || '—'}</strong>
                  </div>
                </div>

                <div className="bg-white border border-[#E2E5E1] rounded p-3 min-h-[210px]">
                  <p className="text-sm font-bold text-[#14452F] text-center border-b border-[#ECEEEB] pb-2 mb-2">
                    {pdfTitle || 'عنوان الملف التعليمي'}
                  </p>
                  <p className="text-xs text-[#14241C] whitespace-pre-wrap leading-relaxed">
                    {pdfContent || 'سيظهر نص الورقة التعليمية أو الاختبار هنا جاهزًا للطباعة أو الحفظ بصيغة PDF.'}
                  </p>
                </div>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 mt-3">
              ملاحظة: يطّلع مشرف المادة على قائمة الملفات التي تم إنشاؤها للمتابعة فقط دون الدخول إلى صفحتك الخاصة.
            </p>
          </div>
        </div>
      )}

      {/* Sub-Tab 2: Teacher Gemini AI Assistant */}
      {subTab === 'ai' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAskAi}
            className="lg:col-span-5 bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-4 h-fit"
          >
            <div className="border-b border-[#ECEEEB] pb-3">
              <h3 className="text-base font-bold text-[#14452F] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#C5A059]" />
                المساعد الذكي للمعلم
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                اطلب تحضير درس، صياغة أسئلة اختبار، أو ورقة عمل ثم انقلها فورًا إلى منشئ ملفات PDF.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#14452F] mb-1.5">نوع المهمة</label>
              <div className="flex flex-wrap gap-1.5">
                {TASK_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTaskType(t)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                      taskType === t
                        ? 'bg-[#14452F] text-white'
                        : 'bg-[#F4F5F3] text-slate-700 hover:bg-[#E7EAE7]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#14452F] mb-1.5">
                المادة / الفصل
              </label>
              <input
                type="text"
                value={aiSubject}
                onChange={(e) => setAiSubject(e.target.value)}
                placeholder="مثال: Mathematics — Grade 11"
                className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg focus:outline-none focus:border-[#14452F]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#14452F] mb-1.5">
                تفاصيل الطلب
              </label>
              <textarea
                required
                rows={5}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="مثال: أعد لي 5 أسئلة اختيار من متعدد مع نموذج الإجابة حول المعادلات التربيعية لطلاب الصف الحادي عشر..."
                className="w-full px-3 py-2.5 text-sm border border-[#D4D9D4] rounded-lg focus:outline-none focus:border-[#14452F]"
              />
            </div>

            {aiError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-semibold text-red-800">
                {aiError}
              </div>
            )}

            <button
              type="submit"
              disabled={aiBusy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#14452F] text-white text-sm font-bold rounded-lg hover:bg-[#0E3322] disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              {aiBusy ? 'جاري توليد المحتوى...' : 'إرسال للمساعد الذكي'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#E2E5E1] rounded-xl p-5 flex flex-col justify-between min-h-[420px]">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEEEB] pb-3">
                <h3 className="text-base font-bold text-[#14452F]">مخرجات المساعد الذكي</h3>
                {aiReply && (
                  <button
                    type="button"
                    onClick={handleTransferAiToPdf}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-[#C5A059] text-[#14241C] rounded-lg hover:bg-[#D4B475]"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    نقل إلى منشئ ملف PDF
                  </button>
                )}
              </div>

              {aiBusy ? (
                <div className="py-16 text-center space-y-2">
                  <Sparkles className="w-7 h-7 text-[#C5A059] mx-auto animate-pulse" />
                  <p className="text-sm font-semibold text-[#14452F]">
                    جاري صياغة المحتوى التعليمي...
                  </p>
                </div>
              ) : aiReply ? (
                <div className="p-4 bg-[#FAF9F6] border border-[#E2E5E1] rounded-lg text-sm text-[#14241C] leading-loose whitespace-pre-wrap max-h-[480px] overflow-y-auto">
                  {aiReply}
                </div>
              ) : (
                <div className="py-16 text-center text-sm text-slate-500">
                  اكتب طلبك في النموذج المقابل وسيتم توليد خطة الدرس أو ورقة العمل أو الاختبار هنا مباشرة.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Teacher Activity History */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#ECEEEB] flex items-center justify-between">
          <h3 className="text-base font-bold text-[#14452F]">سجل الملفات والأنشطة التعليمية</h3>
          <span className="text-xs font-mono-num text-slate-500">{activities.length} عنصر</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">جاري تحميل السجل...</div>
        ) : activities.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            لم تقم بإنشاء ملفات PDF أو استخدام المساعد الذكي بعد.
          </div>
        ) : (
          <div className="divide-y divide-[#ECEEEB]">
            {activities.map((act) => (
              <div
                key={act.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-[#FAF9F6]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                        act.activity_type === 'pdf_created'
                          ? 'bg-[#14452F]/10 text-[#14452F]'
                          : 'bg-[#C5A059]/20 text-[#8A671F]'
                      }`}
                    >
                      {act.activity_type === 'pdf_created' ? 'ملف PDF' : 'المساعد الذكي'}
                    </span>
                    <p className="text-sm font-bold text-[#14241C] truncate">{act.title}</p>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {act.subject_or_class} ·{' '}
                    <span className="font-mono-num">{formatArabicDateTime(act.created_at)}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {act.full_content && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setPdfTitle(act.title);
                          setPdfSubject(act.subject_or_class);
                          setPdfContent(act.full_content || act.content_preview);
                          setSubTab('pdf');
                        }}
                        className="px-3 py-1.5 text-xs font-semibold bg-[#F4F5F3] hover:bg-[#E7EAE7] text-[#14452F] rounded-md"
                      >
                        فتح في المحرر
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPrintDoc({
                            title: act.title,
                            subjectOrClass: act.subject_or_class,
                            content: act.full_content || act.content_preview,
                            createdAt: act.created_at,
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white border border-[#C5A059] text-[#14452F] rounded-md"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        طباعة / PDF
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Official Printable GHE Document Modal */}
      {printDoc && (
        <div className="fixed inset-0 z-50 bg-black/50 overflow-y-auto p-4 md:p-8 flex items-start justify-center">
          <div className="w-full max-w-[790px] bg-white rounded-xl shadow-2xl overflow-hidden print-only-container">
            <div className="no-print flex items-center justify-between px-6 py-4 bg-[#14452F] text-white">
              <div>
                <h3 className="text-sm font-bold">معاينة المستند التعليمي للطباعة / حفظ PDF</h3>
                <p className="text-xs text-[#DFC896]">
                  اختر "Save as PDF" من نافذة الطباعة لحفظ الملف رسميًا بشعار المدرسة
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-[#C5A059] text-[#14241C] rounded-lg hover:bg-[#D4B475] whitespace-nowrap"
                >
                  <Printer className="w-4 h-4" />
                  طباعة / حفظ PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPrintDoc(null)}
                  className="p-2 text-white/80 hover:text-white rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 md:p-8 bg-[#FCFBF7] print-sheet">
              <div className="border-2 border-[#C5A059] p-1.5 bg-[#FCFBF7]">
                <div className="border border-[#C5A059]/70 p-6 md:p-8 min-h-[820px] flex flex-col justify-between bg-[#FCFBF7]">
                  <div>
                    <div className="flex items-center justify-between border-b-2 border-[#14452F] pb-4 mb-5">
                      <div className="flex items-center gap-3">
                        <img
                          src="/assets/aistudio/GHE_9e3deda9.jpeg"
                          alt="GHE"
                          className="w-20 h-20 object-contain rounded-full"
                        />
                        <div>
                          <p dir="ltr" className="text-xs font-bold tracking-wider text-[#14452F] uppercase text-left">
                            GREEN HEIGHTS EGYPT AMERICAN SCHOOLS
                          </p>
                          <p className="text-base font-bold text-[#14452F] mt-0.5">
                            مدارس جرين هايتس الأمريكية بمصر
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {user.sectionNameAr || 'الإدارة التعليمية'} · {user.departmentNameAr || 'قسم المعلمين'}
                          </p>
                        </div>
                      </div>
                      <div className="text-left text-xs text-slate-600 space-y-1">
                        <p>
                          التاريخ:{' '}
                          <span className="font-mono-num font-bold text-[#14241C]">
                            {formatArabicDate(printDoc.createdAt)}
                          </span>
                        </p>
                        <p>
                          المعلم/ة: <strong className="text-[#14241C]">{user.fullName}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="bg-[#14452F] text-[#DFC896] text-center py-2.5 px-4 mb-5 border-y-2 border-[#C5A059]">
                      <h1 className="text-lg font-bold">{printDoc.title}</h1>
                      <p className="text-xs text-white/90 mt-0.5">{printDoc.subjectOrClass}</p>
                    </div>

                    <div className="bg-white border border-[#E2E5E1] rounded-md p-6 min-h-[480px]">
                      <div className="text-sm leading-loose text-[#14241C] whitespace-pre-wrap">
                        {printDoc.content}
                      </div>
                    </div>
                  </div>

                  <div className="pt-6 mt-6 border-t border-[#C5A059]/60 flex items-center justify-between text-xs text-slate-600">
                    <span>إعداد: {user.fullName}</span>
                    <span>Green Heights Egypt American Schools — Academic Worksheet</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
