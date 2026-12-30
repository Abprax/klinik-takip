# Tedavi planında hastaya verilen fiyat: tasarım ve uygulama planı

Onay: 2026-12-30 (Egemen).

## Amaç
Tedavi planı liste fiyatıyla tutuluyor; hastaya söylenen (indirimli) fiyatı yazacak yer yoktu. Fiyat ödeme kartına
yazılınca da hasta henüz karar vermemişken borçlu görünüyordu. Verilen fiyat planın üstünde durmalı, borç ancak
hasta kabul edince başlamalı.

## Kurallar
- Verilen fiyat plan panelinde ve "Şemadan Hızlı Planla" ekranının altında yazılır. Yalnızca yönetici yazar,
  doktor görür.
- Fiyat yazılınca hasta "Karar Bekliyor" olur. Tutar borç sayılmaz.
- Kabulde (elle, ödeme alınınca ya da işlem girilince) tutar ödeme kartına anlaşılan toplam olarak bir kez geçer.
- Fiyat verildikten sonra karta elle toplam yazılmışsa o toplam esastır; teklif ayrıca eklenmez, ekranda
  "karta işlenmedi" bilgisi ve ekleme düğmesi görünür.
- Kabul yanlışlıkla verildiyse ("Bekliyor" ya da "Red" yapılırsa) kabulle oluşan satır, üstüne ödeme yazılmadıysa
  geri alınır.
- Kabulden sonra yeni fiyat yazmak yeni tekliftir; önceki anlaşmanın kart satırı yerinde kalır.
- Kartta anlaşılan toplam varken verilen fiyat yalnızca sonradan eklenen kalemleri kapsar; liste ve indirim onlara
  göre hesaplanır, alanda uyarı yazar. Bütün planın fiyatı yeniden yazılırsa borç iki kez sayılırdı.
- Redde borç oluşmaz, verilen fiyat kayıtta kalır.
- Kalemlerin liste fiyatı değişmez. İndirim = liste toplamı − verilen fiyat.
- Fiyat verildikten sonra planın liste toplamı değişirse "Plan değişti, fiyatı güncelleyin" uyarısı çıkar.

## Kapsam dışı
Kalem bazında indirim dağıtımı, teklif çıktısı, taksit, eski tekliflerin geçmişi.

## Yaklaşımlar
1. **Hasta satırında teklif alanları + veritabanı tetikleyicisi (seçilen):** kabul hangi cihazdan gelirse gelsin
   (doktor hesabı, eski EXE/APK) tutar bir kez karta geçer.
2. Gizli not etiketine fiyat eklemek: eski sürümler etiketi yeniden yazarken fiyatı siler.
3. Karta yazıp bekleyenleri borçtan düşmek: bakiye hesabı her ekranda ayrı istisna ister.

## Yapım
- `hastalar`: `teklif_fiyati numeric`, `teklif_liste_toplami numeric`, `teklif_kart_toplami numeric` (fiyat verildiği
  andaki genel kart toplamı), `teklif_odeme_id uuid` (kabulle oluşan kart satırı; yabancı anahtar değildir, yedekten
  dönüş sırası bozulmasın).
- Tetikleyici karar durumunu `not_text` içindeki `[TeklifTakip:{...}]` etiketinden okur.
- Görünüşün son sözü Gemini Neon'undur.

## Uygulama adımları
1. `supabase_teklif_fiyati.sql`: sütunlar, tetikleyici, doktor koruması; `scripts/teklif-fiyati-test.sql` geri alınan
   işlem içinde sınar (kabul, çift kabul, elle toplam, geri alma, yeni teklif, doktor hesabı).
2. `src/lib/teklifTakip.js`: fiyat özeti (indirim, plan değişti mi, karta işlendi mi); testleri
   `src/lib/__tests__/teklifFiyati.test.js`.
3. `src/lib/api.js`: `setTeklifFiyati`, `teklifiKartaIsle`, hasta eşlemesi, kabul iletisi, bekleyen teklif tutarı.
4. Ekranlar: plan panelindeki şerit, hızlı planlama altındaki alan, ödeme kartındaki bilgi satırı.
5. Veri: karta toplam yazılarak girilmiş, karar bekleyen teklifler plana verilen fiyat olarak çevrilir.
