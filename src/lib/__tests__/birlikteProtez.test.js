import { describe, expect, it } from 'vitest';
import { getLabDisNo } from '../labFlows';
import { hastaProtezIsleri, protezListele, protezRandevuTaslagi } from '../protezTakip';
import {
  birlikteAdaylari,
  birlikteIslemleri,
  buildProtezVakalari,
  getActiveProtezQuickPresets,
  labIsiDisleri,
  protezOnAdimEksikleri,
} from '../protezVakalari';
import { buildNoteWithTags, formatClinicalNote, parseBirlikteDisler, setBirlikteTag } from '../utils';

const IMP = 'İmplant Üstü Porselen — ';
const SBT = 'Porselen Kron / Köprü — ';
const OLCU1 = `${IMP}Ölçü Postu ile Ölçü (1. Ölçü)`;
const OLCU2 = `${IMP}Abutment Seçimi ve Abutment Ölçüsü (2. Ölçü)`;
const METAL = `${IMP}Metal Altyapı Provası`;
const TESLIM = `${IMP}Simantasyon / Vidalama ve Teslim`;
const SBT_TESLIM = `${SBT}Glaze / Bitim ve Simantasyon (Teslim)`;
const IMPLANTLAR = '14, 24, 25, 27';
let no = 0;
const kayit = (tarih, islem, disNo, not = '', teslimDurumu = '') => ({
  id: `k${(no += 1)}`, hasta: 'Ayşe Işık', tarih, islem, disNo, doktorId: 'dt', not, teslimDurumu, olusturmaZamani: String(no).padStart(4, '0'),
});
const lab = (id, yon, durum, isAdi, tarih, disNo, kaynakId = null) => ({
  id, hasta: 'Ayşe Işık', yon, durum, isAdi, tarih, protezTuru: 'İmplant Üstü Porselen', lab: 'Osman Abi', disNo, kaynakId, createdAt: `${tarih || '2027-01-05'}T11:00:00Z`,
});
const IMP_TAG = '[Birlikte: 44]';
const SBT_TAG = `[Birlikte: ${IMPLANTLAR}]`;
const PREP = kayit('Belirsiz', `${SBT}Preparasyon (Diş Kesimi)`, '44', '[Anamnez] [Tarih Belirsiz]');
const TABAN = [
  kayit('Belirsiz', 'İmplant Yerleştirme', IMPLANTLAR, '[Tarih Belirsiz]'),
  kayit('2026-11-13', `${IMP}İyileşme Başlığı (Gingiva Former) Açma / Takma`, IMPLANTLAR),
  PREP,
  kayit('2026-12-26', OLCU1, IMPLANTLAR, '[Abutment: 14]'),
];
const IKINCI = [...TABAN, kayit('2027-01-05', OLCU2, IMPLANTLAR, IMP_TAG), kayit('2027-01-05', `${SBT}Ölçü`, '44', SBT_TAG)];
const vakalar = (records, labItems = []) => buildProtezVakalari({ records, labItems, today: '2027-01-06' }).vakalar;
const isler = (records, labItems = [], appointments = []) => hastaProtezIsleri({ records, labItems, appointments, todayIso: '2027-01-06' });

describe('birlikte etiketi', () => {
  it('yazılır, okunur ve not düzenlemesinde korunur', () => {
    const not = setBirlikteTag('[Primsiz] serbest not', [44]);
    expect(not).toBe('[Primsiz] [Birlikte: 44] serbest not');
    expect(parseBirlikteDisler(formatClinicalNote(buildNoteWithTags({ not })))).toEqual([44]);
  });

  it('2. ölçüden itibaren lab işine kesilmiş diş de yazılır, 1. ölçüye yazılmaz', () => {
    expect(getLabDisNo(OLCU2, IMPLANTLAR, IMP_TAG)).toBe('14, 24, 25, 27, 44');
    expect(getLabDisNo(OLCU1, IMPLANTLAR, `[Abutment: 14] ${IMP_TAG}`)).toBe('24, 25, 27');
    expect(getLabDisNo(`${SBT}Ölçü`, '44', SBT_TAG)).toBe('44');
  });
});

describe('tek vaka', () => {
  it('etiketsiz kayıtlar iki ayrı vaka kalır', () => {
    const l = vakalar(IKINCI.map((r) => ({ ...r, not: r.not.replace(/\[Birlikte[^\]]*\]/, '') })));
    expect(l).toHaveLength(2);
  });

  it('1. ölçüde etiketlenince kesilmiş diş vakaya preparasyonuyla girer', () => {
    const l = vakalar(TABAN.map((r) => (r.islem === OLCU1 ? { ...r, not: `${r.not} ${IMP_TAG}` } : r)));
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ aile: 'implant', teeth: [14, 24, 25, 27, 44], birlikteDisler: [44], anaDisler: [14, 24, 25, 27] });
    expect(l[0].events.some((e) => e.recordId === PREP.id)).toBe(true);
  });

  it('2. ölçü ve lab işi tek vakada, eksik lab adımı uydurulmadan görünür', () => {
    const labItems = [
      lab('g1', 'giden', 'gitti', '1. Ölçü (Ölçü Postu + Analog)', '2026-12-26', '24, 25, 27'),
      lab('a1', 'gelen', 'geldi', 'Abutment', '2027-01-03', '24, 25, 27', 'g1'),
      lab('g2', 'giden', 'gitti', '2. Ölçü (Abutment Ölçüsü)', '2027-01-05', '14, 24, 25, 27, 44'),
      lab('m2', 'gelen', 'bekleniyor', 'Metal Altyapı', '', '14, 24, 25, 27, 44', 'g2'),
    ];
    const l = vakalar(IKINCI, labItems);
    expect(l).toHaveLength(1);
    expect(l[0].material).toBe('İmplant Üstü Porselen');
    expect(l[0].birlikteMalzeme).toBe('Porselen Kron / Köprü');
    expect(l[0].eksikAdimlar).toEqual([]);
    expect(l[0].events.filter((e) => e.eksikLab)).toEqual([]);
  });

  it('yalnız implantlar teslim edilince iş kapanmaz, kesilmiş dişin teslimi beklenir', () => {
    const k = [...IKINCI, kayit('2027-01-06', TESLIM, IMPLANTLAR, IMP_TAG, 'Teslim Edildi')];
    const [v] = vakalar(k);
    expect(v).toMatchObject({ teslim: false, kalanTeeth: [44] });
    expect(isler(k)[0]).toMatchObject({ siradakiIslem: SBT_TESLIM });
    expect(getActiveProtezQuickPresets(k)[0]).toMatchObject({ siradakiIslem: SBT_TESLIM, siradakiDisler: [44] });
    const tam = vakalar([...k, kayit('2027-01-06', SBT_TESLIM, '44', SBT_TAG, 'Teslim Edildi')]);
    expect(tam).toHaveLength(1);
    expect(tam[0].teslim).toBe(true);
  });

  it('teslimden sonra kesilmiş dişe yapılan yeni protez ayrı vakadır', () => {
    const l = vakalar([
      ...IKINCI,
      kayit('2027-01-06', TESLIM, IMPLANTLAR, IMP_TAG, 'Teslim Edildi'),
      kayit('2027-01-06', SBT_TESLIM, '44', SBT_TAG, 'Teslim Edildi'),
      kayit('2027-06-01', `${SBT}Ölçü`, '44'),
    ]);
    expect(l).toHaveLength(2);
    expect(l.find((v) => !v.teslim)).toMatchObject({ aile: 'sabit', teeth: [44] });
  });

  it('eksik ön adımlar her diş için kendi malzemesiyle aranır', () => {
    const eksik = protezOnAdimEksikleri([
      kayit('2027-01-05', OLCU2, IMPLANTLAR, IMP_TAG),
      kayit('2027-01-05', `${SBT}Ölçü`, '44', SBT_TAG),
    ]);
    expect(eksik.filter((e) => e.disNo.includes('44')).map((e) => e.islem)).toEqual([`${SBT}Preparasyon (Diş Kesimi)`]);
    expect(eksik.filter((e) => e.islem.startsWith(IMP)).every((e) => e.disNo === IMPLANTLAR)).toBe(true);
  });
});

describe('protez listesi ve hızlı seçim', () => {
  it('liste tek satırdır, iki tür süzgecinde de çıkar, randevu taslağında yalnız implantlar yazar', () => {
    const l = isler(IKINCI);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ disler: [14, 24, 25, 27, 44], siradakiIslem: METAL, malzeme: 'İmplant Üstü Porselen + Porselen Kron / Köprü' });
    const liste = [{ hasta: 'Ayşe Işık', telefon: '', isler: l }];
    expect(protezListele(liste, 'tumu', 'sabit')).toHaveLength(1);
    expect(protezListele(liste, 'tumu', 'implant')).toHaveLength(1);
    expect(protezRandevuTaslagi(l[0], '2027-01-06')).toMatchObject({ islem: METAL, disNo: IMPLANTLAR });
  });

  it('hızlı seçim sıradaki adımı implantlarla doldurur', () => {
    const k = [...IKINCI, kayit('2027-01-10', METAL, IMPLANTLAR, IMP_TAG), kayit('2027-01-10', `${SBT}Metal Altyapı Provası`, '44', SBT_TAG)];
    const p = getActiveProtezQuickPresets(k);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ siradakiIslem: `${IMP}Dentin Provası`, siradakiDisler: [14, 24, 25, 27] });
  });
});

describe('"kesilmiş diş dahil mi" sorusu', () => {
  it('2. ölçüde kesilmiş, ölçüsü alınmamış diş sorulur ve yanıt beklenir', () => {
    expect(birlikteAdaylari({ records: TABAN, islem: OLCU2, disNo: IMPLANTLAR })).toEqual({ disler: [44], varsayilan: null });
  });

  it('birleştirilmiş vakada sonraki adımlarda diş seçili gelir', () => {
    expect(birlikteAdaylari({ records: IKINCI, islem: METAL, disNo: IMPLANTLAR })).toEqual({ disler: [44], varsayilan: [44] });
  });

  it('kesilmiş diş yoksa, 1. ölçüde ve birleştirilmemiş provada sorulmaz', () => {
    const bos = { disler: [], varsayilan: [] };
    expect(birlikteAdaylari({ records: TABAN.filter((r) => r !== PREP), islem: OLCU2, disNo: IMPLANTLAR })).toEqual(bos);
    expect(birlikteAdaylari({ records: TABAN, islem: OLCU1, disNo: IMPLANTLAR })).toEqual(bos);
    expect(birlikteAdaylari({ records: TABAN, islem: METAL, disNo: IMPLANTLAR })).toEqual(bos);
  });

  it('kronu takılmış ya da ölçüsü ayrıca alınmış kesilmiş diş sorulmaz', () => {
    const takili = [...TABAN, kayit('2026-12-20', SBT_TESLIM, '44', '', 'Teslim Edildi')];
    const olculu = [...TABAN, kayit('2026-12-20', `${SBT}Ölçü`, '44')];
    expect(birlikteAdaylari({ records: takili, islem: OLCU2, disNo: IMPLANTLAR }).disler).toEqual([]);
    expect(birlikteAdaylari({ records: olculu, islem: OLCU2, disNo: IMPLANTLAR }).disler).toEqual([]);
  });

  it('labdan abutment gelince sonraki işe abutmentı takılmış diş ve kesilmiş diş de girer', () => {
    const abutment = { protezTuru: 'İmplant Üstü Porselen', isAdi: 'Abutment', disNo: '24, 25, 27' };
    const bagli = TABAN.map((r) => (r.islem === OLCU1 ? { ...r, not: `${r.not} ${IMP_TAG}` } : r));
    expect(labIsiDisleri({ records: bagli, item: abutment })).toEqual({ disNo: IMPLANTLAR, birlikte: [44] });
    expect(labIsiDisleri({ records: TABAN, item: abutment })).toEqual({ disNo: IMPLANTLAR, birlikte: [] });
    const metal = { ...abutment, isAdi: 'Metal Altyapı', disNo: '14, 24, 25, 27, 44' };
    expect(labIsiDisleri({ records: IKINCI, item: metal })).toEqual({ disNo: IMPLANTLAR, birlikte: [44] });
    expect(labIsiDisleri({ records: [], item: metal })).toEqual({ disNo: metal.disNo, birlikte: [] });
  });

  it('karşılık gelen adım dişin kendi malzemesiyle bulunur', () => {
    const bul = (islem) => birlikteIslemleri({ records: IKINCI, islem, disler: [44] });
    expect(bul(OLCU2)).toEqual([{ islem: `${SBT}Ölçü`, disNo: '44' }]);
    expect(bul(METAL)).toEqual([{ islem: `${SBT}Metal Altyapı Provası`, disNo: '44' }]);
    expect(bul(`${IMP}Dentin Provası`)).toEqual([{ islem: `${SBT}Dentin Provası`, disNo: '44' }]);
    expect(bul(TESLIM)).toEqual([{ islem: SBT_TESLIM, disNo: '44' }]);
    expect(bul(OLCU1)).toEqual([]);
  });
});
