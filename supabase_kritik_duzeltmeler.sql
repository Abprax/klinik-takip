-- =====================================================================
-- KRİTİK DÜZELTMELER (2026-12-22)
-- supabase_denetim_duzeltmeleri.sql'den SONRA çalıştırılmalıdır. Tekrar çalıştırılabilir (idempotent).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Randevular cihazlar arasında anlık yenilensin
--    Uygulama "randevular" değişikliklerini dinliyor; tablo yayında olmadığı için olay gelmiyordu.
--    RLS geçerlidir: her hesap yalnızca okuyabildiği satırların olayını alır.
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'randevular'
  ) then
    alter publication supabase_realtime add table public.randevular;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 2) Silinen hastanın istemciden silinemeyen kopyaları
--    Sağlık bilgisi geçmişi (hasta_saglik_gecmis) ve değişiklik talepleri, hasta silindikten sonra
--    adı, alerjileri ve ilaçlarıyla duruyordu. Yalnızca yönetici, yalnızca kendi kliniğinde ve
--    yalnızca hasta kartı ile sağlık kaydı silinmişse çalışır: var olan hastanın geçmişi silinemez.
-- ---------------------------------------------------------------------
create or replace function public.hasta_izlerini_sil(p_hasta text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_klinik uuid := public.current_klinik_id();
  v_ad text := lower(translate(btrim(coalesce(p_hasta, '')), 'Iİ', 'ıi'));
  v_sayi integer;
  v_talep integer;
begin
  if not public.is_yonetici() or v_klinik is null then
    raise exception 'Bu işlem için yönetici yetkisi gerekir.' using errcode = '42501';
  end if;
  if v_ad = '' then raise exception 'Hasta adı belirtilmelidir.'; end if;
  if exists (select 1 from public.hastalar h
              where h.user_id = v_klinik and lower(translate(btrim(h.hasta_adi), 'Iİ', 'ıi')) = v_ad)
     or exists (select 1 from public.hasta_saglik s
              where s.user_id = v_klinik and lower(translate(btrim(s.hasta), 'Iİ', 'ıi')) = v_ad) then
    raise exception 'Hasta kartı hâlâ kayıtlı; önce hasta silinmelidir.';
  end if;

  -- Adı sonradan değişmiş hastanın eski adlı satırları da aynı sağlık kaydına bağlıdır
  delete from public.hasta_saglik_gecmis g
   where g.user_id = v_klinik
     and g.hasta_saglik_id in (
       select x.hasta_saglik_id from public.hasta_saglik_gecmis x
        where x.user_id = v_klinik
          and v_ad in (lower(translate(btrim(coalesce(x.eski->>'hasta', '')), 'Iİ', 'ıi')),
                       lower(translate(btrim(coalesce(x.yeni->>'hasta', '')), 'Iİ', 'ıi'))))
     -- Ad başka bir hastaya geçmişse onun yaşayan kaydına dokunulmaz
     and not exists (select 1 from public.hasta_saglik s where s.id = g.hasta_saglik_id);
  get diagnostics v_sayi = row_count;

  delete from public.degisiklik_talepleri t
   where t.user_id = v_klinik
     and lower(translate(btrim(coalesce(t.eski_deger->>'hasta', '')), 'Iİ', 'ıi')) = v_ad;
  get diagnostics v_talep = row_count;
  return v_sayi + v_talep;
end $$;
revoke all on function public.hasta_izlerini_sil(text) from public, anon;
grant execute on function public.hasta_izlerini_sil(text) to authenticated;

-- ---------------------------------------------------------------------
-- 3) Doktorun geçmiş güne (ya da tarihi belirsiz) eklediği primli kayıt yönetici onayından geçer
--    Kayıt hemen eklenir, hasta geçmişi eksik kalmaz; yalnızca primi 0 ₺ yazılır ve istenen prim
--    için bekleyen bir değişiklik talebi açılır. Onaylanınca prim kayda işlenir, reddedilirse 0 ₺ kalır.
--    Kural veritabanındadır: Hızlı İşlem, "Geldi", plan, lab, revize hangi yoldan eklenirse eklensin geçerlidir.
--    Tetikleyici adı "doktor_prim_koruma"dan sonra gelir: tavan ve adet denetimi istenen prime uygulanır.
-- ---------------------------------------------------------------------
create or replace function public.kayitlar_gecmis_prim_beklet()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.current_rol() is distinct from 'doktor'
     or public.kayit_dogrudan_duzenlenebilir(new.tarih)
     or (coalesce(new.birim_prim, 0) = 0 and coalesce(new.toplam_prim, 0) = 0) then
    return new;
  end if;
  -- İstenen prim, talebi açan AFTER tetikleyicisine bu işlem (transaction) boyunca taşınır
  perform set_config(
    'klinik.bekleyen_prim',
    (coalesce(nullif(current_setting('klinik.bekleyen_prim', true), ''), '{}')::jsonb
      || jsonb_build_object(new.id::text,
           jsonb_build_object('birim_prim', new.birim_prim, 'toplam_prim', new.toplam_prim)))::text,
    true);
  new.birim_prim := 0;
  new.toplam_prim := 0;
  return new;
end $$;
revoke all on function public.kayitlar_gecmis_prim_beklet() from public, anon, authenticated;
drop trigger if exists trg_kayitlar_gecmis_prim_beklet on public.kayitlar;
create trigger trg_kayitlar_gecmis_prim_beklet before insert on public.kayitlar
  for each row execute function public.kayitlar_gecmis_prim_beklet();

create or replace function public.kayitlar_gecmis_prim_talebi()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_bekleyen jsonb := nullif(current_setting('klinik.bekleyen_prim', true), '')::jsonb;
begin
  if v_bekleyen ? new.id::text then
    insert into public.degisiklik_talepleri (kayit_id, islem, yeni_deger)
    values (new.id, 'guncelle', v_bekleyen -> new.id::text);
    perform set_config('klinik.bekleyen_prim', (v_bekleyen - new.id::text)::text, true);
  end if;
  return null;
end $$;
revoke all on function public.kayitlar_gecmis_prim_talebi() from public, anon, authenticated;
drop trigger if exists trg_kayitlar_gecmis_prim_talebi on public.kayitlar;
create trigger trg_kayitlar_gecmis_prim_talebi after insert on public.kayitlar
  for each row execute function public.kayitlar_gecmis_prim_talebi();

notify pgrst, 'reload schema';
