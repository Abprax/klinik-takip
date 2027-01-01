-- =====================================================================
-- MacroDental randevusundaki ad kayıtlı hastayla yalnızca yazım olarak farklıysa randevu o hastaya bağlanır.
--   * Randevular hastaya adıyla bağlıdır; aktarım yalnızca birebir aynı adı bulabiliyordu.
--   * Yok sayılanlar: Türkçe harf farkı (ü/u, ı/i), iki ünlü arasındaki y (Hüsein / Hüseyin), çift harf
--     (Yılmaz / Yıllmaz), boşluk (Ayşe Nur / Ayşenur), parantez ve "/" sonrası, sona eklenmiş işlem sözcüğü.
--   * Birden çok hasta uyarsa (aynı adlılar) ya da fark daha büyükse dokunulmaz; Randevu ekranı öneri gösterir
--     (src/lib/patientNameMatcher.js, randevuHastaOnerileri).
--   * Yalnızca servis hesabının yazdığı satırlarda çalışır; uygulamada elle yazılan ada karışmaz.
-- supabase_schema.sql'den SONRA çalıştırılır. Tekrar çalıştırılabilir.
-- =====================================================================

create or replace function public.hasta_adi_sade(p_ad text)
returns text
language sql
immutable
set search_path to ''
as $$
  select btrim(regexp_replace(
    lower(translate(regexp_replace(regexp_replace(coalesce(p_ad, ''), '\([^()]*\)', ' ', 'g'), '/.*$', ''),
      'İIıŞşÇçĞğÖöÜüÂâÎîÛû', 'iiissccggoouuaaiiuu')),
    '[^a-z]+', ' ', 'g'))
$$;

create or replace function public.hasta_adi_anahtari(p_ad text)
returns text
language sql
immutable
set search_path to ''
as $$
  select replace(regexp_replace(regexp_replace(public.hasta_adi_sade(p_ad),
    '([a-z])\1+', '\1', 'g'), '([aeiou])y(?=[aeiou])', '\1', 'g'), ' ', '')
$$;

/** Randevu adının karşılığı olan tek kayıtlı hasta; birebir kayıtlıysa, hiç yoksa ya da birden çoksa null */
create or replace function public.randevu_hastasi_bul(p_user_id uuid, p_ad text)
returns text
language plpgsql
stable
set search_path to ''
as $function$
declare
  v_sade text := public.hasta_adi_sade(p_ad);
  v_deneme text;
  v_bulunan text[];
begin
  if exists (
    select 1 from public.hastalar h
     where h.user_id = p_user_id
       and lower(translate(btrim(h.hasta_adi), 'Iİ', 'ıi')) = lower(translate(btrim(p_ad), 'Iİ', 'ıi'))
  ) then
    return null;
  end if;

  -- Önce adın tamamı, sonra sonundaki işlem sözcükleri atılmış hali
  foreach v_deneme in array array[
    v_sade,
    regexp_replace(v_sade, '( (kontrol|filmi|film|teslim|simantasyon|ilk|olcu|dolgu|dikis|alinacak|kanal|cekim|prova|muayene|hastasi))+$', '')
  ] loop
    -- Tek sözcük kişiyi belirlemeye yetmez
    continue when position(' ' in v_deneme) = 0;
    select array_agg(h.hasta_adi) into v_bulunan
      from public.hastalar h
     where h.user_id = p_user_id
       and public.hasta_adi_anahtari(h.hasta_adi) = public.hasta_adi_anahtari(v_deneme);
    if cardinality(v_bulunan) = 1 then
      return v_bulunan[1];
    elsif cardinality(v_bulunan) > 1 then
      return null;
    end if;
  end loop;
  return null;
end $function$;

create or replace function public.randevu_hastaya_bagla()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if auth.uid() is null then
    new.hasta := coalesce(public.randevu_hastasi_bul(new.user_id, new.hasta), new.hasta);
  end if;
  return new;
end $function$;

drop trigger if exists trg_randevu_hastaya_bagla on public.randevular;
create trigger trg_randevu_hastaya_bagla
  before insert or update of hasta on public.randevular
  for each row
  when (new.macrodental_id <> '')
  execute function public.randevu_hastaya_bagla();

revoke all on function public.hasta_adi_sade(text), public.hasta_adi_anahtari(text),
  public.randevu_hastasi_bul(uuid, text), public.randevu_hastaya_bagla() from public, anon, authenticated;
grant execute on function public.hasta_adi_sade(text), public.hasta_adi_anahtari(text),
  public.randevu_hastasi_bul(uuid, text), public.randevu_hastaya_bagla() to service_role;
