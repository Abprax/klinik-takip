-- =====================================================================
-- İMPLANT KONTROL FİLMLERİ: filme elle verilen "say" / "sayma" kararı
-- =====================================================================
-- supabase_schema.sql ve supabase_rol_sistemi.sql'den SONRA çalıştırılmalıdır.
-- Tekrar çalıştırılabilir (idempotent); yalnızca bir yeni tablo ekler, mevcut veriyi değiştirmez.
--
--  * Hangi filmin hangi aylık kontrolü kapattığı film tarihinden hesaplanır (src/lib/implantKontrol.js), tutulmaz.
--  * Burada yalnızca elle verilen karar durur: say = kontrol sayılsın, sayma = kontrolü kapatmasın.
--    Satır yoksa otomatik kural geçerlidir. Film silinirse kararı da silinir.
--  * Kliniğin bütün hesapları okur, yalnızca yönetici yazar.
-- =====================================================================

create table if not exists public.implant_film_kararlari (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_klinik_id() references auth.users(id) on delete cascade,
  film_id uuid not null unique references public.filmler(id) on delete cascade,
  karar text not null check (karar in ('say', 'sayma')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_implant_film_kararlari_user on public.implant_film_kararlari (user_id);

alter table public.implant_film_kararlari enable row level security;
drop policy if exists implant_film_kararlari_sec on public.implant_film_kararlari;
drop policy if exists implant_film_kararlari_ekle on public.implant_film_kararlari;
drop policy if exists implant_film_kararlari_guncelle on public.implant_film_kararlari;
drop policy if exists implant_film_kararlari_sil on public.implant_film_kararlari;
create policy implant_film_kararlari_sec on public.implant_film_kararlari for select to authenticated
  using (user_id = (select public.current_klinik_id()));
create policy implant_film_kararlari_ekle on public.implant_film_kararlari for insert to authenticated
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and exists (select 1 from public.filmler f where f.id = film_id and f.user_id = (select public.current_klinik_id()))
  );
create policy implant_film_kararlari_guncelle on public.implant_film_kararlari for update to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()))
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and exists (select 1 from public.filmler f where f.id = film_id and f.user_id = (select public.current_klinik_id()))
  );
create policy implant_film_kararlari_sil on public.implant_film_kararlari for delete to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));

revoke all on public.implant_film_kararlari from anon, authenticated;
grant select, insert, update, delete on public.implant_film_kararlari to authenticated, service_role;
