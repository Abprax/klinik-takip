-- =====================================================================
-- İMPLANT KONTROL FİLMLERİ: filme elle verilen "say" / "sayma" kararı
-- =====================================================================
-- supabase_schema.sql ve supabase_rol_sistemi.sql'den SONRA çalıştırılmalıdır.
-- Tekrar çalıştırılabilir (idempotent); bir tablo ve bir tetikleyici ekler, mevcut veriyi değiştirmez.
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

-- Kontrol günü elle değişirken kendiliğinden saklanan karar (otomatik = true) elle verilmiş karardan ayırt edilir:
-- kartta "Elle" yazmaz ve sonradan girilen kontrol kaydına bağlanabilir.
alter table public.implant_film_kararlari add column if not exists otomatik boolean not null default false;

-- Film başka hastaya taşınınca kararı silinir: karar eski hastanın kontrolü içindi. Hasta adı düzeltilirken önce hasta
-- kartı değişir, eski ad hasta listesinde kalmaz; bu durumda karar durur. Doktor hesabı kararı silemediği için
-- yetkili işlevle yapılır.
create or replace function public.film_tasininca_karari_sil()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.hastalar h where h.user_id = old.user_id and lower(trim(h.hasta_adi)) = lower(trim(old.hasta))
  ) then
    delete from public.implant_film_kararlari where film_id = new.id;
  end if;
  return null;
end $$;
revoke all on function public.film_tasininca_karari_sil() from public, anon, authenticated;
drop trigger if exists trg_filmler_karar_tasima on public.filmler;
create trigger trg_filmler_karar_tasima after update of hasta on public.filmler
  for each row when (lower(trim(old.hasta)) is distinct from lower(trim(new.hasta)))
  execute function public.film_tasininca_karari_sil();
