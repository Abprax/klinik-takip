-- GELEN KUTUSU YETKİ TESTİ — tek başına çalıştırılmaz: "begin; [supabase_gelen_mesajlar.sql] <bu dosya> rollback;" içinde çalıştırın.
create temp table _ctx (k text primary key, v text);
create temp table _sonuc (sira serial, test text, beklenen text, gercek text);
grant all on _ctx, _sonuc to authenticated, anon;
grant usage on sequence _sonuc_sira_seq to authenticated, anon;

insert into _ctx select 'klinik', user_id::text from public.hastalar group by user_id order by count(*) desc limit 1;
insert into _ctx select 'D', min(id::text) from public.doktorlar where user_id = (select v::uuid from _ctx where k = 'klinik')
  and id not in (select doktor_id from public.klinik_uyeleri where doktor_id is not null);
insert into _ctx values ('uid', '00000000-0000-4000-8000-00000000c0c7'), ('yabanci', '00000000-0000-4000-8000-00000000c0c8');
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select v::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '-mesaj-test@example.invalid', '', now(), now(), now(), '{}', '{}'
from _ctx where k in ('uid', 'yabanci');
insert into public.klinik_uyeleri (auth_user_id, klinik_id, rol, doktor_id)
select (select v::uuid from _ctx where k = 'uid'), (select v::uuid from _ctx where k = 'klinik'), 'doktor', (select v::uuid from _ctx where k = 'D');

-- YÖNETİCİ (köprü bu hesapla yazar)
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'klinik'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare n int; v_klinik uuid := (select v::uuid from _ctx where k = 'klinik'); h_bos uuid; h_baska uuid;
begin
  insert into public.hastalar (user_id, hasta_adi) values (v_klinik, '__Mesaj Test Boş__') returning id into h_bos;
  insert into public.hastalar (user_id, hasta_adi, doktor_id)
    select v_klinik, '__Mesaj Test Başka__', id from public.doktorlar
     where user_id = v_klinik and id::text <> (select v from _ctx where k = 'D')
       and lower(coalesce(uzmanlik, '')) not like '%ortodon%' and lower(coalesce(uzmanlik, '')) not like '%cerrah%' limit 1
    returning id into h_baska;
  insert into public.wa_gelen_mesajlar (hasta_id, telefon, tur, metin, wa_message_id) values
    (h_bos, '905000000000', 'yazi', '__T__', '__T1__'), (h_baska, '905000000001', 'yazi', '__T__', '__T2__');
  insert into _sonuc (test, beklenen, gercek) values ('Y: mesaj ekler ve görür', '2', (select count(*)::text from public.wa_gelen_mesajlar where metin = '__T__'));
  begin
    insert into public.wa_gelen_mesajlar (hasta_id, telefon, tur, wa_message_id) values (h_bos, '9', 'yazi', '__T1__');
    insert into _sonuc (test, beklenen, gercek) values ('Y: aynı mesaj ikinci kez', 'engel', 'İZİN');
  exception when unique_violation then insert into _sonuc (test, beklenen, gercek) values ('Y: aynı mesaj ikinci kez', 'engel', 'engel'); end;
  update public.wa_gelen_mesajlar set ilgilenildi_at = now() where metin = '__T__'; get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('Y: ilgilenildi işaretler', '2', n::text);
  begin
    update public.wa_gelen_mesajlar set metin = 'x' where metin = '__T__';
    insert into _sonuc (test, beklenen, gercek) values ('Y: mesaj metnini değiştiremez', 'engel', 'İZİN');
  exception when insufficient_privilege then insert into _sonuc (test, beklenen, gercek) values ('Y: mesaj metnini değiştiremez', 'engel', 'engel'); end;
end $$;
reset role;

-- DOKTOR
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'uid'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare n int;
begin
  insert into _sonuc (test, beklenen, gercek) values ('D: mesajları görür', '2', (select count(*)::text from public.wa_gelen_mesajlar where metin = '__T__'));
  update public.wa_gelen_mesajlar set ilgilenildi_at = null where wa_message_id = '__T1__'; get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: sorumlusu olmayan hastada işaretler', '1', n::text);
  update public.wa_gelen_mesajlar set ilgilenildi_at = null where wa_message_id = '__T2__'; get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: başka hekimin hastasında işaretleyemez', '0', n::text);
  delete from public.wa_gelen_mesajlar where metin = '__T__'; get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: silemez', '0', n::text);
  begin
    insert into public.wa_gelen_mesajlar (hasta_id, telefon, tur, wa_message_id)
      select id, '9', 'yazi', '__D__' from public.hastalar where hasta_adi = '__Mesaj Test Boş__';
    insert into _sonuc (test, beklenen, gercek) values ('D: ekleyemez', 'engel', 'İZİN');
  exception when others then insert into _sonuc (test, beklenen, gercek) values ('D: ekleyemez', 'engel', 'engel'); end;
end $$;
reset role;

-- BAŞKA KLİNİK
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'yabanci'), 'role', 'authenticated')::text, true);
set local role authenticated;
insert into _sonuc (test, beklenen, gercek) select 'X: başka klinik görmez', '0', count(*)::text from public.wa_gelen_mesajlar;
reset role;

-- Hasta silinince mesajı da silinir
delete from public.hastalar where hasta_adi = '__Mesaj Test Boş__';
insert into _sonuc (test, beklenen, gercek) select 'Hasta silinince mesajı da silinir', '1', count(*)::text from public.wa_gelen_mesajlar where metin = '__T__';

select test, beklenen, gercek, case when beklenen = gercek then 'OK' else 'HATA' end as sonuc from _sonuc order by sira;
