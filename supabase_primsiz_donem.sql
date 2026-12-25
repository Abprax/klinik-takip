-- =====================================================================
-- Hekimin primsiz çalıştığı dönem: işlem tarihi dönemin içindeyse prim her yoldan 0 ₺ yazılır.
--   * baslangic boş = baştan beri, bitis boş = açık uçlu. İki uç da döneme dahildir.
--   * Tarihi belirsiz kayıtta, kaydın girildiği gün esas alınır.
--   * Ayrı tablodadır: doktorlar tablosunu tüm hekim hesapları okur, dönem ise prim bilgisidir
--     (yönetici hepsini, hekim yalnızca kendisininkini görür).
-- Dönem kaydedilince mevcut kayıtlar değişmez; kural yeni kayıtta ve prim / tarih / hekim değişince çalışır.
-- =====================================================================

create table if not exists public.doktor_primsiz_donemleri (
  id uuid primary key default gen_random_uuid(),
  doktor_id uuid not null unique references public.doktorlar(id) on delete cascade,
  user_id uuid not null default public.current_klinik_id() references auth.users(id) on delete cascade,
  baslangic text check (baslangic ~ '^\d{4}-\d{2}-\d{2}$'),
  bitis text check (bitis ~ '^\d{4}-\d{2}-\d{2}$'),
  created_at timestamptz not null default now(),
  check (bitis >= baslangic)
);
create index if not exists idx_doktor_primsiz_donemleri_user on public.doktor_primsiz_donemleri (user_id);

alter table public.doktor_primsiz_donemleri enable row level security;
drop policy if exists doktor_primsiz_donemleri_sec on public.doktor_primsiz_donemleri;
drop policy if exists doktor_primsiz_donemleri_ekle on public.doktor_primsiz_donemleri;
drop policy if exists doktor_primsiz_donemleri_guncelle on public.doktor_primsiz_donemleri;
drop policy if exists doktor_primsiz_donemleri_sil on public.doktor_primsiz_donemleri;
create policy doktor_primsiz_donemleri_sec on public.doktor_primsiz_donemleri for select to authenticated
  using (
    user_id = (select public.current_klinik_id())
    and ((select public.is_yonetici()) or doktor_id = (select public.current_doktor_id()))
  );
create policy doktor_primsiz_donemleri_ekle on public.doktor_primsiz_donemleri for insert to authenticated
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and exists (select 1 from public.doktorlar d where d.id = doktor_id and d.user_id = (select public.current_klinik_id()))
  );
create policy doktor_primsiz_donemleri_guncelle on public.doktor_primsiz_donemleri for update to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()))
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and exists (select 1 from public.doktorlar d where d.id = doktor_id and d.user_id = (select public.current_klinik_id()))
  );
create policy doktor_primsiz_donemleri_sil on public.doktor_primsiz_donemleri for delete to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));

revoke all on public.doktor_primsiz_donemleri from anon, authenticated;
grant select, insert, update, delete on public.doktor_primsiz_donemleri to authenticated, service_role;

create or replace function public.kayitlar_primsiz_donem()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_tarih text;
begin
  if new.doktor_id is null
     or (coalesce(new.birim_prim, 0) = 0 and coalesce(new.toplam_prim, 0) = 0) then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and new.doktor_id is not distinct from old.doktor_id
     and new.tarih is not distinct from old.tarih
     and new.birim_prim is not distinct from old.birim_prim
     and new.toplam_prim is not distinct from old.toplam_prim then
    return new;
  end if;
  v_tarih := case
    when new.tarih ~ '^\d{4}-\d{2}-\d{2}$' then new.tarih
    else to_char(coalesce(new.created_at, now()) at time zone 'Europe/Istanbul', 'YYYY-MM-DD')
  end;
  if exists (
    select 1 from public.doktor_primsiz_donemleri p
     where p.doktor_id = new.doktor_id
       and (p.baslangic is null or v_tarih >= p.baslangic)
       and (p.bitis is null or v_tarih <= p.bitis)
  ) then
    new.birim_prim := 0;
    new.toplam_prim := 0;
  end if;
  return new;
end $$;
revoke all on function public.kayitlar_primsiz_donem() from public, anon, authenticated;

-- Tetikleyiciler ada göre sıralı çalışır: "a_" öneki, geçmiş prim onay talebinden önce çalışmasını sağlar
drop trigger if exists trg_kayitlar_a_primsiz_donem on public.kayitlar;
create trigger trg_kayitlar_a_primsiz_donem
  before insert or update on public.kayitlar
  for each row execute function public.kayitlar_primsiz_donem();

notify pgrst, 'reload schema';
