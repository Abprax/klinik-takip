# Klinik Hasta & Hekim Takip — Kurulum Kılavuzu

Bu proje, `Prim Takip` uygulamanızdan tamamen bağımsız olarak yeni kliniğiniz için hazırlanmıştır.

---

## 1. Yeni Supabase Projesi Oluşturma (Zorunlu)

`Prim Takip` veritabanınızın karışmaması ve zarar görmemesi için yeni bir Supabase projesi açın:

1. [Supabase Dashboard](https://supabase.com/dashboard) üzerinden **New Project** diyerek örn. `klinik-hasta-takip` projesini oluşturun.
2. Sol menüden **SQL Editor**'e girin, bu klasördeki `supabase_schema.sql` dosyasının içeriğini yapıştırıp **Run** butonuna basın.
   - Tüm 15 tablo (`doktorlar`, `tarife`, `hastalar`, `kayitlar`, `odemeler`, `tedavi_planlari`, `vardiyalar`, `randevular`, `filmler`, `notlar`, `lab_isleri`, `ilaclar`, `recete_presetleri`, `receteler`, `hasta_saglik`) ve `hasta-filmleri` özel Storage bucket'ı tek seferde oluşturulur.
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
4. Deploy edin.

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
