-- PRİM KONTROL TESTİ — tek başına çalıştırılmaz:
-- "begin; [supabase_prim_kontrol.sql] <bu dosya> rollback;" içinde çalıştırın.
create temp table _ctx (k text primary key, v text);
create temp table _sonuc (sira serial, test text, beklenen text, gercek text);
grant all on _ctx, _sonuc to authenticated;
grant usage on sequence _sonuc_sira_seq to authenticated;

insert into _ctx select 'klinik', user_id::text from public.kayitlar group by user_id order by count(*) desc limit 1;
insert into _ctx values ('uid', '00000000-0000-4000-8000-00000000c0d8');
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select v::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'prim-test@example.invalid', '', now(), now(), now(), '{}', '{}'
from _ctx where k = 'uid';
insert into public.klinik_uyeleri (auth_user_id, klinik_id, rol, doktor_id)
select (select v::uuid from _ctx where k = 'uid'), (select v::uuid from _ctx where k = 'klinik'), 'doktor', min(id::text)::uuid
from public.doktorlar where user_id = (select v::uuid from _ctx where k = 'klinik')
  and id not in (select doktor_id from public.klinik_uyeleri where doktor_id is not null);
insert into _ctx select 'kayit', id::text from public.kayitlar where user_id = (select v::uuid from _ctx where k = 'klinik') and toplam_prim > 0 limit 1;

create function pg_temp.kontrol(t text, b text, g text) returns void language sql as $$
  insert into _sonuc (test, beklenen, gercek) values (t, b, coalesce(g, '(boş)'));
$$;

select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'klinik'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare r uuid := (select v::uuid from _ctx where k = 'kayit'); p numeric := (select toplam_prim from public.kayitlar where id = r);
begin
  insert into public.prim_kontrolleri (kayit_id, durum, prim) values (r, 'dogru', p);
  insert into public.prim_kontrolleri (kayit_id, durum, prim) values (r, 'yanlis', p)
    on conflict (kayit_id) do update set durum = excluded.durum, prim = excluded.prim;
  perform pg_temp.kontrol('Y: işaret tek satırdır, sonuncusu geçerlidir', '1/yanlis', (select count(*) || '/' || min(durum) from public.prim_kontrolleri where kayit_id = r));
  perform pg_temp.kontrol('Y: işaret primi değiştirmez', p::text, (select toplam_prim::text from public.kayitlar where id = r));
  begin
    update public.prim_kontrolleri set durum = 'belki' where kayit_id = r;
    perform pg_temp.kontrol('Y: başka durum yazılamaz', 'engel', 'İZİN');
  exception when check_violation then perform pg_temp.kontrol('Y: başka durum yazılamaz', 'engel', 'engel'); end;
end $$;
reset role;

select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'uid'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare r uuid := (select v::uuid from _ctx where k = 'kayit'); n int;
begin
  perform pg_temp.kontrol('D: işaretleri göremez', '0', (select count(*)::text from public.prim_kontrolleri));
  delete from public.prim_kontrolleri; get diagnostics n = row_count;
  perform pg_temp.kontrol('D: silemez', '0', n::text);
  begin
    insert into public.prim_kontrolleri (kayit_id, durum, prim) values (r, 'dogru', 1);
    perform pg_temp.kontrol('D: ekleyemez', 'engel', 'İZİN');
  exception when insufficient_privilege or unique_violation then perform pg_temp.kontrol('D: ekleyemez', 'engel', 'engel'); end;
end $$;
reset role;

select test, beklenen, gercek, case when beklenen = gercek then 'OK' else 'HATA' end as sonuc from _sonuc order by sira;
