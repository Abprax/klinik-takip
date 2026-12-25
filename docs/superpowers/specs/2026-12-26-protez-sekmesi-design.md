# Protez sekmesi — tasarım

Tarih: 2026-12-26. Onay: kullanıcı ("uygun, bu haliyle yapıma geç"; diş destekli ve hareketliler de dahil).

## Amaç

- İyileşme başlığı takılan hasta, dikişi alındıktan sonra cerrahi listesinde kalmasın.
- Bütün protez hastalarının (implant üstü, diş destekli sabit, hareketli) hangi aşamada olduğu ve kimin
  randevu beklediği tek ekrandan görülsün.

Kapsam dışı: elle açılan protez kartı, yeni veritabanı tablosu, Lab sayfasında değişiklik.

## Yaklaşımlar

1. **Kayıtlardan türetilen liste (seçilen).** Hasta sayfasındaki protez vakaları aynı hesapla bütün hastalar
   için çıkarılır. Kart açılmaz; kayıt düzelince liste de düzelir.
2. Orto gibi elle kart: çift kayıt olur, unutulur.
3. Yalnız cerrahideki uyarıyı kapatmak: hasta ölçü öncesinde hiçbir listede kalmaz.

## Cerrahiden proteze geçiş

| Durum | Yer |
|---|---|
| Dikişli başlık, dikiş alınmadı (en çok 30 gün) | Cerrahi (Dikiş Alımı) |
| Dikişli başlık, dikiş alındı | Protez (ölçü bekliyor) |
| Dikişsiz başlık | Protez (ölçü bekliyor) |
| Bütün dişlerinde başlık ameliyatta takılmış implant, iyileşme süresi doldu | Protez (ölçü bekliyor) |
| Başlığı açılmamış implant | Cerrahi (Üst Yapı Zamanı) |
| Protezi çıkan dişte yeniden açılan başlık | Protez (yeniden takılacak) |

"Başlık Sonrası Ölçü" cerrahi görevi kalkar. Cerrahi takibinden çıkarılan hastanın o tarihe kadarki başlıkları
protez listesine de girmez.

## Protez listesi

Satır hastadır, altında işleri (vakaları) sıralanır. Listeler birbirini dışlamaz:

- **Randevu Verilecek** (varsayılan): işi labda ya da laba gidecek değil ve randevusu yok; en uzun bekleyen üstte.
- **Ölçü Bekleyen:** henüz ölçüsü alınmamış iş.
- **Laba Gidecek**, **Labda:** lab hareketlerinden.
- **Randevulu:** ileri tarihli protez randevusu var.
- **Teslim Edilen:** son 30 günde teslim edilenler.
- **Tümü.**

Tür filtresi: Hepsi / İmplant Üstü / Diş Destekli / Hareketli. Son hareketi 60 günden eski ve randevusuz iş
"Hareketsiz" etiketi alır. Teslim edilmiş ama çıkmış (desimantasyon) protez yeniden açık iş sayılır.

Randevu eşleştirme: MacroDental'dan gelen serbest metin ("metal prova") işlem adına çevrilir. İşlemi
anlaşılamayan randevu ("Randevu") hastanın işlerini randevulu sayar ve metniyle gösterilir. Başka bir işleme ait
olduğu belli olan randevu (dolgu, kanal) saymaz, satırda bilgi olarak yazılır.

Ana sayfada "Protez Takibi" kartı randevu verilecekleri gösterir.

## Kod

- `src/lib/cerrahi.js`: başlık görevi yerine `protezIsleri` üretir.
- `src/lib/protezTakip.js`: saf liste hesabı (yeni).
- `src/lib/api.js` `getProtezData`; `src/components/ProtezTab.jsx`, `ProtezTakipKarti.jsx`, `ProtezShared.jsx`.
