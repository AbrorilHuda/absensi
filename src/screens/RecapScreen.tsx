import { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Loader2,
  Printer,
  RefreshCw,
  Search,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import {
  AttendanceDonut,
  ClassComparisonChart,
  TopAttentionChart,
} from '../components/RecapCharts';
import { StatusBadge } from '../components/StatusBadge';
import { formatTimeWIB, isPastCheckoutWIB, todayWIB } from '../utils/time';
import {
  exportDailyExcel,
  exportPeriodExcel,
  getStatusPembinaan,
  type ClassSummaryRow,
} from '../utils/exportRecap';
import { exportTextFile } from '../utils/nativeExport';
import { generateRecapPdf } from '../utils/pdfGenerator';
import type {
  AttendanceRecord,
  AttendanceStatus,
  DailyStatus,
  PeriodRecapRow,
  Student,
} from '../types';

interface RecapScreenProps {
  schoolName: string;
  checkoutTime: string;
  students: Student[];
  selectedDate: string;
  onChangeDate: (dateIso: string) => void;
  dailyAttendance: AttendanceRecord[];
  periodFrom: string;
  periodTo: string;
  onChangePeriod: (fromIso: string, toIso: string) => void;
  periodRecap: PeriodRecapRow[];
  isRefreshing: boolean;
  onRefresh: () => void;
  onCorrectAttendance: (
    studentId: string,
    status: AttendanceStatus,
    note: string,
    dateIso: string
  ) => void;
}

type SortKey = 'name' | 'alpha' | 'terlambat' | 'lowest_pct';

function shiftIsoDate(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function getMonthBounds(year: number, monthIndex0: number): { from: string; to: string } {
  const first = new Date(Date.UTC(year, monthIndex0, 1));
  const last = new Date(Date.UTC(year, monthIndex0 + 1, 0));
  return {
    from: first.toISOString().slice(0, 10),
    to: last.toISOString().slice(0, 10),
  };
}

function formatIsoReadable(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

function formatMonthLabel(year: number, monthIndex0: number): string {
  const dt = new Date(Date.UTC(year, monthIndex0, 1));
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function RecapScreen({
  schoolName,
  checkoutTime,
  students,
  selectedDate,
  onChangeDate,
  dailyAttendance,
  periodFrom,
  periodTo,
  onChangePeriod,
  periodRecap,
  isRefreshing,
  onRefresh,
  onCorrectAttendance,
}: RecapScreenProps) {
  const today = todayWIB();
  const hasAnyAttendanceOnDate = dailyAttendance.length > 0;
  const isDailyAlphaActive =
    hasAnyAttendanceOnDate &&
    (selectedDate < today || (selectedDate === today && isPastCheckoutWIB(checkoutTime)));
  const missingDailyStatus: 'alpha' | 'belum' = isDailyAlphaActive ? 'alpha' : 'belum';
  const missingDailyLabel = isDailyAlphaActive ? 'Alpha' : 'Belum';
  const [mode, setMode] = useState<'harian' | 'bulanan'>('harian');
  const [selectedClass, setSelectedClass] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState<'all' | DailyStatus>('all');
  const [sortBy, setSortBy] = useState<SortKey>('alpha');
  const [search, setSearch] = useState('');
  const [showCustomRange, setShowCustomRange] = useState(false);

  // Month cursor derived from periodFrom
  const [periodYear, periodMonth1] = periodFrom.split('-').map(Number);
  const periodMonth0 = (periodMonth1 || 1) - 1;

  // Sheets & toast
  const [exportSheetOpen, setExportSheetOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [editStatus, setEditStatus] = useState<AttendanceStatus>('izin');
  const [editNote, setEditNote] = useState('');
  const [toast, setToast] = useState('');

  const activeStudents = useMemo(() => students.filter((s) => s.is_active), [students]);
  const classes = useMemo(
    () => ['Semua', ...Array.from(new Set(activeStudents.map((s) => s.class_name))).sort()],
    [activeStudents]
  );

  const attMap = useMemo(
    () => new Map(dailyAttendance.map((a) => [a.student_id, a])),
    [dailyAttendance]
  );

  const periodMap = useMemo(
    () => new Map(periodRecap.map((r) => [r.student_id, r])),
    [periodRecap]
  );

  // Normalized period rows (even if a student has 0 records)
  const allPeriodRows = useMemo<PeriodRecapRow[]>(() => {
    const eff = periodRecap[0]?.hari_efektif ?? 0;
    return activeStudents.map((s) => {
      const existing = periodMap.get(s.id);
      if (existing) return existing;
      return {
        student_id: s.id,
        nis: s.nis,
        name: s.name,
        class_name: s.class_name,
        hadir: 0,
        terlambat: 0,
        izin: 0,
        sakit: 0,
        alpha: eff,
        hari_efektif: eff,
        persen_hadir: 0,
      };
    });
  }, [activeStudents, periodRecap, periodMap]);

  // Class summaries for Charts & Excel Sheet 3
  const dailyClassSummaries = useMemo<ClassSummaryRow[]>(() => {
    const map = new Map<string, ClassSummaryRow>();
    activeStudents.forEach((s) => {
      const cur = map.get(s.class_name) ?? {
        class_name: s.class_name,
        total_students: 0,
        hadir: 0,
        terlambat: 0,
        izin: 0,
        sakit: 0,
        alpha_or_belum: 0,
        persen_hadir: 0,
      };
      cur.total_students += 1;
      const rec = attMap.get(s.id);
      if (!rec) cur.alpha_or_belum += 1;
      else cur[rec.status] += 1;
      map.set(s.class_name, cur);
    });
    return Array.from(map.values())
      .map((c) => ({
        ...c,
        persen_hadir:
          c.total_students > 0
            ? Math.round(((c.hadir + c.terlambat) / c.total_students) * 1000) / 10
            : 0,
      }))
      .sort((a, b) => a.class_name.localeCompare(b.class_name));
  }, [activeStudents, attMap]);

  const periodClassSummaries = useMemo<ClassSummaryRow[]>(() => {
    const map = new Map<string, ClassSummaryRow & { pctSum: number }>();
    allPeriodRows.forEach((r) => {
      const cur = map.get(r.class_name) ?? {
        class_name: r.class_name,
        total_students: 0,
        hadir: 0,
        terlambat: 0,
        izin: 0,
        sakit: 0,
        alpha_or_belum: 0,
        persen_hadir: 0,
        pctSum: 0,
      };
      cur.total_students += 1;
      cur.hadir += r.hadir;
      cur.terlambat += r.terlambat;
      cur.izin += r.izin;
      cur.sakit += r.sakit;
      cur.alpha_or_belum += r.alpha;
      cur.pctSum += Number(r.persen_hadir);
      map.set(r.class_name, cur);
    });
    return Array.from(map.values())
      .map((c) => ({
        class_name: c.class_name,
        total_students: c.total_students,
        hadir: c.hadir,
        terlambat: c.terlambat,
        izin: c.izin,
        sakit: c.sakit,
        alpha_or_belum: c.alpha_or_belum,
        persen_hadir:
          c.total_students > 0 ? Math.round((c.pctSum / c.total_students) * 10) / 10 : 0,
      }))
      .sort((a, b) => a.class_name.localeCompare(b.class_name));
  }, [allPeriodRows]);

  // Filtered daily list
  const classFilteredStudents = useMemo(() => {
    return activeStudents.filter((s) => {
      if (selectedClass !== 'Semua' && s.class_name !== selectedClass) return false;
      if (
        search.trim() &&
        !s.name.toLowerCase().includes(search.toLowerCase()) &&
        !s.nis.includes(search.trim())
      ) {
        return false;
      }
      return true;
    });
  }, [activeStudents, selectedClass, search]);

  const dailyCounts = useMemo(() => {
    const c = { hadir: 0, terlambat: 0, izin: 0, sakit: 0, belum: 0 };
    classFilteredStudents.forEach((s) => {
      const rec = attMap.get(s.id);
      if (!rec) c.belum += 1;
      else c[rec.status] += 1;
    });
    return c;
  }, [classFilteredStudents, attMap]);

  const dailyPct =
    classFilteredStudents.length === 0
      ? 0
      : Math.round(
          ((dailyCounts.hadir + dailyCounts.terlambat) / classFilteredStudents.length) * 100
        );

  const dailyList = useMemo(() => {
    return classFilteredStudents.filter((s) => {
      if (statusFilter === 'all') return true;
      const st: DailyStatus = attMap.get(s.id)?.status ?? missingDailyStatus;
      return st === statusFilter;
    });
  }, [classFilteredStudents, statusFilter, attMap, missingDailyStatus]);

  // Filtered & sorted period list
  const filteredPeriodRows = useMemo(() => {
    const base = allPeriodRows.filter((r) => {
      if (selectedClass !== 'Semua' && r.class_name !== selectedClass) return false;
      if (
        search.trim() &&
        !r.name.toLowerCase().includes(search.toLowerCase()) &&
        !r.nis.includes(search.trim())
      ) {
        return false;
      }
      return true;
    });

    return [...base].sort((a, b) => {
      if (sortBy === 'alpha') return b.alpha - a.alpha || a.name.localeCompare(b.name);
      if (sortBy === 'terlambat')
        return b.terlambat - a.terlambat || a.name.localeCompare(b.name);
      if (sortBy === 'lowest_pct')
        return Number(a.persen_hadir) - Number(b.persen_hadir) || b.alpha - a.alpha;
      return a.name.localeCompare(b.name);
    });
  }, [allPeriodRows, selectedClass, search, sortBy]);

  const periodTotals = useMemo(() => {
    return filteredPeriodRows.reduce(
      (acc, r) => ({
        hadir: acc.hadir + r.hadir,
        terlambat: acc.terlambat + r.terlambat,
        izin: acc.izin + r.izin,
        sakit: acc.sakit + r.sakit,
        alpha: acc.alpha + r.alpha,
      }),
      { hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpha: 0 }
    );
  }, [filteredPeriodRows]);

  const periodAvgPct =
    filteredPeriodRows.length === 0
      ? 0
      : Math.round(
          (filteredPeriodRows.reduce((s, r) => s + Number(r.persen_hadir), 0) /
            filteredPeriodRows.length) *
            10
        ) / 10;

  const effectiveDays = filteredPeriodRows[0]?.hari_efektif ?? 0;

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2600);
  }

  function shiftMonth(delta: number) {
    const dt = new Date(Date.UTC(periodYear, periodMonth0 + delta, 1));
    const bounds = getMonthBounds(dt.getUTCFullYear(), dt.getUTCMonth());
    setShowCustomRange(false);
    onChangePeriod(bounds.from, bounds.to);
  }

  function selectPresetMonth(monthsAgo: number) {
    const [ty, tm] = today.split('-').map(Number);
    const dt = new Date(Date.UTC(ty, tm - 1 - monthsAgo, 1));
    const bounds = getMonthBounds(dt.getUTCFullYear(), dt.getUTCMonth());
    setShowCustomRange(false);
    onChangePeriod(bounds.from, bounds.to);
  }

  function openCorrection(student: Student) {
    const existing = attMap.get(student.id);
    setEditingStudent(student);
    setEditStatus(existing?.status ?? 'izin');
    setEditNote(existing?.note ?? '');
  }

  function handleSaveCorrection() {
    if (!editingStudent) return;
    onCorrectAttendance(editingStudent.id, editStatus, editNote.trim(), selectedDate);
    setEditingStudent(null);
    showToast('Status kehadiran berhasil diperbarui.');
  }

  async function handleExportExcel() {
    if (mode === 'harian') {
      await exportDailyExcel({
        schoolName,
        dateLabel: formatIsoReadable(selectedDate),
        dateIso: selectedDate,
        isAlphaActive: isDailyAlphaActive,
        students: classFilteredStudents,
        attendanceMap: attMap,
        classSummaries: dailyClassSummaries,
      });
      showToast('Excel Rekap Harian (.xlsx) siap disimpan / dibagikan.');
    } else {
      const periodLabel = showCustomRange
        ? `${periodFrom} s/d ${periodTo}`
        : formatMonthLabel(periodYear, periodMonth0);
      await exportPeriodExcel({
        schoolName,
        periodLabel,
        fileSlug: `${periodFrom}_${periodTo}`,
        rows: filteredPeriodRows,
        classSummaries: periodClassSummaries,
      });
      showToast('Excel Bulanan Multi-Sheet (.xlsx) siap disimpan / dibagikan.');
    }
    setExportSheetOpen(false);
  }

  async function handleExportCsv() {
    const headers =
      mode === 'harian'
        ? ['NIS', 'Nama', 'Kelas', 'Status', 'Waktu Scan', 'Sumber', 'Catatan']
        : [
            'NIS',
            'Nama',
            'Kelas',
            'Hadir',
            'Terlambat',
            'Izin',
            'Sakit',
            'Alpha',
            'Hari Efektif',
            'Persen Hadir',
            'Status Pembinaan',
          ];

    const rows =
      mode === 'harian'
        ? classFilteredStudents.map((s) => {
            const rec = attMap.get(s.id);
            return [
              s.nis,
              `"${s.name}"`,
              s.class_name,
              rec?.status ?? missingDailyStatus,
              rec ? formatTimeWIB(rec.scanned_at) : '-',
              rec?.source ?? '-',
              `"${rec?.note ?? ''}"`,
            ].join(',');
          })
        : filteredPeriodRows.map((r) =>
            [
              r.nis,
              `"${r.name}"`,
              r.class_name,
              r.hadir,
              r.terlambat,
              r.izin,
              r.sakit,
              r.alpha,
              r.hari_efektif,
              `${r.persen_hadir}%`,
              `"${getStatusPembinaan(r.alpha, r.terlambat)}"`,
            ].join(',')
          );

    const csv = [headers.join(','), ...rows].join('\n');
    await exportTextFile({
      filename:
        mode === 'harian'
          ? `rekap-harian-${selectedDate}.csv`
          : `rekap-bulanan-${periodFrom}_${periodTo}.csv`,
      content: csv,
      mimeType: 'text/csv;charset=utf-8;',
      title: `Rekap CSV (${mode})`,
    });
    setExportSheetOpen(false);
    showToast('File CSV siap disimpan / dibagikan.');
  }

  async function handlePrintReport() {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      await generateRecapPdf({
        schoolName,
        mode,
        periodTitle: mode === 'harian' ? formatIsoReadable(selectedDate) : periodDisplayTitle,
        classFilter: selectedClass,
        printedDateLabel: formatIsoReadable(today),
        overallPercent: mode === 'harian' ? dailyPct : periodAvgPct,
        totals:
          mode === 'harian'
            ? {
                hadir: dailyCounts.hadir,
                terlambat: dailyCounts.terlambat,
                izin: dailyCounts.izin,
                sakit: dailyCounts.sakit,
                alphaOrBelum: dailyCounts.belum,
              }
            : {
                hadir: periodTotals.hadir,
                terlambat: periodTotals.terlambat,
                izin: periodTotals.izin,
                sakit: periodTotals.sakit,
                alphaOrBelum: periodTotals.alpha,
              },
        classSummaries: mode === 'harian' ? dailyClassSummaries : periodClassSummaries,
        dailyStudents: classFilteredStudents,
        attendanceMap: attMap,
        periodRows: filteredPeriodRows,
      });
      setExportSheetOpen(false);
      showToast('Laporan PDF + Grafik berhasil dibuat.');
    } catch {
      showToast('Gagal membuat PDF. Coba lagi.');
    } finally {
      setExportingPdf(false);
    }
  }

  const periodDisplayTitle = showCustomRange
    ? `${formatIsoReadable(periodFrom)} – ${formatIsoReadable(periodTo)}`
    : formatMonthLabel(periodYear, periodMonth0);

  return (
    <div className="min-h-full bg-[#F6F8FC] pb-8">
      {/* Screen UI (hidden when printing official report) */}
      <div className="no-print">
        {/* Header */}
        <div className="border-b border-slate-200/80 bg-white px-5 pt-5 pb-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-500">Analisis &amp; Laporan</p>
              <h1 className="font-display mt-0.5 text-xl font-extrabold text-slate-900">
                Rekap Kehadiran
              </h1>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onRefresh}
                aria-label="Segarkan data"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 active:scale-95"
              >
                <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setExportSheetOpen(true)}
                className="flex h-10 items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 text-xs font-bold text-white transition hover:bg-blue-800 active:scale-95"
              >
                <Download className="h-3.5 w-3.5" />
                Export
              </button>
            </div>
          </div>

          {/* Mode Toggle: Harian vs Bulanan */}
          <div className="mt-4 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setMode('harian')}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                mode === 'harian'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Rekap Harian
            </button>
            <button
              type="button"
              onClick={() => setMode('bulanan')}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                mode === 'bulanan'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Bulanan &amp; Grafik
            </button>
          </div>

          {/* Date / Month Navigator */}
          {mode === 'harian' ? (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5">
              <button
                type="button"
                onClick={() => onChangeDate(shiftIsoDate(selectedDate, -1))}
                aria-label="Hari sebelumnya"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-slate-700 shadow-2xs hover:bg-slate-100"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <label className="relative flex flex-1 cursor-pointer items-center justify-center gap-1.5 text-xs font-bold text-slate-800">
                <Calendar className="h-3.5 w-3.5 text-blue-700" />
                <span>{formatIsoReadable(selectedDate)}</span>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => e.target.value && onChangeDate(e.target.value)}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
              </label>
              <button
                type="button"
                disabled={selectedDate >= today}
                onClick={() => onChangeDate(shiftIsoDate(selectedDate, 1))}
                aria-label="Hari berikutnya"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-slate-700 shadow-2xs hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="mt-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Bulan sebelumnya"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-slate-700 shadow-2xs hover:bg-slate-100"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="text-center">
                  <p className="text-xs font-extrabold text-slate-900">
                    {periodDisplayTitle}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-500">
                    {effectiveDays} hari efektif tercatat
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="Bulan berikutnya"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-slate-700 shadow-2xs hover:bg-slate-100"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {/* Quick Month Presets */}
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => selectPresetMonth(0)}
                  className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                >
                  Bulan Ini
                </button>
                <button
                  type="button"
                  onClick={() => selectPresetMonth(1)}
                  className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                >
                  Bulan Lalu
                </button>
                <button
                  type="button"
                  onClick={() => selectPresetMonth(2)}
                  className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                >
                  2 Bulan Lalu
                </button>
                <button
                  type="button"
                  onClick={() => setShowCustomRange((v) => !v)}
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    showCustomRange
                      ? 'bg-blue-700 text-white'
                      : 'border border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  Rentang Custom
                </button>
              </div>

              {showCustomRange && (
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-blue-200 bg-blue-50/50 p-2.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase">
                      Dari Tanggal
                    </label>
                    <input
                      type="date"
                      value={periodFrom}
                      onChange={(e) =>
                        e.target.value && onChangePeriod(e.target.value, periodTo)
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase">
                      Sampai Tanggal
                    </label>
                    <input
                      type="date"
                      value={periodTo}
                      onChange={(e) =>
                        e.target.value && onChangePeriod(periodFrom, e.target.value)
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {toast && (
          <div className="animate-sheet-up mx-4 mt-3 flex items-center gap-2 rounded-xl bg-emerald-700 px-3.5 py-2.5 text-xs font-bold text-white">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {toast}
          </div>
        )}

        {/* Analytics Visual Section */}
        <div className="space-y-3 px-4 pt-4">
          {mode === 'harian' ? (
            <>
              <AttendanceDonut
                percent={dailyPct}
                subtitle="Hadir"
                segments={[
                  { label: 'Hadir', value: dailyCounts.hadir, color: '#059669', textClass: 'text-emerald-700' },
                  { label: 'Terlambat', value: dailyCounts.terlambat, color: '#D97706', textClass: 'text-amber-700' },
                  { label: 'Izin', value: dailyCounts.izin, color: '#0284C7', textClass: 'text-sky-700' },
                  { label: 'Sakit', value: dailyCounts.sakit, color: '#7C3AED', textClass: 'text-violet-700' },
                  {
                    label: missingDailyLabel,
                    value: dailyCounts.belum,
                    color: isDailyAlphaActive ? '#DC2626' : '#94A3B8',
                    textClass: isDailyAlphaActive ? 'text-red-700' : 'text-slate-600',
                  },
                ]}
              />
              <ClassComparisonChart
                classes={dailyClassSummaries}
                selectedClass={selectedClass}
                onSelectClass={setSelectedClass}
              />
            </>
          ) : (
            <>
              <AttendanceDonut
                percent={periodAvgPct}
                subtitle="Rata-rata"
                segments={[
                  { label: 'Hadir', value: periodTotals.hadir, color: '#059669', textClass: 'text-emerald-700' },
                  { label: 'Terlambat', value: periodTotals.terlambat, color: '#D97706', textClass: 'text-amber-700' },
                  { label: 'Izin', value: periodTotals.izin, color: '#0284C7', textClass: 'text-sky-700' },
                  { label: 'Sakit', value: periodTotals.sakit, color: '#7C3AED', textClass: 'text-violet-700' },
                  { label: 'Alpha', value: periodTotals.alpha, color: '#DC2626', textClass: 'text-red-700' },
                ]}
              />
              <TopAttentionChart rows={filteredPeriodRows} />
              <ClassComparisonChart
                classes={periodClassSummaries}
                selectedClass={selectedClass}
                onSelectClass={setSelectedClass}
              />
            </>
          )}
        </div>

        {/* Search, Class Filter, Status/Sort Controls */}
        <div className="px-4 pt-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama siswa atau NIS..."
              className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-4 pl-10 text-sm text-slate-900 outline-none focus:border-blue-600"
            />
          </div>

          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
            {classes.map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => setSelectedClass(cls)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  selectedClass === cls
                    ? 'bg-blue-700 text-white'
                    : 'border border-slate-200 bg-white text-slate-600'
                }`}
              >
                {cls}
              </button>
            ))}
          </div>

          {mode === 'harian' ? (
            <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-1">
              {(
                [
                  ['all', 'Semua Status'],
                  [missingDailyStatus, isDailyAlphaActive ? 'Alpha' : 'Belum Hadir'],
                  ['hadir', 'Hadir'],
                  ['terlambat', 'Terlambat'],
                  ['izin', 'Izin'],
                  ['sakit', 'Sakit'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setStatusFilter(k)}
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    statusFilter === k
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-200/70 text-slate-600'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          ) : (
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500">
                <ArrowDownUp className="h-3.5 w-3.5" /> Urutkan:
              </span>
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
                {(
                  [
                    ['alpha', 'Alpha Terbanyak'],
                    ['terlambat', 'Terlambat'],
                    ['lowest_pct', '% Terendah'],
                    ['name', 'Nama A-Z'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSortBy(key)}
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      sortBy === key
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-200/70 text-slate-600'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Student List */}
        <div className="mt-3 divide-y divide-slate-200/80 border-y border-slate-200/80 bg-white">
          {mode === 'harian' ? (
            dailyList.length === 0 ? (
              <div className="px-6 py-10 text-center text-xs text-slate-500">
                Tidak ada data siswa sesuai filter.
              </div>
            ) : (
              dailyList.map((st) => {
                const rec = attMap.get(st.id);
                const status: DailyStatus = rec?.status ?? missingDailyStatus;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => openCorrection(st)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition hover:bg-slate-50 active:bg-slate-100"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">{st.name}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        <span className="font-semibold text-slate-700">{st.class_name}</span> •{' '}
                        {rec ? `${formatTimeWIB(rec.scanned_at)} WIB` : 'Belum tercatat'}
                        {rec?.source === 'manual' ? ' • Koreksi' : ''}
                      </p>
                      {rec?.note && (
                        <p className="mt-1 truncate text-[11px] text-slate-500 italic">
                          “{rec.note}”
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <StatusBadge status={status} size="xs" />
                      <Edit3 className="h-3.5 w-3.5 text-slate-400" />
                    </div>
                  </button>
                );
              })
            )
          ) : filteredPeriodRows.length === 0 ? (
            <div className="px-6 py-10 text-center text-xs text-slate-500">
              Belum ada data siswa untuk periode ini.
            </div>
          ) : (
            filteredPeriodRows.map((stat) => {
              const pembinaan = getStatusPembinaan(stat.alpha, stat.terlambat);
              return (
                <div key={stat.student_id} className="px-5 py-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">{stat.name}</p>
                      <p className="text-xs text-slate-500">
                        {stat.class_name} • NIS {stat.nis}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold tabular-nums ${
                          Number(stat.persen_hadir) >= 90
                            ? 'bg-emerald-50 text-emerald-800'
                            : Number(stat.persen_hadir) >= 75
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {stat.persen_hadir}%
                      </span>
                      {pembinaan !== 'Baik' && (
                        <span
                          className={`text-[10px] font-bold ${
                            stat.alpha >= 3 ? 'text-red-600' : 'text-amber-600'
                          }`}
                        >
                          {pembinaan}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                    <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-800">
                      H: {stat.hadir}
                    </span>
                    <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-800">
                      T: {stat.terlambat}
                    </span>
                    <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-800">
                      I: {stat.izin}
                    </span>
                    <span className="rounded bg-violet-50 px-1.5 py-0.5 text-violet-800">
                      S: {stat.sakit}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 ${
                        stat.alpha > 0
                          ? 'bg-red-100 font-extrabold text-red-800'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      A: {stat.alpha}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {mode === 'harian' && (
          <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-500">
            <Calendar className="h-3.5 w-3.5" />
            Ketuk nama siswa untuk koreksi status ({formatIsoReadable(selectedDate)}).
          </p>
        )}
      </div>

      {/* Official Printable School Report (PDF + Charts) */}
      <div className="print-only hidden bg-white p-6 text-slate-900">
        <div className="flex items-center gap-4 border-b-2 border-slate-900 pb-4">
          <img src="/logo.png" alt="Logo" className="h-14 w-14 object-contain" />
          <div>
            <h1 className="font-display text-lg font-extrabold uppercase">{schoolName}</h1>
            <p className="text-sm font-bold">
              {mode === 'harian'
                ? `Laporan Rekap Kehadiran Harian — ${formatIsoReadable(selectedDate)}`
                : `Laporan Rekap Kehadiran Bulanan — ${periodDisplayTitle}`}
            </p>
            <p className="text-xs text-slate-600">
              Filter Kelas: {selectedClass} • Dicetak pada {formatIsoReadable(today)}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4">
          <AttendanceDonut
            percent={mode === 'harian' ? dailyPct : periodAvgPct}
            subtitle={mode === 'harian' ? 'Hadir' : 'Rata-rata'}
            segments={
              mode === 'harian'
                ? [
                    { label: 'Hadir', value: dailyCounts.hadir, color: '#059669', textClass: 'text-emerald-700' },
                    { label: 'Terlambat', value: dailyCounts.terlambat, color: '#D97706', textClass: 'text-amber-700' },
                    { label: 'Izin', value: dailyCounts.izin, color: '#0284C7', textClass: 'text-sky-700' },
                    { label: 'Sakit', value: dailyCounts.sakit, color: '#7C3AED', textClass: 'text-violet-700' },
                    {
                    label: missingDailyLabel,
                    value: dailyCounts.belum,
                    color: isDailyAlphaActive ? '#DC2626' : '#94A3B8',
                    textClass: isDailyAlphaActive ? 'text-red-700' : 'text-slate-600',
                  },
                  ]
                : [
                    { label: 'Hadir', value: periodTotals.hadir, color: '#059669', textClass: 'text-emerald-700' },
                    { label: 'Terlambat', value: periodTotals.terlambat, color: '#D97706', textClass: 'text-amber-700' },
                    { label: 'Izin', value: periodTotals.izin, color: '#0284C7', textClass: 'text-sky-700' },
                    { label: 'Sakit', value: periodTotals.sakit, color: '#7C3AED', textClass: 'text-violet-700' },
                    { label: 'Alpha', value: periodTotals.alpha, color: '#DC2626', textClass: 'text-red-700' },
                  ]
            }
          />
          {mode === 'bulanan' ? (
            <TopAttentionChart rows={filteredPeriodRows} />
          ) : (
            <ClassComparisonChart
              classes={dailyClassSummaries}
              selectedClass="Semua"
              onSelectClass={() => {}}
            />
          )}
        </div>

        <table className="mt-5 w-full border-collapse text-xs">
          <thead>
            <tr className="border-y border-slate-400 bg-slate-100 text-left">
              <th className="p-2">No</th>
              <th className="p-2">NIS</th>
              <th className="p-2">Nama Siswa</th>
              <th className="p-2">Kelas</th>
              {mode === 'harian' ? (
                <>
                  <th className="p-2">Status</th>
                  <th className="p-2">Jam Scan</th>
                  <th className="p-2">Catatan</th>
                </>
              ) : (
                <>
                  <th className="p-2 text-center">H</th>
                  <th className="p-2 text-center">T</th>
                  <th className="p-2 text-center">I</th>
                  <th className="p-2 text-center">S</th>
                  <th className="p-2 text-center">A</th>
                  <th className="p-2 text-right">%</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {mode === 'harian'
              ? classFilteredStudents.map((s, idx) => {
                  const rec = attMap.get(s.id);
                  return (
                    <tr key={s.id} className="border-b border-slate-200">
                      <td className="p-2">{idx + 1}</td>
                      <td className="p-2">{s.nis}</td>
                      <td className="p-2 font-semibold">{s.name}</td>
                      <td className="p-2">{s.class_name}</td>
                      <td className="p-2 uppercase">{rec?.status ?? 'BELUM'}</td>
                      <td className="p-2">{rec ? formatTimeWIB(rec.scanned_at) : '-'}</td>
                      <td className="p-2">{rec?.note ?? ''}</td>
                    </tr>
                  );
                })
              : filteredPeriodRows.map((r, idx) => (
                  <tr key={r.student_id} className="border-b border-slate-200">
                    <td className="p-2">{idx + 1}</td>
                    <td className="p-2">{r.nis}</td>
                    <td className="p-2 font-semibold">{r.name}</td>
                    <td className="p-2">{r.class_name}</td>
                    <td className="p-2 text-center">{r.hadir}</td>
                    <td className="p-2 text-center">{r.terlambat}</td>
                    <td className="p-2 text-center">{r.izin}</td>
                    <td className="p-2 text-center">{r.sakit}</td>
                    <td className="p-2 text-center font-bold text-red-700">{r.alpha}</td>
                    <td className="p-2 text-right font-bold">{r.persen_hadir}%</td>
                  </tr>
                ))}
          </tbody>
        </table>

        <div className="mt-10 flex justify-end text-xs">
          <div className="w-56 text-center">
            <p>Mengetahui,</p>
            <p className="font-bold">Kepala Sekolah / Pengasuh</p>
            <div className="h-16" />
            <p className="border-t border-slate-700 pt-1 font-semibold">
              ( ________________________ )
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Sheet: Pilihan Export Laporan Sekolah */}
      <BottomSheet
        open={exportSheetOpen}
        onClose={() => setExportSheetOpen(false)}
        title="Export Laporan Kehadiran"
        subtitle={
          mode === 'harian'
            ? `Harian • ${formatIsoReadable(selectedDate)}`
            : `Periode • ${periodDisplayTitle}`
        }
      >
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleExportExcel}
            className="flex w-full items-center gap-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-left transition hover:bg-emerald-100/70"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-slate-900">
                Excel Multi-Sheet (.xlsx)
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                3 sheet terstruktur: Ringkasan &amp; Top Alpha, Rekap Per Siswa, dan Rekap Per Kelas.
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={exportingPdf}
            onClick={() => void handlePrintReport()}
            className="flex w-full items-center gap-3.5 rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-left transition hover:bg-blue-100/70 disabled:opacity-60"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white">
              {exportingPdf ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Printer className="h-5 w-5" />
              )}
            </div>
            <div>
              <p className="text-sm font-extrabold text-slate-900">
                {exportingPdf ? 'Membuat Laporan PDF...' : 'Laporan PDF Resmi + Grafik'}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Berkop logo lembaga, grafik kelas &amp; top alpha, tabel lengkap, dan kolom tanda tangan.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="flex w-full items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:bg-slate-50"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">CSV Ringan (.csv)</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Data mentah ringan untuk diolah di aplikasi lain.
              </p>
            </div>
          </button>
        </div>
      </BottomSheet>

      {/* Bottom Sheet: Koreksi Manual */}
      <BottomSheet
        open={Boolean(editingStudent)}
        onClose={() => setEditingStudent(null)}
        title="Koreksi Absensi Manual"
        subtitle={
          editingStudent
            ? `${editingStudent.name} • ${editingStudent.class_name} (${formatIsoReadable(selectedDate)})`
            : ''
        }
      >
        <div className="space-y-4">
          <div>
            <p className="mb-2 text-xs font-bold text-slate-600 uppercase">Pilih Status</p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['hadir', 'Hadir', 'border-emerald-600 bg-emerald-50 text-emerald-800'],
                  ['terlambat', 'Terlambat', 'border-amber-500 bg-amber-50 text-amber-800'],
                  ['izin', 'Izin', 'border-sky-600 bg-sky-50 text-sky-800'],
                  ['sakit', 'Sakit', 'border-violet-600 bg-violet-50 text-violet-800'],
                ] as const
              ).map(([val, label, activeCls]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setEditStatus(val)}
                  className={`h-11 rounded-xl border-2 text-sm font-bold transition ${
                    editStatus === val
                      ? activeCls
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600 uppercase">
              Catatan Koreksi
            </label>
            <textarea
              rows={3}
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              placeholder="Contoh: Surat sakit dokter, atau izin acara keluarga"
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 outline-none focus:border-blue-600"
            />
          </div>

          <button
            type="button"
            onClick={handleSaveCorrection}
            className="flex h-12 w-full items-center justify-center rounded-xl bg-blue-700 text-sm font-bold text-white transition hover:bg-blue-800"
          >
            Simpan Perubahan Status
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
