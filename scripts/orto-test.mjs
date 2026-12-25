// Orto takip ve ödeme kartı hesaplarının testi.  Kullanım: node scripts/orto-test.mjs
import assert from 'node:assert/strict';
import { aralikEkle, buildOrtoListe, hesaplaOrtoDurum, ORTO_ISLEM } from '../src/lib/orto.js';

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
// Sistemden önce ödenen 30.000 (orto_devir) borçtan düşer ama hekim payı yazmaz
assert.deepEqual([p.hekimToplam, p.hekimOdenen, p.hekimBugun], [42000, 6000, 6000]);
assert.equal(d({ kart: kart({ primYuzde: null }), payments: [odeme(10000)] }).hekimBugun, null);
// Eksi tutarlı satır ödeneni düşürmez (ödeme kartıyla aynı)
assert.equal(d({ kart: kart(), payments: [odeme(0, 1000), odeme(-500)] }).odenen, 0);

// Uzak randevu gecikmiş kontrolü gizlemez; kontrol penceresindeki randevu gizler
assert.equal(d({ kart: gec, appointments: [randevu('2027-03-11')] }).takip, 'gecmis');
assert.equal(d({ kart: gec, appointments: [randevu('2027-03-11')] }).randevuKontrolDisi, true);
assert.equal(d({ kart: gec, appointments: [randevu('2026-12-20')] }).takip, 'randevulu');
const tamirRandevu = { ...randevu('2026-12-15'), islem: ORTO_ISLEM.tamir };
assert.equal(d({ kart: gec, appointments: [tamirRandevu] }).takip, 'gecmis');

// Çene bazlı pekiştirme kayıtlardan türetilir
const ust = 'Üst Çene';
const alt = 'Alt Çene';
const essix = (tarih, islem, disNo) => rec(tarih, islem, { disNo });
const pek = kart({ asama: 'pekistirme', pekistirmeBaslangic: '2026-11-01' });
const olcu = d({ kart: pek, records: [essix('2026-12-01', ORTO_ISLEM.essixOlcu, ust)] });
assert.deepEqual([olcu.pekistirmeUst, olcu.pekistirmeAlt, olcu.plakBekliyor], ['essix_olcu', '', true]);
assert.equal(olcu.plakBeklemeGun, 10);
// Teslim işlenince bekleme biter; alt çene etkilenmez
const teslim = d({
  kart: pek,
  records: [essix('2026-12-01', ORTO_ISLEM.essixOlcu, ust), essix('2026-12-08', ORTO_ISLEM.essixTeslim, ust), essix('2026-12-01', ORTO_ISLEM.essixOlcu, alt)],
});
assert.deepEqual([teslim.pekistirmeUst, teslim.pekistirmeAlt, teslim.plakBekliyor], ['essix', 'essix_olcu', true]);
// Geriye dönük girilen eski ölçü, yeni teslimi ezmez
const geriye = d({ kart: pek, records: [essix('2026-12-08', ORTO_ISLEM.essixTeslim, ust), essix('2026-12-01', ORTO_ISLEM.essixOlcu, ust)] });
assert.equal(geriye.pekistirmeUst, 'essix');
// Kayıt yoksa kart değeri geçerli
assert.equal(d({ kart: kart({ pekistirmeUst: 'essix_olcu' }) }).pekistirmeUst, 'essix_olcu');
// Karttaki elle düzeltme kayıttan yeniyse geçerli
assert.equal(
  d({ kart: { ...pek, pekistirmeUst: 'tel', pekistirmeUstTarih: '2026-12-10' }, records: [essix('2026-12-01', ORTO_ISLEM.essixOlcu, ust)] }).pekistirmeUst,
  'tel'
);
// "Tüm Çene" iki çeneyi birden günceller; bıraktı hastası plak beklemez
const tum = d({ kart: kart({ asama: 'birakti' }), records: [essix('2026-12-01', ORTO_ISLEM.essixOlcu, 'Tüm Çene (Alt + Üst)')] });
assert.deepEqual([tum.pekistirmeUst, tum.pekistirmeAlt, tum.plakBekliyor], ['essix_olcu', 'essix_olcu', false]);
// Bitti hastasında da Essix ölçüsü bekleyen görünür
assert.equal(d({ kart: kart({ asama: 'bitti' }), records: [essix('2026-12-01', ORTO_ISLEM.essixOlcu, alt)] }).plakBekliyor, true);

// Pekiştirmede ay ve son kontrol pekiştirme başlangıcından sayılır
const eskiPek = d({ kart: kart({ asama: 'pekistirme', baslangicTarihi: '2024-01-10', pekistirmeBaslangic: '2026-11-20', kontrolAraligi: '3a' }) });
assert.deepEqual([eskiPek.kacinciAy, eskiPek.sonKontrol, eskiPek.takip], [1, '2026-11-20', 'normal']);

// Tek çene sökümü: diğer çenede tel varken "söküm var, aşama aktif" uyarısı çıkmaz; iki çene sökülünce çıkar
const sokum = (disNo) => rec('2026-12-05', ORTO_ISLEM.sokum, { disNo });
assert.equal(d({ kart: kart(), records: [sokum(ust)] }).sokumVar, false);
assert.equal(d({ kart: kart(), records: [sokum(ust), sokum(alt)] }).sokumVar, true);
assert.equal(d({ kart: kart(), records: [sokum('')] }).sokumVar, true);
assert.equal(d({ kart: kart({ cene: 'ust' }), records: [sokum(ust)] }).sokumVar, true);

// Liste: Türkçe büyük/küçük harf eşleşmesi, sıralama, kartı olmayan hastaya otomatik kart
const liste = buildOrtoListe({
  todayIso: today,
  kartlar: [kart({ hasta: 'B', sonKontrol: '2026-12-01' }), kart({ sonKontrol: '2026-10-01' })],
  records: [{ ...rec('2026-11-20'), hasta: 'AYŞE IŞIK' }, { ...rec('2026-11-20'), hasta: 'Can' }],
});
assert.equal(liste.items.find((i) => i.hasta === 'Ayşe Işık').sonKontrol, '2026-11-20');
assert.deepEqual(liste.items.filter((i) => i.otomatik).map((i) => [i.hasta, i.asama, i.sonKontrol]), [['Can', 'aktif', '2026-11-20']]);

// Ödeme kartı hesapları: src/lib/__tests__/paymentCard.test.js (npm test)
console.log('✓ Orto testleri geçti');
