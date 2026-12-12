-- =====================================================================
-- Hekimsiz (doktor_id boş) 0 ₺ kayıtlar
--   * Anamnez (mevcut ağız durumu) kayıtları hekime bağlanmaz.
--   * Kanal dolumu girilince otomatik eklenen "Kanal Başlangıcı" ve
--     "Kanal Ara Seansı (Biyomekanik Preparasyon)" adımları tarihi belirsiz ve hekimsizdir.
-- Doktor hesabı da bu kayıtları ekleyebilmeli ve (prim içermedikleri için) görebilmelidir.
-- Yönetici için davranış değişmez (doktor_yazabilir(null) zaten true).
-- =====================================================================

drop policy if exists kayitlar_ekle on public.kayitlar;
create policy kayitlar_ekle on public.kayitlar for insert to authenticated
  with check (
    user_id = (select public.current_klinik_id())
    and (
      public.doktor_yazabilir(doktor_id)
      or (
        doktor_id is null
        and birim_prim = 0 and toplam_prim = 0 and toplam_ucret = 0
        and not_text ~* '\[(Anamnez|Tarih Belirsiz)\]'
      )
    )
  );

drop policy if exists kayitlar_sec on public.kayitlar;
create policy kayitlar_sec on public.kayitlar for select to authenticated
  using (
    user_id = (select public.current_klinik_id())
    and (
      (select public.is_yonetici())
      or doktor_id = (select public.current_doktor_id())
      or (doktor_id is null and birim_prim = 0 and toplam_prim = 0)
    )
  );

-- Mevcut anamnez kayıtlarından hekim bilgisini kaldır (hepsi 0 ₺)
update public.kayitlar
   set doktor_id = null
 where doktor_id is not null
   and not_text ilike '%[Anamnez]%'
   and toplam_prim = 0;
