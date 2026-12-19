# Ödeme ve Prim Hesapları Birim Test Raporu

Uygulama kodu değiştirilmeden yazılan birim testlerin (`src/lib/__tests__/`) ortaya çıkardığı hatalar aşağıdadır. İlgili testler `it.fails` ile işaretlenmiştir.

## Bulunan Hatalar

### 1. Yarım kuruş yuvarlama hatası (`roundCurrency`, `hesaplaOrtoPrim`, `round2`)
- **Dosyalar:** `src/lib/paymentCard.js:66-69`, `src/lib/procedureCatalog.js:50-51`, `src/lib/odemeTakip.js:8`, `src/lib/orto.js:123`
- **Belirti:** `Math.round(val * 100) / 100` ifadesi IEEE 754 kayan nokta temsili nedeniyle bazı yarım kuruşları aşağı yuvarlıyor (`roundCurrency(1.005) === 1`, `roundCurrency(10.075) === 10.07`, `hesaplaOrtoPrim(10.05, 10) === 1`), bazılarında ise yukarı yuvarlıyor (`2.675 → 2.68`).
- **Testler:** `paymentCard.test.js` (`roundCurrency`), `primVeMaliyet.test.js` (`hesaplaOrtoPrim`).

### 2. `hesaplaOrtoPrim` negatif sıfır (`-0`) üretiyor
- **Dosya:** `src/lib/procedureCatalog.js:50-51`
- **Belirti:** `hesaplaOrtoPrim(-0.001, 55)` sonucu `0` yerine `-0` dönüyor (`roundCurrency` içindeki `num === 0 ? 0 : num` koruması yok).
- **Test:** `primVeMaliyet.test.js` (`hesaplaOrtoPrim -0 üretmez`).

### 3. `formatTL` sayısal olmayan metinde `"NaN ₺"` üretiyor
- **Dosya:** `src/lib/utils.js:28-30`
- **Belirti:** `Number(num || 0)` ifadesinde `num = 'abc'` truthy olduğu için `Number('abc')` → `NaN` oluyor ve `"NaN ₺"` dönüyor.
- **Test:** `utils.test.js` (`formatTL`).

### 4. `addMinutesToTime` sıfır dakika eklendiğinde 30 dakika ekliyor
- **Dosya:** `src/lib/utils.js:104-109`
- **Belirti:** `(Number(addMins) || 30)` ifadesi `addMins = 0` verildiğinde `0` falsy olduğu için `30` kullanıyor (`addMinutesToTime('10:00', 0) === '10:30'`).
- **Test:** `utils.test.js` (`addMinutesToTime 0 dakika eklediğinde saati değiştirmez`).

### 5. `minutesToTime` negatif dakikalarda geçersiz saat metni üretiyor
- **Dosya:** `src/lib/utils.js:98-102`
- **Belirti:** Negatif girdi normalize edilmediği için `minutesToTime(-15)` sonucu `"-1:-15"` dönüyor.
- **Test:** `utils.test.js` (`minutesToTime negatif dakikada geçerli HH:MM üretir`).

### 6. `malzemeBedeli` Membran için `birimUcret` tanımsızsa `NaN` üretiyor
- **Dosya:** `src/lib/cerrahi.js:641-646`
- **Belirti:** `kemikTozuBedeli` tarafı `(Number(birimFiyat) || 0)` ile korunurken, `Membran` kolu doğrudan `ekIslemAdedi(e) * birim` çarpımı yaptığı için `birimUcret` `undefined` döndüğünde `NaN` üretiyor.
- **Test:** `primVeMaliyet.test.js` (`malzemeBedeli birimUcret tanımsız döndüğünde NaN üretmez`).

### 7. `hesaplaOrtoDurum` negatif ödeme tutarını sıfırlamıyor (`paymentCard.js` ile tutarsız)
- **Dosya:** `src/lib/orto.js:227`
- **Belirti:** `computePaymentCardLedger` (`src/lib/paymentCard.js:133`) negatif `tutar` değerlerini `Math.max(0, Number(p?.tutar) || 0)` ile sıfırlarken, `hesaplaOrtoDurum` doğrudan topluyor; negatif ödeme satırı geldiğinde iki ekran farklı ödenen ve kalan bakiye gösteriyor.
- **Test:** `primVeMaliyet.test.js` (`hesaplaOrtoDurum negatif ödeme tutarını 0 sayar`).
