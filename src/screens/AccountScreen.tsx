import { useState } from 'react';
import {
  CheckCircle2,
  Database,
  LogOut,
  RefreshCw,
  Shield,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { StaffProfile } from '../types';

interface AccountScreenProps {
  user: StaffProfile;
  schoolName: string;
  cachedStudentsCount: number;
  pendingCount: number;
  isOnline: boolean;
  isSyncing: boolean;
  onRefreshCache: () => Promise<void>;
  onSyncNow: () => void;
  onLogout: () => void;
}

export function AccountScreen({
  user,
  schoolName,
  cachedStudentsCount,
  pendingCount,
  isOnline,
  isSyncing,
  onRefreshCache,
  onSyncNow,
  onLogout,
}: AccountScreenProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [cacheRefreshed, setCacheRefreshed] = useState(false);

  async function handleRefreshCache() {
    if (!isOnline) return;
    setRefreshing(true);
    await onRefreshCache();
    setRefreshing(false);
    setCacheRefreshed(true);
    window.setTimeout(() => setCacheRefreshed(false), 2400);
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
        {/* Offline Storage & Sync Status */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-slate-900">
              Perangkat &amp; Sinkronisasi
            </h2>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                isOnline
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {isOnline ? 'Online' : 'Offline'}
            </span>
          </div>

          <div className="mt-3.5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
              <span className="flex items-center gap-2 font-medium text-slate-600">
                <Database className="h-4 w-4 text-blue-600" />
                Cache siswa lokal (IndexedDB)
              </span>
              <span className="font-bold text-slate-900 tabular-nums">
                {cachedStudentsCount} siswa
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
              <span className="font-medium text-slate-600">Antrean belum terkirim</span>
              <span
                className={`font-bold tabular-nums ${
                  pendingCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {pendingCount} data
              </span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={!isOnline || refreshing}
              onClick={handleRefreshCache}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50"
            >
              {cacheRefreshed ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Tersinkron
                </>
              ) : (
                <>
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  Segarkan Cache
                </>
              )}
            </button>
            <button
              type="button"
              disabled={!isOnline || pendingCount === 0 || isSyncing}
              onClick={onSyncNow}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-blue-700 text-xs font-bold text-white transition hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              Sinkron ({pendingCount})
            </button>
          </div>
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
