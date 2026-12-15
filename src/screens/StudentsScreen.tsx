import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Scissors,
  Search,
  Upload,
  UserCheck,
  UserX,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { QrIdCard } from '../components/QrIdCard';
import { exportBase64File, exportBinaryFile } from '../utils/nativeExport';
import { generateQrCardsPdf } from '../utils/pdfGenerator';
import type { Student } from '../types';

interface StudentsScreenProps {
  schoolName: string;
  students: Student[];
  onAddStudent: (data: { nis: string; name: string; class_name: string }) => void;
  onToggleActive: (id: string) => void;
  onRegenerateQr: (id: string) => void;
  onImportBatch: (rows: { nis: string; name: string; class_name: string }[]) => void;
}

interface ParsedImportRow {
  nis: string;
  name: string;
  class_name: string;
  mode: 'baru' | 'update' | 'error';
  errorMsg?: string;
}

const TEMPLATE_HEADERS = [{ nis: '', name: '', class_name: '' }];

const AVATAR_TONES = [
  'bg-blue-100 text-blue-800',
  'bg-emerald-100 text-emerald-800',
  'bg-indigo-100 text-indigo-800',
  'bg-amber-100 text-amber-800',
  'bg-violet-100 text-violet-800',
  'bg-sky-100 text-sky-800',
];

function getClassTone(cls: string): string {
  const hash = cls.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

export function StudentsScreen({
  schoolName,
  students,
  onAddStudent,
  onToggleActive,
  onRegenerateQr,
  onImportBatch,
}: StudentsScreenProps) {
  const [search, setSearch] = useState('');
  const [selectedClass, setSelectedClass] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState<'active' | 'all' | 'inactive'>('active');
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);

  // Print A4 Configuration
  const [printClass, setPrintClass] = useState('Semua');
  const [printLayout, setPrintLayout] = useState<'print-3x3' | 'print-2x4'>('print-3x3');
  const [showCutGuide, setShowCutGuide] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);

  // Add student form state
  const [nis, setNis] = useState('');
  const [name, setName] = useState('');
  const [className, setClassName] = useState('');

  // Excel import state
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const qrCardWrapRef = useRef<HTMLDivElement | null>(null);
  const [importRows, setImportRows] = useState<ParsedImportRow[] | null>(null);
  const [toast, setToast] = useState('');

  const activeCount = useMemo(() => students.filter((s) => s.is_active).length, [students]);
  const inactiveCount = students.length - activeCount;

  const classes = useMemo(
    () => ['Semua', ...Array.from(new Set(students.map((s) => s.class_name))).sort()],
    [students]
  );

  const filtered = useMemo(() => {
    return students.filter((s) => {
      if (statusFilter === 'active' && !s.is_active) return false;
      if (statusFilter === 'inactive' && s.is_active) return false;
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
  }, [students, statusFilter, selectedClass, search]);

  const printList = useMemo(() => {
    return students.filter((s) => {
      if (!s.is_active) return false;
      if (printClass !== 'Semua' && s.class_name !== printClass) return false;
      return true;
    });
  }, [students, printClass]);

  const cardsPerPage = printLayout === 'print-3x3' ? 9 : 8;
  const estimatedPages = Math.max(1, Math.ceil(printList.length / cardsPerPage));

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2600);
  }

  function classifyImportRows(
    raw: { nis: string; name: string; class_name: string }[]
  ): ParsedImportRow[] {
    const existingNis = new Set(students.map((s) => s.nis));
    return raw.map((r) => {
      const n = String(r.nis ?? '').trim();
      const nm = String(r.name ?? '').trim();
      const cl = String(r.class_name ?? '').trim();
      if (!n || !nm || !cl) {
        return {
          nis: n || '-',
          name: nm || '(Nama kosong)',
          class_name: cl || '-',
          mode: 'error',
          errorMsg: 'Kolom nis, name, dan class_name wajib diisi',
        };
      }
      return {
        nis: n,
        name: nm,
        class_name: cl,
        mode: existingNis.has(n) ? 'update' : 'baru',
      };
    });
  }

  async function handleExcelFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, {
        defval: '',
      });

      const normalized = json.map((row) => {
        const lower: Record<string, string> = {};
        Object.entries(row).forEach(([k, v]) => {
          lower[k.trim().toLowerCase()] = String(v ?? '').trim();
        });
        return {
          nis: lower.nis ?? '',
          name: lower.name ?? lower.nama ?? '',
          class_name: lower.class_name ?? lower.kelas ?? '',
        };
      });

      setImportRows(classifyImportRows(normalized));
    } catch {
      showToast('Gagal membaca file Excel/CSV. Pastikan format valid.');
    }
  }

  async function handleDownloadTemplate() {
    const ws = XLSX.utils.json_to_sheet(TEMPLATE_HEADERS);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Siswa');
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
    await exportBinaryFile({
      filename: 'template-import-siswa.xlsx',
      data: out,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      title: 'Template Import Siswa',
    });
  }

  function handleCreateStudent() {
    if (!nis.trim() || !name.trim() || !className.trim()) return;
    onAddStudent({ nis: nis.trim(), name: name.trim(), class_name: className.trim() });
    setNis('');
    setName('');
    setAddOpen(false);
    showToast('Siswa baru ditambahkan & QR token dibuat.');
  }

  function handleConfirmImport() {
    if (!importRows) return;
    const valid = importRows.filter((r) => r.mode !== 'error');
    if (valid.length === 0) return;
    onImportBatch(
      valid.map(({ nis: n, name: nm, class_name: cl }) => ({
        nis: n,
        name: nm,
        class_name: cl,
      }))
    );
    setImportRows(null);
    setImportOpen(false);
    showToast(`${valid.length} data siswa berhasil diimport.`);
  }

  async function handleDownloadQrPng(student: Student) {
    const canvas = qrCardWrapRef.current?.querySelector('canvas');
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const base64 = dataUrl.split(',')[1] ?? '';
    await exportBase64File({
      filename: `QR-${student.nis}-${student.name.replace(/\s+/g, '_')}.png`,
      base64,
      mimeType: 'image/png',
      title: `QR ${student.name}`,
    });
    showToast('Gambar QR (.png) siap disimpan / dibagikan.');
  }

  async function handlePrintA4() {
    if (printList.length === 0 || exportingPdf) return;
    setExportingPdf(true);
    try {
      await generateQrCardsPdf({
        schoolName,
        students: printList,
        layout: printLayout,
        showCutGuide,
        classLabel: printClass,
      });
      setPrintOpen(false);
      showToast(`PDF A4 (${printList.length} kartu) berhasil dibuat.`);
    } catch {
      showToast('Gagal membuat file PDF. Coba lagi.');
    } finally {
      setExportingPdf(false);
    }
  }

  const liveSelected = selectedStudent
    ? students.find((s) => s.id === selectedStudent.id) ?? null
    : null;

  const validImportCount = importRows?.filter((r) => r.mode !== 'error').length ?? 0;
  const newImportCount = importRows?.filter((r) => r.mode === 'baru').length ?? 0;
  const updImportCount = importRows?.filter((r) => r.mode === 'update').length ?? 0;
  const errImportCount = importRows?.filter((r) => r.mode === 'error').length ?? 0;

  return (
    <div className="min-h-full bg-[#F6F8FC] pb-8">
      {/* Screen UI (hidden during A4 Print) */}
      <div className="no-print">
        {/* Header */}
        <div className="border-b border-slate-200/80 bg-white px-5 pt-5 pb-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-500">Manajemen Master Data</p>
              <h1 className="font-display mt-0.5 text-xl font-extrabold text-slate-900">
                Siswa &amp; Kartu QR
              </h1>
            </div>
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="flex h-10 items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 text-xs font-bold text-white transition hover:bg-blue-800 active:scale-95"
            >
              <Plus className="h-4 w-4" />
              Siswa
            </button>
          </div>

          {/* Compact Stats Strip */}
          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-blue-50/80 px-3 py-2 ring-1 ring-blue-100">
              <p className="text-[10px] font-bold text-blue-700 uppercase">Aktif</p>
              <p className="font-display text-lg font-extrabold text-blue-950 tabular-nums">
                {activeCount}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200/80">
              <p className="text-[10px] font-bold text-slate-500 uppercase">Kelas</p>
              <p className="font-display text-lg font-extrabold text-slate-900 tabular-nums">
                {Math.max(0, classes.length - 1)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200/80">
              <p className="text-[10px] font-bold text-slate-500 uppercase">Nonaktif</p>
              <p className="font-display text-lg font-extrabold text-slate-600 tabular-nums">
                {inactiveCount}
              </p>
            </div>
          </div>

          {/* Action Cards: Import Excel & Cetak A4 */}
          <div className="mt-3.5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3 text-left transition hover:bg-emerald-100/80 active:scale-[0.98]"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <FileSpreadsheet className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-emerald-950">Import Excel</p>
                <p className="truncate text-[10px] font-medium text-emerald-700">
                  Upload .xlsx / .csv
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              className="flex items-center gap-2.5 rounded-2xl border border-blue-200 bg-blue-50/80 p-3 text-left transition hover:bg-blue-100/80 active:scale-[0.98]"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white">
                <Printer className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-blue-950">Cetak Kartu A4</p>
                <p className="truncate text-[10px] font-medium text-blue-700">
                  Siap gunting PDF
                </p>
              </div>
            </button>
          </div>
        </div>

        {toast && (
          <div className="animate-sheet-up mx-4 mt-3 flex items-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-white">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            {toast}
          </div>
        )}

        {/* Search & Filters */}
        <div className="px-4 pt-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama siswa atau NIS..."
              className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-4 pl-10 text-sm outline-none focus:border-blue-600"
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

          {inactiveCount > 0 && (
            <div className="mt-2 flex gap-1.5">
              {(
                [
                  ['active', `Aktif (${activeCount})`],
                  ['all', `Semua (${students.length})`],
                  ['inactive', `Nonaktif (${inactiveCount})`],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setStatusFilter(k)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    statusFilter === k
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-200/70 text-slate-600'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Student List */}
        <div className="mt-3 divide-y divide-slate-200/80 border-y border-slate-200/80 bg-white">
          {filtered.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <QrCode className="mx-auto h-9 w-9 text-slate-300" />
              <p className="mt-2 text-sm font-bold text-slate-700">Belum ada data siswa</p>
              <p className="mt-1 text-xs text-slate-500">
                Tambahkan siswa satu per satu atau gunakan tombol Import Excel di atas.
              </p>
            </div>
          ) : (
            filtered.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setSelectedStudent(st)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-50 active:bg-slate-100"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-xs font-extrabold ${
                      st.is_active ? getClassTone(st.class_name) : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {getInitials(st.name)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p
                        className={`truncate text-sm font-bold ${
                          st.is_active ? 'text-slate-900' : 'text-slate-400 line-through'
                        }`}
                      >
                        {st.name}
                      </p>
                      {!st.is_active && (
                        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
                          Nonaktif
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      <span className="font-semibold text-slate-700">{st.class_name}</span> • NIS{' '}
                      <span className="tabular-nums">{st.nis}</span>
                    </p>
                  </div>
                </div>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                  <QrCode className="h-4 w-4" />
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Dedicated A4 Print Sheet (Ready to Cut with Scissors!) */}
      <div className="print-only hidden bg-white text-slate-900">
        <div
          className={`grid ${
            printLayout === 'print-3x3'
              ? 'grid-cols-3 gap-[3.5mm]'
              : 'grid-cols-2 gap-[4mm]'
          }`}
        >
          {printList.map((st) => (
            <QrIdCard
              key={st.id}
              schoolName={schoolName}
              student={st}
              size={printLayout}
              showCutGuide={showCutGuide}
            />
          ))}
        </div>
      </div>

      {/* Sheet: Detail Siswa + Official ID Card Preview */}
      <BottomSheet
        open={Boolean(liveSelected)}
        onClose={() => setSelectedStudent(null)}
        title="Kartu QR Siswa"
        subtitle={
          liveSelected ? `${liveSelected.class_name} • NIS ${liveSelected.nis}` : ''
        }
      >
        {liveSelected && (
          <div className="space-y-4">
            <div ref={qrCardWrapRef} className="mx-auto max-w-[260px]">
              <QrIdCard schoolName={schoolName} student={liveSelected} size="standard" />
            </div>

            <button
              type="button"
              onClick={() => handleDownloadQrPng(liveSelected)}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 text-xs font-bold text-white transition hover:bg-blue-800"
            >
              <Download className="h-4 w-4" />
              Unduh Gambar QR (.png)
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onRegenerateQr(liveSelected.id);
                  showToast('QR token baru berhasil dibuat (kartu lama tidak berlaku).');
                }}
                className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 text-xs font-bold text-amber-800 transition hover:bg-amber-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Ganti QR (Hilang)
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleActive(liveSelected.id);
                  showToast(
                    liveSelected.is_active
                      ? 'Siswa dinonaktifkan (riwayat tetap utuh).'
                      : 'Siswa diaktifkan kembali.'
                  );
                }}
                className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              >
                {liveSelected.is_active ? (
                  <>
                    <UserX className="h-3.5 w-3.5 text-red-600" /> Nonaktifkan
                  </>
                ) : (
                  <>
                    <UserCheck className="h-3.5 w-3.5 text-emerald-600" /> Aktifkan
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Sheet: Tambah Siswa */}
      <BottomSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Tambah Siswa Baru"
        subtitle="Token QR acak akan dibuat otomatis."
      >
        <div className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600 uppercase">NIS</label>
            <input
              type="text"
              value={nis}
              onChange={(e) => setNis(e.target.value)}
              placeholder="Contoh: 2026045"
              className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600 uppercase">
              Nama Lengkap
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama sesuai daftar hadir"
              className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600 uppercase">Kelas</label>
            <input
              type="text"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder="Contoh: X IPA 1"
              className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-blue-600"
            />
          </div>
          <button
            type="button"
            disabled={!nis.trim() || !name.trim() || !className.trim()}
            onClick={handleCreateStudent}
            className="mt-1 flex h-12 w-full items-center justify-center rounded-xl bg-blue-700 text-sm font-bold text-white disabled:bg-slate-300"
          >
            Simpan Siswa
          </button>
        </div>
      </BottomSheet>

      {/* Sheet: Real Import Excel/CSV */}
      <BottomSheet
        open={importOpen}
        onClose={() => {
          setImportOpen(false);
          setImportRows(null);
        }}
        title="Import Siswa dari Excel/CSV"
        subtitle="Kolom wajib: nis, name, class_name (upsert aman diulang)."
      >
        <div className="space-y-4">
          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleExcelFileChange}
            className="hidden"
          />

          {!importRows ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center">
              <FileSpreadsheet className="mx-auto h-9 w-9 text-emerald-600" />
              <p className="mt-2 text-sm font-bold text-slate-800">
                Upload file .xlsx atau .csv
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Baris akan divalidasi dan dipratinjau sebelum disimpan ke Supabase.
              </p>

              <div className="mt-4 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => excelInputRef.current?.click()}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-xs font-bold text-white hover:bg-emerald-800"
                >
                  <Upload className="h-4 w-4" />
                  Pilih File Excel / CSV
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh Template Excel (.xlsx)
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 ring-1 ring-emerald-200">
                Pratinjau: <strong>{newImportCount} baru</strong>,{' '}
                <strong>{updImportCount} pembaruan</strong>,{' '}
                <strong>{errImportCount} error</strong>.
              </div>
              <div className="max-h-60 divide-y divide-slate-200 overflow-y-auto rounded-xl border border-slate-200 text-xs">
                {importRows.map((r, i) => (
                  <div
                    key={`${r.nis}-${i}`}
                    className="flex items-center justify-between bg-white px-3.5 py-2.5"
                  >
                    <div>
                      <p className="font-bold text-slate-900">{r.name}</p>
                      <p className="text-slate-500">
                        {r.class_name} • NIS {r.nis}
                      </p>
                      {r.errorMsg && <p className="text-[11px] text-red-600">{r.errorMsg}</p>}
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        r.mode === 'baru'
                          ? 'bg-emerald-50 text-emerald-700'
                          : r.mode === 'update'
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {r.mode}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setImportRows(null)}
                  className="flex h-12 items-center justify-center rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700"
                >
                  Ulangi
                </button>
                <button
                  type="button"
                  disabled={validImportCount === 0}
                  onClick={handleConfirmImport}
                  className="flex h-12 flex-1 items-center justify-center rounded-xl bg-blue-700 text-sm font-bold text-white disabled:bg-slate-300"
                >
                  Import {validImportCount} Data Siswa
                </button>
              </div>
            </>
          )}
        </div>
      </BottomSheet>

      {/* Sheet: Cetak Kartu QR A4 Siap Gunting */}
      <BottomSheet
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title="Cetak Kartu QR — Kertas A4"
        subtitle="Layout presisi siap cetak PDF dan langsung digunting."
      >
        <div className="space-y-4">
          {/* Class Selector */}
          <div>
            <p className="mb-1.5 text-[11px] font-bold text-slate-600 uppercase">Pilih Kelas</p>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
              {classes.map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setPrintClass(cls)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${
                    printClass === cls
                      ? 'bg-blue-700 text-white'
                      : 'border border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  {cls}
                </button>
              ))}
            </div>
          </div>

          {/* Layout Choice: 9/A4 Vertical vs 8/A4 Horizontal */}
          <div>
            <p className="mb-1.5 text-[11px] font-bold text-slate-600 uppercase">
              Tata Letak Kertas A4
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPrintLayout('print-3x3')}
                className={`rounded-xl border-2 p-2.5 text-left transition ${
                  printLayout === 'print-3x3'
                    ? 'border-blue-700 bg-blue-50 text-blue-950'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <p className="text-xs font-extrabold">9 Kartu / A4 (3×3)</p>
                <p className="mt-0.5 text-[10px] opacity-80">Vertikal standar ID Card</p>
              </button>
              <button
                type="button"
                onClick={() => setPrintLayout('print-2x4')}
                className={`rounded-xl border-2 p-2.5 text-left transition ${
                  printLayout === 'print-2x4'
                    ? 'border-blue-700 bg-blue-50 text-blue-950'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <p className="text-xs font-extrabold">8 Kartu / A4 (2×4)</p>
                <p className="mt-0.5 text-[10px] opacity-80">Horizontal lebih besar</p>
              </button>
            </div>
          </div>

          {/* Cut Guides Toggle */}
          <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <span className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <Scissors className="h-4 w-4 text-blue-700" />
              Tampilkan garis putus-putus gunting
            </span>
            <input
              type="checkbox"
              checked={showCutGuide}
              onChange={(e) => setShowCutGuide(e.target.checked)}
              className="h-4 w-4 accent-blue-700"
            />
          </label>

          {/* Mini A4 Preview */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span>Pratinjau Kartu ({printList.length} siswa)</span>
              <span>Estimasi {estimatedPages} lembar A4</span>
            </div>
            {printList.length === 0 ? (
              <p className="rounded-xl bg-slate-50 py-6 text-center text-xs text-slate-500">
                Tidak ada siswa aktif untuk dicetak.
              </p>
            ) : (
              <div className="grid max-h-60 grid-cols-2 gap-2 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-100 p-2.5">
                {printList.slice(0, 6).map((st) => (
                  <QrIdCard
                    key={st.id}
                    schoolName={schoolName}
                    student={st}
                    size="compact"
                    showCutGuide={showCutGuide}
                  />
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={printList.length === 0 || exportingPdf}
            onClick={() => void handlePrintA4()}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 text-sm font-bold text-white hover:bg-blue-800 disabled:bg-slate-300"
          >
            {exportingPdf ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Printer className="h-4 w-4" />
            )}
            {exportingPdf
              ? 'Membuat PDF A4...'
              : `Buat / Bagikan PDF A4 (${printList.length} Kartu)`}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
