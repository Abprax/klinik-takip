-- =====================================================================
-- İşlem ücret tarifesi kaldırıldı; implant, sinüs, greft, membran ve iyileşme başlığından prim yazılmaz.
--   * Hastaya söylenen fiyat teklifte / ödeme kartında elle yazılır, tarifeden gelmez.
--   * Tetikleyici, eski masaüstü ve telefon sürümlerinin eski değerleri geri yazmasını engeller.
--     İşlem adları src/lib/procedureCatalog.js içindeki PRIMSIZ_CERRAHI ile aynıdır.
--   * Uzman hekimlere (cerrahi, ortodonti) 2027-01-01'den itibaren hiçbir işlemden prim yazılmaz.
-- Geçmiş işlem kayıtları değişmez.
-- =====================================================================

create or replace function public.tarife_ucretsiz()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.hasta_ucreti := 0;
  if new.islem_adi in (
    'İmplant Yerleştirme', 'İmmediat İmplant Yerleştirme', 'Kapalı Sinüs Lifting', 'Açık Sinüs Lifting',
    'Kemik Grefti', 'Kemik Grefti ve Membran', 'Membran', 'İyileşme Başlığı Açma'
  ) then
    new.birim_prim := 0;
  end if;
  return new;
end $$;
revoke all on function public.tarife_ucretsiz() from public, anon, authenticated;

drop trigger if exists trg_tarife_ucretsiz on public.tarife;
create trigger trg_tarife_ucretsiz
  before insert or update on public.tarife
  for each row execute function public.tarife_ucretsiz();

-- Mevcut satırlar tetikleyiciden geçer
update public.tarife set hasta_ucreti = 0
 where hasta_ucreti <> 0
    or (birim_prim <> 0 and islem_adi in (
      'İmplant Yerleştirme', 'İmmediat İmplant Yerleştirme', 'Kapalı Sinüs Lifting', 'Açık Sinüs Lifting',
      'Kemik Grefti', 'Kemik Grefti ve Membran', 'Membran', 'İyileşme Başlığı Açma'));

insert into public.doktor_primsiz_donemleri (doktor_id, user_id, baslangic)
select id, user_id, '2027-01-01' from public.doktorlar
 where aktif and uzmanlik in ('Ortodonti', 'Ağız, Diş ve Çene Cerrahisi')
on conflict (doktor_id) do nothing;
