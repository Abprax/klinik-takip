-- =====================================================================
-- ROL SİSTEMİ: YÖNETİCİ / DOKTOR HESAPLARI
-- =====================================================================
-- supabase_schema.sql'den SONRA çalıştırılmalıdır (tekrar çalıştırılabilir).
--
-- Model:
--   * user_id sütunu "klinik kimliği"dir (= yönetici hesabının auth uid'si).
--   * klinik_uyeleri: hangi giriş hesabı hangi klinikte hangi rolde.
--     Üyelik kaydı olmayan hesap kendi kliniğinin yöneticisi sayılır (geriye uyum).
--   * Doktor: kliniğin tüm verisini okur; yalnızca kendi doktor_id'li kayıtlarına yazar.
--     Ödeme / tarife / doktor tanımları salt okunur. Başka hekimin primini göremez
--     (kayitlar_gorunum). Geçmiş tarihli işlem kaydını doğrudan değiştiremez;
--     degisiklik_talepleri ile yönetici onayına gönderir.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) ÜYELİK TABLOSU
-- ---------------------------------------------------------------------
create table if not exists public.klinik_uyeleri (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  klinik_id uuid not null references auth.users(id) on delete cascade,
  rol text not null check (rol in ('yonetici', 'doktor')),
  -- Giriş hesabı olan doktor silinemez; önce hesap kaldırılmalıdır.
  doktor_id uuid references public.doktorlar(id) on delete restrict,
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  constraint klinik_uyeleri_doktor_bagli check (rol <> 'doktor' or doktor_id is not null)
);
create unique index if not exists uq_klinik_uyeleri_doktor
  on public.klinik_uyeleri (doktor_id) where doktor_id is not null;
create index if not exists idx_klinik_uyeleri_klinik on public.klinik_uyeleri (klinik_id);

-- Mevcut tüm hesaplar kendi kliniklerinin yöneticisidir.
insert into public.klinik_uyeleri (auth_user_id, klinik_id, rol)
select u.id, u.id, 'yonetici' from auth.users u
on conflict (auth_user_id) do nothing;

-- ---------------------------------------------------------------------
-- 2) YARDIMCI FONKSİYONLAR (RLS içinde kullanılır)
-- ---------------------------------------------------------------------
create or replace function public.current_klinik_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select case
    when x.uid is null then null
    when m.auth_user_id is null then x.uid
    when m.aktif then m.klinik_id
    else null
  end
  from (select auth.uid() as uid) x
  left join public.klinik_uyeleri m on m.auth_user_id = x.uid;
$$;

create or replace function public.current_rol()
returns text language sql stable security definer set search_path = '' as $$
  select case
    when x.uid is null then null
    when m.auth_user_id is null then 'yonetici'
    when m.aktif then m.rol
    else null
  end
  from (select auth.uid() as uid) x
  left join public.klinik_uyeleri m on m.auth_user_id = x.uid;
$$;

create or replace function public.current_doktor_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select m.doktor_id from public.klinik_uyeleri m
  where m.auth_user_id = auth.uid() and m.aktif and m.rol = 'doktor';
$$;

create or replace function public.is_yonetici()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_rol() = 'yonetici', false);
$$;

-- doktor_id boş ya da bu kliniğin doktoru mu?
create or replace function public.is_own_doktor(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_id is null
    or exists (select 1 from public.doktorlar d where d.id = p_id and d.user_id = public.current_klinik_id());
$$;

-- Bu doktor_id'ye sahip bir kayda yazılabilir mi?
--   yönetici: kliniğin herhangi bir doktoru (veya boş)
--   doktor  : yalnızca kendisi
create or replace function public.doktor_yazabilir(p_doktor_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select case public.current_rol()
    when 'yonetici' then public.is_own_doktor(p_doktor_id)
    when 'doktor' then p_doktor_id is not null and p_doktor_id = public.current_doktor_id()
    else false
  end;
$$;

-- Klinik saatine göre bugün (YYYY-MM-DD)
create or replace function public.klinik_bugun()
returns text language sql stable set search_path = '' as $$
  select to_char((now() at time zone 'Europe/Istanbul')::date, 'YYYY-MM-DD');
$$;

-- Doktor bu tarihteki işlem kaydını onaysız değiştirebilir mi? (bugün veya ileri tarih)
create or replace function public.kayit_dogrudan_duzenlenebilir(p_tarih text)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(p_tarih ~ '^\d{4}-\d{2}-\d{2}$' and p_tarih >= public.klinik_bugun(), false);
$$;

-- ---------------------------------------------------------------------
-- 3) user_id VARSAYILANI = KLİNİK, olusturan_id = GİRİŞ YAPAN HESAP
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'doktorlar','tarife','hastalar','kayitlar','odemeler','tedavi_planlari','vardiyalar',
    'randevular','filmler','notlar','lab_isleri','ilaclar','recete_presetleri','receteler',
    'hasta_saglik','konsultasyonlar','film_gelen_kutusu','wa_hatirlatma_ayarlari','wa_hatirlatma_loglari'
  ] loop
    execute format('alter table public.%I alter column user_id set default public.current_klinik_id()', t);
  end loop;

  foreach t in array array[
    'hastalar','hasta_saglik','kayitlar','odemeler','tedavi_planlari','randevular','filmler',
    'notlar','lab_isleri','receteler','konsultasyonlar'
  ] loop
    execute format(
      'alter table public.%I add column if not exists olusturan_id uuid default auth.uid() references auth.users(id) on delete set null', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 4) ESKİ POLİTİKALARI KALDIR
-- ---------------------------------------------------------------------
do $$
declare r record;
begin
  for r in
    select tablename, policyname from pg_policies
    where schemaname = 'public' and tablename in (
      'doktorlar','tarife','hastalar','kayitlar','odemeler','tedavi_planlari','vardiyalar',
      'randevular','filmler','notlar','lab_isleri','ilaclar','recete_presetleri','receteler',
      'hasta_saglik','konsultasyonlar','film_gelen_kutusu','wa_hatirlatma_ayarlari','wa_hatirlatma_loglari',
      'klinik_uyeleri','degisiklik_talepleri')
  loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 5) POLİTİKALAR
-- ---------------------------------------------------------------------

-- 5a) Hekime ait kayıtlar: herkes okur, doktor yalnızca kendininkine yazar
do $$
declare t text;
begin
  foreach t in array array['randevular','filmler','notlar','lab_isleri','receteler','konsultasyonlar'] loop
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select public.current_klinik_id()))', t || '_sec', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select public.current_klinik_id()) and public.doktor_yazabilir(doktor_id))', t || '_ekle', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select public.current_klinik_id()) and public.doktor_yazabilir(doktor_id)) with check (user_id = (select public.current_klinik_id()) and public.doktor_yazabilir(doktor_id))', t || '_guncelle', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select public.current_klinik_id()) and public.doktor_yazabilir(doktor_id))', t || '_sil', t);
  end loop;
end $$;

-- 5b) Tedavi planları (tamamlanan kayıt aynı klinikte olmalı)
create policy tedavi_planlari_sec on public.tedavi_planlari for select to authenticated
  using (user_id = (select public.current_klinik_id()));
create policy tedavi_planlari_ekle on public.tedavi_planlari for insert to authenticated
  with check (
    user_id = (select public.current_klinik_id()) and public.doktor_yazabilir(doktor_id)
    and (tamamlanan_kayit_id is null or exists (
      select 1 from public.kayitlar k where k.id = tamamlanan_kayit_id and k.user_id = (select public.current_klinik_id())))
  );
create policy tedavi_planlari_guncelle on public.tedavi_planlari for update to authenticated
  using (user_id = (select public.current_klinik_id()) and public.doktor_yazabilir(doktor_id))
  with check (
    user_id = (select public.current_klinik_id()) and public.doktor_yazabilir(doktor_id)
    and (tamamlanan_kayit_id is null or exists (
      select 1 from public.kayitlar k where k.id = tamamlanan_kayit_id and k.user_id = (select public.current_klinik_id())))
  );
create policy tedavi_planlari_sil on public.tedavi_planlari for delete to authenticated
  using (user_id = (select public.current_klinik_id()) and public.doktor_yazabilir(doktor_id));

-- 5c) İşlem kayıtları: doktor tabloda yalnızca KENDİ satırlarını görür
--     (diğerleri prim gizlenmiş olarak kayitlar_gorunum'dan okunur);
--     geçmiş tarihli kaydını doğrudan değiştiremez/silemez.
create policy kayitlar_sec on public.kayitlar for select to authenticated
  using (
    user_id = (select public.current_klinik_id())
    and ((select public.is_yonetici()) or doktor_id = (select public.current_doktor_id()))
  );
create policy kayitlar_ekle on public.kayitlar for insert to authenticated
  with check (user_id = (select public.current_klinik_id()) and public.doktor_yazabilir(doktor_id));
create policy kayitlar_guncelle on public.kayitlar for update to authenticated
  using (
    user_id = (select public.current_klinik_id())
    and ((select public.is_yonetici())
      or (doktor_id = (select public.current_doktor_id()) and public.kayit_dogrudan_duzenlenebilir(tarih)))
  )
  with check (
    user_id = (select public.current_klinik_id())
    and public.doktor_yazabilir(doktor_id)
    and ((select public.is_yonetici()) or public.kayit_dogrudan_duzenlenebilir(tarih))
  );
create policy kayitlar_sil on public.kayitlar for delete to authenticated
  using (
    user_id = (select public.current_klinik_id())
    and ((select public.is_yonetici())
      or (doktor_id = (select public.current_doktor_id()) and public.kayit_dogrudan_duzenlenebilir(tarih)))
  );

-- 5d) Hastalar: herkes okur/ekler; doktor yalnızca kendine atanmış ya da atanmamış hastayı düzenler
create policy hastalar_sec on public.hastalar for select to authenticated
  using (user_id = (select public.current_klinik_id()));
create policy hastalar_ekle on public.hastalar for insert to authenticated
  with check (
    user_id = (select public.current_klinik_id())
    and (case when (select public.is_yonetici()) then public.is_own_doktor(doktor_id)
         else doktor_id is null or doktor_id = (select public.current_doktor_id()) end)
  );
create policy hastalar_guncelle on public.hastalar for update to authenticated
  using (
    user_id = (select public.current_klinik_id())
    and ((select public.is_yonetici()) or doktor_id is null or doktor_id = (select public.current_doktor_id()))
  )
  with check (
    user_id = (select public.current_klinik_id())
    and (case when (select public.is_yonetici()) then public.is_own_doktor(doktor_id)
         else doktor_id is null or doktor_id = (select public.current_doktor_id()) end)
  );
create policy hastalar_sil on public.hastalar for delete to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));

-- Doktor hasta adını değiştiremez (ad, tüm tablolarda anahtar olarak kullanılıyor)
create or replace function public.hastalar_doktor_ad_koruma()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.current_rol() = 'doktor' and new.hasta_adi is distinct from old.hasta_adi then
    raise exception 'Hasta adını yalnızca yönetici değiştirebilir.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists trg_hastalar_doktor_ad_koruma on public.hastalar;
create trigger trg_hastalar_doktor_ad_koruma before update on public.hastalar
  for each row execute function public.hastalar_doktor_ad_koruma();

-- 5e) Hasta sağlık bilgisi: herkes okur/ekler/günceller; yalnızca yönetici siler
create policy hasta_saglik_sec on public.hasta_saglik for select to authenticated
  using (user_id = (select public.current_klinik_id()));
create policy hasta_saglik_ekle on public.hasta_saglik for insert to authenticated
  with check (user_id = (select public.current_klinik_id()));
create policy hasta_saglik_guncelle on public.hasta_saglik for update to authenticated
  using (user_id = (select public.current_klinik_id()))
  with check (user_id = (select public.current_klinik_id()));
create policy hasta_saglik_sil on public.hasta_saglik for delete to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));

-- 5f) Doktor için salt okunur tablolar
do $$
declare t text;
begin
  foreach t in array array['doktorlar','tarife','ilaclar','recete_presetleri','odemeler','vardiyalar','wa_hatirlatma_loglari'] loop
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select public.current_klinik_id()))', t || '_sec', t);
  end loop;
  foreach t in array array['doktorlar','tarife','ilaclar','recete_presetleri'] loop
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()))', t || '_ekle', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici())) with check (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()))', t || '_guncelle', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()))', t || '_sil', t);
  end loop;
  foreach t in array array['odemeler','vardiyalar'] loop
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()) and public.is_own_doktor(doktor_id))', t || '_ekle', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici())) with check (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()) and public.is_own_doktor(doktor_id))', t || '_guncelle', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()))', t || '_sil', t);
  end loop;
end $$;

-- WhatsApp hatırlatma logları: doktor okur, yalnızca yönetici yazar
create policy wa_hatirlatma_loglari_ekle on public.wa_hatirlatma_loglari for insert to authenticated
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and (randevu_id is null or exists (
      select 1 from public.randevular r where r.id = randevu_id and r.user_id = (select public.current_klinik_id())))
  );
create policy wa_hatirlatma_loglari_guncelle on public.wa_hatirlatma_loglari for update to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()))
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and (randevu_id is null or exists (
      select 1 from public.randevular r where r.id = randevu_id and r.user_id = (select public.current_klinik_id())))
  );
create policy wa_hatirlatma_loglari_sil on public.wa_hatirlatma_loglari for delete to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));

-- 5g) Yalnızca yönetici: WhatsApp ayarları ve film gelen kutusu
create policy wa_hatirlatma_ayarlari_yonetici on public.wa_hatirlatma_ayarlari for all to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()))
  with check (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));
create policy film_gelen_kutusu_yonetici on public.film_gelen_kutusu for all to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()))
  with check (
    user_id = (select public.current_klinik_id()) and (select public.is_yonetici())
    and (linked_film_id is null or exists (
      select 1 from public.filmler f where f.id = linked_film_id and f.user_id = (select public.current_klinik_id())))
  );

-- 5h) Üyelik tablosu: kişi kendi satırını, yönetici kliniğinin tüm üyelerini görür.
--     Yazma yalnızca sunucu (service role) üzerinden.
alter table public.klinik_uyeleri enable row level security;
create policy klinik_uyeleri_sec on public.klinik_uyeleri for select to authenticated
  using (
    auth_user_id = (select auth.uid())
    or (klinik_id = (select public.current_klinik_id()) and (select public.is_yonetici()))
  );
revoke all on public.klinik_uyeleri from anon, authenticated;
grant select on public.klinik_uyeleri to authenticated;
grant select, insert, update, delete on public.klinik_uyeleri to service_role;

-- ---------------------------------------------------------------------
-- 6) PRİM GİZLEYEN İŞLEM KAYDI GÖRÜNÜMÜ
-- ---------------------------------------------------------------------
-- Kliniğin tüm işlem kayıtları; yönetici olmayanlar için başka hekimin prim alanları NULL.
drop view if exists public.kayitlar_gorunum;
create view public.kayitlar_gorunum with (security_barrier = true) as
select
  k.id, k.user_id, k.tarih, k.saat, k.hasta, k.doktor_id, k.dis_no, k.islem, k.kategori, k.adet,
  case when v.tam then k.birim_prim end as birim_prim,
  case when v.tam then k.toplam_prim end as toplam_prim,
  k.birim_ucret, k.toplam_ucret, k.not_text, k.teslim_durumu, k.simantasyon_durumu,
  k.created_at, k.olusturan_id,
  not v.tam as prim_gizli
from public.kayitlar k
cross join lateral (
  select coalesce((select public.is_yonetici()) or k.doktor_id = (select public.current_doktor_id()), false) as tam
) v
where k.user_id = (select public.current_klinik_id());

revoke all on public.kayitlar_gorunum from anon, authenticated;
grant select on public.kayitlar_gorunum to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 7) DEĞİŞİKLİK TALEPLERİ (doktorun geçmiş kayıt düzenleme/silme talebi)
-- ---------------------------------------------------------------------
create table if not exists public.degisiklik_talepleri (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_klinik_id() references auth.users(id) on delete cascade,
  talep_eden uuid not null default auth.uid() references auth.users(id) on delete cascade,
  doktor_id uuid references public.doktorlar(id) on delete set null,
  tablo text not null default 'kayitlar' check (tablo in ('kayitlar')),
  kayit_id uuid not null,
  islem text not null check (islem in ('guncelle', 'sil')),
  eski_deger jsonb not null default '{}'::jsonb,
  yeni_deger jsonb,
  aciklama text not null default '',
  durum text not null default 'bekliyor' check (durum in ('bekliyor', 'onaylandi', 'reddedildi', 'iptal')),
  yonetici_notu text not null default '',
  karar_veren uuid references auth.users(id) on delete set null,
  karar_tarihi timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_degisiklik_talepleri_klinik_durum
  on public.degisiklik_talepleri (user_id, durum, created_at desc);
create unique index if not exists uq_degisiklik_talepleri_bekleyen
  on public.degisiklik_talepleri (kayit_id) where durum = 'bekliyor';

-- Talep oluşturulurken sunucu tarafı alanları doldurur ve sahiplik doğrular
create or replace function public.degisiklik_talebi_hazirla()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_kayit public.kayitlar;
begin
  if tg_op = 'INSERT' then
    if public.current_rol() is distinct from 'doktor' then
      raise exception 'Değişiklik talebini yalnızca doktor hesabı oluşturabilir.' using errcode = '42501';
    end if;
    select * into v_kayit from public.kayitlar
      where id = new.kayit_id and user_id = public.current_klinik_id() and doktor_id = public.current_doktor_id();
    if not found then
      raise exception 'Kayıt bulunamadı veya size ait değil.' using errcode = '42501';
    end if;
    new.user_id := v_kayit.user_id;
    new.talep_eden := auth.uid();
    new.doktor_id := v_kayit.doktor_id;
    new.tablo := 'kayitlar';
    new.eski_deger := to_jsonb(v_kayit);
    new.durum := 'bekliyor';
    new.yonetici_notu := '';
    new.karar_veren := null;
    new.karar_tarihi := null;
    new.created_at := now();
    if new.islem = 'guncelle' and (new.yeni_deger is null or new.yeni_deger = '{}'::jsonb) then
      raise exception 'Güncelleme talebi değişiklik içermiyor.';
    end if;
  elsif tg_op = 'UPDATE' and not public.is_yonetici() then
    -- Doktor yalnızca bekleyen talebini iptal edebilir / açıklamasını, yeni değerini düzeltebilir
    if old.durum <> 'bekliyor' or new.durum not in ('bekliyor', 'iptal') then
      raise exception 'Sonuçlanmış talep değiştirilemez.' using errcode = '42501';
    end if;
    new.id := old.id; new.user_id := old.user_id; new.talep_eden := old.talep_eden;
    new.doktor_id := old.doktor_id; new.tablo := old.tablo; new.kayit_id := old.kayit_id;
    new.islem := old.islem; new.eski_deger := old.eski_deger; new.yonetici_notu := old.yonetici_notu;
    new.karar_veren := old.karar_veren; new.karar_tarihi := old.karar_tarihi; new.created_at := old.created_at;
  end if;
  return new;
end $$;
drop trigger if exists trg_degisiklik_talebi_hazirla on public.degisiklik_talepleri;
create trigger trg_degisiklik_talebi_hazirla before insert or update on public.degisiklik_talepleri
  for each row execute function public.degisiklik_talebi_hazirla();

alter table public.degisiklik_talepleri enable row level security;
create policy degisiklik_talepleri_sec on public.degisiklik_talepleri for select to authenticated
  using (
    user_id = (select public.current_klinik_id())
    and ((select public.is_yonetici()) or talep_eden = (select auth.uid()))
  );
create policy degisiklik_talepleri_ekle on public.degisiklik_talepleri for insert to authenticated
  with check (user_id = (select public.current_klinik_id()) and (select public.current_rol()) = 'doktor');
create policy degisiklik_talepleri_iptal on public.degisiklik_talepleri for update to authenticated
  using (user_id = (select public.current_klinik_id()) and talep_eden = (select auth.uid()) and durum = 'bekliyor')
  with check (user_id = (select public.current_klinik_id()) and talep_eden = (select auth.uid()));
revoke all on public.degisiklik_talepleri from anon;
grant select, insert, update on public.degisiklik_talepleri to authenticated;
grant select, insert, update, delete on public.degisiklik_talepleri to service_role;

-- Yönetici kararı: onaylanırsa değişiklik kayda uygulanır
create or replace function public.degisiklik_talebi_karar(p_talep_id uuid, p_onay boolean, p_not text default '')
returns public.degisiklik_talepleri
language plpgsql security definer set search_path = '' as $$
declare
  v_talep public.degisiklik_talepleri;
  v_kayit public.kayitlar;
  v_yeni public.kayitlar;
  v_patch jsonb;
begin
  if not public.is_yonetici() then
    raise exception 'Bu işlem için yönetici yetkisi gerekir.' using errcode = '42501';
  end if;
  select * into v_talep from public.degisiklik_talepleri
    where id = p_talep_id and user_id = public.current_klinik_id() for update;
  if not found then raise exception 'Talep bulunamadı.'; end if;
  if v_talep.durum <> 'bekliyor' then raise exception 'Bu talep zaten sonuçlandırılmış.'; end if;

  if p_onay then
    select * into v_kayit from public.kayitlar
      where id = v_talep.kayit_id and user_id = v_talep.user_id for update;
    if not found then raise exception 'Kayıt artık mevcut değil; talebi reddedin.'; end if;

    if v_talep.islem = 'sil' then
      delete from public.kayitlar where id = v_kayit.id;
    else
      select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into v_patch
      from jsonb_each(coalesce(v_talep.yeni_deger, '{}'::jsonb)) e
      where e.key = any (array[
        'tarih','saat','hasta','dis_no','islem','kategori','adet','birim_prim','toplam_prim',
        'birim_ucret','toplam_ucret','not_text','teslim_durumu','simantasyon_durumu']);
      v_yeni := jsonb_populate_record(v_kayit, v_patch);
      update public.kayitlar set
        tarih = v_yeni.tarih, saat = v_yeni.saat, hasta = v_yeni.hasta, dis_no = v_yeni.dis_no,
        islem = v_yeni.islem, kategori = v_yeni.kategori, adet = v_yeni.adet,
        birim_prim = v_yeni.birim_prim, toplam_prim = v_yeni.toplam_prim,
        birim_ucret = v_yeni.birim_ucret, toplam_ucret = v_yeni.toplam_ucret,
        not_text = v_yeni.not_text, teslim_durumu = v_yeni.teslim_durumu,
        simantasyon_durumu = v_yeni.simantasyon_durumu
      where id = v_kayit.id;
    end if;
  end if;

  update public.degisiklik_talepleri set
    durum = case when p_onay then 'onaylandi' else 'reddedildi' end,
    yonetici_notu = coalesce(p_not, ''),
    karar_veren = auth.uid(),
    karar_tarihi = now()
  where id = p_talep_id
  returning * into v_talep;
  return v_talep;
end $$;
revoke all on function public.degisiklik_talebi_karar(uuid, boolean, text) from public, anon;
grant execute on function public.degisiklik_talebi_karar(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------------
-- 8) STORAGE (hasta-filmleri): yol öneki = klinik kimliği
-- ---------------------------------------------------------------------
drop policy if exists "hasta_filmleri_select_own" on storage.objects;
drop policy if exists "hasta_filmleri_insert_own" on storage.objects;
drop policy if exists "hasta_filmleri_delete_own" on storage.objects;
drop policy if exists "hasta_filmleri_sec" on storage.objects;
drop policy if exists "hasta_filmleri_ekle" on storage.objects;
drop policy if exists "hasta_filmleri_sil" on storage.objects;

create policy "hasta_filmleri_sec" on storage.objects for select to authenticated
  using (bucket_id = 'hasta-filmleri' and (storage.foldername(name))[1] = (select public.current_klinik_id())::text);
create policy "hasta_filmleri_ekle" on storage.objects for insert to authenticated
  with check (bucket_id = 'hasta-filmleri' and (storage.foldername(name))[1] = (select public.current_klinik_id())::text);
create policy "hasta_filmleri_sil" on storage.objects for delete to authenticated
  using (
    bucket_id = 'hasta-filmleri'
    and (storage.foldername(name))[1] = (select public.current_klinik_id())::text
    and (
      (select public.is_yonetici())
      or exists (
        select 1 from public.filmler f
        where f.user_id = (select public.current_klinik_id())
          and (f.storage_path = storage.objects.name or f.thumb_path = storage.objects.name)
          and f.doktor_id = (select public.current_doktor_id())
      )
    )
  );

-- Yardımcı fonksiyonlar: tüm politikalar "to authenticated" olduğundan anonim erişim gerekmez.
-- (kayitlar_gorunum bilerek view sahibinin yetkisiyle çalışır: prim gizleme bunu gerektirir;
--  kiracı filtresi view'ın kendi WHERE koşulundadır.)
do $$
declare f text;
begin
  foreach f in array array[
    'public.current_klinik_id()', 'public.current_rol()', 'public.current_doktor_id()', 'public.is_yonetici()',
    'public.is_own_doktor(uuid)', 'public.doktor_yazabilir(uuid)', 'public.klinik_bugun()',
    'public.kayit_dogrudan_duzenlenebilir(text)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
  -- Tetikleyici fonksiyonları doğrudan çağrılmaz
  revoke all on function public.degisiklik_talebi_hazirla() from public, anon, authenticated;
  revoke all on function public.hastalar_doktor_ad_koruma() from public, anon, authenticated;
end $$;

notify pgrst, 'reload schema';
