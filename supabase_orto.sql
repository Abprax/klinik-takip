-- =====================================================================
-- ORTODONTİ TAKİBİ (1. aşama): orto hasta kartı + ödemede "Orto / Genel" ayrımı
-- =====================================================================
-- supabase_schema.sql ve supabase_rol_sistemi.sql'den SONRA çalıştırılmalıdır.
-- Tekrar çalıştırılabilir (idempotent); mevcut veriyi değiştirmez.
--
--  * orto_hastalar: hasta başına tek orto kartı. Son / sonraki kontrol tarihi işlem
--    kayıtlarından hesaplanır; buradaki son_kontrol ve sonraki_kontrol elle girilen değerlerdir.
--  * Anlaşılan ücret ve ödemeler ayrı tutulmaz: ödeme kartındaki orto_tur işaretli satırlardır.
--  * odemeler.orto_tur: '' genel · 'orto' orto (hekim primi işler)
--    · 'orto_devir' sistemden önce ödenmiş tutar (borçtan düşer, prim yazmaz).
-- =====================================================================

create table if not exists public.orto_hastalar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_klinik_id() references auth.users(id) on delete cascade,
  hasta_id uuid not null unique references public.hastalar(id) on delete cascade,
  doktor_id uuid references public.doktorlar(id) on delete set null,
  asama text not null default 'ilk_muayene'
    check (asama in ('ilk_muayene', 'on_tedavi', 'hazir', 'aktif', 'pekistirme', 'bitti', 'birakti')),
  tedavi_turu text not null default '' check (tedavi_turu in ('', 'metal', 'estetik', 'plak')),
  cene text not null default '' check (cene in ('', 'ust', 'alt', 'cift')),
  -- Çene bazlı pekiştirme: bir çene aktif tedavideyken diğeri pekiştirmede olabilir; çene başına tek seçim
  pekistirme_ust text not null default ''
    check (pekistirme_ust in ('', 'tel_plan', 'tel', 'essix_olcu', 'essix')),
  pekistirme_alt text not null default ''
    check (pekistirme_alt in ('', 'tel_plan', 'tel', 'essix_olcu', 'essix')),
  baslangic_tarihi text not null default '',
  son_kontrol text not null default '',
  sonraki_kontrol text not null default '',
  -- sonraki_kontrol girilirken bilinen son kontrol; daha yeni kontrol işlenince elle tarih geçersizleşir
  sonraki_kontrol_baz text not null default '',
  kontrol_araligi text not null default '1a' check (kontrol_araligi ~ '^[1-9][0-9]?[ha]$'),
  prim_yuzde numeric not null default 55 check (prim_yuzde >= 0 and prim_yuzde <= 100),
  not_text text not null default '',
  olusturan_id uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_orto_hastalar_user on public.orto_hastalar (user_id, asama);

-- Mevcut kurulumlar: çene bazlı pekiştirme sütunları
alter table public.orto_hastalar add column if not exists pekistirme_ust text not null default '';
alter table public.orto_hastalar add column if not exists pekistirme_alt text not null default '';
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.orto_hastalar'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%pekistirme_ust%'
  ) then
    alter table public.orto_hastalar add constraint orto_hastalar_pekistirme_ust_check
      check (pekistirme_ust in ('', 'tel_plan', 'tel', 'essix_olcu', 'essix'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.orto_hastalar'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%pekistirme_alt%'
  ) then
    alter table public.orto_hastalar add constraint orto_hastalar_pekistirme_alt_check
      check (pekistirme_alt in ('', 'tel_plan', 'tel', 'essix_olcu', 'essix'));
  end if;
end $$;

-- Çene durumu işlem kayıtlarından türetilir (Essix ölçü / teslim, lingual retainer). Kart değeri elle
-- düzeltme ya da söküm sonrası plandır; tarihi o çenenin son kaydından yeniyse geçerli olur.
alter table public.orto_hastalar add column if not exists pekistirme_ust_tarih text not null default '';
alter table public.orto_hastalar add column if not exists pekistirme_alt_tarih text not null default '';
-- Pekiştirme aşamasına geçiş günü: pekiştirmedeki "kaçıncı ay" ve kayıtsız hastada son kontrol buradan
alter table public.orto_hastalar add column if not exists pekistirme_baslangic text not null default '';
alter table public.orto_hastalar alter column prim_yuzde set default 55;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'orto_hastalar_tarih_bicim_check') then
    alter table public.orto_hastalar add constraint orto_hastalar_tarih_bicim_check check (
      baslangic_tarihi ~ '^(\d{4}-\d{2}-\d{2})?$'
      and son_kontrol ~ '^(\d{4}-\d{2}-\d{2})?$'
      and sonraki_kontrol ~ '^(\d{4}-\d{2}-\d{2})?$'
      and pekistirme_ust_tarih ~ '^(\d{4}-\d{2}-\d{2})?$'
      and pekistirme_alt_tarih ~ '^(\d{4}-\d{2}-\d{2})?$'
      and pekistirme_baslangic ~ '^(\d{4}-\d{2}-\d{2})?$'
    ) not valid;
  end if;
end $$;

alter table public.orto_hastalar enable row level security;
drop policy if exists orto_hastalar_sec on public.orto_hastalar;
drop policy if exists orto_hastalar_ekle on public.orto_hastalar;
drop policy if exists orto_hastalar_guncelle on public.orto_hastalar;
drop policy if exists orto_hastalar_sil on public.orto_hastalar;

-- Prim yüzdesi içerdiğinden tabloyu yalnızca yönetici okur; herkes orto_gorunum'dan okur.
create policy orto_hastalar_sec on public.orto_hastalar for select to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));
create policy orto_hastalar_ekle on public.orto_hastalar for insert to authenticated
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and public.is_own_doktor(doktor_id)
    and exists (select 1 from public.hastalar h where h.id = hasta_id and h.user_id = (select public.current_klinik_id()))
  );
create policy orto_hastalar_guncelle on public.orto_hastalar for update to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()))
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and public.is_own_doktor(doktor_id)
    and exists (select 1 from public.hastalar h where h.id = hasta_id and h.user_id = (select public.current_klinik_id()))
  );
create policy orto_hastalar_sil on public.orto_hastalar for delete to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));

revoke all on public.orto_hastalar from anon, authenticated;
grant select, insert, update, delete on public.orto_hastalar to authenticated, service_role;

-- Okuma görünümü: yönetici olmayanlar için başka hekimin prim yüzdesi NULL.
-- (kayitlar_gorunum gibi bilerek view sahibinin yetkisiyle çalışır; klinik filtresi WHERE'dedir.)
drop view if exists public.orto_gorunum;
create view public.orto_gorunum with (security_barrier = true) as
select
  o.id, o.hasta_id, h.hasta_adi, h.telefon, o.doktor_id, o.asama, o.tedavi_turu, o.cene,
  o.pekistirme_ust, o.pekistirme_alt, o.pekistirme_ust_tarih, o.pekistirme_alt_tarih, o.pekistirme_baslangic,
  o.baslangic_tarihi, o.son_kontrol, o.sonraki_kontrol, o.sonraki_kontrol_baz, o.kontrol_araligi,
  case when (select public.is_yonetici()) or o.doktor_id = (select public.current_doktor_id())
    then o.prim_yuzde end as prim_yuzde,
  o.not_text, o.created_at
from public.orto_hastalar o
join public.hastalar h on h.id = o.hasta_id
where o.user_id = (select public.current_klinik_id());
revoke all on public.orto_gorunum from anon, authenticated;
grant select on public.orto_gorunum to authenticated, service_role;

-- Ödeme satırı türü
alter table public.odemeler add column if not exists orto_tur text not null default '';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'odemeler_orto_tur_check') then
    alter table public.odemeler add constraint odemeler_orto_tur_check
      check (orto_tur in ('', 'orto', 'orto_devir'));
  end if;
end $$;
create index if not exists idx_odemeler_orto on public.odemeler (user_id, tarih) where orto_tur <> '';

notify pgrst, 'reload schema';
