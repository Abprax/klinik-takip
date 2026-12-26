import { describe, expect, it } from 'vitest';
import { baslikSorulur, baslikTakilanDisler, CERRAHI_ISLEM, hesaplaCerrahiDurum } from '../cerrahi';
import { EMPTY_BASLIK, getBaslikError } from '../../components/BaslikChoice';

const evet = (...haric) => ({ answer: 'Evet', haric });

describe('"İyileşme başlığı takıldı mı?" sorusu', () => {
  it('yalnızca implant yerleştirmede sorulur', () => {
    expect(baslikSorulur(CERRAHI_ISLEM.implant)).toBe(true);
    expect(baslikSorulur(CERRAHI_ISLEM.immediat)).toBe(true);
    expect(baslikSorulur('İmplant Üstü Porselen — İyileşme Başlığı (Gingiva Former) Açma / Takma')).toBe(false);
    expect(baslikSorulur('Dolgu')).toBe(false);
  });

  it('Evet: bütün dişler, işareti kaldırılanlar hariç; Hayır / yanıtsız: hiçbiri', () => {
    expect(baslikTakilanDisler('15', evet())).toEqual(['15']);
    expect(baslikTakilanDisler('35, 36', evet('36'))).toEqual(['35']);
    expect(baslikTakilanDisler('', evet())).toEqual(['']);
    expect(baslikTakilanDisler('15', { ...EMPTY_BASLIK, answer: 'Hayır' })).toEqual([]);
    expect(baslikTakilanDisler('15', null)).toEqual([]);
  });

  it('yanıtsız ya da dişsiz "Evet" kaydedilmez', () => {
    expect(getBaslikError(EMPTY_BASLIK, '15')).toMatch(/yanıtlayınız/);
    expect(getBaslikError(evet('35', '36'), '35, 36')).toMatch(/dişi seçiniz/);
    expect(getBaslikError(evet('36'), '35, 36')).toBe('');
    expect(getBaslikError({ ...EMPTY_BASLIK, answer: 'Hayır' }, '15')).toBe('');
  });

  it('yazılan diş anahtarı takipte okunur', () => {
    ['35, 36', '', 'Üst Çene'].forEach((disNo) => {
      const d = hesaplaCerrahiDurum({
        hasta: 'Deneme',
        records: [{ id: 'i', hasta: 'Deneme', tarih: '2026-12-26', islem: CERRAHI_ISLEM.implant, disNo, not: '' }],
        olculer: baslikTakilanDisler(disNo, evet()).map((dis) => ({ kayitId: 'i', disNo: dis, baslik: true })),
        todayIso: '2026-12-26',
      });
      expect(d.implantlar.every((i) => i.baslik)).toBe(true);
    });
  });
});
