-- CERRAHİ YETKİ TESTİ — tek başına çalıştırılmaz: "begin; [supabase_cerrahi.sql] <bu dosya> rollback;" içinde çalıştırın.
create temp table _ctx (k text primary key, v text);
create temp table _sonuc (sira serial, test text, beklenen text, gercek text);
grant all on _ctx, _sonuc to authenticated, anon;
grant usage on sequence _sonuc_sira_seq to authenticated, anon;

insert into _ctx select 'klinik', user_id::text from public.hastalar group by user_id order by count(*) desc limit 1;
insert into _ctx select 'D', min(id::text) from public.doktorlar where user_id = (select v::uuid from _ctx where k = 'klinik')
  and id not in (select doktor_id from public.klinik_uyeleri where doktor_id is not null);
insert into _ctx select 'h1', min(id::text) from public.hastalar where user_id = (select v::uuid from _ctx where k = 'klinik');
insert into _ctx select 'kayit', min(id::text) from public.kayitlar where user_id = (select v::uuid from _ctx where k = 'klinik');
insert into _ctx values ('uid', '00000000-0000-4000-8000-00000000c0c7'), ('yabanci', '00000000-0000-4000-8000-00000000c0c8');
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select v::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '-cerrahi-test@example.invalid', '', now(), now(), now(), '{}', '{}'
from _ctx where k in ('uid', 'yabanci');
insert into public.klinik_uyeleri (auth_user_id, klinik_id, rol, doktor_id)
select (select v::uuid from _ctx where k = 'uid'), (select v::uuid from _ctx where k = 'klinik'), 'doktor', (select v::uuid from _ctx where k = 'D');

-- YÖNETİCİ
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'klinik'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare n int;
begin
  insert into public.cerrahi_hastalar (hasta_id, doktor_id) values ((select v::uuid from _ctx where k = 'h1'), (select v::uuid from _ctx where k = 'D'))
    on conflict (hasta_id) do update set asama = 'hazir';
  update public.cerrahi_hastalar set asama = 'tomo' where hasta_id = (select v::uuid from _ctx where k = 'h1'); get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('Y: kart ekler ve düzenler', '1', n::text);
  insert into public.implantlar (kayit_id, dis_no, marka, cap, boy) values ((select v::uuid from _ctx where k = 'kayit'), '__T__', 'X', 4.1, 10);
  insert into _sonuc (test, beklenen, gercek) values ('Y: implant ekler', '1', (select count(*)::text from public.implantlar where dis_no = '__T__'));
  begin
    insert into public.implantlar (kayit_id, dis_no) values ((select v::uuid from _ctx where k = 'kayit'), '__T__');
    insert into _sonuc (test, beklenen, gercek) values ('Y: aynı dişe ikinci ölçü', 'engel', 'İZİN');
  exception when unique_violation then insert into _sonuc (test, beklenen, gercek) values ('Y: aynı dişe ikinci ölçü', 'engel', 'engel'); end;
end $$;
reset role;

-- DOKTOR
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'uid'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare n int;
begin
  insert into _sonuc (test, beklenen, gercek) values
    ('D: kartı görür', '1', (select count(*)::text from public.cerrahi_hastalar where hasta_id = (select v::uuid from _ctx where k = 'h1'))),
    ('D: implantı görür', '1', (select count(*)::text from public.implantlar where dis_no = '__T__'));
  update public.cerrahi_hastalar set asama = 'bitti'; get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: kart düzenleyemez', '0', n::text);
  delete from public.implantlar; get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: implant silemez', '0', n::text);
  begin
    insert into public.implantlar (kayit_id, dis_no) values ((select v::uuid from _ctx where k = 'kayit'), '__D__');
    insert into _sonuc (test, beklenen, gercek) values ('D: implant ekleyemez', 'engel', 'İZİN');
  exception when others then insert into _sonuc (test, beklenen, gercek) values ('D: implant ekleyemez', 'engel', 'engel'); end;
end $$;
reset role;

-- BAŞKA KLİNİK
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'yabanci'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
begin
  insert into _sonuc (test, beklenen, gercek) values
    ('X: kart göremez', '0', (select count(*)::text from public.cerrahi_hastalar)),
    ('X: implant göremez', '0', (select count(*)::text from public.implantlar));
  begin
    insert into public.cerrahi_hastalar (hasta_id) values ((select v::uuid from _ctx where k = 'h1'));
    insert into _sonuc (test, beklenen, gercek) values ('X: başka kliniğin hastasına kart', 'engel', 'İZİN');
  exception when others then insert into _sonuc (test, beklenen, gercek) values ('X: başka kliniğin hastasına kart', 'engel', 'engel'); end;
  begin
    insert into public.implantlar (kayit_id, dis_no) values ((select v::uuid from _ctx where k = 'kayit'), '__X__');
    insert into _sonuc (test, beklenen, gercek) values ('X: başka kliniğin kaydına implant', 'engel', 'İZİN');
  exception when others then insert into _sonuc (test, beklenen, gercek) values ('X: başka kliniğin kaydına implant', 'engel', 'engel'); end;
end $$;
reset role;

-- ANONİM
set local role anon;
do $$
begin
  perform 1 from public.cerrahi_hastalar;
  insert into _sonuc (test, beklenen, gercek) values ('A: anonim', 'engel', 'İZİN');
exception when others then insert into _sonuc (test, beklenen, gercek) values ('A: anonim', 'engel', 'engel'); end $$;
reset role;

-- BİLGİLENDİRME FORMU TESLİMİ
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'klinik'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
begin
  insert into public.cerrahi_bilgilendirmeler (hasta_id, ameliyat_tarihi, yontem, teslim_tarihi)
    values ((select v::uuid from _ctx where k = 'h1'), '2000-01-01', 'elden', '2000-01-01');
  insert into _sonuc (test, beklenen, gercek) values ('Y: teslim işaretler', '1',
    (select count(*)::text from public.cerrahi_bilgilendirmeler where ameliyat_tarihi = '2000-01-01'));
  begin
    insert into public.cerrahi_bilgilendirmeler (hasta_id, ameliyat_tarihi, yontem)
      values ((select v::uuid from _ctx where k = 'h1'), '2000-01-01', 'whatsapp');
    insert into _sonuc (test, beklenen, gercek) values ('Y: aynı ameliyata ikinci teslim', 'engel', 'İZİN');
  exception when unique_violation then insert into _sonuc (test, beklenen, gercek) values ('Y: aynı ameliyata ikinci teslim', 'engel', 'engel'); end;
  insert into public.wa_hatirlatma_loglari (hasta, randevu_tarihi, mesaj_metni, durum, tur)
    values ('__CERRAHI_TEST__', '2000-01-01', 'x', 'bekliyor', 'cerrahi_bilgi');
  begin
    insert into public.wa_hatirlatma_loglari (hasta, randevu_tarihi, mesaj_metni, durum, tur)
      values ('__CERRAHI_TEST__', '2000-01-01', 'x', 'bekliyor', 'cerrahi_bilgi');
    insert into _sonuc (test, beklenen, gercek) values ('Y: form WhatsApp ile ikinci kez sıraya giremez', 'engel', 'İZİN');
  exception when unique_violation then insert into _sonuc (test, beklenen, gercek) values ('Y: form WhatsApp ile ikinci kez sıraya giremez', 'engel', 'engel'); end;
  update public.wa_hatirlatma_loglari set durum = 'hata' where hasta = '__CERRAHI_TEST__';
  insert into public.wa_hatirlatma_loglari (hasta, randevu_tarihi, mesaj_metni, durum, tur)
    values ('__CERRAHI_TEST__', '2000-01-01', 'x', 'bekliyor', 'cerrahi_bilgi');
  insert into _sonuc (test, beklenen, gercek) values ('Y: gönderilemeyen form tekrar sıraya girer', '2',
    (select count(*)::text from public.wa_hatirlatma_loglari where hasta = '__CERRAHI_TEST__'));
end $$;
reset role;

select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'uid'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare n int;
begin
  insert into _sonuc (test, beklenen, gercek) values ('D: teslimi görür', '1',
    (select count(*)::text from public.cerrahi_bilgilendirmeler where ameliyat_tarihi = '2000-01-01'));
  delete from public.cerrahi_bilgilendirmeler; get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: teslim silemez', '0', n::text);
  begin
    insert into public.cerrahi_bilgilendirmeler (hasta_id, ameliyat_tarihi, yontem)
      values ((select v::uuid from _ctx where k = 'h1'), '2000-01-02', 'elden');
    insert into _sonuc (test, beklenen, gercek) values ('D: teslim işaretleyemez', 'engel', 'İZİN');
  exception when others then insert into _sonuc (test, beklenen, gercek) values ('D: teslim işaretleyemez', 'engel', 'engel'); end;
end $$;
reset role;

select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'yabanci'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
begin
  insert into _sonuc (test, beklenen, gercek) values ('X: teslimi göremez', '0',
    (select count(*)::text from public.cerrahi_bilgilendirmeler));
  begin
    insert into public.cerrahi_bilgilendirmeler (hasta_id, ameliyat_tarihi, yontem)
      values ((select v::uuid from _ctx where k = 'h1'), '2000-01-03', 'elden');
    insert into _sonuc (test, beklenen, gercek) values ('X: başka kliniğin hastasına teslim', 'engel', 'İZİN');
  exception when others then insert into _sonuc (test, beklenen, gercek) values ('X: başka kliniğin hastasına teslim', 'engel', 'engel'); end;
end $$;
reset role;

-- İMPLANT REF LİSTESİ
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'klinik'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
begin
  update public.implantlar set ref = 'C-4310' where dis_no = '__T__';
  insert into _sonuc (test, beklenen, gercek) values ('Y: implanta REF yazar', 'C-4310',
    (select ref from public.implantlar where dis_no = '__T__'));
  insert into public.implant_katalog (marka, ref, ref_anahtar, cap, boy) values ('__TEST__', 'SLV 4313', 'SLV4313', 4.3, 13);
  insert into _sonuc (test, beklenen, gercek) values ('Y: REF listesine ekler', '1',
    (select count(*)::text from public.implant_katalog where marka = '__TEST__'));
  begin
    insert into public.implant_katalog (marka, ref, ref_anahtar, cap, boy) values ('__TEST__', 'SLV-4313', 'SLV4313', 4.3, 11);
    insert into _sonuc (test, beklenen, gercek) values ('Y: aynı REF ikinci kez', 'engel', 'İZİN');
  exception when unique_violation then insert into _sonuc (test, beklenen, gercek) values ('Y: aynı REF ikinci kez', 'engel', 'engel'); end;
end $$;
reset role;

select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'uid'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
begin
  insert into _sonuc (test, beklenen, gercek) values ('D: REF listesini görür', '1',
    (select count(*)::text from public.implant_katalog where marka = '__TEST__'));
  begin
    insert into public.implant_katalog (marka, ref, ref_anahtar, cap, boy) values ('__TEST_D__', 'X1', 'X1', 4, 10);
    insert into _sonuc (test, beklenen, gercek) values ('D: REF listesine ekleyemez', 'engel', 'İZİN');
  exception when others then insert into _sonuc (test, beklenen, gercek) values ('D: REF listesine ekleyemez', 'engel', 'engel'); end;
end $$;
reset role;

select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'yabanci'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
begin
  insert into _sonuc (test, beklenen, gercek) values ('X: REF listesini göremez', '0',
    (select count(*)::text from public.implant_katalog));
end $$;
reset role;

-- Kayıt silinince implant ölçüsü de silinir
delete from public.kayitlar where id = (select v::uuid from _ctx where k = 'kayit');
insert into _sonuc (test, beklenen, gercek) values ('Kayıt silinince implant silinir', '0', (select count(*)::text from public.implantlar where dis_no = '__T__'));

select case when beklenen = gercek then 'OK' else 'HATA' end as durum, test, beklenen, gercek from _sonuc order by sira;
