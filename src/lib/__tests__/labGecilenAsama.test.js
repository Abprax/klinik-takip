import { describe, expect, it } from 'vitest';
import { REVIZYON_STEP_NAME, isLabStepPassed } from '../labFlows';

const IMP = 'İmplant Üstü Porselen — ';
const DENTIN = `${IMP}Dentin Provası`;
const METAL = `${IMP}Metal Altyapı Provası`;
const OLCU2 = `${IMP}Abutment Seçimi ve Abutment Ölçüsü (2. Ölçü)`;
const bekleyen = (x) => ({
  protezTuru: 'İmplant Üstü Porselen', isAdi: 'Metal Altyapı (Prova Sonrası)', disNo: '15, 16', tarih: '2026-12-19', ...x,
});
const kayit = (islem, x) => ({ islem, disNo: '15, 16', tarih: '2026-12-29', ...x });

describe('gönderim bekleyen işin aşaması geçilmiş mi', () => {
  it('sonraki aşama klinikte yapıldıysa eski gönderim geçilmiştir', () => {
    expect(isLabStepPassed(bekleyen(), kayit(DENTIN))).toBe(true);
    expect(isLabStepPassed(bekleyen({ isAdi: '1. Ölçü (Ölçü Postu + Analog)' }), kayit(OLCU2))).toBe(true);
    expect(isLabStepPassed(bekleyen({ isAdi: '2. Ölçü (Abutment Ölçüsü)' }), kayit(METAL))).toBe(true);
    expect(
      isLabStepPassed(bekleyen({ protezTuru: 'Total Protez', isAdi: '1. Ölçü (Metal Kaşık)', disNo: '' }), {
        islem: 'Total Protez — Kişisel Kaşık ile Fonksiyonel Ölçü (2. Ölçü)', disNo: 'Tüm Çene (Alt + Üst)', tarih: '2026-12-29',
      })
    ).toBe(true);
  });

  it('aynı aşama, önceki aşama, aynı gün ya da daha eski kayıt işi kapatmaz', () => {
    expect(isLabStepPassed(bekleyen(), kayit(METAL))).toBe(false);
    expect(isLabStepPassed(bekleyen(), kayit(OLCU2))).toBe(false);
    expect(isLabStepPassed(bekleyen(), kayit(DENTIN, { tarih: '2026-12-19' }))).toBe(false);
    expect(isLabStepPassed(bekleyen(), kayit(DENTIN, { tarih: 'Belirsiz' }))).toBe(false);
  });

  it('eksik üye, başka protez türü, revizyon ve glaze gönderimi açık kalır', () => {
    expect(isLabStepPassed(bekleyen({ disNo: '15, 16, 46' }), kayit(DENTIN))).toBe(false);
    expect(isLabStepPassed(bekleyen({ disNo: '' }), kayit(DENTIN))).toBe(false);
    expect(isLabStepPassed(bekleyen(), kayit('Porselen Kron / Köprü — Dentin Provası'))).toBe(false);
    expect(isLabStepPassed(bekleyen({ isAdi: REVIZYON_STEP_NAME }), kayit(DENTIN))).toBe(false);
    expect(isLabStepPassed(bekleyen({ isAdi: "Glaze'e Gönderim" }), kayit(DENTIN))).toBe(false);
  });

  it('üst çenenin kaydı alt çenenin işini kapatmaz', () => {
    const alt = bekleyen({ protezTuru: 'Total Protez', isAdi: '1. Ölçü (Metal Kaşık)', disNo: 'Alt Çene' });
    const olcu = (disNo) => ({ islem: 'Total Protez — Kişisel Kaşık ile Fonksiyonel Ölçü (2. Ölçü)', disNo, tarih: '2026-12-29' });
    expect(isLabStepPassed(alt, olcu('Üst Çene'))).toBe(false);
    expect(isLabStepPassed(alt, olcu('Tüm Çene (Alt + Üst)'))).toBe(true);
  });
});
