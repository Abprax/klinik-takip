# Finans > Primler: tasarım

İstek: 2026-12-30 (Egemen): Belirli bir ayda prim getiren işlemleri gün gün, liste halinde görmek; hekime göre
süzmek; tarihe ve prim tutarına göre artan / azalan sıralamak.

## Amaç
Ay sonunda hakedişi kalem kalem kontrol edebilmek: hangi gün, hangi hasta, hangi işlem, hangi hekim, ne kadar prim.

## Kapsam
- **Primler** (`/primler`): Finans altında, Borçlar ile Tarife arasında. Yalnızca yönetici görür.
  Doktorlar kendi primini "Hakedişim"den izlemeye devam eder.
- Ay seçimi, ay toplamı ve işlem adedi, hekim düğmeleri (her birinin toplamıyla), sıralama düğmeleri, liste.
- Görünüm Tahsilatlar'ın düzenidir; yeni tasarım kararı yoktur.

## Kurallar
- Yalnızca toplam primi 0'dan büyük, klinik işlem olan ve revize edilmemiş kayıtlar listelenir.
- Hekim seçilince liste, gün toplamları ve ay toplamı o hekime göre değişir. Düğmelerdeki toplamlar değişmez.
- **Tarihe göre** (varsayılan, yeniden eskiye): günlere ayrılır, her günün başlığında o günün toplamı yazar.
- **Prime göre** (önce büyükten küçüğe): gün başlıkları kalkar, bütün ay tek listedir. Her satırda işlemin günü
  mutlaka yazar ("30 Aralık Çarşamba"), telefonda da gizlenmez. Primi eşit olanlarda yeni tarih önce gelir.
- Seçili sıralama düğmesine tekrar basınca yön döner.
- Tarihi "Belirsiz" olan primli kayıtlar hiçbir aya girmez; adedi ve toplamı sayfanın altında ayrıca yazılır.
- Hasta adı hasta kartını açar; kart kapanınca aynı ay, hekim ve sıralamaya dönülür.
- Tutar gizleme Tahsilatlar ve ana sayfayla ortaktır.

## Yaklaşımlar
1. **Finans altında yeni alt sekme (seçilen):** para işleri tek yerde, Tahsilatlar'ın ay ve gün düzeni kullanılır; veritabanı değişmez.
2. Kayıtlar & Rapor'a süzgeç eklemek: liste bütün kayıtları gösterir (Aralık 2026'da 591 kaydın 59'u primli), kalabalık kalır.
3. Doktor Takip içinde göstermek: tüm hekimler tek listede görünmez.

## Kapsam dışı
Hekime ödenen primin takibi, Excel çıktısı (Rapor'da var), prim tutarını bu sayfadan düzeltme.
