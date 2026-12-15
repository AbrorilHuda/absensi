import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  UserPlus,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { formatTimeWIB } from '../utils/time';
import type { UnregisteredReport } from '../types';

interface ReportsScreenProps {
  reports: UnregisteredReport[];
  onResolveReport: (
    reportId: string,
    payload: {
      createStudent: boolean;
      nis: string;
      name: string;
      class_name: string;
      createAttendance: boolean;
      attendanceStatus: 'hadir' | 'terlambat';
    }
  ) => void;
}

export function ReportsScreen({ reports, onResolveReport }: ReportsScreenProps) {
  const [tab, setTab] = useState<'open' | 'done'>('open');
  const [activeReport, setActiveReport] = useState<UnregisteredReport | null>(null);

  const [createStudent, setCreateStudent] = useState(true);
  const [nis, setNis] = useState('');
  const [name, setName] = useState('');
  const [className, setClassName] = useState('X IPA 2');
  const [createAttendance, setCreateAttendance] = useState(true);
  const [attStatus, setAttStatus] = useState<'hadir' | 'terlambat'>('hadir');
  const [toast, setToast] = useState('');

  const openReports = reports.filter((r) => !r.resolved);
  const doneReports = reports.filter((r) => r.resolved);
  const list = tab === 'open' ? openReports : doneReports;

  function openResolveFlow(rep: UnregisteredReport) {
    setActiveReport(rep);
    setCreateStudent(true);
    setCreateAttendance(true);
    setAttStatus('hadir');
    setNis('2026099');
    setName(rep.note.split('—')[0].split('(')[0].trim().slice(0, 28));
    setClassName(rep.note.includes('XI IPS 1') ? 'XI IPS 1' : 'X IPA 2');
  }

  function handleConfirmResolve() {
    if (!activeReport) return;
    onResolveReport(activeReport.id, {
      createStudent,
      nis: nis.trim() || '2026099',
      name: name.trim() || 'Siswa Baru',
      class_name: className.trim() || 'X IPA 1',
      createAttendance,
      attendanceStatus: attStatus,
    });
    setActiveReport(null);
    setToast('Laporan ditandai selesai & data absensi diperbarui.');
    window.setTimeout(() => setToast(''), 2600);
  }

  return (
    <div className="min-h-full bg-[#F5F7FB] pb-6">
      <div className="border-b border-slate-200/80 bg-white px-5 pt-5 pb-4">
        <p className="text-xs font-semibold text-slate-500">Tindak Lanjut Pengawas</p>
        <h1 className="font-display mt-0.5 text-xl font-extrabold text-slate-900">
          Siswa Tak Terdata
        </h1>

        <div className="mt-4 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab('open')}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              tab === 'open' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Belum Selesai ({openReports.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('done')}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              tab === 'done' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Selesai ({doneReports.length})
          </button>
        </div>
      </div>

      {toast && (
        <div className="animate-sheet-up mx-4 mt-3 flex items-center gap-2 rounded-xl bg-emerald-700 px-3.5 py-2.5 text-xs font-bold text-white">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      <div className="space-y-3 px-4 pt-4">
        {list.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center">
            <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-500" />
            <p className="mt-2 text-sm font-bold text-slate-800">
              {tab === 'open' ? 'Semua laporan sudah beres!' : 'Belum ada riwayat selesai'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Laporan dari pengawas saat QR tidak dikenal akan muncul di sini.
            </p>
          </div>
        ) : (
          list.map((rep) => (
            <div
              key={rep.id}
              className="rounded-2xl border border-slate-200 bg-white p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                  {rep.raw_value}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 tabular-nums">
                  <Clock className="h-3 w-3" />
                  {formatTimeWIB(rep.scanned_at)} WIB
                </span>
              </div>

              <p className="mt-2.5 text-sm leading-relaxed font-semibold text-slate-900">
                {rep.note}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                Dilaporkan oleh <span className="font-semibold text-slate-700">{rep.scanned_by_name}</span>
              </p>

              {!rep.resolved ? (
                <button
                  type="button"
                  onClick={() => openResolveFlow(rep)}
                  className="mt-3.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 text-xs font-bold text-white transition hover:bg-blue-800 active:scale-[0.98]"
                >
                  <UserPlus className="h-4 w-4" />
                  Tindak Lanjuti &amp; Selesaikan
                </button>
              ) : (
                <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Diselesaikan Admin
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Bottom Sheet: Aksi Cepat Tindak Lanjut */}
      <BottomSheet
        open={Boolean(activeReport)}
        onClose={() => setActiveReport(null)}
        title="Tindak Lanjut Laporan"
        subtitle="Tambahkan siswa, catat absen hari ini, lalu tandai selesai."
      >
        {activeReport && (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p className="leading-relaxed">{activeReport.note}</p>
            </div>

            <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3">
              <input
                type="checkbox"
                checked={createStudent}
                onChange={(e) => setCreateStudent(e.target.checked)}
                className="h-4 w-4 accent-blue-700"
              />
              <span className="text-xs font-bold text-slate-800">
                Tambahkan sebagai siswa baru
              </span>
            </label>

            {createStudent && (
              <div className="space-y-2.5 rounded-xl bg-slate-50 p-3.5 ring-1 ring-slate-200/80">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama Lengkap"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold outline-none focus:border-blue-600"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={nis}
                    onChange={(e) => setNis(e.target.value)}
                    placeholder="NIS"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold outline-none focus:border-blue-600"
                  />
                  <input
                    type="text"
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    placeholder="Kelas"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold outline-none focus:border-blue-600"
                  />
                </div>
              </div>
            )}

            <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3">
              <input
                type="checkbox"
                checked={createAttendance}
                onChange={(e) => setCreateAttendance(e.target.checked)}
                className="h-4 w-4 accent-blue-700"
              />
              <span className="text-xs font-bold text-slate-800">
                Catat absensi hari ini otomatis
              </span>
            </label>

            {createAttendance && (
              <div className="grid grid-cols-2 gap-2">
                {(['hadir', 'terlambat'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setAttStatus(s)}
                    className={`h-10 rounded-xl border-2 text-xs font-bold capitalize ${
                      attStatus === s
                        ? 'border-blue-700 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={handleConfirmResolve}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-blue-700 text-sm font-bold text-white hover:bg-blue-800"
            >
              Simpan &amp; Tandai Selesai
            </button>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
