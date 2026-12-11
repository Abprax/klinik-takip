// Orto takip ve ödeme kartı hesaplarının testi.  Kullanım: node scripts/orto-test.mjs
import assert from 'node:assert/strict';
import { aralikEkle, buildOrtoListe, hesaplaOrtoDurum, ORTO_ISLEM } from '../src/lib/orto.js';
import { createServer } from 'vite';

const today = '2026-12-11';
const kart = (x = {}) => ({
  hasta: 'Ayşe Işık', asama: 'aktif', tedaviTuru: 'metal', cene: 'cift', baslangicTarihi: '2026-06-01',
  sonKontrol: '', sonrakiKontrol: '', kontrolAraligi: '1a', primYuzde: 60, ...x,
});
const rec = (tarih, islem = ORTO_ISLEM.kontrol, x = {}) => ({ hasta: 'Ayşe Işık', tarih, islem, kategori: 'Ortodonti', not: '', ...x });
const d = (o) => hesaplaOrtoDurum({ todayIso: today, ...o });

// Tarih aritmetiği
assert.equal(aralikEkle('2026-01-31', '1a'), '2026-02-28');
assert.equal(aralikEkle('2026-12-11', '1a'), '2027-01-11');
assert.equal(aralikEkle('2026-12-25', '2h'), '2027-01-08');
assert.equal(aralikEkle('', '1a'), '');

// Geçen / yaklaşan / normal sınırları
assert.equal(d({ kart: kart({ sonKontrol: '2026-11-10' }) }).takip, 'gecmis');
assert.equal(d({ kart: kart({ sonKontrol: '2026-11-11' }) }).takip, 'yaklasan');
assert.equal(d({ kart: kart({ sonKontrol: '2026-11-14' }) }).takip, 'yaklasan');
assert.equal(d({ kart: kart({ sonKontrol: '2026-11-15' }) }).takip, 'normal');
assert.equal(d({ kart: kart({ baslangicTarihi: '' }) }).takip, 'belirsiz');

// Kontrol işlenince tarih ilerler; elle girilen eski tarih geçersiz kalır; kayıt silinince geri döner
const elle = kart({ sonKontrol: '2026-11-01', sonrakiKontrol: '2026-12-09', sonrakiKontrolBaz: '2026-11-01' });
assert.equal(d({ kart: elle }).sonrakiKontrol, '2026-12-09');
assert.equal(d({ kart: elle, records: [rec('2026-12-10')] }).sonrakiKontrol, '2027-01-10');
// Kontrol elle girilen tarihten erken yapıldıysa da yeni kontrolden hesaplanır
assert.equal(d({ kart: elle, records: [rec('2026-12-05')] }).sonrakiKontrol, '2027-01-05');
// Tamir ve muayene kontrolü ötelemez
assert.equal(d({ kart: kart({ sonKontrol: '2026-11-01' }), records: [rec('2026-12-10', ORTO_ISLEM.tamir)] }).takip, 'gecmis');

// Randevu
const randevu = (tarih, durum = 'Planlandı') => ({ hasta: 'Ayşe Işık', tarih, durum, baslangicSaati: '10:00', kategori: 'Ortodonti' });
const gec = kart({ sonKontrol: '2026-10-01' });
assert.equal(d({ kart: gec, appointments: [randevu('2026-12-15')] }).takip, 'randevulu');
assert.equal(d({ kart: gec, appointments: [randevu('2026-12-15', 'Gelmedi')] }).takip, 'gecmis');
assert.equal(d({ kart: gec, appointments: [randevu('2026-12-01')] }).takip, 'gecmis');

// Tel takılınca aşama kendiliğinden aktif olur; ön tedavide kontrol takibi yok
const on = kart({ asama: 'hazir', baslangicTarihi: '', tedaviTuru: '' });
assert.equal(d({ kart: on }).takip, '');
const takildi = d({ kart: on, records: [rec('2026-12-01', ORTO_ISLEM.estetik)] });
assert.deepEqual([takildi.asama, takildi.tedaviTuru, takildi.sonrakiKontrol], ['aktif', 'estetik', '2027-01-01']);
assert.equal(d({ kart: kart({ asama: 'bitti' }) }).takip, '');

// Ücret ve hekim payı (kullanıcının örneği: 100.000 anlaşma, %60)
const odeme = (tutar, toplamTutar = 0, ortoTur = 'orto', tarih = today) => ({ hasta: 'Ayşe Işık', tutar, toplamTutar, ortoTur, tarih });
const p = d({ kart: kart(), payments: [odeme(0, 100000), odeme(30000, 0, 'orto_devir'), odeme(10000), odeme(5000, 0, '')] });
assert.deepEqual([p.anlasilan, p.odenen, p.kalan, p.bugunOdenen], [100000, 40000, 60000, 10000]);
assert.deepEqual([p.hekimToplam, p.hekimOdenen, p.hekimBugun], [60000, 24000, 6000]);
assert.equal(d({ kart: kart({ primYuzde: null }), payments: [odeme(10000)] }).hekimBugun, null);

// Liste: Türkçe büyük/küçük harf eşleşmesi, sıralama, kartsız hasta
const liste = buildOrtoListe({
  todayIso: today,
  kartlar: [kart({ hasta: 'B', sonKontrol: '2026-12-01' }), kart({ sonKontrol: '2026-10-01' })],
  records: [{ ...rec('2026-11-20'), hasta: 'AYŞE IŞIK' }, { ...rec('2026-11-20'), hasta: 'Can' }],
});
assert.equal(liste.items.find((i) => i.hasta === 'Ayşe Işık').sonKontrol, '2026-11-20');
assert.deepEqual(liste.kartsizHastalar, ['Can']);

// Ödeme kartı: orto ücreti diğer tedavilerin toplamını gölgelememeli
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { computePaymentCardLedger } = await vite.ssrLoadModule('/src/lib/paymentCard.js');
  const L = (payments, recordsTotalUcret = 0) => computePaymentCardLedger({ payments, recordsTotalUcret });
  // Eski davranış aynı kalmalı
  assert.equal(L([{ toplamTutar: 49000, tutar: 20000 }], 5000).bakiye, 29000);
  assert.equal(L([{ toplamTutar: 0, tutar: 1000 }], 5000).bakiye, 4000);
  assert.equal(L([{ toplamTutar: 0, tutar: 1000 }]).missingTotalWarning, true);
  // Orto 100.000 + kart toplamı olmayan 5.000'lik dolgu kaydı = 105.000
  const l = L([{ toplamTutar: 100000, tutar: 0, ortoTur: 'orto' }, { toplamTutar: 0, tutar: 10000, ortoTur: 'orto' }], 5000);
  assert.deepEqual([l.effectiveTotal, l.bakiye, l.ortoToplam, l.ortoKalan, l.genelKalan], [105000, 95000, 100000, 90000, 5000]);
  assert.equal(l.rows[l.rows.length - 1].runningKalan, l.bakiye);
  const l2 = L([{ toplamTutar: 100000, tutar: 0, ortoTur: 'orto' }, { toplamTutar: 8000, tutar: 8000 }], 5000);
  assert.deepEqual([l2.effectiveTotal, l2.bakiye, l2.genelKalan], [108000, 100000, 0]);
} finally {
  await vite.close();
}
console.log('✓ Orto testleri geçti');
