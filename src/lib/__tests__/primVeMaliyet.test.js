import { describe, it, expect } from 'vitest';
import {
  DEFAULT_ORTO_PRIM_ORANI,
  ORTO_PRIM_ORANI_CATEGORY,
  ORTO_PRIM_ORANI_ISLEM,
  IMPLANT_BRAND_CATEGORY,
  getOrtoPrimOrani,
  hesaplaOrtoPrim,
  getImplantBrandTariffRows,
  hasImplantBrandFee,
  getImplantBrandFee,
  isPrimsizCerrahi,
} from '../procedureCatalog.js';
import {
  CERRAHI_ISLEM,
  ondalikSayi,
  kemikTozuBedeli,
  ekIslemAdedi,
  malzemeBedeli,
  ameliyatOzeti,
} from '../cerrahi.js';
import { gunFarki, aralikEkle, hesaplaOrtoDurum } from '../orto.js';

describe('procedureCatalog — ortodonti prim ve implant marka fiyatları', () => {
  it('getOrtoPrimOrani geçerli oranı döndürür, yoksa veya aralık dışıysa varsayılan 55 döner', () => {
    expect(getOrtoPrimOrani()).toBe(DEFAULT_ORTO_PRIM_ORANI);
    expect(getOrtoPrimOrani([])).toBe(55);
    expect(getOrtoPrimOrani([{ kategori: ORTO_PRIM_ORANI_CATEGORY, birimPrim: 60 }])).toBe(60);
    expect(getOrtoPrimOrani([{ islemAdi: ORTO_PRIM_ORANI_ISLEM, birim_prim: 0 }])).toBe(0);
    expect(getOrtoPrimOrani([{ islemAdi: ORTO_PRIM_ORANI_ISLEM, birimPrim: 100 }])).toBe(100);
    expect(getOrtoPrimOrani([{ islemAdi: ORTO_PRIM_ORANI_ISLEM, birimPrim: -5 }])).toBe(55);
    expect(getOrtoPrimOrani([{ islemAdi: ORTO_PRIM_ORANI_ISLEM, birimPrim: 101 }])).toBe(55);
    expect(getOrtoPrimOrani([{ islemAdi: ORTO_PRIM_ORANI_ISLEM, birimPrim: 'abc' }])).toBe(55);
  });

  it('hesaplaOrtoPrim yüzdeyi 2 basamakla hesaplar', () => {
    expect(hesaplaOrtoPrim(40000, 55)).toBe(22000);
    expect(hesaplaOrtoPrim(1000, 33.33)).toBe(333.3);
    expect(hesaplaOrtoPrim(0, 55)).toBe(0);
    expect(hesaplaOrtoPrim(1000, 0)).toBe(0);
    expect(hesaplaOrtoPrim(null, undefined)).toBe(0);
  });

  // HATA: kayan nokta yuvarlama hatası — 10.05 * 10 / 100 = 1.005 ama 1 dönüyor.
  it('hesaplaOrtoPrim yarım kuruşu yukarı yuvarlar (10.05 × %10 → 1.01)', () => {
    expect(hesaplaOrtoPrim(10.05, 10)).toBe(1.01);
  });

  // HATA: -0.001 × 55 → -0 üretiyor (roundCurrency gibi -0 engeli yok).
  it('hesaplaOrtoPrim -0 üretmez', () => {
    expect(Object.is(hesaplaOrtoPrim(-0.001, 55), 0)).toBe(true);
  });

  it('implant marka ücretleri: özel tarife > varsayılan marka > İmplant Yerleştirme fallback', () => {
    const tarife = [
      { id: '1', kategori: IMPLANT_BRAND_CATEGORY, islemAdi: 'Straumann', hastaUcreti: 35000 },
      { id: '2', kategori: IMPLANT_BRAND_CATEGORY, islemAdi: 'OMNIcon', hastaUcreti: 12000 },
      { id: '3', kategori: 'Cerrahi & İmplantoloji', islemAdi: 'İmplant Yerleştirme', hastaUcreti: 9500 },
    ];
    expect(getImplantBrandTariffRows(tarife).map((r) => r.marka)).toEqual(['OMNIcon', 'Medigma', 'Straumann']);
    expect(hasImplantBrandFee('Straumann', tarife)).toBe(true);
    expect(hasImplantBrandFee('Osstem', tarife)).toBe(false);
    expect(hasImplantBrandFee('', tarife)).toBe(false);

    expect(getImplantBrandFee('OMNIcon', tarife)).toBe(12000); // özel fiyat varsayılanı ezer
    expect(getImplantBrandFee('Medigma', tarife)).toBe(25000); // sanal varsayılan
    expect(getImplantBrandFee('Straumann', tarife)).toBe(35000);
    expect(getImplantBrandFee('Osstem', tarife)).toBe(9500); // fallback: İmplant Yerleştirme
    expect(getImplantBrandFee(null, [])).toBe(0);
  });

  it('isPrimsizCerrahi primsiz cerrahi kalemlerini tanır', () => {
    expect(isPrimsizCerrahi('Kemik Grefti')).toBe(true);
    expect(isPrimsizCerrahi('Membran')).toBe(true);
    expect(isPrimsizCerrahi('Kapalı Sinüs Lifting')).toBe(true);
    expect(isPrimsizCerrahi('Açık Sinüs Lifting')).toBe(false);
    expect(isPrimsizCerrahi('İmplant Yerleştirme')).toBe(false);
    expect(isPrimsizCerrahi(null)).toBe(false);
  });
});

describe('cerrahi — malzeme bedeli ve ameliyat prim özeti', () => {
  it('ondalikSayi virgül/nokta ayrıştırır, <= 0 veya geçersizde 0 döner', () => {
    expect(ondalikSayi('0,5')).toBe(0.5);
    expect(ondalikSayi('1.25')).toBe(1.25);
    expect(ondalikSayi(0)).toBe(0);
    expect(ondalikSayi(-2)).toBe(0);
    expect(ondalikSayi('abc')).toBe(0);
    expect(ondalikSayi(null)).toBe(0);
  });

  it('kemikTozuBedeli cc × birim fiyatını tam TL yuvarlar', () => {
    expect(kemikTozuBedeli('0,5', 3000)).toBe(1500);
    expect(kemikTozuBedeli('0,75', 1001)).toBe(751);
    expect(kemikTozuBedeli(0, 3000)).toBe(0);
    expect(kemikTozuBedeli('1', null)).toBe(0);
  });

  it('ekIslemAdedi işlem türüne göre adet önceliğini uygular', () => {
    expect(ekIslemAdedi({ islem: CERRAHI_ISLEM.greft, adet: 5 }, 3)).toBe(1);
    expect(ekIslemAdedi({ islem: CERRAHI_ISLEM.acikSinus, adet: 2, disNo: '16' }, 4)).toBe(2);
    expect(ekIslemAdedi({ islem: CERRAHI_ISLEM.acikSinus, disNo: '16, 26' }, 4)).toBe(2);
    expect(ekIslemAdedi({ islem: CERRAHI_ISLEM.acikSinus }, 3)).toBe(3);
    expect(ekIslemAdedi({ islem: CERRAHI_ISLEM.acikSinus }, 0)).toBe(1);
    expect(ekIslemAdedi({ islem: CERRAHI_ISLEM.tekMembran, adet: 2 })).toBe(2);
    expect(ekIslemAdedi({ islem: CERRAHI_ISLEM.tekMembran })).toBe(1);
  });

  it('malzemeBedeli elle tutar > tarife hesabını uygular; malzeme dışı işlemde null döner', () => {
    const birimUcret = (islem) => (islem === CERRAHI_ISLEM.greft ? 4000 : 2500);
    expect(malzemeBedeli({ islem: CERRAHI_ISLEM.acikSinus }, birimUcret)).toBeNull();
    expect(malzemeBedeli({ islem: CERRAHI_ISLEM.greft, cc: '0,5' }, birimUcret)).toBe(2000);
    expect(malzemeBedeli({ islem: CERRAHI_ISLEM.greft, cc: '0,5', ucret: '1800' }, birimUcret)).toBe(1800);
    expect(malzemeBedeli({ islem: CERRAHI_ISLEM.greft, cc: '0,5', ucret: '0' }, birimUcret)).toBe(0);
    expect(malzemeBedeli({ islem: CERRAHI_ISLEM.greft, cc: '0,5', ucret: '-50' }, birimUcret)).toBe(0);
    expect(malzemeBedeli({ islem: CERRAHI_ISLEM.tekMembran, adet: 2 }, birimUcret)).toBe(5000);
  });

  // HATA: Membran için birimUcret tanımsız/undefined dönerse ekIslemAdedi(e) * undefined = NaN oluyor.
  it('malzemeBedeli birimUcret tanımsız döndüğünde NaN üretmez', () => {
    expect(malzemeBedeli({ islem: CERRAHI_ISLEM.tekMembran, adet: 2 }, () => undefined)).toBe(0);
  });

  it('ameliyatOzeti prim ve malzeme toplamlarını hesaplar, primsiz bayrağına ve primsiz cerrahiye uyar', () => {
    const primMap = {
      [CERRAHI_ISLEM.implant]: 2000,
      [CERRAHI_ISLEM.immediat]: 2500,
      [CERRAHI_ISLEM.acikSinus]: 1500,
      [CERRAHI_ISLEM.greft]: 999, // primsiz cerrahi olduğu için prim listesine girmemeli
    };
    const ucretMap = {
      [CERRAHI_ISLEM.greft]: 4000,
      [CERRAHI_ISLEM.tekMembran]: 2000,
    };
    const res = ameliyatOzeti({
      implantlar: [{ immediat: false }, { immediat: false }, { immediat: true }],
      ekIslemler: [
        { islem: CERRAHI_ISLEM.acikSinus },
        { islem: CERRAHI_ISLEM.greft, cc: '0,5' },
        { islem: CERRAHI_ISLEM.tekMembran, adet: 2 },
      ],
      birimPrim: (k) => primMap[k] || 0,
      birimUcret: (k) => ucretMap[k] || 0,
    });
    // İmplant 2×2000=4000 + İmmediat 1×2500=2500 + Açık Sinüs 3×1500=4500 = 11000
    expect(res.toplamPrim).toBe(11000);
    expect(res.prim.map((p) => p.etiket)).toEqual(['İmplant (2)', 'İmmediat İmplant (1)', 'Açık Sinüs (3)']);
    // Kemik tozu 0.5×4000=2000 + Membran 2×2000=4000 = 6000
    expect(res.toplamMalzeme).toBe(6000);

    // primsiz=true ise prim 0, malzeme korunur
    const primsizRes = ameliyatOzeti({
      implantlar: [{ immediat: false }],
      ekIslemler: [{ islem: CERRAHI_ISLEM.greft, cc: '1' }],
      primsiz: true,
      birimPrim: (k) => primMap[k] || 0,
      birimUcret: (k) => ucretMap[k] || 0,
    });
    expect(primsizRes.toplamPrim).toBe(0);
    expect(primsizRes.prim).toEqual([]);
    expect(primsizRes.toplamMalzeme).toBe(4000);

    // Boş liste
    expect(ameliyatOzeti({ birimPrim: () => 0, birimUcret: () => 0 })).toEqual({
      prim: [],
      toplamPrim: 0,
      malzeme: [],
      toplamMalzeme: 0,
    });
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

  it('hesaplaOrtoDurum anlaşılan, ödenen, kalan, bugünkü ödeme ve hekim payını hesaplar', () => {
    const r = hesaplaOrtoDurum({
      kart: { hasta: 'Ali', asama: 'aktif', primYuzde: 55, kontrolAraligi: '1a' },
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
    // Sistemden önce ödenen (orto_devir) hekim payı yazmaz: toplam (40000 - 10000) × %55, ödenen 7500,5 × %55
    expect(r.hekimToplam).toBe(16500);
    expect(r.hekimOdenen).toBe(4125.28);
    expect(r.hekimBugun).toBe(1375.28);
  });

  it('hesaplaOrtoDurum primYuzde null/undefined ise hekim payları null, 0 ise 0 döner', () => {
    const payments = [{ tarih: '2026-01-01', toplamTutar: 10000, tutar: 2000, ortoTur: 'orto' }];
    const nullYuzde = hesaplaOrtoDurum({
      kart: { hasta: 'Ali', asama: 'aktif', primYuzde: null },
      payments,
      todayIso: '2026-01-01',
    });
    expect(nullYuzde.hekimToplam).toBeNull();
    expect(nullYuzde.hekimOdenen).toBeNull();
    expect(nullYuzde.hekimBugun).toBeNull();

    const sifirYuzde = hesaplaOrtoDurum({
      kart: { hasta: 'Ali', asama: 'aktif', primYuzde: 0 },
      payments,
      todayIso: '2026-01-01',
    });
    expect(sifirYuzde.hekimToplam).toBe(0);
    expect(sifirYuzde.hekimOdenen).toBe(0);
  });

  it('hesaplaOrtoDurum indirim ve fazla ödemeyi doğru hesaplar', () => {
    const r = hesaplaOrtoDurum({
      kart: { hasta: 'Ali', asama: 'aktif', primYuzde: 50 },
      payments: [
        { tarih: '2026-01-01', toplamTutar: 20000, tutar: 15000, ortoTur: 'orto' },
        { tarih: '2026-02-01', toplamTutar: -6000, tutar: 0, ortoTur: 'orto' },
      ],
      todayIso: '2026-02-01',
    });
    expect(r.anlasilan).toBe(14000);
    expect(r.odenen).toBe(15000);
    expect(r.kalan).toBe(-1000);
    expect(r.hekimToplam).toBe(7000);
    expect(r.hekimOdenen).toBe(7500);
  });

  // HATA: paymentCard.js negatif tutarı Math.max(0, ...) ile sıfırlarken orto.js sıfırlamıyor.
  it('hesaplaOrtoDurum negatif ödeme tutarını 0 sayar (paymentCard ile tutarlı)', () => {
    const r = hesaplaOrtoDurum({
      kart: { hasta: 'Ali', asama: 'aktif', primYuzde: 50 },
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
