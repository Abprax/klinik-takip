-- Klinik Hasta & Hekim Takip - Supabase PostgreSQL & Private Storage Şeması
-- Bu SQL dosyasını YENİ oluşturduğunuz Supabase projesinin SQL Editor'ünde tek seferde çalıştırın.
-- Idempotenttir: tekrar çalıştırıldığında hata vermez.
-- ÖNEMLİ: Bu dosyadan SONRA mutlaka supabase_rol_sistemi.sql de çalıştırılmalıdır.
-- Ardından supabase_konsultasyon_cevap.sql (konsültasyon cevabı + kağıt fotoğrafı bağlantısı) supabase_orto.sql + supabase_orto_donem.sql (ortodonti takibi) ve supabase_cerrahi.sql (cerrahi takibi).
-- Aksi halde buradaki tek-hesap politikaları rol (yönetici/doktor) politikalarının yerine geçer.

create extension if not exists "pgcrypto";

-- 1. DOKTORLAR
create table if not exists public.doktorlar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ad_soyad text not null,
  unvan text not null default 'Dt.',
  uzmanlik text not null default 'Genel Diş Hekimi',
  renk text not null default 'teal',
  telefon text not null default '',
  aktif boolean not null default true,
  not_text text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_doktorlar_user_aktif on public.doktorlar (user_id, aktif, ad_soyad);
alter table public.doktorlar enable row level security;
drop policy if exists "doktorlar_own_all" on public.doktorlar;
create policy "doktorlar_own_all" on public.doktorlar
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 2. TARİFE (Sabit Birim Prim + Varsayılan Hasta Ücreti)
create table if not exists public.tarife (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  islem_adi text not null,
  kategori text not null default 'Diğer',
  alt_kategori text not null default '',
  birim_prim numeric not null default 0,
  hasta_ucreti numeric not null default 0,
  seans_bazli boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.tarife add column if not exists alt_kategori text not null default '';
alter table public.tarife add column if not exists hasta_ucreti numeric not null default 0;
alter table public.tarife add column if not exists seans_bazli boolean not null default false;

create index if not exists idx_tarife_user_kategori on public.tarife (user_id, kategori, islem_adi);
alter table public.tarife enable row level security;
drop policy if exists "tarife_own_all" on public.tarife;
create policy "tarife_own_all" on public.tarife
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 3. HASTALAR (Genişletilmiş Hasta Kartı + Sorumlu Doktor & Geçmişi)
create table if not exists public.hastalar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  hasta_adi text not null,
  protokol_no text not null default '',
  telefon text not null default '',
  tc_no text not null default '',
  dogum_tarihi text not null default '',
  doktor_id uuid references public.doktorlar(id) on delete set null,
  doktor_gecmisi jsonb not null default '[]'::jsonb,
  not_text text not null default '',
  created_at timestamptz not null default now()
);

alter table public.hastalar add column if not exists protokol_no text not null default '';
alter table public.hastalar add column if not exists telefon text not null default '';
alter table public.hastalar add column if not exists tc_no text not null default '';
alter table public.hastalar add column if not exists dogum_tarihi text not null default '';
alter table public.hastalar add column if not exists doktor_id uuid references public.doktorlar(id) on delete set null;
alter table public.hastalar add column if not exists doktor_gecmisi jsonb not null default '[]'::jsonb;
alter table public.hastalar add column if not exists not_text text not null default '';
-- Ortak hesap (aile / eşler): aynı anahtarı taşıyan hastalar tek ödeme kartını paylaşır.
alter table public.hastalar add column if not exists ortak_hesap text not null default '';
-- İkinci telefon / iletişim kişisi (yaşlı hastanın kızı, çocuk hastanın velisi...).
-- hatirlatma_iletisim = true ise randevu hatırlatmaları iletişim kişisine gider.
alter table public.hastalar add column if not exists telefon2 text not null default '';
alter table public.hastalar add column if not exists iletisim_kisi text not null default '';
alter table public.hastalar add column if not exists hatirlatma_iletisim boolean not null default false;

create unique index if not exists idx_hastalar_user_name_lower
  on public.hastalar (user_id, lower(hasta_adi));
create index if not exists idx_hastalar_user_doktor on public.hastalar (user_id, doktor_id);
alter table public.hastalar enable row level security;
drop policy if exists "hastalar_own_all" on public.hastalar;
create policy "hastalar_own_all" on public.hastalar
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 4. KAYITLAR (Yapılan İşlemler + Hekim + Prim + Hasta Ücreti)
create table if not exists public.kayitlar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tarih text not null,
  saat text not null default '',
  hasta text not null,
  doktor_id uuid references public.doktorlar(id) on delete set null,
  dis_no text not null default '',
  islem text not null,
  kategori text not null default '',
  adet integer not null default 1,
  birim_prim numeric not null default 0,
  toplam_prim numeric not null default 0,
  birim_ucret numeric not null default 0,
  toplam_ucret numeric not null default 0,
  not_text text not null default '',
  teslim_durumu text not null default '',
  simantasyon_durumu text not null default '',
  created_at timestamptz not null default now()
);

alter table public.kayitlar add column if not exists doktor_id uuid references public.doktorlar(id) on delete set null;
alter table public.kayitlar add column if not exists kategori text not null default '';
alter table public.kayitlar add column if not exists birim_ucret numeric not null default 0;
alter table public.kayitlar add column if not exists toplam_ucret numeric not null default 0;

create index if not exists idx_kayitlar_user_tarih on public.kayitlar (user_id, tarih);
create index if not exists idx_kayitlar_user_doktor_tarih on public.kayitlar (user_id, doktor_id, tarih);
create index if not exists idx_kayitlar_user_hasta on public.kayitlar (user_id, lower(hasta));
alter table public.kayitlar enable row level security;
drop policy if exists "kayitlar_own_all" on public.kayitlar;
create policy "kayitlar_own_all" on public.kayitlar
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 5. ÖDEMELER (Hasta Ödeme Kartı / Cari & Tahsilat Takibi)
create table if not exists public.odemeler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  hasta text not null,
  doktor_id uuid references public.doktorlar(id) on delete set null,
  tarih text not null,
  toplam_tutar numeric not null default 0,
  tutar numeric not null default 0,
  odeme_yontemi text not null default 'Nakit',
  aciklama text not null default '',
  created_at timestamptz not null default now()
);

alter table public.odemeler add column if not exists toplam_tutar numeric not null default 0;
-- Tarihi tam bilinmeyen ödemeler: `tarih` aralığın başı, `tarih_bitis` sonu (boşsa tarih kesin).
alter table public.odemeler add column if not exists tarih_bitis text not null default '';

create index if not exists idx_odemeler_user_hasta on public.odemeler (user_id, lower(hasta));
create index if not exists idx_odemeler_user_tarih on public.odemeler (user_id, tarih);
alter table public.odemeler enable row level security;
drop policy if exists "odemeler_own_all" on public.odemeler;
create policy "odemeler_own_all" on public.odemeler
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 6. TEDAVİ PLANLARI (Muayene Sonrası Yapılacak İşlemler)
create table if not exists public.tedavi_planlari (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  hasta text not null,
  doktor_id uuid references public.doktorlar(id) on delete set null,
  tarih text not null default '',
  dis_no text not null default '',
  islem text not null,
  adet integer not null default 1,
  birim_ucret numeric not null default 0,
  toplam_ucret numeric not null default 0,
  durum text not null default 'Planlandı' check (durum in ('Planlandı', 'Onaylandı', 'Tamamlandı', 'İptal')),
  not_text text not null default '',
  tamamlanan_kayit_id uuid references public.kayitlar(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_tedavi_planlari_user_hasta on public.tedavi_planlari (user_id, lower(hasta));
alter table public.tedavi_planlari enable row level security;
drop policy if exists "tedavi_planlari_own_all" on public.tedavi_planlari;
create policy "tedavi_planlari_own_all" on public.tedavi_planlari
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 7. VARDİYALAR (Doktor Bazlı Günlük Vardiya)
create table if not exists public.vardiyalar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tarih text not null,
  doktor_id uuid references public.doktorlar(id) on delete cascade,
  doktor_key text not null default '',
  vardiya_tipi text not null,
  not_text text not null default '',
  unique (user_id, tarih, doktor_key)
);

alter table public.vardiyalar enable row level security;
drop policy if exists "vardiyalar_own_all" on public.vardiyalar;
create policy "vardiyalar_own_all" on public.vardiyalar
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 8. RANDEVULAR (Doktor Bazlı Randevu Takvimi)
create table if not exists public.randevular (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tarih text not null,
  baslangic_saati text not null,
  bitis_saati text not null default '',
  hasta text not null,
  doktor_id uuid references public.doktorlar(id) on delete set null,
  dis_no text not null default '',
  islem text not null,
  durum text not null default 'Planlandı',
  not_text text not null default '',
  created_at timestamptz not null default now()
);

alter table public.randevular add column if not exists doktor_id uuid references public.doktorlar(id) on delete set null;

create index if not exists idx_randevular_user_tarih on public.randevular (user_id, tarih);
create index if not exists idx_randevular_user_doktor_tarih on public.randevular (user_id, doktor_id, tarih);
alter table public.randevular enable row level security;
drop policy if exists "randevular_own_all" on public.randevular;
create policy "randevular_own_all" on public.randevular
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 9. FİLMLER (Radyografi Arşivi - Modüler Storage + Google Drive Hazır)
create table if not exists public.filmler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  hasta text not null,
  doktor_id uuid references public.doktorlar(id) on delete set null,
  film_tarihi text not null,
  film_saati text not null default '',
  film_turu text not null default 'Panoramik',
  dis_no text not null default '',
  not_text text not null default '',
  storage_provider text not null default 'supabase',
  storage_path text not null,
  thumb_path text not null default '',
  drive_file_id text not null default '',
  created_at timestamptz not null default now()
);

alter table public.filmler add column if not exists doktor_id uuid references public.doktorlar(id) on delete set null;
alter table public.filmler add column if not exists storage_provider text not null default 'supabase';
alter table public.filmler add column if not exists film_saati text not null default '';
alter table public.filmler add column if not exists thumb_path text not null default '';
alter table public.filmler add column if not exists drive_file_id text not null default '';

create index if not exists idx_filmler_user_hasta on public.filmler (user_id, hasta);
alter table public.filmler enable row level security;
drop policy if exists "filmler_own_all" on public.filmler;
create policy "filmler_own_all" on public.filmler
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 10. ÖZEL STORAGE BUCKET (hasta-filmleri)
insert into storage.buckets (id, name, public)
values ('hasta-filmleri', 'hasta-filmleri', false)
on conflict (id) do nothing;

-- Güvenlik: bucket gizli kalsın, yalnızca görsel kabul etsin ve dosya boyutu sınırlı olsun
-- (uygulama tüm filmleri istemcide JPEG'e sıkıştırır; 15 MB fazlasıyla yeterlidir).
update storage.buckets
set public = false,
    file_size_limit = 15728640,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'hasta-filmleri';

drop policy if exists "hasta_filmleri_select_own" on storage.objects;
create policy "hasta_filmleri_select_own" on storage.objects
  for select using (
    bucket_id = 'hasta-filmleri'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "hasta_filmleri_insert_own" on storage.objects;
create policy "hasta_filmleri_insert_own" on storage.objects
  for insert with check (
    bucket_id = 'hasta-filmleri'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "hasta_filmleri_delete_own" on storage.objects;
create policy "hasta_filmleri_delete_own" on storage.objects
  for delete using (
    bucket_id = 'hasta-filmleri'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- 11. NOTLAR (Mantar Pano)
create table if not exists public.notlar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  doktor_id uuid references public.doktorlar(id) on delete set null,
  baslik text not null default '',
  icerik text not null,
  tarih text not null default '',
  renk text not null default 'yellow',
  created_at timestamptz not null default now()
);

create index if not exists idx_notlar_user_created on public.notlar (user_id, created_at desc);
alter table public.notlar enable row level security;
drop policy if exists "notlar_own_all" on public.notlar;
create policy "notlar_own_all" on public.notlar
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 12. LAB İŞLERİ
create table if not exists public.lab_isleri (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  hasta text not null,
  doktor_id uuid references public.doktorlar(id) on delete set null,
  protez_turu text not null default '',
  lab text not null default '',
  yon text not null check (yon in ('giden', 'gelen')),
  durum text not null check (durum in ('gitti', 'bekleniyor', 'geldi')),
  is_adi text not null,
  dis_no text not null default '',
  renk text not null default '',
  not_text text not null default '',
  tarih text not null default '',
  kaynak_id uuid references public.lab_isleri(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_lab_isleri_user_tarih on public.lab_isleri (user_id, tarih);
create index if not exists idx_lab_isleri_user_durum on public.lab_isleri (user_id, durum);
alter table public.lab_isleri enable row level security;
drop policy if exists "lab_isleri_own_all" on public.lab_isleri;
create policy "lab_isleri_own_all" on public.lab_isleri
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 13. REÇETE (İlaç Listesi, Reçete Presetleri, Yazılan Reçeteler)
create table if not exists public.ilaclar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ad text not null,
  etken_madde text not null default '',
  atc_kodu text not null default '',
  barkod text not null default '',
  kategori text not null default '',
  form text not null default '',
  adet integer not null default 1,
  kullanim text not null default '',
  aciklama text not null default '',
  created_at timestamptz not null default now()
);

alter table public.ilaclar add column if not exists atc_kodu text not null default '';
alter table public.ilaclar add column if not exists barkod text not null default '';

create table if not exists public.recete_presetleri (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ad text not null,
  aciklama text not null default '',
  ilaclar jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.receteler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  hasta text not null,
  doktor_id uuid references public.doktorlar(id) on delete set null,
  tarih text not null default '',
  neden text not null default '',
  ilaclar jsonb not null default '[]'::jsonb,
  not_text text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_ilaclar_user on public.ilaclar (user_id, ad);
create index if not exists idx_recete_presetleri_user on public.recete_presetleri (user_id, ad);
create index if not exists idx_receteler_user_tarih on public.receteler (user_id, tarih);
create index if not exists idx_receteler_user_hasta on public.receteler (user_id, hasta);
alter table public.ilaclar enable row level security;
alter table public.recete_presetleri enable row level security;
alter table public.receteler enable row level security;
drop policy if exists "ilaclar_own_all" on public.ilaclar;
create policy "ilaclar_own_all" on public.ilaclar
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "recete_presetleri_own_all" on public.recete_presetleri;
create policy "recete_presetleri_own_all" on public.recete_presetleri
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "receteler_own_all" on public.receteler;
create policy "receteler_own_all" on public.receteler
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 14. HASTA SAĞLIK BİLGİLERİ (Alerji, Sistemik Hastalık, Kullandığı İlaçlar)
create table if not exists public.hasta_saglik (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  hasta text not null,
  etiketler jsonb not null default '[]'::jsonb,
  kullandigi_ilaclar jsonb not null default '[]'::jsonb,
  not_text text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.hasta_saglik add column if not exists kullandigi_ilaclar jsonb not null default '[]'::jsonb;

create unique index if not exists idx_hasta_saglik_user_hasta
  on public.hasta_saglik (user_id, lower(hasta));
alter table public.hasta_saglik enable row level security;
drop policy if exists "hasta_saglik_own_all" on public.hasta_saglik;
create policy "hasta_saglik_own_all" on public.hasta_saglik
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 14a. KONSÜLTASYONLAR (Tıbbi Konsültasyon İstekleri)
create table if not exists public.konsultasyonlar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  hasta text not null,
  doktor_id uuid references public.doktorlar(id) on delete set null,
  tarih text not null default '',
  brans text not null default '',
  hastaliklar jsonb not null default '[]'::jsonb,
  ilaclar jsonb not null default '[]'::jsonb,
  islemler jsonb not null default '[]'::jsonb,
  metin text not null default '',
  not_text text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_konsultasyonlar_user_tarih on public.konsultasyonlar (user_id, tarih);
create index if not exists idx_konsultasyonlar_user_hasta on public.konsultasyonlar (user_id, lower(hasta));
alter table public.konsultasyonlar enable row level security;
drop policy if exists "konsultasyonlar_own_all" on public.konsultasyonlar;
create policy "konsultasyonlar_own_all" on public.konsultasyonlar
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 14b. YAPAY ZEKÂ KULLANIM KAYDI (api/analyze-xray kullanıcı başına kota)
-- Kullanıcı yalnızca kendi kaydını ekleyip okuyabilir; silme/güncelleme yetkisi YOKTUR
-- (aksi halde kotayı sıfırlayabilirdi).
create table if not exists public.ai_kullanim (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  islem text not null default 'analyze-xray',
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_kullanim_user_created on public.ai_kullanim (user_id, created_at desc);
alter table public.ai_kullanim enable row level security;
drop policy if exists "ai_kullanim_select_own" on public.ai_kullanim;
create policy "ai_kullanim_select_own" on public.ai_kullanim
  for select using (auth.uid() = user_id);
drop policy if exists "ai_kullanim_insert_own" on public.ai_kullanim;
create policy "ai_kullanim_insert_own" on public.ai_kullanim
  for insert with check (auth.uid() = user_id and created_at > now() - interval '1 minute');

-- 14c. HESAPLAR ARASI REFERANS KORUMASI
-- doktor_id vb. alanların yalnızca aynı hesaba ait kayıtları göstermesini zorunlu kılar.
-- (Fonksiyon SECURITY INVOKER çalışır; doktorlar tablosunun RLS'i de ayrıca uygulanır.)
-- Rol sistemi (supabase_rol_sistemi.sql) kuruluysa bu tek-hesap tanımları ATLANIR; aksi halde
-- dosyanın yeniden çalıştırılması is_own_doktor'u ve eski *_own_all politikalarını geri getirirdi.
do $guard$
declare
  t text;
begin
  if to_regclass('public.klinik_uyeleri') is not null then
    raise notice 'Rol sistemi kurulu: eski tek-hesap politikaları ve is_own_doktor atlandı.';
    return;
  end if;

  execute $f$
    create or replace function public.is_own_doktor(p_id uuid)
    returns boolean
    language sql
    stable
    security invoker
    set search_path = public
    as $b$
      select p_id is null
        or exists (select 1 from public.doktorlar d where d.id = p_id and d.user_id = auth.uid());
    $b$
  $f$;

  foreach t in array array[
    'hastalar', 'kayitlar', 'odemeler', 'tedavi_planlari', 'vardiyalar',
    'randevular', 'filmler', 'notlar', 'lab_isleri', 'receteler', 'konsultasyonlar'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_own_all', t);
    execute format(
      'create policy %I on public.%I for all using (auth.uid() = user_id) '
      'with check (auth.uid() = user_id and public.is_own_doktor(doktor_id))',
      t || '_own_all', t
    );
  end loop;

  drop policy if exists "tedavi_planlari_own_all" on public.tedavi_planlari;
  create policy "tedavi_planlari_own_all" on public.tedavi_planlari
    for all using (auth.uid() = user_id)
    with check (
      auth.uid() = user_id
      and public.is_own_doktor(doktor_id)
      and (
        tamamlanan_kayit_id is null
        or exists (select 1 from public.kayitlar k where k.id = tamamlanan_kayit_id and k.user_id = auth.uid())
      )
    );
end $guard$;

-- 15. TABLO YETKİLERİ (Postgres 17 / Supabase uyumluluğu)
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public
  grant usage, select on sequences to authenticated, service_role;
-- Klinik üyeliği yalnızca sunucu tarafında (doktor-hesap Edge Function, service role) yazılır
do $$ begin
  if to_regclass('public.klinik_uyeleri') is not null then
    revoke insert, update, delete on public.klinik_uyeleri from anon, authenticated;
  end if;
end $$;

-- 16. WHATSAPP FİLM GELEN KUTUSU (Otomatik Eşleşmeyen / Yeni Hastalar & Realtime Onay)
create table if not exists public.film_gelen_kutusu (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  wa_message_id text not null default '',
  wa_group_name text not null default '',
  wa_sender text not null default '',
  raw_caption text not null default '',
  parsed_name text not null default '',
  parsed_note text not null default '',
  film_turu text not null default 'Panoramik',
  dis_no text not null default '',
  film_tarihi text not null,
  film_saati text not null default '',
  storage_provider text not null default 'supabase',
  storage_path text not null,
  thumb_path text not null default '',
  suggested_patient text not null default '',
  match_confidence numeric not null default 0,
  match_candidates jsonb not null default '[]'::jsonb,
  durum text not null default 'bekliyor' check (durum in ('bekliyor', 'onaylandi', 'otomatik', 'reddedildi')),
  linked_film_id uuid references public.filmler(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.film_gelen_kutusu add column if not exists thumb_path text not null default '';
alter table public.film_gelen_kutusu add column if not exists film_saati text not null default '';

create unique index if not exists idx_film_gelen_kutusu_user_wa_msg
  on public.film_gelen_kutusu (user_id, wa_message_id)
  where wa_message_id <> '';
create index if not exists idx_film_gelen_kutusu_user_durum
  on public.film_gelen_kutusu (user_id, durum, created_at desc);

alter table public.film_gelen_kutusu enable row level security;
drop policy if exists "film_gelen_kutusu_own_all" on public.film_gelen_kutusu;
create policy "film_gelen_kutusu_own_all" on public.film_gelen_kutusu
  for all using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      linked_film_id is null
      or exists (select 1 from public.filmler f where f.id = linked_film_id and f.user_id = auth.uid())
    )
  );

grant select, insert, update, delete on public.film_gelen_kutusu to authenticated, service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'film_gelen_kutusu'
  ) then
    alter publication supabase_realtime add table public.film_gelen_kutusu;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'filmler'
  ) then
    alter publication supabase_realtime add table public.filmler;
  end if;
end $$;

-- 17. WHATSAPP RANDEVU HATIRLATMA AYARLARI VE LOGLARI
-- Varsayılan KAPALI (aktif = false). Kullanıcı arayüzden açmadıkça otomatik hatırlatma gönderilmez.
create table if not exists public.wa_hatirlatma_ayarlari (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  aktif boolean not null default false,
  kanal text not null default 'baileys' check (kanal in ('baileys', 'cloud_api', 'manuel')),
  klinik_adi text not null default 'Kliniğimiz',
  onceki_saat integer not null default 24 check (onceki_saat >= 1 and onceki_saat <= 168),
  gonderim_baslangic_saati text not null default '09:00',
  gonderim_bitis_saati text not null default '20:30',
  gunluk_limit integer not null default 20 check (gunluk_limit >= 1 and gunluk_limit <= 200),
  min_aralik_sn integer not null default 60 check (min_aralik_sn >= 15 and min_aralik_sn <= 600),
  max_aralik_sn integer not null default 180 check (max_aralik_sn >= 15 and max_aralik_sn <= 900),
  sablonlar jsonb not null default '[]'::jsonb,
  kopru_durumu text not null default 'bagli_degil' check (kopru_durumu in ('bagli', 'bagli_degil', 'qr_bekliyor', 'hata')),
  kopru_son_gorulme timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id)
);

-- Köprü QR beklerken QR metnini yazar; arayüz bunu gösterir (arka planda çalışan köprü için).
alter table public.wa_hatirlatma_ayarlari add column if not exists kopru_qr text;

-- Laboratuvara günlük iş listesi (Gönderim Bekleyen + Labdan Beklenen). Varsayılan KAPALI.
-- lab_telefonlari: {"Osman Abi": "0532...", ...}; lab_bildirim_gunleri: JS getDay() değerleri (0 = Pazar).
alter table public.wa_hatirlatma_ayarlari add column if not exists lab_bildirim_aktif boolean not null default false;
alter table public.wa_hatirlatma_ayarlari add column if not exists lab_bildirim_saati text not null default '09:00';
alter table public.wa_hatirlatma_ayarlari add column if not exists lab_bildirim_gunleri jsonb not null default '[1,2,3,4,5,6]'::jsonb;
alter table public.wa_hatirlatma_ayarlari add column if not exists lab_telefonlari jsonb not null default '{}'::jsonb;

alter table public.wa_hatirlatma_ayarlari enable row level security;
drop policy if exists "wa_hatirlatma_ayarlari_own_all" on public.wa_hatirlatma_ayarlari;
create policy "wa_hatirlatma_ayarlari_own_all" on public.wa_hatirlatma_ayarlari
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update, delete on public.wa_hatirlatma_ayarlari to authenticated, service_role;

create table if not exists public.wa_hatirlatma_loglari (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  randevu_id uuid references public.randevular(id) on delete set null,
  hasta text not null,
  telefon text not null default '',
  randevu_tarihi text not null default '',
  randevu_saati text not null default '',
  doktor_adi text not null default '',
  mesaj_metni text not null default '',
  kanal text not null default 'baileys' check (kanal in ('baileys', 'cloud_api', 'manuel')),
  durum text not null default 'bekliyor' check (durum in ('bekliyor', 'gonderiliyor', 'gonderildi', 'hata', 'atlandi', 'iptal')),
  hata_mesaji text not null default '',
  wa_message_id text not null default '',
  planlanan_zaman timestamptz,
  gonderim_zamani timestamptz,
  created_at timestamptz not null default now()
);

-- Çifte gönderim önleyici: aynı randevu (tarih + saat) için tek aktif/gönderilmiş kayıt.
create unique index if not exists idx_wa_hatirlatma_unique_appt
  on public.wa_hatirlatma_loglari (user_id, randevu_id, randevu_tarihi, randevu_saati)
  where randevu_id is not null and durum in ('bekliyor', 'gonderiliyor', 'gonderildi');
-- Mesaj türü: randevu | test | lab_gunluk (otomatik lab listesi) | lab_manuel (elle gönderilen lab listesi).
alter table public.wa_hatirlatma_loglari add column if not exists tur text not null default 'randevu';
alter table public.wa_hatirlatma_loglari add column if not exists lab_adi text not null default '';
-- Otomatik lab listesi her lab için günde en fazla bir kez oluşturulur (randevu_tarihi = gün).
create unique index if not exists idx_wa_lab_gunluk_unique
  on public.wa_hatirlatma_loglari (user_id, lab_adi, randevu_tarihi)
  where tur = 'lab_gunluk';
create index if not exists idx_wa_hatirlatma_loglari_user_created
  on public.wa_hatirlatma_loglari (user_id, created_at desc);
create index if not exists idx_wa_hatirlatma_loglari_user_durum
  on public.wa_hatirlatma_loglari (user_id, durum, created_at desc);

alter table public.wa_hatirlatma_loglari enable row level security;
drop policy if exists "wa_hatirlatma_loglari_own_all" on public.wa_hatirlatma_loglari;
create policy "wa_hatirlatma_loglari_own_all" on public.wa_hatirlatma_loglari
  for all using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      randevu_id is null
      or exists (select 1 from public.randevular r where r.id = randevu_id and r.user_id = auth.uid())
    )
  );

grant select, insert, update, delete on public.wa_hatirlatma_loglari to authenticated, service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'wa_hatirlatma_ayarlari'
  ) then
    alter publication supabase_realtime add table public.wa_hatirlatma_ayarlari;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'wa_hatirlatma_loglari'
  ) then
    alter publication supabase_realtime add table public.wa_hatirlatma_loglari;
  end if;
end $$;
