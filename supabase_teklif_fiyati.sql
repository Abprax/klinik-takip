-- =====================================================================
-- Hastaya verilen fiyat (teklif fiyatı)
--   * Fiyat hasta satırında durur, hasta kabul edene kadar borç sayılmaz.
--   * Teklif "kabul" olunca tutar ödeme kartına anlaşılan toplam olarak BİR KEZ yazılır. Tetikleyicide
--     yapılır: kabul doktor hesabından ya da eski EXE/APK sürümünden gelse de sonuç aynıdır.
--   * Karar durumu hastalar.not_text içindeki [TeklifTakip:{...}] etiketinden okunur.
-- Tekrar çalıştırılabilir; mevcut veriyi değiştirmez. Ardından supabase_plan_secenekleri.sql çalıştırılmalıdır:
-- tetikleyicinin güncel hali oradadır.
-- =====================================================================

alter table public.hastalar
  add column if not exists teklif_fiyati numeric,
  add column if not exists teklif_liste_toplami numeric,
  add column if not exists teklif_kart_toplami numeric,
  add column if not exists teklif_odeme_id uuid;

comment on column public.hastalar.teklif_fiyati is 'Hastaya verilen fiyat; kabul edilene kadar borç değildir';
comment on column public.hastalar.teklif_liste_toplami is 'Fiyat verildiği andaki plan liste toplamı';
comment on column public.hastalar.teklif_kart_toplami is 'Fiyat verildiği andaki genel (orto dışı) kart toplamı';
comment on column public.hastalar.teklif_odeme_id is 'Kabulle oluşan ödeme kartı satırı';

create or replace function public.teklif_durumu(p_not text)
returns text language sql immutable set search_path to '' as $$
  select substring(p_not from '\[TeklifTakip:\{[^\n]*?"durum":"(bekliyor|kabul|red)"');
$$;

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
begin
  -- Fiyatı yalnızca yönetici belirler (doktor görür, değiştiremez)
  if public.current_rol() = 'doktor' and (
       new.teklif_fiyati is distinct from old.teklif_fiyati
    or new.teklif_liste_toplami is distinct from old.teklif_liste_toplami
    or new.teklif_kart_toplami is distinct from old.teklif_kart_toplami
    or new.teklif_odeme_id is distinct from old.teklif_odeme_id
  ) then
    raise exception 'Hastaya verilen fiyatı yalnızca yönetici değiştirebilir.' using errcode = '42501';
  end if;

  -- Takip tamamen kaldırıldı: teklif alanları da boşalır, kart satırı yerinde kalır
  if v_eski is not null and v_yeni is null then
    new.teklif_fiyati := null;
    new.teklif_liste_toplami := null;
    new.teklif_kart_toplami := null;
    new.teklif_odeme_id := null;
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

  if v_yeni is distinct from v_eski or new.teklif_fiyati is distinct from old.teklif_fiyati then
    select coalesce(sum(o.toplam_tutar), 0) into v_kart
      from public.odemeler o
     where o.user_id = new.user_id
       and lower(translate(btrim(o.hasta), 'Iİ', 'ıi')) = lower(translate(btrim(new.hasta_adi), 'Iİ', 'ıi'))
       and coalesce(o.orto_tur, '') = '';

    if v_yeni = 'bekliyor' then
      new.teklif_kart_toplami := v_kart;
    elsif v_yeni = 'kabul' and v_eski is distinct from 'kabul'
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
              'Kabul edilen teklif');
    end if;
  end if;
  return new;
end $function$;

revoke all on function public.hastalar_teklif_fiyati() from public, anon, authenticated;

drop trigger if exists trg_hastalar_teklif_fiyati on public.hastalar;
create trigger trg_hastalar_teklif_fiyati
  before update on public.hastalar
  for each row execute function public.hastalar_teklif_fiyati();
