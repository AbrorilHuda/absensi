import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import {
  AlertCircle,
  AlertTriangle,
  ClipboardList,
  History,
  Loader2,
  QrCode,
  Settings,
  User,
  Users,
} from 'lucide-react';
import { isSupabaseConfigured } from './lib/supabase';
import {
  supabaseBulkUpsertSchoolDays,
  supabaseCorrectAttendance,
  supabaseCreatePengawas,
  supabaseFetchAttendanceByDate,
  supabaseFetchInitialData,
  supabaseFetchPeriodRecap,
  supabaseResolveReport,
  supabaseRestoreSession,
  supabaseSignIn,
  supabaseSignOut,
  supabaseSyncQueues,
  supabaseToggleSchoolDay,
  supabaseToggleStaffActive,
  supabaseUpdateSettings,
  supabaseUpdateStudent,
  supabaseUpsertStudents,
} from './lib/dataService';
import { enqueueAttendance, enqueueReport } from './lib/offlineDb';
import { closeTopSheet } from './utils/backHandler';
import { formatTimeWIB, isLateNowWIB, todayWIB } from './utils/time';
import { AccountScreen } from './screens/AccountScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { LoginScreen } from './screens/LoginScreen';
import { RecapScreen } from './screens/RecapScreen';
import { ReportsScreen } from './screens/ReportsScreen';
import { ScanScreen } from './screens/ScanScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { StudentsScreen } from './screens/StudentsScreen';
import type {
  AttendanceRecord,
  AttendanceStatus,
  PeriodRecapRow,
  ScanFeedback,
  SchoolDay,
  SchoolSettings,
  StaffProfile,
  Student,
  UnregisteredReport,
} from './types';

type PengawasTab = 'scan' | 'history' | 'account';
type AdminTab = 'recap' | 'scan' | 'students' | 'reports' | 'settings';

const DEFAULT_SETTINGS: SchoolSettings = {
  school_name: 'Pondok Pesantren Ainul Huda',
  late_after: '07:00',
  checkout_time: '14:00',
  timezone: 'Asia/Jakarta',
};

function randomToken(): string {
  return Array.from({ length: 32 }, () =>
    Math.floor(Math.random() * 16).toString(16)
  ).join('');
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function App() {
  const [booting, setBooting] = useState<boolean>(isSupabaseConfigured);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState(false);

  // Domain state (populated exclusively from Supabase + IndexedDB offline cache)
  const [currentUser, setCurrentUser] = useState<StaffProfile | null>(null);
  const [settings, setSettings] = useState<SchoolSettings>(DEFAULT_SETTINGS);
  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [reports, setReports] = useState<UnregisteredReport[]>([]);
  const [schoolDays, setSchoolDays] = useState<SchoolDay[]>([]);
  const [recapDate, setRecapDate] = useState<string>(() => todayWIB());
  const [recapDateAttendance, setRecapDateAttendance] = useState<AttendanceRecord[] | null>(null);
  const [periodFrom, setPeriodFrom] = useState<string>(() => `${todayWIB().slice(0, 7)}-01`);
  const [periodTo, setPeriodTo] = useState<string>(() => {
    const [y, m] = todayWIB().split('-').map(Number);
    return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  });
  const [periodRecap, setPeriodRecap] = useState<PeriodRecapRow[]>([]);

  const [pengawasTab, setPengawasTab] = useState<PengawasTab>('scan');
  const [adminTab, setAdminTab] = useState<AdminTab>('recap');
  const [exitToast, setExitToast] = useState(false);
  const lastBackPressRef = useRef(0);

  const today = todayWIB();

  function showError(msg: string) {
    setErrorBanner(msg);
    window.setTimeout(() => setErrorBanner(''), 4000);
  }

  const loadSupabaseData = useCallback(
    async (profile: StaffProfile) => {
      setIsRefreshing(true);
      try {
        const res = await supabaseFetchInitialData(today, profile.role === 'admin');
        setStudents(res.students);
        setAttendance(res.attendance);
        setReports(res.reports);
        setSettings(res.settings);
        setSchoolDays(res.schoolDays);
        setStaff(res.staff);

        if (profile.role === 'admin') {
          const recap = await supabaseFetchPeriodRecap(periodFrom, periodTo);
          setPeriodRecap(recap ?? []);
          if (recapDate !== today) {
            const byDate = await supabaseFetchAttendanceByDate(recapDate);
            setRecapDateAttendance(byDate);
          } else {
            setRecapDateAttendance(null);
          }
        }
      } catch (e: unknown) {
        showError(e instanceof Error ? e.message : 'Gagal memuat data Supabase.');
      } finally {
        setIsRefreshing(false);
      }
    },
    [today, periodFrom, periodTo, recapDate]
  );

  async function handleChangeRecapDate(nextDate: string) {
    setRecapDate(nextDate);
    if (nextDate === today) {
      setRecapDateAttendance(null);
      return;
    }
    setIsRefreshing(true);
    const rows = await supabaseFetchAttendanceByDate(nextDate);
    setRecapDateAttendance(rows);
    setIsRefreshing(false);
  }

  async function handleChangePeriod(fromIso: string, toIso: string) {
    setPeriodFrom(fromIso);
    setPeriodTo(toIso);
    setIsRefreshing(true);
    const rows = await supabaseFetchPeriodRecap(fromIso, toIso);
    setPeriodRecap(rows ?? []);
    setIsRefreshing(false);
  }

  // Restore active Supabase session on startup
  useEffect(() => {
    if (!booting) return;
    let cancelled = false;
    supabaseRestoreSession()
      .then(async (prof) => {
        if (cancelled) return;
        if (prof) {
          setCurrentUser(prof);
          setPengawasTab('scan');
          setAdminTab('recap');
          await loadSupabaseData(prof);
        }
      })
      .finally(() => {
        if (!cancelled) setBooting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [booting, loadSupabaseData]);

  // Listen to browser online/offline events & auto-sync on reconnect
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      void supabaseSyncQueues().then(({ error }) => {
        if (!error) {
          setAttendance((prev) => prev.map((a) => ({ ...a, synced: true })));
          setReports((prev) => prev.map((r) => ({ ...r, synced: true })));
        }
      });
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Android hardware/gesture Back button handler
  useEffect(() => {
    const sub = CapApp.addListener('backButton', () => {
      // 1. Tutup Bottom Sheet yang sedang terbuka terlebih dahulu
      if (closeTopSheet()) return;

      // 2. Kembali ke tab utama sesuai peran
      if (currentUser?.role === 'pengawas' && pengawasTab !== 'scan') {
        setPengawasTab('scan');
        return;
      }
      if (currentUser?.role === 'admin' && adminTab !== 'recap') {
        setAdminTab('recap');
        return;
      }

      // 3. Di tab utama / layar login: tekan dua kali dalam 2 detik untuk keluar
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        void CapApp.exitApp();
        return;
      }
      lastBackPressRef.current = now;
      setExitToast(true);
      window.setTimeout(() => setExitToast(false), 2000);
    });

    return () => {
      void sub.then((handle) => handle.remove());
    };
  }, [currentUser, pengawasTab, adminTab]);

  const todayAttendance = useMemo(
    () => attendance.filter((a) => a.date === today),
    [attendance, today]
  );

  const myScans = useMemo(() => {
    if (!currentUser) return [];
    return todayAttendance
      .filter((a) => a.scanned_by === currentUser.id)
      .sort((a, b) => b.scanned_at.localeCompare(a.scanned_at));
  }, [todayAttendance, currentUser]);

  const pendingCount = useMemo(
    () =>
      attendance.filter((a) => !a.synced).length +
      reports.filter((r) => !r.synced).length,
    [attendance, reports]
  );

  const openReportCount = useMemo(
    () => reports.filter((r) => !r.resolved).length,
    [reports]
  );

  const handleSyncNow = useCallback(async () => {
    if (!isOnline || pendingCount === 0) return;
    setIsSyncing(true);
    const { error } = await supabaseSyncQueues();
    if (error) {
      showError(`Gagal sinkron Supabase: ${error}`);
      setIsSyncing(false);
      return;
    }
    setAttendance((prev) => prev.map((a) => ({ ...a, synced: true })));
    setReports((prev) => prev.map((r) => ({ ...r, synced: true })));
    setIsSyncing(false);
  }, [isOnline, pendingCount]);

  function handleScanToken(rawValue: string): ScanFeedback {
    const token = rawValue.trim();
    const student = students.find(
      (s) => s.is_active && (s.qr_token === token || s.nis === token)
    );

    if (!student) {
      return { kind: 'unknown', rawValue: token };
    }

    const existing = todayAttendance.find((a) => a.student_id === student.id);
    if (existing) {
      return {
        kind: 'duplicate',
        student,
        existingTime: formatTimeWIB(existing.scanned_at),
        existingStatus: existing.status,
      };
    }

    const status: 'hadir' | 'terlambat' = isLateNowWIB(settings.late_after)
      ? 'terlambat'
      : 'hadir';
    const nowIso = new Date().toISOString();

    const newRecord: AttendanceRecord = {
      id: makeUuid(),
      student_id: student.id,
      date: today,
      scanned_at: nowIso,
      status,
      source: 'scan',
      scanned_by: currentUser?.id ?? '',
      scanned_by_name: currentUser?.name ?? 'Pengawas',
      synced: false,
    };

    setAttendance((prev) => [newRecord, ...prev]);

    void enqueueAttendance(newRecord).then(async () => {
      if (isOnline) {
        const { error } = await supabaseSyncQueues();
        if (!error) {
          setAttendance((prev) =>
            prev.map((a) => (a.id === newRecord.id ? { ...a, synced: true } : a))
          );
        } else {
          showError(`Disimpan lokal (sync tertunda: ${error})`);
        }
      }
    });

    return {
      kind: 'success',
      student,
      status,
      time: formatTimeWIB(nowIso),
      offline: !isOnline,
    };
  }

  function handleRecordLeave(studentId: string, status: 'sakit' | 'izin', note: string) {
    if (!currentUser) return;
    const newRecord: AttendanceRecord = {
      id: makeUuid(),
      student_id: studentId,
      date: today,
      scanned_at: new Date().toISOString(),
      status,
      source: 'manual',
      note,
      scanned_by: currentUser.id,
      scanned_by_name: currentUser.name,
      synced: false,
    };

    setAttendance((prev) => [
      newRecord,
      ...prev.filter((a) => !(a.student_id === studentId && a.date === today)),
    ]);

    void enqueueAttendance(newRecord).then(async () => {
      if (isOnline) {
        const { error } = await supabaseSyncQueues();
        if (!error) {
          setAttendance((prev) =>
            prev.map((a) => (a.id === newRecord.id ? { ...a, synced: true } : a))
          );
        } else {
          showError(`Disimpan lokal (sync tertunda: ${error})`);
        }
      }
    });
  }

  function handleSubmitReport(rawValue: string, note: string) {
    if (!currentUser) return;
    const newReport: UnregisteredReport = {
      id: makeUuid(),
      raw_value: rawValue,
      note,
      scanned_by: currentUser.id,
      scanned_by_name: currentUser.name,
      scanned_at: new Date().toISOString(),
      resolved: false,
      synced: false,
    };
    setReports((prev) => [newReport, ...prev]);

    void enqueueReport(newReport).then(async () => {
      if (isOnline) {
        const { error } = await supabaseSyncQueues();
        if (!error) {
          setReports((prev) =>
            prev.map((r) => (r.id === newReport.id ? { ...r, synced: true } : r))
          );
        }
      }
    });
  }

  function handleCorrectAttendance(
    studentId: string,
    status: AttendanceStatus,
    note: string,
    dateIso: string = today
  ) {
    if (!currentUser) return;
    const sourceList = dateIso === today ? attendance : (recapDateAttendance ?? []);
    const existing = sourceList.find((a) => a.student_id === studentId && a.date === dateIso);
    const recordId = existing?.id ?? makeUuid();

    const applyUpdate = (prev: AttendanceRecord[]) => {
      if (existing) {
        return prev.map((a) =>
          a.id === existing.id
            ? { ...a, status, source: 'manual' as const, note: note || a.note }
            : a
        );
      }
      return [
        {
          id: recordId,
          student_id: studentId,
          date: dateIso,
          scanned_at: new Date().toISOString(),
          status,
          source: 'manual' as const,
          note,
          scanned_by: currentUser.id,
          scanned_by_name: currentUser.name,
          synced: true,
        },
        ...prev,
      ];
    };

    if (dateIso === today) {
      setAttendance(applyUpdate);
    } else {
      setRecapDateAttendance((prev) => applyUpdate(prev ?? []));
    }

    void supabaseCorrectAttendance({
      id: recordId,
      student_id: studentId,
      date: dateIso,
      status,
      note,
      userId: currentUser.id,
    }).then(({ error }) => {
      if (error) showError(`Gagal menyimpan koreksi: ${error}`);
    });
  }

  function handleAddStudent(data: { nis: string; name: string; class_name: string }) {
    void supabaseUpsertStudents([data]).then(({ data: inserted, error }) => {
      if (error) {
        showError(`Gagal menambah siswa: ${error}`);
        return;
      }
      if (inserted && inserted.length > 0) {
        setStudents((prev) => [
          inserted[0],
          ...prev.filter((s) => s.id !== inserted[0].id),
        ]);
      }
    });
  }

  function handleImportBatch(rows: { nis: string; name: string; class_name: string }[]) {
    void supabaseUpsertStudents(rows).then(({ error }) => {
      if (error) {
        showError(`Gagal import ke Supabase: ${error}`);
        return;
      }
      if (currentUser) void loadSupabaseData(currentUser);
    });
  }

  function handleResolveReport(
    reportId: string,
    payload: {
      createStudent: boolean;
      nis: string;
      name: string;
      class_name: string;
      createAttendance: boolean;
      attendanceStatus: 'hadir' | 'terlambat';
    }
  ) {
    if (!currentUser) return;
    void (async () => {
      let linkedId: string | undefined;
      if (payload.createStudent) {
        const { data: inserted, error } = await supabaseUpsertStudents([
          { nis: payload.nis, name: payload.name, class_name: payload.class_name },
        ]);
        if (error) {
          showError(`Gagal membuat siswa: ${error}`);
          return;
        }
        linkedId = inserted?.[0]?.id;
        if (linkedId && payload.createAttendance) {
          await supabaseCorrectAttendance({
            id: makeUuid(),
            student_id: linkedId,
            date: today,
            status: payload.attendanceStatus,
            note: 'Dari tindak lanjut laporan tak terdata',
            userId: currentUser.id,
          });
        }
      }
      const { error } = await supabaseResolveReport({
        reportId,
        resolvedBy: currentUser.id,
        studentId: linkedId,
      });
      if (error) showError(`Gagal menyelesaikan laporan: ${error}`);
      else await loadSupabaseData(currentUser);
    })();
  }

  async function handleSupabaseLogin(email: string, password: string): Promise<string | null> {
    const res = await supabaseSignIn(email, password);
    if (res.error || !res.profile) {
      return res.error ?? 'Login gagal.';
    }
    setCurrentUser(res.profile);
    if (res.profile.role === 'admin') setAdminTab('recap');
    else setPengawasTab('scan');
    await loadSupabaseData(res.profile);
    return null;
  }

  async function handleAddSingleSchoolDay(
    date: string,
    isEffective: boolean,
    note?: string
  ): Promise<string | null> {
    const { error } = await supabaseToggleSchoolDay(date, isEffective, note);
    if (error) {
      showError(error);
      return error;
    }
    if (currentUser) await loadSupabaseData(currentUser);
    return null;
  }

  async function handleGenerateMonthSchoolDays(
    yearMonth: string,
    holidayDow: 5 | 0
  ): Promise<string | null> {
    const [y, m] = yearMonth.split('-').map(Number);
    if (!y || !m) return 'Bulan tidak valid.';
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const rows: { date: string; is_effective: boolean; note: string | null }[] = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(Date.UTC(y, m - 1, d));
      const dow = dt.getUTCDay(); // 0 = Minggu, 5 = Jum'at
      const isHoliday = dow === holidayDow;
      rows.push({
        date: dt.toISOString().slice(0, 10),
        is_effective: !isHoliday,
        note: isHoliday ? (holidayDow === 5 ? "Libur Jum'at" : 'Libur Minggu') : null,
      });
    }
    const { error } = await supabaseBulkUpsertSchoolDays(rows);
    if (error) return error;
    if (currentUser) await loadSupabaseData(currentUser);
    return null;
  }

  async function handleCreatePengawas(
    name: string,
    email: string,
    password: string
  ): Promise<string | null> {
    const res = await supabaseCreatePengawas({ name, email, password });
    if (res.error) return res.error;
    if (res.profile) {
      setStaff((prev) => [
        res.profile!,
        ...prev.filter((p) => p.id !== res.profile!.id),
      ]);
    }
    return null;
  }

  async function handleLogout() {
    await supabaseSignOut();
    setCurrentUser(null);
    setStudents([]);
    setAttendance([]);
    setReports([]);
    setStaff([]);
    setSchoolDays([]);
    setPeriodRecap([]);
    setRecapDateAttendance(null);
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#E8EEF6] sm:py-6">
      <div className="print-shell relative flex h-dvh w-full max-w-[430px] flex-col overflow-hidden bg-[#F6F8FC] sm:h-[844px] sm:rounded-[34px] sm:border sm:border-slate-300/80 sm:shadow-[0_24px_60px_-15px_rgba(15,23,42,0.18)]">
        {errorBanner && (
          <div className="animate-sheet-up absolute top-3 right-3 left-3 z-50 flex items-center gap-2 rounded-2xl bg-red-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-lg">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="leading-snug">{errorBanner}</span>
          </div>
        )}

        {exitToast && (
          <div className="animate-sheet-up pointer-events-none absolute right-6 bottom-20 left-6 z-50 rounded-full bg-slate-900/95 px-4 py-2.5 text-center text-xs font-bold text-white shadow-xl">
            Tekan Back sekali lagi untuk keluar aplikasi
          </div>
        )}

        <main className="relative flex-1 overflow-y-auto">
          {booting ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-500">
              <img src="/logo.png" alt="Logo" className="h-14 w-14 object-contain" />
              <Loader2 className="h-6 w-6 animate-spin text-blue-700" />
              <p className="text-xs font-bold">Memuat sesi...</p>
            </div>
          ) : !currentUser ? (
            <LoginScreen
              schoolName={settings.school_name}
              onSupabaseLogin={handleSupabaseLogin}
            />
          ) : (
            <>
              {currentUser.role === 'pengawas' && pengawasTab === 'scan' && (
                <ScanScreen
                  settings={settings}
                  students={students}
                  todayAttendance={todayAttendance}
                  isOnline={isOnline}
                  pendingCount={pendingCount}
                  todayScanCount={myScans.length}
                  isSyncing={isSyncing}
                  onSyncNow={handleSyncNow}
                  onScanToken={handleScanToken}
                  onRecordLeave={handleRecordLeave}
                  onSubmitReport={handleSubmitReport}
                />
              )}

              {currentUser.role === 'pengawas' && pengawasTab === 'history' && (
                <HistoryScreen
                  records={myScans}
                  todayAttendance={todayAttendance}
                  students={students}
                  isOnline={isOnline}
                  isSyncing={isSyncing}
                  onSyncNow={handleSyncNow}
                  onRecordLeave={handleRecordLeave}
                />
              )}

              {currentUser.role === 'pengawas' && pengawasTab === 'account' && (
                <AccountScreen
                  user={currentUser}
                  schoolName={settings.school_name}
                  cachedStudentsCount={students.filter((s) => s.is_active).length}
                  pendingCount={pendingCount}
                  isOnline={isOnline}
                  isSyncing={isSyncing}
                  onRefreshCache={async () => {
                    await loadSupabaseData(currentUser);
                  }}
                  onSyncNow={handleSyncNow}
                  onLogout={handleLogout}
                />
              )}

              {currentUser.role === 'admin' && adminTab === 'recap' && (
                <RecapScreen
                  schoolName={settings.school_name}
                  checkoutTime={settings.checkout_time}
                  students={students}
                  selectedDate={recapDate}
                  onChangeDate={(d) => void handleChangeRecapDate(d)}
                  dailyAttendance={recapDate === today ? todayAttendance : (recapDateAttendance ?? [])}
                  periodFrom={periodFrom}
                  periodTo={periodTo}
                  onChangePeriod={(f, t) => void handleChangePeriod(f, t)}
                  periodRecap={periodRecap}
                  isRefreshing={isRefreshing}
                  onRefresh={() => void loadSupabaseData(currentUser)}
                  onCorrectAttendance={handleCorrectAttendance}
                />
              )}

              {currentUser.role === 'admin' && adminTab === 'scan' && (
                <ScanScreen
                  settings={settings}
                  students={students}
                  todayAttendance={todayAttendance}
                  isOnline={isOnline}
                  pendingCount={pendingCount}
                  todayScanCount={todayAttendance.length}
                  isSyncing={isSyncing}
                  onSyncNow={handleSyncNow}
                  onScanToken={handleScanToken}
                  onRecordLeave={handleRecordLeave}
                  onSubmitReport={handleSubmitReport}
                />
              )}

              {currentUser.role === 'admin' && adminTab === 'students' && (
                <StudentsScreen
                  schoolName={settings.school_name}
                  students={students}
                  onAddStudent={handleAddStudent}
                  onToggleActive={(id) => {
                    const target = students.find((s) => s.id === id);
                    if (!target) return;
                    const nextActive = !target.is_active;
                    setStudents((prev) =>
                      prev.map((s) => (s.id === id ? { ...s, is_active: nextActive } : s))
                    );
                    void supabaseUpdateStudent(id, { is_active: nextActive }).then(
                      ({ error }) => error && showError(error)
                    );
                  }}
                  onRegenerateQr={(id) => {
                    const nextToken = randomToken();
                    setStudents((prev) =>
                      prev.map((s) => (s.id === id ? { ...s, qr_token: nextToken } : s))
                    );
                    void supabaseUpdateStudent(id, { qr_token: nextToken }).then(
                      ({ error }) => error && showError(error)
                    );
                  }}
                  onImportBatch={handleImportBatch}
                />
              )}

              {currentUser.role === 'admin' && adminTab === 'reports' && (
                <ReportsScreen
                  reports={reports}
                  onResolveReport={handleResolveReport}
                />
              )}

              {currentUser.role === 'admin' && adminTab === 'settings' && (
                <SettingsScreen
                  isOnline={isOnline}
                  settings={settings}
                  schoolDays={schoolDays}
                  staff={staff}
                  onUpdateSettings={(next) => {
                    setSettings(next);
                    void supabaseUpdateSettings(next).then(
                      ({ error }) => error && showError(error)
                    );
                  }}
                  onToggleSchoolDay={(date) => {
                    const target = schoolDays.find((d) => d.date === date);
                    if (!target) return;
                    const nextEff = !target.is_effective;
                    const nextNote = nextEff ? undefined : 'Ditandai libur';
                    setSchoolDays((prev) =>
                      prev.map((d) =>
                        d.date === date
                          ? { ...d, is_effective: nextEff, note: nextNote }
                          : d
                      )
                    );
                    void supabaseToggleSchoolDay(date, nextEff, nextNote).then(
                      ({ error }) => error && showError(error)
                    );
                  }}
                  onAddSingleSchoolDay={handleAddSingleSchoolDay}
                  onGenerateMonthSchoolDays={handleGenerateMonthSchoolDays}
                  onToggleStaffActive={(id) => {
                    const target = staff.find((p) => p.id === id);
                    if (!target) return;
                    const nextActive = !target.is_active;
                    setStaff((prev) =>
                      prev.map((p) => (p.id === id ? { ...p, is_active: nextActive } : p))
                    );
                    void supabaseToggleStaffActive(id, nextActive).then(
                      ({ error }) => error && showError(error)
                    );
                  }}
                  onCreatePengawas={handleCreatePengawas}
                  onLogout={handleLogout}
                />
              )}
            </>
          )}
        </main>

        {/* Bottom Navigation Bar — Pengawas */}
        {currentUser?.role === 'pengawas' && (
          <nav className="no-print safe-bottom grid min-h-[66px] shrink-0 grid-cols-3 border-t border-slate-200/90 bg-white px-3 pt-1 pb-1.5">
            {(
              [
                ['scan', 'Scan QR', QrCode, 0],
                ['history', 'Riwayat', History, pendingCount],
                ['account', 'Akun', User, 0],
              ] as const
            ).map(([key, label, Icon, badge]) => {
              const active = pengawasTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPengawasTab(key)}
                  className={`flex flex-col items-center justify-center gap-0.5 transition ${
                    active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <div
                    className={`relative flex h-8 w-12 items-center justify-center rounded-full transition ${
                      active ? 'bg-blue-50' : ''
                    }`}
                  >
                    <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 2} />
                    {badge > 0 && (
                      <span className="absolute -top-0.5 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-extrabold text-slate-950">
                        {badge}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-bold">{label}</span>
                </button>
              );
            })}
          </nav>
        )}

        {/* Bottom Navigation Bar — Admin */}
        {currentUser?.role === 'admin' && (
          <nav className="no-print safe-bottom grid min-h-[66px] shrink-0 grid-cols-5 border-t border-slate-200/90 bg-white px-1.5 pt-1 pb-1.5">
            {(
              [
                ['recap', 'Rekap', ClipboardList, 0],
                ['scan', 'Scan', QrCode, 0],
                ['students', 'Siswa', Users, 0],
                ['reports', 'Laporan', AlertTriangle, openReportCount],
                ['settings', 'Atur', Settings, 0],
              ] as const
            ).map(([key, label, Icon, badge]) => {
              const active = adminTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setAdminTab(key)}
                  className={`flex flex-col items-center justify-center gap-0.5 transition ${
                    active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <div
                    className={`relative flex h-8 w-11 items-center justify-center rounded-full transition ${
                      active ? 'bg-blue-50' : ''
                    }`}
                  >
                    <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 2} />
                    {badge > 0 && (
                      <span className="absolute -top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold text-white">
                        {badge}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-bold">{label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </div>
  );
}

export default App;
