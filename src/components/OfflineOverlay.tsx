import { useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';

interface OfflineOverlayProps {
  onRetry: () => Promise<boolean>;
}

export function OfflineOverlay({ onRetry }: OfflineOverlayProps) {
  const [checking, setChecking] = useState(false);
  const [stillOfflineMsg, setStillOfflineMsg] = useState(false);

  async function handleRetry() {
    if (checking) return;
    setChecking(true);
    setStillOfflineMsg(false);
    const connected = await onRetry();
    setChecking(false);
    if (!connected) {
      setStillOfflineMsg(true);
    }
  }

  return (
    <div className="animate-sheet-up absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#F6F8FC] px-7 text-center">
      <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl bg-white shadow-sm ring-1 ring-slate-200">
        <img
          src="/logo.png"
          alt="Logo"
          className="h-14 w-14 object-contain opacity-90"
        />
        <span className="absolute -right-2 -bottom-2 flex h-10 w-10 items-center justify-center rounded-2xl bg-red-600 text-white shadow-md ring-4 ring-[#F6F8FC]">
          <WifiOff className="h-5 w-5" />
        </span>
      </div>

      <h2 className="font-display mt-6 text-xl font-extrabold text-slate-900">
        Tidak Ada Koneksi Internet
      </h2>
      <p className="mt-2 max-w-[300px] text-xs leading-relaxed text-slate-600">
        Harap sambungkan perangkat Anda ke <strong>Wi-Fi</strong> atau{' '}
        <strong>data seluler</strong>. Aplikasi ini membutuhkan koneksi internet
        untuk mencatat dan memuat data absensi.
      </p>

      {stillOfflineMsg && (
        <p className="mt-3 rounded-xl bg-red-50 px-3.5 py-2 text-[11px] font-bold text-red-700 ring-1 ring-red-200">
          Jaringan masih terputus. Periksa sinyal atau Wi-Fi Anda lalu coba lagi.
        </p>
      )}

      <button
        type="button"
        disabled={checking}
        onClick={() => void handleRetry()}
        className="mt-6 flex h-12 w-full max-w-[240px] items-center justify-center gap-2 rounded-xl bg-blue-700 text-sm font-bold text-white transition hover:bg-blue-800 active:scale-[0.98] disabled:bg-blue-400"
      >
        <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
        {checking ? 'Memeriksa Jaringan...' : 'Coba Lagi'}
      </button>
    </div>
  );
}
