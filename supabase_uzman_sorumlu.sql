-- =====================================================================
-- Uzman hekim (uzmanlığı "Genel Diş Hekimi" olmayan) hiçbir hastanın sorumlu doktoru olamaz.
--   * İşlem / randevu / orto kartı kaydında otomatik atama uzmanı yazamaz: hasta doktorsuz kalır.
--   * Mevcut sorumlu doktor uzmanla değiştirilmek istenirse eski atama korunur.
-- İşlem, randevu, orto ve cerrahi kayıtlarındaki hekim bilgisi etkilenmez.
-- =====================================================================

create or replace function public.hastalar_uzman_sorumlu_olamaz()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.doktor_id is not null and exists (
    select 1 from public.doktorlar d
     where d.id = new.doktor_id
       and btrim(d.uzmanlik) not in ('', 'Genel Diş Hekimi')
  ) then
    if tg_op = 'UPDATE' and new.doktor_id is distinct from old.doktor_id then
      new.doktor_id := old.doktor_id;
      new.doktor_gecmisi := old.doktor_gecmisi;
    else
      new.doktor_id := null;
    end if;
  end if;
  return new;
end $function$;

drop trigger if exists trg_hastalar_uzman_sorumlu_olamaz on public.hastalar;
create trigger trg_hastalar_uzman_sorumlu_olamaz
  before insert or update of doktor_id on public.hastalar
  for each row execute function public.hastalar_uzman_sorumlu_olamaz();

update public.hastalar h
   set doktor_id = null
  from public.doktorlar d
 where d.id = h.doktor_id
   and btrim(d.uzmanlik) not in ('', 'Genel Diş Hekimi');
