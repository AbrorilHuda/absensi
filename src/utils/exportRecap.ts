import ExcelJS from 'exceljs';
import { exportBinaryFile } from './nativeExport';
import { formatTimeWIB } from './time';
import type { AttendanceRecord, PeriodRecapRow, Student } from '../types';

export interface ClassSummaryRow {
  class_name: string;
  total_students: number;
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  alpha_or_belum: number;
  persen_hadir: number;
}

export function getStatusPembinaan(alpha: number, terlambat: number): string {
  if (alpha >= 3) return 'Peringatan BK (Alpha Tinggi)';
  if (alpha >= 1 || terlambat >= 3) return 'Perlu Pantauan';
  return 'Baik';
}

// Reusable styled Excel helpers
const NAVY_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF1E3A8A' },
};

const SUBHEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFEFF6FF' },
};

const ZEBRA_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF8FAFC' },
};

const WHITE_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFFFFFF' },
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

const TOTAL_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'medium', color: { argb: 'FF1E3A8A' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'double', color: { argb: 'FF1E3A8A' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

function solidFill(argb: string): ExcelJS.Fill {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

function makeVisualBar(pct: number): string {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const filled = Math.round(clamped / 10);
  return `${'█'.repeat(filled)}${'░'.repeat(10 - filled)} ${pct}%`;
}

function styleBanner(
  ws: ExcelJS.Worksheet,
  lastColLetter: string,
  title: string,
  subtitle: string,
  metaLine: string
) {
  ws.mergeCells(`A1:${lastColLetter}1`);
  const c1 = ws.getCell('A1');
  c1.value = title.toUpperCase();
  c1.font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FFFFFFFF' } };
  c1.fill = NAVY_FILL;
  c1.alignment = { vertical: 'middle', horizontal: 'center' };
  ws.getRow(1).height = 30;

  ws.mergeCells(`A2:${lastColLetter}2`);
  const c2 = ws.getCell('A2');
  c2.value = subtitle;
  c2.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFDBEAFE' } };
  c2.fill = NAVY_FILL;
  c2.alignment = { vertical: 'middle', horizontal: 'center' };
  ws.getRow(2).height = 22;

  ws.mergeCells(`A3:${lastColLetter}3`);
  const c3 = ws.getCell('A3');
  c3.value = metaLine;
  c3.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF334155' } };
  c3.fill = SUBHEADER_FILL;
  c3.alignment = { vertical: 'middle', horizontal: 'center' };
  c3.border = { bottom: { style: 'thin', color: { argb: 'FF93C5FD' } } };
  ws.getRow(3).height = 20;
}

function styleTableHeader(row: ExcelJS.Row, colCount: number) {
  row.height = 25;
  for (let i = 1; i <= colCount; i++) {
    const cell = row.getCell(i);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = NAVY_FILL;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  }
}

function applyStatusBadgeStyle(cell: ExcelJS.Cell, statusUpper: string) {
  cell.alignment = { vertical: 'middle', horizontal: 'center' };
  if (statusUpper === 'HADIR' || statusUpper === 'BAIK') {
    cell.fill = solidFill('FFECFDF5');
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF047857' } };
  } else if (statusUpper === 'TERLAMBAT' || statusUpper.includes('PANTAUAN')) {
    cell.fill = solidFill('FFFFFBEB');
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB45309' } };
  } else if (statusUpper === 'IZIN') {
    cell.fill = solidFill('FFF0F9FF');
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0369A1' } };
  } else if (statusUpper === 'SAKIT') {
    cell.fill = solidFill('FFF5F3FF');
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF6D28D9' } };
  } else if (statusUpper === 'ALPHA' || statusUpper.includes('PERINGATAN')) {
    cell.fill = solidFill('FFFEF2F2');
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB91C1C' } };
  } else {
    cell.fill = solidFill('FFF1F5F9');
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF475569' } };
  }
}

function applyPercentStyle(cell: ExcelJS.Cell, pct: number) {
  cell.alignment = { vertical: 'middle', horizontal: 'center' };
  if (pct >= 90) {
    cell.fill = solidFill('FFECFDF5');
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF047857' } };
  } else if (pct >= 75) {
    cell.fill = solidFill('FFFFFBEB');
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB45309' } };
  } else {
    cell.fill = solidFill('FFFEF2F2');
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB91C1C' } };
  }
}

export async function exportDailyExcel(params: {
  schoolName: string;
  dateLabel: string;
  dateIso: string;
  isAlphaActive?: boolean;
  students: Student[];
  attendanceMap: Map<string, AttendanceRecord>;
  classSummaries: ClassSummaryRow[];
}) {
  const {
    schoolName,
    dateLabel,
    dateIso,
    isAlphaActive = false,
    students,
    attendanceMap,
    classSummaries,
  } = params;

  const missingLabel = isAlphaActive ? 'ALPHA' : 'BELUM';

  const totals = classSummaries.reduce(
    (acc, c) => ({
      total: acc.total + c.total_students,
      hadir: acc.hadir + c.hadir,
      terlambat: acc.terlambat + c.terlambat,
      izin: acc.izin + c.izin,
      sakit: acc.sakit + c.sakit,
      belum: acc.belum + c.alpha_or_belum,
    }),
    { total: 0, hadir: 0, terlambat: 0, izin: 0, sakit: 0, belum: 0 }
  );

  const overallPct =
    totals.total > 0
      ? Math.round(((totals.hadir + totals.terlambat) / totals.total) * 1000) / 10
      : 0;

  const wb = new ExcelJS.Workbook();
  wb.creator = schoolName;
  wb.created = new Date();

  // ================= SHEET 1: RINGKASAN HARIAN =================
  const wsSummary = wb.addWorksheet('Ringkasan Harian', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
  });
  wsSummary.views = [{ showGridLines: true }];

  styleBanner(
    wsSummary,
    'I',
    schoolName,
    'LAPORAN REKAP KEHADIRAN HARIAN SISWA',
    `Tanggal: ${dateLabel}   •   Total Siswa Aktif: ${totals.total}   •   Kehadiran: ${overallPct}%`
  );

  // KPI Cards Row (Rows 5-6)
  const kpiCards = [
    { col: 1, label: 'TOTAL SISWA', val: totals.total, bg: 'FFF1F5F9', fg: 'FF0F172A' },
    { col: 2, label: 'HADIR', val: totals.hadir, bg: 'FFECFDF5', fg: 'FF047857' },
    { col: 3, label: 'TERLAMBAT', val: totals.terlambat, bg: 'FFFFFBEB', fg: 'FFB45309' },
    { col: 4, label: 'IZIN', val: totals.izin, bg: 'FFF0F9FF', fg: 'FF0369A1' },
    { col: 5, label: 'SAKIT', val: totals.sakit, bg: 'FFF5F3FF', fg: 'FF6D28D9' },
    {
      col: 6,
      label: missingLabel,
      val: totals.belum,
      bg: isAlphaActive ? 'FFFEF2F2' : 'FFF1F5F9',
      fg: isAlphaActive ? 'FFB91C1C' : 'FF475569',
    },
    { col: 7, label: '% KEHADIRAN', val: `${overallPct}%`, bg: 'FFEFF6FF', fg: 'FF1D4ED8' },
  ];

  wsSummary.getRow(5).height = 19;
  wsSummary.getRow(6).height = 28;
  kpiCards.forEach((k) => {
    const lbl = wsSummary.getRow(5).getCell(k.col);
    lbl.value = k.label;
    lbl.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FF475569' } };
    lbl.fill = solidFill(k.bg);
    lbl.alignment = { vertical: 'middle', horizontal: 'center' };
    lbl.border = THIN_BORDER;

    const val = wsSummary.getRow(6).getCell(k.col);
    val.value = k.val;
    val.font = { name: 'Calibri', size: 14, bold: true, color: { argb: k.fg } };
    val.fill = solidFill(k.bg);
    val.alignment = { vertical: 'middle', horizontal: 'center' };
    val.border = THIN_BORDER;
  });

  // Section Title: Rekap per Kelas
  wsSummary.mergeCells('A8:I8');
  const secTitle = wsSummary.getCell('A8');
  secTitle.value = 'REKAP KEHADIRAN PER KELAS';
  secTitle.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E3A8A' } };
  wsSummary.getRow(8).height = 22;

  const classHeader = wsSummary.getRow(9);
  classHeader.values = [
    'Kelas',
    'Jumlah Siswa',
    'Hadir',
    'Terlambat',
    'Izin',
    'Sakit',
    isAlphaActive ? 'Alpha' : 'Belum Hadir',
    '% Hadir',
    'Grafik Visual',
  ];
  styleTableHeader(classHeader, 9);

  classSummaries.forEach((c, idx) => {
    const row = wsSummary.getRow(10 + idx);
    row.height = 22;
    row.values = [
      c.class_name,
      c.total_students,
      c.hadir,
      c.terlambat,
      c.izin,
      c.sakit,
      c.alpha_or_belum,
      `${c.persen_hadir}%`,
      makeVisualBar(c.persen_hadir),
    ];
    const fill = idx % 2 === 1 ? ZEBRA_FILL : WHITE_FILL;
    for (let col = 1; col <= 9; col++) {
      const cell = row.getCell(col);
      cell.font = { name: 'Calibri', size: 10, bold: col === 1 };
      cell.fill = fill;
      cell.border = THIN_BORDER;
      cell.alignment = {
        vertical: 'middle',
        horizontal: col === 1 || col === 9 ? 'left' : 'center',
      };
    }
    applyPercentStyle(row.getCell(8), c.persen_hadir);
    row.getCell(9).font = {
      name: 'Consolas',
      size: 9.5,
      bold: true,
      color: {
        argb:
          c.persen_hadir >= 90
            ? 'FF059669'
            : c.persen_hadir >= 75
              ? 'FFD97706'
              : 'FFDC2626',
      },
    };
  });

  // Total Row
  const totRowIdx = 10 + classSummaries.length;
  const totRow = wsSummary.getRow(totRowIdx);
  totRow.height = 24;
  totRow.values = [
    'TOTAL',
    totals.total,
    totals.hadir,
    totals.terlambat,
    totals.izin,
    totals.sakit,
    totals.belum,
    `${overallPct}%`,
    makeVisualBar(overallPct),
  ];
  for (let col = 1; col <= 9; col++) {
    const cell = totRow.getCell(col);
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF1E3A8A' } };
    cell.fill = SUBHEADER_FILL;
    cell.border = TOTAL_BORDER;
    cell.alignment = {
      vertical: 'middle',
      horizontal: col === 1 || col === 9 ? 'left' : 'center',
    };
  }

  wsSummary.columns = [
    { width: 18 },
    { width: 14 },
    { width: 11 },
    { width: 12 },
    { width: 10 },
    { width: 10 },
    { width: 14 },
    { width: 12 },
    { width: 22 },
  ];

  // ================= SHEET 2: DETAIL HARIAN =================
  const wsDetail = wb.addWorksheet('Detail Harian', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
  });
  wsDetail.views = [{ state: 'frozen', ySplit: 5, showGridLines: true }];

  styleBanner(
    wsDetail,
    'H',
    schoolName,
    `DAFTAR KEHADIRAN HARIAN SISWA — ${dateLabel}`,
    `Total: ${students.length} siswa   •   Hadir: ${totals.hadir}   •   Terlambat: ${totals.terlambat}   •   Izin: ${totals.izin}   •   Sakit: ${totals.sakit}   •   ${missingLabel}: ${totals.belum}`
  );

  const detHeader = wsDetail.getRow(5);
  detHeader.values = [
    'No',
    'NIS',
    'Nama Lengkap Siswa',
    'Kelas',
    'Status',
    'Jam Scan (WIB)',
    'Sumber',
    'Catatan',
  ];
  styleTableHeader(detHeader, 8);
  wsDetail.autoFilter = 'A5:H5';

  students.forEach((st, idx) => {
    const rec = attendanceMap.get(st.id);
    const statusText = rec ? rec.status.toUpperCase() : missingLabel;
    const row = wsDetail.getRow(6 + idx);
    row.height = 22;
    row.values = [
      idx + 1,
      st.nis,
      st.name,
      st.class_name,
      statusText,
      rec ? formatTimeWIB(rec.scanned_at) : '-',
      rec ? (rec.source === 'manual' ? 'Input Manual' : 'Scan QR') : '-',
      rec?.note ?? '',
    ];
    const fill = idx % 2 === 1 ? ZEBRA_FILL : WHITE_FILL;
    for (let col = 1; col <= 8; col++) {
      const cell = row.getCell(col);
      cell.font = { name: 'Calibri', size: 10, bold: col === 3 };
      cell.fill = fill;
      cell.border = THIN_BORDER;
      cell.alignment = {
        vertical: 'middle',
        horizontal: col === 3 || col === 8 ? 'left' : 'center',
      };
    }
    applyStatusBadgeStyle(row.getCell(5), statusText);
  });

  wsDetail.columns = [
    { width: 6 },
    { width: 15 },
    { width: 30 },
    { width: 14 },
    { width: 14 },
    { width: 16 },
    { width: 16 },
    { width: 32 },
  ];

  const buffer = await wb.xlsx.writeBuffer();
  await exportBinaryFile({
    filename: `Rekap-Harian-${dateIso}.xlsx`,
    data: buffer,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    title: `Rekap Harian ${dateLabel}`,
  });
}

export async function exportPeriodExcel(params: {
  schoolName: string;
  periodLabel: string;
  fileSlug: string;
  rows: PeriodRecapRow[];
  classSummaries: ClassSummaryRow[];
}) {
  const { schoolName, periodLabel, fileSlug, rows, classSummaries } = params;

  const totals = rows.reduce(
    (acc, r) => ({
      hadir: acc.hadir + r.hadir,
      terlambat: acc.terlambat + r.terlambat,
      izin: acc.izin + r.izin,
      sakit: acc.sakit + r.sakit,
      alpha: acc.alpha + r.alpha,
    }),
    { hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpha: 0 }
  );

  const effectiveDays = rows[0]?.hari_efektif ?? 0;
  const avgPct =
    rows.length > 0
      ? Math.round((rows.reduce((s, r) => s + Number(r.persen_hadir), 0) / rows.length) * 10) / 10
      : 0;

  const topAlpha = [...rows]
    .filter((r) => r.alpha > 0)
    .sort((a, b) => b.alpha - a.alpha)
    .slice(0, 10);

  const topLate = [...rows]
    .filter((r) => r.terlambat > 0)
    .sort((a, b) => b.terlambat - a.terlambat)
    .slice(0, 10);

  const wb = new ExcelJS.Workbook();
  wb.creator = schoolName;
  wb.created = new Date();

  // ================= SHEET 1: RINGKASAN & TOP ALPHA =================
  const wsSummary = wb.addWorksheet('Ringkasan & Top Alpha', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
  });
  wsSummary.views = [{ showGridLines: true }];

  styleBanner(
    wsSummary,
    'G',
    schoolName,
    `LAPORAN REKAP KEHADIRAN BULANAN — ${periodLabel.toUpperCase()}`,
    `Hari Efektif Berjalan: ${effectiveDays} hari   •   Total Siswa: ${rows.length}   •   Rata-rata Kehadiran: ${avgPct}%`
  );

  // KPI Cards (Rows 5-6)
  const kpiCards = [
    { col: 1, label: 'HARI EFEKTIF', val: `${effectiveDays} hr`, bg: 'FFF1F5F9', fg: 'FF0F172A' },
    { col: 2, label: 'TOTAL HADIR', val: totals.hadir, bg: 'FFECFDF5', fg: 'FF047857' },
    { col: 3, label: 'TERLAMBAT', val: totals.terlambat, bg: 'FFFFFBEB', fg: 'FFB45309' },
    { col: 4, label: 'IZIN', val: totals.izin, bg: 'FFF0F9FF', fg: 'FF0369A1' },
    { col: 5, label: 'SAKIT', val: totals.sakit, bg: 'FFF5F3FF', fg: 'FF6D28D9' },
    { col: 6, label: 'TOTAL ALPHA', val: totals.alpha, bg: 'FFFEF2F2', fg: 'FFB91C1C' },
    { col: 7, label: 'RATA-RATA HADIR', val: `${avgPct}%`, bg: 'FFEFF6FF', fg: 'FF1D4ED8' },
  ];

  wsSummary.getRow(5).height = 19;
  wsSummary.getRow(6).height = 28;
  kpiCards.forEach((k) => {
    const lbl = wsSummary.getRow(5).getCell(k.col);
    lbl.value = k.label;
    lbl.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FF475569' } };
    lbl.fill = solidFill(k.bg);
    lbl.alignment = { vertical: 'middle', horizontal: 'center' };
    lbl.border = THIN_BORDER;

    const val = wsSummary.getRow(6).getCell(k.col);
    val.value = k.val;
    val.font = { name: 'Calibri', size: 14, bold: true, color: { argb: k.fg } };
    val.fill = solidFill(k.bg);
    val.alignment = { vertical: 'middle', horizontal: 'center' };
    val.border = THIN_BORDER;
  });

  // Top 10 Alpha Section
  wsSummary.mergeCells('A8:G8');
  const alphaTitle = wsSummary.getCell('A8');
  alphaTitle.value = 'PRIORITAS PEMBINAAN — TOP 10 SISWA ALPHA TERBANYAK';
  alphaTitle.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFB91C1C' } };
  wsSummary.getRow(8).height = 22;

  const alphaHeader = wsSummary.getRow(9);
  alphaHeader.values = [
    'Peringkat',
    'NIS',
    'Nama Siswa',
    'Kelas',
    'Jumlah Alpha',
    '% Hadir',
    'Status Pembinaan',
  ];
  styleTableHeader(alphaHeader, 7);

  let curRow = 10;
  if (topAlpha.length === 0) {
    wsSummary.mergeCells(`A${curRow}:G${curRow}`);
    const emptyCell = wsSummary.getCell(`A${curRow}`);
    emptyCell.value = 'Sangat baik! Tidak ada siswa alpha pada periode ini.';
    emptyCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF047857' } };
    emptyCell.fill = solidFill('FFECFDF5');
    emptyCell.alignment = { vertical: 'middle', horizontal: 'center' };
    emptyCell.border = THIN_BORDER;
    wsSummary.getRow(curRow).height = 24;
    curRow += 1;
  } else {
    topAlpha.forEach((r, i) => {
      const row = wsSummary.getRow(curRow);
      row.height = 22;
      const status = getStatusPembinaan(r.alpha, r.terlambat);
      row.values = [i + 1, r.nis, r.name, r.class_name, `${r.alpha} hari`, `${r.persen_hadir}%`, status];
      const fill = i % 2 === 1 ? ZEBRA_FILL : WHITE_FILL;
      for (let c = 1; c <= 7; c++) {
        const cell = row.getCell(c);
        cell.font = { name: 'Calibri', size: 10, bold: c === 3 || c === 5 };
        cell.fill = fill;
        cell.border = THIN_BORDER;
        cell.alignment = { vertical: 'middle', horizontal: c === 3 ? 'left' : 'center' };
      }
      row.getCell(5).fill = solidFill('FFFEF2F2');
      row.getCell(5).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB91C1C' } };
      applyPercentStyle(row.getCell(6), Number(r.persen_hadir));
      applyStatusBadgeStyle(row.getCell(7), status.toUpperCase());
      curRow += 1;
    });
  }

  // Top 10 Terlambat Section
  curRow += 1;
  wsSummary.mergeCells(`A${curRow}:G${curRow}`);
  const lateTitle = wsSummary.getCell(`A${curRow}`);
  lateTitle.value = 'TOP 10 SISWA TERLAMBAT TERBANYAK';
  lateTitle.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFB45309' } };
  wsSummary.getRow(curRow).height = 22;
  curRow += 1;

  const lateHeader = wsSummary.getRow(curRow);
  lateHeader.values = [
    'Peringkat',
    'NIS',
    'Nama Siswa',
    'Kelas',
    'Jumlah Terlambat',
    '% Hadir',
    'Grafik Kehadiran',
  ];
  styleTableHeader(lateHeader, 7);
  curRow += 1;

  if (topLate.length === 0) {
    wsSummary.mergeCells(`A${curRow}:G${curRow}`);
    const emptyCell = wsSummary.getCell(`A${curRow}`);
    emptyCell.value = 'Tidak ada keterlambatan tercatat pada periode ini.';
    emptyCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF047857' } };
    emptyCell.fill = solidFill('FFECFDF5');
    emptyCell.alignment = { vertical: 'middle', horizontal: 'center' };
    emptyCell.border = THIN_BORDER;
    wsSummary.getRow(curRow).height = 24;
  } else {
    topLate.forEach((r, i) => {
      const row = wsSummary.getRow(curRow);
      row.height = 22;
      row.values = [
        i + 1,
        r.nis,
        r.name,
        r.class_name,
        `${r.terlambat} kali`,
        `${r.persen_hadir}%`,
        makeVisualBar(Number(r.persen_hadir)),
      ];
      const fill = i % 2 === 1 ? ZEBRA_FILL : WHITE_FILL;
      for (let c = 1; c <= 7; c++) {
        const cell = row.getCell(c);
        cell.font = { name: 'Calibri', size: 10, bold: c === 3 || c === 5 };
        cell.fill = fill;
        cell.border = THIN_BORDER;
        cell.alignment = { vertical: 'middle', horizontal: c === 3 || c === 7 ? 'left' : 'center' };
      }
      row.getCell(5).fill = solidFill('FFFFFBEB');
      row.getCell(5).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB45309' } };
      applyPercentStyle(row.getCell(6), Number(r.persen_hadir));
      row.getCell(7).font = { name: 'Consolas', size: 9, color: { argb: 'FF334155' } };
      curRow += 1;
    });
  }

  wsSummary.columns = [
    { width: 13 },
    { width: 15 },
    { width: 30 },
    { width: 15 },
    { width: 18 },
    { width: 13 },
    { width: 28 },
  ];

  // ================= SHEET 2: REKAP PER SISWA =================
  const wsStudents = wb.addWorksheet('Rekap Per Siswa', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
  });
  wsStudents.views = [{ state: 'frozen', ySplit: 5, showGridLines: true }];

  styleBanner(
    wsStudents,
    'L',
    schoolName,
    `REKAP KEHADIRAN PER SISWA — ${periodLabel.toUpperCase()}`,
    `Hari Efektif: ${effectiveDays} hari   •   Total Siswa: ${rows.length}   •   Rata-rata Kehadiran: ${avgPct}%`
  );

  const stHeader = wsStudents.getRow(5);
  stHeader.values = [
    'No',
    'NIS',
    'Nama Lengkap Siswa',
    'Kelas',
    'Hadir',
    'Terlambat',
    'Izin',
    'Sakit',
    'Alpha',
    'Efektif',
    '% Hadir',
    'Status Pembinaan',
  ];
  styleTableHeader(stHeader, 12);
  wsStudents.autoFilter = 'A5:L5';

  rows.forEach((r, idx) => {
    const row = wsStudents.getRow(6 + idx);
    row.height = 22;
    const status = getStatusPembinaan(r.alpha, r.terlambat);
    row.values = [
      idx + 1,
      r.nis,
      r.name,
      r.class_name,
      r.hadir,
      r.terlambat,
      r.izin,
      r.sakit,
      r.alpha,
      r.hari_efektif,
      `${r.persen_hadir}%`,
      status,
    ];
    const fill = idx % 2 === 1 ? ZEBRA_FILL : WHITE_FILL;
    for (let col = 1; col <= 12; col++) {
      const cell = row.getCell(col);
      cell.font = { name: 'Calibri', size: 10, bold: col === 3 };
      cell.fill = fill;
      cell.border = THIN_BORDER;
      cell.alignment = { vertical: 'middle', horizontal: col === 3 ? 'left' : 'center' };
    }
    if (r.alpha > 0) {
      row.getCell(9).fill = solidFill('FFFEF2F2');
      row.getCell(9).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB91C1C' } };
    }
    applyPercentStyle(row.getCell(11), Number(r.persen_hadir));
    applyStatusBadgeStyle(row.getCell(12), status.toUpperCase());
  });

  // Total Footer Row
  const stTotIdx = 6 + rows.length;
  const stTot = wsStudents.getRow(stTotIdx);
  stTot.height = 24;
  stTot.values = [
    '',
    '',
    'TOTAL / RATA-RATA',
    `${rows.length} Siswa`,
    totals.hadir,
    totals.terlambat,
    totals.izin,
    totals.sakit,
    totals.alpha,
    effectiveDays,
    `${avgPct}%`,
    '',
  ];
  for (let col = 1; col <= 12; col++) {
    const cell = stTot.getCell(col);
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF1E3A8A' } };
    cell.fill = SUBHEADER_FILL;
    cell.border = TOTAL_BORDER;
    cell.alignment = { vertical: 'middle', horizontal: col === 3 ? 'left' : 'center' };
  }

  wsStudents.columns = [
    { width: 6 },
    { width: 14 },
    { width: 30 },
    { width: 14 },
    { width: 9 },
    { width: 11 },
    { width: 8 },
    { width: 8 },
    { width: 9 },
    { width: 9 },
    { width: 11 },
    { width: 26 },
  ];

  // ================= SHEET 3: REKAP PER KELAS =================
  const wsClasses = wb.addWorksheet('Rekap Per Kelas', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
  });
  wsClasses.views = [{ state: 'frozen', ySplit: 5, showGridLines: true }];

  styleBanner(
    wsClasses,
    'I',
    schoolName,
    `PERBANDINGAN KEHADIRAN PER KELAS — ${periodLabel.toUpperCase()}`,
    `Hari Efektif: ${effectiveDays} hari   •   Total Kelas: ${classSummaries.length}   •   Rata-rata Sekolah: ${avgPct}%`
  );

  const clsHeader = wsClasses.getRow(5);
  clsHeader.values = [
    'Kelas',
    'Jumlah Siswa',
    'Total Hadir',
    'Terlambat',
    'Izin',
    'Sakit',
    'Total Alpha',
    'Rata-rata %',
    'Grafik Visual',
  ];
  styleTableHeader(clsHeader, 9);

  classSummaries.forEach((c, idx) => {
    const row = wsClasses.getRow(6 + idx);
    row.height = 22;
    row.values = [
      c.class_name,
      c.total_students,
      c.hadir,
      c.terlambat,
      c.izin,
      c.sakit,
      c.alpha_or_belum,
      `${c.persen_hadir}%`,
      makeVisualBar(c.persen_hadir),
    ];
    const fill = idx % 2 === 1 ? ZEBRA_FILL : WHITE_FILL;
    for (let col = 1; col <= 9; col++) {
      const cell = row.getCell(col);
      cell.font = { name: 'Calibri', size: 10, bold: col === 1 };
      cell.fill = fill;
      cell.border = THIN_BORDER;
      cell.alignment = {
        vertical: 'middle',
        horizontal: col === 1 || col === 9 ? 'left' : 'center',
      };
    }
    if (c.alpha_or_belum > 0) {
      row.getCell(7).fill = solidFill('FFFEF2F2');
      row.getCell(7).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB91C1C' } };
    }
    applyPercentStyle(row.getCell(8), c.persen_hadir);
    row.getCell(9).font = {
      name: 'Consolas',
      size: 9.5,
      bold: true,
      color: {
        argb:
          c.persen_hadir >= 90
            ? 'FF059669'
            : c.persen_hadir >= 75
              ? 'FFD97706'
              : 'FFDC2626',
      },
    };
  });

  wsClasses.columns = [
    { width: 18 },
    { width: 14 },
    { width: 12 },
    { width: 12 },
    { width: 10 },
    { width: 10 },
    { width: 13 },
    { width: 13 },
    { width: 24 },
  ];

  const buffer = await wb.xlsx.writeBuffer();
  await exportBinaryFile({
    filename: `Rekap-Bulanan-${fileSlug}.xlsx`,
    data: buffer,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    title: `Rekap Bulanan ${periodLabel}`,
  });
}
