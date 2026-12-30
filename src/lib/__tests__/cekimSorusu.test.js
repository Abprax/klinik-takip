import { describe, expect, it } from 'vitest';
import { islemHatasi, islemKaydi, islemSorulari, yeniTaslak } from '../../components/hizliIslemTaslak';
import { CERRAHI_ISLEM, cekimiKayitsizDisler, cekimSorulur } from '../cerrahi';

const kayit = (islem, disNo, not = '') => ({ id: `${islem}${disNo}`, tarih: '2026-12-19', saat: '', islem, disNo, not });
const ortak = {
  hasta: 'Deneme Hasta', kayitsiz: false, doktorId: 'cerrah', tarih: '2026-12-30', saat: '', tarihBelirsiz: false,
  anamnez: false, arsiv: false, isAdmin: false, tarife: [], doctors: [], records: [], recordsLoading: false,
};
const t = (islem, disNo, ek = {}) => ({ ...yeniTaslak(), islem, disNo, dikis: { answer: 'Hayır', doktorId: '' }, ...ek });
const immediat = t(CERRAHI_ISLEM.immediat, '14');

describe('"Çekimi kim yaptı?" sorusu', () => {
  it('yalnızca immediat implantta sorulur ve yanıtsız kaydedilmez', () => {
    expect(cekimSorulur(CERRAHI_ISLEM.immediat)).toBe(true);
    expect(cekimSorulur(CERRAHI_ISLEM.implant)).toBe(false);
    expect(cekimSorulur('Geçici / İmmediat Protez')).toBe(false);
    expect(islemHatasi([immediat], 0, ortak)).toMatch(/Çekimi kim yaptı/);
    const tamam = { ...immediat, cekimDoktorId: 'd2' };
    expect(islemHatasi([tamam], 0, ortak)).toBe('');
    expect(islemKaydi(tamam, ortak).cekimDoktorId).toBe('d2');
    for (const x of [{ anamnez: true }, { arsiv: true }, { tarihBelirsiz: true }]) {
      expect(islemSorulari(immediat, { ...ortak, ...x }).showCekim).toBe(false);
    }
  });

  it('klinikte çekimi kayıtlı diş sorulmaz; anamnez çekimi sayılmaz', () => {
    const records = [kayit('Çekim', '14'), kayit('Çekim', '15', '[Anamnez]'), kayit('Dolgu', '16')];
    expect(cekimiKayitsizDisler(records, '14, 15, 16')).toEqual([15, 16]);
    expect(islemSorulari(immediat, { ...ortak, records }).showCekim).toBe(false);
  });

  it('aynı formda çekim: önce girildiyse sorulmaz, sonra girilirse engellenir', () => {
    const cekim = t('Çekim', '14');
    expect(islemHatasi([cekim, immediat], 1, ortak)).toBe('');
    expect(islemHatasi([{ ...immediat, cekimDoktorId: 'd2' }, cekim], 1, ortak)).toMatch(/immediat implantla birlikte/);
    expect(islemHatasi([{ ...immediat, cekimDoktorId: 'd2' }, t('Çekim', '24')], 1, ortak)).toBe('');
  });
});
