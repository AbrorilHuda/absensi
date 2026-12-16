import { useState } from 'react';
import { HeartPulse } from 'lucide-react';
import { RecordLeaveSheet } from '../components/RecordLeaveSheet';
import { StatusBadge } from '../components/StatusBadge';
import { formatTimeWIB, formatTodayLabelWIB } from '../utils/time';
import type { AttendanceRecord, Student } from '../types';

interface HistoryScreenProps {
  records: AttendanceRecord[];
  todayAttendance: AttendanceRecord[];
  students: Student[];
  onRecordLeave: (studentId: string, status: 'sakit' | 'izin', note: string) => void;
}

export function HistoryScreen({
  records,
  todayAttendance,
  students,
  onRecordLeave,
}: HistoryScreenProps) {
  const [filter, setFilter] = useState<'all' | 'hadir' | 'terlambat' | 'leave'>('all');
  const [leaveOpen, setLeaveOpen] = useState(false);

  const studentMap = new Map(students.map((s) => [s.id, s]));
  const hadirCount = records.filter((r) => r.status === 'hadir').length;
  const terlambatCount = records.filter((r) => r.status === 'terlambat').length;
  const leaveCount = records.filter((r) => r.status === 'sakit' || r.status === 'izin').length;

  const filtered = records.filter((r) => {
    if (filter === 'hadir') return r.status === 'hadir';
    if (filter === 'terlambat') return r.status === 'terlambat';
    if (filter === 'leave') return r.status === 'sakit' || r.status === 'izin';
    return true;
  });

  return (
    <div className="min-h-full bg-[#F5F7FB] pb-6">
      {/* Header */}
      <div className="border-b border-slate-200/80 bg-white px-5 pt-5 pb-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-slate-500">{formatTodayLabelWIB()}</p>
            <h1 className="font-display mt-0.5 text-xl font-extrabold text-slate-900">
              Riwayat Hari Ini
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setLeaveOpen(true)}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-violet-700 px-3 text-xs font-bold text-white transition hover:bg-violet-800 active:scale-95"
          >
            <HeartPulse className="h-3.5 w-3.5" />
            Sakit / Izin
          </button>
        </div>

        {/* Compact Metric Strip */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl bg-emerald-50 px-3 py-2.5 ring-1 ring-emerald-200/70">
            <p className="text-[11px] font-semibold text-emerald-700">Hadir</p>
            <p className="font-display mt-0.5 text-2xl font-extrabold text-emerald-900 tabular-nums">
              {hadirCount}
            </p>
          </div>
          <div className="rounded-2xl bg-amber-50 px-3 py-2.5 ring-1 ring-amber-200/70">
            <p className="text-[11px] font-semibold text-amber-700">Terlambat</p>
            <p className="font-display mt-0.5 text-2xl font-extrabold text-amber-900 tabular-nums">
              {terlambatCount}
            </p>
          </div>
          <div className="rounded-2xl bg-violet-50 px-3 py-2.5 ring-1 ring-violet-200/70">
            <p className="text-[11px] font-semibold text-violet-700">Sakit / Izin</p>
            <p className="font-display mt-0.5 text-2xl font-extrabold text-violet-900 tabular-nums">
              {leaveCount}
            </p>
          </div>
        </div>
      </div>

      {/* Filter Chips */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pt-4 pb-2">
        {(
          [
            ['all', `Semua (${records.length})`],
            ['hadir', `Hadir (${hadirCount})`],
            ['terlambat', `Terlambat (${terlambatCount})`],
            ['leave', `Sakit/Izin (${leaveCount})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              filter === key
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Records List */}
      <div className="mt-2 divide-y divide-slate-200/80 border-y border-slate-200/80 bg-white">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-bold text-slate-700">Belum ada data absensi</p>
            <p className="mt-1 text-xs text-slate-500">
              Buka tab Scan untuk mulai memindai kartu QR siswa.
            </p>
          </div>
        ) : (
          filtered.map((rec) => {
            const st = studentMap.get(rec.student_id);
            return (
              <div key={rec.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {st?.name ?? 'Siswa'}
                  </p>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-700">{st?.class_name}</span>
                    <span>•</span>
                    <span className="tabular-nums">{formatTimeWIB(rec.scanned_at)} WIB</span>
                  </div>
                  {rec.note && (
                    <p className="mt-1 truncate text-[11px] text-slate-500 italic">
                      “{rec.note}”
                    </p>
                  )}
                </div>
                <div className="shrink-0">
                  <StatusBadge status={rec.status} size="xs" />
                </div>
              </div>
            );
          })
        )}
      </div>

      <RecordLeaveSheet
        open={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        students={students}
        todayAttendance={todayAttendance}
        onSubmit={onRecordLeave}
      />
    </div>
  );
}
