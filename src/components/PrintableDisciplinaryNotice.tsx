import React from 'react';
import { Printer, X } from 'lucide-react';
import type { DisciplinaryCaseRecord } from '../types';
import { formatArabicDate } from '../lib/labels';

interface PrintableDisciplinaryNoticeProps {
  caseItem: DisciplinaryCaseRecord | null;
  onClose: () => void;
}

/**
 * Official Disciplinary Notice Form ("إخطار إجراء تأديبي")
 * Contains:
 * 1. School Logo
 * 2. Title: "إخطار إجراء تأديبي"
 * 3. Student Name
 * 4. Class
 * 5. Incident Reason (full open writing area)
 * 6. Action Taken
 * 7. Parent signature acknowledging receipt
 * 8. Notice Date
 * 9. Administration Approval
 */
export const PrintableDisciplinaryNotice: React.FC<PrintableDisciplinaryNoticeProps> = ({
  caseItem,
  onClose,
}) => {
  if (!caseItem) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 overflow-y-auto p-4 md:p-8 flex items-start justify-center">
      <div className="w-full max-w-[790px] bg-white rounded-xl shadow-2xl overflow-hidden print-only-container">
        {/* Action Toolbar (Hidden on Print) */}
        <div className="no-print flex items-center justify-between px-6 py-4 bg-[#14452F] text-white">
          <div>
            <h3 className="text-sm font-bold">معاينة نموذج إخطار الإجراء التأديبي للطباعة / PDF</h3>
            <p className="text-xs text-[#DFC896]">نموذج رسمي معتمد لمدارس جرين هايتس الأمريكية بمصر</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-[#C5A059] text-[#14241C] rounded-lg hover:bg-[#D4B475] whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              طباعة / حفظ PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-white/80 hover:text-white rounded-lg"
              aria-label="إغلاق المعاينة"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Official Printable Sheet */}
        <div className="p-6 md:p-8 bg-[#FCFBF7] print-sheet relative">
          <div className="relative border-2 border-[#C5A059] p-1.5 bg-[#FCFBF7]">
            <div className="border border-[#C5A059]/70 p-6 md:p-8 min-h-[820px] flex flex-col justify-between bg-[#FCFBF7] relative overflow-hidden">
              <div className="pointer-events-none absolute top-0 right-0 w-16 h-16 border-t-[14px] border-r-[14px] border-[#14452F]" />
              <div className="pointer-events-none absolute top-0 left-0 w-16 h-16 border-t-[14px] border-l-[14px] border-[#14452F]" />
              <div className="pointer-events-none absolute bottom-0 right-0 w-16 h-16 border-b-[14px] border-r-[14px] border-[#14452F]" />
              <div className="pointer-events-none absolute bottom-0 left-0 w-16 h-16 border-b-[14px] border-l-[14px] border-[#14452F]" />

              <div>
                {/* 1. School Logo */}
                <div className="flex flex-col items-center text-center mb-4">
                  <img
                    src="/assets/aistudio/GHE_9e3deda9.jpeg"
                    alt="شعار مدارس جرين هايتس الأمريكية بمصر"
                    className="w-24 h-24 object-contain rounded-full mb-2"
                  />
                  <p className="text-xs font-bold tracking-wider text-[#14452F] uppercase">
                    GREEN HEIGHTS EGYPT AMERICAN SCHOOL
                  </p>
                  <p className="text-sm font-bold text-[#14452F] mt-0.5">
                    مدارس جرين هايتس الأمريكية بمصر
                  </p>
                </div>

                {/* 2. Title */}
                <div className="bg-[#14452F] text-[#DFC896] text-center py-2.5 px-4 mb-5 border-y-2 border-[#C5A059]">
                  <h1 className="text-xl font-bold tracking-wide">إخطار إجراء تأديبي</h1>
                </div>

                {/* 3, 4, 8: Student Name, Class, Notice Date */}
                <div className="border border-[#14452F]/50 rounded-md overflow-hidden mb-5 bg-white/75">
                  <div className="px-4 py-3 border-b border-[#14452F]/40 flex items-baseline gap-3">
                    <span className="text-sm font-bold text-[#14452F] whitespace-nowrap">
                      اسم الطالب:
                    </span>
                    <span className="text-base font-semibold text-[#14241C] flex-1 border-b border-dotted border-slate-400 pb-0.5">
                      {caseItem.student_name}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 divide-x divide-x-reverse divide-[#14452F]/40">
                    <div className="px-4 py-3 flex items-baseline gap-3">
                      <span className="text-sm font-bold text-[#14452F] whitespace-nowrap">
                        الفصل:
                      </span>
                      <span className="text-base font-semibold text-[#14241C] flex-1 border-b border-dotted border-slate-400 pb-0.5">
                        {caseItem.class_name}
                      </span>
                    </div>
                    <div className="px-4 py-3 flex items-baseline gap-3">
                      <span className="text-sm font-bold text-[#14452F] whitespace-nowrap">
                        تاريخ الإخطار:
                      </span>
                      <span className="text-base font-semibold text-[#14241C] font-mono-num flex-1 border-b border-dotted border-slate-400 pb-0.5">
                        {formatArabicDate(caseItem.parent_notified_at || caseItem.incident_date)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 5. Incident Reason (Full open area) */}
                <div className="border border-[#14452F]/50 rounded-md overflow-hidden mb-5 bg-white/80">
                  <div className="px-4 py-2 bg-[#F5F2E8] border-b border-[#14452F]/30">
                    <span className="text-sm font-bold text-[#14452F]">سبب الواقعة:</span>
                  </div>
                  <div className="p-4 min-h-[165px] flex flex-col justify-between">
                    <p className="text-sm leading-loose text-[#14241C] whitespace-pre-wrap">
                      {caseItem.incident_details}
                    </p>
                    <div className="space-y-5 mt-3 opacity-45">
                      <div className="border-b border-slate-300" />
                      <div className="border-b border-slate-300" />
                      <div className="border-b border-slate-300" />
                    </div>
                  </div>
                </div>

                {/* 6. Action Taken */}
                <div className="border border-[#14452F]/50 rounded-md overflow-hidden mb-7 bg-white/80">
                  <div className="px-4 py-2 bg-[#F5F2E8] border-b border-[#14452F]/30">
                    <span className="text-sm font-bold text-[#14452F]">الإجراء المتخذ:</span>
                  </div>
                  <div className="p-4 min-h-[100px] flex flex-col justify-between">
                    <p className="text-base font-semibold text-[#14241C]">
                      {caseItem.proposed_action_name}
                    </p>
                    {caseItem.supervisor_notes && (
                      <p className="text-xs text-slate-600 mt-1">{caseItem.supervisor_notes}</p>
                    )}
                    <div className="space-y-4 mt-3 opacity-45">
                      <div className="border-b border-slate-300" />
                    </div>
                  </div>
                </div>
              </div>

              {/* 7 & 9: Parent Receipt Signature & Administration Approval */}
              <div className="grid grid-cols-2 gap-8 pt-5 border-t border-[#C5A059]/60">
                <div className="text-center">
                  <p className="text-sm font-bold text-[#14452F] mb-3">
                    توقيع ولي الأمر باستلام الإخطار
                  </p>
                  <div className="min-h-[42px] flex items-end justify-center border-b border-[#14452F]/60 pb-1.5 text-sm font-medium text-[#14241C]">
                    {caseItem.parent_signature || ''}
                  </div>
                </div>
                <div className="text-center">
                  <p className="text-sm font-bold text-[#14452F] mb-3">اعتماد الإدارة</p>
                  <div className="min-h-[42px] flex items-end justify-center border-b border-[#14452F]/60 pb-1.5 text-sm font-semibold text-[#14452F]">
                    {caseItem.approved_by_name
                      ? `${caseItem.approved_by_name} (معتمد)`
                      : 'بانتظار الاعتماد'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
