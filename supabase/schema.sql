-- Skema Database Absensi Siswa QR (Supabase / PostgreSQL)
-- Jalankan seluruh file ini di Supabase Dashboard -> SQL Editor

create extension if not exists pgcrypto;

create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- 1. profiles
create table if not exists profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  name       text not null,
  role       text not null check (role in ('admin','pengawas')),
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Helper functions for RLS
create or replace function is_staff() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from profiles where id = auth.uid() and is_active
  )
$$;

create or replace function is_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from profiles
    where id = auth.uid() and role = 'admin' and is_active
  )
$$;

-- 3. students
create table if not exists students (
  id          uuid primary key default gen_random_uuid(),
  nis         text not null unique,
  name        text not null,
  class_name  text not null,
  qr_token    text not null unique
              default encode(gen_random_bytes(16), 'hex'),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists students_class_idx on students (class_name) where is_active;

drop trigger if exists students_updated_at on students;
create trigger students_updated_at before update on students
  for each row execute function set_updated_at();

-- 4. attendance
create table if not exists attendance (
  id          uuid primary key,
  student_id  uuid not null references students(id),
  date        date not null,
  scanned_at  timestamptz not null,
  status      text not null default 'hadir'
              check (status in ('hadir','terlambat','izin','sakit')),
  source      text not null default 'scan'
              check (source in ('scan','manual')),
  note        text,
  scanned_by  uuid references auth.users(id),
  updated_by  uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (student_id, date)
);

create index if not exists attendance_date_idx on attendance (date);
create index if not exists attendance_student_date_idx on attendance (student_id, date);

drop trigger if exists attendance_updated_at on attendance;
create trigger attendance_updated_at before update on attendance
  for each row execute function set_updated_at();

-- 5. unregistered_scans
create table if not exists unregistered_scans (
  id          uuid primary key,
  raw_value   text,
  note        text,
  scanned_by  uuid not null references auth.users(id),
  scanned_at  timestamptz not null,
  resolved    boolean not null default false,
  resolved_by uuid references auth.users(id),
  resolved_at timestamptz,
  student_id  uuid references students(id)
);

create index if not exists unregistered_open_idx on unregistered_scans (resolved, scanned_at);

-- 6. school_days
create table if not exists school_days (
  date         date primary key,
  is_effective boolean not null default true,
  note         text
);

-- 7. settings (single row)
create table if not exists settings (
  id            boolean primary key default true check (id),
  school_name   text,
  late_after    time not null default '07:00',
  checkout_time time not null default '14:00',
  timezone      text not null default 'Asia/Jakarta'
);
alter table settings add column if not exists checkout_time time not null default '14:00';
insert into settings (id, school_name, late_after, checkout_time, timezone)
values (true, 'Pondok Pesantren Ainul Huda', '07:00', '14:00', 'Asia/Jakarta')
on conflict (id) do nothing;

-- 8. Grants untuk role authenticated (wajib agar RLS bisa bekerja)
grant usage on schema public to authenticated;
grant select, insert, update, delete on table
  profiles, students, attendance, unregistered_scans, school_days, settings
  to authenticated;
grant execute on function is_staff(), is_admin() to authenticated;

-- 9. Row Level Security
alter table profiles           enable row level security;
alter table students           enable row level security;
alter table attendance         enable row level security;
alter table unregistered_scans enable row level security;
alter table school_days        enable row level security;
alter table settings           enable row level security;

-- Drop existing policies if re-running
drop policy if exists "profil: baca sendiri atau admin" on profiles;
drop policy if exists "profil: admin kelola" on profiles;
drop policy if exists "siswa: staff baca" on students;
drop policy if exists "siswa: admin kelola" on students;
drop policy if exists "absen: admin baca semua" on attendance;
drop policy if exists "absen: pengawas baca scan sendiri" on attendance;
drop policy if exists "absen: staff catat scan" on attendance;
drop policy if exists "absen: admin ubah" on attendance;
drop policy if exists "absen: admin hapus" on attendance;
drop policy if exists "laporan: staff buat" on unregistered_scans;
drop policy if exists "laporan: admin kelola" on unregistered_scans;
drop policy if exists "hari efektif: staff baca" on school_days;
drop policy if exists "hari efektif: admin kelola" on school_days;
drop policy if exists "setting: staff baca" on settings;
drop policy if exists "setting: admin kelola" on settings;

create policy "profil: baca sendiri atau admin" on profiles
  for select to authenticated using (id = auth.uid() or is_admin());
create policy "profil: admin kelola" on profiles
  for all to authenticated using (is_admin()) with check (is_admin());

create policy "siswa: staff baca" on students
  for select to authenticated using (is_staff());
create policy "siswa: admin kelola" on students
  for all to authenticated using (is_admin()) with check (is_admin());

create policy "absen: admin baca semua" on attendance
  for select to authenticated using (is_admin());
create policy "absen: pengawas baca scan sendiri" on attendance
  for select to authenticated using (scanned_by = auth.uid());
create policy "absen: staff catat scan" on attendance
  for insert to authenticated
  with check (
    is_staff()
    and scanned_by = auth.uid()
    and (
      is_admin()
      or (source = 'scan' and status in ('hadir','terlambat'))
      or (source = 'manual' and status in ('izin','sakit'))
    )
  );
create policy "absen: admin ubah" on attendance
  for update to authenticated using (is_admin()) with check (is_admin());
create policy "absen: admin hapus" on attendance
  for delete to authenticated using (is_admin());

create policy "laporan: staff buat" on unregistered_scans
  for insert to authenticated
  with check (is_staff() and scanned_by = auth.uid());
create policy "laporan: admin kelola" on unregistered_scans
  for all to authenticated using (is_admin()) with check (is_admin());

create policy "hari efektif: staff baca" on school_days
  for select to authenticated using (is_staff());
create policy "hari efektif: admin kelola" on school_days
  for all to authenticated using (is_admin()) with check (is_admin());

create policy "setting: staff baca" on settings
  for select to authenticated using (is_staff());
create policy "setting: admin kelola" on settings
  for all to authenticated using (is_admin()) with check (is_admin());

-- 9. RPC Rekap
create or replace function rekap_periode(p_from date, p_to date)
returns table (
  student_id uuid, nis text, name text, class_name text,
  hadir int, terlambat int, izin int, sakit int, alpha int,
  hari_efektif int, persen_hadir numeric
)
language sql stable security invoker as $$
  with cfg as (
    select
      (now() at time zone 'Asia/Jakarta')::date as today_wib,
      (now() at time zone 'Asia/Jakarta')::time as now_time_wib,
      coalesce((select checkout_time from settings where id = true), '14:00'::time) as checkout_time
  ),
  bounds as (
    select
      case
        when now_time_wib >= checkout_time then least(p_to, today_wib)
        else least(p_to, today_wib - 1)
      end as alpha_cutoff_date
    from cfg
  ),
  active_days as (
    select distinct a.date
    from attendance a
    cross join bounds b
    left join school_days sd on sd.date = a.date
    where a.date between p_from and b.alpha_cutoff_date
      and b.alpha_cutoff_date >= p_from
      and coalesce(sd.is_effective, extract(isodow from a.date) <> 5)
  ),
  eff as (
    select count(*)::int as n from active_days
  )
  select
    s.id, s.nis, s.name, s.class_name,
    count(a.id) filter (where a.status = 'hadir')::int,
    count(a.id) filter (where a.status = 'terlambat')::int,
    count(a.id) filter (where a.status = 'izin')::int,
    count(a.id) filter (where a.status = 'sakit')::int,
    greatest((select n from eff) - count(a.id) filter (where a.date in (select date from active_days))::int, 0),
    (select n from eff),
    case when (select n from eff) = 0 then 0
         else round(100.0 * count(a.id) filter (where a.status in ('hadir','terlambat'))
                    / (select n from eff), 1) end
  from students s
  left join attendance a
    on a.student_id = s.id and a.date between p_from and p_to
  where s.is_active
  group by s.id, s.nis, s.name, s.class_name
  order by s.class_name, s.name
$$;

create or replace function rekap_harian(p_date date)
returns table (
  student_id uuid, nis text, name text, class_name text,
  status text, scanned_at timestamptz
)
language sql stable security invoker as $$
  select s.id, s.nis, s.name, s.class_name,
         coalesce(a.status, 'belum') as status, a.scanned_at
  from students s
  left join attendance a on a.student_id = s.id and a.date = p_date
  where s.is_active
  order by s.class_name, s.name
$$;

grant execute on function rekap_periode(date, date) to authenticated;
grant execute on function rekap_harian(date) to authenticated;
