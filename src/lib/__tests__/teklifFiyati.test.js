import { describe, it, expect } from 'vitest';
import { computeOfferList, computePlanListTotal } from '../paymentCard.js';
import { fiyatOku, indirimHesapla, teklifFiyatOzeti, teklifSeridiGorunur } from '../teklifTakip.js';

const bekliyor = { durum: 'bekliyor', teklifTarihi: '2026-12-30' };
const kabul = { durum: 'kabul', kararTarihi: '2026-12-31' };
const fiyat = (ek = {}) => ({ fiyat: 37000, listeToplami: 41000, kartToplami: 0, odemeId: '', ...ek });

describe('indirimHesapla', () => {
  it('Kadriye Ak örneği: 41.000 listeye 37.000 → 4.000 (%9,8)', () => {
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
    expect(teklifFiyatOzeti({ guncelListe: 41000 })).toEqual({
      durum: '', fiyat: 0, liste: 41000, indirim: null, planDegisti: false, kartaIslenmedi: false,
    });
  });
  it('beklerken plan değişirse uyarır, indirim güncel listeye göredir', () => {
    const r = teklifFiyatOzeti({ teklif: bekliyor, teklifFiyat: fiyat(), guncelListe: 48000 });
    expect(r.planDegisti).toBe(true);
    expect(r.liste).toBe(48000);
    expect(r.indirim.tutar).toBe(11000);
    expect(teklifFiyatOzeti({ teklif: bekliyor, teklifFiyat: fiyat(), guncelListe: 41000 }).planDegisti).toBe(false);
  });
  it('kabulden sonra liste fiyat verildiği andaki listedir ve plan uyarısı çıkmaz', () => {
    const r = teklifFiyatOzeti({
      teklif: kabul, teklifFiyat: fiyat({ odemeId: 'o1' }), guncelListe: 21000, kartSatirlari: [{ id: 'o1', toplamTutar: 37000 }],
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
    expect(teklifFiyatOzeti({ teklif: kabul, teklifFiyat: null, guncelListe: 100 }).kartaIslenmedi).toBe(false);
  });
});

describe('computeOfferList', () => {
  const eski = { islem: 'İmplant Yerleştirme', adet: 2, toplamUcret: 41000, durum: 'Planlandı', createdAt: '2026-12-30T10:00:00Z' };
  const yeni = { islem: 'Dolgu', adet: 1, toplamUcret: 1500, durum: 'Planlandı', createdAt: '2027-01-05T10:00:00Z' };
  const satir = { id: 'o1', toplamTutar: 37000, createdAt: '2026-12-31T09:00:00Z' };
  it('kartta anlaşma yoksa bekleyen planın tamamıdır', () => {
    expect(computeOfferList({ treatmentPlans: [eski, yeni] })).toEqual({ liste: 42500, kartToplam: 0 });
  });
  it('kartta anlaşma varsa yalnızca sonradan eklenen kalemlerdir', () => {
    expect(computeOfferList({ treatmentPlans: [eski, yeni], kartSatirlari: [satir] })).toEqual({ liste: 1500, kartToplam: 37000 });
    expect(computeOfferList({ treatmentPlans: [eski], kartSatirlari: [satir] }).liste).toBe(0);
  });
  it('orto satırı ve toplamsız ödeme anlaşma sayılmaz', () => {
    const kartSatirlari = [{ ...satir, ortoTur: 'orto' }, { id: 'p', toplamTutar: 0, tutar: 500, createdAt: '2027-01-06T09:00:00Z' }];
    expect(computeOfferList({ treatmentPlans: [eski], kartSatirlari })).toEqual({ liste: 41000, kartToplam: 0 });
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
