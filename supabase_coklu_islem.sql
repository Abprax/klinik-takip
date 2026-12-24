-- =====================================================================
-- Bir randevuda birden çok işlem (her işlem `randevular` tablosunda ayrı satır)
--   1) Aynı hastaya aynı gün ve saat için tek WhatsApp hatırlatması gider.
--   2) MacroDental'de taşınan / iptal edilen randevunun uygulamada eklenen öteki işlemleri de birlikte değişir.
-- =====================================================================

-- 1) Köprü ve uygulama tekillik hatasını "zaten var" sayıp atlar; köprünün güncellenmesi gerekmez.
create unique index if not exists idx_wa_hatirlatma_unique_slot
  on public.wa_hatirlatma_loglari (user_id, hasta, randevu_tarihi, randevu_saati)
  where tur = 'randevu' and durum in ('bekliyor', 'gonderiliyor', 'gonderildi');

-- Kullanıcı hatırlatmayı atladıysa köprü (doğrudan 'gonderiliyor' yazar) öteki işlem satırı için de göndermez.
create or replace function public.wa_atlanan_randevu_koruma()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if exists (
    select 1 from public.wa_hatirlatma_loglari l
     where l.user_id = new.user_id and l.tur = 'randevu' and l.durum = 'iptal'
       and l.hasta = new.hasta and l.randevu_tarihi = new.randevu_tarihi and l.randevu_saati = new.randevu_saati
       and l.randevu_id is distinct from new.randevu_id
  ) then
    raise exception 'Bu randevunun hatırlatması kullanıcı tarafından atlandı.' using errcode = '23505';
  end if;
  return new;
end $function$;

create or replace trigger trg_wa_atlanan_randevu_koruma
  before insert on public.wa_hatirlatma_loglari
  for each row when (new.tur = 'randevu' and new.durum = 'gonderiliyor')
  execute function public.wa_atlanan_randevu_koruma();

-- 2) Yalnızca eşitleme servisi (oturumsuz) için: uygulama kendi penceresinde bütün işlemleri birlikte kaydeder.
create or replace function public.randevu_kardeslerini_tasi()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if auth.uid() is null then
    update public.randevular r
       set tarih = new.tarih,
           baslangic_saati = new.baslangic_saati,
           bitis_saati = new.bitis_saati,
           doktor_id = new.doktor_id,
           hasta = new.hasta,
           durum = new.durum
     where r.user_id = old.user_id
       and r.id <> old.id
       and r.macrodental_id = ''
       and r.durum = 'Planlandı'
       and r.tarih = old.tarih
       and r.baslangic_saati = old.baslangic_saati
       and r.hasta = old.hasta
       and r.doktor_id is not distinct from old.doktor_id;
  end if;
  return null;
end $function$;

create or replace trigger trg_randevu_kardeslerini_tasi
  after update on public.randevular
  for each row
  when (
    old.macrodental_id <> '' and old.durum = 'Planlandı' and new.durum in ('Planlandı', 'İptal')
    and (old.tarih, old.baslangic_saati, old.bitis_saati, old.doktor_id, old.hasta, old.durum)
        is distinct from (new.tarih, new.baslangic_saati, new.bitis_saati, new.doktor_id, new.hasta, new.durum)
  )
  execute function public.randevu_kardeslerini_tasi();
