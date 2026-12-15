import { createClient } from '@supabase/supabase-js';
import { supabase, supabaseAnonKey, supabaseUrl } from './supabase';
import {
  cacheStudentsToIdb,
  clearQueuedAttendance,
  clearQueuedReports,
  getQueuedAttendance,
  getQueuedReports,
  loadCachedStudentsFromIdb,
} from './offlineDb';
import type {
  AttendanceRecord,
  AttendanceStatus,
  PeriodRecapRow,
  SchoolDay,
  SchoolSettings,
  StaffProfile,
  Student,
  UnregisteredReport,
} from '../types';

function formatDayLabel(isoDate: string): string {
  try {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
  } catch {
    return isoDate;
  }
}

export async function supabaseSignIn(
  email: string,
  password: string
): Promise<{ profile?: StaffProfile; error?: string }> {
  if (!supabase) {
    return { error: 'Supabase belum dikonfigurasi (.env.local belum diisi).' };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error || !data.user) {
    return { error: error?.message ?? 'Email atau kata sandi tidak valid.' };
  }

  const { data: prof, error: profErr } = await supabase
    .from('profiles')
    .select('id, name, role, is_active')
    .eq('id', data.user.id)
    .maybeSingle();

  if (profErr) {
    await supabase.auth.signOut();
    return {
      error: `Gagal membaca tabel profiles: ${profErr.message} (${profErr.code ?? 'error'})`,
    };
  }

  if (!prof) {
    await supabase.auth.signOut();
    return {
      error: `Profil tidak ditemukan untuk User ID: ${data.user.id}. Pastikan kolom profiles.id sama persis dengan UUID tersebut dan RLS policy SELECT aktif.`,
    };
  }

  if (!prof.is_active) {
    await supabase.auth.signOut();
    return { error: 'Akun Anda sedang dinonaktifkan oleh Admin.' };
  }

  return {
    profile: {
      id: prof.id,
      name: prof.name,
      email: data.user.email ?? email.trim(),
      role: prof.role,
      is_active: prof.is_active,
    },
  };
}

export async function supabaseRestoreSession(): Promise<StaffProfile | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;

  const { data: prof } = await supabase
    .from('profiles')
    .select('id, name, role, is_active')
    .eq('id', user.id)
    .single();

  if (!prof || !prof.is_active) return null;
  return {
    id: prof.id,
    name: prof.name,
    email: user.email ?? '',
    role: prof.role,
    is_active: prof.is_active,
  };
}

export async function supabaseSignOut(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function supabaseFetchInitialData(today: string, isAdmin: boolean) {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi');

  const [studentsRes, settingsRes, attendanceRes, daysRes, reportsRes, profilesRes] =
    await Promise.all([
      supabase
        .from('students')
        .select('id, nis, name, class_name, qr_token, is_active')
        .order('class_name')
        .order('name'),
      supabase
        .from('settings')
        .select('school_name, late_after, checkout_time, timezone')
        .eq('id', true)
        .maybeSingle(),
      supabase
        .from('attendance')
        .select('id, student_id, date, scanned_at, status, source, note, scanned_by')
        .eq('date', today)
        .order('scanned_at', { ascending: false }),
      supabase.from('school_days').select('date, is_effective, note').order('date').limit(30),
      isAdmin
        ? supabase
            .from('unregistered_scans')
            .select('id, raw_value, note, scanned_by, scanned_at, resolved, resolved_at, student_id')
            .order('scanned_at', { ascending: false })
        : Promise.resolve({ data: [], error: null }),
      isAdmin
        ? supabase.from('profiles').select('id, name, role, is_active').order('name')
        : Promise.resolve({ data: [], error: null }),
    ]);

  const students: Student[] = studentsRes.data ?? (await loadCachedStudentsFromIdb());
  if (studentsRes.data) {
    await cacheStudentsToIdb(studentsRes.data);
  }

  const staffMap = new Map<string, string>(
    (profilesRes.data ?? []).map((p: { id: string; name: string }) => [p.id, p.name])
  );

  const serverAttendance: AttendanceRecord[] = (attendanceRes.data ?? []).map(
    (a: {
      id: string;
      student_id: string;
      date: string;
      scanned_at: string;
      status: AttendanceStatus;
      source: 'scan' | 'manual';
      note: string | null;
      scanned_by: string | null;
    }) => ({
      id: a.id,
      student_id: a.student_id,
      date: a.date,
      scanned_at: a.scanned_at,
      status: a.status,
      source: a.source,
      note: a.note ?? undefined,
      scanned_by: a.scanned_by ?? '',
      scanned_by_name: (a.scanned_by && staffMap.get(a.scanned_by)) || 'Petugas',
      synced: true,
    })
  );

  // Merge pending local queue items that aren't on server yet
  const queuedAtt = await getQueuedAttendance();
  const serverIds = new Set(serverAttendance.map((a) => `${a.student_id}_${a.date}`));
  const mergedAttendance = [
    ...queuedAtt.filter((q) => !serverIds.has(`${q.student_id}_${q.date}`)),
    ...serverAttendance,
  ];

  const serverReports: UnregisteredReport[] = (reportsRes.data ?? []).map(
    (r: {
      id: string;
      raw_value: string | null;
      note: string | null;
      scanned_by: string;
      scanned_at: string;
      resolved: boolean;
      resolved_at: string | null;
      student_id: string | null;
    }) => ({
      id: r.id,
      raw_value: r.raw_value ?? '',
      note: r.note ?? '',
      scanned_by: r.scanned_by,
      scanned_by_name: staffMap.get(r.scanned_by) ?? 'Pengawas',
      scanned_at: r.scanned_at,
      resolved: r.resolved,
      resolved_at: r.resolved_at ?? undefined,
      student_id: r.student_id ?? undefined,
      synced: true,
    })
  );
  const queuedReports = await getQueuedReports();
  const reportIds = new Set(serverReports.map((r) => r.id));
  const mergedReports = [
    ...queuedReports.filter((q) => !reportIds.has(q.id)),
    ...serverReports,
  ];

  const settings: SchoolSettings = {
    school_name: settingsRes.data?.school_name || 'Pondok Pesantren Ainul Huda',
    late_after: (settingsRes.data?.late_after || '07:00').slice(0, 5),
    checkout_time: (settingsRes.data?.checkout_time || '14:00').slice(0, 5),
    timezone: settingsRes.data?.timezone || 'Asia/Jakarta',
  };

  const schoolDays: SchoolDay[] = (daysRes.data ?? []).map(
    (d: { date: string; is_effective: boolean; note: string | null }) => ({
      date: d.date,
      label: formatDayLabel(d.date),
      is_effective: d.is_effective,
      note: d.note ?? undefined,
    })
  );

  const staff: StaffProfile[] = (profilesRes.data ?? []).map(
    (p: { id: string; name: string; role: 'admin' | 'pengawas'; is_active: boolean }) => ({
      id: p.id,
      name: p.name,
      email: '',
      role: p.role,
      is_active: p.is_active,
    })
  );

  return {
    students,
    attendance: mergedAttendance,
    reports: mergedReports,
    settings,
    schoolDays,
    staff,
  };
}

export async function supabaseSyncQueues(): Promise<{ syncedAtt: number; syncedRep: number; error?: string }> {
  if (!supabase) return { syncedAtt: 0, syncedRep: 0 };

  const attQueue = await getQueuedAttendance();
  const repQueue = await getQueuedReports();
  let syncedAtt = 0;
  let syncedRep = 0;

  if (attQueue.length > 0) {
    const payload = attQueue.map((a) => ({
      id: a.id,
      student_id: a.student_id,
      date: a.date,
      scanned_at: a.scanned_at,
      status: a.status,
      source: a.source,
      note: a.note ?? null,
      scanned_by: a.scanned_by,
    }));
    const { error } = await supabase
      .from('attendance')
      .upsert(payload, { onConflict: 'student_id,date', ignoreDuplicates: true });
    if (error) return { syncedAtt: 0, syncedRep: 0, error: error.message };
    await clearQueuedAttendance(attQueue.map((a) => a.id));
    syncedAtt = attQueue.length;
  }

  if (repQueue.length > 0) {
    const payload = repQueue.map((r) => ({
      id: r.id,
      raw_value: r.raw_value,
      note: r.note,
      scanned_by: r.scanned_by,
      scanned_at: r.scanned_at,
    }));
    const { error } = await supabase
      .from('unregistered_scans')
      .upsert(payload, { onConflict: 'id', ignoreDuplicates: true });
    if (error) return { syncedAtt, syncedRep: 0, error: error.message };
    await clearQueuedReports(repQueue.map((r) => r.id));
    syncedRep = repQueue.length;
  }

  return { syncedAtt, syncedRep };
}

export async function supabaseFetchAttendanceByDate(
  date: string
): Promise<AttendanceRecord[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('attendance')
    .select('id, student_id, date, scanned_at, status, source, note, scanned_by')
    .eq('date', date)
    .order('scanned_at', { ascending: false });

  if (error || !data) return [];
  return data.map(
    (a: {
      id: string;
      student_id: string;
      date: string;
      scanned_at: string;
      status: AttendanceStatus;
      source: 'scan' | 'manual';
      note: string | null;
      scanned_by: string | null;
    }) => ({
      id: a.id,
      student_id: a.student_id,
      date: a.date,
      scanned_at: a.scanned_at,
      status: a.status,
      source: a.source,
      note: a.note ?? undefined,
      scanned_by: a.scanned_by ?? '',
      scanned_by_name: 'Petugas',
      synced: true,
    })
  );
}

export async function supabaseFetchPeriodRecap(
  from: string,
  to: string
): Promise<PeriodRecapRow[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('rekap_periode', {
    p_from: from,
    p_to: to,
  });
  if (error || !data) return null;
  return data as PeriodRecapRow[];
}

export async function supabaseUpsertStudents(
  rows: { nis: string; name: string; class_name: string }[]
) {
  if (!supabase) return { error: 'Supabase tidak aktif' };
  const { data, error } = await supabase
    .from('students')
    .upsert(rows, { onConflict: 'nis' })
    .select('id, nis, name, class_name, qr_token, is_active');
  return { data: (data ?? []) as Student[], error: error?.message };
}

export async function supabaseUpdateStudent(
  id: string,
  patch: Partial<Pick<Student, 'is_active' | 'qr_token' | 'name' | 'class_name'>>
) {
  if (!supabase) return { error: 'Supabase tidak aktif' };
  const { error } = await supabase.from('students').update(patch).eq('id', id);
  return { error: error?.message };
}

export async function supabaseCorrectAttendance(params: {
  id: string;
  student_id: string;
  date: string;
  status: AttendanceStatus;
  note: string;
  userId: string;
}) {
  if (!supabase) return { error: 'Supabase tidak aktif' };
  const { error } = await supabase.from('attendance').upsert(
    {
      id: params.id,
      student_id: params.student_id,
      date: params.date,
      scanned_at: new Date().toISOString(),
      status: params.status,
      source: 'manual',
      note: params.note || null,
      scanned_by: params.userId,
      updated_by: params.userId,
    },
    { onConflict: 'student_id,date' }
  );
  return { error: error?.message };
}

export async function supabaseResolveReport(params: {
  reportId: string;
  resolvedBy: string;
  studentId?: string;
}) {
  if (!supabase) return { error: 'Supabase tidak aktif' };
  const { error } = await supabase
    .from('unregistered_scans')
    .update({
      resolved: true,
      resolved_by: params.resolvedBy,
      resolved_at: new Date().toISOString(),
      student_id: params.studentId ?? null,
    })
    .eq('id', params.reportId);
  return { error: error?.message };
}

export async function supabaseUpdateSettings(next: SchoolSettings) {
  if (!supabase) return { error: 'Supabase tidak aktif' };
  const { error } = await supabase
    .from('settings')
    .update({
      school_name: next.school_name,
      late_after: next.late_after,
      checkout_time: next.checkout_time,
      timezone: next.timezone,
    })
    .eq('id', true);
  return { error: error?.message };
}

export async function supabaseToggleSchoolDay(date: string, isEffective: boolean, note?: string) {
  if (!supabase) return { error: 'Supabase tidak aktif' };
  const { error } = await supabase
    .from('school_days')
    .upsert({ date, is_effective: isEffective, note: note ?? null }, { onConflict: 'date' });
  return { error: error?.message };
}

export async function supabaseToggleStaffActive(id: string, isActive: boolean) {
  if (!supabase) return { error: 'Supabase tidak aktif' };
  const { error } = await supabase.from('profiles').update({ is_active: isActive }).eq('id', id);
  return { error: error?.message };
}

export async function supabaseBulkUpsertSchoolDays(
  rows: { date: string; is_effective: boolean; note?: string | null }[]
): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Supabase tidak aktif' };
  const { error } = await supabase
    .from('school_days')
    .upsert(rows, { onConflict: 'date' });
  return { error: error?.message };
}

export async function supabaseCreatePengawas(params: {
  name: string;
  email: string;
  password: string;
}): Promise<{ profile?: StaffProfile; error?: string }> {
  if (!supabase || !supabaseUrl || !supabaseAnonKey) {
    return { error: 'Supabase belum dikonfigurasi.' };
  }

  // Temporary client with persistSession: false so Admin stays logged in
  const tempClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'absensi-aida-temp-create-user',
    },
  });

  const { data: signUpData, error: signUpErr } = await tempClient.auth.signUp({
    email: params.email.trim(),
    password: params.password,
  });

  if (signUpErr || !signUpData.user) {
    const raw = signUpErr?.message ?? 'Gagal membuat akun auth.';
    if (raw.toLowerCase().includes('signups not allowed')) {
      return {
        error:
          'Pendaftaran Auth sedang nonaktif di Supabase. Aktifkan sementara "Allow new users to sign up" di Authentication → Sign In / Providers agar Admin bisa membuat akun dari aplikasi.',
      };
    }
    return { error: raw };
  }

  const newUserId = signUpData.user.id;
  const { error: profErr } = await supabase.from('profiles').upsert(
    {
      id: newUserId,
      name: params.name.trim(),
      role: 'pengawas',
      is_active: true,
    },
    { onConflict: 'id' }
  );

  if (profErr) {
    return { error: `User auth terbuat, tapi gagal simpan profil: ${profErr.message}` };
  }

  return {
    profile: {
      id: newUserId,
      name: params.name.trim(),
      email: params.email.trim(),
      role: 'pengawas',
      is_active: true,
    },
  };
}
