import { describe, expect, it } from 'vitest';
import { computePatientOdontogram, computePlannedOdontogram, evaluateKanalUstuDolgu } from '../utils';

const IMMEDIAT = 'İmmediat İmplant Yerleştirme';
const plan = (islem, disNo) => ({ id: `${islem}-${disNo}`, durum: 'Planlandı', islem, disNo });
const rec = (id, islem, disNo, tarih, saat = '', not = '') => ({ id, islem, disNo, tarih, saat, not, teslimDurumu: '' });

describe('immediat implant = aynı seansta çekim + implant', () => {
  it('planda ağızdaki dişin hem çekimi hem implantı görünür', () => {
    const map = computePlannedOdontogram([plan(IMMEDIAT, '15, 47')], {});
    expect(map[15]).toMatchObject({ extracted: true, implant: true });
    expect(map[47]).toMatchObject({ extracted: true, implant: true });
  });

  it('düz implantta ve zaten çekilmiş / implantlı dişte planlanan çekim gösterilmez', () => {
    const agiz = computePatientOdontogram([
      rec('a', 'Çekim', '24', '2026-01-01', '', '[Anamnez] [Tarih Belirsiz]'),
      rec('b', 'İmplant Yerleştirme', '36', '2026-01-01'),
    ]);
    const map = computePlannedOdontogram([plan(IMMEDIAT, '24, 36'), plan('İmplant Yerleştirme', '15')], agiz);
    [15, 24, 36].forEach((d) => expect(map[d]).toMatchObject({ extracted: false, implant: true }));
  });

  it.each([
    ['17:00 - 17:30', '18:00 - 18:15'],
    ['', '18:00 - 18:15'],
  ])('çekim aynı gün sonraki saate girilse de implant şemadan silinmez (%s)', (implantSaati, cekimSaati) => {
    const map = computePatientOdontogram([
      rec('a', IMMEDIAT, '15', '2026-12-19', implantSaati),
      rec('b', 'Çekim', '15', '2026-12-19', cekimSaati),
    ]);
    expect(map[15]).toMatchObject({ implant: true, extracted: false });
  });

  it('çekilen dişin eski kanalı Kanal Üstü Dolguya izin vermez', () => {
    const kayitlar = [rec('a', 'Kanal Dolumu', '15', '2026-12-10'), rec('b', IMMEDIAT, '15', '2026-12-19', '17:00')];
    expect(evaluateKanalUstuDolgu('15', kayitlar).allHaveCanal).toBe(false);
  });
});
