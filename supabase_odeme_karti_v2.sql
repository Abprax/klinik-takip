-- Ödeme kartı v2
--  * tarih_bitis: tarihi tam bilinmeyen ödemeler için aralığın sonu (YYYY-MM-DD).
--    Boşsa tarih kesindir. `tarih` her zaman aralığın başlangıcıdır; raporlar ona göre sayar.
--  * toplam_tutar artık eksi olabilir (vazgeçilen tedavi / indirim). Sütunda kısıt yok,
--    bu yüzden şema değişikliği gerekmez.
--  * doktor_id boş bırakılabilir (hekimi belirsiz ödeme); zaten nullable.
-- Tekrar çalıştırılabilir (idempotent).

alter table public.odemeler add column if not exists tarih_bitis text not null default '';

notify pgrst, 'reload schema';
