-- İKİ SEÇENEKLİ PLAN TESTİ — tek başına çalıştırılmaz. teklif-fiyati-test.sql'in yardımcılarını kullanır:
-- "begin; [supabase_plan_secenekleri.sql] [teklif-fiyati-test.sql] <bu dosya> rollback;" içinde çalıştırın.
create function pg_temp.plan(ad text) returns text language sql as $$
  select string_agg(coalesce(nullif(secenek, ''), '-') || ':' || islem || ':' || durum || case when secilmedi then '*' else '' end, ' ' order by islem)
  from public.tedavi_planlari where hasta = ad;
$$;
select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'klinik'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare
  a text := '__Seçenek İpek__'; b text := '__Seçenek Eski__';
  js jsonb := '[{"kod":"A","fiyat":30000,"liste":33000,"eksik":0,"adet":4},{"kod":"B","fiyat":45000,"liste":50000,"eksik":0,"adet":3}]';
begin
  insert into public.hastalar (hasta_adi) values (a), (b);
  insert into public.tedavi_planlari (hasta, islem, durum, secenek) values
    (a, '1ortak', 'Planlandı', ''), (a, '2kopru', 'Planlandı', 'A'), (a, '3implant', 'Onaylandı', 'B'), (a, '4eski', 'Tamamlandı', 'B'), (a, '5iptal', 'İptal', 'B'),
    (b, '1ortak', 'Planlandı', ''), (b, '2kopru', 'Planlandı', 'A'), (b, '3implant', 'Planlandı', 'B');

  update public.hastalar set not_text = pg_temp.etiket('bekliyor'), teklif_secenekler = js where hasta_adi in (a, b);
  perform pg_temp.kontrol('S: fiyat verilince kart boş, planlar açık', '0/0 -:1ortak:Planlandı A:2kopru:Planlandı B:3implant:Onaylandı B:4eski:Tamamlandı B:5iptal:İptal', pg_temp.kart(a) || ' ' || pg_temp.plan(a));

  update public.hastalar set not_text = pg_temp.etiket('kabul', '2026-12-31'), teklif_secilen = 'A', teklif_fiyati = 30000, teklif_liste_toplami = 33000 where hasta_adi = a;
  perform pg_temp.kontrol('S: A kabul, yalnız A fiyatı karta geçer', '1/30000', pg_temp.kart(a));
  perform pg_temp.kontrol('S: B''nin yapılmamış kalemi Seçilmedi olur', '-:1ortak:Planlandı A:2kopru:Planlandı B:3implant:İptal* B:4eski:Tamamlandı B:5iptal:İptal', pg_temp.plan(a));
  perform pg_temp.kontrol('S: kart açıklaması seçeneği yazar', 'Kabul edilen teklif (Seçenek A)', (select aciklama from public.odemeler where hasta = a));
  update public.hastalar set telefon = '1' where hasta_adi = a;
  perform pg_temp.kontrol('S: başka güncelleme bir şey değiştirmez', '1/30000', pg_temp.kart(a));

  update public.hastalar set not_text = pg_temp.etiket('bekliyor') where hasta_adi = a;
  perform pg_temp.kontrol('S: geri alınca kart ve seçim boşalır', '0/0 true', pg_temp.kart(a) || ' ' || (select (teklif_secilen is null and teklif_fiyati is null and teklif_secenekler = js)::text from public.hastalar where hasta_adi = a));
  perform pg_temp.kontrol('S: geri alınca B geri gelir, elle iptal edilen gelmez', '-:1ortak:Planlandı A:2kopru:Planlandı B:3implant:Planlandı B:4eski:Tamamlandı B:5iptal:İptal', pg_temp.plan(a));

  update public.hastalar set not_text = pg_temp.etiket('kabul'), teklif_secilen = 'B', teklif_fiyati = 45000, teklif_liste_toplami = 50000 where hasta_adi = a;
  perform pg_temp.kontrol('S: sonra B kabul edilebilir', '1/45000 A:2kopru:İptal*', pg_temp.kart(a) || ' ' || (select secenek || ':' || islem || ':' || durum || '*' from public.tedavi_planlari where hasta = a and secilmedi));

  -- Yeni teklif: eski anlaşma kalır, etiketler kapanır
  update public.hastalar set not_text = pg_temp.etiket('bekliyor'), teklif_secilen = null, teklif_odeme_id = null, teklif_fiyati = 5000, teklif_secenekler = '[{"kod":"","fiyat":5000}]' where hasta_adi = a;
  perform pg_temp.kontrol('S: yeni teklifte eski kart kalır, seçilmeyen geri gelmez', '1/45000 -:1ortak:Planlandı -:2kopru:İptal* -:3implant:Planlandı -:4eski:Tamamlandı -:5iptal:İptal', pg_temp.kart(a) || ' ' || pg_temp.plan(a));

  -- Eski sürüm seçeneği sormadan kabul yazar
  update public.hastalar set not_text = pg_temp.etiket('kabul') where hasta_adi = b;
  perform pg_temp.kontrol('S: seçimsiz kabul karta yazmaz, planı kapatmaz', '0/0 -:1ortak:Planlandı A:2kopru:Planlandı B:3implant:Planlandı', pg_temp.kart(b) || ' ' || pg_temp.plan(b));
  update public.hastalar set teklif_secilen = 'B', teklif_fiyati = 45000 where hasta_adi = b;
  perform pg_temp.kontrol('S: seçenek sonradan işaretlenince karta geçer', '1/45000', pg_temp.kart(b));

  update public.hastalar set not_text = 'not' where hasta_adi = b;
  perform pg_temp.kontrol('S: takip kaldırılınca alanlar ve etiketler boşalır', 'true -:1ortak:Planlandı -:2kopru:İptal* -:3implant:Planlandı',
    (select (teklif_secenekler is null and teklif_secilen is null and teklif_fiyati is null)::text from public.hastalar where hasta_adi = b) || ' ' || pg_temp.plan(b));

  update public.hastalar set not_text = pg_temp.etiket('bekliyor'), teklif_secenekler = js where hasta_adi = b;
end $$;
reset role;

select set_config('request.jwt.claims', json_build_object('sub', (select v from _ctx where k = 'uid'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare b text := '__Seçenek Eski__';
begin
  begin
    update public.hastalar set teklif_secenekler = '[]' where hasta_adi = b;
    perform pg_temp.kontrol('S: doktor seçenek fiyatını değiştiremez', 'engel', 'İZİN');
  exception when insufficient_privilege then perform pg_temp.kontrol('S: doktor seçenek fiyatını değiştiremez', 'engel', 'engel'); end;
  begin
    update public.hastalar set teklif_secilen = 'A' where hasta_adi = b;
    perform pg_temp.kontrol('S: doktor seçeneği işaretleyemez', 'engel', 'İZİN');
  exception when insufficient_privilege then perform pg_temp.kontrol('S: doktor seçeneği işaretleyemez', 'engel', 'engel'); end;
end $$;
reset role;

select test, beklenen, gercek, case when beklenen = gercek then 'OK' else 'HATA' end as sonuc from _sonuc order by sira;
