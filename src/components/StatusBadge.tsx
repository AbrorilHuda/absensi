import type { DailyStatus } from '../types';

const STATUS_STYLES: Record<
  DailyStatus,
  { label: string; bg: string; text: string; dot: string; border: string }
> = {
  hadir: {
    label: 'Hadir',
    bg: 'bg-emerald-50',
    text: 'text-emerald-800',
    dot: 'bg-emerald-600',
    border: 'border-emerald-200',
  },
  terlambat: {
    label: 'Terlambat',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    dot: 'bg-amber-600',
    border: 'border-amber-200',
  },
  izin: {
    label: 'Izin',
    bg: 'bg-sky-50',
    text: 'text-sky-800',
    dot: 'bg-sky-600',
    border: 'border-sky-200',
  },
  sakit: {
    label: 'Sakit',
    bg: 'bg-violet-50',
    text: 'text-violet-800',
    dot: 'bg-violet-600',
    border: 'border-violet-200',
  },
  belum: {
    label: 'Belum',
    bg: 'bg-slate-100',
    text: 'text-slate-600',
    dot: 'bg-slate-400',
    border: 'border-slate-200',
  },
  alpha: {
    label: 'Alpha',
    bg: 'bg-red-50',
    text: 'text-red-800',
    dot: 'bg-red-600',
    border: 'border-red-200',
  },
};

export function StatusBadge({
  status,
  size = 'sm',
}: {
  status: DailyStatus;
  size?: 'xs' | 'sm';
}) {
  const s = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold ${s.bg} ${s.text} ${s.border} ${
        size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}
