-- =====================================================================
-- İki seçenekli tedavi planı (supabase_teklif_fiyati.sql üzerine kurulur)
--   * Plan kalemi ortak ('') ya da Seçenek A / B olur. Ortak kalemler iki seçeneğin fiyatına da dahildir.
--   * Hasta birini kabul edince (teklif_secilen + teklif "kabul") diğer seçeneğin yapılmamış kalemleri kapanır:
--     durum 'İptal' + secilmedi. Eski EXE/APK bunları iptal sayar, toplamlara katmaz. Geri almada açılır.
--   * Seçim yapılana kadar teklif_fiyati boştur: eski sürümden gelen kabul karta yanlış tutar yazamaz.
-- Tekrar çalıştırılabilir; mevcut veriyi değiştirmez.
-- =====================================================================

alter table public.tedavi_planlari
  add column if not exists secenek text not null default '',
  add column if not exists secilmedi boolean not null default false;
alter table public.tedavi_planlari drop constraint if exists tedavi_planlari_secenek_check;
alter table public.tedavi_planlari add constraint tedavi_planlari_secenek_check check (secenek in ('', 'A', 'B'));

alter table public.hastalar
  add column if not exists teklif_secenekler jsonb,
  add column if not exists teklif_secilen text;

comment on column public.tedavi_planlari.secenek is 'Boş: ortak kalem; A / B: hastaya sunulan seçenek';
comment on column public.tedavi_planlari.secilmedi is 'Hasta diğer seçeneği kabul etti (durum İptal kalır)';
comment on column public.hastalar.teklif_secenekler is 'Verilen fiyatlar: [{kod, fiyat, liste, eksik, adet}]; tek planda kod boştur';
comment on column public.hastalar.teklif_secilen is 'Kabul edilen seçenek (A / B)';

create or replace function public.hastalar_teklif_fiyati()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_eski text := public.teklif_durumu(old.not_text);
  v_yeni text := public.teklif_durumu(new.not_text);
  v_kart numeric;
  v_tarih text;
  v_ad text := lower(translate(btrim(new.hasta_adi), 'Iİ', 'ıi'));
begin
  -- Fiyatı yalnızca yönetici belirler (doktor görür, değiştiremez). Seçimi boşaltmak (yeni plan) serbesttir.
  if public.current_rol() = 'doktor' and (
       new.teklif_fiyati is distinct from old.teklif_fiyati
    or new.teklif_liste_toplami is distinct from old.teklif_liste_toplami
    or new.teklif_kart_toplami is distinct from old.teklif_kart_toplami
    or new.teklif_odeme_id is distinct from old.teklif_odeme_id
    or new.teklif_secenekler is distinct from old.teklif_secenekler
    or (new.teklif_secilen is not null and new.teklif_secilen is distinct from old.teklif_secilen)
  ) then
    raise exception 'Hastaya verilen fiyatı yalnızca yönetici değiştirebilir.' using errcode = '42501';
  end if;

  -- Takip tamamen kaldırıldı: teklif alanları da boşalır, kart satırı yerinde kalır
  if v_eski is not null and v_yeni is null then
    new.teklif_fiyati := null;
    new.teklif_liste_toplami := null;
    new.teklif_kart_toplami := null;
    new.teklif_odeme_id := null;
    new.teklif_secenekler := null;
    new.teklif_secilen := null;
  end if;

  -- Seçim uygulamaca boşaltıldı (yeni teklif / yeni seçenekli plan / takip kaldırıldı): eski etiketler kapanır,
  -- kabul edilen seçeneğin kalemleri ortak olur. Böylece yeni seçenekler eskilerle karışmaz.
  if old.teklif_secilen is not null and new.teklif_secilen is null then
    update public.tedavi_planlari p set secenek = ''
     where p.user_id = new.user_id and p.secenek <> ''
       and lower(translate(btrim(p.hasta), 'Iİ', 'ıi')) = v_ad;
  end if;

  if v_yeni is null then
    return new;
  end if;

  -- Kabul geri alındı: kabulle oluşan satır, üstüne ödeme yazılmadıysa ve tutarı değişmediyse silinir.
  -- Kabulden sonraki YENİ teklifte uygulama teklif_odeme_id'yi kendisi boşaltır; eski anlaşma yerinde kalır.
  if v_eski = 'kabul' and v_yeni in ('bekliyor', 'red') and new.teklif_odeme_id is not null then
    delete from public.odemeler o
     where o.id = new.teklif_odeme_id and o.user_id = new.user_id
       and coalesce(o.tutar, 0) = 0 and o.toplam_tutar = old.teklif_fiyati;
    if not found and exists (
      select 1 from public.odemeler o where o.id = new.teklif_odeme_id and o.user_id = new.user_id
    ) then
      raise exception 'Kabul edilen tutarın kart satırı sonradan değiştirilmiş. Önce ödeme kartındaki satırı düzeltin.'
        using errcode = 'P0001';
    end if;
    new.teklif_odeme_id := null;
  end if;

  -- Seçenekli teklifte kabul geri alındı: diğer seçenek geri gelir, hasta yeniden seçer
  if v_eski = 'kabul' and v_yeni in ('bekliyor', 'red') and new.teklif_secilen is not null then
    update public.tedavi_planlari p set durum = 'Planlandı', secilmedi = false
     where p.user_id = new.user_id and p.secilmedi and p.secenek <> '' and p.durum = 'İptal'
       and lower(translate(btrim(p.hasta), 'Iİ', 'ıi')) = v_ad;
    new.teklif_secilen := null;
    new.teklif_fiyati := null;
    new.teklif_liste_toplami := null;
  end if;

  if v_yeni is distinct from v_eski
    or new.teklif_fiyati is distinct from old.teklif_fiyati
    or new.teklif_secenekler is distinct from old.teklif_secenekler
  then
    select coalesce(sum(o.toplam_tutar), 0) into v_kart
      from public.odemeler o
     where o.user_id = new.user_id
       and lower(translate(btrim(o.hasta), 'Iİ', 'ıi')) = v_ad
       and coalesce(o.orto_tur, '') = '';

    if v_yeni = 'bekliyor' then
      new.teklif_kart_toplami := v_kart;
    elsif v_yeni = 'kabul'
      -- İkinci koşul: eski sürüm seçeneği sormadan "kabul" yazdı, seçenek sonradan işaretlendi
      and (v_eski is distinct from 'kabul' or (old.teklif_fiyati is null and new.teklif_secilen is not null))
      and new.teklif_fiyati > 0 and new.teklif_odeme_id is null
      -- Fiyat verildikten sonra karta elle toplam yazıldıysa o tutar esastır, ikinci kez eklenmez
      and v_kart <= coalesce(new.teklif_kart_toplami, v_kart)
    then
      v_tarih := coalesce(
        substring(new.not_text from '\[TeklifTakip:\{[^\n]*?"kararTarihi":"(\d{4}-\d{2}-\d{2})"'),
        to_char(now() at time zone 'Europe/Istanbul', 'YYYY-MM-DD')
      );
      new.teklif_odeme_id := gen_random_uuid();
      insert into public.odemeler (id, user_id, hasta, tarih, tutar, toplam_tutar, odeme_yontemi, aciklama)
      values (new.teklif_odeme_id, new.user_id, new.hasta_adi, v_tarih, 0, new.teklif_fiyati, 'Nakit',
              'Kabul edilen teklif' || coalesce(' (Seçenek ' || new.teklif_secilen || ')', ''));
    end if;
  end if;

  -- Hasta bir seçeneği kabul etti: diğerinin yapılmamış kalemleri kapanır (silinmez)
  if v_yeni = 'kabul' and new.teklif_secilen is not null and new.teklif_secilen is distinct from old.teklif_secilen then
    update public.tedavi_planlari p set durum = 'İptal', secilmedi = true
     where p.user_id = new.user_id and p.secenek not in ('', new.teklif_secilen)
       and p.durum in ('Planlandı', 'Onaylandı')
       and lower(translate(btrim(p.hasta), 'Iİ', 'ıi')) = v_ad;
  end if;
  return new;
end $function$;

revoke all on function public.hastalar_teklif_fiyati() from public, anon, authenticated;
