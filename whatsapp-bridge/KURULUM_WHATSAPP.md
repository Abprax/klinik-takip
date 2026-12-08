# Panoramik PC — WhatsApp Otomatik Film Köprüsü Kurulumu

Bu küçük arka plan servisi panoramik röntgen cihazının bağlı olduğu bilgisayarda çalışır. Yalnızca hedef WhatsApp grubunu dinler; gelen her röntgeni sıkıştırıp hastanın kartına (veya yeni hastaysa **Onay Bekleyen Filmler** kutusuna) otomatik aktarır.

---

## Tek Klasörle Kurulum (önerilen)

1. Panoramik PC'de bir klasör açın (ör. `C:\KlinikTakip-WhatsApp`).
2. İçine iki dosya koyun:
   - `panoramik-pc\baslat.bat` (bu repodaki dosya)
   - `.env` (`.env.example` şablonundan doldurulmuş; `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `CLINIC_EMAIL`, `CLINIC_PASSWORD`, `WHATSAPP_GROUP_NAME`)
3. `baslat.bat` dosyasına çift tıklayın. İlk çalıştırmada kendiliğinden:
   - Node.js yoksa kurar (yönetici izni sorulursa "Evet" deyin),
   - Proje dosyalarını GitHub'dan `klinik-takip` alt klasörüne indirir,
   - Paketleri yükler,
   - Kendini Windows Başlangıç klasörüne ekler ve fiş takılıyken uyku modunu kapatır,
   - Köprüyü başlatır; durursa 15 saniye sonra yeniden başlatır.
4. Ekranda çıkan **QR kodunu** kliniğin WhatsApp telefonundan **Ayarlar → Bağlı Cihazlar → Cihaz Bağla** ile bir kez okutun.
   > Bu işlem mevcut WhatsApp Web/Masaüstü oturumunu kapatmaz, ayrı bir bağlı cihaz olarak çalışır.

Grup bulunduğunda JID değeri otomatik olarak `.env` dosyasına `WHATSAPP_GROUP_JID` olarak yazılır; bundan sonra yalnızca o gruptan film alınır. Aynı adda birden fazla grup varsa otomatik sabitleme yapılmaz ve terminalde uyarı çıkar.

WhatsApp oturumu telefondan kapatılırsa köprü eski oturumu siler ve yeni QR kodu gösterir.

## Repo İçinden Çalıştırma (geliştirici)

`whatsapp-bridge\.env` dosyasını doldurup `whatsapp-bridge\baslat.bat` dosyasını çalıştırın.
