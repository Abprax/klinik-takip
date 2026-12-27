import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calistir, satir } from './kopruTaklidi.js';

describe('köprü: ödeme mesajı sırası', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('gönderim saatinde gider', async () => {
    const loglar = [satir('A', 'odeme')];
    expect(await calistir(10, loglar)).toHaveLength(1);
    expect(loglar[0].durum).toBe('gonderildi');
  });

  it('gece gitmez, sırada bekler; öteki mesajları da bekletmez', async () => {
    const loglar = [satir('A', 'odeme'), satir('T', 'test')];
    expect(await calistir(22, loglar)).toHaveLength(1);
    expect(loglar.map((l) => l.durum)).toEqual(['bekliyor', 'gonderildi']);
  });

  it('günlük sınır dolduysa bekler; telefonla arama sınıra sayılmaz', async () => {
    const giden = (id, tur) => satir(id, tur, { durum: 'gonderildi', gonderim_zamani: new Date(2026, 11, 25, 9, 0).toISOString() });
    const dolu = [giden('1', 'odeme'), giden('2', 'randevu'), satir('A', 'odeme')];
    expect(await calistir(12, dolu)).toHaveLength(0);
    const aramali = [giden('1', 'odeme'), giden('2', 'odeme_arama'), satir('A', 'odeme')];
    expect(await calistir(12, aramali)).toHaveLength(1);
  });

  it('iki ödeme mesajı arasında ayardaki süre kadar beklenir', async () => {
    const loglar = [satir('A', 'odeme'), satir('B', 'odeme')];
    const zaman = await calistir(10, loglar, 120000);
    expect(zaman).toHaveLength(2);
    expect(zaman[1] - zaman[0]).toBeGreaterThanOrEqual(60000);
  });
});
