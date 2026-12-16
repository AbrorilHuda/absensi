import { useState } from 'react';
import {
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Loader2,
  LogOut,
  Plus,
  Sparkles,
  Trash2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { todayWIB } from '../utils/time';
import type { SchoolDay, SchoolSettings, StaffProfile } from '../types';

interface SettingsScreenProps {
  isOnline: boolean;
  settings: SchoolSettings;
  schoolDays: SchoolDay[];
  staff: StaffProfile[];
  onUpdateSettings: (next: SchoolSettings) => void;
  onToggleSchoolDay: (date: string) => void;
  onAddSingleSchoolDay: (date: string, isEffective: boolean, note?: string) => Promise<string | null>;
  onGenerateMonthSchoolDays: (yearMonth: string, holidayDow: 5 | 0) => Promise<string | null>;
  onToggleStaffActive: (id: string) => void;
  onDeleteStaff: (id: string) => Promise<string | null>;
  onCreatePengawas: (name: string, email: string, password: string) => Promise<string | null>;
  onLogout: () => void;
}

export function SettingsScreen({
  isOnline,
  settings,
  schoolDays,
  staff,
  onUpdateSettings,
  onToggleSchoolDay,
  onAddSingleSchoolDay,
  onGenerateMonthSchoolDays,
  onToggleStaffActive,
  onDeleteStaff,
  onCreatePengawas,
  onLogout,
}: SettingsScreenProps) {
  const today = todayWIB();
  const [schoolName, setSchoolName] = useState(settings.school_name);
  const [lateAfter, setLateAfter] = useState(settings.late_after);
  const [checkoutTime, setCheckoutTime] = useState(settings.checkout_time || '14:00');
  const [toast, setToast] = useState('');

  // Generate 1 Month School Days Sheet (default: Libur Jum'at = 5)
  const [genOpen, setGenOpen] = useState(false);
  const [genMonth, setGenMonth] = useState(today.slice(0, 7));
  const [holidayDow, setHolidayDow] = useState<5 | 0>(5);
  const [genLoading, setGenLoading] = useState(false);
  const [genError, setGenError] = useState('');

  const [lateHour, lateMinute] = (lateAfter || '07:00').split(':');
  const [checkoutHour, checkoutMinute] = (checkoutTime || '14:00').split(':');

  // Add Single Day / Holiday Sheet
  const [addDayOpen, setAddDayOpen] = useState(false);
  const [dayDate, setDayDate] = useState(today);
  const [dayEffective, setDayEffective] = useState(false);
  const [dayNote, setDayNote] = useState('');
  const [dayLoading, setDayLoading] = useState(false);

  // Add / Delete Pengawas Sheet
  const [addStaffOpen, setAddStaffOpen] = useState(false);
  const [deletingStaff, setDeletingStaff] = useState<StaffProfile | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPass, setStaffPass] = useState('');
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffError, setStaffError] = useState('');

  const pengawasList = staff.filter((s) => s.role === 'pengawas');

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2800);
  }

  function handleSaveGeneral() {
    onUpdateSettings({
      ...settings,
      school_name: schoolName.trim() || settings.school_name,
      late_after: lateAfter,
      checkout_time: checkoutTime,
    });
    showToast('Pengaturan sekolah tersimpan ke Supabase.');
  }

  async function handleGenerateMonth() {
    if (!genMonth) return;
    setGenLoading(true);
    setGenError('');
    const err = await onGenerateMonthSchoolDays(genMonth, holidayDow);
    setGenLoading(false);
    if (err) {
      setGenError(err);
      return;
    }
    setGenOpen(false);
    showToast(`Hari efektif bulan ${genMonth} berhasil dibuat.`);
  }

  async function handleSaveSingleDay() {
    if (!dayDate) return;
    setDayLoading(true);
    const err = await onAddSingleSchoolDay(dayDate, dayEffective, dayNote.trim() || undefined);
    setDayLoading(false);
    if (!err) {
      setAddDayOpen(false);
      setDayNote('');
      showToast('Tanggal berhasil disimpan ke kalender sekolah.');
    }
  }

  async function handleCreatePengawas() {
    if (!staffName.trim() || !staffEmail.trim() || staffPass.length < 6) {
      setStaffError('Isi nama, email valid, dan sandi minimal 6 karakter.');
      return;
    }
    setStaffLoading(true);
    setStaffError('');
    const err = await onCreatePengawas(staffName.trim(), staffEmail.trim(), staffPass);
    setStaffLoading(false);
    if (err) {
      setStaffError(err);
      return;
    }
    setStaffName('');
    setStaffEmail('');
    setStaffPass('');
    setAddStaffOpen(false);
    showToast('Akun pengawas baru berhasil dibuat dan langsung aktif.');
  }

  async function handleConfirmDeleteStaff() {
    if (!deletingStaff) return;
    setDeleteLoading(true);
    const err = await onDeleteStaff(deletingStaff.id);
    setDeleteLoading(false);
    if (!err) {
      const removedName = deletingStaff.name;
      setDeletingStaff(null);
      showToast(`Akun pengawas ${removedName} berhasil dihapus.`);
    }
  }

  return (
    <div className="min-h-full bg-[#F6F8FC] pb-8">
      <div className="flex items-center justify-between border-b border-slate-200/80 bg-white px-5 pt-5 pb-4">
        <div>
          <p className="text-xs font-semibold text-slate-500">Konfigurasi Sekolah</p>
          <h1 className="font-display mt-0.5 text-xl font-extrabold text-slate-900">
            Pengaturan
          </h1>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
            isOnline ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
          }`}
        >
          {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
          {isOnline ? 'Online' : 'Offline'}
        </span>
      </div>

      {toast && (
        <div className="animate-sheet-up mx-4 mt-3 flex items-center gap-2 rounded-xl bg-emerald-700 px-3.5 py-2.5 text-xs font-bold text-white">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      <div className="space-y-4 px-4 pt-4">
        {/* Identitas & Jam Batas Masuk */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-blue-700" />
            <h2 className="font-display text-sm font-bold text-slate-900">
              Identitas &amp; Jam Batas Masuk (WIB)
            </h2>
          </div>

          <div className="mt-3.5 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Nama Sekolah / Lembaga
              </label>
              <input
                type="text"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm font-medium outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Batas Terlambat — Format 24 Jam (lewat jam ini = Terlambat)
              </label>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Jam batas terlambat (24 jam)"
                  value={lateHour ?? '07'}
                  onChange={(e) => setLateAfter(`${e.target.value}:${lateMinute ?? '00'}`)}
                  className="h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-center text-sm font-extrabold text-slate-900 tabular-nums outline-none focus:border-blue-600"
                >
                  {Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
                <span className="font-display text-lg font-extrabold text-slate-500">:</span>
                <select
                  aria-label="Menit batas terlambat"
                  value={lateMinute ?? '00'}
                  onChange={(e) => setLateAfter(`${lateHour ?? '07'}:${e.target.value}`)}
                  className="h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-center text-sm font-extrabold text-slate-900 tabular-nums outline-none focus:border-blue-600"
                >
                  {Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0')).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <span className="flex h-11 items-center rounded-xl bg-slate-100 px-3.5 text-xs font-extrabold text-slate-700">
                  WIB
                </span>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Jam Pulang — Format 24 Jam (lewat jam ini belum scan = Alpha)
              </label>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Jam pulang (24 jam)"
                  value={checkoutHour ?? '14'}
                  onChange={(e) => setCheckoutTime(`${e.target.value}:${checkoutMinute ?? '00'}`)}
                  className="h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-center text-sm font-extrabold text-slate-900 tabular-nums outline-none focus:border-blue-600"
                >
                  {Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
                <span className="font-display text-lg font-extrabold text-slate-500">:</span>
                <select
                  aria-label="Menit jam pulang"
                  value={checkoutMinute ?? '00'}
                  onChange={(e) => setCheckoutTime(`${checkoutHour ?? '14'}:${e.target.value}`)}
                  className="h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-center text-sm font-extrabold text-slate-900 tabular-nums outline-none focus:border-blue-600"
                >
                  {Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0')).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <span className="flex h-11 items-center rounded-xl bg-slate-100 px-3.5 text-xs font-extrabold text-slate-700">
                  WIB
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSaveGeneral}
              className="flex h-11 w-full items-center justify-center rounded-xl bg-blue-700 text-xs font-bold text-white transition hover:bg-blue-800"
            >
              Simpan Pengaturan
            </button>
          </div>
        </section>

        {/* Hari Efektif Sekolah */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-blue-700" />
              <h2 className="font-display text-sm font-bold text-slate-900">
                Hari Efektif ({schoolDays.length})
              </h2>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setGenOpen(true)}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-50 px-2.5 text-[11px] font-bold text-blue-700 hover:bg-blue-100"
              >
                <Sparkles className="h-3 w-3" /> Generate Bulan
              </button>
              <button
                type="button"
                onClick={() => setAddDayOpen(true)}
                aria-label="Tambah tanggal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Dasar perhitungan alpha bulanan. Ketuk tanggal untuk ubah Efektif ↔ Libur.
          </p>

          <div className="mt-3 max-h-64 divide-y divide-slate-100 overflow-y-auto">
            {schoolDays.length === 0 ? (
              <div className="rounded-xl bg-slate-50 px-4 py-5 text-center">
                <p className="text-xs font-bold text-slate-700">Belum ada hari efektif</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Klik <strong>Generate Bulan</strong> untuk mengisi otomatis 1 bulan penuh.
                </p>
              </div>
            ) : (
              schoolDays.map((day) => (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => onToggleSchoolDay(day.date)}
                  className="flex w-full items-center justify-between py-2.5 text-left"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-900">{day.label}</p>
                    {day.note && <p className="text-[11px] text-slate-500">{day.note}</p>}
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      day.is_effective
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {day.is_effective ? 'Efektif' : 'Libur'}
                  </span>
                </button>
              ))
            )}
          </div>
        </section>

        {/* Kelola Akun Pengawas */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-blue-700" />
              <h2 className="font-display text-sm font-bold text-slate-900">
                Akun Pengawas ({pengawasList.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setStaffError('');
                setAddStaffOpen(true);
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-700 px-2.5 text-xs font-bold text-white hover:bg-blue-800"
            >
              <Plus className="h-3.5 w-3.5" /> Tambah
            </button>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Pengawas hanya dapat scan QR dan melaporkan siswa tak terdata.
          </p>

          <div className="mt-3 divide-y divide-slate-100">
            {pengawasList.length === 0 ? (
              <div className="rounded-xl bg-slate-50 px-4 py-5 text-center">
                <p className="text-xs font-bold text-slate-700">Belum ada akun pengawas</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Klik tombol <strong>+ Tambah</strong> untuk membuat akun pengawas langsung dari sini.
                </p>
              </div>
            ) : (
              pengawasList.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900">{p.name}</p>
                    {p.email && <p className="truncate text-[11px] text-slate-500">{p.email}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleStaffActive(p.id)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                        p.is_active
                          ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                      }`}
                    >
                      {p.is_active ? 'Aktif' : 'Nonaktif'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingStaff(p)}
                      aria-label={`Hapus ${p.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-600 transition hover:bg-red-100 active:scale-95"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <button
          type="button"
          onClick={onLogout}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 text-xs font-bold text-red-700 transition hover:bg-red-100"
        >
          <LogOut className="h-4 w-4" />
          Keluar Akun
        </button>
      </div>

      {/* Sheet: Generate 1 Bulan Hari Efektif */}
      <BottomSheet
        open={genOpen}
        onClose={() => setGenOpen(false)}
        title="Generate Hari Efektif 1 Bulan"
        subtitle="Otomatis mengisi tanggal efektif satu bulan penuh ke Supabase."
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600 uppercase">
              Pilih Bulan
            </label>
            <input
              type="month"
              value={genMonth}
              onChange={(e) => setGenMonth(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm font-bold outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <p className="mb-2 text-xs font-bold text-slate-600 uppercase">Hari Libur Mingguan</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setHolidayDow(5)}
                className={`h-12 rounded-xl border-2 px-2 text-xs font-bold transition ${
                  holidayDow === 5
                    ? 'border-blue-700 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                Libur Jum&apos;at
                <span className="block text-[10px] font-normal opacity-80">Sabtu – Kamis</span>
              </button>
              <button
                type="button"
                onClick={() => setHolidayDow(0)}
                className={`h-12 rounded-xl border-2 px-2 text-xs font-bold transition ${
                  holidayDow === 0
                    ? 'border-blue-700 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                Libur Minggu
                <span className="block text-[10px] font-normal opacity-80">Senin – Sabtu</span>
              </button>
            </div>
          </div>

          {genError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
              {genError}
            </div>
          )}

          <button
            type="button"
            disabled={genLoading || !genMonth}
            onClick={handleGenerateMonth}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 text-sm font-bold text-white disabled:bg-slate-300"
          >
            {genLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            {genLoading ? 'Menyimpan...' : 'Generate Hari Efektif'}
          </button>
        </div>
      </BottomSheet>

      {/* Sheet: Tambah Tanggal / Hari Libur */}
      <BottomSheet
        open={addDayOpen}
        onClose={() => setAddDayOpen(false)}
        title="Tambah Tanggal / Hari Libur"
        subtitle="Tambahkan tanggal khusus atau tandai hari libur nasional."
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600 uppercase">
              Tanggal
            </label>
            <input
              type="date"
              value={dayDate}
              onChange={(e) => setDayDate(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm font-bold outline-none focus:border-blue-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDayEffective(true)}
              className={`h-11 rounded-xl border-2 text-xs font-bold ${
                dayEffective
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              Hari Efektif
            </button>
            <button
              type="button"
              onClick={() => setDayEffective(false)}
              className={`h-11 rounded-xl border-2 text-xs font-bold ${
                !dayEffective
                  ? 'border-red-600 bg-red-50 text-red-800'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              Hari Libur
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600 uppercase">
              Catatan (Opsional)
            </label>
            <input
              type="text"
              value={dayNote}
              onChange={(e) => setDayNote(e.target.value)}
              placeholder="Contoh: Libur Maulid / Pembagian Rapor"
              className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-blue-600"
            />
          </div>

          <button
            type="button"
            disabled={dayLoading || !dayDate}
            onClick={handleSaveSingleDay}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 text-sm font-bold text-white disabled:bg-slate-300"
          >
            {dayLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            Simpan Tanggal
          </button>
        </div>
      </BottomSheet>

      {/* Sheet: Konfirmasi Hapus Pengawas */}
      <BottomSheet
        open={Boolean(deletingStaff)}
        onClose={() => !deleteLoading && setDeletingStaff(null)}
        title="Hapus Akun Pengawas?"
        subtitle="Akses pengawas ini akan langsung dicabut dari aplikasi."
      >
        {deletingStaff && (
          <div className="space-y-4">
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
              <p className="font-bold">{deletingStaff.name}</p>
              <p className="mt-1 leading-relaxed text-red-800">
                Pengawas tidak akan bisa login lagi. Riwayat scan absensi yang pernah dicatat tetap tersimpan aman di database.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={deleteLoading}
                onClick={() => setDeletingStaff(null)}
                className="flex h-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleteLoading}
                onClick={() => void handleConfirmDeleteStaff()}
                className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-red-600 text-xs font-bold text-white hover:bg-red-700 disabled:bg-red-300"
              >
                {deleteLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Ya, Hapus
              </button>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Sheet: Tambah Akun Pengawas */}
      <BottomSheet
        open={addStaffOpen}
        onClose={() => setAddStaffOpen(false)}
        title="Buat Akun Pengawas Baru"
        subtitle="Langsung tersimpan ke Supabase Auth dan tabel profiles."
      >
        <div className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600 uppercase">
              Nama Pengawas
            </label>
            <input
              type="text"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Contoh: Ustadz Ahmad"
              className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600 uppercase">
              Email Login
            </label>
            <input
              type="email"
              value={staffEmail}
              onChange={(e) => setStaffEmail(e.target.value)}
              placeholder="pengawas1@ainulhuda.ponpes.id"
              className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600 uppercase">
              Kata Sandi (Min. 6 Karakter)
            </label>
            <input
              type="text"
              value={staffPass}
              onChange={(e) => setStaffPass(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-blue-600"
            />
          </div>

          {staffError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
              {staffError}
            </div>
          )}

          <button
            type="button"
            disabled={staffLoading || !staffName.trim() || !staffEmail.trim() || staffPass.length < 6}
            onClick={handleCreatePengawas}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 text-sm font-bold text-white disabled:bg-slate-300"
          >
            {staffLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            {staffLoading ? 'Membuat Akun...' : 'Buat Akun Pengawas'}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
