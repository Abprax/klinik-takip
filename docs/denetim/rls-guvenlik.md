# Supabase RLS ve Yetki Denetimi

**Tarih:** 2026-12-19
**Kapsam:** Kökteki `supabase_*.sql` dosyaları, `supabase/functions/doktor-hesap/index.ts`, `scripts/orto-rls-test.sql`, `src/lib/api.js` (ve ilgili `src/lib/role.js`, `src/components/LoginScreen.jsx`), `api/analyze-xray.js`. Ek olarak service key kullanan `scripts/macrodental-sync/` ve `whatsapp-bridge/` incelendi.
**Yöntem:** Yalnızca statik okuma. Canlı Supabase'e bağlanılmadı, SQL çalıştırılmadı. `.env` ve `keystore/` okunmadı. Canlı veritabanının bu dosyalarla birebir aynı olduğu varsayıldı; dashboard'dan elle yapılmış değişiklikler kapsam dışıdır.

---

## Özet

| # | Ciddiyet | Başlık |
|---|---|---|
| 1 | Yüksek | Doktor, işlem kaydına istediği primi ve geçmiş tarihi yazabiliyor (prim istemcide hesaplanıyor) |
| 2 | Yüksek | MacroDental senkron betiği: düz metin service key + imzasız otomatik güncelleme |
| 3 | Orta | `doktor-hesap` fonksiyonu var olan hesabı bağlayıp şifresini değiştirebiliyor (açık kayıtla birleşince hesap ele geçirme) |
| 4 | Orta | Açık kayıt + "üyeliği olmayan hesap = yönetici" varsayımı |
| 5 | Orta | Doktor, başka hekimin film dosyasını storage'dan silebiliyor |
| 6 | Orta | Hasta sağlık bilgisi (alerji, ilaç) klinikteki her hesapça iz bırakmadan değiştirilebiliyor |
| 7 | Orta | Değişiklik talebi: onay anında içerik değiştirilebiliyor (TOCTOU), prim alanları talepten uygulanıyor |
| 8 | Orta | Prim gizleme `tarife` tablosu üzerinden aşılabiliyor |
| 9 | Düşük | Doktor atanmamış hastayı sahiplenebiliyor, kendi hastasını bırakabiliyor, `doktor_gecmisi` alanını değiştirebiliyor |
| 10 | Düşük | WhatsApp köprüsü yönetici hesabının şifresiyle çalışıyor |
| 11 | Düşük | `supabase_schema.sql` yeniden çalıştırılırsa eski politikalar ve fonksiyon geri geliyor |
| 12 | Düşük | `olusturan_id` istemciden yazılabiliyor (denetim izi taklit edilebilir) |
| 13 | Düşük | `filmler_konsultasyon_kontrol` SECURITY DEFINER ama `search_path = public` |
| 14 | Düşük | `analyze-xray`: kota yarışı, pasif hesaplar da kullanabiliyor |
| 15 | Düşük | `doktor-hesap`: ham hata mesajı dönüyor, e-posta varlığı sızıyor |
| 16 | Bilgi | Hekimler tüm klinik hastalarını okuyabiliyor (tasarım gereği; KVKK açısından not) |
| 17 | Bilgi | Test betiği ve kapsam boşlukları |

**Kritik** seviyede bulgu yok: klinikler arası veri erişimi, anonim erişim veya istemciye sızmış bir service key bulunmadı. Bulgu 2'de service key klinik bilgisayarında gerçekten tanımlıysa (yapılandırma dosyası okunmadı), bulgu kritik sayılmalıdır.

### Sağlam bulunan noktalar

- Uygulamanın kullandığı 28 tablonun hepsinde RLS açık ve her politika `current_klinik_id()` ile kiracı filtresi uyguluyor. **Klinikler arası okuma veya yazma yolu bulunmadı.**
- `current_klinik_id()`, `current_rol()`, `current_doktor_id()`, `is_yonetici()`, `is_own_doktor()`, `doktor_yazabilir()` fonksiyonlarında `security definer` ile birlikte `set search_path = ''` var. `anon` rolünün yetkisi alınmış.
- `klinik_uyeleri` tablosuna istemci yazamıyor: yalnızca `select` politikası ve yetkisi var. Rol yükseltme yolu bulunmadı.
- `kayitlar_gorunum` ve `orto_gorunum` view'ları view sahibinin yetkisiyle çalışıyor. Kiracı filtresi WHERE koşulunda var ve `anon` yetkisi alınmış.
- `degisiklik_talebi_karar` RPC'si yönetici kontrolü yapıyor ve klinik filtresi uyguluyor.
- İzlenen dosyalarda service role anahtarı veya JWT bulunmadı. `.env`, `whatsapp-bridge/.env` ve `scripts/macrodental-sync/sync-config.json` `.gitignore` içinde. İstemci (`src/lib/supabase.js`) yalnızca `VITE_SUPABASE_ANON_KEY` kullanıyor.
- `hasta-filmleri` bucket'ı gizli. MIME türü ve boyut sınırı var. Yol öneki klinik kimliğine bağlı.
- `src/lib/role.js:1-3` notunda yazdığı gibi, istemcideki rol kontrolleri yalnızca arayüz içindir. Gerçek yetki RLS'te uygulanıyor. Aşağıdaki 1, 6, 8 ve 9 numaralı bulgular bu ilkenin bozulduğu yerlerdir.

---

## 1. Doktor, işlem kaydına istediği primi ve geçmiş tarihi yazabiliyor — **Yüksek**

**Konum:**
- `supabase_rol_sistemi.sql:191-203` (`kayitlar_ekle` ve `kayitlar_guncelle` politikaları)
- `supabase_hekimsiz_kayitlar.sql:11-22` (güncel `kayitlar_ekle` politikası)
- `src/lib/api.js:2497-2526` (prim istemcide `tarifeList` verisinden hesaplanıyor)

**Sorun:** Prim tutarı (`birim_prim`, `toplam_prim`) ve hasta ücreti tarayıcıda hesaplanıp olduğu gibi gönderiliyor. Veritabanında bu tutarları tarifeyle karşılaştıran bir kontrol yok. Ekleme politikası (`kayitlar_ekle`) tarih kontrolü de yapmıyor. "Geçmiş tarihli kayıt yalnızca yönetici onayıyla değişir" kuralı yalnızca UPDATE ve DELETE için geçerli.

**İstismar senaryosu:** Doktor hesabıyla giriş yapılır. Tarayıcı konsolundan PostgREST'e doğrudan istek gönderilir:
```js
await supabase.from('kayitlar').insert({
  tarih: '2026-11-03', hasta: 'Herhangi Hasta', doktor_id: '<kendi doktor_id>',
  islem: 'İmplant', adet: 4, birim_prim: 50000, toplam_prim: 200000
});
```
Kayıt politikadan geçer. Geçmiş aya ait, şişirilmiş primli bir kayıt oluşur. Onay akışı (`degisiklik_talepleri`) devreye girmez. Aynı gün tarihli kayıtlarda `kayitlar_guncelle` politikası prim alanlarının değiştirilmesine de izin verir.

**Önerilen düzeltme:** Doktor rolü için prim ve tarih kontrolünü veritabanına taşıyın. Aşağıdaki tetikleyici en küçük adımdır. Prim üst sınırı tarifeden alınır. Diş bazlı ve orto prim kuralları (`getToothBasedUnitPrim`, orto yüzdesi) farklıysa koşul ona göre uyarlanmalıdır.
```sql
create or replace function public.kayitlar_doktor_koruma()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_ust numeric;
begin
  if public.current_rol() is distinct from 'doktor' then return new; end if;

  -- Hekimli kayıt: doktor yalnızca bugün veya ileri tarihli kayıt ekleyebilir/taşıyabilir
  if new.doktor_id is not null and not public.kayit_dogrudan_duzenlenebilir(new.tarih) then
    raise exception 'Geçmiş tarihli kayıt yalnızca değişiklik talebiyle eklenebilir.' using errcode = '42501';
  end if;

  -- Prim tarifedeki üst sınırı aşamaz, toplam = adet x birim olmalıdır
  select max(t.birim_prim) into v_ust
    from public.tarife t
   where t.user_id = new.user_id and lower(t.islem_adi) = lower(new.islem);
  if new.birim_prim > coalesce(v_ust, 0)
     or new.toplam_prim <> round(new.adet * new.birim_prim, 2) then
    raise exception 'Prim tarifeyle uyuşmuyor.' using errcode = '42501';
  end if;

  -- Güncellemede doktor prim alanlarını tek başına değiştiremez
  if tg_op = 'UPDATE' and new.islem = old.islem and new.adet = old.adet and new.dis_no = old.dis_no then
    new.birim_prim := old.birim_prim;
    new.toplam_prim := old.toplam_prim;
  end if;
  return new;
end $$;
revoke all on function public.kayitlar_doktor_koruma() from public, anon, authenticated;

drop trigger if exists trg_kayitlar_doktor_koruma on public.kayitlar;
create trigger trg_kayitlar_doktor_koruma before insert or update on public.kayitlar
  for each row execute function public.kayitlar_doktor_koruma();
```
Daha sağlam bir seçenek de var: primi tamamen sunucuda hesaplayan bir RPC yazılır (`kayit_ekle(p_islem, p_dis_no, p_adet, ...)`) ve `kayitlar` tablosuna doktor için doğrudan `insert` kapatılır.

---

## 2. MacroDental senkron betiği: düz metin service key ve imzasız otomatik güncelleme — **Yüksek**

**Konum:**
- `scripts/macrodental-sync/sync-config.example.json:3` (`supabaseServiceRoleKey` alanı)
- `scripts/macrodental-sync/macrodental-sync.ps1:223` (anahtarın okunması), `:319-322` (anahtarın kullanılması)
- `scripts/macrodental-sync/macrodental-sync.ps1:246-276` (`Update-Script`)
- `scripts/macrodental-sync/sync-config.example.json:20`: `autoUpdateUrl` = `https://raw.githubusercontent.com/Abprax/klinik-takip/main/...`

**Sorun:**
1. Betik `service_role` anahtarıyla çalışabiliyor. Bu anahtar klinik bilgisayarında düz metin JSON dosyasında duruyor. `service_role` tüm RLS politikalarını atlar ve **bütün kliniklerin bütün hasta verisine** okuma ve yazma erişimi verir.
2. Betik en fazla 15 dakikada bir (`:254`; yorumda "günde bir" yazıyor) GitHub `main` dalından kendi yeni sürümünü indirip kendi dosyasının yerine yazıyor. Yaptığı kontroller sürüm satırı, UTF-8 BOM ve sözdiziminden ibaret. İmza veya hash doğrulaması yok.

**İstismar senaryosu:** GitHub hesabı ya da depoya yazma yetkisi olan bir araç ele geçirilir. Bu kişi `main` dalına `# VERSION: 9.9.9` satırıyla başlayan zararlı bir betik iter. Bir sonraki zamanlanmış çalışmada klinik bilgisayarı betiği indirir ve bir sonraki turda çalıştırır. Betik `sync-config.json` dosyasını okuyarak service key'i, MacroDental MySQL şifresini ve Supabase şifresini dışarı gönderebilir. Bu noktadan sonra veritabanının tamamı açıktır. Ajanların `main` dalına onaysız push yapabildiği bir iş akışında bu risk daha da artar.

**Önerilen düzeltme:**
- `supabaseServiceRoleKey` desteğini kaldırın. Yalnızca e-posta ve şifreyle giriş yapan, ayrı bir **senkron hesabı** kullanın. Bu hesaba yalnızca `hastalar` ve `randevular` tablolarına `macrodental_id` ile upsert izni veren dar bir politika ya da RPC tanımlayın. Yönetici hesabını bu iş için kullanmayın.
- Otomatik güncellemeyi kapatın (`autoUpdateUrl` boş kalsın) ya da güncellemeyi imzayla doğrulayın:
```powershell
# Güncelleme yalnızca yapılandırmada sabitlenmiş SHA-256 ile eşleşirse uygulanır
$beklenen = Get-Ayar $c 'autoUpdateSha256'
$gercek = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($bayt)).Replace('-','')
if (-not $beklenen -or $gercek -ne $beklenen.ToUpper()) { throw 'güncelleme hash doğrulanamadı' }
```
Daha iyisi, Authenticode ile imzalayıp `Get-AuthenticodeSignature` sonucunda `Status -eq 'Valid'` ve beklenen sertifika parmak izini kontrol etmektir. Ayrıca `sync-config.json` dosyasına yalnızca görevi çalıştıran kullanıcının erişebilmesi için ACL verin (`icacls ... /inheritance:r /grant:r "<kullanıcı>:R"`).

---

## 3. `doktor-hesap`: var olan hesabı bağlayıp şifresini değiştirme — **Orta**

**Konum:** `supabase/functions/doktor-hesap/index.ts:156-164` ve `:47-67`.

**Sorun:** `create` işleminde e-posta adresi zaten kayıtlıysa fonksiyon o hesabı çağıranın kliniğine doktor olarak bağlıyor. İstekte `password` gönderilmişse **hesabın şifresini de değiştiriyor**. Tek koruma, hesabın `doktorlar`, `hastalar`, `kayitlar` ve `randevular` tablolarında satırı olmaması. Öteki tablolar (ör. `odemeler`, `filmler`, `hasta_saglik`) bu kontrole dahil değil. 4 numaralı bulgu nedeniyle herkes kendi kliniğinin yöneticisi olabildiğinden bu fonksiyonu internetteki herkes çağırabilir.

**İstismar senaryosu:** Saldırgan `LoginScreen` ekranından kayıt olur ve e-postasını doğrular. Böylece kendi boş kliniğinin yöneticisi olur. Önce kendi kliniğinde bir doktor oluşturur. Sonra `functions.invoke('doktor-hesap', { body: { action: 'create', doktor_id, email: '<kurban>', password: 'Saldirgan123' } })` çağrısını yapar. Kurbanın henüz verisi olmayan hesabı (ör. yeni kayıt olmuş bir hekim ya da yedekleme hesabı) saldırganın kliniğine bağlanır ve şifresi değişir. Saldırgan bu hesapla giriş yapabilir, kurban ise hesabından olur. Şifre gönderilmezse bu kez kurban kendi şifresiyle giriş yaptığında saldırganın kliniğinde doktor olarak oturum açar ve saldırganın hazırladığı verileri görür. Dönen 409 ve 200 yanıtlarından e-postanın kayıtlı olup olmadığı da öğrenilebilir.

**Önerilen düzeltme:** Var olan hesabı bağlamayı kaldırın. Bağlama gerçekten gerekliyse hesabın sahibine davet gönderin ve şifreye asla dokunmayın.
```ts
const existing = await findUserByEmail(admin, email);
if (existing) {
  throw new HttpError(409, 'Bu e-posta ile kayıtlı bir hesap var. Doktor hesabı için farklı bir e-posta kullanın.');
}
```
Gerekirse `admin.auth.admin.inviteUserByEmail(email)` kullanılabilir. Üyelik satırı, davet kabul edildikten sonra eklenir.

---

## 4. Açık kayıt ve "üyeliği olmayan hesap = yönetici" — **Orta**

**Konum:**
- `src/components/LoginScreen.jsx:179` (`supabase.auth.signUp`)
- `api/analyze-xray.js:315` (yorumda "kayıt açık" yazıyor)
- `supabase_rol_sistemi.sql:41-63` (`current_klinik_id()` ve `current_rol()`: üyelik satırı yoksa `x.uid` ve `'yonetici'` döner)
- `supabase/functions/doktor-hesap/index.ts:104` (`!callerMember` yönetici sayılıyor)
- `src/lib/role.js:29`

**Sorun:** Tek kliniklik bir uygulamada isteyen herkes hesap açıp `authenticated` rolü ve yönetici yetkisi alabiliyor. Kiracı izolasyonu sağlam olduğu için doğrudan veri sızıntısı yok. Ancak bu durum 3 numaralı bulguyu herkesin kullanabileceği hale getiriyor. Ayrıca Gemini kotasının kötüye kullanılmasına, depolama ve veritabanı kaynaklarının tüketilmesine ve RLS'te ileride çıkabilecek bir açığın herkese açık olmasına yol açıyor.

**İstismar senaryosu:** Saldırgan kayıt olur ve 3 numaralı bulguyu kullanır. Ya da her hesapla günde 100 AI analizi yapar (`AI_ALLOWED_EMAILS` boşsa) ve çok sayıda hesap açarak maliyeti katlar.

**Önerilen düzeltme:**
- Supabase Dashboard'da Authentication → Sign In / Providers → "Allow new users to sign up" seçeneğini kapatın (CLI kullanılıyorsa `config.toml` dosyasında `[auth] enable_signup = false`). `LoginScreen` ekranındaki kayıt sekmesini kaldırın.
- `AI_ALLOWED_EMAILS` değişkenini canlı ortamda doldurun.
- Tüm mevcut yöneticilerin `klinik_uyeleri` satırı olduğu doğrulandıktan sonra "satır yoksa yönetici" varsayımını kaldırın:
```sql
insert into public.klinik_uyeleri (auth_user_id, klinik_id, rol)
select u.id, u.id, 'yonetici' from auth.users u
where exists (select 1 from public.doktorlar d where d.user_id = u.id)
on conflict (auth_user_id) do nothing;

create or replace function public.current_klinik_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select m.klinik_id from public.klinik_uyeleri m
  where m.auth_user_id = auth.uid() and m.aktif;
$$;
create or replace function public.current_rol()
returns text language sql stable security definer set search_path = '' as $$
  select m.rol from public.klinik_uyeleri m
  where m.auth_user_id = auth.uid() and m.aktif;
$$;
```
Bu değişiklikle birlikte `doktor-hesap/index.ts:104` satırı `const isAdmin = callerMember?.rol === 'yonetici' && callerMember.aktif;` olmalı. `role.js:29` satırında üyelik satırı yoksa `rol: 'pasif'` dönmelidir.

---

## 5. Doktor, başka hekimin film dosyasını storage'dan silebiliyor — **Orta**

**Konum:**
- `supabase_rol_sistemi.sql:491-504` (`hasta_filmleri_sil` politikası)
- `supabase_rol_sistemi.sql:156-160` (`filmler_ekle` politikası)
- `supabase_schema.sql:218-233` (`storage_path` sütununda benzersizlik kısıtı yok)

**Sorun:** Storage silme politikası, doktora "kendisine ait bir `filmler` satırı bu dosya yolunu gösteriyorsa" izin veriyor. Ancak doktor `filmler` tablosuna istediği `storage_path` değeriyle satır ekleyebiliyor.

**İstismar senaryosu:** Doktor A, Doktor B'nin panoramik filminin yolunu görür (`filmler` tablosunu herkes okuyabiliyor). Sonra iki adım uygular:
1. `insert into filmler (hasta, doktor_id, film_tarihi, storage_path) values ('x', '<A>', '2026-12-19', '<B'nin storage_path değeri>')`
2. `supabase.storage.from('hasta-filmleri').remove(['<B'nin storage_path değeri>'])`

Doktor B'nin röntgeni (tıbbi kayıt) kalıcı olarak silinir. B'nin `filmler` satırı artık olmayan bir dosyayı gösterir.

**Önerilen düzeltme:**
```sql
-- Bir dosya yolu yalnızca bir film satırına ait olabilir (önce çift kayıt olup olmadığını kontrol edin)
create unique index if not exists uq_filmler_storage_path on public.filmler (storage_path);
create unique index if not exists uq_filmler_thumb_path on public.filmler (thumb_path) where thumb_path <> '';

-- Doktor yalnızca kendi yüklediği nesneyi silebilir
drop policy if exists "hasta_filmleri_sil" on storage.objects;
create policy "hasta_filmleri_sil" on storage.objects for delete to authenticated
  using (
    bucket_id = 'hasta-filmleri'
    and (storage.foldername(name))[1] = (select public.current_klinik_id())::text
    and (
      (select public.is_yonetici())
      or (
        owner_id = (select auth.uid())::text
        and exists (
          select 1 from public.filmler f
          where f.user_id = (select public.current_klinik_id())
            and (f.storage_path = storage.objects.name or f.thumb_path = storage.objects.name)
            and f.doktor_id = (select public.current_doktor_id())
        )
      )
    )
  );
```

---

## 6. Hasta sağlık bilgisi iz bırakmadan değiştirilebiliyor — **Orta**

**Konum:** `supabase_rol_sistemi.sql:246-255` (`hasta_saglik_*` politikaları); `supabase_schema.sql:383-391` (tabloda `updated_by` sütunu yok).

**Sorun:** Klinikteki her hesap her hastanın alerji, sistemik hastalık ve kullandığı ilaç bilgisini değiştirebiliyor. Kimin, neyi, ne zaman değiştirdiği kaydedilmiyor. Bu bilgi tedavi kararlarını doğrudan etkiliyor (ör. penisilin alerjisi, antikoagülan kullanımı).

**İstismar senaryosu:** Bir doktor yanlışlıkla ya da kasıtlı olarak başka bir hekimin hastasının "Penisilin alerjisi" etiketini siler. Sonraki hekim bu uyarıyı görmeden reçete yazar. Kimin sildiği tespit edilemez.

**Önerilen düzeltme:** Değişiklik geçmişi tutun. İsterseniz yazmayı hastaya atanmış hekim ve yöneticiyle sınırlayın.
```sql
create table if not exists public.hasta_saglik_gecmis (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  hasta_saglik_id uuid not null,
  degistiren uuid,
  islem text not null,
  eski jsonb,
  yeni jsonb,
  created_at timestamptz not null default now()
);
alter table public.hasta_saglik_gecmis enable row level security;
create policy hasta_saglik_gecmis_sec on public.hasta_saglik_gecmis for select to authenticated
  using (user_id = (select public.current_klinik_id()));
revoke insert, update, delete on public.hasta_saglik_gecmis from anon, authenticated;

create or replace function public.hasta_saglik_gecmis_yaz()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.hasta_saglik_gecmis (user_id, hasta_saglik_id, degistiren, islem, eski, yeni)
  values (coalesce(new.user_id, old.user_id), coalesce(new.id, old.id), auth.uid(), tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
revoke all on function public.hasta_saglik_gecmis_yaz() from public, anon, authenticated;

drop trigger if exists trg_hasta_saglik_gecmis on public.hasta_saglik;
create trigger trg_hasta_saglik_gecmis after insert or update or delete on public.hasta_saglik
  for each row execute function public.hasta_saglik_gecmis_yaz();
```

---

## 7. Değişiklik talebi: onay anında içerik değişebiliyor, prim alanları talepten uygulanıyor — **Orta**

**Konum:**
- `supabase_rol_sistemi.sql:391-399` (doktor bekleyen talebin `yeni_deger` alanını değiştirebiliyor)
- `supabase_rol_sistemi.sql:448-452` (onayda `birim_prim` ve `toplam_prim` dahil izinli alanlar uygulanıyor)
- `src/lib/api.js:3916` (`degisiklik_talebi_karar` çağrısında yalnızca `p_talep_id` gönderiliyor)

**Sorun:** Yönetici talebi ekranda görüp "Onayla" düğmesine bastığı anda doktor `yeni_deger` alanını değiştirmiş olabilir. RPC, yöneticinin gördüğü değeri değil o anki değeri uygular. Ayrıca doktorun talebi prim alanlarını doğrudan içerebilir.

**İstismar senaryosu:** Doktor "not düzeltme" talebi açar. Yönetici listeyi açtığında doktor `update degisiklik_talepleri set yeni_deger = '{"not_text":"...","toplam_prim":90000}'` çalıştırır. Yönetici eski görünümü onaylar, veritabanına ise şişirilmiş prim yazılır.

**Önerilen düzeltme:**
```sql
-- (a) Doktor bekleyen talepte yalnızca iptal edebilir ve açıklamayı değiştirebilir; yeni_deger değişmez.
--     degisiklik_talebi_hazirla() içindeki UPDATE dalına ekleyin:
new.yeni_deger := old.yeni_deger;

-- (b) Onayda prim alanları talepten alınmaz; adet değişirse toplam_prim mevcut birim primle yeniden hesaplanır.
--     degisiklik_talebi_karar() içinde izinli anahtar listesinden 'birim_prim' ve 'toplam_prim' çıkarılır,
--     jsonb_populate_record satırından sonra şu eklenir:
v_yeni.toplam_prim := round(v_yeni.adet * v_kayit.birim_prim, 2);
```
Ek olarak RPC'ye `p_beklenen_yeni jsonb` parametresi eklenip `v_talep.yeni_deger is distinct from p_beklenen_yeni` ise hata verilebilir (iyimser kilit).

---

## 8. Prim gizleme `tarife` üzerinden aşılabiliyor — **Orta**

**Konum:**
- `supabase_rol_sistemi.sql:261-262` (`tarife_sec`: herkes okur, `birim_prim` dahil)
- `supabase_rol_sistemi.sql:322-334` (`kayitlar_gorunum` başka hekimin primini gizliyor, ama `islem`, `adet`, `dis_no` ve `doktor_id` alanlarını gösteriyor)

**Sorun:** `kayitlar_gorunum` başka hekimin prim sütunlarını NULL döndürüyor. Ancak primler tarifeden hesaplandığı için (`src/lib/api.js:2497`), doktor `tarife.birim_prim` × `adet` hesabıyla diğer hekimlerin aylık primini neredeyse tam olarak bulabiliyor.

**İstismar senaryosu:** `select islem, adet, doktor_id from kayitlar_gorunum where tarih like '2026-11-%'` sorgusunun sonucu `tarife` ile birleştirilerek her hekimin kasım primi hesaplanır.

**Önerilen düzeltme:** Prim gizliliği gerçekten gerekiyorsa `tarife` tablosunu yalnızca yönetici okusun. Doktorlar prim sütunu olmayan bir view kullansın.
```sql
drop policy if exists tarife_sec on public.tarife;
create policy tarife_sec on public.tarife for select to authenticated
  using (user_id = (select public.current_klinik_id()) and (select public.is_yonetici()));

create or replace view public.tarife_gorunum with (security_barrier = true) as
select id, user_id, islem_adi, kategori, alt_kategori, hasta_ucreti, seans_bazli, created_at
from public.tarife where user_id = (select public.current_klinik_id());
revoke all on public.tarife_gorunum from anon, authenticated;
grant select on public.tarife_gorunum to authenticated;
```
**Bağımlılık:** Doktor istemcisi primi tarifeden hesapladığı için bu değişiklik 1 numaralı bulgudaki sunucu tarafı prim hesabıyla birlikte yapılmalıdır. Aksi halde doktor kayıtlarına 0 prim yazılır.

---

## 9. Hasta sahiplenme, bırakma ve `doktor_gecmisi` alanı — **Düşük**

**Konum:** `supabase_rol_sistemi.sql:220-229` (`hastalar_guncelle`); `src/lib/api.js:1089-1106` (`ensurePatientExists` hastayı istemcide atıyor).

**Sorun:** Doktor atanmamış her hastayı kendine atayabiliyor. Kendi hastasının `doktor_id` alanını `null` yaparak hastayı bırakabiliyor. `doktor_gecmisi` JSON alanını ve TC, telefon gibi kimlik alanlarını serbestçe değiştirebiliyor. Ad değişikliği tetikleyiciyle korunuyor (`supabase_rol_sistemi.sql:234-244`), bu alanlar korunmuyor.

**İstismar senaryosu:** Doktor, sorumlu hekim geçmişini silip hastanın baştan beri kendisinde olduğunu gösterebilir. Bu, hasta dağılımı istatistiklerini (`atanmisHastaSayisi`, `src/lib/api.js:574`) ve hekim sorumluluğunun izlenebilirliğini bozar.

**Önerilen düzeltme:** Mevcut ad koruma tetikleyicisini genişletin:
```sql
create or replace function public.hastalar_doktor_ad_koruma()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.current_rol() = 'doktor' then
    if new.hasta_adi is distinct from old.hasta_adi then
      raise exception 'Hasta adını yalnızca yönetici değiştirebilir.' using errcode = '42501';
    end if;
    if new.doktor_gecmisi is distinct from old.doktor_gecmisi then
      raise exception 'Hekim geçmişini yalnızca yönetici değiştirebilir.' using errcode = '42501';
    end if;
    -- Doktor yalnızca atanmamış hastayı kendine alabilir; kendi hastasını bırakamaz
    if new.doktor_id is distinct from old.doktor_id
       and not (old.doktor_id is null and new.doktor_id = public.current_doktor_id()) then
      raise exception 'Hasta atamasını yalnızca yönetici değiştirebilir.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
```
Uygulamada doktor hastayı kendine alırken `doktor_gecmisi` alanını da güncelliyorsa, bu güncelleme bir RPC'ye taşınmalıdır.

---

## 10. WhatsApp köprüsü yönetici şifresiyle çalışıyor — **Düşük**

**Konum:** `whatsapp-bridge/index.mjs:129-141` (`CLINIC_EMAIL` ve `CLINIC_PASSWORD` ile `signInWithPassword`).

**Sorun:** Köprünün çalıştığı makinede yönetici hesabının şifresi düz metin `.env` dosyasında duruyor. Köprü yalnızca `film_gelen_kutusu`, `filmler`, `randevular` ve `wa_*` tablolarına ihtiyaç duyuyor, ama yönetici yetkisiyle tüm tablolara, ödemelere ve primlere erişebiliyor.

**İstismar senaryosu:** Köprü makinesi ele geçirilir ya da `.env` dosyası yedekle sızar. Saldırgan yönetici olarak giriş yapar, tüm hastaları dışa aktarır ve `doktor-hesap` fonksiyonuyla doktor şifrelerini değiştirir.

**Önerilen düzeltme:** `klinik_uyeleri.rol` kısıtına `'kopru'` rolü ekleyin. Bu role yalnızca gerekli tablolarda yetki veren politikalar yazın ve köprüye ayrı bir hesap açın. Kısa vadede köprü hesabının şifresini yönetici şifresinden ayırın.

---

## 11. `supabase_schema.sql` yeniden çalıştırılırsa eski politikalar geri geliyor — **Düşük**

**Konum:** `supabase_schema.sql:447-485` (`is_own_doktor` SECURITY INVOKER olarak `auth.uid()` ile yeniden tanımlanıyor, `*_own_all` politikaları yeniden oluşturuluyor); `supabase_schema.sql:488-494` (`grant ... on all tables` yetkisi `klinik_uyeleri` tablosuna da insert, update ve delete veriyor).

**Sorun:** Dosya "tekrar çalıştırılabilir" olarak belgelenmiş. Rol sisteminden sonra yeniden çalıştırılırsa `is_own_doktor()` fonksiyonunu rol sistemi öncesi haline döndürüyor ve `to public` kapsamlı, eski `*_own_all` politikalarını yeniden ekliyor. Şu anki politikalarla bu durum doktora ek yetki vermiyor, çünkü `auth.uid() = user_id` koşulu doktorda sağlanmıyor. Ancak savunma katmanı zayıflıyor, `klinik_uyeleri` tablosunu yalnızca RLS koruyor hale geliyor ve tablo yetkileri belgelenen durumdan farklılaşıyor.

**Önerilen düzeltme:** `supabase_schema.sql` dosyasındaki eski politika ve fonksiyon bloklarını bir korumanın içine alın:
```sql
do $$ begin
  if to_regclass('public.klinik_uyeleri') is not null then
    raise notice 'Rol sistemi kurulu: eski tek-hesap politikaları atlandı.';
    return;
  end if;
  -- ... eski *_own_all politikaları ve is_own_doktor tanımı (execute ile) ...
end $$;
```
Ayrıca `grant ... on all tables` satırından sonra şu satırı ekleyin: `revoke insert, update, delete on public.klinik_uyeleri from authenticated;`.

---

## 12. `olusturan_id` istemciden yazılabiliyor — **Düşük**

**Konum:** `supabase_rol_sistemi.sql:125-127`; `supabase_orto.sql:36`; `supabase_cerrahi.sql:34, 116`.

**Sorun:** `olusturan_id` sütunu yalnızca bir varsayılan değer (`default auth.uid()`). İstemci bu alana istediği kullanıcı kimliğini yazabilir veya güncellemede değiştirebilir. Denetim izi güvenilir değil.

**Önerilen düzeltme:**
```sql
create or replace function public.olusturan_zorla()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.olusturan_id := coalesce(auth.uid(), new.olusturan_id);
  else new.olusturan_id := old.olusturan_id; end if;
  return new;
end $$;
-- olusturan_id sütunu olan her tablo için (örnek):
drop trigger if exists trg_kayitlar_olusturan on public.kayitlar;
create trigger trg_kayitlar_olusturan before insert or update on public.kayitlar
  for each row execute function public.olusturan_zorla();
```
`coalesce`, `auth.uid()` NULL olan service role betiklerinin kendi değerini yazmasına izin verir.

---

## 13. `filmler_konsultasyon_kontrol` SECURITY DEFINER ama `search_path = public` — **Düşük**

**Konum:** `supabase_konsultasyon_cevap.sql:18-23`.

**Sorun:** Diğer tüm SECURITY DEFINER fonksiyonlar `search_path = ''` kullanırken bu fonksiyon `public` kullanıyor. Gövdedeki tablo adı nitelikli yazıldığı için (`public.konsultasyonlar`) bugün istismar edilebilir değil. Ancak `public` şemasına nesne oluşturabilen bir rol, operatörleri veya fonksiyonları gölgeleyebilir.

**Önerilen düzeltme:**
```sql
alter function public.filmler_konsultasyon_kontrol() set search_path = '';
```

---

## 14. `analyze-xray`: kota yarışı ve pasif hesaplar — **Düşük**

**Konum:** `api/analyze-xray.js:89-130` (sayım ve ekleme iki ayrı istek); `api/analyze-xray.js:283-290` (klinik üyeliği kontrol edilmiyor).

**Sorun:**
- Aynı anda gönderilen N istek sayımı birlikte geçer, böylece dakikalık 5 istek sınırı aşılır.
- Yönetici tarafından pasifleştirilmiş bir doktor hesabı (`aktif = false`) veri göremez, ama Gemini analizini kullanmaya devam edebilir.

**Önerilen düzeltme:** Kota kontrolünü atomik bir RPC'ye taşıyın:
```sql
create or replace function public.ai_kota_tuket(p_dakika int, p_gun int)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if public.current_klinik_id() is null then return false; end if;  -- pasif veya üyeliksiz hesap
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  if (select count(*) from public.ai_kullanim
        where user_id = auth.uid() and created_at > now() - interval '1 minute') >= p_dakika
     or (select count(*) from public.ai_kullanim
        where user_id = auth.uid() and created_at > now() - interval '1 day') >= p_gun then
    return false;
  end if;
  insert into public.ai_kullanim (user_id) values (auth.uid());
  return true;
end $$;
revoke all on function public.ai_kota_tuket(int, int) from public, anon;
grant execute on function public.ai_kota_tuket(int, int) to authenticated;
```
`consumeAiQuota` içinde `userClient.rpc('ai_kota_tuket', { p_dakika: perMinuteLimit, p_gun: dailyLimit })` çağırın.

---

## 15. `doktor-hesap`: ham hata mesajı ve e-posta varlığı sızıntısı — **Düşük**

**Konum:** `supabase/functions/doktor-hesap/index.ts:213-216`, `:55` ve `:64`.

**Sorun:** 500 yanıtlarında PostgREST veya Auth hata metni olduğu gibi dönüyor (tablo ve kısıt adları sızıyor). 409 yanıtlarındaki "zaten başka bir kliniğe bağlı" ve "kendi verisi olan bir hesap var" mesajları, bir e-postanın sistemde kayıtlı olup olmadığını ve durumunu ele veriyor.

**Önerilen düzeltme:** HttpError dışındaki hatalarda genel bir mesaj dönün, ayrıntıyı yalnızca loglayın:
```ts
} catch (err) {
  if (err instanceof HttpError) return json({ error: err.message }, err.status);
  console.error('doktor-hesap', err);
  return json({ error: 'Beklenmeyen bir hata oluştu.' }, 500);
}
```
3 numaralı bulgu uygulanırsa e-posta varlığı mesajları da tek bir genel mesaja indirgenir.

---

## 16. Hekimler tüm klinik hastalarını okuyabiliyor — **Bilgi**

**Konum:** `supabase_rol_sistemi.sql:152-162, 212-213, 247-248, 261-262`.

**Görev sorusuna yanıt:**
- *Bir hekim başka hekimin hastasını okuyabilir mi?* **Evet.** Bu, rol sistemindeki tasarım kararıdır (`supabase_rol_sistemi.sql:10`: "kliniğin tüm verisini okur"). Doktor kliniğin tüm hastalarını, sağlık bilgilerini, randevularını, reçetelerini, filmlerini, konsültasyonlarını ve ödemelerini okuyabiliyor.
- *Değiştirebilir mi?* `randevular`, `filmler`, `notlar`, `lab_isleri`, `receteler`, `konsultasyonlar`, `tedavi_planlari` ve `kayitlar` tablolarında **hayır**: yalnızca `doktor_id` kendisi olan satırlara yazabiliyor ve bu RLS'te uygulanıyor. Ancak `hasta_saglik` tablosunda (bulgu 6), atanmamış hastaların `hastalar` kaydında (bulgu 9) ve film dosyalarında (bulgu 5) **evet**.
- Kayıtlar hastaya ad metniyle (`hasta text`) bağlandığı için doktor, başka hekimin hastası adına kendi `doktor_id` değeriyle kayıt, randevu veya reçete oluşturabiliyor.

**Not:** KVKK'daki "gereklilik" ilkesi açısından, tek klinikli küçük bir ekipte bu kabul edilebilir bir tercih olabilir. İleride hasta bazlı kısıtlama istenirse `hasta_saglik`, `receteler` ve `konsultasyonlar` için `select` politikası "yönetici, atanmış hekim ya da son N ayda o hastaya kaydı olan hekim" koşuluyla daraltılabilir. En azından okuma erişimlerinin loglanması (pgaudit veya erişim günlüğü) değerlendirilmelidir.

---

## 17. Test betiği ve kapsam boşlukları — **Bilgi**

**Konum:** `scripts/orto-rls-test.sql:1, 7, 15-19`.

- Betik `auth.users` ve `klinik_uyeleri` tablolarına satır ekliyor ve doğrudan canlı veriyle çalışıyor (`:7` en çok hastası olan kliniği seçiyor). Güvenliği tamamen `begin; ... rollback;` sarmalayıcısına bağlı. Sarmalayıcı unutulursa test kullanıcıları canlı veritabanında kalır. Testleri ayrı bir Supabase branch veritabanında çalıştırmak ya da sarmalayıcıyı dosyanın içine almak (`begin;` ile başlayıp `rollback;` ile biten tek dosya) önerilir.
- Testlerde şu senaryolar yok:
  - Doktorun geçmiş tarihli ve yüksek primli `kayitlar` eklemesi (bulgu 1)
  - Başka hekimin storage nesnesini silme (bulgu 5)
  - `hasta_saglik` güncellemesi (bulgu 6)
  - Bekleyen talebin `yeni_deger` alanını değiştirme (bulgu 7)
  - Pasif doktor hesabı
  - Üyeliği olmayan (açık kayıtla gelen) hesabın `doktor-hesap` çağrısı (bulgu 3)

  Bu senaryolar `scripts/rol-sistemi-test.sql` ve `scripts/rol-api-test.mjs` dosyalarına eklenmelidir.

---

## Önerilen uygulama sırası

1. **Hemen:** Bulgu 4'teki açık kaydı kapatın (dashboard ayarı, kod değişikliği gerektirmez). Bulgu 2'de `autoUpdateUrl` alanını boşaltın ve service key yerine sınırlı bir hesap kullanın.
2. **Kısa vade:** Bulgu 3 (edge fonksiyonu), bulgu 1 (prim ve tarih tetikleyicisi), bulgu 5 (storage silme politikası ve benzersiz indeks), bulgu 7 (talep kilidi).
3. **Orta vade:** Bulgu 6 (sağlık değişiklik geçmişi), bulgu 8 (tarife görünümü; bulgu 1 ile birlikte), bulgu 9 ve 10.
4. **Bakım:** Bulgu 11-15 ve test kapsamı (bulgu 17).

Her SQL değişikliği önce `begin; ... rollback;` içinde ilgili test betiğiyle denenmeli, canlıya uygulanmadan önce yedek alınmalıdır.
