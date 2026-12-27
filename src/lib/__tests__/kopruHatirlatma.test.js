import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calistir, satir } from './kopruTaklidi.js';

// calistir() saati 25 Aralık 2026'ya kurar
const YARIN = { randevu_tarihi: '2026-12-26', randevu_saati: '10:00' };
const hatirlatma = (ek = {}) => satir('Ali Veli', 'randevu', { randevu_id: 'r1', ...YARIN, ...ek });
const randevu = (ek = {}) => ({
  id: 'r1', user_id: 'u', hasta: 'Ali Veli', tarih: '2026-12-26', baslangic_saati: '10:00', durum: 'Planlandı', ...ek,
});
const giden = (id) => satir(id, 'randevu', { durum: 'gonderildi', gonderim_zamani: new Date(2026, 11, 25, 9, 0).toISOString() });

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('köprü: sıradaki hatırlatma gönderilmeden önce randevuya bakılır', () => {
  it('planlı randevunun hatırlatması gider', async () => {
    const log = hatirlatma();
    expect(await calistir(10, [log], 20000, { randevular: [randevu()] })).toHaveLength(1);
    expect(log.durum).toBe('gonderildi');
  });

  it.each([
    ['silinmişse', { randevu_id: null }, []],
    ['iptal edilmişse', {}, [randevu({ durum: 'İptal' })]],
    ['başka güne alınmışsa', {}, [randevu({ tarih: '2026-12-28' })]],
    ['saati geçmişse', { randevu_tarihi: '2026-12-25', randevu_saati: '09:30' }, [randevu({ tarih: '2026-12-25', baslangic_saati: '09:30' })]],
  ])('randevu %s gitmez, nedeni yazılır', async (_ad, ek, randevular) => {
    const log = hatirlatma(ek);
    expect(await calistir(10, [log], 20000, { randevular })).toHaveLength(0);
    expect(log.durum).toBe('atlandi');
    expect(log.hata_mesaji).not.toBe('');
  });

  it('çok işlemli randevuda bir işlem silindiyse öteki işlem için gider', async () => {
    const log = hatirlatma({ randevu_id: null });
    expect(await calistir(10, [log], 20000, { randevular: [randevu({ id: 'r2' })] })).toHaveLength(1);
  });

  it('hasta adı düzeltildiyse yine gider', async () => {
    expect(await calistir(10, [hatirlatma()], 20000, { randevular: [randevu({ hasta: 'Ali Velioğlu' })] })).toHaveLength(1);
  });

  it('randevusu silinmiş hatırlatma günlük sınırı aşamaz, test mesajını da bekletmez', async () => {
    const log = hatirlatma({ randevu_id: null });
    const test = satir('T', 'test');
    const loglar = [giden('1'), giden('2'), log, test];
    expect(await calistir(10, loglar, 20000, { randevular: [randevu({ id: 'r2' })] })).toHaveLength(1);
    expect(log.durum).toBe('bekliyor');
    expect(test.durum).toBe('gonderildi');
  });
});

describe('köprü: gönderim hatası', () => {
  const hataVer = (statusCode) => async () => {
    throw Object.assign(new Error('Timed Out'), { output: { statusCode } });
  };

  it('sonucu belirsizse yeniden denenmeyecek biçimde işaretlenir', async () => {
    const log = hatirlatma();
    await calistir(10, [log], 20000, { randevular: [randevu()], sendMessage: hataVer(408) });
    expect(log.durum).toBe('atlandi');
    expect(log.hata_mesaji).toMatch(/doğrulanamadı/);
  });

  it('bağlantı kapalı olduğu için gitmediyse hata sayılır ve sonra yeniden denenebilir', async () => {
    const log = hatirlatma();
    await calistir(10, [log], 20000, { randevular: [randevu()], sendMessage: hataVer(428) });
    expect(log.durum).toBe('hata');
  });
});
