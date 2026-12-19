import { describe, it, expect } from 'vitest';
import {
  monthStartIso,
  monthEndIso,
  isApproxPaymentDate,
  formatPaymentDateLabel,
  roundCurrency,
  unpackPaymentRowFields,
  packAciklamaWithFallbackToplam,
  sortPaymentsChronologicalAsc,
  computePaymentCardLedger,
  planItemTotal,
  computeRecommendedTotal,
  groupPlanItems,
  formatPlanItems,
  findPlanItemsAddedAfterTotal,
  buildSettlementItems,
  computeSettlement,
  buildSettlementRows,
  SETTLEMENT_LABELS,
} from '../paymentCard.js';

const TARIFE = [
  { islemAdi: 'Test Dolgu X', birimPrim: 300, hastaUcreti: 1000 },
  { islemAdi: 'Test İmplant X', birimPrim: 2000, hastaUcreti: 12500.5 },
  { islemAdi: 'Ortodontik Aylık Kontrol / Aktivasyon', birimPrim: 0, hastaUcreti: 1500 },
];

describe('monthStartIso / monthEndIso', () => {
  it('geçerli ay için ilk ve son günü döndürür', () => {
    expect(monthStartIso('2026-03')).toBe('2026-03-01');
    expect(monthEndIso('2026-03')).toBe('2026-03-31');
    expect(monthEndIso('2026-04')).toBe('2026-04-30');
  });

  it('şubat ayında artık yılı dikkate alır', () => {
    expect(monthEndIso('2024-02')).toBe('2024-02-29');
    expect(monthEndIso('2026-02')).toBe('2026-02-28');
    expect(monthEndIso('2100-02')).toBe('2100-02-28');
  });

  it('geçersiz / boş / null girdide boş string döndürür', () => {
    for (const v of [null, undefined, '', '2026-3', '2026-03-01', 'abc']) {
      expect(monthStartIso(v)).toBe('');
      expect(monthEndIso(v)).toBe('');
    }
  });
});

describe('isApproxPaymentDate', () => {
  it('bitiş başlangıçtan sonra ise yaklaşık tarihtir', () => {
    expect(isApproxPaymentDate({ tarih: '2026-01-01', tarihBitis: '2026-01-31' })).toBe(true);
  });

  it('bitiş yok, eşit, önce veya geçersiz ise yaklaşık değildir', () => {
    expect(isApproxPaymentDate({ tarih: '2026-01-01' })).toBe(false);
    expect(isApproxPaymentDate({ tarih: '2026-01-01', tarihBitis: '2026-01-01' })).toBe(false);
    expect(isApproxPaymentDate({ tarih: '2026-02-01', tarihBitis: '2026-01-31' })).toBe(false);
    expect(isApproxPaymentDate({ tarih: '2026-01-01', tarihBitis: '31.01.2026' })).toBe(false);
    expect(isApproxPaymentDate(null)).toBe(false);
    expect(isApproxPaymentDate(undefined)).toBe(false);
  });
});

describe('formatPaymentDateLabel', () => {
  it('tek tarihi GG.AA.YYYY biçiminde gösterir', () => {
    expect(formatPaymentDateLabel({ tarih: '2026-01-05' })).toBe('05.01.2026');
  });

  it('tam ay aralığını ay adıyla gösterir', () => {
    expect(formatPaymentDateLabel({ tarih: '2026-01-01', tarihBitis: '2026-01-31' })).toBe('Ocak 2026');
    expect(formatPaymentDateLabel({ tarih: '2026-01-01', tarihBitis: '2026-03-31' })).toBe('Oca–Mar 2026');
    expect(formatPaymentDateLabel({ tarih: '2025-11-01', tarihBitis: '2026-02-28' })).toBe('Kas 2025 – Şub 2026');
  });

  it('tam ay olmayan aralığı iki tarih olarak gösterir', () => {
    expect(formatPaymentDateLabel({ tarih: '2026-01-02', tarihBitis: '2026-02-15' })).toBe(
      '02.01.2026 – 15.02.2026'
    );
  });

  it('boş / null satırda boş string döndürür', () => {
    expect(formatPaymentDateLabel({})).toBe('');
    expect(formatPaymentDateLabel(null)).toBe('');
  });
});

describe('roundCurrency', () => {
  it('kuruş hassasiyetinde yuvarlar', () => {
    expect(roundCurrency(10.234)).toBe(10.23);
    expect(roundCurrency(10.236)).toBe(10.24);
    expect(roundCurrency(0.1 + 0.2)).toBe(0.3);
    expect(roundCurrency(1999.999)).toBe(2000);
  });

  it('negatif tutarları yuvarlar', () => {
    expect(roundCurrency(-10.236)).toBe(-10.24);
    expect(roundCurrency(-0.1 - 0.2)).toBe(-0.3);
  });

  it('-0 üretmez', () => {
    expect(Object.is(roundCurrency(-0.001), 0)).toBe(true);
    expect(Object.is(roundCurrency(-0), 0)).toBe(true);
  });

  it('sayısal string kabul eder, geçersiz girdide 0 döner', () => {
    expect(roundCurrency('12.345')).toBe(12.35);
    expect(roundCurrency(null)).toBe(0);
    expect(roundCurrency(undefined)).toBe(0);
    expect(roundCurrency('abc')).toBe(0);
    expect(roundCurrency(NaN)).toBe(0);
  });

  // HATA: kayan nokta temsili yüzünden yarım kuruş aşağı yuvarlanıyor (1.005 * 100 = 100.49999...).
  it.fails('yarım kuruşu yukarı yuvarlar (1.005 → 1.01)', () => {
    expect(roundCurrency(1.005)).toBe(1.01);
  });

  it.fails('yarım kuruşu yukarı yuvarlar (10.075 → 10.08)', () => {
    expect(roundCurrency(10.075)).toBe(10.08);
  });

  it('bazı yarım kuruşlar doğru yuvarlanıyor (tutarsızlık kanıtı)', () => {
    expect(roundCurrency(2.675)).toBe(2.68);
    expect(roundCurrency(1.115)).toBe(1.12);
  });
});

describe('unpackPaymentRowFields / packAciklamaWithFallbackToplam', () => {
  it('yerel toplam_tutar sütununu kullanır', () => {
    expect(unpackPaymentRowFields({ toplam_tutar: 1500.456, aciklama: 'Peşinat' })).toEqual({
      toplamTutar: 1500.46,
      aciklama: 'Peşinat',
    });
  });

  it('sütun 0 ise açıklamadaki fallback işaretçisinden okur ve işaretçiyi temizler', () => {
    expect(unpackPaymentRowFields({ toplam_tutar: 0, aciklama: 'Anlaşma\n<!--TOPLAM:25000.5-->' })).toEqual({
      toplamTutar: 25000.5,
      aciklama: 'Anlaşma',
    });
  });

  it('negatif (indirim) işaretçisini okur', () => {
    expect(unpackPaymentRowFields({ aciklama: '<!--TOPLAM:-750-->' })).toEqual({ toplamTutar: -750, aciklama: '' });
  });

  it('birden fazla işaretçide sonuncusu geçerlidir', () => {
    const r = unpackPaymentRowFields({ aciklama: 'a\n<!--TOPLAM:100-->\n<!--TOPLAM:200-->' });
    expect(r.toplamTutar).toBe(200);
    expect(r.aciklama).toBe('a');
  });

  it('yerel sütun dolu ise işaretçiye bakmaz', () => {
    expect(unpackPaymentRowFields({ toplam_tutar: 300, aciklama: '<!--TOPLAM:999-->' }).toplamTutar).toBe(300);
  });

  it('boş / null satırda sıfır döner', () => {
    expect(unpackPaymentRowFields()).toEqual({ toplamTutar: 0, aciklama: '' });
    expect(unpackPaymentRowFields(null)).toEqual({ toplamTutar: 0, aciklama: '' });
    expect(unpackPaymentRowFields({ toplam_tutar: null, aciklama: null })).toEqual({ toplamTutar: 0, aciklama: '' });
  });

  it('pack: işaretçiyi ekler, eskisini değiştirir, 0 tutarda eklemez', () => {
    expect(packAciklamaWithFallbackToplam('Not', 1234.567)).toBe('Not\n<!--TOPLAM:1234.57-->');
    expect(packAciklamaWithFallbackToplam('', -500)).toBe('<!--TOPLAM:-500-->');
    expect(packAciklamaWithFallbackToplam('Not\n<!--TOPLAM:1-->', 2)).toBe('Not\n<!--TOPLAM:2-->');
    expect(packAciklamaWithFallbackToplam('Not\n<!--TOPLAM:1-->', 0)).toBe('Not');
    expect(packAciklamaWithFallbackToplam(null, null)).toBe('');
    expect(packAciklamaWithFallbackToplam('Not', 0.004)).toBe('Not');
  });

  it('pack → unpack gidiş-dönüşte tutar korunur', () => {
    for (const t of [0.01, 99.99, 1500, -250.5, 1234567.89]) {
      const aciklama = packAciklamaWithFallbackToplam('Açıklama', t);
      expect(unpackPaymentRowFields({ aciklama })).toEqual({ toplamTutar: t, aciklama: 'Açıklama' });
    }
  });
});

describe('sortPaymentsChronologicalAsc', () => {
  it('tarih, createdAt, id sırasına göre sıralar ve girdiyi değiştirmez', () => {
    const input = [
      { id: 'c', tarih: '2026-02-01' },
      { id: 'b', tarih: '2026-01-01', createdAt: '2026-01-01T10:00' },
      { id: 'a2', tarih: '2026-01-01', createdAt: '2026-01-01T09:00' },
      { id: 'a1', tarih: '2026-01-01', createdAt: '2026-01-01T09:00' },
    ];
    const copy = [...input];
    expect(sortPaymentsChronologicalAsc(input).map((p) => p.id)).toEqual(['a1', 'a2', 'b', 'c']);
    expect(input).toEqual(copy);
  });

  it('boş, null ve dizi olmayan girdide boş dizi döner', () => {
    expect(sortPaymentsChronologicalAsc([])).toEqual([]);
    expect(sortPaymentsChronologicalAsc(null)).toEqual([]);
    expect(sortPaymentsChronologicalAsc(undefined)).toEqual([]);
    expect(sortPaymentsChronologicalAsc({})).toEqual([]);
  });

  it('tarihsiz satırlar en başa gelir, null elemanda patlamaz', () => {
    const r = sortPaymentsChronologicalAsc([{ id: '1', tarih: '2026-01-01' }, { id: '2' }, null]);
    expect(r.length).toBe(3);
    expect(r[r.length - 1].id).toBe('1');
  });
});

describe('computePaymentCardLedger', () => {
  it('argümansız çağrıda sıfır özet döner', () => {
    const l = computePaymentCardLedger();
    expect(l).toMatchObject({
      rows: [],
      hasCardTotal: false,
      cardTotal: 0,
      totalReduction: 0,
      effectiveTotal: 0,
      totalOdenen: 0,
      bakiye: 0,
      missingTotalWarning: false,
      paidRowCount: 0,
      unassignedPaidCount: 0,
      ortoToplam: 0,
      ortoOdenen: 0,
      ortoKalan: 0,
      genelKalan: 0,
    });
  });

  it('kısmi ödemede kalan bakiyeyi ve kümülatif kalanı hesaplar', () => {
    const l = computePaymentCardLedger({
      payments: [
        { id: '2', tarih: '2026-02-01', tutar: 2500, doktorId: 'd1' },
        { id: '1', tarih: '2026-01-01', toplamTutar: 10000, tutar: 3000, doktorId: 'd1' },
      ],
    });
    expect(l.hasCardTotal).toBe(true);
    expect(l.cardTotal).toBe(10000);
    expect(l.effectiveTotal).toBe(10000);
    expect(l.totalOdenen).toBe(5500);
    expect(l.bakiye).toBe(4500);
    expect(l.genelKalan).toBe(4500);
    expect(l.rows.map((r) => r.runningKalan)).toEqual([7000, 4500]);
    expect(l.rows.map((r) => r.runningToplam)).toEqual([10000, 10000]);
    expect(l.paidRowCount).toBe(2);
    expect(l.unassignedPaidCount).toBe(0);
    expect(l.missingTotalWarning).toBe(false);
  });

  it('tam ödemede bakiye 0 olur', () => {
    const l = computePaymentCardLedger({
      payments: [
        { id: '1', tarih: '2026-01-01', toplamTutar: 1000, tutar: 400 },
        { id: '2', tarih: '2026-01-02', tutar: 600 },
      ],
    });
    expect(l.bakiye).toBe(0);
    expect(Object.is(l.bakiye, 0)).toBe(true);
  });

  it('fazla ödemede bakiye eksiye (avans) düşer', () => {
    const l = computePaymentCardLedger({
      payments: [
        { id: '1', tarih: '2026-01-01', toplamTutar: 1000, tutar: 1000 },
        { id: '2', tarih: '2026-01-02', tutar: 250.75 },
      ],
    });
    expect(l.bakiye).toBe(-250.75);
    expect(l.rows[1].runningKalan).toBe(-250.75);
  });

  it('kuruşlu ödemelerde kayan nokta hatası birikmez', () => {
    const payments = [{ id: '0', tarih: '2026-01-01', toplamTutar: 1 }];
    for (let i = 1; i <= 10; i += 1) payments.push({ id: String(i).padStart(2, '0'), tarih: '2026-01-02', tutar: 0.1 });
    const l = computePaymentCardLedger({ payments });
    expect(l.totalOdenen).toBe(1);
    expect(l.bakiye).toBe(0);
    expect(l.rows[l.rows.length - 1].runningKalan).toBe(0);
  });

  it('eksi toplam (indirim) kart toplamını ve kalanı düşürür', () => {
    const l = computePaymentCardLedger({
      payments: [
        { id: '1', tarih: '2026-01-01', toplamTutar: 10000 },
        { id: '2', tarih: '2026-01-05', toplamTutar: -1500 },
        { id: '3', tarih: '2026-01-10', tutar: 3000 },
      ],
    });
    expect(l.cardTotal).toBe(8500);
    expect(l.totalReduction).toBe(-1500);
    expect(l.bakiye).toBe(5500);
    expect(l.rows[1].isReduction).toBe(true);
    expect(l.rows[1].isExtraTotal).toBe(false);
    expect(l.rows.map((r) => r.runningKalan)).toEqual([10000, 8500, 5500]);
  });

  it('ikinci pozitif toplam ek tedavi (isExtraTotal) olarak işaretlenir', () => {
    const l = computePaymentCardLedger({
      payments: [
        { id: '1', tarih: '2026-01-01', toplamTutar: 5000 },
        { id: '2', tarih: '2026-02-01', toplamTutar: 2000 },
      ],
    });
    expect(l.rows.map((r) => r.isExtraTotal)).toEqual([false, true]);
    expect(l.cardTotal).toBe(7000);
  });

  it('negatif ödenen tutar 0 sayılır', () => {
    const l = computePaymentCardLedger({
      payments: [
        { id: '1', tarih: '2026-01-01', toplamTutar: 1000 },
        { id: '2', tarih: '2026-01-02', tutar: -300 },
      ],
    });
    expect(l.totalOdenen).toBe(0);
    expect(l.bakiye).toBe(1000);
    expect(l.rows[1].tutar).toBe(0);
    expect(l.paidRowCount).toBe(0);
  });

  it('toplam yazılmadan ödeme alınmışsa uyarı verir ve hekimsiz ödemeleri sayar', () => {
    const l = computePaymentCardLedger({
      payments: [
        { id: '1', tarih: '2026-01-01', tutar: 500 },
        { id: '2', tarih: '2026-01-02', tutar: 200, doktorId: 'd1' },
      ],
    });
    expect(l.hasCardTotal).toBe(false);
    expect(l.missingTotalWarning).toBe(true);
    expect(l.bakiye).toBe(-700);
    expect(l.unassignedPaidCount).toBe(1);
  });

  it('recordsTotalUcret borca eklenmez, negatifse 0 sayılır', () => {
    const payments = [{ id: '1', tarih: '2026-01-01', toplamTutar: 1000, tutar: 100 }];
    const l = computePaymentCardLedger({ payments, recordsTotalUcret: 99999.999 });
    expect(l.recordsTotalUcret).toBe(100000);
    expect(l.bakiye).toBe(900);
    expect(computePaymentCardLedger({ payments, recordsTotalUcret: -50 }).recordsTotalUcret).toBe(0);
  });

  it('orto satırlarını ayrı izler', () => {
    const l = computePaymentCardLedger({
      payments: [
        { id: '1', tarih: '2026-01-01', toplamTutar: 3000, tutar: 1000 },
        { id: '2', tarih: '2026-01-01', toplamTutar: 40000, tutar: 5000, ortoTur: 'orto' },
        { id: '3', tarih: '2026-02-01', tutar: 2500, ortoTur: 'orto' },
      ],
    });
    expect(l.cardTotal).toBe(3000);
    expect(l.ortoToplam).toBe(40000);
    expect(l.ortoOdenen).toBe(7500);
    expect(l.ortoKalan).toBe(32500);
    expect(l.genelKalan).toBe(2000);
    expect(l.effectiveTotal).toBe(43000);
    expect(l.totalOdenen).toBe(8500);
    expect(l.bakiye).toBe(34500);
    // orto toplamı ilk genel toplamı "ek toplam" yapmaz
    expect(l.rows.every((r) => !r.isExtraTotal)).toBe(true);
  });

  it('orto toplamı varken yalnızca genel ödemeler toplamsız ise uyarı verir', () => {
    const base = [{ id: '1', tarih: '2026-01-01', toplamTutar: 40000, tutar: 5000, ortoTur: 'orto' }];
    expect(computePaymentCardLedger({ payments: base }).missingTotalWarning).toBe(false);
    expect(
      computePaymentCardLedger({ payments: [...base, { id: '2', tarih: '2026-01-02', tutar: 100 }] }).missingTotalWarning
    ).toBe(true);
  });

  it('null / string alanları güvenle sayıya çevirir', () => {
    const l = computePaymentCardLedger({
      payments: [
        { id: '1', tarih: '2026-01-01', toplamTutar: '1000.555', tutar: null },
        { id: '2', tarih: '2026-01-02', toplamTutar: null, tutar: '250.255' },
        { id: '3', tarih: '2026-01-03', toplamTutar: 'abc', tutar: undefined },
      ],
    });
    expect(l.cardTotal).toBe(1000.56);
    expect(l.totalOdenen).toBe(250.26);
    expect(l.bakiye).toBe(750.3);
  });

  it('tarih aralıklı satırı isApproxDate olarak işaretler', () => {
    const l = computePaymentCardLedger({
      payments: [{ id: '1', tarih: '2026-01-01', tarihBitis: '2026-01-31', tutar: 100 }],
    });
    expect(l.rows[0].isApproxDate).toBe(true);
  });
});

describe('planItemTotal / computeRecommendedTotal', () => {
  it('kalemde ücret varsa onu kullanır', () => {
    expect(planItemTotal({ islem: 'Test Dolgu X', toplamUcret: 750.555, adet: 3 }, TARIFE)).toBe(750.56);
  });

  it('ücret yoksa tarife × adet hesaplar', () => {
    expect(planItemTotal({ islem: 'Test Dolgu X', adet: 3 }, TARIFE)).toBe(3000);
    expect(planItemTotal({ islem: 'Test İmplant X', adet: 2 }, TARIFE)).toBe(25001);
  });

  it('adet 0 / negatif / null ise 1 sayılır', () => {
    expect(planItemTotal({ islem: 'Test Dolgu X', adet: 0 }, TARIFE)).toBe(1000);
    expect(planItemTotal({ islem: 'Test Dolgu X', adet: -2 }, TARIFE)).toBe(1000);
    expect(planItemTotal({ islem: 'Test Dolgu X', adet: null }, TARIFE)).toBe(1000);
  });

  it('0 veya negatif kalem ücretinde tarifeye döner', () => {
    expect(planItemTotal({ islem: 'Test Dolgu X', toplamUcret: 0 }, TARIFE)).toBe(1000);
    expect(planItemTotal({ islem: 'Test Dolgu X', toplamUcret: -100 }, TARIFE)).toBe(1000);
  });

  it('tarifede olmayan işlem ve null kalemde 0 döner', () => {
    expect(planItemTotal({ islem: 'Tarifede Olmayan Zzz' }, TARIFE)).toBe(0);
    expect(planItemTotal(null, TARIFE)).toBe(0);
    expect(planItemTotal({}, [])).toBe(0);
  });

  it('iptal edilen kalemleri toplam dışında bırakır', () => {
    const plans = [
      { islem: 'Test Dolgu X', adet: 2 },
      { islem: 'Test İmplant X', durum: 'İptal' },
      { islem: 'Test Dolgu X', toplamUcret: 0.1 },
      { islem: 'Test Dolgu X', toplamUcret: 0.2 },
    ];
    expect(computeRecommendedTotal(plans, TARIFE)).toBe(2000.3);
  });

  it('excludeOrto ile orto kalemlerini çıkarır', () => {
    const plans = [
      { islem: 'Test Dolgu X' },
      { islem: 'Ortodontik Aylık Kontrol / Aktivasyon' },
    ];
    expect(computeRecommendedTotal(plans, TARIFE)).toBe(2500);
    expect(computeRecommendedTotal(plans, TARIFE, { excludeOrto: true })).toBe(1000);
  });

  it('boş listede 0 döner', () => {
    expect(computeRecommendedTotal()).toBe(0);
    expect(computeRecommendedTotal([], TARIFE)).toBe(0);
  });
});

describe('groupPlanItems / formatPlanItems', () => {
  it('işlem adına göre (büyük/küçük harf duyarsız) gruplar ve birim fiyatı hesaplar', () => {
    const groups = groupPlanItems(
      [
        { islem: 'Test Dolgu X', adet: 2, durum: 'Tamamlandı' },
        { islem: 'test dolgu x ', adet: 1 },
        { islem: 'Test İmplant X', toplamUcret: 10000 },
        { islem: 'Test İmplant X', durum: 'İptal' },
        { islem: '' },
      ],
      TARIFE
    );
    expect(groups).toEqual([
      { key: 'test dolgu x', islem: 'Test Dolgu X', adet: 3, tamamlanan: 2, toplam: 3000, birimFiyat: 1000 },
      { key: 'test i̇mplant x', islem: 'Test İmplant X', adet: 1, tamamlanan: 0, toplam: 10000, birimFiyat: 10000 },
    ].map((g) => ({ ...g, key: g.islem.trim().toLocaleLowerCase('tr-TR') })));
    expect(formatPlanItems(groups)).toBe('3 Test Dolgu X, 1 Test İmplant X');
  });

  it('birim fiyatı kuruşa yuvarlar', () => {
    const [g] = groupPlanItems([{ islem: 'Test Dolgu X', toplamUcret: 1000, adet: 3 }], TARIFE);
    expect(g.birimFiyat).toBe(333.33);
  });

  it('boş listede boş sonuç döner', () => {
    expect(groupPlanItems()).toEqual([]);
    expect(formatPlanItems()).toBe('');
  });
});

describe('findPlanItemsAddedAfterTotal', () => {
  const ledgerOf = (payments) => computePaymentCardLedger({ payments });

  it('kart toplamı yoksa / ledger yoksa boş döner', () => {
    expect(findPlanItemsAddedAfterTotal({ treatmentPlans: [{ islem: 'Test Dolgu X' }], ledger: null })).toEqual([]);
    expect(
      findPlanItemsAddedAfterTotal({ treatmentPlans: [{ islem: 'Test Dolgu X' }], ledger: ledgerOf([]) })
    ).toEqual([]);
  });

  it('toplamdan sonra eklenen ve karta yansımayan kalemleri döndürür', () => {
    const ledger = ledgerOf([{ id: '1', tarih: '2026-01-01', toplamTutar: 1000, createdAt: '2026-01-01T10:00' }]);
    const yeni = { islem: 'Test Dolgu X', createdAt: '2026-01-05T10:00' };
    const plans = [{ islem: 'Test Dolgu X', createdAt: '2025-12-30T10:00' }, yeni];
    expect(findPlanItemsAddedAfterTotal({ treatmentPlans: plans, tarife: TARIFE, ledger })).toEqual([yeni]);
  });

  it('kart toplamı plan toplamını karşılıyorsa uyarmaz', () => {
    const ledger = ledgerOf([{ id: '1', tarih: '2026-01-01', toplamTutar: 2000, createdAt: '2026-01-01T10:00' }]);
    const plans = [
      { islem: 'Test Dolgu X', createdAt: '2025-12-30T10:00' },
      { islem: 'Test Dolgu X', createdAt: '2026-01-05T10:00' },
    ];
    expect(findPlanItemsAddedAfterTotal({ treatmentPlans: plans, tarife: TARIFE, ledger })).toEqual([]);
  });

  it('toplam ödeme satırına yazıldıysa indirimli anlaşmada uyarmaz', () => {
    // Kart 800 (indirimli), eski plan 1000: yeni kalem öncesi plan karta eşit değil → uyarı yok
    const ledger = ledgerOf([
      { id: '1', tarih: '2026-01-01', toplamTutar: 800, tutar: 200, createdAt: '2026-01-01T10:00' },
    ]);
    const plans = [
      { islem: 'Test Dolgu X', createdAt: '2025-12-30T10:00' },
      { islem: 'Test Dolgu X', createdAt: '2026-01-05T10:00' },
    ];
    expect(findPlanItemsAddedAfterTotal({ treatmentPlans: plans, tarife: TARIFE, ledger })).toEqual([]);
  });
});

describe('buildSettlementItems', () => {
  it('kayıt ücreti varsa onu, yoksa tarife × adet önerir; tarihe göre sıralar', () => {
    const items = buildSettlementItems(
      [
        { id: 'b', tarih: '2026-02-01', islem: 'Test Dolgu X', adet: 2, toplamUcret: 0 },
        { id: 'a', tarih: '2026-01-01', islem: 'Test Dolgu X', toplamUcret: 850.505 },
      ],
      TARIFE,
      'Ali'
    );
    expect(items.map((i) => [i.id, i.tutar, i.tarifeden, i.hasta])).toEqual([
      ['a', 850.51, false, 'Ali'],
      ['b', 2000, true, 'Ali'],
    ]);
    expect(items[0].tarihMetni).toBe('01.01.2026');
  });

  it('ücretsiz anamnez ve revize kayıtlarını çıkarır, ücretli anamnezi tutar', () => {
    const items = buildSettlementItems(
      [
        { id: '1', tarih: '2026-01-01', islem: 'Test Dolgu X', not: '[Anamnez]' },
        { id: '2', tarih: '2026-01-01', islem: 'Test Dolgu X', not: '[Revize Edildi → Kron]' },
        { id: '3', tarih: '2026-01-01', islem: 'Test Dolgu X', not: '[Anamnez]', toplamUcret: 500 },
      ],
      TARIFE
    );
    expect(items.map((i) => i.id)).toEqual(['3']);
  });

  it('ücretsiz tarihi belirsiz kayıt dahil edilmez (dahil=false)', () => {
    const [i] = buildSettlementItems([{ id: '1', tarih: '', islem: 'Test Dolgu X', not: '[Tarih Belirsiz]' }], TARIFE);
    expect(i.dahil).toBe(false);
    expect(i.tarihMetni).toBe('Tarih Belirsiz');
  });

  it('boş listede boş dizi döner', () => {
    expect(buildSettlementItems()).toEqual([]);
  });
});

describe('computeSettlement', () => {
  it('ödenen > yapılan ise iade', () => {
    const r = computeSettlement([{ dahil: true, tutar: 1000 }, { dahil: true, tutar: 500.5 }], 2000);
    expect(r).toEqual({ yapilanToplam: 1500.5, odenen: 2000, net: 499.5, durum: 'iade' });
    expect(SETTLEMENT_LABELS[r.durum]).toBe('İade Edilecek Tutar');
  });

  it('ödenen < yapılan ise alacak', () => {
    expect(computeSettlement([{ dahil: true, tutar: 1000 }], 400)).toMatchObject({ net: -600, durum: 'alacak' });
  });

  it('eşitse denk; kayan nokta farkı denkliği bozmaz', () => {
    const items = [{ dahil: true, tutar: 0.1 }, { dahil: true, tutar: 0.2 }];
    expect(computeSettlement(items, 0.3)).toMatchObject({ net: 0, durum: 'denk' });
  });

  it('dahil olmayan ve negatif kalemleri saymaz', () => {
    const items = [
      { dahil: false, tutar: 5000 },
      { dahil: true, tutar: -300 },
      { dahil: true, tutar: '200' },
      { dahil: true, tutar: null },
    ];
    expect(computeSettlement(items, 0)).toMatchObject({ yapilanToplam: 200, net: -200, durum: 'alacak' });
  });

  it('boş liste ve ödeme yoksa denk', () => {
    expect(computeSettlement()).toEqual({ yapilanToplam: 0, odenen: 0, net: 0, durum: 'denk' });
    expect(computeSettlement([], null)).toEqual({ yapilanToplam: 0, odenen: 0, net: 0, durum: 'denk' });
  });
});

describe('buildSettlementRows', () => {
  it('kalan tedaviler iptal: kart toplamını yapılana indiren eksi satır üretir', () => {
    const ledger = computePaymentCardLedger({ payments: [{ id: '1', tarih: '2026-01-01', toplamTutar: 10000 }] });
    const rows = buildSettlementRows({ items: [{ dahil: true, tutar: 3500.5 }], ledger, hastaAdi: 'Ali' });
    expect(rows).toEqual([
      { hasta: 'Ali', ortoTur: '', toplamTutar: -6499.5, tutar: 0, aciklama: 'Hesap kesimi — kalan tedaviler iptal' },
    ]);
  });

  it('yapılan tedavi karttan fazlaysa artı fark satırı üretir', () => {
    const ledger = computePaymentCardLedger({ payments: [{ id: '1', tarih: '2026-01-01', toplamTutar: 1000 }] });
    const [row] = buildSettlementRows({ items: [{ dahil: true, tutar: 1200 }], ledger, hastaAdi: 'Ali' });
    expect(row.toplamTutar).toBe(200);
    expect(row.aciklama).toBe('Hesap kesimi — yapılan tedavi farkı');
  });

  it('fark yoksa satır üretmez', () => {
    const ledger = computePaymentCardLedger({ payments: [{ id: '1', tarih: '2026-01-01', toplamTutar: 0.3 }] });
    const items = [{ dahil: true, tutar: 0.1 }, { dahil: true, tutar: 0.2 }];
    expect(buildSettlementRows({ items, ledger, hastaAdi: 'Ali' })).toEqual([]);
  });

  it('orto anlaşması olan hastada orto farkını ayrı satıra yazar', () => {
    const ledger = computePaymentCardLedger({
      payments: [
        { id: '1', tarih: '2026-01-01', toplamTutar: 2000 },
        { id: '2', tarih: '2026-01-01', toplamTutar: 30000, ortoTur: 'orto', hasta: 'Ali' },
      ],
    });
    const items = [
      { dahil: true, tutar: 2000, orto: false, hasta: 'Ali' },
      { dahil: true, tutar: 12000, orto: true, hasta: 'Ali' },
    ];
    expect(buildSettlementRows({ items, ledger, hastaAdi: 'Ali' })).toEqual([
      { hasta: 'Ali', ortoTur: 'orto', toplamTutar: -18000, tutar: 0, aciklama: 'Hesap kesimi — kalan tedaviler iptal' },
    ]);
  });

  it('orto anlaşması yoksa orto kalemi genel farka girer', () => {
    const ledger = computePaymentCardLedger({ payments: [{ id: '1', tarih: '2026-01-01', toplamTutar: 2000 }] });
    const items = [
      { dahil: true, tutar: 2000, orto: false, hasta: 'Ali' },
      { dahil: true, tutar: 1500, orto: true, hasta: 'Ali' },
    ];
    const rows = buildSettlementRows({ items, ledger, hastaAdi: 'Ali' });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ ortoTur: '', toplamTutar: 1500 });
  });

  it('boş kart ve boş kalemde satır üretmez', () => {
    expect(buildSettlementRows({ ledger: computePaymentCardLedger(), hastaAdi: 'Ali' })).toEqual([]);
  });
});
