import { describe, expect, it } from 'vitest';
import { mesajGruplari, mesajZamani, numaraOrtaklari, randevuMetni, yeniMesajBildirimi } from '../gelenKutusu.js';

const m = (id, hastaId, dakika, ek = {}) => ({
  id, hastaId, hasta: `Hasta ${hastaId}`, doktorId: '', telefon: '905321112233', tur: 'yazi', metin: id,
  gelisZamani: new Date(2026, 11, 27, 10, dakika).toISOString(), ilgilenildiAt: '', ...ek,
});

describe('mesaj grupları', () => {
  it('hastanın mesajları tek grupta, eskiden yeniye; son mesajı yeni olan hasta üstte', () => {
    const g = mesajGruplari([m('a1', 'A', 1), m('b1', 'B', 5), m('a3', 'A', 9), m('a2', 'A', 3)]);
    expect(g.map((x) => x.hastaId)).toEqual(['A', 'B']);
    expect(g[0].mesajlar.map((x) => x.id)).toEqual(['a1', 'a2', 'a3']);
  });

  it('ayrı zamanlarda ilgilenilen mesajlar ayrı grup kalır', () => {
    const g = mesajGruplari([
      m('a1', 'A', 1, { ilgilenildiAt: '2026-12-27T08:00:00Z' }),
      m('a2', 'A', 2, { ilgilenildiAt: '2026-12-27T08:00:00Z' }),
      m('a3', 'A', 9, { ilgilenildiAt: '2026-12-27T09:00:00Z' }),
    ]);
    expect(g.map((x) => x.mesajlar.map((y) => y.id))).toEqual([['a3'], ['a1', 'a2']]);
  });
});

describe('mesaj zamanı', () => {
  const simdi = new Date(2026, 11, 27, 15, 0);
  it.each([
    ['bugün', new Date(2026, 11, 27, 9, 5), '09:05'],
    ['dün', new Date(2026, 11, 26, 23, 59), 'Dün 23:59'],
    ['daha eski', new Date(2026, 11, 3, 8, 0), '03.12 08:00'],
  ])('%s', (_ad, zaman, beklenen) => expect(mesajZamani(zaman.toISOString(), simdi)).toBe(beklenen));
});

describe('sonraki randevu', () => {
  const r = (tarih) => ({ tarih, saat: '10:30', doktorAdi: 'Dt. Örnek' });
  it.each([
    ['2026-12-31', '31.12 10:30 · Dt. Örnek'],
    ['2026-12-30', 'Bugün 10:30 · Dt. Örnek'],
  ])('%s', (tarih, beklenen) => {
    const bugun = tarih === '2026-12-30' ? tarih : '2026-12-29';
    expect(randevuMetni(r(tarih), bugun)).toBe(beklenen);
  });
  it('yarın (ay dönümünde de)', () => expect(randevuMetni(r('2027-01-01'), '2026-12-31')).toBe('Yarın 10:30 · Dt. Örnek'));
  it('hekim yazılmayabilir', () => expect(randevuMetni(r('2026-12-30'), '2026-12-30', { hekim: false })).toBe('Bugün 10:30'));
});

describe('ortak numara', () => {
  const hastalar = [
    { id: 'A', hastaAdi: 'Ayşe', telefon: '0532 111 22 33', telefon2: '' },
    { id: 'B', hastaAdi: 'Can', telefon: '', telefon2: '+905321112233' },
    { id: 'C', hastaAdi: 'Ali', telefon: '0533 000 00 00', telefon2: '' },
  ];
  it('aynı numaralı öteki hastalar', () => expect(numaraOrtaklari('905321112233', hastalar, 'A')).toEqual(['Can']));
});

describe('yeni mesaj bildirimi', () => {
  it('mesaj metni yazılmaz', () => expect(yeniMesajBildirimi([m('gizli', 'A', 1)])).toBe("Hasta A WhatsApp'tan mesaj gönderdi"));
  it('birden çok hasta tek bildirimde', () =>
    expect(yeniMesajBildirimi([m('a', 'A', 1), m('b', 'B', 2), m('b2', 'B', 3)])).toBe('2 hastadan yeni WhatsApp mesajı var'));
});
