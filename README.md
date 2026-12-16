<p align="center">
  <img src="public/logo.png" alt="Logo Pondok Pesantren Ainul Huda" width="96" />
</p>

<h1 align="center">Absensi Ainul Huda</h1>

<p align="center">
  <strong>Aplikasi Absensi Siswa / Santri Berbasis QR Code (Android APK &amp; Web)</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Status-Early%20Access%20(Beta)-F59E0B?style=flat" alt="Status: Early Access (Beta)" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache%202.0-blue.svg" alt="License: Apache 2.0" /></a>
  <img src="https://img.shields.io/badge/Platform-Android%20(Capacitor)-3DDC84?logo=android&logoColor=white" alt="Android Capacitor" />
  <img src="https://img.shields.io/badge/Frontend-React%20%2B%20TypeScript%20%2B%20Vite-1D4ED8" alt="React TypeScript Vite" />
  <img src="https://img.shields.io/badge/Backend-Supabase%20(PostgreSQL%20%2B%20RLS)-3ECF8E?logo=supabase&logoColor=white" alt="Supabase" />
</p>

---

> [!WARNING]
> **Status Rilis: Early Access / Beta (`v0.1`)**
>
> Aplikasi ini saat ini masih dalam tahap **Early Access (Beta)** dan uji coba lapangan. Tampilan, alur fitur, maupun skema database masih dapat mengalami penyesuaian sebelum rilis stabil `v1.0`. Masukan dan laporan bug sangat diterima melalui tab **Issues**.

> [!IMPORTANT]
> **Pemberitahuan Penggunaan & Database (Wajib Dibaca)**
>
> Rilis APK / build resmi dari repositori ini **terhubung langsung ke database internal Pondok Pesantren Ainul Huda** dan hanya dapat diakses oleh akun petugas yang terdaftar.
>
> Apabila Anda ingin menggunakan aplikasi ini untuk sekolah, madrasah, atau pesantren Anda sendiri, **Anda wajib melakukan fork / clone dan melakukan build ulang sendiri** menggunakan project **Supabase** serta konfigurasi lingkungan (`.env.local` / GitHub Secrets) milik lembaga Anda masing-masing.

---

## Ringkasan

**Absensi Ainul Huda** adalah aplikasi absensi kehadiran siswa/santri berbasis kartu QR yang dirancang ringan untuk perangkat Android entry-level dan cepat digunakan di gerbang sekolah (`< 2 detik` per siswa).

Siswa cukup menunjukkan kartu QR kepada **Pengawas** tanpa perlu memiliki akun. Data kehadiran langsung tercatat real-time ke **Supabase**, lengkap dengan pencegahan scan ganda, bunyi notifikasi scanner, dan rekap otomatis. *(Aplikasi saat ini berjalan dalam mode **online** dan membutuhkan koneksi internet.)*

---

## Fitur Utama

### Peran Pengawas
- **Scan QR Otomatis:** Layar kamera penuh dengan deteksi otomatis (`qr-scanner`), dukungan senter, pindah kamera depan/belakang, scan dari gambar QR, serta tombol **Suara / Senyap** dengan bunyi scanner nyaring dan getar.
- **Anti-Ganda Harian:** Mencegah pencatatan ganda pada siswa yang sama di hari yang sama.
- **Catat Sakit / Izin:** Input keterangan siswa sakit atau izin langsung dari aplikasi pengawas lengkap dengan catatan.
- **Laporan Siswa Tak Terdata:** Lapor cepat siswa yang kartunya tidak dikenal atau lupa membawa kartu ke antrean Admin.
- **Navigasi Aman Android:** Penanganan tombol *Back* Android via `@capacitor/app` (tutup modal/sheet → kembali ke tab utama → tekan 2× untuk keluar).

### Peran Admin
- **Rekap Harian & Bulanan + Grafik Analitik:**
  - Filter tanggal harian, navigasi bulan sebelumnya, serta rentang tanggal custom.
  - Grafik Donut komposisi kehadiran, grafik perbandingan kehadiran per kelas, serta ranking **Top Siswa Alpha & Terlambat Terbanyak**.
  - **Aturan Alpha Cerdas:** Hari tanpa aktivitas absensi sama sekali dibiarkan kosong (tidak memicu Alpha otomatis); Alpha otomatis aktif hanya pada hari berjalan yang sudah memiliki absensi dan melewati **Jam Pulang**.
  - Koreksi status absensi manual (*Hadir, Terlambat, Izin, Sakit*) disertai catatan.
- **Export Laporan Sekolah Lengkap (Bekerja di Web & Android APK):**
  - **Excel Multi-Sheet Ber-Styling (`.xlsx` via ExcelJS):** 3 sheet rapi (*Ringkasan & Top Alpha*, *Rekap Per Siswa + Status Pembinaan*, dan *Rekap Per Kelas*) lengkap dengan kop biru resmi, kartu KPI berwarna, zebra striping, pewarnaan status/Alpha, grafik bar visual, freeze header, dan AutoFilter.
  - **Laporan Resmi PDF + Grafik (`jsPDF`):** Siap simpan/bagikan/cetak di HP Android berkop logo lembaga, grafik vektor kelas & Top Alpha, tabel multi-halaman, dan kolom tanda tangan.
  - **CSV Ringan (`.csv`).**
- **Manajemen Siswa & Cetak Kartu QR A4 Siap Gunting:**
  - Tambah, ubah status aktif/nonaktif, dan regenerasi token QR acak bila kartu hilang.
  - Import massal siswa dari **Excel / CSV** (`nis`, `name`, `class_name`) dengan pratinjau validasi sebelum disimpan.
  - Generate **PDF Kartu ID QR A4** (`9 kartu/A4` vertikal atau `8 kartu/A4` horizontal) lengkap dengan logo lembaga dan garis putus-putus siap gunting.
- **Pengaturan Sekolah:**
  - Nama lembaga, **Batas Terlambat**, dan **Jam Pulang** dalam format **24 jam (WIB)**.
  - Kalender **Hari Efektif Sekolah** (default otomatis **Libur Jum'at**, mendukung pengecualian hari libur nasional & generator bulanan).
  - Manajemen akun pengawas langsung dari aplikasi.

---

## Tech Stack

| Lapisan | Teknologi |
|---|---|
| UI & Framework | React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons |
| Pembungkus Android | Capacitor 9 (`@capacitor/android`, `@capacitor/app`, `@capacitor/preferences`, plugin native `FileExportPlugin`) |
| QR Scanner & Generator | `qr-scanner`, `qrcode` |
| Backend & Database | Supabase (PostgreSQL, Auth, Row Level Security, RPC) |
| Export PDF & Excel | `jsPDF`, `ExcelJS`, SheetJS (`xlsx` untuk import) |
| CI/CD Build APK | GitHub Actions (cloud build tanpa Android Studio lokal) |

---

## Panduan Self-Host & Build Ulang Sendiri

Ikuti langkah berikut untuk menjalankan aplikasi ini dengan database milik lembaga Anda sendiri:

### 1. Clone Repositori & Pasang Dependensi

```bash
git clone https://github.com/<username-anda>/<repo-anda>.git
cd <repo-anda>
npm install
```

### 2. Siapkan Database Supabase

1. Buat project baru di [Supabase](https://supabase.com/).
2. Buka **SQL Editor**, lalu jalankan seluruh isi file [`supabase/schema.sql`](supabase/schema.sql).
3. Di menu **Authentication → Sign In / Providers → Email**:
   - Matikan **Confirm email** bila ingin akun pengawas yang dibuat Admin langsung aktif tanpa verifikasi email.
4. Buat akun **Admin pertama** di **Authentication → Users → Add user**, lalu daftarkan perannya di SQL Editor:
   ```sql
   insert into profiles (id, name, role)
   values ('<UUID-USER-ADMIN>', 'Admin Sekolah', 'admin');
   ```

### 3. Konfigurasi Environment Lokal

Salin file `.env.example` menjadi `.env.local`:

```bash
cp .env.example .env.local
```

Isi dengan kredensial project Supabase Anda:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key-here
```

> **Catatan:** Jangan pernah memasukkan `service_role` key ke klien/APK dan jangan pernah meng-commit `.env.local` ke Git.

### 4. Sesuaikan Identitas Lembaga (Opsional)

- Ganti logo lembaga di `public/logo.png` (untuk mengganti ikon launcher Android, jalankan `@capacitor/assets generate --android`).
- Ubah `appId` dan `appName` di [`capacitor.config.ts`](capacitor.config.ts) agar unik untuk lembaga Anda.
- Jalankan server pengembangan lokal:
  ```bash
  npm run dev
  ```

### 5. Build APK Android Otomatis via GitHub Actions

Repositori ini sudah dilengkapi workflow [`.github/workflows/build-android.yml`](.github/workflows/build-android.yml) untuk mem-build APK di cloud:

1. Buka repositori GitHub Anda → **Settings → Secrets and variables → Actions**.
2. Tambahkan 2 **Repository Secrets** wajib:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. *(Opsional, untuk build `release` bertanda tangan)* Tambahkan juga:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
4. Push ke branch `main` atau jalankan manual lewat tab **Actions → Build Android APK → Run workflow**.
5. Unduh file `.apk` dari bagian **Artifacts** setelah build selesai.

---

## Keamanan

- **Row Level Security (RLS)** aktif di seluruh tabel Supabase (`profiles`, `students`, `attendance`, `unregistered_scans`, `school_days`, `settings`).
- **Token QR Acak:** Isi QR menggunakan `qr_token` 32 karakter hex acak, bukan NIS atau ID urut, sehingga tidak mudah ditebak.
- **Pemisahan Hak Akses:** Pengawas hanya dapat mencatat scan `hadir`/`terlambat`, mencatat `sakit`/`izin`, dan membuat laporan tak terdata; pengawas tidak dapat mengubah/menghapus catatan absensi maupun melihat rekap penuh seluruh siswa.

---

## Lisensi

Project ini dilisensikan di bawah **Apache License 2.0**. Lihat file [`LICENSE`](LICENSE) untuk detail lengkap.

Hak cipta © 2026 **Pondok Pesantren Ainul Huda**. Anda bebas menggunakan, memodifikasi, dan mendistribusikan ulang kode sumber ini sesuai ketentuan lisensi Apache 2.0 dengan menggunakan infrastruktur/database milik Anda sendiri.
