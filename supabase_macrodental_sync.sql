-- =====================================================================
-- MACRODENTAL SENKRONİZASYONU: kaynak kimlikleri + uzaktan ayar tablosu
-- =====================================================================
-- supabase_schema.sql ve supabase_rol_sistemi.sql'den SONRA çalıştırılmalıdır.
-- Tekrar çalıştırılabilir (idempotent); mevcut veriyi değiştirmez.
--
--  * Akış tek yönlüdür: MacroDental (salt okunur) -> Supabase.
--    Yazan: scripts/macrodental-sync/macrodental-sync.ps1 (klinik bilgisayarı).
--  * macrodental_id: kaynak satırın kimliği (karthasta.HASTA_ID / randevu.ROWNO).
--    Boşsa kayıt Klinik-Takip'te elle girilmiştir.
--  * macrodental_sync_config: klinik bilgisayarına dokunmadan değiştirilebilen kurallar
--    (klinik başına tek satır) ve son senkronizasyonun özeti. Yalnızca yönetici görür.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) KAYNAK KİMLİKLERİ
-- ---------------------------------------------------------------------
alter table public.hastalar add column if not exists macrodental_id text not null default '';
create unique index if not exists uq_hastalar_user_macrodental_id
  on public.hastalar (user_id, macrodental_id) where macrodental_id <> '';

alter table public.randevular add column if not exists macrodental_id text not null default '';
create unique index if not exists uq_randevular_user_macrodental_id
  on public.randevular (user_id, macrodental_id) where macrodental_id <> '';

-- ---------------------------------------------------------------------
-- 2) AYAR TABLOSU
-- ---------------------------------------------------------------------
create table if not exists public.macrodental_sync_config (
  user_id uuid primary key default public.current_klinik_id() references auth.users(id) on delete cascade,
  aktif boolean not null default true,
  -- Bu tarihten önceki hasta ve randevular aktarılmaz (YYYY-MM-DD).
  baslangic_tarihi text not null default '2026-09-01',
  -- {"DOK-2026-09-10-14-14-28-0601": "<doktor_uuid>", ...}; listede olmayan doktor çekilmez.
  doktor_eslestirme jsonb not null default '{}'::jsonb,
  son_sync_zamani timestamptz,
  son_sync_ozet jsonb not null default '{}'::jsonb,
  sync_surum text not null default '1.0.0',
  updated_at timestamptz not null default now()
);

alter table public.macrodental_sync_config enable row level security;
drop policy if exists macrodental_sync_config_sec on public.macrodental_sync_config;
drop policy if exists macrodental_sync_config_ekle on public.macrodental_sync_config;
drop policy if exists macrodental_sync_config_guncelle on public.macrodental_sync_config;
drop policy if exists macrodental_sync_config_sil on public.macrodental_sync_config;

create policy macrodental_sync_config_sec on public.macrodental_sync_config for select to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));
create policy macrodental_sync_config_ekle on public.macrodental_sync_config for insert to authenticated
  with check (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));
create policy macrodental_sync_config_guncelle on public.macrodental_sync_config for update to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()))
  with check (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));
create policy macrodental_sync_config_sil on public.macrodental_sync_config for delete to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));

revoke all on public.macrodental_sync_config from anon, authenticated;
grant select, insert, update, delete on public.macrodental_sync_config to authenticated, service_role;

notify pgrst, 'reload schema';
