# İmplant aylık kontrolü ve kontrol filmleri: tasarım

İstek: 2026-12-31 (Egemen): İmplant takılan hastalar aylık kontrole çağrılıyor. Kemik tozu yoksa 3 ay, varsa 6 ay
bekleniyor. Aylık kontrol hatırlatılsın, kontrol filmleri rahat takip edilsin.

## Amaç
Hiçbir hastanın aylık kontrolü atlanmasın; implantın filmleri aydan aya yan yana görülebilsin. Kimse ayrıca düğmeye
basmak zorunda kalmasın: her kontrolde film çekildiği için film gelince kontrol kendiliğinden kapansın.

## Bugünkü durum
- Aylık kontrol, dikiş ve üst yapı zamanı işlem kayıtlarından hesaplanıyor (`src/lib/cerrahi.js`); ana sayfada ve
  Cerrahi sekmesinde görünüyor. Randevu, WhatsApp ve "Kontrol Yapıldı" düğmeleri var.
- Filmler bu hesaba girmiyor: film gelse de kontrol açık kalıyor.
- Kemik tozlu hastada kontrol 4,5. ayda kesiliyor.

## Kullanıcının kararları
1. Kemik tozu yoksa 3 ay, varsa 6 ay beklenir; bu sürede ayda bir kontrol vardır.
2. Film, kontrolü kendiliğinden kapatır. Kontrol gününden 7 günden daha erken çekilen film kapatmaz.
3. Her kontrolde film çekilir; filmsiz kapatılan kontrolde "film eksik" uyarısı çıkar.
4. Elle müdahale her zaman mümkündür.
5. Durum film tarihinden anlık hesaplanır (Yaklaşım 1).
6. Başlığı ameliyatta takılan implantta 1. ölçü işlemi ya da randevusu girilince kontrol takibi bırakılır. Başlığı
   takılmamış implantta iyileşme başlığı işlemi ya da randevusu girilince bırakılır ve başlık süresi beklenir.
   İşlem ya da randevu silinirse takip geri başlar.

## Kurallar

### Süre
- Kemik tozu, membran ya da sinüs lifting yapılan implantta süre 6 aydır (4,5 ay kalkar), diğerlerinde 3 aydır.
  Yalnızca greft yapılan hastada implant zamanı da 6 aydır. Elle girilen üst yapı tarihi bunların önüne geçer.
- Hastada süresi farklı implantlar varsa kontroller, üst yapısı başlamamış son implantın süresi dolana kadar sürer.

### Kontrol günü
- İlk kontrol ameliyattan 1 ay, sonrakiler son kontrolden 1 ay sonradır. Dikiş alımı kontrol gününü ertelemez.
- Süre sonuna denk gelen ya da sonrasına kalan kontrol ayrıca çıkmaz; yerini "Üst Yapı Zamanı" alır.
- Dikiş görevi açıkken kontrol hatırlatması gösterilmez, ama o arada gelen film yine kurala göre değerlendirilir.

### Hangi film kontrolü kapatır
| Film | Sonuç |
|---|---|
| Ameliyat günü çekilen | Ameliyat filmi: karşılaştırmanın başlangıcı |
| Kontrol gününden 7 günden daha erken | Ara film: kontrol açık kalır |
| Kontrol gününe 7 gün kala ya da sonra | Kontrol kapanır; sonraki kontrol film tarihinden 1 ay sonra |
| Süre dolduktan sonra | Süre sonu filmi: sırada görünür, üst yapı görevini kapatmaz |

- Panoramik, periapikal ve CBCT kendiliğinden sayılır. Bitewing ve fotoğraf yalnızca elle sayılır.
  Konsültasyon kağıdı hiç gösterilmez.
- Periapikalde diş numarası yazıyorsa ve hiçbiri beklenen implantın dişi değilse kontrolü kapatmaz.
- Aynı gün çekilen filmler tek kontroldür.
- İşlem günü çekilen filmler işlemin öncesi ve sonrasıdır, günde tek film sayılır (2027-01-01): ameliyat gününde son
  film, ölçü / söküm gününde işlemden önceki ilk film. Öteki film şeride ve karşılaştırmaya girmez.
- İyileşme başlığı gününde birden çok film varsa implantı ararken çekilmiştir, hiçbiri sayılmaz (2027-01-01). O günün
  tek filmi sayılır.
- Bütün implantların takibi bittikten sonraki filmler (protez aşaması) takip filmi değildir.
- Onay bekleyen film, hasta kartına bağlanana kadar kontrolü kapatmaz.

### Takibin bırakılması ve geri başlaması
| İmplant | Takibi bırakan işlem / randevu | Sonra |
|---|---|---|
| Başlığı ameliyatta takıldı | 1. ölçü | Protez takibi |
| Başlığı takılmadı | İyileşme başlığı | Başlık süresi beklenir, sonra 1. ölçü |

- Bırakılınca hem aylık kontrol hem "Üst Yapı Zamanı" hatırlatması kalkar. Film şeridi görünmeye devam eder.
- 1. ölçüden sonraki implant üstü adımlar da (2. ölçü, prova, teslim) takibi bırakır. Başlığı takılmamış implanta
  doğrudan ölçü girilirse yine bırakılır.
- Diş diş uygulanır: bir implanta ölçü girilince ötekilerin kontrolü sürer. Randevuda diş numarası yoksa hastanın
  bekleyen bütün implantları için geçerlidir.
- Yalnızca bugünkü ya da ileri tarihli, "Planlandı" durumundaki randevu takibi bırakır. Randevu silinir, iptal edilir
  ya da günü geçtiği halde işlemi girilmezse takip kendiliğinden geri başlar.
- Takip kaldığı yerden sürer: arada kontrol günü geçtiyse kontrol gecikmiş görünür.
- **Başlık süresi:** başlığın takıldığı günden sonra 10 gün (Egemen onayladı). Bu sürede 1. ölçü için "randevu
  verilecek" uyarısı çıkmaz. Dikiş atıldıysa dikiş alımı hatırlatması bugünkü gibi 7-10. günde çıkar.

### Film eksik
- "Kontrol Muayenesi" kaydı kontrolü tarihine bakılmadan kapatır. Kaydın 7 gün öncesi ile 7 gün sonrası arasında
  sayılabilir film yoksa kontrol "film eksik" görünür. Film sonradan gelirse uyarı kalkar, ikinci kontrol oluşmaz.
- Uyarı hasta kartında ve Cerrahi sekmesinde çıkar; hastayı yeniden çağırmaz.

### Elle müdahale
- **Kontrol say:** ara filmi ya da türü sayılmayan filmi kontrol yapar.
- **Sayma:** filmin kapattığı kontrolü yeniden açar.
- **Otomatiğe dön:** elle verilen kararı kaldırır.
- **Tarihi değiştir:** sıradaki kontrol gününü belirler (mevcut alan).
- **Filmsiz kapat:** mevcut "Kontrol Yapıldı" penceresi.
- **Takipten Çıkar:** mevcut düğme, bütün hatırlatmaları kapatır.
- Elle karar her zaman otomatik kuralın önüne geçer. Kontrol günü elle değiştirilince o ana kadarki filmlerin
  durumu da karar olarak saklanır; yeni tarih geçmiş kontrolleri değiştirmez.
- Doktor hesapları görür, değiştiremez (cerrahi takibinin geri kalanıyla aynı).

## Ekranlar
- **Hasta kartı, Cerrahi bölümü:** tarih sırasıyla film şeridi: ameliyat, ara filmler, kontroller, beklenen kontrol,
  süre sonu. Her filmde küçük resim, tarih, ameliyattan sonra geçen gün ve durum yazar.
- **Karşılaştırma:** şeritten iki film seçilince yan yana, telefonda alt alta açılır. Her film kendi yakınlaştırma ve
  ölçüm araçlarını korur (mevcut film görüntüleyici).
- **Cerrahi sekmesi:** "Aylık Kontrol" süzgeci kalır, "Film Eksik" süzgeci eklenir.
- **Ana sayfa:** mevcut takip satırları; film gelince satır kalkar.
- Şeridin ve karşılaştırmanın görünümü kod yazılmadan önce Gemini Neon ile kararlaştırılır.

## Teknik
- Hesap `cerrahi.js` içinde saf fonksiyondur. `getCerrahiData` filmlerin yalnızca listeleme alanlarını okur; tam
  boy görsel istenince yüklenir.
- Yeni tablo `implant_film_kararlari`: `film_id` (tekil, film silinince silinir), `karar` (`say` / `sayma`).
  Klinikteki hesaplar okur, yalnızca yönetici yazar. Tam yedeklemeye ve geri yüklemeye eklenir.
- Tablo yoksa ya da okunamazsa otomatik kural çalışır, elle karar düğmeleri gizlenir.
- Film eklenince, onaylanınca, düzenlenince, silinince ya da taşınınca cerrahi verisi yenilenir.
- Hasta bilgilendirme formundaki "en az 4,5 ay, genellikle 6 ay" ifadesi "6 ay" olur; ilk kontrol
  tarihi de dikişten değil ameliyattan 1 ay sonrası yazılır.
- Canlıya SQL uygulanmadan önce tam yedek alınır, erişim kuralları geri alınan işlemle (ROLLBACK) denenir.
- Güncellenmemiş EXE ve APK eski davranışı sürdürür, veriyi bozmaz.

## Yaklaşımlar
1. **Film tarihinden anlık hesap (seçilen):** film silinir, tarihi düzelir ya da taşınırsa takip kendiliğinden düzelir.
   Filmle kapanan kontrol işlem listesinde ayrı satır olmaz.
2. Film gelince otomatik "Kontrol Muayenesi" kaydı: işlem listesinde görünür, ama yanlış eşleşen film yanlış kayıt
   bırakır ve kayda hekim gerekir.
3. Ameliyat günü bütün kontrol randevularını açmak: hasta geç gelince sonraki tarihler elle düzeltilir.

## Testler
- Kontrol gününden 8 gün önceki film kapatmaz, 7 gün önceki kapatır; geç film sonraki kontrolü kendi tarihinden kurar.
- 3 ve 6 aylık süre; aynı hastada karışık süre; elle verilen üst yapı tarihi.
- Dikiş alımı kontrol gününü değiştirmez; dikiş görevi açıkken gelen film sayılır.
- Başka dişin periapikali kapatmaz; diş numarasız periapikal kapatır.
- Say / sayma / otomatiğe dön; tarih elle değişince geçmiş kontroller aynı kalır.
- Filmsiz kontrol "film eksik" verir; 7 gün içinde gelen film uyarıyı kaldırır ve ikinci kontrol oluşturmaz.
- Film silinince ya da başka hastaya taşınınca kontrol yeniden açılır.
- Başlıklı implantta 1. ölçü, başlıksızda iyileşme başlığı: işlem de randevu da takibi bırakır; silinince, iptal
  edilince ya da randevunun günü işlemsiz geçince takip geri başlar.
- İki implanttan birine ölçü girilince ötekinin kontrolü sürer; diş numarasız randevu ikisini de bırakır.
- Başlık süresi dolmadan 1. ölçü uyarısı çıkmaz, dolunca çıkar; dikiş alımı hatırlatması etkilenmez.

## Kapsam dışı
Otomatik WhatsApp gönderimi (mesaj bugünkü gibi elle gönderilir), filmden yapay zekâ ile kemik ölçümü, geçmiş
hastaların eksik kontrollerini tamamlamak.
