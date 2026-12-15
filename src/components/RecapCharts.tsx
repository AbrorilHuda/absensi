import { useState } from 'react';
import { AlertTriangle, BarChart3, Clock } from 'lucide-react';
import type { PeriodRecapRow } from '../types';
import type { ClassSummaryRow } from '../utils/exportRecap';

interface DonutSegment {
  label: string;
  value: number;
  color: string;
  textClass: string;
}

export function AttendanceDonut({
  percent,
  subtitle,
  segments,
}: {
  percent: number;
  subtitle: string;
  segments: DonutSegment[];
}) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;

  const arcs = segments.reduce<
    { label: string; color: string; dash: number; gap: number; offset: number }[]
  >((acc, seg) => {
    if (total === 0 || seg.value <= 0) return acc;
    const prevSum = acc.reduce((s, item) => s + item.dash, 0);
    const dash = (seg.value / total) * circumference;
    acc.push({
      label: seg.label,
      color: seg.color,
      dash,
      gap: circumference - dash,
      offset: -prevSum,
    });
    return acc;
  }, []);

  return (
    <div className="flex items-center gap-4 rounded-2xl border border-slate-200/90 bg-white p-4">
      <div className="relative h-28 w-28 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="#E2E8F0"
            strokeWidth="12"
          />
          {arcs.map((a) => (
            <circle
              key={a.label}
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke={a.color}
              strokeWidth="12"
              strokeDasharray={`${a.dash} ${a.gap}`}
              strokeDashoffset={a.offset}
              strokeLinecap="butt"
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-display text-xl font-extrabold text-slate-900 tabular-nums">
            {percent}%
          </span>
          <span className="text-[10px] font-semibold text-slate-500">{subtitle}</span>
        </div>
      </div>

      <div className="grid flex-1 grid-cols-2 gap-x-3 gap-y-2">
        {segments.map((seg) => (
          <div key={seg.label} className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 text-slate-600">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: seg.color }}
              />
              <span className="truncate font-medium">{seg.label}</span>
            </span>
            <span className={`font-display font-extrabold tabular-nums ${seg.textClass}`}>
              {seg.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ClassComparisonChart({
  classes,
  selectedClass,
  onSelectClass,
}: {
  classes: ClassSummaryRow[];
  selectedClass: string;
  onSelectClass: (cls: string) => void;
}) {
  if (classes.length === 0) return null;

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-blue-700" />
          <h2 className="font-display text-sm font-bold text-slate-900">
            Kehadiran per Kelas
          </h2>
        </div>
        <span className="text-[10px] font-semibold text-slate-400">Ketuk untuk filter</span>
      </div>

      <div className="mt-3.5 space-y-2.5">
        {classes.map((c) => {
          const isSelected = selectedClass === c.class_name;
          const barColor =
            c.persen_hadir >= 90
              ? 'bg-emerald-600'
              : c.persen_hadir >= 75
                ? 'bg-amber-500'
                : 'bg-red-500';
          return (
            <button
              key={c.class_name}
              type="button"
              onClick={() =>
                onSelectClass(isSelected ? 'Semua' : c.class_name)
              }
              className={`block w-full rounded-xl p-2 text-left transition ${
                isSelected ? 'bg-blue-50 ring-1 ring-blue-300' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800">
                  {c.class_name}{' '}
                  <span className="font-normal text-slate-400">({c.total_students})</span>
                </span>
                <span className="font-display font-extrabold text-slate-900 tabular-nums">
                  {c.persen_hadir}%
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                  style={{ width: `${Math.min(100, Math.max(2, c.persen_hadir))}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TopAttentionChart({ rows }: { rows: PeriodRecapRow[] }) {
  const [metric, setMetric] = useState<'alpha' | 'terlambat'>('alpha');

  const topAlpha = [...rows]
    .filter((r) => r.alpha > 0)
    .sort((a, b) => b.alpha - a.alpha)
    .slice(0, 5);

  const topLate = [...rows]
    .filter((r) => r.terlambat > 0)
    .sort((a, b) => b.terlambat - a.terlambat)
    .slice(0, 5);

  const activeList = metric === 'alpha' ? topAlpha : topLate;
  const maxVal =
    activeList.length > 0
      ? Math.max(...activeList.map((r) => (metric === 'alpha' ? r.alpha : r.terlambat)), 1)
      : 1;

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {metric === 'alpha' ? (
            <AlertTriangle className="h-4 w-4 text-red-600" />
          ) : (
            <Clock className="h-4 w-4 text-amber-600" />
          )}
          <h2 className="font-display text-sm font-bold text-slate-900">
            Siswa Perlu Perhatian
          </h2>
        </div>

        <div className="flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setMetric('alpha')}
            className={`rounded-md px-2 py-1 transition ${
              metric === 'alpha' ? 'bg-red-600 text-white' : 'text-slate-600'
            }`}
          >
            Alpha ({topAlpha.length})
          </button>
          <button
            type="button"
            onClick={() => setMetric('terlambat')}
            className={`rounded-md px-2 py-1 transition ${
              metric === 'terlambat' ? 'bg-amber-500 text-slate-950' : 'text-slate-600'
            }`}
          >
            Telat ({topLate.length})
          </button>
        </div>
      </div>

      {activeList.length === 0 ? (
        <p className="mt-3 rounded-xl bg-emerald-50 px-3.5 py-3 text-center text-xs font-semibold text-emerald-800">
          {metric === 'alpha'
            ? 'Bagus! Tidak ada siswa alpha pada periode ini.'
            : 'Bagus! Tidak ada keterlambatan pada periode ini.'}
        </p>
      ) : (
        <div className="mt-3.5 space-y-3">
          {activeList.map((r, idx) => {
            const val = metric === 'alpha' ? r.alpha : r.terlambat;
            const widthPct = Math.max(12, Math.round((val / maxVal) * 100));
            return (
              <div key={r.student_id}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${
                        metric === 'alpha'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="truncate font-bold text-slate-900">{r.name}</span>
                    <span className="shrink-0 text-[11px] text-slate-500">{r.class_name}</span>
                  </div>
                  <span
                    className={`shrink-0 font-display font-extrabold tabular-nums ${
                      metric === 'alpha' ? 'text-red-700' : 'text-amber-700'
                    }`}
                  >
                    {val}x
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${
                      metric === 'alpha' ? 'bg-red-500' : 'bg-amber-500'
                    }`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
