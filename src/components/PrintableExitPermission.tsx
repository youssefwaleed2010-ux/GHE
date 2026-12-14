import React from 'react';
import { Printer, X } from 'lucide-react';
import type { PermissionRecord } from '../types';
import { formatArabicDate } from '../lib/labels';

interface PrintableExitPermissionProps {
  permission: PermissionRecord | null;
  onClose: () => void;
}

/**
 * Official Student Exit Permission Form
 * Strictly contains ONLY the 8 requested fields:
 * 1. School Logo
 * 2. Title: "إذن خروج الطالب"
 * 3. Student Name
 * 4. Class
 * 5. Reason (open writing area)
 * 6. Parent pickup signature
 * 7. Date
 * 8. Administration approval
 */
export const PrintableExitPermission: React.FC<PrintableExitPermissionProps> = ({
  permission,
  onClose,
}) => {
  if (!permission) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 overflow-y-auto p-4 md:p-8 flex items-start justify-center">
      <div className="w-full max-w-[790px] bg-white rounded-xl shadow-2xl overflow-hidden print-only-container">
        {/* Action Toolbar (Hidden on Print) */}
        <div className="no-print flex items-center justify-between px-6 py-4 bg-[#14452F] text-white">
          <div>
            <h3 className="text-sm font-bold">معاينة نموذج إذن خروج الطالب للطباعة / PDF</h3>
            <p className="text-xs text-[#DFC896]">يمكنك الطباعة مباشرة أو اختيار "Save as PDF" من نافذة الطباعة</p>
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
          {/* Corner accents matching official design */}
          <div className="relative border-2 border-[#C5A059] p-1.5 bg-[#FCFBF7]">
            <div className="border border-[#C5A059]/70 p-6 md:p-8 min-h-[760px] flex flex-col justify-between bg-[#FCFBF7] relative overflow-hidden">
              {/* Top & Bottom subtle corner geometric accents */}
              <div className="pointer-events-none absolute top-0 right-0 w-16 h-16 border-t-[14px] border-r-[14px] border-[#14452F]" />
              <div className="pointer-events-none absolute top-0 left-0 w-16 h-16 border-t-[14px] border-l-[14px] border-[#14452F]" />
              <div className="pointer-events-none absolute bottom-0 right-0 w-16 h-16 border-b-[14px] border-r-[14px] border-[#14452F]" />
              <div className="pointer-events-none absolute bottom-0 left-0 w-16 h-16 border-b-[14px] border-l-[14px] border-[#14452F]" />

              <div>
                {/* 1. School Logo & Name */}
                <div className="flex flex-col items-center text-center mb-5">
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
                <div className="bg-[#14452F] text-[#DFC896] text-center py-2.5 px-4 mb-6 border-y-2 border-[#C5A059]">
                  <h1 className="text-xl font-bold tracking-wide">إذن خروج الطالب</h1>
                </div>

                {/* 3, 4, 7: Student Name, Class, Date */}
                <div className="border border-[#14452F]/50 rounded-md overflow-hidden mb-6 bg-white/70">
                  <div className="grid grid-cols-1 border-b border-[#14452F]/40">
                    <div className="px-4 py-3.5 flex items-baseline gap-3">
                      <span className="text-sm font-bold text-[#14452F] whitespace-nowrap">
                        اسم الطالب:
                      </span>
                      <span className="text-base font-semibold text-[#14241C] flex-1 border-b border-dotted border-slate-400 pb-0.5">
                        {permission.student_name}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 divide-x divide-x-reverse divide-[#14452F]/40">
                    <div className="px-4 py-3.5 flex items-baseline gap-3">
                      <span className="text-sm font-bold text-[#14452F] whitespace-nowrap">
                        الفصل:
                      </span>
                      <span className="text-base font-semibold text-[#14241C] flex-1 border-b border-dotted border-slate-400 pb-0.5">
                        {permission.class_name}
                      </span>
                    </div>
                    <div className="px-4 py-3.5 flex items-baseline gap-3">
                      <span className="text-sm font-bold text-[#14452F] whitespace-nowrap">
                        التاريخ:
                      </span>
                      <span className="text-base font-semibold text-[#14241C] font-mono-num flex-1 border-b border-dotted border-slate-400 pb-0.5">
                        {formatArabicDate(permission.permission_date)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 5. Open Reason Box */}
                <div className="border border-[#C5A059] rounded-md overflow-hidden mb-8 bg-white/80">
                  <div className="px-4 py-2.5 bg-[#F5F2E8] border-b border-[#C5A059]/60">
                    <span className="text-sm font-bold text-[#14452F]">سبب الإذن:</span>
                  </div>
                  <div className="p-5 min-h-[210px] flex flex-col justify-between">
                    <p className="text-base leading-loose text-[#14241C] whitespace-pre-wrap">
                      {permission.reason}
                    </p>
                    <div className="space-y-6 mt-4 opacity-50">
                      <div className="border-b border-slate-300" />
                      <div className="border-b border-slate-300" />
                      <div className="border-b border-slate-300" />
                    </div>
                  </div>
                </div>
              </div>

              {/* 6 & 8: Parent Signature & Administration Approval */}
              <div className="grid grid-cols-2 gap-8 pt-6 border-t border-[#C5A059]/60">
                <div className="text-center">
                  <p className="text-sm font-bold text-[#14452F] mb-3">
                    توقيع ولي الأمر باستلام الإذن
                  </p>
                  <div className="min-h-[44px] flex items-end justify-center border-b border-[#14452F]/60 pb-1.5 text-sm font-medium text-[#14241C]">
                    {permission.parent_pickup_signature || ''}
                  </div>
                </div>
                <div className="text-center">
                  <p className="text-sm font-bold text-[#14452F] mb-3">اعتماد الإدارة</p>
                  <div className="min-h-[44px] flex items-end justify-center border-b border-[#14452F]/60 pb-1.5 text-sm font-semibold text-[#14452F]">
                    {permission.approved_by_name
                      ? `${permission.approved_by_name} (معتمد)`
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
