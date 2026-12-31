import { describe, it, expect } from 'vitest';
import { haftaBasi, haftaBasligi, sonUzmanHaftasi, uzmanHaftasi } from '../uzmanHaftasi.js';

const doctors = [
  { id: 'genel', adSoyad: 'Deneme Hekim', uzmanlik: 'Genel Diş Hekimi', aktif: true },
  { id: 'cerrah', adSoyad: 'Deneme Cerrah', uzmanlik: 'Ağız, Diş ve Çene Cerrahisi', aktif: true },
  { id: 'orto', adSoyad: 'Deneme Ortodontist', uzmanlik: 'Ortodonti', aktif: true },
];
let sira = 0;
const kayit = (doktorId, tarih, hasta, islem, adet = 1, ek = {}) => ({
  id: `k${(sira += 1)}`, doktorId, tarih, hasta, islem, adet, disNo: '', saat: '10:00', not: '', ...ek,
});
const odeme = (tarih, tutar, ek = {}) => ({
  id: `o${(sira += 1)}`, tarih, tarihBitis: '', hasta: 'Hasta A', tutar, ortoTur: 'orto', odemeYontemi: 'Nakit', ...ek,
});
const HAFTA = '2027-01-04'; // pazartesi

describe('hafta', () => {
  it('pazartesi başlar, pazar biter', () => {
    expect(['2027-01-04', '2027-01-09', '2027-01-10', '2027-01-11'].map(haftaBasi)).toEqual([
      '2027-01-04', '2027-01-04', '2027-01-04', '2027-01-11',
    ]);
  });
  it('başlık ay ve yıl geçişini yazar', () => {
    expect(haftaBasligi('2027-01-04')).toBe('4 – 10 Ocak 2027');
    expect(haftaBasligi('2026-12-28')).toBe('28 Aralık – 3 Ocak 2027');
  });
});

describe('uzmanHaftasi', () => {
  const kayitlar = [
    kayit('cerrah', '2027-01-09', 'Hasta A', 'İmplant Yerleştirme', 6),
    kayit('cerrah', '2027-01-09', 'Hasta B', 'İmplant Yerleştirme', 4),
    kayit('cerrah', '2027-01-09', 'Hasta B', 'Kemik Grefti'),
    kayit('cerrah', '2027-01-09', 'hasta a', 'İyileşme Başlığı', 12),
    kayit('cerrah', '2027-01-11', 'Hasta C', 'İmplant Yerleştirme', 3), // sonraki hafta
    kayit('cerrah', '2027-01-09', 'Hasta D', 'İmplant Yerleştirme', 3, { not: '[Anamnez]' }),
    kayit('cerrah', 'Belirsiz', 'Hasta E', 'İmplant Yerleştirme', 3),
    kayit('genel', '2027-01-09', 'Hasta F', 'Dolgu', 5),
    kayit('orto', '2027-01-08', 'Hasta G', 'Ortodontik Aylık Kontrol / Aktivasyon'),
  ];
  const odemeler = [
    odeme('2027-01-08', 5000),
    odeme('2027-01-09', 2500, { odemeYontemi: 'Kart' }),
    odeme('2027-01-08', 40000, { ortoTur: 'orto_devir' }), // sistemden önce ödenen
    odeme('2027-01-08', 900, { ortoTur: '' }), // orto dışı
    odeme('2027-01-01', 700, { tarihBitis: '2027-01-31' }), // aralığı haftaya sığmıyor
    odeme('2027-01-11', 800),
  ];
  const [cerrah, orto, ...diger] = uzmanHaftasi({ doctors, kayitlar, odemeler, hafta: HAFTA });

  it('yalnızca uzmanları getirir', () => {
    expect([cerrah.doktor.id, orto.doktor.id, diger.length]).toEqual(['cerrah', 'orto', 0]);
  });
  it('cerrahın haftalık işini türüne göre sayar; para göstermez', () => {
    expect(cerrah.isler).toEqual([{ ad: 'İmplant', adet: 10 }, { ad: 'Greft', adet: 1 }, { ad: 'İyileşme Başlığı', adet: 12 }]);
    expect(cerrah).toMatchObject({ orto: false, islemSayisi: 23, hastaSayisi: 2, tahsilat: 0, odemeSayisi: 0 });
    expect(cerrah.gunler.map((g) => [g.gun, g.hastalar.map((h) => h.kayitlar.length)])).toEqual([['2027-01-09', [2, 2]]]);
  });
  it('ortodontistin işini ve o hafta alınan orto ödemesini toplar', () => {
    expect(orto).toMatchObject({ orto: true, islemSayisi: 1, hastaSayisi: 1, tahsilat: 7500, odemeSayisi: 2 });
    expect(orto.yontemler).toEqual([{ yontem: 'Nakit', toplam: 5000 }, { yontem: 'Kart', toplam: 2500 }]);
    expect(orto.odemeGunleri.map((g) => [g.gun, g.toplam])).toEqual([['2027-01-08', 5000], ['2027-01-09', 2500]]);
  });
  it('boş haftada kart durur, pasif uzman düşer', () => {
    const bos = uzmanHaftasi({ doctors: [...doctors, { id: 'eski', uzmanlik: 'Ortodonti', aktif: false }], kayitlar, odemeler, hafta: '2025-01-06' });
    expect(bos.map((u) => [u.doktor.id, u.islemSayisi, u.odemeSayisi])).toEqual([['cerrah', 0, 0], ['orto', 0, 0]]);
  });
  it('kaydı olan son haftayı bulur', () => {
    expect(sonUzmanHaftasi({ doctors, kayitlar, odemeler })).toBe('2027-01-11');
    expect(sonUzmanHaftasi({ doctors })).toBe('');
  });
});
