import { describe, it, expect } from 'vitest';
import {
  computeOfferList,
  fiyatBekliyorMu,
  fiyatSatirlari,
  planAltBasligi,
} from '../paymentCard.js';
import {
  bekleyenToplamMetni,
  fiyatlariOku,
  fiyatOku,
  kesinPlanlar,
  semadakiPlanlar,
  teklifFiyatOzeti,
  teklifSeridiGorunur,
  teklifTutarlari,
} from '../teklifTakip.js';

const bekliyor = { durum: 'bekliyor', teklifTarihi: '2026-12-30' };
const kabul = { durum: 'kabul', kararTarihi: '2026-12-31' };
const fiyat = (ek = {}) => ({ fiyat: 37000, adet: 3, kartToplami: 0, odemeId: '', ...ek });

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
  it('fiyat verilmemişse boştur', () => {
    expect(teklifFiyatOzeti({ guncel: { adet: 3 } })).toEqual({
      durum: '', fiyat: 0, secilen: '', secenekler: [], planDegisti: false, kartaIslenmedi: false,
    });
  });
  it('beklerken plandaki adet değişirse uyarır; adedi saklanmamış eski fiyatta uyarmaz', () => {
    const degisti = (ek, adet) => teklifFiyatOzeti({ teklif: bekliyor, teklifFiyat: fiyat(ek), guncel: { adet } }).planDegisti;
    expect(degisti({}, 4)).toBe(true);
    expect(degisti({}, 3)).toBe(false);
    expect(degisti({ adet: 0 }, 4)).toBe(false);
  });
  it('kabulden sonra plan uyarısı çıkmaz', () => {
    expect(
      teklifFiyatOzeti({
        teklif: kabul, teklifFiyat: fiyat({ odemeId: 'o1' }), guncel: { adet: 1 }, kartSatirlari: [{ id: 'o1', toplamTutar: 37000 }],
      })
    ).toMatchObject({ fiyat: 37000, planDegisti: false, kartaIslenmedi: false });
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
    expect(teklifFiyatOzeti({ teklif: kabul, teklifFiyat: null, guncel: { adet: 1 } }).kartaIslenmedi).toBe(false);
  });
});

describe('computeOfferList', () => {
  const eski = { islem: 'İmplant Yerleştirme', adet: 2, durum: 'Planlandı', createdAt: '2026-12-30T10:00:00Z' };
  const yeni = { islem: 'Dolgu', adet: 1, durum: 'Planlandı', createdAt: '2027-01-05T10:00:00Z' };
  const satir = { id: 'o1', toplamTutar: 37000, createdAt: '2026-12-31T09:00:00Z' };
  it('kartta anlaşma yoksa bekleyen planın tamamıdır', () => {
    expect(computeOfferList({ treatmentPlans: [eski, yeni] })).toEqual({ adet: 3, kalemler: [eski, yeni], kartToplam: 0, secenekler: [] });
  });
  it('kartta anlaşma varsa yalnızca sonradan eklenen kalemlerdir', () => {
    expect(computeOfferList({ treatmentPlans: [eski, yeni], kartSatirlari: [satir] })).toMatchObject({ adet: 1, kalemler: [yeni], kartToplam: 37000 });
    expect(computeOfferList({ treatmentPlans: [eski], kartSatirlari: [satir] }).kalemler).toEqual([]);
  });
  it('orto satırı ve toplamsız ödeme anlaşma sayılmaz', () => {
    const kartSatirlari = [{ ...satir, ortoTur: 'orto' }, { id: 'p', toplamTutar: 0, tutar: 500, createdAt: '2027-01-06T09:00:00Z' }];
    expect(computeOfferList({ treatmentPlans: [eski], kartSatirlari })).toMatchObject({ adet: 2, kartToplam: 0 });
  });
  it('teklif beklerken karta elle toplam yazılması plan değişikliği sayılmaz', () => {
    const r = computeOfferList({ treatmentPlans: [eski], kartSatirlari: [satir], bekleyenFiyat: { fiyat: 37000, kartToplami: 0 } });
    expect(r.adet).toBe(2);
  });
});

// Ortak 2 dolgu; A: 3 kron; B: 2 implant
const kalem = (id, islem, adet, secenek = '', ek = {}) => ({
  id, islem, adet, secenek, durum: 'Planlandı', createdAt: '2026-12-30T10:00:00Z', ...ek,
});
const ikiSecenek = () => [
  kalem('o', 'Dolgu', 2),
  kalem('a', 'Zirkonyum Kron', 3, 'A'),
  kalem('b', 'İmplant Yerleştirme', 2, 'B'),
];
const sunulan = (ek = {}) => ({
  fiyat: 0, kartToplami: 0, secilen: '', odemeId: '',
  secenekler: [
    { kod: 'A', fiyat: 30000, adet: 5 },
    { kod: 'B', fiyat: 45000, adet: 4 },
  ],
  ...ek,
});

describe('iki seçenekli plan', () => {
  it('ortak kalemler iki seçeneğin listesine de dahildir', () => {
    const r = computeOfferList({ treatmentPlans: ikiSecenek() });
    expect(r.secenekler.map((s) => [s.kod, s.adet, s.kalemler.map((k) => k.id)])).toEqual([['A', 5, ['o', 'a']], ['B', 4, ['o', 'b']]]);
  });
  it('tek seçenekte kalem varsa plan seçeneksizdir', () => {
    const plans = ikiSecenek().slice(0, 2);
    expect(computeOfferList({ treatmentPlans: plans })).toMatchObject({ adet: 5, secenekler: [] });
    expect(kesinPlanlar(plans)).toHaveLength(2);
  });
  it('seçilmemiş iki seçenekte yalnızca ortak kalem kesindir; şemada tek seçenek çizilir', () => {
    expect(kesinPlanlar(ikiSecenek()).map((p) => p.id)).toEqual(['o']);
    expect(semadakiPlanlar(ikiSecenek(), 'B').map((p) => p.id)).toEqual(['o', 'b']);
  });
  it('beklerken her seçeneğin fiyatı ayrıdır, tek fiyat yoktur', () => {
    const r = teklifFiyatOzeti({ teklif: bekliyor, teklifFiyat: sunulan(), guncel: computeOfferList({ treatmentPlans: ikiSecenek() }) });
    expect(r).toMatchObject({ fiyat: 0, planDegisti: false, kartaIslenmedi: false });
    expect(r.secenekler.map((s) => [s.kod, s.fiyat])).toEqual([['A', 30000], ['B', 45000]]);
  });
  it('ortak kalem değişince iki fiyat da eskir; kalemin yapılması fiyatı eskitmez', () => {
    const ozet = (plans) => teklifFiyatOzeti({ teklif: bekliyor, teklifFiyat: sunulan(), guncel: computeOfferList({ treatmentPlans: plans }) });
    expect(ozet([...ikiSecenek(), kalem('y', 'Dolgu', 1)]).secenekler.map((s) => s.degisti)).toEqual([true, true]);
    const yapildi = ozet(ikiSecenek().map((p) => (p.id === 'o' ? { ...p, durum: 'Tamamlandı' } : p)));
    expect(yapildi.planDegisti).toBe(false);
  });
  it('kabulden sonra tek fiyat ve seçilen kod kalır', () => {
    const r = teklifFiyatOzeti({
      teklif: kabul,
      teklifFiyat: sunulan({ fiyat: 30000, secilen: 'A', odemeId: 'o1' }),
      guncel: computeOfferList({ treatmentPlans: ikiSecenek().slice(0, 2) }),
      kartSatirlari: [{ id: 'o1', toplamTutar: 30000 }],
    });
    expect(r).toMatchObject({ fiyat: 30000, secilen: 'A', secenekler: [], planDegisti: false, kartaIslenmedi: false });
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
    expect(fiyatlariOku([{ kod: 'C', fiyat: 5 }, { kod: 'A' }])).toEqual([{ kod: '', fiyat: 5, adet: 0 }]);
  });
  it('seçeneğin adı işlemlerinden türetilir', () => {
    expect(planAltBasligi([kalem('1', 'Zirkonyum Kron', 3), kalem('2', 'Dolgu', 2), kalem('3', 'Diş Çekimi', 1)])).toBe(
      '3 Zirkonyum Kron, 2 Dolgu +1'
    );
    expect(planAltBasligi([])).toBe('');
  });
});

describe('fiyat penceresi satırları', () => {
  it('aynı gruptaki aynı işlemler tek satırdır', () => {
    const plans = [kalem('1', 'Dolgu', 2, '', { disNo: '16, 17' }), kalem('2', 'Dolgu', 1, '', { disNo: '26' }), kalem('3', 'Dolgu', 1, 'A')];
    expect(fiyatSatirlari(plans).map((s) => [s.kod, s.islem, s.adet, s.disNo])).toEqual([['', 'Dolgu', 3, '16, 17, 26'], ['A', 'Dolgu', 1, '']]);
  });
});

describe('fiyatBekliyorMu', () => {
  const plans = [kalem('1', 'Dolgu', 1)];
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
