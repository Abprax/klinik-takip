-- =====================================================================
-- Borçlar sayfası: ödeme sözleri ve ödeme mesajları
--   Ödeme mesajları wa_hatirlatma_loglari'nda tur = 'odeme' (WhatsApp) / 'odeme_arama' (telefonla arandı).
--   Tekrar çalıştırılabilir.
-- =====================================================================

-- 1) Hastanın "şu gün öderim" sözü. Aynı gün yeniden girilirse o günkü söz düzeltilmiş olur.
create table if not exists public.odeme_sozleri (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_klinik_id() references auth.users(id) on delete cascade,
  hasta_id uuid not null references public.hastalar(id) on delete cascade,
  verilis_tarihi text not null default public.klinik_bugun() check (verilis_tarihi ~ '^\d{4}-\d{2}-\d{2}$'),
  soz_tarihi text not null check (soz_tarihi ~ '^\d{4}-\d{2}-\d{2}$'),
  not_text text not null default '' check (length(not_text) <= 200),
  olusturan_id uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (soz_tarihi >= verilis_tarihi),
  unique (hasta_id, verilis_tarihi)
);
create index if not exists idx_odeme_sozleri_user on public.odeme_sozleri (user_id);

-- Ödemelerle aynı yetki: klinikteki herkes okur, yalnızca yönetici yazar
alter table public.odeme_sozleri enable row level security;
drop policy if exists odeme_sozleri_sec on public.odeme_sozleri;
drop policy if exists odeme_sozleri_ekle on public.odeme_sozleri;
drop policy if exists odeme_sozleri_guncelle on public.odeme_sozleri;
drop policy if exists odeme_sozleri_sil on public.odeme_sozleri;
create policy odeme_sozleri_sec on public.odeme_sozleri for select to authenticated
  using (user_id = (select public.current_klinik_id()));
create policy odeme_sozleri_ekle on public.odeme_sozleri for insert to authenticated
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and exists (select 1 from public.hastalar h where h.id = hasta_id and h.user_id = (select public.current_klinik_id()))
  );
create policy odeme_sozleri_guncelle on public.odeme_sozleri for update to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()))
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and exists (select 1 from public.hastalar h where h.id = hasta_id and h.user_id = (select public.current_klinik_id()))
  );
create policy odeme_sozleri_sil on public.odeme_sozleri for delete to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));

revoke all on public.odeme_sozleri from anon, authenticated;
grant select, insert, update, delete on public.odeme_sozleri to authenticated, service_role;

-- 2) Aynı hasta için sırada en fazla bir ödeme mesajı olur
create unique index if not exists idx_wa_odeme_sirada_unique
  on public.wa_hatirlatma_loglari (user_id, hasta)
  where tur = 'odeme' and durum in ('bekliyor', 'gonderiliyor');

create index if not exists idx_wa_odeme_loglari
  on public.wa_hatirlatma_loglari (user_id, created_at desc)
  where tur in ('odeme', 'odeme_arama');

-- 3) Ödeme girilince (ortak hesapta: herhangi bir üyeye) sıradaki ödeme mesajı iptal olur;
--    köprü kapalıyken bekleyen mesaj, parasını ödemiş hastaya gitmez.
create or replace function public.odeme_mesajini_iptal_et()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_ad text := lower(translate(btrim(new.hasta), 'Iİ', 'ıi'));
begin
  update public.wa_hatirlatma_loglari l
     set durum = 'iptal', hata_mesaji = 'Hasta ödeme yaptı, mesaj gönderilmedi.'
   where l.user_id = new.user_id and l.tur = 'odeme' and l.durum = 'bekliyor'
     and lower(translate(btrim(l.hasta), 'Iİ', 'ıi')) in (
       select v_ad
       union
       select lower(translate(btrim(uye.hasta_adi), 'Iİ', 'ıi'))
         from public.hastalar h
         join public.hastalar uye on uye.user_id = h.user_id and uye.ortak_hesap = h.ortak_hesap
        where h.user_id = new.user_id and coalesce(h.ortak_hesap, '') <> ''
          and lower(translate(btrim(h.hasta_adi), 'Iİ', 'ıi')) = v_ad
     );
  return null;
end $$;

create or replace trigger trg_odeme_mesajini_iptal_et
  after insert on public.odemeler
  for each row when (new.tutar > 0 and coalesce(new.orto_tur, '') <> 'orto_devir')
  execute function public.odeme_mesajini_iptal_et();

notify pgrst, 'reload schema';
