# İmplant Aylık Kontrolü ve Kontrol Filmleri Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Film gelince implant kontrolü kendiliğinden kapansın, filmler aydan aya karşılaştırılabilsin, ölçü / başlık girilince takip bırakılsın.

**Architecture:** Kontrol zinciri yeni bir saf modülde (`src/lib/implantKontrol.js`) film, kayıt ve ameliyat tarihlerinden hesaplanır; `cerrahi.js` bunu görevlere çevirir. Veritabanında yalnızca elle verilen film kararları tutulur (`implant_film_kararlari`). Görünüm `CerrahiPanel` içinde yeni bir bileşendir.

**Tech Stack:** React 19, Tailwind 4, Supabase, Vitest

**Spec:** docs/superpowers/specs/2026-12-31-implant-kontrol-filmleri-design.md

## Global Constraints
- Süre: greftsiz 3 ay (`3a`), greft / membran / sinüs lifting 6 ay (`6a`). Kontrol aralığı `1a`.
- Film kontrol gününe **7 gün** kala ya da sonra sayılır. Film ile "Kontrol Muayenesi" kaydı arasında 7 gün ya da daha az varsa tek kontroldür.
- Başlık süresi: takıldığı günden sonra **10 gün**.
- Kendiliğinden sayılan türler: Panoramik, Periapikal, CBCT. Konsültasyon Kağıdı hiç gösterilmez.
- Yalnızca yönetici yazar, doktor hesabı görür.
- Repo herkese açık: test, commit ve SQL dosyalarında hasta adı ya da tutar olmaz.
- Mevcut yorumlar silinmez; yalnızca geçersizleşenler güncellenir. Metinler Türkçe.

## Review Focus
- Aynı gün hem film hem "Kontrol Muayenesi" kaydı (en sık durum): tek kontrol, "film eksik" yok. → Task 1
- Ameliyattan önceki planlama panoramiği hiçbir kontrolü kapatmaz ve şeride girmez. → Task 1
- İyileşme sürerken ikinci ameliyat: önceki kontroller durur, sıradaki kontrol ikinci ameliyattan 1 ay sonradır. → Task 1
- Tarihi boş, bozuk ya da ileri tarihli film yok sayılır, liste yine açılır. → Task 1
- Hasta adı filmde farklı büyük / küçük harfle yazılmışsa film yine o hastanındır. → Task 3

---

### Task 1: Kontrol zinciri (saf modül)

**Files:**
- Create: `src/lib/implantKontrol.js`
- Modify: `src/lib/orto.js`, `src/lib/cerrahi.js` (`gunEkle` `orto.js`'e taşınır, `cerrahi.js` yeniden dışa aktarır; döngüsel import olmasın)
- Test: `src/lib/__tests__/implantKontrol.test.js`

**Interfaces:**
- Produces:
  - `KONTROL_ERKEN_GUN = 7`
  - `kontrolZinciri({ ameliyatlar, bitis, disler, filmler, kayitlar, elleTarih, elleBaz, todayIso })` → `{ kontroller, filmler, siradaki, sonKontrol, filmEksik }`
    - `ameliyatlar`: ISO tarihler; `disler`: sayı dizisi; `kayitlar`: "Kontrol Muayenesi" ISO tarihleri
    - girdi filmi: `{ id, filmTarihi, filmSaati, filmTuru, disNo, karar: '' | 'say' | 'sayma', ...}`
    - `kontroller`: `[{ no, tarih, gunSonra, filmEksik }]` (`gunSonra`: ilk ameliyattan geçen gün)
    - `filmler`: girdi filmi + `{ durum: 'ameliyat' | 'ara' | 'kontrol' | 'sureSonu', kontrolNo: number | null, gunSonra }`, tarih ve saat sırasıyla
    - `siradaki`: sıradaki kontrol günü; `bitis`'e eşit ya da sonraysa veya `todayIso >= bitis` ise `''`
    - `sonKontrol`: son kontrolün tarihi ya da `''`; `filmEksik`: boolean
  - `sabitlenecekKararlar(filmler, once = '')` → `[{ filmId, karar }]`: `durum` `kontrol` → `say`, `ara` → `sayma`; `karar`'ı olanlar ve `once` verilmişse `filmTarihi >= once` olanlar girmez

Zincir kuralı (imza ve testlerin belirlemediği kısım): ameliyat, film ve kayıtlar tarih sırasıyla tek geçişte işlenir. Ameliyat `baz`'ı kendi gününe çeker, kontrol sayılmaz. Beklenen gün `aralikEkle(baz, '1a')`'dır; `elleTarih` doluysa ve `baz <= elleBaz` ise `elleTarih`'tir. Film ya da kayıt kontrolü kapatınca `baz` onun tarihi olur. Kayıt gelince 7 gün içindeki sayılabilir ara film ona bağlanır; kayıtla kapanmış filmsiz kontrole 7 gün içinde gelen sayılabilir film de ona bağlanır, `baz` değişmez. `sayma` kararlı film hiçbirine bağlanmaz.

- [ ] **Step 1: Testleri yaz.** Ortak girdi: `ameliyatlar: ['2026-12-26'], bitis: '2027-03-26', disler: [36], todayIso: '2027-03-01'`.

| Test | Girdi | Beklenen |
|---|---|---|
| 8 gün önce kapatmaz | film 2027-01-18 | `ara`; `siradaki` 2027-01-26 |
| 7 gün önce kapatır | film 2027-01-19 | `kontrol`, no 1; `siradaki` 2027-02-19 |
| geç film | film 2027-02-10 | no 1; `siradaki` 2027-03-10 |
| süre sonunda ayrıca kontrol çıkmaz | film 2027-01-26 ve 2027-02-26 | `siradaki` `''` |
| ameliyat günü / öncesi | film 2026-12-26 ve 2026-12-20 | ilki `ameliyat`; ikincisi listede yok |
| süre sonrası | film 2027-03-26, today 2027-04-01 | `sureSonu`; `siradaki` `''` |
| aynı gün iki film | iki film 2027-01-26 | ikisi de `kontrol`, `kontroller.length` 1 |
| tür | Bitewing 2027-01-26; ayrıca `karar: 'say'` ile | `ara`; `say` ile `kontrol` |
| periapikal | disNo '11' / '36' / '', 2027-01-26 | `ara` / `kontrol` / `kontrol` |
| say / sayma | 2027-01-10 `say`; 2027-01-26 `sayma` | `kontrol`, `siradaki` 2027-02-10; `ara`, `siradaki` 2027-01-26 |
| filmsiz kayıt | kayıt 2027-01-26 | `filmEksik` true, `siradaki` 2027-02-26 |
| film sonradan | kayıt 2027-01-26 + film 2027-02-02 / 2027-02-03 | eksik değil, tek kontrol / eksik, film `ara` |
| film kayıttan önce | kayıt 2027-01-20 + film 2027-01-13 | film `kontrol`, tek kontrol, eksik değil |
| aynı gün film + kayıt | ikisi 2027-01-26 | tek kontrol, eksik değil |
| elle tarih | `elleTarih` 2027-02-10, `elleBaz` 2026-12-26 | film yokken `siradaki` 2027-02-10; film 2027-01-26 `ara`; film 2027-02-03 `kontrol` |
| ay sonu | ameliyat 2026-12-31, bitis 2027-03-31, film yok; film 2027-01-31 | `siradaki` 2027-01-31; sonra 2027-02-28 |
| ikinci ameliyat | ameliyatlar + 2027-02-01, bitis 2027-05-01, film 2027-01-26 | kontrol no 1 durur; `siradaki` 2027-03-01 |
| bozuk tarih | filmTarihi `''`, `'Belirsiz'`, 2027-05-05 | hata yok, `filmler` `[]` |
| sabitleme | 2027-01-10 `ara`, 2027-01-26 `kontrol`, ameliyat filmi | yalnızca `sayma` ve `say`; `once: '2027-01-19'` ile yalnızca ilki |

- [ ] **Step 2:** `npx vitest run src/lib/__tests__/implantKontrol.test.js` → FAIL (modül yok).
- [ ] **Step 3:** Modülü yaz, `gunEkle`'yi taşı.
- [ ] **Step 4:** `npx vitest run` → tümü PASS.
- [ ] **Step 5:** Commit: `feat(cerrahi): kontrol filmlerinden aylık kontrol zinciri`

### Task 2: Greftli süre 6 ay, form metinleri

**Files:**
- Modify: `src/lib/cerrahi.js` (`iyilesmeSuresi`, `erken` alanı), `src/lib/cerrahiTalimat.js`, `src/lib/anaSayfa.js:72`, `src/components/CerrahiShared.jsx:38`, `src/components/CerrahiPanel.jsx:139-143`, `src/components/CerrahiModals.jsx:277`
- Test: `src/lib/__tests__/cerrahiBaslik.test.js`, yeni `src/lib/__tests__/cerrahiTalimat.test.js`

**Interfaces:**
- Produces: `iyilesmeSuresi(tarih, greftli)` → `{ min, hedef }`, ikisi eşit: 3 ya da 6 ay.

- [ ] **Step 1:** `greftli implantta 4,5 - 6 ay beklenir` testini `greftli implantta 6 ay beklenir` yap: `[g.tarih, g.hedef]` = `['2027-03-01', '2027-03-01']`. Yeni testler: yalnızca greft yapılan hastada `implant` görevi 2027-03-01; bilgilendirme metninde `Kemik grefti yapıldığı için bu süre en az 6 aydır.` ve `Aylık kontrol: ayda bir, ilki 01.10.2026 civarında` var (ameliyat 2026-09-01, dikişli), `4,5` yok.
- [ ] **Step 2:** Testleri çalıştır → FAIL.
- [ ] **Step 3:** Uygula. `min` ve `hedef` artık hep eşit olduğundan `erken` alanını ve "bakılabilir" dallarını kaldır. Panel metni: `Kemik tozlu: 6 ay` / `En az 3 ay`. Üst Yapı Tarihi ipucu: `Cerrah farklı bir süre söylediyse girin; boşsa 3 ay, kemik tozluda 6 ay`.
- [ ] **Step 4:** `npx vitest run` → PASS; `src` içinde `4,5` ve `bakılabilir` araması cerrahiyle ilgili sonuç vermez.
- [ ] **Step 5:** Commit: `feat(cerrahi): kemik tozlu implantta süre 6 ay`

### Task 3: Zinciri cerrahi durumuna bağla, takibi bırakma

**Files:**
- Modify: `src/lib/cerrahi.js` (`hesaplaCerrahiDurum`, `cerrahiDurumlari`)
- Test: `src/lib/__tests__/implantTakip.test.js`

**Interfaces:**
- Consumes: Task 1 `kontrolZinciri`; Task 2 `iyilesmeSuresi`.
- Produces:
  - `hesaplaCerrahiDurum` ve `cerrahiDurumlari` yeni parametreleri: `filmler = []` (Task 1 film biçimi + `hasta`), `kararHazir = false`
  - dönen öğede `kontrolFilmleri`: `null` ya da `kontrolZinciri` sonucu + `{ ameliyatTarihi, disler, greftli, bitis, birakildi, kararHazir }`; ayrıca `filmEksik: boolean`
  - `sonKontrol` artık zincirin son kontrolüdür (dikiş alımı girmez)
  - `ust_yapi` görevinde `birakildi: boolean`

Kurallar:
- Zincire giren implantlar: üst yapısı başlamamış ve sökülmemiş olanlar (bırakılmışlar ve yalnızca greft bekleyenler dahil). Hiç yoksa son ameliyatın implantları alınır; böylece şerit takip bitince de görünür.
- `bitis`: takibi sürenlerin en geç süre sonu; hepsi bırakıldıysa hepsinin en geci. Elle üst yapı tarihi önceliklidir.
- Takibi bırakan randevu (bugün ya da ileri, `Planlandı`): `isImplantUstuSonrasi` her implantta; `isIyilesmeBasligi` yalnızca başlığı takılı olmayan implantta. Diş diş eşleşir; diş numarasız randevu hepsine uyar. Kayıtla bırakma mevcut `ustYapida` mantığıdır.
- Bırakılan dişler ayrı `ust_yapi` görevidir, `randevu`'su bırakan randevudur (45 gün sınırı uygulanmaz); hasta "Tamamlandı"ya düşmez, acil listeye de girmez. Süren dişlerin görevi, yalnızca başka dişe ait bırakan randevuyu kendi randevusu saymaz.
- `kontrol` görevi: takibi süren implant varsa, `siradaki` doluysa ve dikiş görevi yoksa.

- [ ] **Step 1: Testleri yaz** (ameliyat 2026-12-26, diş 36; başlık `İyileşme Başlığı Açma`; ölçü `İmplant Üstü Porselen — Ölçü Postu ile Ölçü (1. Ölçü)`):
  - Dikiş alımı 2027-01-04 kontrol gününü değiştirmez: görev tarihi 2027-01-26.
  - Dikiş görevi açıkken (today 2027-01-22) `kontrol` görevi yok; film 2027-01-20 yine kontrol 1 sayılır.
  - Film 2027-01-26 gelince `acilGorevler` içinde `kontrol` yok (today 2027-01-27); film listeden çıkınca geri gelir.
  - Greftli hastada 5. ayda (today 2027-05-26) `kontrol` görevi vardır.
  - 36 greftsiz + 46 greftli: 36'ya ölçü girildikten sonra kontroller 2027-06-26'ya kadar sürer.
  - Elle üst yapı tarihi 2027-02-20 ve film 2027-01-26: 2027-02-26 kontrolü çıkmaz.
  - Başlıklı implant + ölçü randevusu, başlıksız implant + başlık randevusu: `kontrol` görevi yok, `birakildi` true, `asama` `takip`, `acilGorevler` boş. Aynı durum işlem kaydıyla: `kontrol` ve `ust_yapi` yok.
  - Randevu silinince, `İptal` olunca ve günü işlemsiz geçince `kontrol` geri gelir; arada geçen kontrol günü gecikmiş görünür.
  - Başlıklı implantta başlık randevusu takibi bırakmaz.
  - 36 ve 46, ölçü randevusu yalnızca 36: 46'nın `kontrol` görevi sürer, 46'nın `ust_yapi` görevinin `randevu`'su null. Diş numarasız randevu ikisini de bırakır.
  - `Takipten Çıkar` (kart `bitti`) sonrası `kontrol` yok.
  - Üst yapısı biten hastada `kontrolFilmleri` dolu, `siradaki` `''`.
  - Anamnez implantta `kontrolFilmleri` null.
  - `cerrahiDurumlari`: filmde ad `DENEME IŞIK`, hastada `Deneme Işık` → film o hastaya bağlanır.
- [ ] **Step 2:** Çalıştır → FAIL.
- [ ] **Step 3:** Uygula. Eski `alimlar`'a dayalı kontrol bloğunu zincirle değiştir; `alimlar` dikiş görevinde kalır.
- [ ] **Step 4:** `npx vitest run` → tümü PASS. Kırılan eski test yalnızca değişen kuraldan kırılıyorsa güncellenir.
- [ ] **Step 5:** Commit: `feat(cerrahi): film kontrolü kapatsın, ölçü ve başlık takibi bıraksın`

### Task 4: Başlık süresi 10 gün (Protez)

**Files:**
- Modify: `src/lib/protezTakip.js` (`cerrahidenGelen`, `hastaProtezIsleri`), `src/components/ProtezShared.jsx`
- Test: `src/lib/__tests__/protezTakip.test.js`

**Interfaces:**
- Produces: `BASLIK_SURESI_GUN = 10`; protez işinde `baslikBitis: string` (süre sürüyorsa bitiş günü, yoksa `''`).

- [ ] **Step 1:** Testler: başlık 2026-12-10, dikişsiz. Bugün 2026-12-19 → `randevuVerilecek` false, `baslikBitis` 2026-12-20. Bugün 2026-12-20 → true, `''`. Protezi çıkıp başlığı yeniden açılan dişte ve tarihi belirsiz başlıkta bekleme yok. Süre içinde verilen ölçü randevusu `randevu` olarak görünür. Dikişli başlıkta dikiş alımı görevi 7. günde yine çıkar.
- [ ] **Step 2:** Çalıştır → FAIL.
- [ ] **Step 3:** Uygula; `ProtezShared` rozeti: `Başlık iyileşiyor · 20.12.2026`.
- [ ] **Step 4:** `npx vitest run` → PASS.
- [ ] **Step 5:** Commit: `feat(protez): başlıktan sonra ölçü için 10 gün beklensin`

### Task 5: Veritabanı, okuma / yazma, yenileme, yedek

**Files:**
- Create: `supabase_implant_film.sql`, `scripts/implant-film-rls-test.sql` (`scripts/cerrahi-rls-test.sql` düzeninde)
- Modify: `src/lib/api.js`, `src/App.jsx`, `src/components/CerrahiModals.jsx` (`KartModal`, `KontrolModal`), `scripts/local-backup.mjs`

**Interfaces:**
- Consumes: Task 1 `sabitlenecekKararlar`; Task 3 parametreleri.
- Produces: `setImplantFilmKarari(filmId, karar: 'say' | 'sayma' | '')` → `{ success, message }`; `saveCerrahiKart` yeni alanı `sabitlenecek = []`; `cerrahiData.kararHazir`.

- [ ] **Step 1: SQL** (tekrar çalıştırılabilir). `implant_film_kararlari`: `id uuid pk`, `user_id` (`cerrahi_hastalar`'daki gibi), `film_id uuid not null unique references filmler(id) on delete cascade`, `karar text not null check (karar in ('say','sayma'))`, `created_at`, `updated_at`. RLS: seçme kliniğin bütün hesaplarına; ekleme, güncelleme, silme `is_yonetici()` ve film aynı klinikten. `anon`'dan bütün yetkiler alınır.
- [ ] **Step 2: Yetki testi:** yönetici ekler / değiştirir / siler; doktor okur, yazamaz; başka klinik göremez; film silinince karar silinir.
- [ ] **Step 3: `getCerrahiData`:** filmleri `id, hasta, film_tarihi, film_saati, film_turu, dis_no, storage_provider, storage_path, thumb_path` ile oku (Konsültasyon Kağıdı hariç); okunamazsa hata ver, çünkü filmsiz hesap hastayı yanlış çağırır. Kararlar okunamazsa `kararHazir: false`. Randevu süzgecine `isIyilesmeBasligi(a.islem)` ekle: MacroDental'den gelen `kontrol filmi + iyileşme başlığı` gibi adlar da takibi bırakmalı.
- [ ] **Step 4: Yazma:** `setImplantFilmKarari` `film_id` üzerinden upsert, `''` ise siler. `saveCerrahiKart` önce `sabitlenecek` kararları, sonra kartı yazar; karar yazılamazsa tarih değişmez. `KartModal` tarih değiştiyse `sabitlenecekKararlar(filmler)` yollar; `saveCerrahiKontrol` `sonrakiKontrol` girildiyse `sabitlenecekKararlar(filmler, gunEkle(tarih, -7))` kullanır. `kararHazir` false ise sabitleme atlanır. `KontrolModal`'da dikiş alımı için "Sonraki Kontrol" ipucu `item.kontrolFilmleri.siradaki` tarihini gösterir.
- [ ] **Step 5: Yenileme:** `App.jsx`'te film silme, yükleme (Filmler ve hasta kartı), düzenleme, bekleyen filmi onaylama, ZIP aktarma ve `durum = 'otomatik'` bildirimi sonrasında `loadCerrahi()`.
- [ ] **Step 6: Yedek:** `BACKUP_TABLES`'a `filmler`'den sonra `{ name: 'implant_film_kararlari', order: 'created_at', istegeBagli: true }`; geri yüklemede filmlerden sonra `onConflict: 'film_id'` (`prim_kontrolleri` bloğu gibi); `local-backup.mjs` listesine ekle.
- [ ] **Step 7:** `npx vitest run` ve `npm run build` → hatasız. Commit: `feat(cerrahi): film kararları tablosu ve film sonrası yenileme`

### Task 6: Film şeridi ve karşılaştırma

**Files:**
- Create: `src/components/KontrolFilmleri.jsx`, `src/components/FilmKarsilastirModal.jsx`
- Modify: `src/components/CerrahiPanel.jsx`, `src/components/PatientsTab.jsx`, `src/components/CerrahiTab.jsx`, `src/App.jsx`

**Interfaces:**
- Consumes: `item.kontrolFilmleri`, `item.filmEksik`, `setImplantFilmKarari`, `XrayViewer`, `ensureFilmUrl`, `filmUrlCache`.
- Produces: `KontrolFilmleri({ item, filmUrlCache, onEnsureFilmUrl, onAction, onKarar })`, `FilmKarsilastirModal({ filmler, filmUrlCache, onEnsureFilmUrl, onClose })` (`filmler`: iki film, eski olan solda / üstte).

- [ ] **Step 1: Tasarım kapısı.** `delegate_task` (`role: "design"`, `antigravity` / `gemini-4-neon`): tasarım belgesi, `CerrahiPanel.jsx`, `CerrahiShared.jsx`, `XrayViewer.jsx` yolları ve şu içerik: film durumları, sıradaki kontrol, film eksik, bırakılmış takip, elle müdahale düğmeleri, masaüstü ve telefon. Hasta adı ve gerçek film gönderilmez. En fazla 3 tur; sonuç bu görevin altına yazılır. Neon kullanılamıyorsa dur ve kullanıcıya söyle.
- [ ] **Step 2: Bileşenleri yaz.** Düğmeler: `ara` → `Kontrol say`; `kontrol` → `Sayma`; `karar` doluysa `Otomatiğe dön`; sıradaki kontrol → `Tarihi değiştir` (`onAction('kart', item)`), `Filmsiz kapat` (`onAction('kontrol', item, { gorev })`). Doktor hesabında ve `kararHazir` false iken karar düğmeleri yok. Karardan sonra `loadCerrahi()`. Küçük resmi olmayan film de tarih ve türüyle görünür.
- [ ] **Step 3:** `CerrahiTab` süzgeci: `{ id: 'filmeksik', label: 'Film Eksik', test: (i) => i.filmEksik }`, `kontrol`'den sonra. `CerrahiPanel` görev anahtarına `g.dis` ekle (aynı ameliyattan iki `ust_yapi` görevi olabilir).
- [ ] **Step 4:** `npx vitest run`, `npm run build` → hatasız. Sahte veriyle masaüstü ve telefon genişliğinde ekran görüntüsü al, Neon'a gönder, düzeltmelerini uygula.
- [ ] **Step 5:** Commit: `feat(cerrahi): kontrol filmi şeridi ve yan yana karşılaştırma`

**Tasarım sonucu (Gemini Neon, 2 tur + ekran görüntüsü kontrolü):** yatay kaydırılan film şeridi, en yeni film sağda ve ilk açılışta oraya kayar; film kartında durum rozeti, "+31 gün", küçük resim (`object-contain`) ve tek elle müdahale düğmesi; film eksik amber, geciken kontrol gül, bırakılmış takip gri `PauseCircle`; sıradaki kontrol kesik çizgili kart. "Başlangıç ↔ Son" tek dokunuşla, "Film Seç" iki film seçerek karşılaştırır. Karşılaştırma penceresi geniş ekranda yan yana, dar ekranda alt alta; görüntüleyicinin dar araç çubuğunda tam ekran düğmesi hep görünür. Hiç film yokken sıradaki kontrol kartı telefonda tam genişlik.

### Task 7: Canlıya alma

- [ ] **Step 1:** Tam yedek al (`backups/pre-implant-film-<tarih>`), satır sayılarını canlıyla karşılaştır.
- [ ] **Step 2:** `begin; [supabase_implant_film.sql] [scripts/implant-film-rls-test.sql] rollback;` → bütün satırlarda `beklenen = gercek`. Sonra SQL'i uygula, tablonun oluştuğunu doğrula.
- [ ] **Step 3:** Yeni hesabı canlı veriyle salt okunur çalıştır, eskisiyle karşılaştır: hangi hastanın görevi neden değişti. 19 ve 26 Aralık ameliyatlarının ilk kontrolü 19 ve 26 Ocak olmalı. Beklenmeyen fark varsa dur.
- [ ] **Step 4:** `main`'i push et, klinik-takip-eosin.vercel.app'te yayını doğrula. EXE / APK çıkarılmaz.
- [ ] **Step 5:** Cerrahi hafıza notunu yeni kurallarla güncelle.
