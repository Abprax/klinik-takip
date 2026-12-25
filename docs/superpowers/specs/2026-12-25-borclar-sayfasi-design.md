# Borçlar sayfası: tasarım

Onay: 2026-12-25 (Egemen, ödeme sözü tarihi dahil).

## Amaç
Borcu olan hastayı tek yerden, kolayca takip etmek: kimin ne kadar borcu var, kim bu ay ödemedi, kime ödeme
mesajı gitti, gideli ne kadar oldu, kim ne zaman ödeyeceğini söyledi. Bugün bu bilgi ana sayfa kartı, hasta
listesi filtreleri ve hasta kartına dağılmış durumda; mesaj takibi hiç yok.

## Kapsam
- **Yer:** Hastalar altında yeni "Borçlar" alt sekmesi (`/borclar`). Yalnızca yönetici görür.
- **Üst özet:** toplam alacak ve hesap sayısı.
- **Süzgeçler (sayılı):** Tümü, Bu ay ödemeyen, Söz günü geçen, Mesaj atılmamış, Telefonsuz.
- **Sıralama:** en çok borç, en uzun süredir ödemeyen, en eski mesaj. Söz günü geçenler varsayılan sırada en üsttedir.
- **Satır:** hasta (ortak hesapta bütün üyeler), kalan, son ödeme, söz, son mesaj ve gideli kaç gün olduğu, Hatırlat.
- **Satır detayı:** ödemeler, mesajlar, aramalar ve sözler tek zaman çizgisinde.
- **Hatırlat:** düzenlenebilir hazır metin; köprüyle gönder, WhatsApp'ta aç veya "Arandı" kaydet.
- **Toplu gönderim:** seçilen hastalara, köprü üzerinden aralıklı.
- **Ödeme sözü:** isteğe bağlı tarih ve kısa not.
- **Telefon girişi:** telefonsuz satırda yerinde giriş; Enter kaydeder ve sonraki telefonsuz hastaya geçer.
- **Ana sayfa kartı:** tek satırlık özet, tıklayınca Borçlar sayfası.

## Kurallar
- "Bu ay ödemeyen": borçlu olup ayın 1'inden beri ödemesi olmayan hesap. Borcu bu ay başlayan "Yeni" etiketi alır.
- "Geciken" (mevcut kural): borçlu ve son ödemeden (yoksa borç başlangıcından) bu yana 1 aydan fazla geçmiş.
- Söz: en son girilen söz geçerlidir. Söz girilen günden **sonra** ödeme gelirse söz tutulmuş sayılır ve kapanır
  (aynı gün hem ödeme yapıp kalanı için söz verilebilir). Söz günü gelene kadar hesap geciken sayılmaz;
  günü geçip ödeme yoksa "Söz günü geçti" olur ve gecikendir. Kural her ekranda aynıdır.
- Mesaj tarihi köprü gerçekten gönderince oluşur. Kuyrukta "Sırada", hatada "Gönderilemedi" görünür.
- Son 7 günde mesaj giden veya sırada mesajı olan hesap toplu gönderime girmez; tekli gönderimde uyarı çıkar.
- Ödeme mesajları yalnızca ayarlardaki gönderim saatlerinde (09:00-20:30) gider ve günlük sınıra tabidir.
- Mesaj metninde tutar yazmaz: numara bir yakınına ait olabilir.
- Ortak hesaba tek mesaj gider; geçerli telefonu olan ilk üyeye.

## Kapsam dışı
Tam otomatik gönderim, taksit planı, MacroDental'den eski telefonların alınması (numaralar eski olabilir; dosyadan girilir).

## Yaklaşımlar
1. **Ayrı Borçlar sayfası (seçilen):** her soru tek listede cevaplanır.
2. Ana sayfa kartını büyütmek: ana sayfa uzar, toplu iş için dar kalır.
3. Hasta listesine süzgeç eklemek: borçla ilgisiz sütunlar arasında kalır, dağınıklık sürer.

## Yapım kararları (geliştiricinin)
- Mesajlar ve aramalar mevcut `wa_hatirlatma_loglari` tablosunda (`tur = 'odeme'` / `'odeme_arama'`); ad değişikliği,
  silme ve yetki kuralları hazırdır.
- Sözler yeni `odeme_sozleri` tablosunda; geçmişi tutulur. Ödemelerle aynı yetki: klinikteki herkes okur, yalnızca
  yönetici yazar (gecikme kuralı doktor hesabında da aynı sonucu versin).
- Hasta ödeme yaparsa sırada bekleyen ödeme mesajı kendiliğinden iptal olur.
- Görsel tasarımın son sözü Gemini Neon'undur; hesap, güvenlik ve erişilebilirlik Opus'undur.
