-- =====================================================================
-- DENETİM DÜZELTMELERİ (2026-12-19)
-- docs/denetim/rls-guvenlik.md ve docs/denetim/hasta-yolculugu.md bulguları.
-- supabase_rol_sistemi.sql, supabase_hekimsiz_kayitlar.sql, supabase_konsultasyon_cevap.sql
-- ve supabase_orto.sql'den SONRA çalıştırılmalıdır. Tekrar çalıştırılabilir (idempotent).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Kayıt silinince tedavi planı kalemi yeniden açılır (hasta yolculuğu §4)
--    Hangi yoldan silinirse silinsin (kayıt, toplu silme, randevu "Gelmedi", lab "Tekrar Aç",
--    onaylanan silme talebi) o kayıtla "Tamamlandı" yapılmış plan kalemi "Planlandı"ya döner.
--    BEFORE DELETE: FK (on delete set null) bağı koparmadan önce çalışır.
-- ---------------------------------------------------------------------
create or replace function public.kayit_silinince_plan_ac()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.tedavi_planlari
     set durum = 'Planlandı', tamamlanan_kayit_id = null
   where tamamlanan_kayit_id = old.id
     and user_id = old.user_id
     and durum = 'Tamamlandı';
  return old;
end $$;
revoke all on function public.kayit_silinince_plan_ac() from public, anon, authenticated;
drop trigger if exists trg_kayit_silinince_plan_ac on public.kayitlar;
create trigger trg_kayit_silinince_plan_ac before delete on public.kayitlar
  for each row execute function public.kayit_silinince_plan_ac();

-- ---------------------------------------------------------------------
-- 2) Doktor prim koruması (RLS bulgu 1)
--    Prim istemcide tarifeden hesaplanır (diş bazlı ortalama, marka satırları); tarifeyle birebir
--    karşılaştırma meşru kayıtları kırar. Bu yüzden: doktor hesabının yazdığı birim prim kliniğin
--    tarifesindeki en yüksek birim primi aşamaz, toplam = adet × birim olmalıdır, adet ≤ 32.
--    (Teslimde primin açılması gibi meşru güncellemeler nedeniyle prim dondurulmaz.)
-- ---------------------------------------------------------------------
create or replace function public.kayitlar_doktor_prim_koruma()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_ust numeric;
begin
  if public.current_rol() is distinct from 'doktor' then return new; end if;

  if tg_op = 'UPDATE'
     and new.birim_prim is not distinct from old.birim_prim
     and new.toplam_prim is not distinct from old.toplam_prim
     and new.adet is not distinct from old.adet then
    return new;
  end if;

  if coalesce(new.birim_prim, 0) = 0 and coalesce(new.toplam_prim, 0) = 0 then return new; end if;

  select coalesce(max(t.birim_prim), 0) into v_ust from public.tarife t where t.user_id = new.user_id;
  if new.birim_prim < 0 or new.birim_prim > v_ust then
    raise exception 'Prim tarifedeki en yüksek birim primi aşamaz.' using errcode = '42501';
  end if;
  if coalesce(new.adet, 0) < 0 or coalesce(new.adet, 0) > 32 then
    raise exception 'Geçersiz adet.' using errcode = '42501';
  end if;
  if abs(coalesce(new.toplam_prim, 0) - coalesce(new.adet, 0) * coalesce(new.birim_prim, 0)) > 1 then
    raise exception 'Toplam prim, adet × birim prim ile uyuşmuyor.' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.kayitlar_doktor_prim_koruma() from public, anon, authenticated;
drop trigger if exists trg_kayitlar_doktor_prim_koruma on public.kayitlar;
create trigger trg_kayitlar_doktor_prim_koruma before insert or update on public.kayitlar
  for each row execute function public.kayitlar_doktor_prim_koruma();

-- ---------------------------------------------------------------------
-- 3) Değişiklik talebi (RLS bulgu 7)
--    (a) Doktor bekleyen talepte yalnızca iptal edebilir / açıklamayı değiştirebilir; yeni_deger
--        oluşturulduktan sonra değişmez (yöneticinin gördüğü değer uygulanır).
--    (b) Onayda prim üst sınırı denetlenir, toplam prim adet × birim primden yeniden hesaplanır.
-- ---------------------------------------------------------------------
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
    -- Doktor yalnızca bekleyen talebini iptal edebilir / açıklamasını düzeltebilir
    if old.durum <> 'bekliyor' or new.durum not in ('bekliyor', 'iptal') then
      raise exception 'Sonuçlanmış talep değiştirilemez.' using errcode = '42501';
    end if;
    new.id := old.id; new.user_id := old.user_id; new.talep_eden := old.talep_eden;
    new.doktor_id := old.doktor_id; new.tablo := old.tablo; new.kayit_id := old.kayit_id;
    new.islem := old.islem; new.eski_deger := old.eski_deger; new.yonetici_notu := old.yonetici_notu;
    new.karar_veren := old.karar_veren; new.karar_tarihi := old.karar_tarihi; new.created_at := old.created_at;
    new.yeni_deger := old.yeni_deger;
  end if;
  return new;
end $$;

create or replace function public.degisiklik_talebi_karar(p_talep_id uuid, p_onay boolean, p_not text default '')
returns public.degisiklik_talepleri
language plpgsql security definer set search_path = '' as $$
declare
  v_talep public.degisiklik_talepleri;
  v_kayit public.kayitlar;
  v_yeni public.kayitlar;
  v_patch jsonb;
  v_ust numeric;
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
        'tarih','saat','hasta','dis_no','islem','kategori','adet','birim_prim',
        'birim_ucret','toplam_ucret','not_text','teslim_durumu','simantasyon_durumu']);
      v_yeni := jsonb_populate_record(v_kayit, v_patch);
      select coalesce(max(t.birim_prim), 0) into v_ust from public.tarife t where t.user_id = v_kayit.user_id;
      if coalesce(v_yeni.birim_prim, 0) > greatest(v_ust, coalesce(v_kayit.birim_prim, 0)) then
        raise exception 'Talepteki birim prim tarifedeki en yüksek primi aşıyor; talebi reddedin.';
      end if;
      v_yeni.toplam_prim := round(coalesce(v_yeni.adet, 0) * coalesce(v_yeni.birim_prim, 0), 2);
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
-- 4) Hasta kartı: doktor ad, hekim geçmişi ve atamayı değiştiremez (RLS bulgu 9)
--    Doktor yalnızca atanmamış hastayı kendine alabilir (bu durumda geçmiş de güncellenebilir).
-- ---------------------------------------------------------------------
create or replace function public.hastalar_doktor_ad_koruma()
returns trigger language plpgsql set search_path = '' as $$
declare v_sahiplenme boolean;
begin
  if public.current_rol() = 'doktor' then
    if new.hasta_adi is distinct from old.hasta_adi then
      raise exception 'Hasta adını yalnızca yönetici değiştirebilir.' using errcode = '42501';
    end if;
    v_sahiplenme := old.doktor_id is null and new.doktor_id = public.current_doktor_id();
    if new.doktor_id is distinct from old.doktor_id and not v_sahiplenme then
      raise exception 'Hasta atamasını yalnızca yönetici değiştirebilir.' using errcode = '42501';
    end if;
    if new.doktor_gecmisi is distinct from old.doktor_gecmisi and not v_sahiplenme then
      raise exception 'Hekim geçmişini yalnızca yönetici değiştirebilir.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.hastalar_doktor_ad_koruma() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5) Film dosyası silme: doktor yalnızca kendi yüklediği nesneyi silebilir (RLS bulgu 5)
-- ---------------------------------------------------------------------
create unique index if not exists uq_filmler_storage_path on public.filmler (storage_path) where storage_path <> '';
create unique index if not exists uq_filmler_thumb_path on public.filmler (thumb_path) where coalesce(thumb_path, '') <> '';

drop policy if exists "hasta_filmleri_sil" on storage.objects;
create policy "hasta_filmleri_sil" on storage.objects for delete to authenticated
  using (
    bucket_id = 'hasta-filmleri'
    and (storage.foldername(name))[1] = (select public.current_klinik_id())::text
    and (
      (select public.is_yonetici())
      or (
        owner_id = (select auth.uid())::text
        and exists (
          select 1 from public.filmler f
          where f.user_id = (select public.current_klinik_id())
            and (f.storage_path = storage.objects.name or f.thumb_path = storage.objects.name)
            and f.doktor_id = (select public.current_doktor_id())
        )
      )
    )
  );

-- ---------------------------------------------------------------------
-- 6) Sağlık bilgisi değişiklik geçmişi (RLS bulgu 6)
-- ---------------------------------------------------------------------
create table if not exists public.hasta_saglik_gecmis (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  hasta_saglik_id uuid not null,
  degistiren uuid,
  islem text not null,
  eski jsonb,
  yeni jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_hasta_saglik_gecmis on public.hasta_saglik_gecmis (user_id, hasta_saglik_id, created_at desc);
alter table public.hasta_saglik_gecmis enable row level security;
drop policy if exists hasta_saglik_gecmis_sec on public.hasta_saglik_gecmis;
create policy hasta_saglik_gecmis_sec on public.hasta_saglik_gecmis for select to authenticated
  using (user_id = (select public.current_klinik_id()));
revoke all on public.hasta_saglik_gecmis from anon, authenticated;
grant select on public.hasta_saglik_gecmis to authenticated;
grant select, insert on public.hasta_saglik_gecmis to service_role;

create or replace function public.hasta_saglik_gecmis_yaz()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.hasta_saglik_gecmis (user_id, hasta_saglik_id, degistiren, islem, eski, yeni)
  values (coalesce(new.user_id, old.user_id), coalesce(new.id, old.id), auth.uid(), tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
revoke all on function public.hasta_saglik_gecmis_yaz() from public, anon, authenticated;
drop trigger if exists trg_hasta_saglik_gecmis on public.hasta_saglik;
create trigger trg_hasta_saglik_gecmis after insert or update or delete on public.hasta_saglik
  for each row execute function public.hasta_saglik_gecmis_yaz();

-- ---------------------------------------------------------------------
-- 7) olusturan_id istemciden yazılamaz (RLS bulgu 12)
--    auth.uid() NULL olan service role betikleri kendi değerini yazabilir.
-- ---------------------------------------------------------------------
create or replace function public.olusturan_zorla()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.olusturan_id := coalesce(auth.uid(), new.olusturan_id);
  else new.olusturan_id := old.olusturan_id; end if;
  return new;
end $$;
revoke all on function public.olusturan_zorla() from public, anon, authenticated;
do $$
declare t text;
begin
  foreach t in array array[
    'hastalar','hasta_saglik','kayitlar','odemeler','tedavi_planlari','randevular','filmler',
    'notlar','lab_isleri','receteler','konsultasyonlar','orto_hastalar','cerrahi_hastalar','cerrahi_bilgilendirmeler'
  ] loop
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = t and column_name = 'olusturan_id'
    ) then
      execute format('drop trigger if exists trg_%s_olusturan on public.%I', t, t);
      execute format(
        'create trigger trg_%s_olusturan before insert or update on public.%I for each row execute function public.olusturan_zorla()',
        t, t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 8) SECURITY DEFINER fonksiyonunda boş search_path (RLS bulgu 13)
-- ---------------------------------------------------------------------
alter function public.filmler_konsultasyon_kontrol() set search_path = '';

-- ---------------------------------------------------------------------
-- 9) Yapay zekâ kotası: atomik kontrol, pasif / üyeliksiz hesap kullanamaz (RLS bulgu 14)
-- ---------------------------------------------------------------------
create or replace function public.ai_kota_tuket(p_dakika int, p_gun int)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.current_klinik_id() is null then return false; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  if (select count(*) from public.ai_kullanim
        where user_id = auth.uid() and created_at > now() - interval '1 minute') >= p_dakika
     or (select count(*) from public.ai_kullanim
        where user_id = auth.uid() and created_at > now() - interval '1 day') >= p_gun then
    return false;
  end if;
  insert into public.ai_kullanim (user_id, islem) values (auth.uid(), 'analyze-xray');
  return true;
end $$;
revoke all on function public.ai_kota_tuket(int, int) from public, anon;
grant execute on function public.ai_kota_tuket(int, int) to authenticated;

-- ---------------------------------------------------------------------
-- 10) Üyeliği olmayan hesap artık yönetici sayılmaz (RLS bulgu 4)
--     Önce bütün mevcut hesapların üyelik satırı olduğu doğrulandı (2026-12-19: 0 üyeliksiz hesap).
--     Açık kayıtla gelen yeni hesap hiçbir veriye erişemez.
-- ---------------------------------------------------------------------
create or replace function public.current_klinik_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select m.klinik_id from public.klinik_uyeleri m
  where m.auth_user_id = auth.uid() and m.aktif;
$$;
create or replace function public.current_rol()
returns text language sql stable security definer set search_path = '' as $$
  select m.rol from public.klinik_uyeleri m
  where m.auth_user_id = auth.uid() and m.aktif;
$$;

-- klinik_uyeleri'ne istemciden yazılamaz (supabase_schema.sql'deki toplu grant'a karşı)
revoke insert, update, delete on public.klinik_uyeleri from anon, authenticated;

notify pgrst, 'reload schema';
