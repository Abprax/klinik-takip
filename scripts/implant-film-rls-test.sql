-- İMPLANT FİLM KARARI YETKİ TESTİ — tek başına çalıştırılmaz: "begin; [supabase_implant_film.sql] <bu dosya> rollback;" içinde çalıştırın.
create temp table _ctx (k text primary key, v text);
create temp table _sonuc (sira serial, test text, beklenen text, gercek text);
grant all on _ctx, _sonuc to authenticated, anon;
grant usage on sequence _sonuc_sira_seq to authenticated, anon;

insert into _ctx select 'klinik', user_id::text from public.hastalar group by user_id order by count(*) desc limit 1;
insert into _ctx select 'D', min(id::text) from public.doktorlar where user_id = (select v::uuid from _ctx where k = 'klinik')
  and id not in (select doktor_id from public.klinik_uyeleri where doktor_id is not null);
insert into _ctx select 'f1', min(id::text) from public.filmler where user_id = (select v::uuid from _ctx where k = 'klinik');
insert into _ctx select 'f2', max(id::text) from public.filmler where user_id = (select v::uuid from _ctx where k = 'klinik');
insert into _ctx values ('uid', '00000000-0000-4000-8000-00000000c0c7'), ('yabanci', '00000000-0000-4000-8000-00000000c0c8');
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select v::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '-film-test@example.invalid', '', now(), now(), now(), '{}', '{}'
from _ctx where k in ('uid', 'yabanci');
insert into public.klinik_uyeleri (auth_user_id, klinik_id, rol, doktor_id)
select (select v::uuid from _ctx where k = 'uid'), (select v::uuid from _ctx where k = 'klinik'), 'doktor', (select v::uuid from _ctx where k = 'D');

-- YÖNETİCİ
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'klinik'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare n int;
begin
  insert into public.implant_film_kararlari (film_id, karar) values
    ((select v::uuid from _ctx where k = 'f1'), 'say'), ((select v::uuid from _ctx where k = 'f2'), 'sayma')
    on conflict (film_id) do update set karar = excluded.karar;
  insert into _sonuc (test, beklenen, gercek) values ('Y: karar ekler', '2', (select count(*)::text from public.implant_film_kararlari
    where film_id in (select v::uuid from _ctx where k in ('f1', 'f2'))));
  insert into public.implant_film_kararlari (film_id, karar) values ((select v::uuid from _ctx where k = 'f1'), 'sayma')
    on conflict (film_id) do update set karar = excluded.karar;
  insert into _sonuc (test, beklenen, gercek) values ('Y: kararı değiştirir', 'sayma',
    (select karar from public.implant_film_kararlari where film_id = (select v::uuid from _ctx where k = 'f1')));
  delete from public.implant_film_kararlari where film_id = (select v::uuid from _ctx where k = 'f2'); get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('Y: kararı siler', '1', n::text);
  begin
    insert into public.implant_film_kararlari (film_id, karar) values ((select v::uuid from _ctx where k = 'f2'), 'belki');
    insert into _sonuc (test, beklenen, gercek) values ('Y: geçersiz karar', 'engel', 'İZİN');
  exception when check_violation then insert into _sonuc (test, beklenen, gercek) values ('Y: geçersiz karar', 'engel', 'engel'); end;
end $$;
reset role;

-- DOKTOR
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'uid'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare n int;
begin
  insert into _sonuc (test, beklenen, gercek) values ('D: kararı görür', '1',
    (select count(*)::text from public.implant_film_kararlari where film_id = (select v::uuid from _ctx where k = 'f1')));
  update public.implant_film_kararlari set karar = 'say'; get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: karar değiştiremez', '0', n::text);
  delete from public.implant_film_kararlari; get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: karar silemez', '0', n::text);
  begin
    insert into public.implant_film_kararlari (film_id, karar) values ((select v::uuid from _ctx where k = 'f2'), 'say');
    insert into _sonuc (test, beklenen, gercek) values ('D: karar ekleyemez', 'engel', 'İZİN');
  exception when others then insert into _sonuc (test, beklenen, gercek) values ('D: karar ekleyemez', 'engel', 'engel'); end;
end $$;
reset role;

-- BAŞKA KLİNİK
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'yabanci'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
begin
  insert into _sonuc (test, beklenen, gercek) values ('X: karar göremez', '0', (select count(*)::text from public.implant_film_kararlari));
  begin
    insert into public.implant_film_kararlari (film_id, karar) values ((select v::uuid from _ctx where k = 'f2'), 'say');
    insert into _sonuc (test, beklenen, gercek) values ('X: başka kliniğin filmine karar', 'engel', 'İZİN');
  exception when others then insert into _sonuc (test, beklenen, gercek) values ('X: başka kliniğin filmine karar', 'engel', 'engel'); end;
end $$;
reset role;

-- ANONİM
set local role anon;
do $$
begin
  perform 1 from public.implant_film_kararlari;
  insert into _sonuc (test, beklenen, gercek) values ('A: anonim', 'engel', 'İZİN');
exception when others then insert into _sonuc (test, beklenen, gercek) values ('A: anonim', 'engel', 'engel'); end $$;
reset role;

-- Film taşınınca karar silinir (doktor hesabında da), hasta adı düzeltilince durur
insert into _ctx select 'h1', min(id::text) from public.hastalar where user_id = (select v::uuid from _ctx where k = 'klinik');
insert into _ctx select 'h2', max(id::text) from public.hastalar where user_id = (select v::uuid from _ctx where k = 'klinik');
update public.hastalar set hasta_adi = 'Deneme Bir' where id = (select v::uuid from _ctx where k = 'h1');
update public.hastalar set hasta_adi = 'Deneme İki' where id = (select v::uuid from _ctx where k = 'h2');
update public.filmler set hasta = 'Deneme Bir', doktor_id = (select v::uuid from _ctx where k = 'D') where id = (select v::uuid from _ctx where k = 'f1');
delete from public.implant_film_kararlari;
insert into public.implant_film_kararlari (user_id, film_id, karar) values ((select v::uuid from _ctx where k = 'klinik'), (select v::uuid from _ctx where k = 'f1'), 'say');
update public.filmler set hasta = 'DENEME BIR' where id = (select v::uuid from _ctx where k = 'f1');
insert into _sonuc (test, beklenen, gercek) values ('Yalnız harf büyüklüğü değişince karar durur', '1', (select count(*)::text from public.implant_film_kararlari));
update public.hastalar set hasta_adi = 'Deneme Üç' where id = (select v::uuid from _ctx where k = 'h1');
update public.filmler set hasta = 'Deneme Üç' where id = (select v::uuid from _ctx where k = 'f1');
insert into _sonuc (test, beklenen, gercek) values ('Hasta adı düzeltilince karar durur', '1', (select count(*)::text from public.implant_film_kararlari));
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'uid'), 'role', 'authenticated')::text, true);
set local role authenticated;
update public.filmler set hasta = 'Deneme İki' where id = (select v::uuid from _ctx where k = 'f1');
reset role;
insert into _sonuc (test, beklenen, gercek) values ('D: film başka hastaya taşınınca karar silinir', '0', (select count(*)::text from public.implant_film_kararlari));
insert into public.implant_film_kararlari (user_id, film_id, karar) values ((select v::uuid from _ctx where k = 'klinik'), (select v::uuid from _ctx where k = 'f1'), 'say');

-- Film silinince kararı da silinir
delete from public.filmler where id = (select v::uuid from _ctx where k = 'f1');
insert into _sonuc (test, beklenen, gercek) values ('Film silinince karar silinir', '0',
  (select count(*)::text from public.implant_film_kararlari where film_id = (select v::uuid from _ctx where k = 'f1')));

select case when beklenen = gercek then 'OK' else 'HATA' end as durum, test, beklenen, gercek from _sonuc order by sira;
