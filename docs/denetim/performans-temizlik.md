# Performans ve Kod Sağlığı Raporu

Kapsam: `src/` (112 dosya). Yöntem: statik tarama (satır/export/import sayımı), `npm run build` ölçümü. Uygulama kodu değiştirilmedi, canlı Supabase'e bağlanılmadı. Satır numaraları rapor tarihindeki duruma aittir.

> Not: Kazanç değerlerinin "ölçülen" olarak işaretlenmeyenleri **tahmindir**; uygulamadan önce profil/ölçüm ile doğrulanmalıdır. Kullanılmayan export taraması yalnızca `src/` içindeki kelime eşleşmesine dayanır; dinamik erişim (`api[x]`) veya `src/` dışı kullanım (script, test) olasılığı için silmeden önce `grep` ile teyit edin.

## 1. Özet ve öncelik tablosu

| # | Öneri | Dosya:satır | Beklenen kazanç | Risk |
|---|-------|-------------|-----------------|------|
| 1 | Sekmeleri `React.lazy` + `Suspense` ile yükle (şu an hiç lazy yok) | `src/App.jsx:68-110` | Ana chunk 2.521 kB'tan büyük ölçüde küçülür (tahmini %40-60); ilk açılış hızlanır | Düşük |
| 2 | `xlsx` paketini kaldır, TİTCK içe aktarmayı `exceljs` ile yap (veya dinamik import) | `src/lib/titckCatalog.js:1,760-769` | Ana chunk'tan yaklaşık 400-500 kB (min) düşer; bağımlılık azalır | Orta |
| 3 | `getPatientsOverview` ve benzeri tam-tablo `select('*')` çağrılarını sütunla sınırla | `src/lib/api.js:1194-1215`, `527`, `1095`, `1202`, `1697` | Ağ/bellek yükü ve açılış süresi azalır (hastalar+ödemeler tüm tablo) | Orta |
| 4 | Hasta listesini ve kayıt listesini sanallaştır / sayfala | `src/components/PatientsTab.jsx:1670`, `1249`, `1271` | Binlerce hasta satırında DOM ve render maliyeti belirgin düşer | Orta |
| 5 | `api.js` (9.135 satır) etki alanına göre böl | `src/lib/api.js` | Bakım, tree-shaking, daha küçük değişiklik yüzeyi | Orta |
| 6 | `titck-ilaclar.json` (1.111 kB) için sıkıştırma / sunucu tarafı arama | `src/lib/titckCatalog.js:611` | Reçete sekmesi ilk açılışında indirme boyutu düşer | Düşük |
| 7 | N+1 döngüleri toplu sorguya çevir | `src/lib/api.js:3056`, `3141`, `6618`, `8573`, `1160` | Çok kalemli işlemlerde istek sayısı N'den 1-2'ye iner | Orta-Yüksek |
| 8 | Ölü kodu temizle (~20 gerçekten kullanılmayan export) | Bölüm 3 | Küçük bundle ve okunabilirlik kazancı | Düşük |
| 9 | Tekrarlanan Türkçe normalizasyon/tarih yardımcılarını tek yerde topla | Bölüm 4 | Tutarlılık, hata azalması | Düşük |
| 10 | `App.jsx` durumunu (66 `useState`) context/hook'lara ayır | `src/App.jsx` | Gereksiz üst-seviye render azalır | Yüksek |

## 2. Büyük dosyalar ve bölme planı

En büyük dosyalar (satır): `lib/api.js` 9.135, `App.jsx` 2.395, `lib/utils.js` 1.902, `PatientsTab.jsx` 1.847, `LabTab.jsx` 1.755, `CerrahiModals.jsx` 1.416, `QuickAddTab.jsx` 1.406, `ProtezVakalariPanel.jsx` 1.296, `Odontogram.jsx` 1.287, `WhatsAppRemindersModal.jsx` 1.244.

### 2.1 `src/lib/api.js` (9.135 satır, ~168 export, 149 adet `select('*')`)

Dosyada zaten bölüm yorumları var; bunlar doğal bölme sınırlarıdır. Önerilen yapı (`src/lib/api/` altında, `api.js` geçici olarak `export * from './api/index'` yapar, böylece importlar kırılmaz):

| Yeni modül | Mevcut aralık (yaklaşık) |
|-----------|--------------------------|
| `core.js` (`fetchAllRows`, `escapeLikePattern`, `kayitOkumaTablosu`, ortak yardımcılar) | `api.js:~190-215` ve üst kısım |
| `doktorlar.js`, `tarife.js` | `459-1100` |
| `hastalar.js` | `1089-1830` |
| `kayitlar.js` (kayıt ekleme/düzenleme, kanal/protez ön adımları, plan senkronu) | `2284-3768` |
| `degisiklikTalepleri.js`, `doktorHesaplari.js` | `3768-3966` |
| `odemeler.js` | `3966-4157` |
| `tedaviPlanlari.js` | `4157-4543` |
| `filmler.js` | `4543-5187` |
| `randevu.js` | `5187-5890` |
| `notlar.js` | `5890-` |
| `lab.js` | `~5960-7100` |
| `recete.js` / `ilaclar.js` | `~7100-7450` |
| `saglik.js`, `konsultasyon.js` | `7429-7760` |
| `orto.js`, `cerrahi.js` | `7960-8600` |
| `yedek.js` (yedek/geri yükleme) | `~8990-9135` |

Kazanç: bakım kolaylığı, daha küçük diff/merge çatışması, kullanılmayan kodun tespiti. Bundle'a doğrudan etkisi sınırlıdır (Rollup zaten tree-shake eder). Risk: orta (modüller arası döngüsel bağımlılık; önce `core.js` çıkarılmalı, sonra bölüm bölüm taşınmalı).

### 2.2 `src/App.jsx` (2.395 satır)

- Sorun: 66 `useState`, 19 `useEffect`, 31 `useCallback`; tüm sekme bileşenleri statik import (`App.jsx:68-110`); `useMemo` yok.
- Plan: (a) sekme içeriklerini `React.lazy` ile ayır (Bölüm 5); (b) oturum/rol/güncelleme mantığını `useSession`, `useAppUpdate`, `useToasts` hook'larına taşı; (c) modal durumlarını (Randevu, Lab, Orto, Cerrahi, Teslim formları) ilgili modül içine al veya tek bir `ModalHost` bileşeninde topla; (d) veri yükleme fonksiyonlarını (`loadPatientsOverview` `App.jsx:694`, `loadTodayDashboard`) `useClinicData` hook'una al.
- Kazanç: üst-seviye state değişikliğinde tüm uygulamanın yeniden render olması azalır; dosya ~800-1.000 satıra iner. Risk: yüksek (çok sayıda birbirine bağlı state ve callback; adım adım, her adımda elle test edilmeli).

### 2.3 `src/components/PatientsTab.jsx` (1.847 satır)

- Mevcut yapı: ana bileşende ~40 `useState` (`267-352`), liste (`1670`), hasta detayı, kayıt listesi (`1249-1280`), Excel dışa aktarma modalı (`~1440-1480`), geçmiş/doktor değişikliği, anamnez, sağlık modalı.
- Plan: `PatientListPanel.jsx` (arama, filtre, sıralama, liste), `PatientDetailPanel.jsx` (başlık, odontogram, kayıtlar, filmler, yaklaşan randevular), `PatientExcelExportModal.jsx` (`~1440-1480`), `usePatientFilters.js` (arama/sıralama/filtre durumu ve `sortedPatients` `377`), `PatientModals.jsx` (anamnez, profil, sağlık, toplu işlem modalları).
- Kazanç: liste filtreleme sırasında detay panelinin render olmaması; test edilebilirlik. Risk: orta.

### 2.4 Diğer
- `lib/utils.js` (1.902 satır): tarih/saat, tarife/fiyat (`332-440`), diş/FDI (`1001`), plan sınıflandırma (`1840`) olarak 3-4 dosyaya bölünebilir. Risk: düşük (saf fonksiyonlar).
- `LabTab.jsx`, `CerrahiModals.jsx`, `QuickAddTab.jsx`: >1.400 satır; modal/alt panel bazında bölünmeli. Risk: orta.

## 3. Ölü kod

Önce **hiçbir yerde kullanılmayan** (kendi dosyasında bile) export'lar. Silmeden önce repo genelinde `grep` ile teyit edin. Hepsi için kazanç küçük (okunabilirlik, küçük bundle), risk düşük.

| Sembol | Dosya:satır |
|--------|-------------|
| `seedMissingDefaultTarife` | `src/lib/api.js:801` |
| `addPatient` | `src/lib/api.js:1791` |
| `getFilmSignedUrlsMap` | `src/lib/api.js:4547` |
| `assignTimeToRecordAndSchedule` | `src/lib/api.js:5864` |
| `IMPLANT_OLCULERI` | `src/lib/constants.js:82` |
| `LAB_DIGEST_TUR_GUNLUK`, `LAB_DIGEST_EMPTY_MESSAGE`, `labDigestTimeToMinutes` | `src/lib/labWhatsAppUtils.js:76,78,373` |
| `KANAL_USTU_DOLGU_ISLEM`, `getCategoryMeta`, `TOOTH_PRIM_VARIANT_ROWS` | `src/lib/procedureCatalog.js:6,782,1203` |
| `ILAC_KATEGORILERI` | `src/lib/receteData.js:25` |
| `getCurrentRole`, `getOwnDoctorId` | `src/lib/role.js:37,45` |
| `canonicalizeSubstanceToken` | `src/lib/titckCatalog.js:210` |
| `addPrimsizTag`, `getProtezStages`, `isSlotOffHours` | `src/lib/utils.js:942,956,1988` |
| `isWithinSendWindow`, `computeReminderWindow` | `src/lib/whatsappReminderUtils.js:281,291` |
| `toAlerjikIlac` | `src/components/SaglikUyari.jsx:194` |

İkinci grup: yalnızca kendi dosyasında kullanılan ama gereksiz yere `export` edilenler (silinmez, `export` kaldırılır; Rollup zaten atar, amaç API yüzeyini küçültmek): `triggerExcelBackupDownload` (`BackupModal.jsx:29`), `AnatomicalToothSvg`, `OdontogramLegend` (`Odontogram.jsx:380,697`), `VakaCard` (`ProtezVakalariPanel.jsx:456`), `ensurePatientExists`, `readUniquePatients`, `updatePatientTeklifTakip`, `ensureKanalOnAdimlari`, `ensureProtezOnAdimlari`, `mapPendingFilmRow` (`api.js:377,1089,1172,1803,2770,2911`), `findTariffItem`, `parseSortTime`, `minutesToTime` (`utils.js`), `updater.js` içindeki yardımcılar (`compareSemver`, `evaluateAndroidUpdate` vb.), `labFlows.LAB_TYPES`, `orto.js` (`hesaplaOrtoDurum`, `ortoTurLabel` vb.), `patientNameMatcher.js` (`scorePatientCandidate`, `parseWhatsAppFilmCaption` vb.). Risk: düşük; kazanç: yalnızca netlik.

Kullanılmayan dosya/bileşen: statik taramada hiçbir `src/` dosyası "hiç import edilmiyor" çıkmadı (yalnızca giriş noktası `main.jsx`). Bileşen düzeyinde JSX kullanım doğrulaması ayrıca yapılmadı.

Başka: `package.json` içindeki `jszip` ve `qrcode` kullanım yerleri bu çalışmada ayrıca doğrulanmadı; `depcheck` ile kontrol edilmesi önerilir.

## 4. Tekrarlanan mantık

| Tekrar | Yerler | Öneri | Kazanç / Risk |
|--------|--------|-------|----------------|
| Türkçe küçük harf + trim (`toLocaleLowerCase('tr-TR')`) ~290 kullanım; aynı işi yapan yerel yardımcılar | `api.js:2287` (`trKucuk`), `cerrahi.js:43`, `orto.js:122`, `protezVakalari.js:44` (`trLower`), `labFlows.js:603`, `api.js:6618` civarı (yerel `lower`), `titckCatalog.js:90` (`foldTr`), `patientNameMatcher.js:83` (`normalizeTurkishForMatch`) | `lib/text.js` içinde tek `trLower`/`normName`; hasta adı eşleştirmesini tek fonksiyona indir | Tutarlılık, hata riski azalır / düşük |
| `const todayIso = toIsoDateLocal(new Date())` | `api.js:1371,1845,1932,3049,3140,5989,7968,8279,9755`, `PatientsTab.jsx:442,569`, `ScheduleTab.jsx:161`, `NotesTab.jsx:52` ve diğerleri | `todayIsoLocal()` yardımcısı | Küçük / düşük |
| Parçalı (chunk) `.in()` sorgusu döngüsü (100/200 elemanlı) | `api.js:4980`, `6030`, `6919`, `9428`, `9875`, `storageAdapter.js:54` | `chunkedIn(table, column, ids, select)` ortak yardımcı | Kod azalır / düşük |
| `fetchAllRows(() => supabase.from('X').select('*').ilike('hasta', escapeLikePattern(target)).order('id'))` hasta bazlı okuma deseni | `api.js:1456-1460`, `1590-1594`, `2252`, `5992-6005`, `6939`, `7330`, `7429` | `fetchByPatient(table, name, select)` | Küçük/düşük |
| Excel dışa aktarma akışı (sheet/rows + dosya adı) | `PatientsTab.jsx:1469`, `LabTab.jsx:673`, `CerrahiTab.jsx:148`, `OrtoTab.jsx:148`, `DoctorsTab.jsx:463` | Zaten `excelExport.js` kullanıyor; satır/başlık haritalama ortaklaştırılabilir | Küçük/düşük |
| `OrtoTab` ve `CerrahiTab` neredeyse aynı yapı (`items`, `randevulular`, `cari`, `sayilar`, `islemGruplari`, `liste`) | `OrtoTab.jsx:61-148` / `CerrahiTab.jsx:62-148` | Ortak `TakipTabShell` + `useTakipListe` | Yaklaşık 200+ satır azalır / orta |
| Blob indirme (`URL.createObjectURL`) | `BackupModal.jsx`, `WhatsAppZipImportModal.jsx`, `excelExport.js` | `downloadBlob()` | Küçük/düşük |
| Para biçimi (`toLocaleString('tr-TR'...)`, 11 yer; `TariffTab.jsx:24` yerel `fmtTL`) | `utils.js:28` `formatTL` zaten var | Yerel kopyaları `formatTL` ile değiştir | Küçük/düşük |
| Gün bazlı `randevular` okuma/eşleştirme mantığı farklı yerlerde tekrar (`api.js:2338`, `2380`, `6618`) | | Tek yardımcı | Küçük/orta |

## 5. Bundle ölçümü (`npm run build`, Vite 6.4.6, 1.804 modül, 5,6 sn)

| Çıktı | Boyut | gzip |
|-------|-------|------|
| `assets/index-*.js` (ana) | **2.521,19 kB** | 711,30 kB |
| `assets/exceljs.min-*.js` | 939,98 kB | 271,21 kB |
| `assets/index-*.css` | 143,66 kB | 25,11 kB |
| diğer küçük chunk'lar (`dist-js`, `core`) | ~3 kB | ~1,5 kB |

Vite 500 kB uyarısı veriyor. `public/data/titck-ilaclar.json` ayrıca 1.111 kB (çalışma anında `fetch`, `titckCatalog.js:611`).

Gözlem: `exceljs` zaten dinamik import (`src/lib/excelExport.js:107`) ve ayrı chunk. Ancak **uygulamanın tüm kodu tek chunk'ta**: `App.jsx` tüm sekmeleri statik import ediyor ve `React.lazy` / dinamik `import()` hiç kullanılmıyor (yalnızca `excelExport.js:107` ve `updater.js:128,176`).

### 5.1 `xlsx` ve `exceljs` ikisi birden gerekli mi? — Hayır

- `exceljs`: tüm **dışa aktarma** (`excelExport.js` → Hastalar, Lab, Cerrahi, Orto, Doktor raporu, yedek).
- `xlsx`: yalnızca `src/lib/titckCatalog.js:1` (`import * as XLSX`), kullanım `titckCatalog.js:762,769` (`importTitckExcelFile`, kullanıcı TİTCK SKRS .xlsx dosyası yükleyince okuma). Bu modül `ReceteTab`, `SaglikUyari`, `TitckEtkenArama`, `TitckIlacArama` ve `lib/saglikUyari.js` tarafından **statik** import edildiği için `xlsx` (kaynak `.mjs` ~985 kB) ana chunk'a girer; yalnızca nadir bir yönetici işlemi için.
- Öneri A (önerilen): `importTitckExcelFile` içinde `exceljs` ile oku (`workbook.xlsx.load(buf)`), `xlsx` bağımlılığını `package.json`'dan kaldır. Ek olarak `xlsx` bir npm paketi değil `cdn.sheetjs.com` tarball'ı: kurulum/CI tedarik zinciri riski de ortadan kalkar. Kazanç: ana chunk'tan yaklaşık 400-500 kB (min, tahmini) + bağımlılık sadeleşmesi. Risk: orta (başlık/satır okuma davranışı `header:1` ile birebir korunmalı; gerçek bir SKRS dosyasıyla test edilmeli).
- Öneri B (hızlı, düşük risk): `import * as XLSX from 'xlsx'` satırını `importTitckExcelFile` içinde `const XLSX = await import('xlsx')` yap. Ana chunk küçülür, davranış aynı kalır. Kazanç aynı büyüklükte; risk düşük.

### 5.2 Lazy load fırsatları

| Fırsat | Dosya:satır | Kazanç | Risk |
|--------|-------------|--------|------|
| Sekme bileşenlerini (`LabTab`, `ReceteTab`, `DoctorsTab`, `ReportTab`, `TariffTab`, `OrtoTab`, `CerrahiTab`, `FilmsTab`, `NotesTab`, `ScheduleTab`, `QuickAddTab`) `React.lazy` ile yükle; `Suspense` fallback `LoadingOverlay` | `App.jsx:70-96` | Ana chunk'ın büyük kısmı ertelenir; ilk açılışta sadece giriş + "Bugün" sekmesi | Düşük |
| Modalları (`WhatsAppRemindersModal` 1.244 satır, `WhatsAppZipImportModal`, `BackupModal`, `ChangeRequestsModal`, `CerrahiModals` 1.416, `EditRecordModal` 1.168, `AnamnezModal`, `TreatmentPlanBrushModal`) açıldığında yükle | `App.jsx:69,70,74,77,108-110` | Ağır, nadir kullanılan kod ertelenir | Düşük |
| `Odontogram` / `ProtezVakalariPanel` yalnızca hasta detayında | `PatientsTab.jsx` importları | Orta ölçekli kazanç | Düşük |
| `titck-ilaclar.json` (1.111 kB) gzip/brotli ile sun; ya da yalnızca Reçete sekmesi `titck` alt sekmesi açılınca yüklendiği için zaten ertelenmiş — mevcut davranış doğru; ek olarak `SaglikUyari.jsx`/`TitckEtkenArama` `loadTitckCatalog()` çağrılarının aynı önbelleği paylaştığını doğrula | `titckCatalog.js:600-620` | Tekrarlı indirme olmamasını güvence altına alır | Düşük |
| `manualChunks`: `react`, `@supabase/supabase-js`, `lucide-react` vendor chunk | `vite.config.*` | Tarayıcı önbelleği; sürüm güncellemelerinde yeniden indirme azalır | Düşük |
| `lucide-react` ikonlarını adlandırılmış import ile kullan (zaten öyle) | — | Ek iş gerekmez | — |

Beklenen toplam: sekme + modal lazy yüklemeyle ilk açılış JS'i tahminen 2,5 MB → ~1-1,3 MB bandına inebilir (ölçüm ile doğrulayın: `npx vite-bundle-visualizer`).

## 6. Render ve liste performansı

- Projede **`React.memo` yok**, **liste sanallaştırma yok** (`react-window` vb. yok). `useMemo` yaygın (~60+ kullanım) ancak `App.jsx` içinde 0 `useMemo`.
- `PatientsTab.jsx:1670` — `sortedPatients.map(...)` tüm hastaları DOM'a basıyor; satırlar `onClick` için her render'da yeni closure. Hasta sayısı binlere çıktığında filtre/yazma sırasında kasma beklenir. Öneri: `@tanstack/react-virtual` veya basit "daha fazla göster" sayfalama (örn. 100'lük adımlar) + satırı `React.memo` ile ayrı bileşen yap. Kazanç: yüksek (büyük listede); risk: orta (satır yüksekliği değişkense sanallaştırma karmaşıklaşır; sayfalama daha güvenli).
- `PatientsTab.jsx:1249,1271` — `filteredRecs.map(...)` `RecordItemCard` ile tüm kayıtları basar; bir hastanın yüzlerce kaydı olabilir. Öneri: `RecordItemCard`'ı `React.memo` ile sar, `doctors` referansının sabit kaldığından emin ol, uzun listede sayfalama. Kazanç: orta; risk: düşük.
- `PatientsTab.jsx:1201`, `1629`, `1636` — toplu seçimde her seferinde yeni `Set`/`Map` üretiliyor (O(n)); onay kutusu tıklamalarında tüm satırlar yeniden çiziliyor (`bulkSelected.has` ile). Memo'lu satır bileşeni ve `selected` bool prop'u ile çözülür. Kazanç: orta; risk: düşük.
- `App.jsx` — 66 `useState` aynı bileşende; herhangi biri değiştiğinde (ör. toast, modal) tüm sekme ağacı yeniden render olur (alt bileşenler memo'suz). Kısa vadeli çözüm: sekme bileşenlerini `React.memo` ile sar ve callback'lerin `useCallback` ile kararlı olduğunu doğrula (31 `useCallback` var); uzun vadeli çözüm Bölüm 2.2. Kazanç: orta-yüksek; risk: orta (bağımlılık dizilerinde eski kapanım hatası riski).
- Diğer listeler: `FilmsTab` (`FilmsTab.jsx:89-125`, `visibleFilms` zaten kırpıyor, iyi), `LabTab`, `ScheduleTab`, `NotesTab` aynı memo'suz satır deseniyle; sanallaştırma gerekli görünmüyor, önce satır `memo` yeterli.
- `PatientsTab.jsx:359-377` `useMemo`'lar `patientsOverview` referansı değiştikçe yeniden hesaplanır; `loadPatientsOverview({silent:true})` her sekme geçişinde çağrılıyor (`App.jsx:710`) → tüm tablo yeniden çekiliyor ve listeler baştan hesaplanıyor.

## 7. Supabase sorguları

### 7.1 `select('*')`
- `src/lib/api.js` içinde **149** `.select('*')`. Bunların birçoğu tek satır `insert(...).select('*').single()` veya tek kayıt `eq('id')` (zararsız). Asıl maliyetli olanlar **tam tablo/aralık** okumalarıdır:
  - `api.js:527`, `1095`, `1202`, `1697`: `hastalar` tüm tablo, `select('*')`.
  - `api.js:1210`: `odemeler` tüm tablo, `select('*')` (`getPatientsOverview` içinde, `1194-1215`). Overview yalnızca birkaç sütun kullanıyor olmalı; kayıtlar için zaten dar sütun listesi kullanılmış (`1200-1207` civarı) — aynı disiplin `hastalar` ve `odemeler` için de uygulanmalı.
  - `api.js:2099-2102`, `5200-5201`: ay/aralık için `kayitlar` + `odemeler` `select('*')`.
  - `api.js:5973`, `6899`, `6908`: `lab_isleri` tamamı.
  - `api.js:7971-7982`, `8056`, `8286-8295`: `orto_gorunum`, `odemeler (orto)`, `cerrahi_hastalar`, `implantlar`, `randevular` tamamı.
  - `api.js:1590,1594,1456-1460,2252,5992,6005,6939`: hasta bazlı ama `*`.
- Öneri: bu çağrılar için gerekli sütun listelerini belirle (`const HASTA_COLS = '...'`), önce en sık çağrılan `getPatientsOverview` ve ödeme/lab listeleri. `kayitlar.not_text` (meta içerir) büyük olabilir; gerekmeyen yerde çekme. Kazanç: ağ ve JSON ayrıştırma maliyeti düşer (tahmini %30-70 yük azalması, sütun genişliğine bağlı); ayrıca ağ çağrıları `fetchAllRows` (`api.js:199`) ile sayfalandığından yük toplamda büyük. Risk: orta (eksik sütun, `undefined` alan hatası olarak çıkar; her çağrıda tüketicinin okuduğu alanlar kontrol edilmeli).

### 7.2 Tüm tablo okuma ve tekrar
- `getPatientsOverview` (`api.js:1194`) 5 tabloyu tamamen çekiyor; `App.jsx:525` (yönetici ana sayfa), `App.jsx:586`, `694`, `710` (orto/cerrahi sekme geçişi), `843`, `973`, `999`, `1201`, `1390`, `2004` çağrıları nedeniyle aynı yük sık tekrarlanıyor. Öneri: (a) sonuç önbelleği + `staleTime` (örn. 30-60 sn), (b) yalnızca değişen kaydı yerel state'te güncelle, (c) uzun vadede ödeme takibi için sunucu tarafı özet (Postgres view/RPC). Kazanç: yüksek; risk: orta (bayat veri riski, açık yenileme eylemleriyle dengelenmeli).
- `App.jsx:525-527`: yönetici "Bugün" sekmesi açıldığında yalnızca ödeme takibi kartı için bütün hasta/ödeme verisi çekiliyor; hafif bir özet sorgusu yeterli. Kazanç: yüksek (ana sayfa açılışı); risk: orta.

### 7.3 N+1 ve döngü içi sorgular

| Yer | Sorun | Öneri | Kazanç / Risk |
|-----|-------|-------|----------------|
| `api.js:6618-6632` (satır başına `randevular` sorgusu + tek tek silme) | Her `rows` elemanı için ayrı `randevular` sorgusu ve ayrı `delete` | Tarihleri topla, tek `in('tarih', ...)` sorgusu; eşleşen id'leri tek `delete().in('id', ...)` | İstek sayısı N+1 → 2 / orta |
| `api.js:3056-3059` ve `3141-3147` (`addAnamnezRecords` ailesi) | Döngüde `kayitlar` tek tek `select('*').eq('id').single()` | `in('id', ids)` ile tek sorgu, sonra Map ile eşle | N → 1 / orta |
| `api.js:3262-3267` | Döngüde `update` | Toplu `upsert` ya da `Promise.all` (en azından paralel) | N → 1 / orta |
| `api.js:8573-8577` (`saveImplantOlculeri`) | Her `kayit_id` için `not_text` okuma + güncelleme | Tek `in('id')` okuma, toplu güncelleme | N → 1-2 / orta |
| `api.js:1139-1140`, `1160-1162` (`transferKayitsizToPatient`) | Kayıt ve ödemeler tek tek güncelleniyor (`updatePayment` içinde ek sorgular) | `update().in('id', ids)` | N → 1 / orta-yüksek (iş kuralları `updatePayment` içinde olabilir) |
| `api.js:4256-4261` (`resolvePlanMerges`) | Her taslak için hasta bazlı plan okuma | Hastaları tekilleştirip tek `in('hasta', names)` | N → 1 / orta |
| `api.js:2724-2727`, `4392-4394`, `5407-5410` | Döngüde `await` ile doğrulama/senkron (kanal üstü dolgu doğrulama) | Ortak veriyi döngü dışında bir kez çek | Orta / orta |
| `api.js:1585-1594` | Grup üyesi başına 3 paralel sorgu (`Promise.all` ile paralel, N+1 değil ama N×3) | `in('hasta', names)` ile 3 sorgu | Küçük / düşük-orta |
| `api.js:7167-7168` | Eski kategori düzeltmesi: satır satır `update` | Toplu, ya da tek seferlik göç | Küçük / düşük |
| `api.js:640-642`, `904-905`, `1025-1026` | Tarife/orto toplu güncellemelerinde döngüde `update` | `upsert` | Küçük / orta |

Olumlu: `fetchAllRows` sayfalama yapıyor (`api.js:199`), `.in()` sorguları parçalıyor (100/200), `getPatientsOverview` kayıtlar için sütun listesi kullanıyor.

## 8. Önerilen uygulama sırası

1. Düşük risk / yüksek kazanç: `React.lazy` sekme ve modallar (5.2), `xlsx` dinamik import veya kaldırma (5.1), `manualChunks`.
2. Ölü kod silme (Bölüm 3) ve ortak yardımcılara geçiş (Bölüm 4) — ayrı küçük PR'lar.
3. `getPatientsOverview` sütun daraltma + önbellek (7.1, 7.2); hasta listesinde sayfalama + `React.memo` satırlar (6).
4. N+1 düzeltmeleri (7.3) — her biri için test senaryosuyla.
5. `api.js`, `PatientsTab.jsx`, `App.jsx` bölme (Bölüm 2) — en son, en riskli.

## 9. Sınırlamalar
- Çalışma zamanı profili (React Profiler, ağ süresi) alınmadı; canlı veriye erişilmedi. Hasta/kayıt sayıları bilinmediği için sanallaştırma önceliği tahminidir.
- Kullanılmayan export taraması kelime eşleşmesine dayanır; yanlış pozitif ve negatif olabilir.
- Dosya içindeki bazı Türkçe karakterler, tarama sırasında konsolda bozuk görünmüş olabilir; kaynağın UTF-8 olduğu ayrıca doğrulanmadı.
