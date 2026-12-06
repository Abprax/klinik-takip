# Panoramik PC — WhatsApp Otomatik Film Köprüsü Kurulumu

Bu küçük arka plan servisi panoramik röntgen cihazının bağlı olduğu bilgisayarda çalışır. Yalnızca **`Topçu panoramik grubu`** grubunu dinler; gruptan gelen her röntgeni sıkıştırıp hastanın kartına (veya yeni hastaysa **Onay Bekleyen Filmler** kutusuna) otomatik aktarır.

---

## Adımlar (Tek Seferlik — ~2 Dakika)

1. Panoramik PC'de **Node.js 20+** kurulu olduğundan emin olun (`node -v`).
2. `whatsapp-bridge\.env.example` dosyasını kopyalayıp aynı klasörde **`.env`** adıyla kaydedin ve şu 4 satırı doldurun:
   - `SUPABASE_URL=https://cuchgdlltzxfluijvytn.supabase.co`
   - `SUPABASE_ANON_KEY=...` (Klinik Takip anon anahtarı)
   - `CLINIC_EMAIL=` (Klinik giriş e-postanız)
   - `CLINIC_PASSWORD=` (Klinik giriş şifreniz)
   - `WHATSAPP_GROUP_NAME=Topçu panoramik grubu`
3. `baslat.bat` dosyasına çift tıklayın (ilk seferde paketleri otomatik kurar).
4. Ekranda çıkan **QR kodunu** kliniğin WhatsApp telefonundan **Ayarlar → Bağlı Cihazlar → Cihaz Bağla** ile bir kez okutun.
   > Bu işlem bilgisayardaki mevcut WhatsApp Web/Masaüstü oturumunu kapatmaz, ayrı bir bağlı cihaz olarak çalışır.

## PC Açılışında Otomatik Başlatma (İsteğe Bağlı)
1. `Win + R` tuşuna basıp `shell:startup` yazın ve Enter'a basın.
2. `baslat.bat` dosyasına sağ tıklayıp **Kısayol Oluştur** deyin ve oluşan kısayolu bu Başlangıç klasörünün içine atın. Artık bilgisayar her açıldığında otomatik başlar.
