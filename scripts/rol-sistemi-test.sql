-- ROL SİSTEMİ YETKİ TESTİ
-- Bu dosya tek başına çalıştırılmaz: scripts/rol-sistemi-test.ps1 onu
-- "begin; [migration;] <bu dosya> rollback;" içine sararak çalıştırır. Hiçbir şey kalıcı olmaz.
-- Geçici bir auth kullanıcısı + doktor üyeliği oluşturup gerçek RLS altında dener.

create temp table _ctx (k text primary key, v text);
create temp table _sonuc (sira serial, test text, beklenen text, gercek text);
grant all on _ctx, _sonuc to authenticated, anon;
grant usage on sequence _sonuc_sira_seq to authenticated, anon;

-- Bağlam: klinik sahibi, en çok geçmiş kaydı olan doktor (D) ve başka bir doktor (O)
insert into _ctx
select 'klinik', user_id::text from public.doktorlar group by user_id order by count(*) desc limit 1;
insert into _ctx
select 'D', k.doktor_id::text from public.kayitlar k
where k.user_id = (select v::uuid from _ctx where k = 'klinik') and k.doktor_id is not null
  and k.tarih ~ '^\d{4}-\d{2}-\d{2}$' and k.tarih < public.klinik_bugun()
  -- Gerçek giriş hesabı olan hekime ikinci üyelik eklenemez
  and not exists (select 1 from public.klinik_uyeleri u where u.doktor_id = k.doktor_id)
group by k.doktor_id order by count(*) desc limit 1;
insert into _ctx
select 'O', d.id::text from public.doktorlar d
where d.user_id = (select v::uuid from _ctx where k = 'klinik') and d.id <> (select v::uuid from _ctx where k = 'D')
order by (select count(*) from public.kayitlar k where k.doktor_id = d.id) desc limit 1;
insert into _ctx values ('doktor_uid', '00000000-0000-4000-8000-00000000d0c7');
insert into _ctx
select 'D_gecmis_kayit', k.id::text from public.kayitlar k
where k.doktor_id = (select v::uuid from _ctx where k = 'D') and k.tarih ~ '^\d{4}-\d{2}-\d{2}$' and k.tarih < public.klinik_bugun()
order by k.tarih desc limit 1;
insert into _ctx
select 'O_kayit', k.id::text from public.kayitlar k where k.doktor_id = (select v::uuid from _ctx where k = 'O') limit 1;
insert into _ctx
select 'O_randevu', r.id::text from public.randevular r where r.doktor_id = (select v::uuid from _ctx where k = 'O') limit 1;
insert into _ctx
select 'odeme', o.id::text from public.odemeler o where o.user_id = (select v::uuid from _ctx where k = 'klinik') limit 1;

-- Beklenen sayılar (süper kullanıcı gözüyle)
insert into _ctx select 'n_kayit', count(*)::text from public.kayitlar where user_id = (select v::uuid from _ctx where k = 'klinik');
insert into _ctx select 'n_kayit_D', count(*)::text from public.kayitlar where user_id = (select v::uuid from _ctx where k = 'klinik') and doktor_id = (select v::uuid from _ctx where k = 'D');
-- Doktor tabloda kendi kayıtlarına ek olarak hekimsiz 0 ₺ kayıtları (anamnez, otomatik kanal adımları) da görür
insert into _ctx select 'n_kayit_D_tablo', count(*)::text from public.kayitlar where user_id = (select v::uuid from _ctx where k = 'klinik')
  and (doktor_id = (select v::uuid from _ctx where k = 'D') or (doktor_id is null and birim_prim = 0 and toplam_prim = 0));
insert into _ctx select 'n_hasta', count(*)::text from public.hastalar where user_id = (select v::uuid from _ctx where k = 'klinik');
insert into _ctx select 'n_randevu', count(*)::text from public.randevular where user_id = (select v::uuid from _ctx where k = 'klinik');
insert into _ctx select 'n_odeme', count(*)::text from public.odemeler where user_id = (select v::uuid from _ctx where k = 'klinik');
insert into _ctx select 'n_film', count(*)::text from public.filmler where user_id = (select v::uuid from _ctx where k = 'klinik');
insert into _ctx select 'n_uye', (count(*) + 1)::text from public.klinik_uyeleri where klinik_id = (select v::uuid from _ctx where k = 'klinik');
insert into _ctx select 'n_obj', count(*)::text from storage.objects where bucket_id = 'hasta-filmleri' and (storage.foldername(name))[1] = (select v from _ctx where k = 'klinik');

-- Geçici doktor giriş hesabı
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
values ((select v::uuid from _ctx where k = 'doktor_uid'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        'rol-test-doktor@example.invalid', '', now(), now(), now(), '{}'::jsonb, '{}'::jsonb);
insert into public.klinik_uyeleri (auth_user_id, klinik_id, rol, doktor_id)
values ((select v::uuid from _ctx where k = 'doktor_uid'), (select v::uuid from _ctx where k = 'klinik'), 'doktor', (select v::uuid from _ctx where k = 'D'));

-- =====================================================================
-- YÖNETİCİ
-- =====================================================================
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'klinik'), 'role', 'authenticated')::text, true);
set local role authenticated;

insert into _sonuc (test, beklenen, gercek) values
  ('Y: rol', 'yonetici', public.current_rol()),
  ('Y: kayitlar sayısı', (select v from _ctx where k = 'n_kayit'), (select count(*)::text from public.kayitlar)),
  ('Y: kayitlar_gorunum sayısı', (select v from _ctx where k = 'n_kayit'), (select count(*)::text from public.kayitlar_gorunum)),
  ('Y: gizli prim satırı', '0', (select count(*)::text from public.kayitlar_gorunum where prim_gizli)),
  ('Y: hastalar', (select v from _ctx where k = 'n_hasta'), (select count(*)::text from public.hastalar)),
  ('Y: filmler', (select v from _ctx where k = 'n_film'), (select count(*)::text from public.filmler)),
  ('Y: storage dosyaları', (select v from _ctx where k = 'n_obj'), (select count(*)::text from storage.objects where bucket_id = 'hasta-filmleri')),
  ('Y: film gelen kutusu görünür', 'evet', case when (select count(*) from public.film_gelen_kutusu) > 0 then 'evet' else 'hayır' end),
  ('Y: WA ayarları görünür', 'evet', case when (select count(*) from public.wa_hatirlatma_ayarlari) > 0 then 'evet' else 'hayır' end),
  ('Y: üyeler (mevcut + test doktoru)', (select v from _ctx where k = 'n_uye'), (select count(*)::text from public.klinik_uyeleri));

do $$
declare n int;
begin
  begin
    insert into public.kayitlar (tarih, hasta, islem, doktor_id) values ('2020-01-01', '__ROL_TEST__', 'TEST', (select v::uuid from _ctx where k = 'O'));
    insert into _sonuc (test, beklenen, gercek) values ('Y: geçmiş tarihli kayıt ekle (user_id varsayılanı)', 'izin', 'izin');
    delete from public.kayitlar where hasta = '__ROL_TEST__';
  exception when others then
    insert into _sonuc (test, beklenen, gercek) values ('Y: geçmiş tarihli kayıt ekle (user_id varsayılanı)', 'izin', 'ENGEL: ' || sqlerrm);
  end;
  update public.kayitlar set not_text = not_text where id = (select v::uuid from _ctx where k = 'D_gecmis_kayit');
  get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('Y: geçmiş kaydı düzenle', '1', n::text);
  update public.odemeler set tutar = tutar where id = (select v::uuid from _ctx where k = 'odeme');
  get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('Y: ödeme düzenle', '1', n::text);
  begin
    insert into public.degisiklik_talepleri (kayit_id, islem, yeni_deger) values ((select v::uuid from _ctx where k = 'D_gecmis_kayit'), 'sil', null);
    insert into _sonuc (test, beklenen, gercek) values ('Y: talep oluşturamaz', 'engel', 'İZİN VERİLDİ');
  exception when others then
    insert into _sonuc (test, beklenen, gercek) values ('Y: talep oluşturamaz', 'engel', 'engel');
  end;
end $$;

reset role;

-- =====================================================================
-- DOKTOR
-- =====================================================================
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'doktor_uid'), 'role', 'authenticated')::text, true);
set local role authenticated;

insert into _sonuc (test, beklenen, gercek) values
  ('D: rol', 'doktor', public.current_rol()),
  ('D: klinik', (select v from _ctx where k = 'klinik'), public.current_klinik_id()::text),
  ('D: tüm hastalar', (select v from _ctx where k = 'n_hasta'), (select count(*)::text from public.hastalar)),
  ('D: tüm randevular', (select v from _ctx where k = 'n_randevu'), (select count(*)::text from public.randevular)),
  ('D: tüm ödemeler (okuma)', (select v from _ctx where k = 'n_odeme'), (select count(*)::text from public.odemeler)),
  ('D: tüm filmler', (select v from _ctx where k = 'n_film'), (select count(*)::text from public.filmler)),
  ('D: storage dosyaları', (select v from _ctx where k = 'n_obj'), (select count(*)::text from storage.objects where bucket_id = 'hasta-filmleri')),
  ('D: kayitlar tablosu = kendi + hekimsiz 0 ₺', (select v from _ctx where k = 'n_kayit_D_tablo'),(select count(*)::text from public.kayitlar)),
  ('D: kayitlar_gorunum = tümü', (select v from _ctx where k = 'n_kayit'), (select count(*)::text from public.kayitlar_gorunum)),
  ('D: başkasının primi görünür satır', '0', (select count(*)::text from public.kayitlar_gorunum where doktor_id is distinct from (select v::uuid from _ctx where k = 'D') and (birim_prim is not null or toplam_prim is not null))),
  ('D: kendi primi görünür', (select v from _ctx where k = 'n_kayit_D'), (select count(*)::text from public.kayitlar_gorunum where doktor_id = (select v::uuid from _ctx where k = 'D') and toplam_prim is not null)),
  ('D: film gelen kutusu', '0', (select count(*)::text from public.film_gelen_kutusu)),
  ('D: WA ayarları', '0', (select count(*)::text from public.wa_hatirlatma_ayarlari)),
  ('D: üyeler (yalnız kendisi)', '1', (select count(*)::text from public.klinik_uyeleri));

do $$
declare n int; v_id uuid; v_talep uuid;
begin
  -- Kendi adına bugünkü kayıt
  begin
    insert into public.kayitlar (tarih, hasta, islem, doktor_id) values (public.klinik_bugun(), '__ROL_TEST__', 'TEST', (select v::uuid from _ctx where k = 'D')) returning id into v_id;
    insert into _ctx values ('D_bugun_kayit', v_id::text);
    insert into _sonuc (test, beklenen, gercek) values ('D: kendi adına bugünkü kayıt ekle', 'izin', 'izin');
  exception when others then
    insert into _sonuc (test, beklenen, gercek) values ('D: kendi adına bugünkü kayıt ekle', 'izin', 'ENGEL: ' || sqlerrm);
  end;
  -- Başka hekim adına kayıt
  begin
    insert into public.kayitlar (tarih, hasta, islem, doktor_id) values (public.klinik_bugun(), '__ROL_TEST__', 'TEST', (select v::uuid from _ctx where k = 'O'));
    insert into _sonuc (test, beklenen, gercek) values ('D: başka hekim adına kayıt', 'engel', 'İZİN VERİLDİ');
  exception when others then
    insert into _sonuc (test, beklenen, gercek) values ('D: başka hekim adına kayıt', 'engel', 'engel');
  end;
  -- Hekimsiz 0 ₺ anamnez / tarihi belirsiz kayıt (insert + returning)
  begin
    insert into public.kayitlar (tarih, hasta, islem, doktor_id, not_text) values ('Belirsiz', '__ROL_TEST__', 'TEST', null, '[Tarih Belirsiz] test') returning id into v_id;
    insert into _sonuc (test, beklenen, gercek) values ('D: hekimsiz 0 ₺ tarihi belirsiz kayıt ekle', 'izin', 'izin');
  exception when others then
    insert into _sonuc (test, beklenen, gercek) values ('D: hekimsiz 0 ₺ tarihi belirsiz kayıt ekle', 'izin', 'ENGEL: ' || sqlerrm);
  end;
  -- Hekimsiz ama primli kayıt
  begin
    insert into public.kayitlar (tarih, hasta, islem, doktor_id, not_text, birim_prim, toplam_prim) values ('Belirsiz', '__ROL_TEST__', 'TEST', null, '[Anamnez]', 100, 100);
    insert into _sonuc (test, beklenen, gercek) values ('D: hekimsiz primli kayıt', 'engel', 'İZİN VERİLDİ');
  exception when others then
    insert into _sonuc (test, beklenen, gercek) values ('D: hekimsiz primli kayıt', 'engel', 'engel');
  end;
  -- Hekimsiz etiketsiz kayıt
  begin
    insert into public.kayitlar (tarih, hasta, islem, doktor_id) values (public.klinik_bugun(), '__ROL_TEST__', 'TEST', null);
    insert into _sonuc (test, beklenen, gercek) values ('D: hekimsiz normal kayıt', 'engel', 'İZİN VERİLDİ');
  exception when others then
    insert into _sonuc (test, beklenen, gercek) values ('D: hekimsiz normal kayıt', 'engel', 'engel');
  end;
  -- Kendi bugünkü kaydını düzenle
  v_id := (select v::uuid from _ctx where k = 'D_bugun_kayit');
  update public.kayitlar set not_text = 'duzenlendi' where id = v_id;
  get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: kendi bugünkü kaydını düzenle', '1', n::text);
  -- Bugünkü kaydı geçmişe taşı
  begin
    update public.kayitlar set tarih = '2020-01-01' where id = v_id;
    insert into _sonuc (test, beklenen, gercek) values ('D: kaydı geçmiş tarihe taşı', 'engel', 'İZİN VERİLDİ');
  exception when others then
    insert into _sonuc (test, beklenen, gercek) values ('D: kaydı geçmiş tarihe taşı', 'engel', 'engel');
  end;
  -- Kendi geçmiş kaydı
  update public.kayitlar set not_text = 'x' where id = (select v::uuid from _ctx where k = 'D_gecmis_kayit');
  get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: kendi geçmiş kaydını doğrudan düzenle', '0', n::text);
  delete from public.kayitlar where id = (select v::uuid from _ctx where k = 'D_gecmis_kayit');
  get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: kendi geçmiş kaydını doğrudan sil', '0', n::text);
  -- Başkasının kaydı / randevusu
  update public.kayitlar set not_text = 'x' where id = (select v::uuid from _ctx where k = 'O_kayit');
  get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: başka hekimin kaydını düzenle', '0', n::text);
  update public.randevular set not_text = not_text where id = (select v::uuid from _ctx where k = 'O_randevu');
  get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: başka hekimin randevusunu düzenle', '0', n::text);
  delete from public.randevular where id = (select v::uuid from _ctx where k = 'O_randevu');
  get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: başka hekimin randevusunu sil', '0', n::text);
  -- Ödeme / tarife / doktor
  begin
    insert into public.odemeler (hasta, tarih, tutar) values ('__ROL_TEST__', public.klinik_bugun(), 1);
    insert into _sonuc (test, beklenen, gercek) values ('D: ödeme ekle', 'engel', 'İZİN VERİLDİ');
  exception when others then
    insert into _sonuc (test, beklenen, gercek) values ('D: ödeme ekle', 'engel', 'engel');
  end;
  update public.odemeler set tutar = tutar + 1 where id = (select v::uuid from _ctx where k = 'odeme');
  get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: ödeme düzenle', '0', n::text);
  update public.tarife set birim_prim = birim_prim + 1;
  get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: tarife düzenle', '0', n::text);
  update public.doktorlar set not_text = 'x';
  get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: doktor tanımlarını düzenle', '0', n::text);
  delete from public.hastalar;
  get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: hasta sil', '0', n::text);
  -- Hasta ekle / adını değiştir
  begin
    insert into public.hastalar (hasta_adi) values ('__ROL_TEST_HASTA__') returning id into v_id;
    insert into _sonuc (test, beklenen, gercek) values ('D: hasta ekle', 'izin', 'izin');
    begin
      update public.hastalar set hasta_adi = '__ROL_TEST_HASTA_2__' where id = v_id;
      insert into _sonuc (test, beklenen, gercek) values ('D: hasta adını değiştir', 'engel', 'İZİN VERİLDİ');
    exception when others then
      insert into _sonuc (test, beklenen, gercek) values ('D: hasta adını değiştir', 'engel', 'engel');
    end;
  exception when others then
    insert into _sonuc (test, beklenen, gercek) values ('D: hasta ekle', 'izin', 'ENGEL: ' || sqlerrm);
  end;
  -- Değişiklik talepleri
  begin
    insert into public.degisiklik_talepleri (kayit_id, islem, yeni_deger, aciklama)
    values ((select v::uuid from _ctx where k = 'D_gecmis_kayit'), 'guncelle', '{"not_text":"__ROL_TEST_ONAYLI__","doktor_id":"00000000-0000-0000-0000-000000000000","user_id":"00000000-0000-0000-0000-000000000000"}', 'test')
    returning id into v_talep;
    insert into _ctx values ('talep', v_talep::text);
    insert into _sonuc (test, beklenen, gercek) values ('D: kendi geçmiş kaydı için talep', 'izin', 'izin');
  exception when others then
    insert into _sonuc (test, beklenen, gercek) values ('D: kendi geçmiş kaydı için talep', 'izin', 'ENGEL: ' || sqlerrm);
  end;
  insert into _sonuc (test, beklenen, gercek) values ('D: talepte eski değer dolu', 'evet',
    (select case when eski_deger ? 'islem' then 'evet' else 'hayır' end from public.degisiklik_talepleri where id = v_talep));
  begin
    insert into public.degisiklik_talepleri (kayit_id, islem) values ((select v::uuid from _ctx where k = 'O_kayit'), 'sil');
    insert into _sonuc (test, beklenen, gercek) values ('D: başkasının kaydı için talep', 'engel', 'İZİN VERİLDİ');
  exception when others then
    insert into _sonuc (test, beklenen, gercek) values ('D: başkasının kaydı için talep', 'engel', 'engel');
  end;
  begin
    perform public.degisiklik_talebi_karar(v_talep, true, '');
    insert into _sonuc (test, beklenen, gercek) values ('D: kendi talebini onayla', 'engel', 'İZİN VERİLDİ');
  exception when others then
    insert into _sonuc (test, beklenen, gercek) values ('D: kendi talebini onayla', 'engel', 'engel');
  end;
  -- Storage silme Supabase tarafından SQL ile yasak (storage.protect_delete); Storage API testinde denenir.
  begin
    insert into storage.objects (bucket_id, name) values ('hasta-filmleri', 'baska-klinik/__rol_test__.jpg');
    insert into _sonuc (test, beklenen, gercek) values ('D: başka klasöre dosya yükle', 'engel', 'İZİN VERİLDİ');
  exception when others then
    insert into _sonuc (test, beklenen, gercek) values ('D: başka klasöre dosya yükle', 'engel',
      case when sqlerrm ilike '%row-level security%' then 'engel' else 'BAŞKA HATA: ' || sqlerrm end);
  end;
  begin
    insert into storage.objects (bucket_id, name) values ('hasta-filmleri', (select v from _ctx where k = 'klinik') || '/__rol_test__.jpg');
    insert into _sonuc (test, beklenen, gercek) values ('D: klinik klasörüne dosya yükle', 'izin', 'izin');
  exception when others then
    insert into _sonuc (test, beklenen, gercek) values ('D: klinik klasörüne dosya yükle', 'izin', 'ENGEL: ' || sqlerrm);
  end;
end $$;

reset role;

-- =====================================================================
-- YÖNETİCİ TALEBİ ONAYLAR
-- =====================================================================
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'klinik'), 'role', 'authenticated')::text, true);
set local role authenticated;

insert into _sonuc (test, beklenen, gercek) values
  ('Y: bekleyen talebi görür', '1', (select count(*)::text from public.degisiklik_talepleri where durum = 'bekliyor'));
select public.degisiklik_talebi_karar((select v::uuid from _ctx where k = 'talep'), true, 'test onay');
insert into _sonuc (test, beklenen, gercek) values
  ('Y: onay sonrası kayıt güncellendi', '__ROL_TEST_ONAYLI__', (select not_text from public.kayitlar where id = (select v::uuid from _ctx where k = 'D_gecmis_kayit'))),
  ('Y: onayda doktor_id değişmedi', (select v from _ctx where k = 'D'), (select doktor_id::text from public.kayitlar where id = (select v::uuid from _ctx where k = 'D_gecmis_kayit'))),
  ('Y: talep durumu', 'onaylandi', (select durum from public.degisiklik_talepleri where id = (select v::uuid from _ctx where k = 'talep')));

reset role;

-- =====================================================================
-- ANONİM
-- =====================================================================
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
do $$
begin
  begin
    perform 1 from public.kayitlar_gorunum limit 1;
    insert into _sonuc (test, beklenen, gercek) values ('A: anonim kayitlar_gorunum', 'engel', 'İZİN VERİLDİ');
  exception when others then
    insert into _sonuc (test, beklenen, gercek) values ('A: anonim kayitlar_gorunum', 'engel', 'engel');
  end;
end $$;
insert into _sonuc (test, beklenen, gercek) values
  ('A: anonim storage', '0', (select count(*)::text from storage.objects where bucket_id = 'hasta-filmleri'));
reset role;

select sira, case when beklenen = gercek then 'OK' else 'HATA' end as durum, test, beklenen, gercek
from _sonuc order by sira;
