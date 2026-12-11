-- ORTO YETKİ TESTİ — tek başına çalıştırılmaz: "begin; [supabase_orto.sql] <bu dosya> rollback;" içinde çalıştırın.
create temp table _ctx (k text primary key, v text);
create temp table _sonuc (sira serial, test text, beklenen text, gercek text);
grant all on _ctx, _sonuc to authenticated, anon;
grant usage on sequence _sonuc_sira_seq to authenticated, anon;

insert into _ctx select 'klinik', user_id::text from public.hastalar group by user_id order by count(*) desc limit 1;
insert into _ctx select 'D', min(id::text) from public.doktorlar where user_id = (select v::uuid from _ctx where k = 'klinik')
  and id not in (select doktor_id from public.klinik_uyeleri where doktor_id is not null);
insert into _ctx select 'O', min(id::text) from public.doktorlar where user_id = (select v::uuid from _ctx where k = 'klinik')
  and id::text <> (select v from _ctx where k = 'D');
insert into _ctx select 'h1', min(id::text) from public.hastalar where user_id = (select v::uuid from _ctx where k = 'klinik');
insert into _ctx select 'h2', max(id::text) from public.hastalar where user_id = (select v::uuid from _ctx where k = 'klinik');
insert into _ctx values ('uid', '00000000-0000-4000-8000-00000000d0c7'), ('yabanci', '00000000-0000-4000-8000-00000000d0c8');
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select v::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '-orto-test@example.invalid', '', now(), now(), now(), '{}', '{}'
from _ctx where k in ('uid', 'yabanci');
insert into public.klinik_uyeleri (auth_user_id, klinik_id, rol, doktor_id)
select (select v::uuid from _ctx where k = 'uid'), (select v::uuid from _ctx where k = 'klinik'), 'doktor', (select v::uuid from _ctx where k = 'D');

-- YÖNETİCİ
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'klinik'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare n int;
begin
  insert into public.orto_hastalar (hasta_id, doktor_id) values
    ((select v::uuid from _ctx where k = 'h1'), (select v::uuid from _ctx where k = 'O')),
    ((select v::uuid from _ctx where k = 'h2'), (select v::uuid from _ctx where k = 'D'));
  insert into _sonuc (test, beklenen, gercek) values ('Y: kart ekler, yüzdeyi görür', '2', (select count(prim_yuzde)::text from public.orto_gorunum));
  update public.orto_hastalar set asama = 'aktif'; get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('Y: kart düzenler', '2', n::text);
  begin
    insert into public.orto_hastalar (hasta_id) values ((select v::uuid from _ctx where k = 'h1'));
    insert into _sonuc (test, beklenen, gercek) values ('Y: ikinci kart', 'engel', 'İZİN');
  exception when unique_violation then insert into _sonuc (test, beklenen, gercek) values ('Y: ikinci kart', 'engel', 'engel'); end;
  begin
    insert into public.odemeler (hasta, tarih, tutar, orto_tur) values ('__T__', '2026-01-01', 1, 'orto');
    insert into _sonuc (test, beklenen, gercek) values ('Y: orto ödemesi', 'izin', 'izin');
  exception when others then insert into _sonuc (test, beklenen, gercek) values ('Y: orto ödemesi', 'izin', sqlerrm); end;
end $$;
reset role;

-- DOKTOR
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'uid'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare n int;
begin
  insert into _sonuc (test, beklenen, gercek) values
    ('D: tüm kartları görür', '2', (select count(*)::text from public.orto_gorunum)),
    ('D: yalnız kendi yüzdesi', '1', (select count(prim_yuzde)::text from public.orto_gorunum)),
    ('D: tabloyu okuyamaz', '0', (select count(*)::text from public.orto_hastalar));
  update public.orto_hastalar set prim_yuzde = 99; get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: düzenleyemez', '0', n::text);
  delete from public.orto_hastalar; get diagnostics n = row_count;
  insert into _sonuc (test, beklenen, gercek) values ('D: silemez', '0', n::text);
  begin
    update public.orto_gorunum set prim_yuzde = 99;
    insert into _sonuc (test, beklenen, gercek) values ('D: görünümden yazamaz', 'engel', 'İZİN');
  exception when others then insert into _sonuc (test, beklenen, gercek) values ('D: görünümden yazamaz', 'engel', 'engel'); end;
end $$;
reset role;

-- BAŞKA KLİNİK
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'yabanci'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
begin
  insert into _sonuc (test, beklenen, gercek) values ('X: başka klinik göremez', '0', (select count(*)::text from public.orto_gorunum));
  begin
    insert into public.orto_hastalar (hasta_id) values ((select v::uuid from _ctx where k = 'h1'));
    insert into _sonuc (test, beklenen, gercek) values ('X: başka kliniğin hastasına kart', 'engel', 'İZİN');
  exception when others then insert into _sonuc (test, beklenen, gercek) values ('X: başka kliniğin hastasına kart', 'engel', 'engel'); end;
end $$;
reset role;

-- ANONİM
set local role anon;
do $$
begin
  perform 1 from public.orto_gorunum;
  insert into _sonuc (test, beklenen, gercek) values ('A: anonim', 'engel', 'İZİN');
exception when others then insert into _sonuc (test, beklenen, gercek) values ('A: anonim', 'engel', 'engel'); end $$;
reset role;

select case when beklenen = gercek then 'OK' else 'HATA' end as durum, test, beklenen, gercek from _sonuc order by sira;
