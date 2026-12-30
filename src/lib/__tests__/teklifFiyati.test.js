import { describe, it, expect } from 'vitest';
import {
  computeOfferList,
  computePlanListTotal,
  fiyatBekliyorMu,
  fiyatSatirlari,
  planAltBasligi,
  ucretleriUygula,
} from '../paymentCard.js';
import {
  bekleyenPlanToplami,
  bekleyenToplamMetni,
  fiyatlariOku,
  fiyatOku,
  indirimHesapla,
  kesinPlanlar,
  semadakiPlanlar,
  teklifFiyatOzeti,
  teklifSeridiGorunur,
  teklifTutarlari,
} from '../teklifTakip.js';

const bekliyor = { durum: 'bekliyor', teklifTarihi: '2026-12-30' };
const kabul = { durum: 'kabul', kararTarihi: '2026-12-31' };
const fiyat = (ek = {}) => ({ fiyat: 37000, listeToplami: 41000, kartToplami: 0, odemeId: '', ...ek });

describe('indirimHesapla', () => {
  it('41.000 listeye 37.000 → 4.000 (%9,8)', () => {
    const r = indirimHesapla(41000, 37000);
    expect(r.tutar).toBe(4000);
    expect(r.yuzde).toBeCloseTo(9.756, 2);
  });
  it('liste yoksa ya da fiyat listeden düşük değilse indirim yoktur', () => {
    expect(indirimHesapla(0, 37000)).toBeNull();
    expect(indirimHesapla(41000, 41000)).toBeNull();
    expect(indirimHesapla(41000, 45000)).toBeNull();
    expect(indirimHesapla(41000, 0)).toBeNull();
  });
});

describe('fiyatOku', () => {
  it('Türkçe yazımı doğru okur', () => {
    expect(['37000', '37.000', '37 000 ₺', '1.250.000', '37000,50', '37.000,50'].map(fiyatOku)).toEqual([
      37000, 37000, 37000, 1250000, 37000.5, 37000.5,
    ]);
  });
  it('geçersiz yazımda 0 döner', () => {
    expect(['', 'abc', '-5', '0', null].map(fiyatOku)).toEqual([0, 0, 0, 0, 0]);
  });
});

describe('teklifSeridiGorunur', () => {
  it('bekleyen plan ya da verilmiş fiyat varsa görünür', () => {
    expect(teklifSeridiGorunur(null, [])).toBe(false);
    expect(teklifSeridiGorunur(null, [{ durum: 'Tamamlandı' }])).toBe(false);
    expect(teklifSeridiGorunur(null, [{ durum: 'Planlandı' }])).toBe(true);
    expect(teklifSeridiGorunur({ fiyat: 1 }, [])).toBe(true);
  });
});

describe('teklifFiyatOzeti', () => {
  it('fiyat verilmemişse yalnızca liste görünür', () => {
    expect(teklifFiyatOzeti({ guncel: { liste: 41000, eksik: 0 } })).toEqual({
      durum: '', fiyat: 0, liste: 41000, eksik: 0, indirim: null, secilen: '', secenekler: [],
      planDegisti: false, kartaIslenmedi: false,
    });
  });
  it('beklerken plan değişirse uyarır, indirim güncel listeye göredir', () => {
    const r = teklifFiyatOzeti({ teklif: bekliyor, teklifFiyat: fiyat(), guncel: { liste: 48000, eksik: 0 } });
    expect(r.planDegisti).toBe(true);
    expect(r.liste).toBe(48000);
    expect(r.indirim.tutar).toBe(11000);
    expect(teklifFiyatOzeti({ teklif: bekliyor, teklifFiyat: fiyat(), guncel: { liste: 41000, eksik: 0 } }).planDegisti).toBe(false);
  });
  it('kabulden sonra liste fiyat verildiği andaki listedir ve plan uyarısı çıkmaz', () => {
    const r = teklifFiyatOzeti({
      teklif: kabul, teklifFiyat: fiyat({ odemeId: 'o1' }), guncel: { liste: 21000, eksik: 0 }, kartSatirlari: [{ id: 'o1', toplamTutar: 37000 }],
    });
    expect(r).toMatchObject({ liste: 41000, planDegisti: false, kartaIslenmedi: false });
    expect(r.indirim.tutar).toBe(4000);
  });
  it('kabul edilen tutar kartta yoksa bildirir', () => {
    expect(teklifFiyatOzeti({ teklif: kabul, teklifFiyat: fiyat() }).kartaIslenmedi).toBe(true);
    // Kart satırı sonradan silinmiş
    expect(teklifFiyatOzeti({ teklif: kabul, teklifFiyat: fiyat({ odemeId: 'o1' }) }).kartaIslenmedi).toBe(true);
    // Yalnızca küçük bir ek yazılmış
    expect(
      teklifFiyatOzeti({ teklif: kabul, teklifFiyat: fiyat(), kartSatirlari: [{ id: 'x', toplamTutar: 800 }] }).kartaIslenmedi
    ).toBe(true);
  });
  it('tutar karta elle yazıldıysa ya da orto satırıysa doğru değerlendirir', () => {
    const ozet = (kartSatirlari, ek) => teklifFiyatOzeti({ teklif: kabul, teklifFiyat: fiyat(ek), kartSatirlari }).kartaIslenmedi;
    expect(ozet([{ id: 'x', toplamTutar: 37000 }])).toBe(false);
    expect(ozet([{ id: 'x', toplamTutar: 37000, ortoTur: 'orto' }])).toBe(true);
    // 125.000 önceki anlaşma: yeni teklif henüz karta eklenmemiş
    expect(ozet([{ id: 'x', toplamTutar: 125000 }], { kartToplami: 125000 })).toBe(true);
  });
  it('fiyatsız eski kabul uyarı üretmez', () => {
    expect(teklifFiyatOzeti({ teklif: kabul, teklifFiyat: null, guncel: { liste: 100, eksik: 0 } }).kartaIslenmedi).toBe(false);
  });
});

describe('computeOfferList', () => {
  const eski = { islem: 'İmplant Yerleştirme', adet: 2, toplamUcret: 41000, durum: 'Planlandı', createdAt: '2026-12-30T10:00:00Z' };
  const yeni = { islem: 'Dolgu', adet: 1, toplamUcret: 1500, durum: 'Planlandı', createdAt: '2027-01-05T10:00:00Z' };
  const satir = { id: 'o1', toplamTutar: 37000, createdAt: '2026-12-31T09:00:00Z' };
  it('kartta anlaşma yoksa bekleyen planın tamamıdır', () => {
    expect(computeOfferList({ treatmentPlans: [eski, yeni] })).toMatchObject({ liste: 42500, kartToplam: 0, secenekler: [] });
  });
  it('kartta anlaşma varsa yalnızca sonradan eklenen kalemlerdir', () => {
    expect(computeOfferList({ treatmentPlans: [eski, yeni], kartSatirlari: [satir] })).toMatchObject({ liste: 1500, kartToplam: 37000 });
    expect(computeOfferList({ treatmentPlans: [eski], kartSatirlari: [satir] }).liste).toBe(0);
  });
  it('orto satırı ve toplamsız ödeme anlaşma sayılmaz', () => {
    const kartSatirlari = [{ ...satir, ortoTur: 'orto' }, { id: 'p', toplamTutar: 0, tutar: 500, createdAt: '2027-01-06T09:00:00Z' }];
    expect(computeOfferList({ treatmentPlans: [eski], kartSatirlari })).toMatchObject({ liste: 41000, kartToplam: 0 });
  });
  it('teklif beklerken karta elle toplam yazılması plan değişikliği sayılmaz', () => {
    const r = computeOfferList({ treatmentPlans: [eski], kartSatirlari: [satir], bekleyenFiyat: { fiyat: 37000, kartToplami: 0 } });
    expect(r.liste).toBe(41000);
  });
});

describe('computePlanListTotal', () => {
  it('yalnızca bekleyen ve onaylı kalemleri toplar, ücreti 0 olana tarife fiyatı koyar', () => {
    const tarife = [{ islemAdi: 'Dolgu', hastaUcreti: 1500 }];
    const plans = [
      { islem: 'İmplant Yerleştirme', adet: 2, toplamUcret: 20000, durum: 'Planlandı' },
      { islem: 'Dolgu', adet: 2, toplamUcret: 0, durum: 'Onaylandı' },
      { islem: 'Dolgu', adet: 1, toplamUcret: 1500, durum: 'Tamamlandı' },
      { islem: 'Dolgu', adet: 1, toplamUcret: 1500, durum: 'İptal' },
    ];
    expect(computePlanListTotal(plans, tarife)).toBe(23000);
  });
});

// Ortak 2 dolgu 3.000; A: 3 kron 30.000; B: 2 implant 45.000
const kalem = (id, islem, adet, toplamUcret, secenek = '', ek = {}) => ({
  id, islem, adet, toplamUcret, birimUcret: toplamUcret / adet, secenek, durum: 'Planlandı', createdAt: '2026-12-30T10:00:00Z', ...ek,
});
const ikiSecenek = () => [
  kalem('o', 'Dolgu', 2, 3000),
  kalem('a', 'Zirkonyum Kron', 3, 30000, 'A'),
  kalem('b', 'İmplant Yerleştirme', 2, 45000, 'B'),
];
const sunulan = (ek = {}) => ({
  fiyat: 0, kartToplami: 0, secilen: '', odemeId: '',
  secenekler: [
    { kod: 'A', fiyat: 30000, liste: 33000, eksik: 0, adet: 5, tutar: 33000 },
    { kod: 'B', fiyat: 45000, liste: 48000, eksik: 0, adet: 4, tutar: 48000 },
  ],
  ...ek,
});

describe('iki seçenekli plan', () => {
  it('ortak kalemler iki seçeneğin listesine de dahildir', () => {
    const r = computeOfferList({ treatmentPlans: ikiSecenek() });
    expect(r.secenekler.map((s) => [s.kod, s.liste, s.adet])).toEqual([['A', 33000, 5], ['B', 48000, 4]]);
  });
  it('tek seçenekte kalem varsa plan seçeneksizdir', () => {
    const plans = ikiSecenek().slice(0, 2);
    expect(computeOfferList({ treatmentPlans: plans })).toMatchObject({ liste: 33000, secenekler: [] });
    expect(kesinPlanlar(plans)).toHaveLength(2);
  });
  it('seçilmemiş iki seçenekte yalnızca ortak kalem kesindir; şemada tek seçenek çizilir', () => {
    expect(kesinPlanlar(ikiSecenek()).map((p) => p.id)).toEqual(['o']);
    expect(semadakiPlanlar(ikiSecenek(), 'B').map((p) => p.id)).toEqual(['o', 'b']);
  });
  it('bekleyen plan toplamı iki seçeneği toplamaz', () => {
    expect(bekleyenPlanToplami(ikiSecenek())).toBe(33000);
    expect(bekleyenPlanToplami([])).toBe(0);
  });
  it('beklerken her seçeneğin fiyatı ve indirimi ayrıdır, tek fiyat yoktur', () => {
    const r = teklifFiyatOzeti({ teklif: bekliyor, teklifFiyat: sunulan(), guncel: computeOfferList({ treatmentPlans: ikiSecenek() }) });
    expect(r).toMatchObject({ fiyat: 0, planDegisti: false, kartaIslenmedi: false });
    expect(r.secenekler.map((s) => [s.kod, s.fiyat, s.indirim.tutar])).toEqual([['A', 30000, 3000], ['B', 45000, 3000]]);
  });
  it('ortak kalem değişince iki fiyat da eskir; kalemin yapılması fiyatı eskitmez', () => {
    const ozet = (plans) => teklifFiyatOzeti({ teklif: bekliyor, teklifFiyat: sunulan(), guncel: computeOfferList({ treatmentPlans: plans }) });
    expect(ozet([...ikiSecenek(), kalem('y', 'Dolgu', 1, 1500)]).secenekler.map((s) => s.degisti)).toEqual([true, true]);
    const yapildi = ozet(ikiSecenek().map((p) => (p.id === 'o' ? { ...p, durum: 'Tamamlandı' } : p)));
    expect(yapildi.planDegisti).toBe(false);
    expect(yapildi.secenekler[0].liste).toBe(33000);
  });
  it('kabulden sonra tek fiyat ve seçilen kod kalır', () => {
    const r = teklifFiyatOzeti({
      teklif: kabul,
      teklifFiyat: sunulan({ fiyat: 30000, listeToplami: 33000, secilen: 'A', odemeId: 'o1' }),
      guncel: computeOfferList({ treatmentPlans: ikiSecenek().slice(0, 2) }),
      kartSatirlari: [{ id: 'o1', toplamTutar: 30000 }],
    });
    expect(r).toMatchObject({ fiyat: 30000, liste: 33000, secilen: 'A', secenekler: [], planDegisti: false, kartaIslenmedi: false });
  });
  it('fiyat verildikten sonra plan ikiye ayrılırsa fiyat güncellenmelidir', () => {
    const r = teklifFiyatOzeti({ teklif: bekliyor, teklifFiyat: fiyat(), guncel: computeOfferList({ treatmentPlans: ikiSecenek() }) });
    expect(r.planDegisti).toBe(true);
    expect(r.secenekler.map((s) => s.fiyat)).toEqual([0, 0]);
  });
  it('hastanın önündeki tutarlar ve toplam aralığı', () => {
    expect(teklifTutarlari(null)).toEqual([]);
    expect(teklifTutarlari(sunulan())).toEqual([30000, 45000]);
    expect(teklifTutarlari(sunulan({ fiyat: 30000 }))).toEqual([30000]);
    expect(bekleyenToplamMetni([[12000], [30000, 45000], []], String)).toBe('42000 – 57000');
    expect(bekleyenToplamMetni([[12000], [5000]], String)).toBe('17000');
  });
  it('bozuk ya da fiyatsız kayıtları atar', () => {
    expect(fiyatlariOku(null)).toEqual([]);
    expect(fiyatlariOku([{ kod: 'C', fiyat: 5 }, { kod: 'A' }])).toEqual([{ kod: '', fiyat: 5, liste: 0, eksik: 0, adet: 0, tutar: 0 }]);
  });
  it('seçeneğin adı işlemlerinden türetilir', () => {
    expect(planAltBasligi([kalem('1', 'Zirkonyum Kron', 3, 0), kalem('2', 'Dolgu', 2, 0), kalem('3', 'Diş Çekimi', 1, 0)])).toBe(
      '3 Zirkonyum Kron, 2 Dolgu +1'
    );
    expect(planAltBasligi([])).toBe('');
  });
});

describe('liste ücreti eksik kalem', () => {
  it('eksik varsa indirim gösterilmez; ücretlendirilmeyen adımlar eksik sayılmaz', () => {
    const plans = [kalem('1', 'Dolgu', 1, 1500), kalem('2', 'Çekim', 1, 0), kalem('3', 'Muayene', 1, 0)];
    const guncel = computeOfferList({ treatmentPlans: plans });
    expect(guncel.eksik).toBe(1);
    const teklifFiyat = { fiyat: 1000, listeToplami: 1500, listeEksik: 1, adet: 3, tutar: 1500, kartToplami: 0 };
    expect(teklifFiyatOzeti({ teklif: bekliyor, teklifFiyat, guncel })).toMatchObject({ eksik: 1, indirim: null, planDegisti: false });
  });
});

describe('fiyat penceresi satırları', () => {
  const tarife = [{ islemAdi: 'Dolgu', hastaUcreti: 1500 }];
  const plans = [kalem('1', 'Dolgu', 2, 0, '', { disNo: '16, 17' }), kalem('2', 'Dolgu', 1, 1500, '', { disNo: '26' }), kalem('3', 'Dolgu', 1, 1500, 'A')];
  it('aynı gruptaki aynı ücretli işlemler tek satırdır, tarife ücreti yazılı sayılmaz', () => {
    const r = fiyatSatirlari(plans, tarife);
    expect(r.map((s) => [s.kod, s.adet, s.birim, s.disNo])).toEqual([['', 3, 1500, '16, 17, 26'], ['A', 1, 1500, '']]);
    expect(r[0].kalemler.map((k) => [k.id, k.adet, k.yazilmadi])).toEqual([['1', 2, true], ['2', 1, false]]);
  });
  it('yazılan ücret her kaleme kendi adediyle uygulanır', () => {
    const yeni = ucretleriUygula(plans, [{ id: '1', adet: 2, birimUcret: 2000 }]);
    expect(yeni.map((p) => p.toplamUcret)).toEqual([4000, 1500, 1500]);
    expect(computeOfferList({ treatmentPlans: yeni, tarife }).liste).toBe(7000);
  });
});

describe('fiyatBekliyorMu', () => {
  const plans = [kalem('1', 'Dolgu', 1, 0)];
  it('planı olup fiyatı, kararı, kartı olmayan hastadır', () => {
    expect(fiyatBekliyorMu({ plans })).toBe(true);
    expect(fiyatBekliyorMu({ plans, kartSatirlari: [{ toplamTutar: 0, tutar: 0 }] })).toBe(true);
    expect(fiyatBekliyorMu({ plans: [] })).toBe(false);
    expect(fiyatBekliyorMu({ plans: [{ ...plans[0], durum: 'Tamamlandı' }] })).toBe(false);
    expect(fiyatBekliyorMu({ plans, teklif: bekliyor })).toBe(false);
    expect(fiyatBekliyorMu({ plans, teklifFiyat: fiyat() })).toBe(false);
    expect(fiyatBekliyorMu({ plans, kartSatirlari: [{ toplamTutar: 5000 }] })).toBe(false);
    expect(fiyatBekliyorMu({ plans, kartSatirlari: [{ toplamTutar: 0, tutar: 500 }] })).toBe(false);
  });
});
