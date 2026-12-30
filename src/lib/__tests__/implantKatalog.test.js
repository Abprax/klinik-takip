import { describe, expect, it } from 'vitest';
import { MARKA_OLCULERI, katalogBirlestir, ogrenilecekler, satirEslestir } from '../implantKatalog';

const satir = { dis: '26', marka: 'OMNIcon', cap: 5, boy: null, ref: '', lot: '' };

describe('OMNIcon 6 mm boy', () => {
  it('listeden seçilebilir', () => {
    expect(MARKA_OLCULERI.OMNIcon.boy).toEqual([6, 8, 10, 11.5, 13]);
  });

  it('REF uydurulmaz, önceki ölçünün REF kodu da kalmaz', () => {
    const katalog = katalogBirlestir();
    expect(satirEslestir(katalog, satir, { boy: '6' }).ref).toBe('');
    expect(satirEslestir(katalog, { ...satir, boy: 10, ref: 'C-5010' }, { boy: '6' }).ref).toBe('');
  });

  it('elle yazılan REF öğrenilir, sonraki seçimde dolar', () => {
    const yeni = ogrenilecekler(katalogBirlestir(), [{ ...satir, boy: '6', ref: 'ornek-1' }]);
    expect(yeni).toMatchObject([{ marka: 'OMNIcon', ref: 'ORNEK-1', cap: 5, boy: 6 }]);
    expect(satirEslestir(katalogBirlestir(yeni), satir, { boy: '6' }).ref).toBe('ORNEK-1');
  });
});
