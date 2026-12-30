-- HASTAYA VERİLEN FİYAT TESTİ — tek başına çalıştırılmaz:
-- "begin; [supabase_teklif_fiyati.sql] <bu dosya> rollback;" içinde çalıştırın.
create temp table _ctx (k text primary key, v text);
create temp table _sonuc (sira serial, test text, beklenen text, gercek text);
grant all on _ctx, _sonuc to authenticated;
grant usage on sequence _sonuc_sira_seq to authenticated;

insert into _ctx select 'klinik', user_id::text from public.hastalar group by user_id order by count(*) desc limit 1;
insert into _ctx values ('uid', '00000000-0000-4000-8000-00000000c0d7');
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select v::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teklif-test@example.invalid', '', now(), now(), now(), '{}', '{}'
from _ctx where k = 'uid';
insert into public.klinik_uyeleri (auth_user_id, klinik_id, rol, doktor_id)
select (select v::uuid from _ctx where k = 'uid'), (select v::uuid from _ctx where k = 'klinik'), 'doktor', min(id::text)::uuid
from public.doktorlar where user_id = (select v::uuid from _ctx where k = 'klinik')
  and id not in (select doktor_id from public.klinik_uyeleri where doktor_id is not null);

create function pg_temp.etiket(d text, karar text default '') returns text language sql as $$
  select 'eski not [TeklifTakip:{"durum":"' || d || '","teklifTarihi":"2026-12-30","kararTarihi":"' || karar || '","redNedeni":""}]';
$$;
create function pg_temp.kart(ad text) returns text language sql as $$
  select count(*) || '/' || coalesce(sum(toplam_tutar), 0) from public.odemeler where hasta = ad and orto_tur = '';
$$;
create function pg_temp.kontrol(t text, b text, g text) returns void language sql as $$
  insert into _sonuc (test, beklenen, gercek) values (t, b, coalesce(g, '(boş)'));
$$;

-- YÖNETİCİ
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'klinik'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare a text := '__Teklif İpek__'; b text := '__Teklif Elle__'; c text := '__Teklif Red__'; d text := '__Teklif Doktor__';
begin
  insert into public.hastalar (hasta_adi) values (a), (b), (c), (d);

  update public.hastalar set not_text = pg_temp.etiket('bekliyor'), teklif_fiyati = 37000, teklif_liste_toplami = 41000 where hasta_adi in (a, b, c, d);
  perform pg_temp.kontrol('Fiyat verilince kart boş kalır', '0/0', pg_temp.kart(a));

  update public.hastalar set not_text = pg_temp.etiket('kabul', '2026-12-31') where hasta_adi = a;
  perform pg_temp.kontrol('Kabulde tutar karta geçer', '1/37000', pg_temp.kart(a));
  perform pg_temp.kontrol('Kart satırının tarihi karar tarihidir', '2026-12-31', (select tarih from public.odemeler where hasta = a));
  perform pg_temp.kontrol('Kart satırı teklife bağlıdır', 'true', (select (o.id = h.teklif_odeme_id)::text from public.odemeler o join public.hastalar h on h.hasta_adi = o.hasta where o.hasta = a));
  update public.hastalar set not_text = pg_temp.etiket('kabul', '2026-12-30') where hasta_adi = a;
  update public.hastalar set telefon = '1' where hasta_adi = a;
  perform pg_temp.kontrol('İkinci kabul / başka güncelleme yeniden yazmaz', '1/37000', pg_temp.kart(a));

  update public.hastalar set not_text = pg_temp.etiket('bekliyor') where hasta_adi = a;
  perform pg_temp.kontrol('Kabul geri alınınca satır silinir', '0/0', pg_temp.kart(a));
  update public.hastalar set not_text = pg_temp.etiket('kabul') where hasta_adi = a;
  perform pg_temp.kontrol('Yeniden kabulde yeniden yazılır', '1/37000', pg_temp.kart(a));

  update public.hastalar set not_text = pg_temp.etiket('bekliyor'), teklif_fiyati = 5000, teklif_odeme_id = null where hasta_adi = a;
  perform pg_temp.kontrol('Yeni teklifte eski anlaşma kalır', '1/37000', pg_temp.kart(a));
  update public.hastalar set not_text = pg_temp.etiket('kabul') where hasta_adi = a;
  perform pg_temp.kontrol('İkinci teklifin kabulü eklenir', '2/42000', pg_temp.kart(a));

  update public.odemeler set tutar = 1000 where hasta = a and toplam_tutar = 5000;
  begin
    update public.hastalar set not_text = pg_temp.etiket('red') where hasta_adi = a;
    perform pg_temp.kontrol('Ödeme yazılmış satır geri alınamaz', 'engel', 'İZİN');
  exception when others then perform pg_temp.kontrol('Ödeme yazılmış satır geri alınamaz', 'engel', 'engel'); end;

  update public.hastalar set not_text = 'eski not' where hasta_adi = a;
  perform pg_temp.kontrol('Takip kaldırılınca fiyat boşalır, kart kalır', 'true 2/42000', (select (teklif_fiyati is null and teklif_odeme_id is null)::text from public.hastalar where hasta_adi = a) || ' ' || pg_temp.kart(a));

  insert into public.odemeler (hasta, tarih, tutar, toplam_tutar) values (b, '2026-12-30', 10000, 37000);
  update public.hastalar set not_text = pg_temp.etiket('kabul') where hasta_adi = b;
  perform pg_temp.kontrol('Elle toplam yazıldıysa ikinci kez eklenmez', '1/37000', pg_temp.kart(b));

  update public.hastalar set not_text = pg_temp.etiket('red', '2026-12-30') where hasta_adi = c;
  perform pg_temp.kontrol('Redde borç oluşmaz, fiyat kalır', '0/0 37000', pg_temp.kart(c) || ' ' || (select teklif_fiyati::text from public.hastalar where hasta_adi = c));
end $$;
reset role;

-- DOKTOR
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'uid'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare d text := '__Teklif Doktor__';
begin
  begin
    update public.hastalar set teklif_fiyati = 1 where hasta_adi = d;
    perform pg_temp.kontrol('D: fiyatı değiştiremez', 'engel', 'İZİN');
  exception when insufficient_privilege then perform pg_temp.kontrol('D: fiyatı değiştiremez', 'engel', 'engel'); end;
  update public.hastalar set not_text = pg_temp.etiket('kabul') where hasta_adi = d;
  perform pg_temp.kontrol('D: işlem girince oluşan kabul karta geçer', '1/37000', pg_temp.kart(d));
end $$;
reset role;

select test, beklenen, gercek, case when beklenen = gercek then 'OK' else 'HATA' end as sonuc from _sonuc order by sira;
