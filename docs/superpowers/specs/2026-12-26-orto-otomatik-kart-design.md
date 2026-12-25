# Orto: kendiliğinden açılan kart

Onay: 2026-12-26 (kullanıcı). Amaç: geçmişi bilinmeyen orto hastası da kart açılmadan takip edilsin.

## Kurallar
- Orto işlemi ya da orto randevusu (iptal ve gelmedi dahil) olan, kartı açılmamış her hasta listeye otomatik girer.
  Yalnız [Anamnez] kaydı olan hasta girmez. Kart veritabanına yazılmaz, her yüklemede türetilir.
- Aşama yalnız kanıttan yazılır: takma / kontrol / tamir → aktif; söküm ve pekiştirme → pekiştirme;
  plak ölçüsü ya da planlı takma → başlamaya hazır; muayene → ilk muayene; başkası → "Aşama Belirsiz".
- Eksikler: takılı tedavi, çene (braket kaydında çene yazmıyorsa), başlangıç. Kaydedilmiş kartlar için de hesaplanır.
  Anlaşılan ücret eksik sayılmaz (kontrol başına ödeyen hasta olabilir), listede "Ücret girilmemiş" görünür.
- Seans penceresi yalnız eksik olanı sorar; hepsi isteğe bağlıdır. Seans kaydedilince kart veritabanına yazılır.
  Kayıttan okunan bilgi karta kopyalanmaz: kayıt düzelirse kart da düzelir.
- Takipten çıkarmak için aşama "Bitti" / "Bıraktı" yapılır.
- Eski MacroDental yedeği gelince geçmiş ayrıca ele alınır.

## Kod
`src/lib/orto.js` (otomatikOrtoKartlari, ortoKayittanAsama, ortoEksikYama), `src/lib/ortoDonem.js` (ortoEksikleri),
`src/lib/api.js` (getOrtoData, ortoKartiYaz, saveOrtoSeans), OrtoSeansModal, OrtoKartModal, OrtoTab, OrtoPanel.
