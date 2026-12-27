# Panoramik PC — WhatsApp Otomatik Film Köprüsü Kurulumu

Bu küçük arka plan servisi panoramik röntgen cihazının bağlı olduğu bilgisayarda çalışır. Yalnızca hedef WhatsApp grubunu dinler; gelen her röntgeni sıkıştırıp hastanın kartına (veya yeni hastaysa **Onay Bekleyen Filmler** kutusuna) otomatik aktarır.

---

## Tek Klasörle Kurulum (önerilen)

1. Panoramik PC'de bir klasör açın (ör. `C:\KlinikTakip-WhatsApp`).
2. İçine iki dosya koyun:
   - `panoramik-pc\baslat.bat` (bu repodaki dosya)
   - `.env` (`.env.example` şablonundan doldurulmuş; `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `CLINIC_EMAIL`, `CLINIC_PASSWORD`, `WHATSAPP_GROUP_NAME`)
3. `baslat.bat` dosyasına çift tıklayın (yönetici izni ister, "Evet" deyin). Kendiliğinden:
   - Node.js yoksa kurar,
   - Çalışan eski köprü pencerelerini/süreçlerini kapatır (iki köprü aynı anda çalışırsa bağlantı sürekli kopar),
   - Proje dosyalarını GitHub'dan `klinik-takip` alt klasörüne indirir, paketleri yükler,
   - Köprüyü **Windows Görev Zamanlayıcı**'ya `KlinikTakipWhatsAppKoprusu` adıyla kaydeder: bilgisayar açılınca
     (oturum açılmasa bile) **pencere olmadan arka planda** başlar, pencere kapatılsa bile durmaz, çökerse kendini
     yeniden başlatır, yalnızca bilgisayar kapanınca kapanır. Fiş takılıyken uyku modunu kapatır.
   - Son olarak canlı kayıtları (`kopru.log`) gösterir; bu pencereyi kapatabilirsiniz.
4. QR gerekirse hem bu pencerede hem de **Klinik Takip → Randevu & Vardiya → WhatsApp Hatırlatma** ekranında görünür.
   Kliniğin telefonundan **Ayarlar → Bağlı Cihazlar → Cihaz Bağla** ile bir kez okutun.
   > Bu işlem mevcut WhatsApp Web/Masaüstü oturumunu kapatmaz, ayrı bir bağlı cihaz olarak çalışır.

Diğer komutlar (aynı klasörde): `baslat.bat /durdur` köprüyü durdurur (açılışta yine başlar),
`baslat.bat /kaldir` durdurup otomatik başlatmayı kaldırır. Kayıtlar `kopru.log` dosyasındadır.
Köprü her gece 04:00'te kendini yeniden başlatıp güncellemeyi kontrol eder.

Grup bulunduğunda JID değeri otomatik olarak `.env` dosyasına `WHATSAPP_GROUP_JID` olarak yazılır; bundan sonra yalnızca o gruptan film alınır. Aynı adda birden fazla grup varsa otomatik sabitleme yapılmaz ve terminalde uyarı çıkar.

WhatsApp oturumu telefondan kapatılırsa köprü eski oturumu siler ve yeni QR kodu gösterir.

### Güncelleme (Panoramik PC)

`panoramik-pc\baslat.bat`, her başlatmada (bilgisayar açılışı, gece 04:00 bakımı, çökme sonrası) GitHub'daki son sürümü kontrol eder. Yeni sürüm varsa proje dosyalarını ve (gerekirse) paketleri otomatik günceller; **QR oturumu (`wa-auth`), `node_modules` ve `.env` silinmez**, yani QR'ı yeniden okutmanız gerekmez. Sürüm aynıysa indirme atlanır ve köprü hemen başlar. İnternet/GitHub erişimi yoksa uyarı yazar ve mevcut kopyayla çalışmaya devam eder.

**Eski `baslat.bat` ile kurulu Panoramik PC'yi bir kerelik güncellemek için:**

1. Kurulum klasöründeki `baslat.bat` dosyasını repodaki yeni `panoramik-pc\baslat.bat` ile değiştirin (`.env` ve `klinik-takip` klasörüne dokunmayın).
2. `baslat.bat` dosyasını açıp yönetici iznine "Evet" deyin. Açık eski köprü penceresini kendisi kapatır, yeni sürümü indirir ve arka plan hizmetine geçer; QR yeniden okutmak gerekmez.

## Randevu Hatırlatma Botu (isteğe bağlı)

Aynı köprü, WhatsApp'a bağlıyken hastalara randevularından önce (varsayılan 24 saat) otomatik hatırlatma mesajı da gönderebilir. Ek kurulum gerekmez; aynı QR bağlantısını kullanır.

**Güvenlik için varsayılan olarak KAPALIDIR.** Siz açmadan hiçbir hastaya otomatik mesaj gitmez.

### Kurulum adımları

1. **SQL güncellemesi:** Supabase → SQL Editor'de `supabase_schema.sql` dosyasındaki **Bölüm 17**'yi (`WHATSAPP RANDEVU HATIRLATMA AYARLARI VE LOGLARI`) çalıştırın. Tekrar çalıştırmak güvenlidir. Bu adım yapılmazsa köprü çökmez; terminalde bir kez uyarı yazar ve film aktarımı normal çalışmaya devam eder.
2. Köprüyü yeniden başlatın. Klinik Takip arayüzünde köprü durumu "bağlı" görünür (köprü her dakika kendini bildirir).
3. **Önce kendi numaranıza test mesajı gönderin.** Test mesajı hatırlatma kapalıyken de gönderilir. Mesajın nasıl göründüğünü kontrol edin.
4. Memnunsanız hatırlatmayı Klinik Takip arayüzünden açın. Klinik adı, kaç saat önce gönderileceği, gönderim saat aralığı, günlük limit ve şablonlar da buradan ayarlanır.

### Nasıl çalışır (ban riskini azaltmak için)

- Mesajlar **tek tek** gönderilir; iki mesaj arasında rastgele **60-180 sn** (en az 15 sn) beklenir.
- Gönderimden önce numaranın WhatsApp'ta kayıtlı olduğu doğrulanır ve kısa bir "yazıyor..." simülasyonu yapılır.
- Yalnızca gönderim saat aralığında (varsayılan 09:00-20:30) ve günlük limit (varsayılan 20) dolmadıysa gönderilir.
- Aynı randevuya ikinci kez mesaj gönderilmez. Randevusuna 1 saatten az kalmışsa otomatik mesaj atılmaz.
- Geçerli cep telefonu olmayan hastalar atlanır ve nedeni kayda yazılır.
- Hatalı denemeler en fazla 2 kez, en az 30 dk arayla tekrarlanır. Mesajın gidip gitmediği belli değilse tekrar denenmez.
- Sırada beklerken randevusu silinen, iptal edilen, değiştirilen veya saati geçen hatırlatma gönderilmez.
- WhatsApp bağlantıyı reddederse (403) köprü 6 saat, hesabı geçici engellerse (402) engel bitene kadar bekler; uygulamada
  "WhatsApp Reddetti" görünür. Sorunu telefondan çözdüyseniz `wa-auth\baglanti-molasi.json` dosyasını silip köprüyü
  yeniden başlatın.

### Lab iş listesi (Lab Bildirimi sekmesi)

- Klinik Takip → **Lab** sekmesi → **Laba WhatsApp** (veya WhatsApp penceresi → **Lab Bildirimi**).
- Her lab için telefon girilir; otomatik gönderim açılırsa seçilen günlerde, belirlenen saatte o laba ait
  **Gönderim Bekleyen** ve **Labdan Beklenen** işlerin listesi tek mesaj olarak gider.
- Her lab için günde en fazla bir otomatik mesaj oluşturulur; bekleyen işi olmayan laba mesaj gitmez.
- Köprü o saatte kapalıysa, aynı gün gönderim bitiş saatine kadar açıldığında gönderilir.
- **Şimdi Gönder** ile istenen an güncel liste elle gönderilebilir. Lab mesajları hasta günlük limitine sayılmaz.

### Gelen kutusu

- Numarası bir hasta kartında (hasta telefonu veya iletişim kişisi) kayıtlı kişilerin birebir mesajları uygulamaya düşer.
- Kayıtsız numaraların mesajları **kaydedilmez**. Grup mesajları ve durumlar da alınmaz.
- Fotoğraf, ses kaydı ve belgeler indirilmez; uygulamada yalnızca türü görünür, telefondan açılır.
- Yanıt uygulamadan değil WhatsApp'tan yazılır. Köprü kapalıyken gelen mesajlar köprü açılınca alınır.
- Tablo: `supabase_gelen_mesajlar.sql`.

### Ortam ayarları (`.env`)

| Ayar | Varsayılan | Açıklama |
| --- | --- | --- |
| `WHATSAPP_FILM_BRIDGE_ENABLED` | `true` | `false` yapılırsa panoramik film grubu dinlenmez, yalnızca hatırlatma çalışır. |
| `REMINDER_POLL_MS` | `60000` | Hatırlatma kontrol aralığı (ms). |

## Repo İçinden Çalıştırma (geliştirici)

`whatsapp-bridge\.env` dosyasını doldurup `whatsapp-bridge\baslat.bat` dosyasını çalıştırın.
