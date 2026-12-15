import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import QrScanner from 'qr-scanner';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Flashlight,
  FlashlightOff,
  HeartPulse,
  ImageUp,
  RefreshCw,
  SwitchCamera,
  UserX,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { RecordLeaveSheet } from '../components/RecordLeaveSheet';
import { playScanBeep } from '../utils/sound';
import type { AttendanceRecord, ScanFeedback, SchoolSettings, Student } from '../types';

interface ScanScreenProps {
  settings: SchoolSettings;
  students: Student[];
  todayAttendance: AttendanceRecord[];
  isOnline: boolean;
  pendingCount: number;
  todayScanCount: number;
  isSyncing: boolean;
  onSyncNow: () => void;
  onScanToken: (rawValue: string) => ScanFeedback;
  onRecordLeave: (studentId: string, status: 'sakit' | 'izin', note: string) => void;
  onSubmitReport: (rawValue: string, note: string) => void;
}

export function ScanScreen({
  settings,
  students,
  todayAttendance,
  isOnline,
  pendingCount,
  todayScanCount,
  isSyncing,
  onSyncNow,
  onScanToken,
  onRecordLeave,
  onSubmitReport,
}: ScanScreenProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scannerRef = useRef<QrScanner | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastScanRef = useRef<{ value: string; at: number }>({ value: '', at: 0 });
  const onScanTokenRef = useRef(onScanToken);

  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZone: 'Asia/Jakarta',
    })
  );
  const [cameraStatus, setCameraStatus] = useState<'starting' | 'active' | 'unavailable'>('starting');
  const [cameraError, setCameraError] = useState('');
  const [hasFlash, setHasFlash] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [retryTick, setRetryTick] = useState(0);

  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);
  const [leaveSheetOpen, setLeaveSheetOpen] = useState(false);
  const [reportSheetOpen, setReportSheetOpen] = useState(false);
  const [reportRaw, setReportRaw] = useState('');
  const [reportNote, setReportNote] = useState('');
  const [statusToast, setStatusToast] = useState('');

  useEffect(() => {
    onScanTokenRef.current = onScanToken;
  }, [onScanToken]);

  function presentFeedback(result: ScanFeedback) {
    setFeedback(result);
    if (result.kind === 'success') {
      playScanBeep(result.status);
      navigator.vibrate?.(40);
    } else if (result.kind === 'duplicate') {
      playScanBeep('duplicate');
      navigator.vibrate?.([30, 40, 30]);
    } else {
      playScanBeep('unknown');
      navigator.vibrate?.([80, 50, 80]);
    }
  }

  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(
        new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
          timeZone: 'Asia/Jakarta',
        })
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    let cancelled = false;
    const scanner = new QrScanner(
      videoEl,
      (result) => {
        const value = result.data.trim();
        if (!value) return;
        const now = Date.now();
        if (lastScanRef.current.value === value && now - lastScanRef.current.at < 2600) {
          return;
        }
        lastScanRef.current = { value, at: now };
        const fb = onScanTokenRef.current(value);
        presentFeedback(fb);
      },
      {
        preferredCamera: facing,
        maxScansPerSecond: 6,
        returnDetailedScanResult: true,
      }
    );

    scannerRef.current = scanner;

    scanner
      .start()
      .then(async () => {
        if (cancelled) return;
        setCameraStatus('active');
        setCameraError('');
        try {
          const flashSupported = await scanner.hasFlash();
          if (!cancelled) setHasFlash(flashSupported);
        } catch {
          if (!cancelled) setHasFlash(false);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setCameraStatus('unavailable');
        const msg =
          err instanceof Error
            ? err.message
            : 'Izin kamera ditolak atau perangkat tidak memiliki kamera.';
        setCameraError(msg);
      });

    return () => {
      cancelled = true;
      scanner.destroy();
      scannerRef.current = null;
      setTorchOn(false);
    };
  }, [facing, retryTick]);

  useEffect(() => {
    if (!feedback || feedback.kind === 'unknown') return;
    const t = window.setTimeout(() => setFeedback(null), 3200);
    return () => window.clearTimeout(t);
  }, [feedback]);

  async function handleToggleTorch() {
    if (!scannerRef.current || !hasFlash) return;
    try {
      await scannerRef.current.toggleFlash();
      setTorchOn(scannerRef.current.isFlashOn());
    } catch {
      // Ignore flash errors
    }
  }

  function handleFlipCamera() {
    setTorchOn(false);
    setCameraStatus('starting');
    setFacing((prev) => (prev === 'environment' ? 'user' : 'environment'));
  }

  async function handleScanImageFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await QrScanner.scanImage(file, { returnDetailedScanResult: true });
      const fb = onScanToken(res.data.trim());
      presentFeedback(fb);
    } catch {
      presentFeedback({ kind: 'unknown', rawValue: 'QR-TIDAK-TERBACA' });
    }
  }

  function openReportSheet(rawValue: string) {
    setReportRaw(rawValue);
    setReportNote('');
    setFeedback(null);
    setReportSheetOpen(true);
  }

  function showStatusToast(msg: string) {
    setStatusToast(msg);
    window.setTimeout(() => setStatusToast(''), 2600);
  }

  function handleSaveReport() {
    if (!reportNote.trim()) return;
    onSubmitReport(reportRaw || 'LUPA-KARTU', reportNote.trim());
    setReportSheetOpen(false);
    setReportNote('');
    showStatusToast('Laporan siswa tak terdata dikirim ke antrean Admin.');
  }

  return (
    <div className="relative flex h-full flex-col bg-[#09101E] text-white select-none">
      {/* Live Camera Video */}
      <video
        ref={videoRef}
        playsInline
        muted
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
          cameraStatus === 'active' ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/80 via-slate-950/15 to-slate-950/85" />

      {/* Top HUD */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-4 pt-4 pb-3">
        <div className="flex items-center gap-2.5 rounded-2xl bg-slate-950/75 px-3 py-2 ring-1 ring-white/15 backdrop-blur-md">
          <img
            src="/logo.png"
            alt="Logo"
            className="h-8 w-8 shrink-0 rounded-lg bg-white p-0.5 object-contain"
          />
          <div>
            <div className="flex items-center gap-1.5 text-sm font-extrabold tracking-tight tabular-nums">
              <Clock className="h-3.5 w-3.5 text-blue-400" />
              <span>{clock}</span>
              <span className="text-[10px] font-semibold text-slate-400">WIB</span>
            </div>
            <p className="mt-0.5 text-[11px] font-medium text-slate-300">
              Batas masuk{' '}
              <span className="font-bold text-amber-300 tabular-nums">{settings.late_after}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={pendingCount > 0 && isOnline ? onSyncNow : undefined}
          className={`flex items-center gap-2 rounded-2xl px-3 py-2 text-left ring-1 backdrop-blur-md transition active:scale-95 ${
            !isOnline
              ? 'bg-amber-500/25 text-amber-100 ring-amber-400/45'
              : pendingCount > 0
                ? 'bg-blue-600/95 text-white ring-blue-300/50'
                : 'bg-emerald-500/20 text-emerald-100 ring-emerald-400/40'
          }`}
        >
          {!isOnline ? (
            <WifiOff className="h-4 w-4 shrink-0" />
          ) : pendingCount > 0 ? (
            <RefreshCw className={`h-4 w-4 shrink-0 ${isSyncing ? 'animate-spin' : ''}`} />
          ) : (
            <Wifi className="h-4 w-4 shrink-0" />
          )}
          <div className="leading-tight">
            <div className="text-[11px] font-bold">
              {!isOnline ? 'Offline' : pendingCount > 0 ? 'Sinkronkan' : 'Online'}
            </div>
            <div className="text-[10px] opacity-90 tabular-nums">
              {pendingCount > 0 ? `${pendingCount} antrean` : `${todayScanCount} scan`}
            </div>
          </div>
        </button>
      </div>

      {/* Center Viewfinder */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6">
        {cameraStatus === 'unavailable' ? (
          <div className="w-full max-w-[310px] rounded-3xl bg-slate-900/90 p-5 text-center ring-1 ring-white/15 backdrop-blur-md">
            <CameraOff className="mx-auto h-9 w-9 text-amber-400" />
            <p className="font-display mt-2.5 text-sm font-bold text-white">
              Kamera Tidak Aktif
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              {cameraError || 'Izinkan kamera untuk scan QR langsung, atau gunakan Foto QR.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setCameraStatus('starting');
                setRetryTick((t) => t + 1);
              }}
              className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-bold text-white hover:bg-blue-700"
            >
              <Camera className="h-4 w-4" />
              Aktifkan Kamera
            </button>
          </div>
        ) : (
          <div className="relative h-64 w-64 rounded-3xl bg-black/10 ring-1 ring-white/25">
            <span className="absolute -top-0.5 -left-0.5 h-8 w-8 rounded-tl-2xl border-t-4 border-l-4 border-emerald-400" />
            <span className="absolute -top-0.5 -right-0.5 h-8 w-8 rounded-tr-2xl border-t-4 border-r-4 border-emerald-400" />
            <span className="absolute -bottom-0.5 -left-0.5 h-8 w-8 rounded-bl-2xl border-b-4 border-l-4 border-emerald-400" />
            <span className="absolute -right-0.5 -bottom-0.5 h-8 w-8 rounded-br-2xl border-r-4 border-b-4 border-emerald-400" />

            <div className="animate-scanline mx-3 mt-1 h-0.5 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.9)]" />

            <div className="absolute inset-x-0 -bottom-9 text-center">
              <span className="rounded-full bg-slate-950/75 px-3.5 py-1.5 text-[11px] font-semibold text-slate-100 ring-1 ring-white/10">
                {cameraStatus === 'starting'
                  ? 'Membuka kamera...'
                  : 'Arahkan ke QR Kartu Siswa'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Camera Controls */}
      <div className="relative z-20 px-4 pb-5">
        <div className="flex flex-wrap items-center justify-center gap-2">
          {hasFlash && (
            <button
              type="button"
              onClick={handleToggleTorch}
              className={`flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold ring-1 backdrop-blur-md transition active:scale-95 ${
                torchOn
                  ? 'bg-amber-400 text-slate-950 ring-amber-300'
                  : 'bg-slate-950/75 text-white ring-white/20'
              }`}
            >
              {torchOn ? <Flashlight className="h-3.5 w-3.5" /> : <FlashlightOff className="h-3.5 w-3.5" />}
              Senter
            </button>
          )}
          <button
            type="button"
            onClick={handleFlipCamera}
            className="flex h-10 items-center gap-1.5 rounded-full bg-slate-950/75 px-3.5 text-xs font-bold text-white ring-1 ring-white/20 backdrop-blur-md transition active:scale-95"
          >
            <SwitchCamera className="h-3.5 w-3.5" />
            {facing === 'environment' ? 'Belakang' : 'Depan'}
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-10 items-center gap-1.5 rounded-full bg-slate-950/75 px-3.5 text-xs font-bold text-blue-200 ring-1 ring-blue-300/35 backdrop-blur-md transition active:scale-95"
          >
            <ImageUp className="h-3.5 w-3.5" />
            Foto QR
          </button>
          <button
            type="button"
            onClick={() => setLeaveSheetOpen(true)}
            className="flex h-10 items-center gap-1.5 rounded-full bg-slate-950/75 px-3.5 text-xs font-bold text-violet-200 ring-1 ring-violet-300/40 backdrop-blur-md transition active:scale-95"
          >
            <HeartPulse className="h-3.5 w-3.5" />
            Sakit / Izin
          </button>
          <button
            type="button"
            onClick={() => openReportSheet('LUPA-KARTU')}
            className="flex h-10 items-center gap-1.5 rounded-full bg-slate-950/75 px-3.5 text-xs font-bold text-amber-200 ring-1 ring-amber-300/35 backdrop-blur-md transition active:scale-95"
          >
            <UserX className="h-3.5 w-3.5" />
            Lupa Kartu
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleScanImageFile}
            className="hidden"
          />
        </div>
      </div>

      {/* High-Contrast Instant Scan Result Overlay */}
      {feedback && (
        <div
          onClick={() => feedback.kind !== 'unknown' && setFeedback(null)}
          className="animate-sheet-up absolute inset-x-3 bottom-20 z-30 overflow-hidden rounded-3xl shadow-2xl"
        >
          {feedback.kind === 'success' && (
            <div
              className={`relative p-5 ${
                feedback.status === 'hadir'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-amber-500 text-slate-950'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-7 w-7 shrink-0" strokeWidth={2.5} />
                  <span className="font-display text-sm font-extrabold tracking-wider uppercase">
                    {feedback.status === 'hadir' ? 'HADIR TERCATAT' : 'TERLAMBAT TERCATAT'}
                  </span>
                </div>
                <span className="rounded-full bg-black/20 px-2.5 py-1 text-xs font-bold tabular-nums">
                  {feedback.time} WIB
                </span>
              </div>
              <div className="mt-3">
                <p className="font-display text-2xl leading-tight font-extrabold">
                  {feedback.student.name}
                </p>
                <p className="mt-1 text-sm font-bold opacity-90">
                  {feedback.student.class_name} • NIS {feedback.student.nis}
                </p>
              </div>
              {feedback.offline && (
                <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-1 text-[11px] font-bold">
                  <WifiOff className="h-3.5 w-3.5" />
                  Disimpan di antrean offline
                </div>
              )}
              <div className="animate-shrink-bar absolute right-0 bottom-0 left-0 h-1.5 bg-white/45" />
            </div>
          )}

          {feedback.kind === 'duplicate' && (
            <div className="relative bg-yellow-400 p-5 text-slate-950">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-7 w-7 shrink-0" strokeWidth={2.5} />
                <span className="font-display text-sm font-extrabold tracking-wider uppercase">
                  SUDAH ABSEN PUKUL {feedback.existingTime}
                </span>
              </div>
              <p className="font-display mt-2.5 text-xl font-extrabold">
                {feedback.student.name}
              </p>
              <p className="mt-0.5 text-sm font-semibold text-slate-800">
                {feedback.student.class_name} • Tidak dicatat ganda
              </p>
              <div className="animate-shrink-bar absolute right-0 bottom-0 left-0 h-1.5 bg-slate-900/25" />
            </div>
          )}

          {feedback.kind === 'unknown' && (
            <div className="bg-red-600 p-5 text-white">
              <div className="flex items-center gap-2.5">
                <XCircle className="h-7 w-7 shrink-0" strokeWidth={2.5} />
                <div>
                  <p className="font-display text-base font-extrabold">
                    Siswa Tidak Ditemukan
                  </p>
                  <p className="text-xs text-red-100">
                    Kode QR: <span className="font-mono font-bold">{feedback.rawValue}</span>
                  </p>
                </div>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-red-50">
                Kartu mungkin belum terdaftar, sudah diganti, atau siswa pindahan baru.
              </p>
              <div className="mt-4 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => openReportSheet(feedback.rawValue)}
                  className="flex h-12 flex-1 items-center justify-center rounded-xl bg-white text-sm font-extrabold text-red-700 transition active:scale-95"
                >
                  Laporkan ke Admin
                </button>
                <button
                  type="button"
                  onClick={() => setFeedback(null)}
                  className="flex h-12 items-center justify-center rounded-xl bg-red-800/80 px-4 text-sm font-bold text-white transition active:scale-95"
                >
                  Tutup
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Status Toast */}
      {statusToast && (
        <div className="animate-sheet-up absolute top-24 right-4 left-4 z-30 flex items-center gap-2.5 rounded-2xl bg-slate-900 px-4 py-3 text-xs font-bold text-white shadow-xl ring-1 ring-emerald-400/40">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          {statusToast}
        </div>
      )}

      {/* Bottom Sheet: Catat Siswa Sakit / Izin */}
      <RecordLeaveSheet
        open={leaveSheetOpen}
        onClose={() => setLeaveSheetOpen(false)}
        students={students}
        todayAttendance={todayAttendance}
        isOnline={isOnline}
        onSubmit={(studentId, st, note) => {
          onRecordLeave(studentId, st, note);
          showStatusToast(`Status ${st === 'sakit' ? 'Sakit' : 'Izin'} berhasil dicatat.`);
        }}
      />

      {/* Bottom Sheet: Laporkan Siswa Tak Terdata */}
      <BottomSheet
        open={reportSheetOpen}
        onClose={() => setReportSheetOpen(false)}
        title="Laporkan Siswa Tak Terdata"
        subtitle="Catat identitas yang disebut siswa agar ditindaklanjuti Admin."
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600 uppercase">
              Kode QR / Keterangan Awal
            </label>
            <input
              type="text"
              value={reportRaw}
              onChange={(e) => setReportRaw(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-xs font-semibold text-slate-700 outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600 uppercase">
              Nama, Kelas &amp; NIS Siswa *
            </label>
            <textarea
              rows={3}
              value={reportNote}
              onChange={(e) => setReportNote(e.target.value)}
              placeholder="Contoh: Ahmad Fauzi, kelas X IPA 1, NIS 2026045, kartu hilang"
              className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
            />
          </div>
          <button
            type="button"
            disabled={!reportNote.trim()}
            onClick={handleSaveReport}
            className="flex h-12 w-full items-center justify-center rounded-xl bg-blue-700 text-sm font-bold text-white transition hover:bg-blue-800 disabled:bg-slate-300"
          >
            {isOnline ? 'Kirim Laporan ke Admin' : 'Simpan Laporan (Antrean Offline)'}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
