# Ortodonti Modülü Denetim Raporu

- Tarih: 2026-12-19
- Dal: `denetim/ortodonti` (taban: `2dbc5b8`)
- Kapsam: `src/lib/orto.js`, `src/components/Orto{Tab,Panel,KartModal,SeansModal,Shared,TakipKarti}.jsx`, `supabase_orto.sql`, `scripts/orto-test.mjs`; ayrıca ortodonti kodunun çağırdığı `src/lib/api.js` (7940-8240), `procedureCatalog.js` ve `QuickAddTab.jsx`.
- Özel odak: `2dbc5b8` (çene bazlı pekiştirme, Essix plak takibi, Plak Bekleyen filtresi).
- Yöntem: kod okuma + `orto.js` saf fonksiyonlarına küçük bir deneme betiği. Kod değiştirilmedi, canlı Supabase'e bağlanılmadı.
- Sınırlama: worktree'de `node_modules` yok. `scripts/orto-test.mjs` çalıştırılamadı (`Cannot find package 'vite'`). "Doğrulandı" notları `orto.js` fonksiyonlarını doğrudan çağıran deneme betiğinden gelir. Veritabanı ve arayüz davranışları kod okumasıyla çıkarıldı.

Önem: **P1** yanlış veri / yanlış hasta durumu üretir. **P2** yanıltıcı gösterim veya iş akışı boşluğu. **P3** küçük tutarsızlık.

---

## A. Mantık hataları

### P1-1. Seans penceresi çeneyi tedavi çenesinden dolduruyor; pekiştirme durumu yanlış çeneye yazılabiliyor
- `src/components/OrtoSeansModal.jsx:52` `cene: item.cene || ''` varsayılanı kartın **tedavi** çenesidir (çoğu hastada `cift`).
- `src/lib/api.js:8206-8210`: `cene === 'cift'` ise iki çenenin pekiştirme durumu da yazılır.
- Senaryo: üst çene için Essix teslimi yapılıyor, alt çene `essix_olcu` (plak bekliyor). Kullanıcı çeneyi elle `Üst`e çevirmeyi unutursa alt çene de `essix` olur. "Plak Bekleniyor" rozeti sessizce kaybolur, hasta takipten düşer.
- Çene boşken (`item.cene === ''`) durum hiç güncellenmez. Yalnızca sarı uyarı çıkar (`OrtoSeansModal.jsx:163-166`), kayıt yine alınır. Essix ölçüsü işlenir ama `plakBekliyor` hiç doğmaz.
- **Düzeltme:** Pekiştirme işlemlerinde (`pekistirmeDurumu` doluyken) çene varsayılanını boş bırak ve seçimi zorunlu yap (`handleSubmit` içinde doğrulama).

### P1-2. Geriye dönük girilen seans, daha yeni pekiştirme durumunu eskisiyle ezer
- `src/lib/api.js:8206-8210` pekiştirme yaması tarih karşılaştırması yapmıyor. Aynı fonksiyondaki takvim yaması `tarih >= item.sonKontrol` korumasına sahip (`api.js:8194`).
- Senaryo: bugün "Essix Teslim" işlendi (`essix`). Sonra geçen haftanın "Essix Ölçü" seansı geç girildi. Durum `essix_olcu`'ya döner, hasta yanlışlıkla "Plak Bekleniyor" olur.
- **Düzeltme:** Çene başına son pekiştirme işlem tarihini tut (`pekistirme_ust_tarih` / `pekistirme_alt_tarih`); yeni seans tarihi eskiyse kartı güncelleme. Kalıcı çözüm P1-3.

### P1-3. Pekiştirme durumu kartta tutuluyor, kayıtlardan türetilmiyor
- Modülün ilkesi `src/lib/orto.js:178-180`: "Son kontrol kayıtlardan okunur; kayıt silinirse takip de düzelir". Pekiştirme durumu bu ilkeye uymuyor.
- Durum yalnızca `saveOrtoSeans` içinde yazılıyor (`api.js:8206`). `ORTO_PEKISTIRME_ISLEMDEN` başka yerde kullanılmıyor (grep ile doğrulandı).
- Sonuçlar:
  - Hızlı Kayıt (`QuickAddTab.jsx:729` civarı) veya randevu "Geldi" akışıyla işlenen "Essix — Ölçü" kaydı kartı **güncellemez**; Plak Bekleyen listesi eksik kalır.
  - Essix ölçü kaydı silinirse `plakBekliyor` kalır (hayalet bekleyen).
- **Düzeltme:** `hesaplaOrtoDurum` içinde (`orto.js:182`) çene bazlı durumu kayıtlardan çıkar: son Essix ölçü / teslim / lingual retainer kaydı ve `disNo` bölgesi (`Üst Çene`, `Alt Çene`, `Tüm Çene (Alt + Üst)`). Kart alanları yalnızca elle düzeltme olarak kalsın. `getOrtoData` kayıt sorgusu `dis_no` de çeksin (`api.js:7975` şu an seçmiyor).

### P1-4. Tek çene sökümü bile hastayı tümüyle Pekiştirme aşamasına alıyor
- `OrtoSeansModal.jsx:69-70` `pekistirmeyeGec = sokum && f.pekistirmeyeAl`; varsayılan `true` (`:54`). Çeneye bakmıyor.
- `api.js:8202` `asama: 'pekistirme', kontrol_araligi: '3a'` tüm kartı değiştirir.
- Bu, commit'in amacıyla çelişir ("bir çene aktifken diğeri pekiştirmede", `OrtoKartModal.jsx:216`). Üst çene sökülünce alt çenede tel varken hasta 3 aylık kontrole düşer.
- **Düzeltme:** Söküm çenesi `ust`/`alt` ve tedavi çenesi `cift` ise yalnızca o çenenin durumunu `tel_plan` yap; aşamayı tüm tedavi çeneleri bitince `pekistirme` yap. Onay kutusu varsayılanı çeneye göre belirlensin.

### P1-5. "Hekim Payı" ödenen kısmı sistemden önce ödenen (devir) tutarı da içeriyor
- `orto.js:227` `odenen` tüm `ortoTur` satırlarını toplar (`orto` + `orto_devir`); `orto.js:269` `hekimOdenen = pay(odenen)`.
- `supabase_orto.sql:10-11` ve `OrtoKartModal.jsx:260` devir için "hekim payı yazmaz" der. `OrtoPanel.jsx:81-85` ise devir dahil yüzde gösterir.
- Doğrulandı: 30.000 ₺ devir ile `odenen=30000`, `hekimOdenen=18000` (%60).
- `scripts/orto-test.mjs:53-54` bu davranışı beklenen sonuç olarak sabitlemiş (`odenen=40000`, `hekimOdenen=24000`).
- **Düzeltme:** `hekimOdenen`'i yalnızca `ortoTur === 'orto'` ödemelerinden hesapla; `odenen` (borç) devir dahil kalsın. Testi güncelle (beklenen `hekimOdenen` 6.000).

### P2-1. Aralıktan hesaplanan "otomatik" sonraki kontrol elle girilmiş gibi saklanıyor
- `OrtoSeansModal.jsx:80-81`, `api.js:8196-8200`: Essix ölçüsü (2 hafta) veya pekiştirme aralığı kart aralığından farklıysa tarih `sonraki_kontrol` olarak yazılır.
- `hesaplaOrtoDurum` bunu `elleSonraki` sayar; panelde yanlış etiket: "Elle belirlendi" (`OrtoPanel.jsx:74`). Kart aralığı sonradan değişirse bir sonraki kontrole kadar etkisiz kalır.
- **Düzeltme:** Etiketi "Özel tarih" yap veya işlem türüne göre "sonraki aralık" tablosunu `orto.js`'te tanımlayıp tarihi hesapla, saklama.

### P2-2. Randevusu olan her hasta "randevulu" sayılıyor; gecikmiş kontrol gizlenebiliyor
- `orto.js:212-218`: gelecekteki herhangi bir `Planlandı` randevusu `takip = 'randevulu'` yapar. `api.js:7992` filtresi ortodontist hekimin **her** randevusunu orto sayar (`ortoHekimleri.has(a.doktorId)`).
- Doğrulandı: sonraki kontrolü 79 gün geçmiş hasta, 3 ay sonraki tek randevuyla `randevulu` görünür ve "Randevu Bekleyen"den düşer.
- **Düzeltme:** `randevulu` yalnızca randevu kontrol penceresine düşerse (`randevu.tarih <= sonrakiKontrol + tolerans`) ve işlem kontrol sayılırsa geçerli olsun; aksi halde `gecmis` kalsın, rozet "Randevu var (kontrol dışı)" desin. `ortoRandevuIslemGrubu` (`orto.js:97`) bunun için kullanılabilir.

### P2-3. Pekiştirmedeki hasta için "kaçıncı ay" ve gecikme tedavi başlangıcına göre hesaplanıyor
- `orto.js:242,258`: `takipte` pekiştirmeyi kapsar. Doğrulandı: 2024-01-10'da başlamış, `pekistirme` aşamasında, kayıtsız hasta `kacinciAy = 36`.
- `orto.js:201`: kayıt yoksa `sonKontrol = baslangic`. Doğrulandı: aynı hasta için son kontrol 2024-01-10, sonraki 2024-04-10, `takip = gecmis`. Pekiştirmeye elle alınan eski hastalar listeyi "gecikmiş" ile doldurur.
- Şemada pekiştirme başlangıç tarihi yok.
- **Düzeltme:** `pekistirme_baslangic` alanı ekle (aşama `pekistirme` olunca bugünü yaz). `sonKontrol` yedeği ve "kaçıncı ay" pekiştirmede bu tarihten hesaplansın.

### P2-4. Seans sayımı yok; "ay" takvimden türetiliyor
- `orto.js:258` `kacinciAy` geçen süreyi gösterir. Kontrol sayısı `kontroller` dizisinde zaten çıkıyor (`orto.js:200`) ama dışarı verilmiyor.
- **Düzeltme:** Çıktıya `kontrolSayisi`, `ilkKontrol` ekle; panel ve Excel'de göster. `getOrtoData` yalnızca `Planlandı` randevu çeker (`api.js:7980`); `Gelmedi` sayısı için kapsam genişletilebilir.

### P2-5. Yeni kartta kısmi başarısızlıkta yeniden deneme kilitleniyor / devir tutarı kayboluyor
- `api.js:8094-8127`: kart eklenir, sonra ücret / devir yazılır. Ücret hata verirse kart oluşmuştur.
- `OrtoKartModal.jsx:111-115` modalı açık tutar; liste yenilenince `zatenKartli` (`:73-76`) true olur ve yeniden kayıt "zaten kart var" ile engellenir. Düzenlemede "Bugüne Kadar Ödenen" alanı yok (`:259`, yalnızca `isNew`); devir tutarı elle ödeme kartından girilmeli.
- **Düzeltme:** Kısmi hatada modalı yeni kartın `id`'siyle düzenleme moduna geçir veya kapatıp "ödeme kartından kontrol edin" göster. Ücret + devir yazımını tek RPC / transaction'a al.

### P2-6. Seans ödemesinde anlaşma / fazla ödeme kontrolü yok
- `OrtoSeansModal.jsx:213-217`: anlaşılan ücret yoksa yalnızca ipucu gösterilir; ödeme yine kaydedilir (`api.js:8223-8233`). `kalan` negatife düşer, `hekimToplam` 0 kalır.
- Kalandan büyük ödeme engellenmez, uyarı yok.
- **Düzeltme:** Anlaşma yokken ödeme girilirse onay iste; ödeme `kalan`'dan büyükse uyar.

### P2-7. Ödeme tarihi seans tarihine bağlı; "bugün alınan / hekim payı" geç girişte kaçıyor
- `api.js:8226-8228` ödeme tarihi = seans tarihi. `orto.js:230-234` `bugunOdenen` yalnızca `p.tarih === todayIso` sayar; `OrtoTab.jsx:162-171` bunu gün sonu hekim payı olarak gösterir.
- Dünkü seans bugün işlenip para bugün alınırsa ödeme dün tarihli yazılır, gün sonu özetinde görünmez.
- **Düzeltme:** Seansta ayrı "Ödeme tarihi" alanı (varsayılan bugün).

### P3. Küçük tutarsızlıklar
- `OrtoSeansModal.jsx:186` `min={f.tarih}`; `api.js:8154` `sonrakiKontrol <= tarih` hata verir. `min` bir gün sonrası olmalı.
- `supabase_orto.sql:34` `prim_yuzde default 60`, `orto.js:6` `ORTO_VARSAYILAN_PRIM = 55`.
- `supabase_orto.sql:28-30` tarih alanları `text`; ISO biçim `check` kısıtı yok.
- `OrtoKartModal.jsx:249-251` elle "Sonraki Kontrol"da geçmiş tarih / son kontrolden önceki tarih doğrulanmıyor (`api.js:8037` yalnızca biçim bakar).
- `api.js:8055-8056` `setOrtoAnlasilanUcret` tüm kliniğin orto ödemelerini çekip adla süzer; `.eq('hasta', …)` ile daralt.
- Eşleştirme hasta **adıyla** (`orto.js:278-289`), kart `hasta_id` ile bağlı; yeniden adlandırma veya aynı ad kaydırır.
- `supabase_orto.sql:96-106` `orto_gorunum` her role `telefon` ve `not_text` verir; doktor rolü için bilinçliyse not düşülmeli.
- `OrtoPanel.jsx:53` `sokumVar` uyarısı yalnızca hasta kartında, ana sayfa kartında (`OrtoTakipKarti.jsx`) yok.

---

## B. Son commit (`2dbc5b8`) değerlendirmesi

| Konu | Durum | Dosya:satır |
|---|---|---|
| `pekistirme_ust/alt` kısıtları | Doğru, idempotent. Eski `pekistirme` kartlarına geri doldurma yok. | `supabase_orto.sql:42-63` |
| Çene başına tek seçim | Aynı çenede **sabit tel + Essix birlikte** temsil edilemez; klinikte yaygın. | `orto.js:28-33` |
| Plak Bekleyen filtresi | `bitti` / `birakti` kartlarda kalan `essix_olcu` de sayılır (doğrulandı); ölçü tarihi yok, "kaç gündür bekliyor" bilinmez; ana sayfa kartında yok. | `orto.js:144,267`, `OrtoTab.jsx:29`, `OrtoTakipKarti.jsx:14-18` |
| `tel_plan` | Hiçbir işlemden otomatik üretilmiyor. | `orto.js:61-65` |
| `Pekiştirme Apareyi (Retainer)` | Çene durumunu güncellemiyor, haritada yok. | `orto.js:61-65` |
| Essix ölçü sonrası 2 hafta | Sabit; lab / teslim tarihi ayrı izlenmiyor. | `OrtoSeansModal.jsx:76` |
| `bitti` hastada Essix | `takipte` yalnızca `aktif`/`pekistirme`; takip tarihi üretilmez. | `orto.js:198,206-208` |
| Test kapsamı | `scripts/orto-test.mjs` commit'e dokunmamış. Çene özeti, `plakBekliyor`, çene yaması, aralık seçimi test edilmiyor. | `scripts/orto-test.mjs` |
| `isProtezStage` istisnası | Çalışır ama `startsWith('Pekiştirme Plağı (Essix)')` metnine bağlı; ad değişirse lab sorusu geri gelir. | `procedureCatalog.js` (`isProtezStage`) |

---

## C. Eksik iş akışı adımları

1. **Tel / ark takibi yok.** Tel çapı / türü yalnızca serbest `not` (`OrtoSeansModal.jsx:229`). Öneri: seansta isteğe bağlı üst / alt tel alanı ve kartta "son tel".
2. **Plak (aligner) takibi sığ.** Toplam / verilen set, ataşman, IPR, refinement yok. Öneri: `plak_toplam`, `plak_verilen`; seansta "kaçıncı set".
3. **Kontrol aralığı yalnızca kart düzeyinde.** Tel türü / tedavi evresine göre değişmiyor.
4. **Gelmedi / iptal takibi yok.** Ardışık gelmeyen hasta için `birakti` önerisi veya uyarı yok (`api.js:7980`).
5. **Retansiyon dönemi tanımsız.** Pekiştirme 3 ayda bir sonsuza kadar sürer; kademe (3-6-12 ay, sonra yıllık) ve bitiş yok. `ORTO_ARALIKLAR`'da `6a`/`12a` var, kullanılmıyor (`orto.js:146-149`).
6. **Pekiştirme cihazı yaşam döngüsü yok.** Essix yenileme, kırık / kayıp plak, sabit tel kopması için çeneye bağlı durum veya hatırlatma yok.
7. **Hasta hatırlatma yalnızca elle WhatsApp.** Buton yalnızca `takipte && !randevu` (`OrtoShared.jsx:120-137`); `bitti` hastada plak teslim hatırlatması yok. Tek şablon (`orto.js:338-349`): plak hazır, randevu hatırlatma, söküm sonrası bakım, pekiştirme uyumu şablonları yok. Otomatik / toplu gönderim yok.
8. **Ana sayfa takip kartı yeni durumları görmüyor.** Plak bekleyen, `sokumVar`, uzun süredir gelmeyen pekiştirme hastası listelenmiyor (`OrtoTakipKarti.jsx:14-18`).
9. **Aşama geçmişi yok.** Aktife başlama, söküm, pekiştirme, bitiş tarihlenmiyor; tedavi süresi raporlanamaz. Öneri: `bitis_tarihi`, `pekistirme_baslangic`, ideal olarak `orto_asama_gecmisi`.
10. **Hasta başına tek kart** (`hasta_id unique`, `supabase_orto.sql:17`). Relaps / refinement / ikinci plak serisi için yeni dönem açılamaz.
11. **Kayıt (fotoğraf, sefalometrik / panoramik) hatırlatması yok.**
12. **Taksit takvimi yok.** Yalnızca anlaşılan / ödenen; vade yok. `sonOdeme` "yeni ödeme yok" metni üretir (`OrtoTab.jsx:380`).
13. **Söküm sonrası kontrol listesi yok.** Söküm işlenince pekiştirme planı (`tel_plan`, Essix ölçü randevusu) adımı zorlanmıyor; bu yüzden `sokumVar` uyarısı gerekti.

---

## D. Öncelikli iyileştirme önerileri

**Acil (veri doğruluğu):**
1. Pekiştirme işlemlerinde çene seçimini zorunlu yap, varsayılanı tedavi çenesinden alma (P1-1).
2. `hekimOdenen`'den `orto_devir` çıkar, testi düzelt (P1-5).
3. Pekiştirme yamasına tarih koruması ekle (P1-2).
4. Tek çene sökümünde aşamayı otomatik `pekistirme` yapma (P1-4).

**Kısa vade:**
5. Çene bazlı pekiştirme durumunu işlem kayıtlarından türet; Hızlı Kayıt ve randevu akışıyla tutarlı olsun (P1-3).
6. `randevulu` tanımını daralt (P2-2).
7. `pekistirme_baslangic` ve pekiştirmede doğru ay / gecikme (P2-3).
8. Ana sayfa takip kartına Plak Bekleyen ve `sokumVar` ekle; ölçü tarihi + bekleme günü göster.
9. `scripts/orto-test.mjs`'e `2dbc5b8` kapsamı: çene özeti, `plakBekliyor`, `bitti` + Essix, geriye dönük seans, devir hekim payı, uzak randevu.

**Orta vade:**
10. Aynı çenede birden fazla pekiştirme cihazı (alt tablo).
11. Aşama geçmişi / bitiş tarihi, birden fazla tedavi dönemi.
12. Retansiyon kademeleri ve otomatik bitiş önerisi.
13. Gelmedi / iptal takibi, hatırlatma şablonları.
14. Seans sayımı, tel / plak set takibi, taksit takvimi.
15. DB sertleştirme: tarih `check` kısıtları, `prim_yuzde` varsayılan tutarlılığı, `hasta_id` ile eşleştirme.
