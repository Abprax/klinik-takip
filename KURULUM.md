# Klinik Hasta & Hekim Takip — Kurulum Kılavuzu

Bu proje, `Prim Takip` uygulamanızdan tamamen bağımsız olarak yeni kliniğiniz için hazırlanmıştır.

---

## 1. Yeni Supabase Projesi Oluşturma (Zorunlu)

`Prim Takip` veritabanınızın karışmaması ve zarar görmemesi için yeni bir Supabase projesi açın:

1. [Supabase Dashboard](https://supabase.com/dashboard) üzerinden **New Project** diyerek örn. `klinik-hasta-takip` projesini oluşturun.
2. Sol menüden **SQL Editor**'e girin, bu klasördeki `supabase_schema.sql` dosyasının içeriğini yapıştırıp **Run** butonuna basın.
   - Tüm 15 tablo (`doktorlar`, `tarife`, `hastalar`, `kayitlar`, `odemeler`, `tedavi_planlari`, `vardiyalar`, `randevular`, `filmler`, `notlar`, `lab_isleri`, `ilaclar`, `recete_presetleri`, `receteler`, `hasta_saglik`, `film_gelen_kutusu`, `ai_kullanim`) ve `hasta-filmleri` özel Storage bucket'ı tek seferde oluşturulur.
   - Dosya tekrar çalıştırılabilir; güncelleme sonrası (yeni güvenlik politikaları için) **tekrar çalıştırın**.
3. Sol menüden **Authentication → Users → Add User** kısmından kliniğin ortak kullanacağı e-posta ve şifreyi oluşturun (Örn: `klinik@klinikadiniz.com`).
4. **Project Settings → API** ekranından şu iki bilgiyi kopyalayın:
   - `Project URL` (`VITE_SUPABASE_URL`)
   - `anon / public` key (`VITE_SUPABASE_ANON_KEY`)

---

## 2. Ortam Değişkenlerini (`.env`) Ayarlama

`.env.example` dosyasını `.env` olarak kopyalayıp kendi bilgilerinizi girin:

```env
VITE_SUPABASE_URL=https://YENI-PROJE-ID.supabase.co
VITE_SUPABASE_ANON_KEY=YENI_ANON_KEY
GEMINI_API_KEY=GEMINI_API_KEYINIZ
VITE_STORAGE_PROVIDER=supabase
```

Yerel bilgisayarda çalıştırmak için:
```bash
npm install
npm run dev
```

---

## 3. Yeni Vercel Projesi Oluşturma

1. Bu klasörü yeni bir GitHub reposuna gönderin (veya Vercel CLI ile `Klinik- Takip` klasöründen deploy edin).
2. Vercel'de **New Project** diyerek bu repoyu seçin (mevcut `Prim Takip` Vercel projenize dokunmayın).
3. Vercel **Settings → Environment Variables** altına şunları ekleyin:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `GEMINI_API_KEY` (AI Röntgen Analizi için)
   - İsteğe bağlı: `AI_DAILY_LIMIT` (kullanıcı başı günlük analiz, varsayılan 100), `AI_PER_MINUTE_LIMIT` (varsayılan 5), `AI_ALLOWED_EMAILS` (virgülle ayrılmış; doluysa yalnızca bu hesaplar AI analizini kullanabilir)
4. Deploy edin.

---

## 3b. Supabase Güvenlik Ayarları (Önerilir — panelden yapılır)

Kod tarafındaki korumalara ek olarak Supabase panelinde:

1. **Authentication → Sign In / Providers → Email**
   - Tek klinik kullanıyorsanız **"Allow new users to sign up"** kapatın (kayıt ekranı çalışmaz, hesapları panelden eklersiniz).
   - **Confirm email** açık olsun.
   - **Minimum password length: 8** (uygulama da 8 karakter ister).
   - **Secure password change** ve **Leaked password protection** açık olsun.
2. **Authentication → URL Configuration**: `Site URL` ve `Redirect URLs` yalnızca kendi alan adlarınızı içersin.
3. Özel bir Supabase/Vercel alan adı kullanırsanız `vercel.json` ve `src-tauri/tauri.conf.json` içindeki CSP adreslerini güncelleyin.

---

## 3c. Windows (EXE) ve Android (APK) Uygulamalarının Otomatik Güncellenmesi

Hem **Windows Setup (EXE)** hem **Android (APK)** uygulamaları açılışta (5 saniye sonra) ve 6 saatte bir GitHub'daki son sürümü otomatik denetler; ayrıca üst menüde yer alan **"Güncelle"** butonu ile istenildiği anda elle kontrol edilebilir. Yeni sürüm bulunduğunda uygulama içi **Yeni Güncelleme Hazır** penceresi açılır ve tarayıcıya gitmeden tek tıkla indirip kurabilirsiniz:

- **Windows (EXE):** Setup sürümü `latest.json` üzerinden imzalı NSIS paketini indirip kurar ve uygulamayı yeniden başlatır. (v1.0.5 ve öncesi otomatik güncelleme içermediği için Setup dosyası bir kez elle kurulmalıdır; Portable EXE kendini güncellemez.)
- **Android (APK):** `version.json` üzerinden sürüm kontrolü ve SHA-256 doğrulaması yaparak yeni APK'yı uygulama içinden indirip kurulum ekranını açar (ilk kurulumda *"Bu kaynaktan yüklemeye izin ver"* izni istenir). **v1.0.8 ve öncesi APK sürümlerinde** uygulama içi Android güncelleyicisi yer almadığı için yeni sürüm APK'sının **bir kez elle kurulması** gerekir; sonraki tüm sürümler uygulama içinden otomatik güncellenir.
- Yeni sürüm yayınlamak için: sürümü artırıp `git tag v1.0.9 && git push origin v1.0.9` (veya açıklamalı etiket `git tag -a v1.0.9 -m "Sürüm notu"`). GitHub Actions APK, `version.json`, Setup/Portable EXE ve `latest.json` dosyalarını release'e ekler.
- Windows güncellemeleri `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` GitHub secret'larıyla imzalanır. Anahtarın yedeği bu bilgisayarda `%USERPROFILE%\.tauri\klinik-takip-updater.key` (+ `.password.txt`) içindedir. **Bu dosyaları güvenli bir yere yedekleyin**; kaybolursa kurulu Windows uygulamaları yeni sürümleri kabul etmez ve herkesin bir kez elle kurulum yapması gerekir.

---

## 4. Lokal Yedekleme & Kliniğe Özel Google Drive Bağlantısı

### Günlük Lokal Yedekleme (Tablolar + Tüm Hasta Filmleri)
`.env` dosyanıza Supabase `service_role` anahtarını (veya `BACKUP_EMAIL` + `BACKUP_PASSWORD`) ekledikten sonra:
```bash
npm run backup
```
Bu komut `backups/YYYY-AA-GG/` klasörünün içine:
- `database.json` ve her tablo için ayrı `.json`
- Çok sekmeli `KlinikTakip_Yedek_YYYY-AA-GG.xlsx`
- `filmler/<HastaAdi>/...` klasör yapısı altında tüm röntgen görsellerini indirir.

### Google Drive Açıldığında Yapılacaklar
Kliniğe özel Google Drive hesabı ve klasörü oluşturulduğunda:
1. Drive'da yedeklerin tutulacağı klasörü açıp URL'sindeki **Folder ID**'yi alın (`GDRIVE_FOLDER_ID`).
2. Google Cloud Console'dan bir **Service Account** oluşturup JSON anahtarını indirin (Drive klasörünü bu Service Account e-postasıyla "Düzenleyici" olarak paylaşın) ve `.env`'ye ekleyin:
   ```env
   GDRIVE_FOLDER_ID=1AbC...xyz
   GDRIVE_SERVICE_ACCOUNT_JSON=./gdrive-service-account.json
   ```
3. Ardından şu komutu çalıştırmanız yeterlidir:
   ```bash
   npm run backup:drive
   ```
   (Windows Görev Zamanlayıcı ile her akşam 20:00'de otomatik çalıştırılabilir.)
