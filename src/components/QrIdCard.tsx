import { QrCodeCanvas } from './QrCodeCanvas';
import type { Student } from '../types';

interface QrIdCardProps {
  schoolName: string;
  student: Student;
  size?: 'compact' | 'standard' | 'print-3x3' | 'print-2x4';
  showCutGuide?: boolean;
}

export function QrIdCard({
  schoolName,
  student,
  size = 'standard',
  showCutGuide = false,
}: QrIdCardProps) {
  const qrPx =
    size === 'compact'
      ? 92
      : size === 'print-3x3'
        ? 112
        : size === 'print-2x4'
          ? 124
          : 156;

  const isPrint = size === 'print-3x3' || size === 'print-2x4';

  const cardBody = (
    <div
      className={`flex flex-col overflow-hidden bg-white text-center ${
        isPrint
          ? size === 'print-3x3'
            ? 'h-[86mm] w-full rounded-[3mm] border border-slate-300'
            : 'h-[64mm] w-full flex-row rounded-[3mm] border border-slate-300 text-left'
          : 'w-full rounded-2xl border border-slate-200/90 shadow-xs'
      }`}
    >
      {size === 'print-2x4' ? (
        /* Horizontal ID Card Layout for 2x4 per A4 (bigger & super easy to scan) */
        <>
          <div className="flex w-[44%] flex-col items-center justify-center bg-blue-900 px-2.5 py-3 text-center text-white">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white p-1">
              <img src="/logo.png" alt="Logo" className="h-full w-full object-contain" />
            </div>
            <p className="mt-2 line-clamp-2 text-[9px] leading-tight font-extrabold tracking-wide uppercase">
              {schoolName}
            </p>
            <span className="mt-1.5 rounded-full bg-white/15 px-2 py-0.5 text-[7.5px] font-bold tracking-wider text-blue-100 uppercase">
              Kartu Absensi
            </span>
          </div>
          <div className="flex flex-1 flex-col items-center justify-between px-3 py-2.5 text-center">
            <div className="rounded-lg border border-slate-200 bg-white p-1.5">
              <QrCodeCanvas value={student.qr_token} size={qrPx} />
            </div>
            <div className="w-full">
              <p className="font-display line-clamp-1 text-[11px] font-extrabold text-slate-900">
                {student.name}
              </p>
              <p className="mt-0.5 text-[9.5px] font-bold text-blue-800">
                {student.class_name} • <span className="tabular-nums text-slate-600">{student.nis}</span>
              </p>
            </div>
          </div>
        </>
      ) : (
        /* Vertical ID Card Layout (CR80-style: 3x3 per A4 = 9 cards/page) */
        <>
          {/* Blue Institution Header */}
          <div
            className={`flex items-center justify-center gap-2 bg-gradient-to-r from-blue-900 via-blue-800 to-blue-900 text-white ${
              size === 'compact'
                ? 'px-2 py-2'
                : size === 'print-3x3'
                  ? 'px-2.5 py-2.5'
                  : 'px-4 py-3.5'
            }`}
          >
            <div
              className={`flex shrink-0 items-center justify-center rounded-lg bg-white p-0.5 ${
                size === 'compact' ? 'h-6 w-6' : size === 'print-3x3' ? 'h-7 w-7' : 'h-9 w-9'
              }`}
            >
              <img src="/logo.png" alt="Logo" className="h-full w-full object-contain" />
            </div>
            <div className="min-w-0 text-left">
              <p
                className={`truncate font-extrabold tracking-wide uppercase ${
                  size === 'compact'
                    ? 'text-[8px]'
                    : size === 'print-3x3'
                      ? 'text-[8.5px]'
                      : 'text-[10px]'
                }`}
              >
                {schoolName}
              </p>
              <p
                className={`font-semibold tracking-wider text-blue-200 uppercase ${
                  size === 'compact' ? 'text-[7px]' : 'text-[8px]'
                }`}
              >
                Kartu Absensi QR
              </p>
            </div>
          </div>

          {/* QR Body */}
          <div
            className={`flex flex-1 flex-col items-center justify-center ${
              size === 'compact'
                ? 'px-2 py-2.5'
                : size === 'print-3x3'
                  ? 'px-2.5 py-2.5'
                  : 'px-4 py-4'
            }`}
          >
            <div className="rounded-xl border border-slate-200 bg-white p-1.5">
              <QrCodeCanvas value={student.qr_token} size={qrPx} />
            </div>
          </div>

          {/* Student Identity Footer */}
          <div
            className={`border-t border-slate-100 bg-slate-50/90 ${
              size === 'compact'
                ? 'px-2 py-2'
                : size === 'print-3x3'
                  ? 'px-2.5 py-2'
                  : 'px-4 py-3'
            }`}
          >
            <p
              className={`font-display line-clamp-1 font-extrabold text-slate-900 ${
                size === 'compact'
                  ? 'text-[11px]'
                  : size === 'print-3x3'
                    ? 'text-[11px]'
                    : 'text-base'
              }`}
            >
              {student.name}
            </p>
            <div className="mt-1 flex items-center justify-center gap-1.5">
              <span
                className={`rounded-full bg-blue-100 font-bold text-blue-800 ${
                  size === 'compact' || size === 'print-3x3'
                    ? 'px-2 py-0.5 text-[9px]'
                    : 'px-2.5 py-0.5 text-xs'
                }`}
              >
                {student.class_name}
              </span>
              <span
                className={`font-semibold text-slate-500 tabular-nums ${
                  size === 'compact' || size === 'print-3x3' ? 'text-[9px]' : 'text-xs'
                }`}
              >
                NIS {student.nis}
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );

  if (!showCutGuide) return cardBody;

  return (
    <div className="print-card-avoid-break relative rounded-[4mm] border border-dashed border-slate-400 p-[2.2mm]">
      {/* Corner Scissor Crop Marks */}
      <span className="pointer-events-none absolute -top-1 -left-1 h-2.5 w-2.5 border-t-2 border-l-2 border-slate-500" />
      <span className="pointer-events-none absolute -top-1 -right-1 h-2.5 w-2.5 border-t-2 border-r-2 border-slate-500" />
      <span className="pointer-events-none absolute -bottom-1 -left-1 h-2.5 w-2.5 border-b-2 border-l-2 border-slate-500" />
      <span className="pointer-events-none absolute -right-1 -bottom-1 h-2.5 w-2.5 border-r-2 border-b-2 border-slate-500" />
      {cardBody}
    </div>
  );
}
