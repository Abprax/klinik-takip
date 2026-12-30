# Ücretsiz planlama, fiyat ekranı ve iki seçenekli plan: tasarım ve uygulama planı

Onay: 2026-12-30 (Egemen). `2026-12-30-verilen-fiyat-design.md` belgesindeki verilen fiyat kurallarını genişletir.

## Amaç
Hekim muayenede işlemleri belirler, fiyatı muhasebe hastayla konuşur. Bugün planlama ekranı her kalemde ücret
sorduğu için iki iş birbirine karışıyor. Ayrıca bazı hastalara iki çözüm sunuluyor ("kaplama 30.000, implant 45.000");
ikisi de plana girilince toplanıyor, şemada üst üste biniyor ve tek fiyat yazılabiliyor.

## Kurallar
### Planlama ve fiyat ayrılır
- Planlama ekranlarında (hızlı planlama, listeden ekleme, kalem düzenleme, plan listesi) ücret görünmez. Liste ücreti
  tarifeden kendiliğinden yazılır.
- Fiyat, plan panelindeki şeritten açılan "Fiyat Ver" penceresinde yazılır: kalemler, liste ücretleri, normal toplam,
  hastaya verilen tek tutar ve indirim. Kalemin liste ücreti yalnızca burada düzeltilir. Yalnızca yönetici yazar.
- Aktif planı olup fiyatı, kart toplamı ve ödemesi olmayan hasta "Fiyat bekliyor" sayılır; şeritte ve hasta
  listesinde görünür, listede süzülebilir. Ayrı bir kayıt tutulmaz, durumdan hesaplanır.
- Liste ücreti olmayan işlem varsa indirim gösterilmez; kaç işlemin tarifesi eksik yazılır.

### Seçenekler
- Plan kalemi ortak, Seçenek A ya da Seçenek B olur. Ortak kalemler iki seçeneğin fiyatına da dahildir; hastaya
  seçenek başına tek toplam söylenir.
- İki seçenek de fiyatlanmadan teklif kaydedilmez.
- Hasta birini kabul edince o seçeneğin fiyatı ödeme kartına bir kez geçer. Diğer seçeneğin yapılmamış kalemleri
  "Seçilmedi" olur, silinmez. Kabul geri alınırsa hepsi geri gelir.
- Seçim yapılmamışken ödeme ya da işlem girilirse teklif kendiliğinden kabul edilmez (hangisi olduğu bilinemez);
  kullanıcıya seçeneği işaretlemesi söylenir.
- Şemada ortak kalemler ile tek seçenek birlikte görünür; seçenekler hiçbir zaman üst üste çizilmez.
- Kabulden sonra yeni teklif açılınca eski seçenek etiketleri kapanır, yeni teklif sıfırdan başlar.

## Kapsam dışı
Üçüncü seçenek, seçeneklere elle ad verme (ad işlemlerden türetilir), teklif çıktısı, tarifeyi toplu doldurma.

## Yaklaşımlar
1. **Tek planda ortak kalemler + seçenek etiketi (seçilen):** ortak işlem bir kez girilir, mevcut plan ekranları çalışır.
2. İki ayrı tam plan: ortak işlemler iki kez girilir, biri değişince diğeri unutulur.

## Yapım
- `tedavi_planlari`: `secenek text ('' | 'A' | 'B')`, `secilmedi boolean`. Seçilmeyen kalem `durum = 'İptal'` kalır:
  eski EXE/APK onu iptal sayar, toplamlara katmaz.
- `hastalar`: `teklif_secenekler jsonb` = `[{kod, fiyat, liste, eksik, adet, tutar}]`, `teklif_secilen text`. Seçim yapılana
  kadar `teklif_fiyati` boştur; böylece eski sürümden gelen kabul yanlış tutarı karta yazamaz.
- `hastalar_teklif_fiyati` tetikleyicisi seçimde diğer seçeneği kapatır, geri almada açar.
- Görünüşün son sözü Gemini Neon'undur.

## Uygulama adımları
1. `supabase_plan_secenekleri.sql` ve geri alınan işlem içinde `scripts/plan-secenekleri-test.sql`.
2. `src/lib/teklifTakip.js`, `src/lib/paymentCard.js`: seçenek grupları, eksik ücret, özet; testler.
3. `src/lib/api.js`: seçenekli fiyat, seçimli kabul, birleştirme, liste ve ana sayfa tutarları.
4. Ekranlar: hızlı planlama, plan paneli, fiyat penceresi, hasta listesi, ana sayfa, diş ayrıntısı, ödeme kartı.
