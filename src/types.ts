export type Role = 'pengawas' | 'admin';

export type AttendanceStatus = 'hadir' | 'terlambat' | 'izin' | 'sakit';
export type DailyStatus = AttendanceStatus | 'belum' | 'alpha';

export interface StaffProfile {
  id: string;
  name: string;
  email: string;
  role: Role;
  is_active: boolean;
}

export interface PeriodRecapRow {
  student_id: string;
  nis: string;
  name: string;
  class_name: string;
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  alpha: number;
  hari_efektif: number;
  persen_hadir: number;
}

export interface Student {
  id: string;
  nis: string;
  name: string;
  class_name: string;
  qr_token: string;
  is_active: boolean;
}

export interface AttendanceRecord {
  id: string;
  student_id: string;
  date: string; // YYYY-MM-DD
  scanned_at: string; // ISO
  status: AttendanceStatus;
  source: 'scan' | 'manual';
  note?: string;
  scanned_by: string;
  scanned_by_name: string;
  synced: boolean; // false = masih di antrean lokal offline
}

export interface UnregisteredReport {
  id: string;
  raw_value: string;
  note: string;
  scanned_by: string;
  scanned_by_name: string;
  scanned_at: string;
  resolved: boolean;
  resolved_at?: string;
  student_id?: string;
  synced: boolean;
}

export interface SchoolDay {
  date: string; // YYYY-MM-DD
  label: string;
  is_effective: boolean;
  note?: string;
}

export interface SchoolSettings {
  school_name: string;
  late_after: string; // HH:mm (24h)
  checkout_time: string; // HH:mm (24h) — lewat jam ini yang belum scan dibaca Alpha
  timezone: string;
}

export type ScanFeedback =
  | {
      kind: 'success';
      student: Student;
      status: 'hadir' | 'terlambat';
      time: string;
      offline: boolean;
    }
  | {
      kind: 'duplicate';
      student: Student;
      existingTime: string;
      existingStatus: AttendanceStatus;
    }
  | {
      kind: 'unknown';
      rawValue: string;
    };
