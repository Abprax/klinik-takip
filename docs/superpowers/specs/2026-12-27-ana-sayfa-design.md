# Ana sayfa (Bugün) yeniden tasarımı

Onay: 2026-12-27, taslak üzerinden. Tasarım: Neon ve Opus. Taslak: https://claude.ai/artifact/NS48GPpZS6x62BrSReJzcW

## Amaç

Bugün sayfası tek bakışta okunan bir danışma ekranı olsun: solda günün randevuları, sağda laboratuvar, notlar ve takipler. Kart içinde kart, iç kaydırma alanı ve aynı bilginin tekrarı yok.

## Değerlendirilen yollar

- **A, iki sütunlu danışma masası (seçildi):** randevu ve takipler aynı ekranda.
- B, ayrı alt sekmeler: takipler görünmez kalıyor.
- C, takipler randevuların altında: yoğun günde aşağıda kayboluyor.

## Sayfa

En fazla 1560px genişlik. `xl` altında tek sütun, `xl` 1.45/1, `2xl` 1.55/1.

**Başlık (çerçevesiz):** tarih; "N randevu · M bekliyor"; uzman günü rozeti; Yenile; tek dolu düğme "+ Randevu Ekle".

**Özet şeridi (yalnızca yönetici):** üstte ve altta ince çizgi, kutu yok. Bugünkü işlem, bugünkü tahsilat, "{Ay} tahsilatı", "{Ay} primi", "Borçlar · N hesap →" (Borçlar sayfasını açar; söz günü geçen varsa "N söz geçti"). Tahmini liste tutarı yok.

**Doktor hesabı:** şerit yok. Başlıkta "{Ay} primim X ₺ · bugün Y ₺". Aylık ve günlük prim 0 ise hiç yazılmaz, yalnızca günlük 0 ise günlük kısım yazılmaz. Klinik tahsilatı doktor hesabı için ana sayfada hiç sorgulanmaz.

Doktor hesabı ana sayfada yalnızca kendisiyle ilgili olanı görür (2026-12-27): kendi randevuları, lab işleri, primi ve notları; Takipler ve Karar'da sorumlusu olduğu hastalar ile kendi yaptığı işler (ameliyat, protez, orto kartı). Genel klinik notları doktora da görünür ("Genel not"), ama yalnızca yönetici tamamlar. Uzman günü rozeti çıkmaz. Diğer sekmeler değişmedi.

**Tutarlar:** açık başlar. Göz düğmesi gizler ("•••• ₺"), seçim cihazda saklanır. Karar tutarlarını da kapsar.

**Bugünkü Randevular:** saat sırasında tek liste.
- Aynı gün, saat, hasta ve hekimin işlemleri tek randevu altında, her işlem kendi düğmeleriyle.
- En az 12 randevu ve 2 hekim varsa hekim süzgeci.
- Biten eski randevular yalnızca sayfa açılınca ve Yenile'de tek satıra katlanır: "Önceki N randevu · X tamamlandı, Y gelmedi · Göster". Bekleyen randevu kalmadıysa katlanmaz. İşaretlenen satır yerinde küçülür.
- "Şimdi · SS:DD" çizgisi yalnızca üstünde ve altında randevu varsa.
- Bitiş saati geçmiş ama işaretlenmemiş randevuda "Sonucu girilmedi".
- İptal edilen randevu sessiz satırdır, randevu sayısına girmez.

**Yarın (ya da randevulu sonraki gün):** bugün en çok 6 randevu varsa açık (en çok 6 satır), yoksa tek satır.

**Laboratuvar & Notlar:** notlar varsa üstte, solunda 3px çizgi (gecikmiş kırmızı, bugünkü sarı, tarihsiz gri). Tarihsiz not sürekli, tarihli not o günden itibaren hatırlatılır. Gönderilecek ve Labdan Beklenen 3'er satır (`2xl` 4 ve 5), fazlası "+N iş daha" ile açılır. "Klinikte hazır: N iş".

**Takipler:** Tümü / Cerrahi / Protez / Orto | Karar. Önce kırmızı, sonra sarı; içinde Cerrahi, Protez, Orto. 4 satır (`2xl` 6). Satırda en çok iki düğme, fazlası "···" ile açılır. Bilgilendirme formu eksikse "Form Ver" + Randevu, değilse Randevu + WhatsApp. Klinik takip yoksa Karar açılır. Karar satırında "Haber Ver" ve "Karar ▾". Toplam tutar yalnızca yöneticide. Doktor hesabında klinik takip düğmeleri yok (bugünkü gibi).

**Telefon (<640px):** saat hasta adıyla aynı satırda, bitiş saati yok, süzgeç yana kayar, dokunma alanı 44px, şerit iki sütun ve borç satırı tam genişlik.

**Kalkanlar:** 4 kutulu özet, tahmini liste tutarı, Hızlı İşlem düğmesi (sekmesi duruyor), orto "bugün geliyor" listesi, ayrı takip kartları, boş not kartı.

**Hatırlatmalar penceresi:** program her açıldığında ve her girişte, hatırlatılan not varsa bir kez gelir. Notun tamamı okunur, "Tamamlandı" notu siler, "Kapat" bir sonraki açılışa bırakır. Yönetici bütün notları, doktor kendininkileri ve genel klinik notlarını görür.

## Üst bar (bütün sayfalar)

Alt başlık ve dönem rozeti yok. Gelen Filmler ve Talepler kalır. Yazı boyutu, gece modu, güncelleme, yedekleme, şifre ve çıkış "Hesap" menüsünde. Güncelleme varsa Hesap düğmesinde nokta. Sarı film şeridi kalkar, zil aynı sayıyı gösteriyor.
