import { describe, expect, it } from 'vitest';
import { cakisanRandevular } from '../randevuCakisma';
import { tahsilatToplami } from '../odemeTakip';

const randevu = (o = {}) => ({
  id: 'x',
  hasta: 'Ayşe Yıldız',
  doktorId: 'd1',
  baslangicSaati: '10:00',
  bitisSaati: '10:30',
  durum: 'Planlandı',
  ...o,
});
const yeni = (o = {}) => randevu({ id: '', hasta: 'Mehmet Özdemir', ...o });

describe('cakisanRandevular', () => {
  it('aynı hekimde üst üste binen saati bulur', () => {
    expect(cakisanRandevular(yeni({ baslangicSaati: '10:15', bitisSaati: '10:45' }), [randevu()])).toHaveLength(1);
    expect(cakisanRandevular(yeni({ baslangicSaati: '09:00', bitisSaati: '12:00' }), [randevu()])).toHaveLength(1);
  });
  it('art arda gelen randevular çakışma değildir', () => {
    expect(cakisanRandevular(yeni({ baslangicSaati: '10:30', bitisSaati: '11:00' }), [randevu()])).toEqual([]);
    expect(cakisanRandevular(yeni({ baslangicSaati: '09:30', bitisSaati: '10:00' }), [randevu()])).toEqual([]);
  });
  it('bitiş saati yoksa 30 dakika sayılır', () => {
    expect(cakisanRandevular(yeni({ baslangicSaati: '10:20' }), [randevu({ bitisSaati: '' })])).toHaveLength(1);
    expect(cakisanRandevular(yeni({ baslangicSaati: '10:30' }), [randevu({ bitisSaati: '' })])).toEqual([]);
  });
  it('başka hekim, gelmeyen / iptal randevu ve aynı hastanın ikinci işlemi çakışma sayılmaz', () => {
    const gun = [
      randevu({ doktorId: 'd2' }),
      randevu({ durum: 'Gelmedi' }),
      randevu({ durum: 'İptal' }),
      randevu({ hasta: 'MEHMET ÖZDEMİR' }),
    ];
    expect(cakisanRandevular(yeni(), gun)).toEqual([]);
  });
  it('hekimsiz ya da gelmedi / iptal olarak kaydedilen randevu denetlenmez', () => {
    expect(cakisanRandevular(yeni({ doktorId: '' }), [randevu({ doktorId: '' })])).toEqual([]);
    expect(cakisanRandevular(yeni({ durum: 'Gelmedi' }), [randevu()])).toEqual([]);
  });
  it('düzenlemede saat değişmediyse uyarmaz, değiştiyse uyarır', () => {
    const kendisi = yeni({ id: 'k' });
    const gun = [randevu(), kendisi];
    expect(cakisanRandevular({ ...kendisi, not: 'yeni not' }, gun)).toEqual([]);
    expect(cakisanRandevular({ ...kendisi, bitisSaati: '11:00' }, gun).map((a) => a.id)).toEqual(['x']);
  });
});

describe('tahsilatToplami', () => {
  it('sistemden önce ödenen orto tutarını kasaya girmiş saymaz', () => {
    expect(
      tahsilatToplami([
        { tutar: 1000 },
        { tutar: 2500.5, ortoTur: 'orto' },
        { tutar: 50000, ortoTur: 'orto_devir' },
        { tutar: 0, toplamTutar: 9000 },
      ])
    ).toBe(3500.5);
    expect(tahsilatToplami([])).toBe(0);
  });
});
