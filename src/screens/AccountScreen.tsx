import { useState } from 'react';
import {
  CheckCircle2,
  LogOut,
  RefreshCw,
  Shield,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { StaffProfile } from '../types';

interface AccountScreenProps {
  user: StaffProfile;
  schoolName: string;
  activeStudentsCount: number;
  isOnline: boolean;
  onRefreshData: () => Promise<void>;
  onLogout: () => void;
}

export function AccountScreen({
  user,
  schoolName,
  activeStudentsCount,
  isOnline,
  onRefreshData,
  onLogout,
}: AccountScreenProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [refreshed, setRefreshed] = useState(false);

  async function handleRefresh() {
    if (!isOnline) return;
    setRefreshing(true);
    await onRefreshData();
    setRefreshing(false);
    setRefreshed(true);
    window.setTimeout(() => setRefreshed(false), 2400);
  }

  return (
    <div className="min-h-full bg-[#F6F8FC] pb-8">
      <div className="border-b border-slate-200/80 bg-white px-5 pt-6 pb-5">
        <div className="flex items-center gap-3.5">
          <div className="flex h-13 w-13 items-center justify-center rounded-2xl bg-blue-700 font-display text-lg font-extrabold text-white">
            {user.name
              .split(' ')
              .slice(0, 2)
              .map((w) => w[0])
              .join('')}
          </div>
          <div className="min-w-0">
            <h1 className="font-display truncate text-lg font-extrabold text-slate-900">
              {user.name}
            </h1>
            {user.email && <p className="truncate text-xs text-slate-500">{user.email}</p>}
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-800">
              <Shield className="h-3 w-3" />
              {user.role === 'admin' ? 'Admin' : 'Pengawas'}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-4 px-4 pt-5">
        {/* Connection & Data Status */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-slate-900">
              Status Koneksi &amp; Data
            </h2>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                isOnline ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
              }`}
            >
              {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {isOnline ? 'Online' : 'Tidak ada internet'}
            </span>
          </div>

          <div className="mt-3.5 flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
            <span className="flex items-center gap-2 font-medium text-slate-600">
              <Users className="h-4 w-4 text-blue-600" />
              Total siswa aktif terdaftar
            </span>
            <span className="font-bold text-slate-900 tabular-nums">
              {activeStudentsCount} siswa
            </span>
          </div>

          <button
            type="button"
            disabled={!isOnline || refreshing}
            onClick={() => void handleRefresh()}
            className="mt-3.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50"
          >
            {refreshed ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Data Terbaru Dimuat
              </>
            ) : (
              <>
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Segarkan Data Siswa
              </>
            )}
          </button>
        </div>

        {/* App Info */}
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
          <div className="flex items-center justify-between py-1.5">
            <span>Sekolah</span>
            <span className="font-bold text-slate-900">{schoolName}</span>
          </div>
          <div className="flex justify-between border-t border-slate-100 py-1.5">
            <span>Zona Waktu</span>
            <span className="font-bold text-slate-900">Asia/Jakarta (WIB)</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 text-sm font-bold text-red-700 transition hover:bg-red-100 active:scale-[0.99]"
        >
          <LogOut className="h-4 w-4" />
          Keluar Akun
        </button>
      </div>
    </div>
  );
}
