-- =====================================================================
-- ORTODONTİ TEDAVİ DÖNEMLERİ: çene bazlı tedavi, plak numarası, tahmini bitiş
-- =====================================================================
-- supabase_orto.sql'den SONRA çalıştırılmalıdır. Tekrar çalıştırılabilir (idempotent);
-- mevcut veriyi değiştirmez, yalnızca yeni tablo ekler.
--
-- Dönemler işlem kayıtlarından ve orto kartından türetilir (src/lib/ortoDonem.js). Buraya yalnızca
-- elle girilen / düzeltilen dönemler yazılır. Tablo boşken de panel eski kayıtlardan çalışır.
-- =====================================================================

create table if not exists public.orto_donemler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_klinik_id() references auth.users(id) on delete cascade,
  hasta_id uuid not null references public.hastalar(id) on delete cascade,
  cene text not null check (cene in ('ust', 'alt')),
  tur text not null check (tur in ('metal', 'estetik', 'plak', 'aparey', 'sabit_tel', 'essix')),
  -- Tedavi henüz başlamadı, kararlaştırılan tür (çeneler farklıysa)
  planli boolean not null default false,
  baslangic text not null default '' check (baslangic ~ '^(\d{4}-\d{2}-\d{2})?$'),
  -- Boşsa bitiş söküm / pekiştirme kaydından bulunur
  bitis text not null default '' check (bitis ~ '^(\d{4}-\d{2}-\d{2})?$'),
  tahmini_bitis text not null default '' check (tahmini_bitis ~ '^(\d{4}-\d{2}-\d{2})?$'),
  plak_no int check (plak_no between 1 and 200),
  plak_toplam int check (plak_toplam between 1 and 200),
  not_text text not null default '',
  olusturan_id uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orto_donemler_tekil unique (hasta_id, cene, tur, baslangic),
  constraint orto_donemler_sira check (bitis = '' or baslangic = '' or bitis >= baslangic)
);
-- Tedavi planlanandan erken bitirildiyse / pekiştirmeden aktif tedaviye dönüldüyse nedeni
alter table public.orto_donemler add column if not exists erken_neden text not null default '';
alter table public.orto_donemler add column if not exists donus_neden text not null default '';
create index if not exists idx_orto_donemler_user on public.orto_donemler (user_id, hasta_id);

alter table public.orto_donemler enable row level security;
drop policy if exists orto_donemler_sec on public.orto_donemler;
drop policy if exists orto_donemler_ekle on public.orto_donemler;
drop policy if exists orto_donemler_guncelle on public.orto_donemler;
drop policy if exists orto_donemler_sil on public.orto_donemler;

-- Prim bilgisi içermez: klinikteki herkes okur, yalnızca yönetici yazar.
create policy orto_donemler_sec on public.orto_donemler for select to authenticated
  using (user_id = (select public.current_klinik_id()));
create policy orto_donemler_ekle on public.orto_donemler for insert to authenticated
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and exists (select 1 from public.hastalar h where h.id = hasta_id and h.user_id = (select public.current_klinik_id()))
  );
create policy orto_donemler_guncelle on public.orto_donemler for update to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()))
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and exists (select 1 from public.hastalar h where h.id = hasta_id and h.user_id = (select public.current_klinik_id()))
  );
create policy orto_donemler_sil on public.orto_donemler for delete to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));

revoke all on public.orto_donemler from anon, authenticated;
grant select, insert, update, delete on public.orto_donemler to authenticated, service_role;

-- supabase_denetim_duzeltmeleri.sql çalıştırıldıysa oluşturan bilgisi burada da korunur
do $$
begin
  if to_regprocedure('public.olusturan_zorla()') is not null then
    drop trigger if exists trg_orto_donemler_olusturan on public.orto_donemler;
    create trigger trg_orto_donemler_olusturan before insert or update on public.orto_donemler
      for each row execute function public.olusturan_zorla();
  end if;
end $$;

notify pgrst, 'reload schema';
