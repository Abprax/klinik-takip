-- Ortak hesap (aile / eşler): aynı anahtarı taşıyan hastalar tek ödeme kartını paylaşır.
-- Boş = hastanın kendi kartı.
alter table public.hastalar add column if not exists ortak_hesap text not null default '';
create index if not exists idx_hastalar_user_ortak_hesap on public.hastalar (user_id, ortak_hesap) where ortak_hesap <> '';
notify pgrst, 'reload schema';
