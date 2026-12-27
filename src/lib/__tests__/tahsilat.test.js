import { describe, it, expect } from 'vitest';
import { ayKaydir, ayOzeti, bakiyeMetni, gunBasligi, odemeAlHastalari, son12Ay, sonTahsilatAyi } from '../tahsilat.js';

let sira = 0;
const odeme = (tarih, tutar, ek = {}) => ({
  id: `o${++sira}`, hasta: 'Örnek Hasta', tarih, tarihBitis: '', tutar, odemeYontemi: 'Nakit', ortoTur: '', aciklama: '',
  createdAt: `${tarih}T09:00:00Z`, ...ek,
});
const TL = (n) => `${n} TL`;

describe('ay gezgini', () => {
  it('yıl sınırını geçer', () => {
    expect(ayKaydir('2026-01', -1)).toBe('2025-12');
    expect(ayKaydir('2026-12', 1)).toBe('2027-01');
  });
});

describe('ayOzeti', () => {
  const odemeler = [
    odeme('2026-12-04', 7000),
    odeme('2026-12-18', 1800, { odemeYontemi: 'Kredi Kartı' }),
    odeme('2026-12-18', 3000, { ortoTur: 'orto' }),
    odeme('2026-12-10', 40000, { ortoTur: 'orto_devir' }),
    odeme('2026-11-30', 1000),
  ];

  it('yalnızca o ayı toplar; sistemden önceki devir toplama ve listeye girmez', () => {
    const o = ayOzeti(odemeler, '2026-12');
    expect(o.toplam).toBe(11800);
    expect(o.adet).toBe(3);
    expect(o.orto).toBe(3000);
    expect(o.devirAdet).toBe(1);
    expect(o.gruplar.flatMap((g) => g.odemeler).some((p) => p.ortoTur === 'orto_devir')).toBe(false);
  });

  it('yöntemleri büyük tutardan sıralar, kullanılmayan yöntemi yazmaz', () => {
    expect(ayOzeti(odemeler, '2026-12').yontemler).toEqual([
      { yontem: 'Nakit', toplam: 10000, adet: 2 },
      { yontem: 'Kredi Kartı', toplam: 1800, adet: 1 },
    ]);
  });

  it('günlere ayırır, yeni gün üstte', () => {
    expect(ayOzeti(odemeler, '2026-12').gruplar.map((g) => [g.gun, g.toplam])).toEqual([
      ['2026-12-18', 4800],
      ['2026-12-04', 7000],
    ]);
  });

  it('yöntem süzgeci listeyi daraltır ama ayın toplamını değiştirmez', () => {
    const o = ayOzeti(odemeler, '2026-12', 'Kredi Kartı');
    expect(o.toplam).toBe(11800);
    expect(o.gruplar.map((g) => [g.gun, g.toplam])).toEqual([['2026-12-18', 1800]]);
  });

  it('tarihi yaklaşık ödeme gün sayılmaz: en altta ayrı grupta durur, ay toplamına girer', () => {
    const o = ayOzeti([odeme('2026-09-01', 70000, { tarihBitis: '2026-12-31' }), odeme('2026-09-02', 500)], '2026-09');
    expect(o.toplam).toBe(70500);
    expect(o.gruplar.map((g) => g.gun)).toEqual(['2026-09-02', '']);
    expect(o.gruplar[1].toplam).toBe(70000);
  });

  it('kaydı olmayan ay boştur', () => {
    expect(ayOzeti(odemeler, '2026-10')).toEqual({ toplam: 0, adet: 0, orto: 0, devirAdet: 0, yontemler: [], gruplar: [] });
  });
});

describe('son12Ay', () => {
  const odemeler = [odeme('2026-12-04', 100), odeme('2026-02-04', 50), odeme('2025-09-04', 30), odeme('2026-12-05', 900, { ortoTur: 'orto_devir' })];

  it('içinde bulunulan ayla biter; boş aylar da yer alır', () => {
    const a = son12Ay(odemeler, '2026-11', '2026-12');
    expect(a).toHaveLength(12);
    expect(a[0].ay).toBe('2026-01');
    expect(a[11]).toEqual({ ay: '2026-12', toplam: 100, adet: 1 });
    expect(a[1].toplam).toBe(50);
    expect(a[2].toplam).toBe(0);
  });

  it('seçili ay daha eskiyse pencere onu gösterecek kadar geri kayar', () => {
    const a = son12Ay(odemeler, '2025-09', '2026-12');
    expect(a[11]).toEqual({ ay: '2025-09', toplam: 30, adet: 1 });
  });
});

describe('sonTahsilatAyi', () => {
  it('devirleri saymaz, kayıt yoksa boştur', () => {
    expect(sonTahsilatAyi([odeme('2026-11-04', 1), odeme('2026-12-04', 1, { ortoTur: 'orto_devir' })])).toBe('2026-11');
    expect(sonTahsilatAyi([])).toBe('');
  });
});

describe('gunBasligi', () => {
  it('bugünü ve dünü adıyla, ötekileri gün adıyla yazar', () => {
    expect(gunBasligi('2026-12-28', '2026-12-28')).toBe('Bugün · 28 Aralık 2026');
    expect(gunBasligi('2026-12-31', '2027-01-01')).toBe('Dün · 31 Aralık 2026');
    expect(gunBasligi('2026-12-24', '2026-12-28')).toBe('24 Aralık 2026, Perşembe');
    expect(gunBasligi('', '2026-12-28')).toBe('Tarih aralığı belirtilenler');
  });
});

describe('ödeme alınacak hasta', () => {
  const h = (hastaAdi, bakiye, toplamTutar = 1000) => ({ id: hastaAdi, hastaAdi, bakiye, toplamTutar, ortakHesap: '' });
  const hastalar = [h('Ali Veli', 0), h('İrem Işık', 500), h('Zeynep Ak', 9000), h('Can Öz', -200), h('Deniz Er', 0, 0)];

  it('arama boşken borçluları çok borçtan aza listeler', () => {
    expect(odemeAlHastalari(hastalar, '').map((x) => x.hastaAdi)).toEqual(['Zeynep Ak', 'İrem Işık']);
  });

  it('borçlu yoksa bütün hastaları gösterir', () => {
    expect(odemeAlHastalari([hastalar[0], hastalar[3]], '')).toHaveLength(2);
  });

  it('arama bütün hastalarda ve Türkçe harflerle yapılır', () => {
    expect(odemeAlHastalari(hastalar, ' irem ').map((x) => x.hastaAdi)).toEqual(['İrem Işık']);
    expect(odemeAlHastalari(hastalar, 'IŞIK').map((x) => x.hastaAdi)).toEqual(['İrem Işık']);
    expect(odemeAlHastalari(hastalar, 'ali').map((x) => x.hastaAdi)).toEqual(['Ali Veli']);
  });

  it('bakiyeyi dört durumda yazar', () => {
    expect(bakiyeMetni(hastalar[1], TL)).toBe('Kalan: 500 TL');
    expect(bakiyeMetni(hastalar[3], TL)).toBe('Avans: 200 TL');
    expect(bakiyeMetni(hastalar[0], TL)).toBe('Borç yok');
    expect(bakiyeMetni(hastalar[4], TL)).toBe('Tutar girilmemiş');
  });
});
