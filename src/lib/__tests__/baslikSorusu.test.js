import { describe, expect, it } from 'vitest';
import { baslikSorulur, baslikTakilanDisler, baslikYaniti, CERRAHI_ISLEM, hesaplaCerrahiDurum } from '../cerrahi';
import { computePatientOdontogram } from '../utils';
import { EMPTY_BASLIK, getBaslikError } from '../../components/BaslikChoice';

const evet = (...haric) => ({ answer: 'Evet', haric });

describe('"İyileşme başlığı takıldı mı?" sorusu', () => {
  it('yalnızca implant yerleştirmede sorulur', () => {
    expect(baslikSorulur(CERRAHI_ISLEM.implant)).toBe(true);
    expect(baslikSorulur(CERRAHI_ISLEM.immediat)).toBe(true);
    expect(baslikSorulur('İyileşme Başlığı Açma')).toBe(false);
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

  it('düzenlemede kayıtlı yanıt geri okunur', () => {
    expect(baslikYaniti(['24', '25'], '24, 25')).toEqual(evet());
    expect(baslikYaniti(['24'], '24, 25')).toEqual(evet('25'));
    expect(baslikYaniti([], '24, 25')).toEqual({ answer: 'Hayır', haric: [] });
    // Okunamadıysa yanıt uydurulmaz
    expect(baslikYaniti(undefined, '24, 25')).toEqual(EMPTY_BASLIK);
    // Yanlış girilen diş düzeltilince başlık yeni dişe geçer
    expect(baslikTakilanDisler('26', baslikYaniti(['24'], '24'))).toEqual(['26']);
  });
});

describe('diş şeması: ameliyatta takılan başlık', () => {
  const kayit = (id, islem, disNo, tarih, ek = {}) => ({ id, islem, disNo, tarih, saat: '', not: '', teslimDurumu: '', ...ek });
  const implant = kayit('i', CERRAHI_ISLEM.implant, '24, 25', '2026-12-26', { baslikDisler: ['24'] });

  it('başlık takılan diş başlıklı, diğeri yalnızca implant çizilir', () => {
    const map = computePatientOdontogram([implant]);
    expect(map[24]).toMatchObject({ implant: true, implantStage: 'healing' });
    expect(map[25]).toMatchObject({ implant: true, implantStage: '' });
  });

  it('sonraki adımlar ve söküm başlığın yerini alır', () => {
    const olcu2 = kayit('o', 'İmplant Üstü Porselen — 2. Ölçü', '24', '2027-03-26');
    expect(computePatientOdontogram([implant, olcu2])[24].implantStage).toBe('abutment');
    const sokum = kayit('s', CERRAHI_ISLEM.sokum, '24', '2027-03-26');
    expect(computePatientOdontogram([implant, sokum])[24]).toMatchObject({ implant: false, implantStage: '' });
  });
});
