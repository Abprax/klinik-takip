# Hasta Yolculuğu Denetim Raporu

Kapsam: kayıt → anamnez → konsültasyon → tedavi planı → cerrahi → protez/lab → endodonti → ortodonti → randevu → ödeme → prim.
Yöntem: yalnızca statik kod okuma (`src/lib/api.js`, `src/App.jsx`, `src/components/*`, `src/lib/paymentCard.js`, `src/lib/orto.js`, `supabase_*.sql`). Canlı veritabanına bağlanılmadı; `.env` ve `keystore/` okunmadı. Kodda değişiklik yapılmadı.
Satır numaraları bu commit'e aittir (`src/lib/api.js` kısaca `api.js`).

## 0. Genel mimari ve kök nedenler

- **Hasta kimliği = ad metni.** `kayitlar`, `odemeler`, `tedavi_planlari`, `randevular`, `filmler`, `lab_isleri`, `receteler`, `konsultasyonlar` hastaya `hasta` (metin) ile bağlanır. Yalnızca `orto_hastalar`, `cerrahi_hastalar` ve `cerrahi_bilgilendirmeler` `hasta_id` (FK, `on delete cascade`) kullanır (`supabase_orto.sql:17`, `supabase_cerrahi.sql:18,112`). Her sorgu `ilike` + istemci tarafında küçük harf karşılaştırması yapar (ör. `api.js:1456-1514`).
- **Bağlantılar FK değil, sezgisel eşleşme.** Randevu↔işlem kaydı (aynı gün + hasta + başlangıç saati), lab↔klinik (hasta + protez türü + diş kesişimi), plan↔işlem (işlem adı + diş). Tek istisna `tedavi_planlari.tamamlanan_kayit_id` (`supabase_schema.sql:165`, `on delete set null`).
- **Otomasyonlar yalnızca `addRecord` içinde.** Plan tamamlama, teklif kabulü, kanal/protez ön adımı, lab otomasyonu `addRecord` yoluna bağlı (`api.js:2551-2628`). Randevu tamamlama gibi başka yollar bunları atlıyor (bkz. 8).
- **Çok adımlı yazmalar transaction dışı.** Hatalar çoğu yerde `Safe` sarmalayıcıyla yutuluyor (`api.js:2737`, `2859`, `6881`).
- **Üç ayrı "toplam" var:** plan toplamı, işlem kayıtlarının ücreti, ödeme kartındaki elle girilen "Anlaşılan Toplam". Borç yalnızca sonuncudan hesaplanır (`paymentCard.js:119-146`).
- **Yenileme elle yönetiliyor.** `App.jsx` aynı veriyi ayrı state'lerde tutuyor (`records` yalnızca seçili ay, `patientsOverview`, `currentPatientDetail`, `scheduleAppointments`, `ortoData`, `cerrahiData`). Gerçek zamanlı abonelik yalnızca `randevular` tablosunda (`App.jsx:794-808`).

---

## 1. Hasta kaydı

**Mevcut durum.** Hasta kartı `savePatientProfile` ile açılır (`api.js:1691-1789`). Birçok akış kartı örtük olarak da açar: `ensurePatientExists` (`api.js:1089`) `addRecord`, randevu, ödeme, film, lab, konsültasyon, orto/cerrahi akışlarından çağrılır. Ad değişince ilişkili tablolar güncellenir (`api.js:1761-1772`).

**Sorunlar**
- `ensurePatientExists` her çağrıda `hastalar` tablosunun tamamını çeker (`api.js:1094-1096`); kayıt eklemenin her adımında O(N) okuma.
- Örtük açılan kartlarda telefon, TC, doğum tarihi boştur; sonradan doldurulması için uyarı/görev yok. Telefon eksikliği WhatsApp hatırlatmalarını sessizce düşürür.
- Ad değişikliği (`api.js:1761-1772`): işlemler `Promise.all` içinde ve `.catch(() => {})` ile yutuluyor; biri başarısız olursa hasta kısmen yeni, kısmen eski adla kalır. Sorgular büyük/küçük harf duyarlı `.eq('hasta', oldName)`. `wa_hatirlatma_loglari` (`hasta` kolonu `api.js:8812`'de kullanılıyor) ve `film_gelen_kutusu` güncellenmiyor.
- Hasta silme (`api.js:2027-2082`): `lab_isleri` ve `wa_hatirlatma_loglari` silinmiyor (orto/cerrahi FK cascade ile gider). Silme adım adım, transaction'sız; ortada hata olursa yarım silinmiş hasta kalır. `api.js:2079`'da `supabase...ilike(...).catch(...)` kullanılıyor; Supabase sorgu oluşturucusunda `.catch` olmayabilir (aynı dosyada `api.js:7766` güvenli `.then(a, b)` biçimini kullanıyor) — doğrulanmalı.
- Aynı ad, iki farklı kişi (ör. aynı isimli akrabalar) için ayırt edici alan yok; tekil indeks `lower(hasta_adi)` üzerinde (`supabase_schema.sql:83`), yani sistem iki aynı isimli hastayı yapısal olarak engelliyor.
- Doktor bilgisi 5 yerde ayrı: `hastalar.doktor_id`, kayıt/plan/randevu `doktor_id`, orto kartı, cerrahi kartı. Hasta sorumlu hekimi değişince (`api.js:1719`) bunlar güncellenmez.

**Öneriler**
- Tüm tablolara `hasta_id` (FK) ekleyip adı yalnızca görüntüleme alanı yapın; kısa vadede ad değişikliği ve silmeyi tek bir SQL fonksiyonuna (RPC, transaction) taşıyın.
- `ensurePatientExists` için tek satırlık `ilike` sorgusu kullanın.
- Eksik telefon/TC için "kartı tamamla" listesi ekleyin.

## 2. Anamnez

**Mevcut durum.** İki ayrı kavram aynı adı taşıyor: (a) diş anamnezi — `kayitlar` içinde `[Anamnez]` önekli kayıtlar (`api.js:2433-2434`, `addAnamnezRecords` `api.js:2983`, `AnamnezModal.jsx:514`), (b) sağlık anamnezi — `hasta_saglik` (hastalıklar, ilaçlar, alerji; `api.js:7435-7500`).

**Sorunlar**
- `AnamnezModal` sağlık verisini hiç okumuyor/yazmıyor (`getHastaSaglik`/`saveHastaSaglik` yok). Hasta ilk kez anamnez verirken sağlık formu ayrı yerden (PatientsTab → `HastaSaglikVeRecete`) doldurulmalı; akış zorlanmıyor.
- Sağlık uyarıları yalnızca `QuickAddTab.jsx:1018`, `AppointmentModal.jsx`, `ReceteFormModal.jsx`, `PatientsTab.jsx` içinde gösteriliyor. **`TreatmentPlanBrushModal`, `CerrahiModals`, `OrtoSeansModal` ve `CerrahiTab` içinde sağlık uyarısı yok** (kan sulandırıcı, diyabet, bulaşıcı hastalık gibi riskler cerrahi akışında görünmüyor).
- Anamnez kayıtları hekime bağlanmaz, ücretsiz ve tarihsiz tutuluyor (`api.js:2412`); raporlarda `Belirsiz` tarihli satırlar olarak kalabiliyor.

**Öneriler**
- Anamnez modalına sağlık özeti/uyarısı ekleyin; cerrahi ameliyat ve implant ölçü ekranlarında `IslemSaglikUyarisi` kullanın.
- Terminolojiyi ayırın: "Ağız Durumu" ve "Sağlık Öyküsü".

## 3. Konsültasyon

**Mevcut durum.** `addKonsultasyon` (`api.js:7725`), cevap `saveKonsultasyonCevap` (`api.js:7576`), kağıt fotoğrafı `filmler` içinde (`api.js:7602`). Panel sağlık verisini önden doldurur ve geri yazar (`KonsultasyonPanel.jsx:179-190`, `263`).

**Sorunlar**
- Konsültasyondaki `islemler` metin etiket listesidir; **tedavi planına dönüşmez** (`KonsultasyonPanel.jsx` içinde plan API'si yok). İstenen işlemler tekrar plan ekranında girilir.
- Cevap sonucu ("Uygun değil", "Koşullu uygun", "Ek tetkik istendi", `api.js:7564-7569`) yalnızca `KonsultasyonCevapBolumu`'nda kullanılıyor; plan, cerrahi veya randevu ekranlarında uyarı/kilit yok.
- Tablo/kolon yoksa sessizce `localStorage`'a düşüyor (`api.js:7746-7754`, `7713-7719`): veri cihaza bağlı kalır, başka cihazda görünmez, tarayıcı temizlenince kaybolur. Cevap girilemez (`api.js:7577`).
- Konsültasyon hastaliklar/ilaclar alanları `hasta_saglik` ile kopya veri; sonradan sağlık kartı değişirse eski konsültasyon metni güncel olmaz (kasıtlı anlık görüntü ise etiketlenmeli).
- Hasta silinirken konsültasyon kağıtları (`filmler`) silinir ama konsültasyon silme hatası yutulur (`api.js:2079`).

**Öneriler**
- "Konsültasyondan plan oluştur" düğmesi (islemler → `addTreatmentPlanItemsBatch`).
- Cevap sonucu "Uygun değil/Ek tetkik" ise cerrahi/plan ekranında rozet.
- Yerel yedek durumunda belirgin uyarı ve "buluta aktar" aracı.

## 4. Tedavi planı

**Mevcut durum.** Plan kalemleri `addTreatmentPlanItem(sBatch)` ile eklenir (`api.js:4308-4416`), `TreatmentPlanBrushModal` yalnızca `addTreatmentPlanItemsBatch` çağırır. Plan kalemi tamamlanınca iki yoldan kapanır: `completeTreatmentPlanItem` (`api.js:4476`) veya `addRecord` sonrası otomatik eşleşme (`api.js:2645-2735`).

**Sorunlar**
- `completeTreatmentPlanItem`: `addRecord` başarılı olduktan sonra plan kalemini `Tamamlandı` yapan `update` sonucunun `error`'u kontrol edilmiyor (`api.js:4525-4538`). Hata olursa işlem kaydı (ve prim) oluşmuş, plan hâlâ açık kalır; kullanıcı tekrar tamamlayınca **çift kayıt/çift prim** oluşur.
- Kısmi tamamlama (`api.js:2693-2715`): önce mevcut kalem küçültülür, sonra yeni "Tamamlandı" kalemi eklenir; ikinci adım hata verirse yapılan dişler plandan kaybolur. Hata `Safe` sarmalayıcıyla yutulur (`api.js:2737-2743`) ve yalnızca konsola yazılır.
- **Kayıt silinince/değişince plan geri alınmaz.** `deleteRecord` (`api.js:3762`) ve `bulkDeleteRecords` yalnızca satırı siler; FK `on delete set null` olduğundan plan kalemi `Tamamlandı` + `tamamlanan_kayit_id = null` olarak kalır. `updateRecord` (`api.js:3329-3530`) plan durumunu yeniden değerlendirmez. Randevu silme/"Gelmedi" yapma da planı geri açmaz (`api.js:5360-5363`, `5733`).
- Plan fiyatı ile gerçekleşen işlem ücreti ayrışır: otomatik eşleşmede plan fiyatı kayda taşınmaz, kayıt tarife fiyatıyla açılır (`api.js:2509`); `completeTreatmentPlanItem` ise plan fiyatını taşır (`api.js:4514-4517`). Aynı plan iki yoldan farklı ücretle sonuçlanır.
- Plan kalemi randevuya bağlanmıyor: `AppointmentModal`, `ScheduleTab`, `TodayTab` içinde plan referansı yok. Planlanan tedavi için "randevu ver" akışı yok; hangi plan kalemlerinin randevusuz beklediği görünmüyor.
- Plan eklerken `ensurePatientExists` çağrılmıyor (`api.js:4308-4416`); kayıtsız adla plan açılabilir.
- Plan durum değişimi (`updateTreatmentPlanStatus`, `api.js:4460`) yalnızca satırı günceller; iptal/onay ödeme kartına yansımaz (bkz. 11).

**Öneriler**
- Plan tamamlamayı tek RPC/transaction yapın; hata kontrolü ekleyin.
- Kayıt/randevu silinince `tamamlanan_kayit_id` boşalan "Tamamlandı" kalemlerini otomatik "Planlandı"ya alın (veritabanı tetikleyicisi ya da `deleteRecord` içinde).
- Plan kaleminden randevu oluşturma ve plan kalemini randevu üzerinde gösterme.

## 5. Cerrahi

**Mevcut durum.** `cerrahi_hastalar` kartı (aşama, planlanan, implant sayısı, kontrol tarihleri; `api.js:8252-8275`), ameliyat `saveAmeliyat` (`api.js:8686-8793`), implant ölçüleri `implantlar` (kayıta bağlı, cascade), bilgilendirme formu teslimi (`api.js:8829+`).

**Sorunlar**
- Cerrahi kartı planla bağlı değil: implant sayısı (`implant_sayisi`) kartta, plan adedi `tedavi_planlari`'nda ayrı girilir (`AppointmentModal.jsx:305` randevu adedini plandan değil kart alanından önerir). Aynı bilgi iki kez girilir.
- `saveAmeliyat` her işlem için ayrı `addRecord` yapar (`api.js:8747-8774`); ortada hata olursa kısmi kayıt kalır (hata `kismi` olarak işaretleniyor, ama geri alma yok). Ölçü yazımı kayıttan sonra (`api.js:8768-8773`).
- Geçmiş ameliyat (`gecmis`) kart aşamasını güncellemeden döner (`api.js:8776`); kart "ameliyat öncesi"nde kalabilir.
- Cerrahi ekranlarında sağlık uyarısı yok (bkz. 2).
- Hasta kartı hasta_id ile, işlemler ad ile bağlı; ad değişimi iki yolu ayrı etkiler (bkz. 1).
- Konsültasyon cevabı ("Uygun değil") ameliyat girişini engellemez.

**Öneriler**
- Ameliyat işlemlerini tek RPC'de yazın.
- Cerrahi kartındaki implant sayısını plandaki implant kalemlerinden türetin veya karşılıklı uyarı verin.

## 6. Protez ve lab

**Mevcut durum.** Klinik aşama girilince `applyLabAutomation` (`api.js:6764`) laba giden iş açar/gelen işi kapatır; lab ekranından kapatınca `recordClinicStageForLabClose` (`api.js:6514`) hastaya aşama kaydı ekler. Eksik önceki protez adımları tarihi belirsiz, hekimsiz, 0 ₺ kayıt olarak eklenir (`api.js:2886-2904`).

**Sorunlar**
- Lab ↔ klinik bağı FK değil. Otomatik oluşan kayıt ID'leri lab işinin **not metni içine** gömülüyor (`autoRecordIds`, `api.js:6575-6592`). Not metni elle düzenlenirse "Geri Al/Tekrar Aç" yanlış kayıt siler veya hiç silmez.
- Lab otomasyon hatası `addRecord` yanıtında yalnızca bir mesaj olur (`api.js:6881-6887`); işlem kaydedilir ama lab işi açılmamış olabilir, kullanıcı mesajı kaçırırsa iş laba gitmez.
- Klinik kayıt silme lab işini geri almaz (`deleteRecord` `api.js:3762`), oysa randevu silme geri alır (`api.js:5733`). Aynı kayıt, hangi yoldan silindiğine göre farklı sonuç doğurur.
- Eşleştirme diş kesişimine dayanır (`api.js:6795-6831`); dişsiz işlerde yanlış iş kapanabilir. `syncLabWithClinicRecords` (`api.js:6894`) eski işleri sezgisel kapatır.
- Eksik önceki adımlar hekimsiz eklendiği için o aşamalar hekim primi/raporlarında görünmez; yanlış hasta adı eşleşmesinde başka hastaya adım eklenir.
- Protez aşaması için plan kalemleri aşama bazında (prova, bitirme, teslim) ayrı; hangisinin lab'a gittiği planda görünmez.

**Öneriler**
- `lab_isleri.kayit_id`/`plan_id` kolonları ekleyin; `autoRecordIds` notu bırakılsın.
- Silme akışlarını (kayıt/randevu/lab) tek ortak fonksiyonda toplayın.
- Lab otomasyon hatasını kullanıcıya kalıcı uyarı olarak gösterin (bugün ekranında "lab açılamadı" listesi).

## 7. Endodonti

**Mevcut durum.** Kanal adımları işlem adından çıkarılır (`api.js:2757-2764`); dolum girilince eksik başlangıç hekimsiz/belirsiz tarihli eklenir (`api.js:2770-2813`); aynı gün ara seans/başlangıç/dolum çakışması engellenir (`api.js:2821-2856`); kanal üstü dolgu primi kanal primi işlendiyse sıfırlanır (`api.js:2475`).

**Sorunlar**
- Kanal tedavisi için klinik veri modeli yok: çalışma boyu, kanal sayısı, pulpa/periapikal tanı, dolgu tekniği için alan bulunamadı (kodda `çalışma boyu/kanal boyu` geçmiyor).
- Kontrol (recall) takibi yalnızca orto ve cerrahide var (`orto.js`, `cerrahi.js`); kanal dolumundan sonra 6/12 ay radyografik kontrol hatırlatması yok.
- Kalıcı restorasyon (post-kor, kron) bekleyen "kanal tedavisi bitti, kron yok" hastaları listelenmiyor.
- Başlangıç adımı otomatik hekimsiz eklendiği için başlangıcı yapan hekimin primi 0 kalır (`api.js:2794-2802`); prim kuralı bilinçli ise raporda açıklanmalı.
- Prim kuralları çok dallı ve metin eşleşmesine bağlı (`api.js:2486-2495`, `5615`: `includes('kanal dolumu')`); işlem adı değişirse prim/teslim durumu sessizce bozulur.

**Öneriler**
- Diş bazlı endodonti kartı (tanı, kanal sayısı, çalışma boyu, geçici/kalıcı dolum tarihi).
- "Kanalı bitmiş, restorasyonu yok" ve "kontrol zamanı gelen" listeleri.

## 8. Randevu

**Mevcut durum.** `saveAppointment` (`api.js:5307`), tamamlama `completeAppointmentWithPrim` (`api.js:5577`), silme (`api.js:5718`). Bugün özeti `getTodayDashboardData` (`api.js:7796`).

**Sorunlar**
- **Randevu tamamlama `addRecord`'u atlıyor.** `completeAppointmentWithPrim` kaydı doğrudan `kayitlar`'a `insert` eder (`api.js:5650`). Bu yüzden plan kalemi otomatik tamamlanmaz (`syncTreatmentPlansOnRecordAddedSafe` yalnızca `api.js:2588`/`2597`'de), bekleyen teklif otomatik kabul olmaz (`autoKabulTeklifSafe` yalnızca `api.js:2618` ve `4071`), kanal/protez ön adımları eklenmez (`ensureKanalOnAdimlariSafe` yalnızca `addRecord` ve `updateRecord`/`reviseRecord` içinde). Aynı işlem "Hızlı Ekle" ile girilirse plan kapanır, randevudan tamamlanırsa kapanmaz.
- Randevu ↔ işlem kaydı bağı yok; gün + hasta + işlem + başlangıç saati metin eşleşmesi (`api.js:5637-5647`, `5389-5401`, `5751+`). Randevu saati/işlemi değiştirilince bağlı kayıt güncellenir, ama bu kod eşleşme bozulursa kayıt yetim kalır; `alreadyExists` kontrolü (`api.js:5642`) aynı saatteki farklı randevuyu "zaten var" sayabilir.
- Tamamlanmış randevuyu "Gelmedi/İptal" yapmak kaydı siler (`api.js:5360-5363`) ama plan kalemini geri açmaz (bkz. 4).
- Gerçek zamanlı yenileme yalnızca `randevular` için (`App.jsx:794-808`); başka cihazda eklenen işlem/ödeme/plan bu cihazda yenilenene kadar eski görünür.
- `loadAppData` yalnızca seçili ayın kayıtlarını getirir (`App.jsx:446-466`); ay geçişinde açık ekranlar farklı veri kümesi gösterebilir.
- WhatsApp hatırlatma kuyruğu hasta adına bağlı; ad değişince/silinince loglar eski adla kalır (bkz. 1).

**Öneriler**
- `completeAppointmentWithPrim` içinde ortak `finalizeRecord` kullanın (plan sync + teklif + kanal/protez adımı + lab).
- `kayitlar.randevu_id` FK'si ekleyin.
- `kayitlar`, `odemeler`, `tedavi_planlari`, `lab_isleri` için de realtime aboneliği ekleyin veya mutasyon sonrası tek bir `invalidate` fonksiyonu kullanın.

## 9. Ortodonti

**Mevcut durum.** Kart `orto_hastalar` (hasta_id), seans `saveOrtoSeans` (`api.js:8138-8239`): işlem kaydı + sonraki kontrol + isteğe bağlı taksit. Ücret anlaşması `odemeler` içinde `orto_tur` satırı (`api.js:8050-8078`).

**Sorunlar**
- Orto hekim payı yalnızca orto ekranında hesaplanır (`orto.js:225-270`, kart bazlı `primYuzde`). `getAppData`/`ReportTab` toplam prim yalnızca `kayitlar.toplam_prim` toplar (`ReportTab.jsx:83-93`); `DoctorsTab` ve `getDoctorTrackingData` içinde orto payı yok. **Ortodontist payı genel prim raporuna ve hekim takibine girmiyor.**
- Prim iki mekanizmaya ayrılmış: tarifedeki "Ortodonti prim oranı" (`api.js:1000-1044`, orto işlemlerinin `birim_prim`'ini günceller) ve kart bazlı `primYuzde`. Seanslar `primsiz: true` açılır (`api.js:8187`), yani tarifedeki oran fiilen kullanılmaz; sadece varsayılan değer olarak kartta görünür.
- Anlaşma varsa seans ücreti 0 yazılır (`api.js:8185`) ve borç hesabı orto kategorisini dışlar (`api.js:1563-1568`). Anlaşma satırı sonradan silinirse/sıfırlanırsa geçmiş seanslar 0 ₺ kalır, borç kaybolur.
- Kart hasta_id, ödeme/kayıt/randevu ad ile bağlı: `deleteOrtoKart` kartı siler, ödemeler kalır (`api.js:8131-8134`, mesajda belirtilmiş) — kart yeniden açılırsa `anlasilan` ödeme tablosundan tekrar okunmalı.
- `saveOrtoKart` kartı yazar, sonra ücreti ayrı yazar (`api.js:8106-8127`); ücret yazımı başarısız olursa kart ücretsiz kalır (kullanıcıya mesajla bildiriliyor, otomatik düzeltme yok).
- Seans, o günkü randevuyu eşleştirirken "orto işlemi veya aynı hekim" ölçütünü kullanır (`api.js:8168-8172`); aynı hekimle başka işlemi olan hastada yanlış randevu tamamlanabilir.
- Sağlık uyarısı yok (bkz. 2).

**Öneriler**
- Orto hekim payını prim raporuna ve hekim takibine ekleyin; tek prim kaynağı belirleyin.
- Anlaşma kaldırılırken seans ücretlerini yeniden hesaplayan onay penceresi.

## 10. İşlem kaydı (Hızlı Ekle / kayıtlar)

**Mevcut durum.** `addRecord` (`api.js:2399-2638`) prim, ücret, dentin/teslim, lab, plan, teklif otomasyonlarının merkezi.

**Sorunlar**
- `addRecord` çok sayıda yan etkiyi sırayla yapar; herhangi biri hata verirse kayıt kalır, yan etkiler eksik kalır (hepsi `Safe` ile yutulur). Tekrar denemek çift kayıt üretir.
- Birleştirme (`klinikKaydaEkle`/`anamnezKaydinaEkle`, `api.js:2538-2542`) aynı gün aynı işlem satırlarını birleştirip adet/diş listesini değiştirir; plan eşleşmesi ve prim ilk kayda göre kalır.
- Prim, kayıt anındaki tarifeden kalıcı olarak yazılır (`api.js:2474-2499`); tarife sonradan değişirse geçmiş primler değişmez (kasıtlı olabilir) ama `updateRecord` ile düzeltmede hangi tarifenin kullanılacağı belirsiz.
- Hekim yetkisi: geçmiş kayıt değişikliği yönetici onayına gider (`App.jsx:1049-1056`); bu akış `reviseRecord` ve toplu düzenlemede farklı davranabilir.

**Öneriler**
- Yan etkileri tek sunucu fonksiyonunda (RPC) toplayın; idempotency anahtarı ekleyin.

## 11. Ödeme

**Mevcut durum.** `addPayment`/`updatePayment` (`api.js:4026-4149`); borç = kartta elle yazılan "Anlaşılan Toplam" − ödenen; işlem ücretleri yalnızca "tavsiye" (`paymentCard.js:119-146`). Ortak hesap (aile) üyelerinin ödemeleri birleştirilir (`api.js:1570-1619`).

**Sorunlar**
- Plan/işlem ile ödeme kartı **otomatik uzlaşmıyor**: plan toplamı, işlem ücret toplamı ve kart toplamı üç ayrı sayıdır; yalnızca plana sonradan kalem eklenmesi için uyarı var (`paymentCard.js:243-260`) ve bu da `createdAt` karşılaştırmasına dayanır. Plan kalemi iptal/değiştirilince kart toplamı eski kalabilir.
- Tahsilat yazılınca "bekleyen teklif kabul" edilir (`api.js:4071`), ama kart toplamı yoksa `missingTotalWarning` yalnızca uyarıdır; borç 0 görünür.
- Ödeme satırı hekime bağlı (`doktor_id`), hekimsiz ödeme sayısı `unassignedPaidCount` ile gösterilir, ama bu tutarlar hekim bazlı tahsilat raporunda ayrı gruplanmıyor (`ReportTab.jsx:95-99` yalnızca hekim filtresine göre toplar).
- Ödeme kaydında `ensurePatientExists` hatası yutuluyor (`api.js:4069`).
- Ortak hesap: üye adı değişince/silinince ortak hesap anahtarı ve ödemeler tutarsız kalabilir (silme `ortak_hesap`'a dokunmuyor, `api.js:2027-2082`).
- Ödeme silme/güncelleme için denetim izi yok (`deletePayment`, `api.js:4151`); kasa farkı incelemesi imkânsız.
- Tarih aralıklı ödeme için `tarih_bitis` kolonu yoksa hata (`api.js:4052`) — kurulum bağımlılığı.

**Öneriler**
- Kart toplamını plan toplamından türeten "Planı karta aktar" ve fark göstergesi.
- Ödeme/ücret değişikliği için `odeme_gecmisi` (denetim) tablosu.

## 12. Prim ve raporlar

**Mevcut durum.** Prim `kayitlar.birim_prim/toplam_prim` olarak anında hesaplanıp yazılır; `ReportTab` ay bazlı toplar; hekim takibi `getDoctorTrackingData` (`api.js:514`).

**Sorunlar**
- Orto payı rapora girmiyor (bkz. 9).
- Protezde prim yalnızca teslim aşamasında (`api.js:2477-2485`); teslim kaydı silinir/değiştirilir ve lab geri alınırsa prim kaybı veya çift prim riski var (lab "Tekrar Aç" kayıt siler, `api.js:6606-6644`).
- Tarihi `Belirsiz` kayıtlar `getAppData` içindeki `.like('tarih', 'YYYY-MM%')` filtresine (`api.js:2099`) takılmadığı için hiçbir aylık rapora girmez; oysa `addRecord` prim hesabında `isUnknownDate` kontrolü yapmaz (`api.js:2475`), yani belirsiz tarihli hekimli bir kayda prim yazılabilir ama `ReportTab`'da hiçbir ayda görünmez.
- Primsiz etiketleri not metnindeki gizli etiketlerle tutuluyor (`hasPrimsizTag`, `parseNoteMetadata`); not elle düzenlenirse prim davranışı değişebilir (aynı mekanizma teklif takibi için `hastalar.not_text` içinde, `api.js:1736-1741`).

**Öneriler**
- Primsiz/arşiv/belirsiz durumlarını `not_text` etiketi yerine ayrı boolean kolonlarda tutun.
- Aylık rapora "belirsiz tarihli prim" satırı ve orto payı ekleyin.

---

## Veri tutarsızlığı riskleri (özet tablo)

| # | Risk | Yer | Etki |
|---|------|-----|------|
| 1 | Plan "Tamamlandı" ama kayıt silinmiş | `api.js:3762`, `supabase_schema.sql:165` | Plan ve borç sapması |
| 2 | Plan güncelleme hatası yutuluyor → çift kayıt/prim | `api.js:4525-4538` | Çift prim |
| 3 | Randevu tamamlama plan/teklif/ön adım atlıyor | `api.js:5650` | Plan açık kalır |
| 4 | Ad ile ilişki, yarım ad değişikliği/silme | `api.js:1761-1772`, `2027-2082` | Yetim kayıt, lab/WA logları |
| 5 | Orto payı prim raporunda yok | `ReportTab.jsx:83-93`, `orto.js:225` | Eksik hekim ödemesi |
| 6 | Konsültasyon yerel depoya düşer | `api.js:7746-7754` | Veri kaybı |
| 7 | Lab-klinik bağı not metninde | `api.js:6575-6592` | Yanlış silme/kapatma |
| 8 | Üç ayrı toplam (plan/işlem/kart) | `paymentCard.js:119-146` | Borç hatası |

## Eksik klinik iş akışları

1. Konsültasyon → plan dönüşümü ve cevap sonucuna göre kısıtlama.
2. Plan kalemi → randevu ve "randevusu olmayan plan" listesi.
3. Sağlık uyarısının cerrahi, orto ve plan ekranlarında gösterilmesi; ameliyat öncesi kontrol listesi.
4. Endodonti: tanı/çalışma boyu/kanal sayısı verisi, kontrol (recall) takibi, restorasyon bekleyenler.
5. Genel kontrol/recall (periyodik muayene, diş temizliği) sistemi; yalnızca orto ve cerrahi için var.
6. Onam/riza formu sadece cerrahide (`CerrahiModals.jsx`); diğer işlemler için yok.
7. Ödeme/ücret değişikliği denetim kaydı.
8. Gelmeyen hasta (no-show) takibi ve yeniden randevu akışı.

## Önceliklendirilmiş öneri listesi

1. **Yüksek:** `completeAppointmentWithPrim`'i `addRecord` ile aynı otomasyon hattına bağlayın; `completeTreatmentPlanItem` hata kontrolü; kayıt/randevu silinince plan geri açma.
2. **Yüksek:** Orto payının prim raporuna eklenmesi.
3. **Yüksek:** Ad değişikliği/silme işlemlerinin tek transaction'da, eksik tablolarla (lab, WA logları) yapılması; uzun vadede `hasta_id`.
4. **Orta:** Cerrahi/orto/plan ekranlarında sağlık uyarısı; konsültasyon→plan.
5. **Orta:** Lab ↔ klinik kayıt için gerçek FK; yan etkiler için RPC.
6. **Orta:** Plan–işlem–kart toplamı uzlaşma göstergesi; ödeme denetim izi.
7. **Düşük:** Endodonti kartı ve recall listeleri; realtime aboneliklerinin genişletilmesi.

> Not: `api.js:2079` satırındaki PostgREST zincirinde `.catch(...)` kullanımı canlı Supabase istemcisiyle çalıştırılarak doğrulanmalıdır.
