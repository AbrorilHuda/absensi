import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';

interface LoginScreenProps {
  schoolName: string;
  onSupabaseLogin: (email: string, password: string) => Promise<string | null>;
}

export function LoginScreen({ schoolName, onSupabaseLogin }: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !password.trim()) {
      setError('Masukkan email dan kata sandi akun Anda.');
      return;
    }

    setError('');
    setLoading(true);
    const errMsg = await onSupabaseLogin(cleanEmail, password);
    setLoading(false);
    if (errMsg) setError(errMsg);
  }

  return (
    <div className="flex min-h-full flex-col justify-between bg-[#F6F8FC]">
      <div>
        {/* Brand Header with Real App Logo */}
        <div className="relative overflow-hidden bg-gradient-to-br from-blue-800 via-blue-700 to-blue-900 px-6 pt-12 pb-9 text-white">
          <div
            className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-white/10"
            aria-hidden="true"
          />
          <div className="relative flex items-center gap-3.5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5 shadow-sm">
              <img
                src="/logo.png"
                alt="Logo Aplikasi"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold tracking-widest text-blue-200 uppercase">
                Absensi QR Siswa
              </p>
              <h1 className="font-display truncate text-xl font-extrabold tracking-tight text-white">
                {schoolName}
              </h1>
            </div>
          </div>
          <p className="relative mt-4 text-xs leading-relaxed text-blue-100/90">
            Scan cepat kartu QR siswa, pencatatan hadir/terlambat/sakit/izin, dan rekap otomatis.
          </p>
        </div>

        <div className="px-6 pt-6">
          <h2 className="font-display text-xl font-extrabold tracking-tight text-slate-900">
            Masuk Petugas
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Gunakan akun Pengawas atau Admin yang terdaftar.
          </p>

          {!isSupabaseConfigured && (
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
              <p className="font-bold">Konfigurasi Supabase belum ditemukan</p>
              <p className="mt-1 leading-relaxed text-amber-900/90">
                Buat file <code className="rounded bg-amber-100 px-1 font-mono">.env.local</code>{' '}
                berisi <code className="font-mono">VITE_SUPABASE_URL</code> dan{' '}
                <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>, lalu restart server dev.
              </p>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-xs font-bold tracking-wide text-slate-700 uppercase"
              >
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@ainulhuda.ponpes.id"
                  className="h-12 w-full rounded-xl border border-slate-300 bg-white pr-4 pl-10 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-xs font-bold tracking-wide text-slate-700 uppercase"
              >
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="h-12 w-full rounded-xl border border-slate-300 bg-white pr-11 pl-10 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                  className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !isSupabaseConfigured}
              className="mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 text-sm font-bold text-white transition hover:bg-blue-800 active:scale-[0.99] disabled:bg-slate-300"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {loading ? 'Memverifikasi...' : 'Masuk Aplikasi'}
            </button>
          </form>
        </div>
      </div>

      <p className="px-6 py-6 text-center text-[11px] text-slate-500">
        Pendaftaran mandiri dinonaktifkan. Hubungi Admin jika belum memiliki akun.
      </p>
    </div>
  );
}
