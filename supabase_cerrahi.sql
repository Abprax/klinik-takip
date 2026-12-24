-- =====================================================================
-- CERRAHİ TAKİBİ: cerrahi hasta kartı + diş başına implant ölçüsü
-- =====================================================================
-- supabase_schema.sql ve supabase_rol_sistemi.sql'den SONRA çalıştırılmalıdır.
-- Tekrar çalıştırılabilir (idempotent); yalnızca iki yeni tablo ekler, mevcut veriyi değiştirmez.
--
--  * Ameliyat, dikiş, kontrol ve üst yapı tarihleri işlem kayıtlarından hesaplanır, ayrıca tutulmaz.
--  * cerrahi_hastalar: ameliyat öncesi aşama, plan ve elle verilen tarihler (hasta başına tek kart).
--  * implantlar: her implantın markası, çapı, boyu (kayıt + diş başına tek satır). İşlem kaydı silinirse silinir.
--  * Ücret ayrılmaz: cerrahi ve üst yapı hastanın genel ödeme kartındaki toplam tutardadır.
--  * Prim bilgisi içermez; kliniğin bütün hesapları okur, yalnızca yönetici yazar.
--  * cerrahi_bilgilendirmeler: ameliyat sonrası bilgilendirme formunun elden / elle WhatsApp teslimi.
-- =====================================================================

create table if not exists public.cerrahi_hastalar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_klinik_id() references auth.users(id) on delete cascade,
  hasta_id uuid not null unique references public.hastalar(id) on delete cascade,
  doktor_id uuid references public.doktorlar(id) on delete set null,
  asama text not null default 'hazir'
    check (asama in ('muayene', 'tomo', 'karar', 'hazir', 'takip', 'bitti', 'birakti')),
  -- Aşamanın verildiği gün: bu günden sonra girilen ameliyat, ameliyat öncesi aşamayı kapatır
  asama_tarihi text not null default '',
  planlanan text not null default '',
  implant_sayisi integer check (implant_sayisi is null or implant_sayisi between 1 and 32),
  marka text not null default '',
  tomo text not null default '' check (tomo in ('', 'istendi', 'var')),
  -- Elle verilen tarihler, "baz" tarihinden sonraki kontrol / ameliyatla geçersizleşir
  sonraki_kontrol text not null default '',
  sonraki_kontrol_baz text not null default '',
  ust_yapi_tarihi text not null default '',
  ust_yapi_baz text not null default '',
  not_text text not null default '',
  olusturan_id uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_cerrahi_hastalar_user on public.cerrahi_hastalar (user_id, asama);

create table if not exists public.implantlar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_klinik_id() references auth.users(id) on delete cascade,
  kayit_id uuid not null references public.kayitlar(id) on delete cascade,
  dis_no text not null default '',
  marka text not null default '',
  cap numeric check (cap is null or (cap > 0 and cap < 15)),
  boy numeric check (boy is null or (boy > 0 and boy < 70)),
  lot text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (kayit_id, dis_no)
);
create index if not exists idx_implantlar_user on public.implantlar (user_id, marka);

alter table public.cerrahi_hastalar enable row level security;
alter table public.implantlar enable row level security;

drop policy if exists cerrahi_hastalar_sec on public.cerrahi_hastalar;
drop policy if exists cerrahi_hastalar_ekle on public.cerrahi_hastalar;
drop policy if exists cerrahi_hastalar_guncelle on public.cerrahi_hastalar;
drop policy if exists cerrahi_hastalar_sil on public.cerrahi_hastalar;
create policy cerrahi_hastalar_sec on public.cerrahi_hastalar for select to authenticated
  using (user_id = (select public.current_klinik_id()));
create policy cerrahi_hastalar_ekle on public.cerrahi_hastalar for insert to authenticated
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and public.is_own_doktor(doktor_id)
    and exists (select 1 from public.hastalar h where h.id = hasta_id and h.user_id = (select public.current_klinik_id()))
  );
create policy cerrahi_hastalar_guncelle on public.cerrahi_hastalar for update to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()))
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and public.is_own_doktor(doktor_id)
    and exists (select 1 from public.hastalar h where h.id = hasta_id and h.user_id = (select public.current_klinik_id()))
  );
create policy cerrahi_hastalar_sil on public.cerrahi_hastalar for delete to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));

drop policy if exists implantlar_sec on public.implantlar;
drop policy if exists implantlar_ekle on public.implantlar;
drop policy if exists implantlar_guncelle on public.implantlar;
drop policy if exists implantlar_sil on public.implantlar;
create policy implantlar_sec on public.implantlar for select to authenticated
  using (user_id = (select public.current_klinik_id()));
create policy implantlar_ekle on public.implantlar for insert to authenticated
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and exists (select 1 from public.kayitlar k where k.id = kayit_id and k.user_id = (select public.current_klinik_id()))
  );
create policy implantlar_guncelle on public.implantlar for update to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()))
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and exists (select 1 from public.kayitlar k where k.id = kayit_id and k.user_id = (select public.current_klinik_id()))
  );
create policy implantlar_sil on public.implantlar for delete to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));

revoke all on public.cerrahi_hastalar, public.implantlar from anon, authenticated;
grant select, insert, update, delete on public.cerrahi_hastalar, public.implantlar to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Ameliyat sonrası bilgilendirme formunun hastaya teslimi (ameliyat başına bir kayıt)
--  * Elden veya elle WhatsApp'tan verildiyse burada tutulur ("teslim edildi" düğmesi).
--  * Köprüyle otomatik gönderim wa_hatirlatma_loglari'nda tur = 'cerrahi_bilgi',
--    randevu_tarihi = ameliyat tarihi olarak tutulur; köprü gönderince teslim sayılır.
-- ---------------------------------------------------------------------
create table if not exists public.cerrahi_bilgilendirmeler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_klinik_id() references auth.users(id) on delete cascade,
  hasta_id uuid not null references public.hastalar(id) on delete cascade,
  ameliyat_tarihi text not null check (ameliyat_tarihi ~ '^\d{4}-\d{2}-\d{2}$'),
  yontem text not null check (yontem in ('elden', 'whatsapp')),
  teslim_tarihi text not null default '',
  olusturan_id uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (hasta_id, ameliyat_tarihi)
);
create index if not exists idx_cerrahi_bilgilendirmeler_user on public.cerrahi_bilgilendirmeler (user_id);

alter table public.cerrahi_bilgilendirmeler enable row level security;
drop policy if exists cerrahi_bilgilendirmeler_sec on public.cerrahi_bilgilendirmeler;
drop policy if exists cerrahi_bilgilendirmeler_ekle on public.cerrahi_bilgilendirmeler;
drop policy if exists cerrahi_bilgilendirmeler_guncelle on public.cerrahi_bilgilendirmeler;
drop policy if exists cerrahi_bilgilendirmeler_sil on public.cerrahi_bilgilendirmeler;
create policy cerrahi_bilgilendirmeler_sec on public.cerrahi_bilgilendirmeler for select to authenticated
  using (user_id = (select public.current_klinik_id()));
create policy cerrahi_bilgilendirmeler_ekle on public.cerrahi_bilgilendirmeler for insert to authenticated
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and exists (select 1 from public.hastalar h where h.id = hasta_id and h.user_id = (select public.current_klinik_id()))
  );
create policy cerrahi_bilgilendirmeler_guncelle on public.cerrahi_bilgilendirmeler for update to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()))
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and exists (select 1 from public.hastalar h where h.id = hasta_id and h.user_id = (select public.current_klinik_id()))
  );
create policy cerrahi_bilgilendirmeler_sil on public.cerrahi_bilgilendirmeler for delete to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));

revoke all on public.cerrahi_bilgilendirmeler from anon, authenticated;
grant select, insert, update, delete on public.cerrahi_bilgilendirmeler to authenticated, service_role;

-- ---------------------------------------------------------------------
-- İmplant REF kodu ve markaların REF → çap / boy listesi
--  * implantlar.ref: sticker'daki REF (ör. C-4310, SLV 4313). LOT ayrıca tutulur.
--  * implant_katalog: kullanılırken öğrenilen eşleşmeler. Bilinen markaların listesi
--    uygulamanın içindedir (src/lib/implantKatalog.js), buraya yalnızca yeni REF'ler yazılır.
--  * ref_anahtar: boşluk / tire / nokta atılmış büyük harf REF (C-4310 = C4310 = c 4310).
-- ---------------------------------------------------------------------
alter table public.implantlar add column if not exists ref text not null default '';

create table if not exists public.implant_katalog (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_klinik_id() references auth.users(id) on delete cascade,
  marka text not null check (length(trim(marka)) > 0),
  ref text not null check (length(trim(ref)) > 0),
  ref_anahtar text not null check (ref_anahtar ~ '^[A-Z0-9ÇĞİÖŞÜ]+$'),
  cap numeric not null check (cap > 0 and cap < 15),
  boy numeric not null check (boy > 0 and boy < 70),
  created_at timestamptz not null default now(),
  unique (user_id, marka, ref_anahtar)
);

alter table public.implant_katalog enable row level security;
drop policy if exists implant_katalog_sec on public.implant_katalog;
drop policy if exists implant_katalog_ekle on public.implant_katalog;
drop policy if exists implant_katalog_guncelle on public.implant_katalog;
drop policy if exists implant_katalog_sil on public.implant_katalog;
create policy implant_katalog_sec on public.implant_katalog for select to authenticated
  using (user_id = (select public.current_klinik_id()));
create policy implant_katalog_ekle on public.implant_katalog for insert to authenticated
  with check (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));
create policy implant_katalog_guncelle on public.implant_katalog for update to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()))
  with check (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));
create policy implant_katalog_sil on public.implant_katalog for delete to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));

revoke all on public.implant_katalog from anon, authenticated;
grant select, insert, update, delete on public.implant_katalog to authenticated, service_role;

-- İmplantla aynı seansta takılan iyileşme başlığı (ayrı işlem, ücret ve prim değildir; iyileşme süresi değişmez)
alter table public.implantlar add column if not exists iyilesme_basligi boolean not null default false;

-- Aynı ameliyatın formu köprüyle ikinci kez gönderilemez
create unique index if not exists idx_wa_cerrahi_bilgi_unique
  on public.wa_hatirlatma_loglari (user_id, hasta, randevu_tarihi)
  where tur = 'cerrahi_bilgi' and durum in ('bekliyor', 'gonderiliyor', 'gonderildi');

notify pgrst, 'reload schema';
