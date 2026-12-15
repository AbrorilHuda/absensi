import { useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { StatusBadge } from './StatusBadge';
import type { AttendanceRecord, Student } from '../types';

interface RecordLeaveSheetProps {
  open: boolean;
  onClose: () => void;
  students: Student[];
  todayAttendance: AttendanceRecord[];
  isOnline: boolean;
  onSubmit: (studentId: string, status: 'sakit' | 'izin', note: string) => void;
}

export function RecordLeaveSheet({
  open,
  onClose,
  students,
  todayAttendance,
  isOnline,
  onSubmit,
}: RecordLeaveSheetProps) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [status, setStatus] = useState<'sakit' | 'izin'>('sakit');
  const [note, setNote] = useState('');

  const attMap = useMemo(
    () => new Map(todayAttendance.map((a) => [a.student_id, a])),
    [todayAttendance]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => s.is_active)
      .filter((s) => {
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.class_name.toLowerCase().includes(q)
        );
      })
      .slice(0, 30);
  }, [students, search]);

  const selectedStudent = students.find((s) => s.id === selectedId) ?? null;

  function handleSave() {
    if (!selectedStudent) return;
    onSubmit(selectedStudent.id, status, note.trim());
    setSelectedId(null);
    setNote('');
    setSearch('');
    onClose();
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Catat Siswa Sakit / Izin"
      subtitle="Pilih siswa lalu tentukan keterangan sakit atau izin hari ini."
    >
      <div className="space-y-4">
        {/* Search Student */}
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, NIS, atau kelas..."
            className="h-11 w-full rounded-xl border border-slate-300 bg-white pr-4 pl-10 text-sm outline-none focus:border-blue-600"
          />
        </div>

        {/* Student Picker List */}
        <div className="max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
          {filtered.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-slate-500">
              Siswa tidak ditemukan.
            </p>
          ) : (
            filtered.map((st) => {
              const existing = attMap.get(st.id);
              const isSelected = selectedId === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  disabled={Boolean(existing)}
                  onClick={() => setSelectedId(st.id)}
                  className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition ${
                    existing
                      ? 'cursor-not-allowed bg-slate-50 opacity-60'
                      : isSelected
                        ? 'bg-blue-50'
                        : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900">{st.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {st.class_name} • NIS {st.nis}
                    </p>
                  </div>
                  {existing ? (
                    <StatusBadge status={existing.status} size="xs" />
                  ) : isSelected ? (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-700 text-white">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>

        {/* Status Toggle */}
        <div>
          <p className="mb-1.5 text-xs font-bold text-slate-600 uppercase">Status</p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setStatus('sakit')}
              className={`h-11 rounded-xl border-2 text-sm font-bold transition ${
                status === 'sakit'
                  ? 'border-violet-600 bg-violet-50 text-violet-800'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              Sakit
            </button>
            <button
              type="button"
              onClick={() => setStatus('izin')}
              className={`h-11 rounded-xl border-2 text-sm font-bold transition ${
                status === 'izin'
                  ? 'border-sky-600 bg-sky-50 text-sky-800'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              Izin
            </button>
          </div>
        </div>

        {/* Note */}
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-600 uppercase">
            Keterangan / Alasan *
          </label>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              status === 'sakit'
                ? 'Contoh: Demam, istirahat di asrama / surat dokter'
                : 'Contoh: Izin pulang acara keluarga'
            }
            className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm outline-none focus:border-blue-600"
          />
        </div>

        <button
          type="button"
          disabled={!selectedStudent || !note.trim()}
          onClick={handleSave}
          className="flex h-12 w-full items-center justify-center rounded-xl bg-blue-700 text-sm font-bold text-white transition hover:bg-blue-800 disabled:bg-slate-300"
        >
          {isOnline
            ? `Simpan ${status === 'sakit' ? 'Sakit' : 'Izin'}`
            : `Simpan ${status === 'sakit' ? 'Sakit' : 'Izin'} (Antrean Offline)`}
        </button>
      </div>
    </BottomSheet>
  );
}
