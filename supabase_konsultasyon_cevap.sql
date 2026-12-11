-- KONSÜLTASYON CEVABI + KONSÜLTASYON KAĞIDI FOTOĞRAFI
-- supabase_rol_sistemi.sql'den SONRA çalıştırın. Tekrar çalıştırılabilir (idempotent).
-- Yalnızca yeni (boş varsayılanlı) kolon ekler; mevcut veriye dokunmaz.

alter table public.konsultasyonlar add column if not exists cevap_metni text not null default '';
alter table public.konsultasyonlar add column if not exists cevap_tarihi text not null default '';
alter table public.konsultasyonlar add column if not exists cevap_hekim text not null default '';
alter table public.konsultasyonlar add column if not exists cevap_kase text not null default '';
alter table public.konsultasyonlar add column if not exists cevap_sonuc text not null default '';

-- Film arşivindeki "Konsültasyon Kağıdı" fotoğrafının bağlı olduğu konsültasyon
alter table public.filmler add column if not exists konsultasyon_id uuid
  references public.konsultasyonlar(id) on delete set null;
create index if not exists idx_filmler_konsultasyon on public.filmler (konsultasyon_id)
  where konsultasyon_id is not null;

-- Filmin bağlandığı konsültasyon aynı kliniğe ait olmalı (başka kliniğin kaydına bağlanamaz)
create or replace function public.filmler_konsultasyon_kontrol()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.konsultasyon_id is not null and not exists (
    select 1 from public.konsultasyonlar k
    where k.id = new.konsultasyon_id and k.user_id = new.user_id
  ) then
    raise exception 'Konsültasyon kaydı bu kliniğe ait değil.';
  end if;
  return new;
end;
$$;
revoke execute on function public.filmler_konsultasyon_kontrol() from public, anon, authenticated;

drop trigger if exists trg_filmler_konsultasyon_kontrol on public.filmler;
create trigger trg_filmler_konsultasyon_kontrol
  before insert or update of konsultasyon_id on public.filmler
  for each row execute function public.filmler_konsultasyon_kontrol();
