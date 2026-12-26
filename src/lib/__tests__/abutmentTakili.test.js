import { describe, expect, it } from 'vitest';
import { getLabDisNo, isIlkOlcuIslem } from '../labFlows.js';
import { buildNoteWithTags, computePatientOdontogram, formatClinicalNote, parseAbutmentDisler, setAbutmentTag } from '../utils.js';

const OLCU1 = 'İmplant Üstü Porselen — Ölçü Postu ile Ölçü (1. Ölçü)';
const BASLIK = 'İmplant Üstü Porselen — İyileşme Başlığı (Gingiva Former) Açma / Takma';
const rec = (id, islem, disNo, tarih, not = '') => ({ id, islem, disNo, tarih, saat: '', not, teslimDurumu: '' });

describe('1. ölçüde abutmentı takılan diş', () => {
  it('şemada o diş abutment, ötekiler iyileşme başlığı görünür', () => {
    const map = computePatientOdontogram([
      rec('a', 'İmplant Yerleştirme', '14, 24, 25, 27', 'Belirsiz', '[Tarih Belirsiz]'),
      rec('b', BASLIK, '14', 'Belirsiz', '[Tarih Belirsiz]'),
      rec('c', BASLIK, '24, 25, 27', '2026-11-13'),
      rec('d', OLCU1, '14, 24, 25, 27', '2026-12-26', '[Abutment: 14] not'),
    ]);
    expect(map[14].implantStage).toBe('abutment');
    [24, 25, 27].forEach((d) => expect(map[d].implantStage).toBe('healing'));
  });

  it('etiket yazılır, okunur, kaldırılır; not düzenlemesinde ve imla düzeltmesinde korunur', () => {
    const not = setAbutmentTag('[Primsiz] serbest not', [24, 14]);
    expect(not).toBe('[Primsiz] [Abutment: 14, 24] serbest not');
    expect(parseAbutmentDisler(not)).toEqual([14, 24]);
    expect(parseAbutmentDisler(buildNoteWithTags({ not }))).toEqual([14, 24]);
    expect(parseAbutmentDisler(formatClinicalNote(not))).toEqual([14, 24]);
    expect(setAbutmentTag(not, [])).toBe('[Primsiz] serbest not');
  });

  it('lab işine o diş yazılmaz; başka işlemde ve bütün dişler abutmentlıyken dişler değişmez', () => {
    expect(getLabDisNo(OLCU1, '14, 24, 25, 27', '[Abutment: 14]')).toBe('24, 25, 27');
    expect(getLabDisNo(OLCU1, '14, 24', '')).toBe('14, 24');
    expect(getLabDisNo(OLCU1, '14', '[Abutment: 14]')).toBe('14');
    expect(getLabDisNo('Porselen Kron / Köprü — Ölçü', '14, 24', '[Abutment: 14]')).toBe('14, 24');
  });

  it('yalnız implant üstü 1. ölçüde sorulur', () => {
    expect(isIlkOlcuIslem(OLCU1)).toBe(true);
    expect(isIlkOlcuIslem(BASLIK)).toBe(false);
    expect(isIlkOlcuIslem('Total Protez — Metal Kaşık ile Ölçü (1. Ölçü)')).toBe(false);
    expect(isIlkOlcuIslem('İmplant Üstü Porselen — Abutment Seçimi ve Abutment Ölçüsü (2. Ölçü)')).toBe(false);
  });
});
