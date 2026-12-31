import { describe, it, expect } from 'vitest';
import { isPrimsizCerrahi } from '../procedureCatalog.js';
import { CERRAHI_ISLEM, ondalikSayi, ekIslemAdedi, isSayimi } from '../cerrahi.js';
import { gunFarki, aralikEkle, hesaplaOrtoDurum } from '../orto.js';

describe('procedureCatalog — primsiz cerrahi', () => {
  it('isPrimsizCerrahi primsiz cerrahi kalemlerini tanır', () => {
    expect(isPrimsizCerrahi('Kemik Grefti')).toBe(true);
    expect(isPrimsizCerrahi('Membran')).toBe(true);
    expect(isPrimsizCerrahi('Kapalı Sinüs Lifting')).toBe(true);
    expect(isPrimsizCerrahi('Açık Sinüs Lifting')).toBe(true);
    expect(isPrimsizCerrahi('İmplant Yerleştirme')).toBe(true);
    expect(isPrimsizCerrahi('Çekim')).toBe(false);
    expect(isPrimsizCerrahi(null)).toBe(false);
  });
});

describe('cerrahi — yapılan işin sayımı', () => {
  it('ondalikSayi virgül/nokta ayrıştırır, <= 0 veya geçersizde 0 döner', () => {
    expect(ondalikSayi('0,5')).toBe(0.5);
    expect(ondalikSayi('1.25')).toBe(1.25);
    expect(ondalikSayi(0)).toBe(0);
    expect(ondalikSayi(-2)).toBe(0);
    expect(ondalikSayi('abc')).toBe(0);
    expect(ondalikSayi(null)).toBe(0);
  });

  it('ekIslemAdedi: kemik tozu 1, sinüs taraf başına, membran yazılan adet', () => {
    expect(ekIslemAdedi({ islem: CERRAHI_ISLEM.greft, adet: 5 })).toBe(1);
    expect(ekIslemAdedi({ islem: CERRAHI_ISLEM.acikSinus, disNo: '16, 17' })).toBe(1);
    expect(ekIslemAdedi({ islem: CERRAHI_ISLEM.acikSinus, disNo: '16, 26' })).toBe(2);
    // Dişler tarafı söylüyorsa elle yazılan adet geçersizdir
    expect(ekIslemAdedi({ islem: CERRAHI_ISLEM.acikSinus, disNo: '16', adet: 2 })).toBe(1);
    expect(ekIslemAdedi({ islem: CERRAHI_ISLEM.acikSinus, adet: '2' })).toBe(2);
    expect(ekIslemAdedi({ islem: CERRAHI_ISLEM.acikSinus })).toBe(1);
    expect(ekIslemAdedi({ islem: CERRAHI_ISLEM.tekMembran, adet: 2 })).toBe(2);
    expect(ekIslemAdedi({ islem: CERRAHI_ISLEM.tekMembran })).toBe(1);
  });

  it('isSayimi kısa adla ve klinik sırayla toplar', () => {
    const sayim = isSayimi([
      { islem: 'Sütür Atma', adet: 1 },
      { islem: 'Çekim', adet: 2 },
      { islem: 'İyileşme Başlığı', adet: 12 },
      { islem: CERRAHI_ISLEM.greft, adet: 1 },
      { islem: CERRAHI_ISLEM.membran, adet: 1 },
      // Eski kayıtta adet implant sayısıdır; dişler tek tarafı gösterdiği için tek sinüs sayılır
      { islem: CERRAHI_ISLEM.acikSinus, adet: 3, disNo: '15, 16, 17' },
      { islem: CERRAHI_ISLEM.kapaliSinus, adet: 2, disNo: '16, 26' },
      { islem: CERRAHI_ISLEM.implant, adet: 9 },
      { islem: CERRAHI_ISLEM.immediat, adet: 1 },
      { islem: 'Frenektomi', adet: 1 },
    ]);
    expect(sayim.map((s) => `${s.adet} ${s.ad}`)).toEqual([
      '10 İmplant', '3 Sinüs', '2 Greft', '1 Membran', '12 İyileşme Başlığı', '2 Çekim', '1 Frenektomi', '1 Dikiş',
    ]);
    expect(isSayimi()).toEqual([]);
  });
});

describe('orto — tarih yardımcıları ve finansal özet', () => {
  it('gunFarki ve aralikEkle tarih farkı ile hafta/ay eklemeyi hesaplar', () => {
    expect(gunFarki('2026-01-01', '2026-01-31')).toBe(30);
    expect(gunFarki('2026-01-31', '2026-01-01')).toBe(-30);
    expect(gunFarki('', '2026-01-01')).toBeNull();
    expect(gunFarki('2026-01-01', null)).toBeNull();

    expect(aralikEkle('2026-01-01', '2h')).toBe('2026-01-15');
    expect(aralikEkle('2026-01-31', '1a')).toBe('2026-02-28');
    expect(aralikEkle('2024-01-31', '1a')).toBe('2024-02-29');
    expect(aralikEkle('2026-01-01', 'gecersiz')).toBe('');
    expect(aralikEkle(null, '1a')).toBe('');
  });

  it('hesaplaOrtoDurum anlaşılan, ödenen, kalan, bugünkü ödemeyi hesaplar', () => {
    const r = hesaplaOrtoDurum({
      kart: { hasta: 'Ali', asama: 'aktif', kontrolAraligi: '1a' },
      payments: [
        { tarih: '2026-01-01', toplamTutar: 40000, tutar: 10000, ortoTur: 'orto_devir' },
        { tarih: '2026-03-01', toplamTutar: 0, tutar: 5000, ortoTur: 'orto' },
        { tarih: '2026-04-01', toplamTutar: 0, tutar: 2500.5, ortoTur: 'orto' },
        { tarih: '2026-04-01', toplamTutar: 1000, tutar: 1000 }, // orto dışı: dahil edilmez
      ],
      todayIso: '2026-04-01',
    });
    expect(r.anlasilan).toBe(40000);
    expect(r.odenen).toBe(17500.5);
    expect(r.kalan).toBe(22499.5);
    expect(r.bugunOdenen).toBe(2500.5);
    expect(r.sonOdeme).toBe('2026-04-01');
  });

  it('hesaplaOrtoDurum indirim ve fazla ödemeyi doğru hesaplar', () => {
    const r = hesaplaOrtoDurum({
      kart: { hasta: 'Ali', asama: 'aktif' },
      payments: [
        { tarih: '2026-01-01', toplamTutar: 20000, tutar: 15000, ortoTur: 'orto' },
        { tarih: '2026-02-01', toplamTutar: -6000, tutar: 0, ortoTur: 'orto' },
      ],
      todayIso: '2026-02-01',
    });
    expect(r.anlasilan).toBe(14000);
    expect(r.odenen).toBe(15000);
    expect(r.kalan).toBe(-1000);
  });

  // HATA: paymentCard.js negatif tutarı Math.max(0, ...) ile sıfırlarken orto.js sıfırlamıyor.
  it('hesaplaOrtoDurum negatif ödeme tutarını 0 sayar (paymentCard ile tutarlı)', () => {
    const r = hesaplaOrtoDurum({
      kart: { hasta: 'Ali', asama: 'aktif' },
      payments: [
        { tarih: '2026-01-01', toplamTutar: 10000, tutar: 0, ortoTur: 'orto' },
        { tarih: '2026-01-02', toplamTutar: 0, tutar: -500, ortoTur: 'orto' },
      ],
      todayIso: '2026-01-02',
    });
    expect(r.odenen).toBe(0);
    expect(r.kalan).toBe(10000);
  });
});
