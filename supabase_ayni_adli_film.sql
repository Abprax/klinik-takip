-- =====================================================================
-- Aynı ad soyadlı birden fazla hasta varsa film otomatik bağlanmaz, elle onaya düşer.
--   * "Ayşe Kaya" ile "Ayşe Kaya (2)" aynı ad sayılır (sondaki parantez ve ı/i farkı yok sayılır).
--   * Kural veritabanındadır: panoramik cihaz aktarıcısı ve WhatsApp köprüsü ayrı bilgisayarlarda çalışır.
--   * ZIP içe aktarımı hariçtir; orada hastayı ekranda kullanıcı seçer.
-- Aktarıcı önce filmi, sonra gelen kutusu satırını yazar. Burada satır "bekliyor" yapılır ve
-- hastaya bağlanan film satırı kaldırılır; görsel depoda kalır, onaylanınca doğru hastaya yazılır.
-- =====================================================================

create or replace function public.film_ayni_adli_onaya_dusur()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  v_hasta text;
  v_adaylar jsonb;
begin
  select f.hasta into v_hasta from public.filmler f where f.id = new.linked_film_id;
  v_hasta := coalesce(nullif(v_hasta, ''), nullif(new.suggested_patient, ''), new.parsed_name);

  select jsonb_agg(jsonb_build_object(
           'hastaAdi', h.hasta_adi, 'score', 1, 'reason', 'Aynı adlı hasta', 'dogumTarihi', h.dogum_tarihi
         ) order by h.created_at)
    into v_adaylar
    from public.hastalar h
   where h.user_id = new.user_id
     and lower(translate(btrim(regexp_replace(h.hasta_adi, '\s*\([^()]*\)\s*$', '')), 'İIı', 'iii'))
       = lower(translate(btrim(regexp_replace(v_hasta, '\s*\([^()]*\)\s*$', '')), 'İIı', 'iii'));

  if coalesce(jsonb_array_length(v_adaylar), 0) < 2 then
    return new;
  end if;

  delete from public.filmler where id = new.linked_film_id;
  new.durum := 'bekliyor';
  new.linked_film_id := null;
  new.match_candidates := v_adaylar;
  return new;
end $function$;

drop trigger if exists trg_film_ayni_adli_onay on public.film_gelen_kutusu;
create trigger trg_film_ayni_adli_onay
  before insert on public.film_gelen_kutusu
  for each row
  when (new.durum = 'otomatik' and new.wa_group_name is distinct from 'WhatsApp ZIP İçe Aktarım')
  execute function public.film_ayni_adli_onaya_dusur();
