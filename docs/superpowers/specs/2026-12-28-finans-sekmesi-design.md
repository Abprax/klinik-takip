# Finans sekmesi: tasarım

İstek: 2026-12-28 (Egemen): "Finans'a benzer bir sekme oluşturalım, ödemeyle alakalı şeylere oradan erişebilelim."

## Amaç
Ödemeyle ilgili ekranlara tek yerden ulaşmak ve "bu ay ne kadar, kimden, nasıl tahsil ettik" sorusunu yanıtlamak.
Bugüne kadar tahsilatlar yalnızca hasta kartlarında ve ay toplamı olarak görünüyordu.

## Kapsam
- **Finans** üst menüde, Randevu ile Rapor arasında. Yalnızca yönetici görür.
- **Tahsilatlar** (`/finans`, yeni): ay seçimi, ay toplamı, ödeme yöntemine göre döküm ve süzgeç, son 12 ay çubukları,
  güne göre gruplanmış liste. Hasta adı ödeme kartını açar; kart kapanınca aynı aya dönülür.
- **Borçlar** (`/borclar`): Hastalar altından buraya taşındı, içeriği değişmedi.
- **Tarife** (`/tarife-ayarlari`): üst menüden buraya taşındı, içeriği değişmedi.
- **Ödeme Al:** hasta seçtirir ve hastanın kartını ödeme formu açık olarak açar.
- Ana sayfadaki "Bugünkü tahsilat" ve ay tahsilatı Tahsilatlar'ı açar.

## Kurallar
- Tahsilat = tutarı olan ödeme satırı. Yalnızca anlaşılan toplamı yazan satırlar listeye girmez.
- Sistemden önce ödenen orto devirleri toplama girmez; varsa adedi altta yazılır.
- Tarihi aralık olan ödeme, aralığın başladığı aya yazılır ve listenin sonunda ayrı grupta durur.
  Ay toplamı bu yüzden ana sayfa ve raporla aynıdır.
- Yöntem süzgeci yalnızca listeyi daraltır; ayın toplamı değişmez.
- Tutar gizleme ana sayfayla ortaktır ve cihazda hatırlanır.
- Ödeme formu tektir (hasta kartı). Ortak hesap, orto / genel ve yaklaşık tarih kuralları ikinci bir yere yazılmaz.

## Kapsam dışı
Gider kaydı, günlük kasa kapanışı, taksit planı ve hekime ödenen primin takibi. Gider istenirse Finans'a yeni alt sekme olur.

## Yaklaşımlar
1. **Finans üst sekmesi, alt sekmelerle (seçilen):** mevcut ekranlar taşınır, tek yeni ekran Tahsilatlar'dır; veritabanı değişmez.
2. Rapor sayfasına bölüm eklemek: rapor uzar, ödeme alma ve borç takibi yine dağınık kalır.
3. Finans içinde ayrı ödeme formu: kurallar iki yerde yaşar, zamanla ayrışır.
