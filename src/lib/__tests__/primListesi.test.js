import { describe, it, expect } from 'vitest';
import { gunAdi, primOzeti, sonPrimAyi } from '../primListesi.js';

const kayit = (id, tarih, toplamPrim, doktorId = 'a', ek = {}) => ({
  id, tarih, saat: '', hasta: 'Örnek Hasta', islem: 'Detpol', doktorId, adet: 1, birimPrim: toplamPrim, toplamPrim, not: '', ...ek,
});
const idler = (liste) => liste.map((k) => k.id);

const KAYITLAR = [
  kayit(1, '2026-12-05', 150, 'a', { saat: '10:00-10:30' }),
  kayit(2, '2026-12-05', 1000, 'b', { saat: '14:00-15:00' }),
  kayit(3, '2026-12-05', 100, 'a'),
  kayit(4, '2026-12-18', 150, 'b'),
  kayit(5, '2026-12-20', 0),
  kayit(6, '2026-11-30', 500),
  kayit(7, 'Belirsiz', 400, 'a', { not: '[Tarih Belirsiz]' }),
  kayit(8, '2026-12-21', 900, 'a', { not: '[Revize Edildi → Zirkonyum]' }),
];

describe('primOzeti', () => {
  it('yalnızca o ayın prim getiren, revize edilmemiş kayıtlarını toplar', () => {
    const o = primOzeti(KAYITLAR, '2026-12');
    expect(o.toplam).toBe(1400);
    expect(o.adet).toBe(4);
    expect(o.hekimler).toEqual([
      { doktorId: 'b', toplam: 1150, adet: 2 },
      { doktorId: 'a', toplam: 250, adet: 2 },
    ]);
  });

  it('varsayılan: yeni gün önce, gün toplamlarıyla; saati olmayan günün sonunda', () => {
    const { gruplar } = primOzeti(KAYITLAR, '2026-12');
    expect(gruplar.map((g) => [g.gun, g.toplam, idler(g.kayitlar)])).toEqual([
      ['2026-12-18', 150, [4]],
      ['2026-12-05', 1250, [2, 1, 3]],
    ]);
  });

  it('eskiden yeniye çevrilince günler ve saatler döner, saatsiz yine sonda kalır', () => {
    const { gruplar } = primOzeti(KAYITLAR, '2026-12', { yon: 'artan' });
    expect(gruplar.map((g) => idler(g.kayitlar))).toEqual([[1, 2, 3], [4]]);
  });

  it('prime göre tek liste; eşit primde yeni tarih önce', () => {
    expect(idler(primOzeti(KAYITLAR, '2026-12', { alan: 'prim' }).liste)).toEqual([2, 4, 1, 3]);
    expect(idler(primOzeti(KAYITLAR, '2026-12', { alan: 'prim', yon: 'artan' }).liste)).toEqual([3, 4, 1, 2]);
  });

  it('hekim seçilince toplam ve günler daralır, hekim düğmelerinin toplamı değişmez', () => {
    const o = primOzeti(KAYITLAR, '2026-12', { hekim: 'a' });
    expect(o.toplam).toBe(250);
    expect(o.gruplar.map((g) => g.toplam)).toEqual([250]);
    expect(o.tumu).toEqual({ toplam: 1400, adet: 4 });
    expect(o.hekimler).toHaveLength(2);
  });

  it('seçili hekimin o ay primi yoksa 0 ile listede kalır', () => {
    const o = primOzeti(KAYITLAR, '2026-11', { hekim: 'b' });
    expect(o.toplam).toBe(0);
    expect(o.hekimler).toContainEqual({ doktorId: 'b', toplam: 0, adet: 0 });
  });

  it('hekimi atanmamış kayıt toplamdan düşmez ve süzülebilir', () => {
    const o = primOzeti([...KAYITLAR, kayit(9, '2026-12-01', 75, '')], '2026-12', { hekim: 'yok' });
    expect(o.tumu.toplam).toBe(1475);
    expect(idler(o.liste)).toEqual([9]);
  });

  it('tarihi belirsiz kayıt hiçbir aya girmez, ayrıca bildirilir; hekim süzgecine uyar', () => {
    expect(primOzeti(KAYITLAR, '2026-12').belirsiz).toEqual({ toplam: 400, adet: 1 });
    expect(primOzeti(KAYITLAR, '2026-12', { hekim: 'b' }).belirsiz).toEqual({ toplam: 0, adet: 0 });
  });

  it('ayı belli, günü belirsiz kayıt ay toplamında kalır ve sıralama ne olursa olsun en sondadır', () => {
    const hepsi = [...KAYITLAR, kayit(9, '2026-12-31', 50, 'a', { not: '[Tarih Belirsiz]' })];
    for (const yon of ['azalan', 'artan']) {
      const o = primOzeti(hepsi, '2026-12', { yon });
      expect(o.toplam).toBe(1450);
      expect(o.gruplar.at(-1)).toMatchObject({ gun: '', toplam: 50 });
    }
  });
});

it('gunAdi günü haftanın günüyle yazar', () => {
  expect(gunAdi('2026-12-30')).toBe('30 Aralık Çarşamba');
  expect(gunAdi('')).toBe('Tarih belirsiz');
});

it('sonPrimAyi primi olan son ayı verir', () => {
  expect(sonPrimAyi(KAYITLAR)).toBe('2026-12');
  expect(sonPrimAyi([])).toBe('');
});
