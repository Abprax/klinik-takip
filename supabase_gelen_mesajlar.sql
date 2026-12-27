-- =====================================================================
-- WHATSAPP GELEN KUTUSU
--   Köprü (yönetici hesabı) yalnızca numarası bir hasta kartında kayıtlı kişilerin mesajını yazar.
--   Mesaj hastaya kimliğiyle bağlıdır: ad değişince güncel görünür, hasta silinince mesajları da silinir.
--   Herkes okur. "İlgilenildi" işaretini yönetici her mesajda, doktor sorumlusu olduğu ya da
--   sorumlusu olmayan hastalarda değiştirir (hastalar tablosundaki düzenleme kuralıyla aynı).
-- =====================================================================
create table if not exists public.wa_gelen_mesajlar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_klinik_id() references auth.users(id) on delete cascade,
  hasta_id uuid not null references public.hastalar(id) on delete cascade,
  telefon text not null,
  tur text not null check (tur in ('yazi', 'foto', 'ses', 'video', 'belge', 'konum', 'kisi', 'cikartma', 'tepki')),
  metin text not null default '',
  wa_message_id text not null check (wa_message_id <> ''),
  gelis_zamani timestamptz not null default now(),
  ilgilenildi_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, wa_message_id)
);
create index if not exists idx_wa_gelen_mesajlar_hasta on public.wa_gelen_mesajlar (hasta_id, gelis_zamani desc);
create index if not exists idx_wa_gelen_mesajlar_user on public.wa_gelen_mesajlar (user_id, gelis_zamani desc);
create index if not exists idx_wa_gelen_mesajlar_acik on public.wa_gelen_mesajlar (user_id, gelis_zamani) where ilgilenildi_at is null;

alter table public.wa_gelen_mesajlar enable row level security;
drop policy if exists wa_gelen_mesajlar_sec on public.wa_gelen_mesajlar;
drop policy if exists wa_gelen_mesajlar_ekle on public.wa_gelen_mesajlar;
drop policy if exists wa_gelen_mesajlar_guncelle on public.wa_gelen_mesajlar;
drop policy if exists wa_gelen_mesajlar_sil on public.wa_gelen_mesajlar;

create policy wa_gelen_mesajlar_sec on public.wa_gelen_mesajlar for select to authenticated
  using (user_id = (select public.current_klinik_id()));
create policy wa_gelen_mesajlar_ekle on public.wa_gelen_mesajlar for insert to authenticated
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and exists (select 1 from public.hastalar h where h.id = hasta_id and h.user_id = (select public.current_klinik_id()))
  );
create policy wa_gelen_mesajlar_guncelle on public.wa_gelen_mesajlar for update to authenticated
  using (
    user_id = (select public.current_klinik_id())
    and ((select public.is_yonetici()) or exists (
      select 1 from public.hastalar h
       where h.id = hasta_id and (h.doktor_id is null or h.doktor_id = (select public.current_doktor_id()))))
  )
  with check (user_id = (select public.current_klinik_id()));
create policy wa_gelen_mesajlar_sil on public.wa_gelen_mesajlar for delete to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));

-- Mesajın kendisi değiştirilemez; yalnızca "ilgilenildi" işareti güncellenir
revoke all on public.wa_gelen_mesajlar from anon, authenticated;
grant select, insert, delete on public.wa_gelen_mesajlar to authenticated;
grant update (ilgilenildi_at) on public.wa_gelen_mesajlar to authenticated;
grant select, insert, update, delete on public.wa_gelen_mesajlar to service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'wa_gelen_mesajlar'
  ) then
    alter publication supabase_realtime add table public.wa_gelen_mesajlar;
  end if;
end $$;

notify pgrst, 'reload schema';
