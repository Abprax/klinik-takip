-- =====================================================================
-- Finans > Primler: primli işlemin doğru / yanlış işareti.
--   * İşaret tek başına hiçbir tutarı değiştirmez; yanlışlar sayfadaki "primsiz yap" düğmesiyle sıfırlanır.
--   * prim = işaretlendiği andaki tutar. Kaydın primi sonradan değişirse işaret geçersiz sayılır (uygulama karşılaştırır).
--   * Ayrı tablodadır: kayitlar satırını hekimler de günceller, bu işareti ise yalnızca yönetici görür ve koyar.
-- Tekrar çalıştırılabilir; mevcut veriyi değiştirmez.
-- =====================================================================

create table if not exists public.prim_kontrolleri (
  id uuid primary key default gen_random_uuid(),
  kayit_id uuid not null unique references public.kayitlar(id) on delete cascade,
  user_id uuid not null default public.current_klinik_id() references auth.users(id) on delete cascade,
  durum text not null check (durum in ('dogru', 'yanlis')),
  prim numeric not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_prim_kontrolleri_user on public.prim_kontrolleri (user_id);

alter table public.prim_kontrolleri enable row level security;
drop policy if exists prim_kontrolleri_sec on public.prim_kontrolleri;
drop policy if exists prim_kontrolleri_ekle on public.prim_kontrolleri;
drop policy if exists prim_kontrolleri_guncelle on public.prim_kontrolleri;
drop policy if exists prim_kontrolleri_sil on public.prim_kontrolleri;
create policy prim_kontrolleri_sec on public.prim_kontrolleri for select to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));
create policy prim_kontrolleri_ekle on public.prim_kontrolleri for insert to authenticated
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and exists (select 1 from public.kayitlar k where k.id = kayit_id and k.user_id = (select public.current_klinik_id()))
  );
create policy prim_kontrolleri_guncelle on public.prim_kontrolleri for update to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()))
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and exists (select 1 from public.kayitlar k where k.id = kayit_id and k.user_id = (select public.current_klinik_id()))
  );
create policy prim_kontrolleri_sil on public.prim_kontrolleri for delete to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));

revoke all on public.prim_kontrolleri from anon, authenticated;
grant select, insert, update, delete on public.prim_kontrolleri to authenticated, service_role;
