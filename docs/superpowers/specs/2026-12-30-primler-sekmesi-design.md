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

## Doğru / yanlış işareti ve Excel (ek istek, 2026-12-30)
Egemen listeyi klinik sahibine gösterip bazı işlemleri eleyecek. İşaret Excel'de değil sayfada durur: Excel'deki
işaret programa dönmez, her satır bir de elle düzeltilirdi.
- Her satırda ✓ ve ✗. Aynı düğmeye tekrar basınca işaret kalkar. İşaret veritabanında durur (`prim_kontrolleri`,
  yalnızca yönetici), cihazdan bağımsızdır ve tek başına hiçbir tutarı değiştirmez.
- Üstte doğru / yanlış / bakılmayan sayısı ve yanlışlar çıkınca kalan tutar yazar. Ay toplamı değişmez.
- "N yanlışı primsiz yap": onaydan sonra ekrandaki yanlışların primi 0 olur, kayda [Primsiz] etiketi konur.
  Kayıt ve hasta ücreti değişmez.
- İşaret, konduğu andaki prim için geçerlidir; prim sonradan değişirse kayıt yeniden "bakılmadı" olur.
- Kalem düğmesi kaydı düzenleme penceresini açar (tutarı ya da hekimi yanlış olanlar için).
- Excel ekrandaki ay, hekim ve sıralamayı aynen verir; Kontrol sütunu, toplam satırları ve ikinci sayfada hekim özeti vardır.

## Yaklaşımlar
1. **Finans altında yeni alt sekme (seçilen):** para işleri tek yerde, Tahsilatlar'ın ay ve gün düzeni kullanılır; veritabanı değişmez.
2. Kayıtlar & Rapor'a süzgeç eklemek: liste bütün kayıtları gösterir (Aralık 2026'da 591 kaydın 59'u primli), kalabalık kalır.
3. Doktor Takip içinde göstermek: tüm hekimler tek listede görünmez.

## Kapsam dışı
Hekime ödenen primin takibi.
