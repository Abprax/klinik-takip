import { describe, it, expect } from 'vitest';
import {
  buildLegacyProtezNameMap,
  buildUnifiedProcedureCatalog,
  detectProcedureMeta,
  getProtezStageSortOrder,
  IYILESME_BASLIGI_ISLEM as BASLIK,
  isPrimsizCerrahi,
  PROTEZ_3LEVEL,
} from '../procedureCatalog.js';
import { buildDonusumAdimlari, buildProtezVakalari, classifyProtezIslem, protezOnAdimEksikleri } from '../protezVakalari.js';
import { macrodentalIslemOner } from '../macrodentalIslem.js';
import { classifyPlanProcedure, getProcedureUnitPrim, isImplantBridgeStage, resolvePatientOdontogram } from '../utils.js';

const IMP = 'İmplant Üstü Porselen — ';
const OLCU1 = `${IMP}Ölçü Postu ile Ölçü (1. Ölçü)`;
const OLCU2 = `${IMP}Abutment Seçimi ve Abutment Ölçüsü (2. Ölçü)`;
let seq = 0;
const kayit = (tarih, islem, disNo = '36', ek = {}) => {
  seq += 1;
  return { id: `k${seq}`, hasta: 'Test', tarih, saat: '', islem, disNo, not: '', teslimDurumu: '', olusturmaZamani: String(seq).padStart(4, '0'), ...ek };
};

describe('iyileşme başlığı: malzemeden bağımsız cerrahi işlem', () => {
  it('cerrahi listesinde tek işlemdir, protez malzemelerinin aşaması değildir', () => {
    expect(buildUnifiedProcedureCatalog([]).get('Cerrahi & İmplantoloji').map((i) => i.val)).toContain(BASLIK);
    const asamalar = PROTEZ_3LEVEL.flatMap((g) => g.materials.flatMap((m) => m.stages));
    expect(asamalar.filter((s) => s.includes('İyileşme Başlığı'))).toEqual([]);
    for (const m of PROTEZ_3LEVEL.flatMap((g) => g.materials)) {
      expect(m.stages.map((s) => Number(s.split('.')[0]))).toEqual(m.stages.map((_, i) => i + 1));
    }
  });

  it('kategorisi cerrahidir, primsizdir', () => {
    expect(detectProcedureMeta(BASLIK)).toMatchObject({ kategori: 'Cerrahi & İmplantoloji', isProtezStage: false, asksDelivery: false });
    expect(isPrimsizCerrahi(BASLIK)).toBe(true);
    expect(getProcedureUnitPrim(BASLIK, []) || 0).toBe(0);
  });

  it('sırası implant yerleştirme ile 1. ölçü arasındadır (eski yazım dahil)', () => {
    for (const ad of [BASLIK, IMP + BASLIK]) {
      expect(getProtezStageSortOrder(ad)).toBeGreaterThan(getProtezStageSortOrder('İmplant Yerleştirme'));
      expect(getProtezStageSortOrder(ad)).toBeLessThan(getProtezStageSortOrder(OLCU1));
    }
  });

  it('kron olarak çizilmez, diş şemasında başlıklı implant görünür', () => {
    expect(isImplantBridgeStage(BASLIK)).toBe(false);
    expect(classifyPlanProcedure(BASLIK)).toBe('');
    expect(resolvePatientOdontogram([kayit('2026-01-01', BASLIK)])[36]).toMatchObject({ implant: true, implantStage: 'healing', crown: '' });
  });

  it('sonraki ölçüyle aynı vakadadır, malzemeyi ölçü belirler', () => {
    const { vakalar } = buildProtezVakalari({
      records: [
        kayit('2026-01-01', 'İmplant Yerleştirme'),
        kayit('2026-04-01', BASLIK),
        kayit('2026-04-15', 'İmplant Üstü Zirkon — Ölçü Postu ile Ölçü (1. Ölçü)'),
      ],
    });
    expect(vakalar).toHaveLength(1);
    expect(vakalar[0]).toMatchObject({ material: 'İmplant Üstü Zirkon', materials: ['İmplant Üstü Zirkon'], eksikAdimlar: [] });
    expect(vakalar[0].events.filter((e) => e.recordId).map((e) => e.islem)[1]).toBe(BASLIK);
  });

  it('1. ölçü girilince eksik başlık malzemesiz adla tamamlanır; varsa eklenmez', () => {
    expect(protezOnAdimEksikleri([kayit('2026-04-15', OLCU1)])).toEqual([{ islem: BASLIK, disNo: '36' }]);
    expect(protezOnAdimEksikleri([kayit('2026-04-15', OLCU2)]).map((e) => e.islem)).toEqual([BASLIK, OLCU1]);
    for (const ad of [BASLIK, IMP + BASLIK]) {
      expect(protezOnAdimEksikleri([kayit('2026-04-01', ad), kayit('2026-04-15', OLCU1)])).toEqual([]);
    }
    expect(protezOnAdimEksikleri([kayit('2026-04-01', BASLIK)])).toEqual([]);
  });

  it('geçmişe dönük adımlarda implantla 1. ölçü arasında sorulur', () => {
    const adimlar = buildDonusumAdimlari({ material: 'İmplant Üstü Zirkon', teeth: [36] });
    expect(adimlar.slice(0, 3).map((a) => a.key)).toEqual(['cerrahi', 'iyilesme', 'olcu1']);
    expect(adimlar[1].islem).toBe(BASLIK);
  });

  it('MacroDental: başlıktan sonraki "1. ölçü" / "üst yapı" devam eden işten bulunur', () => {
    const records = [kayit('2026-04-01', BASLIK)];
    expect(macrodentalIslemOner('üst yapı', { records }).islem).toBe(OLCU1);
    expect(macrodentalIslemOner('zirkon 1. ölçü', { records }).islem).toBe('İmplant Üstü Zirkon — Ölçü Postu ile Ölçü (1. Ölçü)');
    expect(macrodentalIslemOner('iyileşme başlığı', { records })).toMatchObject({ islem: BASLIK, varsayilanMalzeme: '' });
  });

  it('uzun eski ad da aynı işlemdir', () => {
    const uzun = 'İyileşme Başlığı (Gingiva Former) Açma / Takma';
    expect(BASLIK).toBe('İyileşme Başlığı Açma');
    expect(classifyProtezIslem(uzun)).toMatchObject({ kind: 'asama', material: '', stageKey: 'iyilesme' });
    expect(protezOnAdimEksikleri([kayit('2026-04-01', uzun), kayit('2026-04-15', OLCU1)])).toEqual([]);
  });

  it('multi-unit ayrı adım değildir, iyileşme başlığı açma kapsar', () => {
    expect(PROTEZ_3LEVEL.flatMap((g) => g.materials.flatMap((m) => m.stages)).filter((s) => /multi-unit/i.test(s))).toEqual([]);
    expect(macrodentalIslemOner('multi unit açma').islem).toBe(BASLIK);
    const eksik = protezOnAdimEksikleri([kayit('2026-04-15', 'İmplant Üstü Hibrit / All-on-4 — Bar / Abutment Ölçüsü (2. Ölçü)')]);
    expect(eksik.map((e) => e.islem)).toEqual([BASLIK, 'İmplant Üstü Hibrit / All-on-4 — Ölçü Postu ile Ölçü (1. Ölçü)']);
  });

  it('numaralı eski aşama adları yeni sırada da çözülür', () => {
    const map = buildLegacyProtezNameMap();
    const cevir = (s) => map.get(s.toLocaleLowerCase('tr-TR'));
    expect(cevir('İmplant Üstü Porselen — 2. İmplant Üstü 1. Ölçü (Ölçü Postu ile)')).toBe(OLCU1);
    expect(cevir('İmplant Üstü Porselen — 6. İmplant Üstü Simantasyon / Vidalama ve Teslim')).toBe(`${IMP}Simantasyon / Vidalama ve Teslim`);
    expect(cevir('İmplant Üstü Monolitik Zirkon — 5. İmplant Üstü Simantasyon / Vidalama ve Teslim')).toBe('İmplant Üstü Monolitik Zirkon — Simantasyon / Vidalama ve Teslim');
  });
});
