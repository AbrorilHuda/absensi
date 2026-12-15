import * as XLSX from 'xlsx';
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

export async function exportDailyExcel(params: {
  schoolName: string;
  dateLabel: string;
  dateIso: string;
  students: Student[];
  attendanceMap: Map<string, AttendanceRecord>;
  classSummaries: ClassSummaryRow[];
}) {
  const { schoolName, dateLabel, dateIso, students, attendanceMap, classSummaries } = params;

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

  // Sheet 1: Ringkasan
  const summarySheetData = [
    [schoolName.toUpperCase()],
    ['LAPORAN REKAP KEHADIRAN HARIAN SISWA'],
    ['Tanggal', dateLabel],
    ['Total Siswa Aktif', totals.total],
    ['Persentase Kehadiran', `${overallPct}%`],
    [],
    ['RINGKASAN STATUS', 'JUMLAH'],
    ['Hadir Tepat Waktu', totals.hadir],
    ['Terlambat', totals.terlambat],
    ['Izin', totals.izin],
    ['Sakit', totals.sakit],
    ['Belum Hadir / Tanpa Keterangan', totals.belum],
    [],
    ['REKAP PER KELAS'],
    ['Kelas', 'Jumlah Siswa', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Belum Hadir', '% Hadir'],
    ...classSummaries.map((c) => [
      c.class_name,
      c.total_students,
      c.hadir,
      c.terlambat,
      c.izin,
      c.sakit,
      c.alpha_or_belum,
      `${c.persen_hadir}%`,
    ]),
  ];

  // Sheet 2: Detail Siswa
  const detailSheetData = [
    ['No', 'NIS', 'Nama Siswa', 'Kelas', 'Status', 'Jam Scan (WIB)', 'Sumber', 'Catatan'],
    ...students.map((st, idx) => {
      const rec = attendanceMap.get(st.id);
      return [
        idx + 1,
        st.nis,
        st.name,
        st.class_name,
        rec ? rec.status.toUpperCase() : 'BELUM',
        rec ? formatTimeWIB(rec.scanned_at) : '-',
        rec ? (rec.source === 'manual' ? 'Koreksi Admin' : 'Scan QR') : '-',
        rec?.note ?? '',
      ];
    }),
  ];

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.aoa_to_sheet(summarySheetData);
  wsSummary['!cols'] = [
    { wch: 30 },
    { wch: 15 },
    { wch: 10 },
    { wch: 12 },
    { wch: 10 },
    { wch: 10 },
    { wch: 14 },
    { wch: 12 },
  ];

  const wsDetail = XLSX.utils.aoa_to_sheet(detailSheetData);
  wsDetail['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 28 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 16 },
    { wch: 30 },
  ];

  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan');
  XLSX.utils.book_append_sheet(wb, wsDetail, 'Detail Harian');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  await exportBinaryFile({
    filename: `Rekap-Harian-${dateIso}.xlsx`,
    data: out,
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

  // Sheet 1: Ringkasan & Prioritas Pembinaan
  const summaryData = [
    [schoolName.toUpperCase()],
    ['LAPORAN REKAP KEHADIRAN BULANAN / PERIODE'],
    ['Periode', periodLabel],
    ['Hari Efektif', `${effectiveDays} hari`],
    ['Total Siswa', rows.length],
    ['Rata-rata Kehadiran', `${avgPct}%`],
    [],
    ['TOTAL KEHADIRAN PERIODE', 'JUMLAH HARI-SISWA'],
    ['Hadir', totals.hadir],
    ['Terlambat', totals.terlambat],
    ['Izin', totals.izin],
    ['Sakit', totals.sakit],
    ['Alpha', totals.alpha],
    [],
    ['TOP SISWA ALPHA TERBANYAK (PRIORITAS PEMBINAAN)'],
    ['Peringkat', 'NIS', 'Nama Siswa', 'Kelas', 'Jumlah Alpha', '% Kehadiran', 'Status'],
    ...(topAlpha.length > 0
      ? topAlpha.map((r, i) => [
          i + 1,
          r.nis,
          r.name,
          r.class_name,
          r.alpha,
          `${r.persen_hadir}%`,
          getStatusPembinaan(r.alpha, r.terlambat),
        ])
      : [['-', '-', 'Tidak ada siswa alpha pada periode ini', '-', 0, '100%', 'Baik']]),
    [],
    ['TOP SISWA TERLAMBAT TERBANYAK'],
    ['Peringkat', 'NIS', 'Nama Siswa', 'Kelas', 'Jumlah Terlambat', '% Kehadiran'],
    ...(topLate.length > 0
      ? topLate.map((r, i) => [
          i + 1,
          r.nis,
          r.name,
          r.class_name,
          r.terlambat,
          `${r.persen_hadir}%`,
        ])
      : [['-', '-', 'Tidak ada keterlambatan pada periode ini', '-', 0, '100%']]),
  ];

  // Sheet 2: Rekap Per Siswa
  const studentData = [
    [
      'No',
      'NIS',
      'Nama Siswa',
      'Kelas',
      'Hadir',
      'Terlambat',
      'Izin',
      'Sakit',
      'Alpha',
      'Hari Efektif',
      '% Hadir',
      'Catatan Pembinaan',
    ],
    ...rows.map((r, idx) => [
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
      getStatusPembinaan(r.alpha, r.terlambat),
    ]),
  ];

  // Sheet 3: Rekap Per Kelas
  const classData = [
    ['Kelas', 'Jumlah Siswa', 'Total Hadir', 'Total Terlambat', 'Total Izin', 'Total Sakit', 'Total Alpha', 'Rata-rata % Hadir'],
    ...classSummaries.map((c) => [
      c.class_name,
      c.total_students,
      c.hadir,
      c.terlambat,
      c.izin,
      c.sakit,
      c.alpha_or_belum,
      `${c.persen_hadir}%`,
    ]),
  ];

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
  wsSummary['!cols'] = [
    { wch: 28 },
    { wch: 16 },
    { wch: 28 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 26 },
  ];

  const wsStudents = XLSX.utils.aoa_to_sheet(studentData);
  wsStudents['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 28 },
    { wch: 14 },
    { wch: 8 },
    { wch: 11 },
    { wch: 8 },
    { wch: 8 },
    { wch: 8 },
    { wch: 12 },
    { wch: 10 },
    { wch: 26 },
  ];

  const wsClasses = XLSX.utils.aoa_to_sheet(classData);
  wsClasses['!cols'] = [
    { wch: 16 },
    { wch: 14 },
    { wch: 12 },
    { wch: 15 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 18 },
  ];

  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan & Top Alpha');
  XLSX.utils.book_append_sheet(wb, wsStudents, 'Rekap Per Siswa');
  XLSX.utils.book_append_sheet(wb, wsClasses, 'Rekap Per Kelas');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  await exportBinaryFile({
    filename: `Rekap-Bulanan-${fileSlug}.xlsx`,
    data: out,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    title: `Rekap Bulanan ${periodLabel}`,
  });
}
