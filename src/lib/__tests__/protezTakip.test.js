import { describe, expect, it } from 'vitest';
import { cerrahiDurumlari } from '../cerrahi';
import { buildProtezListe, protezListele, protezMesaji, protezRandevuTaslagi } from '../protezTakip';

const BUGUN = '2026-12-26';
const IMP = 'İmplant Üstü Porselen — ';
const BASLIK = 'İyileşme Başlığı Açma';
const OLCU1 = `${IMP}Ölçü Postu ile Ölçü (1. Ölçü)`;
const OLCU2 = `${IMP}Abutment Seçimi ve Abutment Ölçüsü (2. Ölçü)`;
const METAL = `${IMP}Metal Altyapı Provası`;
const TESLIM = `${IMP}Simantasyon / Vidalama ve Teslim`;
const SABIT = 'Zirkon Kron / Köprü — ';
let no = 0;
const kayit = (tarih, islem, disNo = '36', ek = {}) => ({
  id: `k${(no += 1)}`, hasta: 'Ayşe Işık', tarih, islem, disNo, doktorId: 'dt', not: '', teslimDurumu: '', olusturmaZamani: `${tarih}T10:00:00Z`, ...ek,
});
const lab = (id, yon, durum, isAdi, tarih, ek = {}) => ({
  id, hasta: 'Ayşe Işık', yon, durum, isAdi, tarih, protezTuru: 'İmplant Üstü Porselen', lab: 'Osman Abi', disNo: '36', kaynakId: null, createdAt: `${tarih || '2026-12-20'}T11:00:00Z`, ...ek,
});
const randevu = (tarih, islem, ek = {}) => ({
  id: `r${(no += 1)}`, hasta: 'Ayşe Işık', tarih, baslangicSaati: '10:00', durum: 'Planlandı', islem, disNo: '', not: '', doktorId: 'dt', ...ek,
});
const liste = (records, { labItems = [], appointments = [], todayIso = BUGUN, hastalar = [] } = {}) =>
  buildProtezListe({
    records,
    labItems,
    appointments,
    hastalar,
    todayIso,
    cerrahiIsleri: cerrahiDurumlari({ records, appointments, todayIso }).flatMap((d) =>
      d.protezIsleri.map((p) => ({ ...p, hasta: d.hasta }))
    ),
  });
const isler = (...a) => liste(...a).flatMap((h) => h.isler);

describe('cerrahiden geçiş', () => {
  it('dikişi alınan başlık hastası ölçü bekleyenlerde ve randevu verileceklerdedir', () => {
    const k = [
      kayit('2026-08-01', 'İmplant Yerleştirme'),
      kayit('2026-12-10', BASLIK),
      kayit('2026-12-10', 'Sütür Atma'),
    ];
    expect(isler(k)).toEqual([]);
    const [is] = isler([...k, kayit('2026-12-18', 'Alveolit Pansumanı / Sütür Alımı', '')]);
    expect(is).toMatchObject({ aile: 'implant', disler: [36], olcuBekliyor: true, randevuVerilecek: true, siradakiIslem: OLCU1, beklemeGun: 16 });
  });

  it('başlıktan sonra 10 gün beklenir, sonra ölçü randevusu istenir', () => {
    const k = [kayit('2026-08-01', 'İmplant Yerleştirme'), kayit('2026-12-10', BASLIK)];
    const [bekleyen] = isler(k, { todayIso: '2026-12-19' });
    expect(bekleyen).toMatchObject({ olcuBekliyor: true, randevuVerilecek: false, baslikBitis: '2026-12-20' });
    expect(protezRandevuTaslagi(bekleyen, '2026-12-19').tarih).toBe('2026-12-20');
    const [dolan] = isler(k, { todayIso: '2026-12-20' });
    expect(dolan).toMatchObject({ randevuVerilecek: true, baslikBitis: '' });
    expect(protezRandevuTaslagi(dolan, '2026-12-22').tarih).toBe('2026-12-22');
  });

  it('başlık süresi içinde verilen ölçü randevusu görünür', () => {
    const [is] = isler([kayit('2026-08-01', 'İmplant Yerleştirme'), kayit('2026-12-20', BASLIK)], {
      appointments: [randevu('2027-01-02', OLCU1, { disNo: '36' })],
    });
    expect(is).toMatchObject({ randevu: { tarih: '2027-01-02' }, randevuVerilecek: false, baslikBitis: '2026-12-30' });
  });

  it('yeniden açılan ve tarihi belirsiz başlıkta bekleme yoktur', () => {
    const [yeniden] = isler([kayit('2026-01-01', 'İmplant Yerleştirme'), kayit('2026-05-01', TESLIM), kayit('2026-12-24', BASLIK)]);
    expect(yeniden).toMatchObject({ cikti: true, baslikBitis: '', randevuVerilecek: true });
    const [belirsiz] = isler([kayit('2026-12-24', BASLIK, '36', { not: '[Anamnez]' })]);
    expect(belirsiz).toMatchObject({ baslikBitis: '', randevuVerilecek: true });
  });

  it('dikişli başlıkta dikiş alımı hatırlatması 7. günde çıkar', () => {
    const k = [kayit('2026-08-01', 'İmplant Yerleştirme'), kayit('2026-12-10', BASLIK), kayit('2026-12-10', 'Sütür Atma')];
    const [d] = cerrahiDurumlari({ records: k, todayIso: '2026-12-17' });
    expect(d.acilGorevler.map((g) => [g.tur, g.tarih])).toEqual([['dikis', '2026-12-17']]);
  });

  it('başlığı açılmamış implant protez listesine girmez', () => {
    expect(isler([kayit('2026-08-01', 'İmplant Yerleştirme')])).toEqual([]);
  });

  it('ölçü alınınca tek iş kalır, ölçü bekleyenden çıkar', () => {
    const l = isler([kayit('2026-08-01', 'İmplant Yerleştirme'), kayit('2026-12-10', BASLIK), kayit('2026-12-10', OLCU1)]);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ olcuBekliyor: false, siradakiIslem: OLCU2 });
  });

  it('başlık malzeme belirtmez: varsayılan 1. ölçü önerilir', () => {
    const [is] = isler([kayit('2026-12-10', BASLIK)]);
    expect(is).toMatchObject({ malzeme: 'İmplant Üstü Protez', siradakiIslem: OLCU1 });
  });

  it('eski yazım (malzeme aşaması): kayıttaki malzemenin ölçüsü önerilir', () => {
    const [is] = isler([kayit('2026-12-10', `İmplant Üstü Zirkon — ${BASLIK}`)]);
    expect(is).toMatchObject({ malzeme: 'İmplant Üstü Zirkon', siradakiIslem: 'İmplant Üstü Zirkon — Ölçü Postu ile Ölçü (1. Ölçü)' });
  });
});

describe('lab ve randevu durumu', () => {
  const k = [kayit('2026-12-01', OLCU1), kayit('2026-12-10', OLCU2)];
  const giden = lab('g', 'giden', 'gitti', '2. Ölçü (Abutment)', '2026-12-11');

  it('işi labda olan hastaya randevu istenmez; gelince istenir', () => {
    const bekleyen = lab('b', 'gelen', 'bekleniyor', 'Metal Altyapı', '', { kaynakId: 'g' });
    const [labda] = isler(k, { labItems: [giden, bekleyen] });
    expect(labda).toMatchObject({ durum: 'labda', randevuVerilecek: false, lab: { lab: 'Osman Abi', gun: 15 } });
    const [geldi] = isler(k, { labItems: [giden, { ...bekleyen, durum: 'geldi', tarih: '2026-12-20' }] });
    expect(geldi).toMatchObject({ durum: 'klinik', randevuVerilecek: true, siradakiIslem: METAL, beklemeGun: 6 });
    expect(geldi.son.label).toContain('Labdan geldi');
  });

  it('gönderim bekleyen iş "Laba Gidecek"tedir', () => {
    const [is] = isler(k, { labItems: [{ ...giden, durum: 'bekleniyor' }] });
    expect(is).toMatchObject({ durum: 'gidecek', randevuVerilecek: false });
  });

  it.each([
    [METAL, true],
    ['metal prova', true], // MacroDental serbest metni
    ['Randevu', true], // ne olduğu yazılmamış
    ['Dolgu', false],
    ['kanal dolum', false],
  ])('"%s" randevusu protez randevusu sayılır mı: %s', (islem, sayilir) => {
    const [is] = isler(k, { appointments: [randevu('2026-12-29', islem)] });
    expect([Boolean(is.randevu), is.randevuVerilecek, Boolean(is.digerRandevu)]).toEqual([sayilir, !sayilir, !sayilir]);
  });

  it('başka dişin ya da başka türün protez randevusu sayılmaz; geçmiş randevu da sayılmaz', () => {
    const verilecek = (r) => isler(k, { appointments: [r] })[0].randevuVerilecek;
    expect(verilecek(randevu('2026-12-29', METAL, { disNo: '16' }))).toBe(true);
    expect(verilecek(randevu('2026-12-29', 'Total Protez — Dişli Prova', { disNo: 'Üst Çene' }))).toBe(true);
    expect(verilecek(randevu('2026-12-25', METAL))).toBe(true);
  });
});

describe('diş destekli, hareketli ve teslim', () => {
  it('diş destekli ve hareketli protezler de listelenir', () => {
    const l = isler([
      kayit('2026-12-10', `${SABIT}Preparasyon (Diş Kesimi)`, '14, 15'),
      kayit('2026-12-12', 'Total Protez — Metal Kaşık ile Ölçü (1. Ölçü)', 'Alt Çene'),
    ]);
    expect(l.map((i) => [i.aile, i.olcuBekliyor, i.siradakiIslem]).sort()).toEqual([
      ['hareketli', false, 'Total Protez — Kişisel Kaşık ile Fonksiyonel Ölçü (2. Ölçü)'],
      ['sabit', true, `${SABIT}Ölçü`],
    ]);
    expect(protezRandevuTaslagi(l.find((i) => i.aile === 'hareketli'), BUGUN)).toMatchObject({ tarih: BUGUN, disNo: 'Alt Çene' });
  });

  it('teslim edilen 30 gün görünür, randevu istemez; anamnez protezi görünmez', () => {
    const k = [kayit('2026-11-01', OLCU1), kayit('2026-12-10', TESLIM)];
    expect(isler(k)[0]).toMatchObject({ durum: 'teslim', randevuVerilecek: false, son: { tarih: '2026-12-10' } });
    expect(isler(k, { todayIso: '2027-01-15' })).toEqual([]);
    expect(isler([kayit('2026-12-10', 'İmplant Üstü Porselen', '36', { not: '[Anamnez]' })])).toEqual([]);
  });

  it('teslimden sonra çıkan protez yeniden açık iştir, takılınca kapanır', () => {
    const k = [kayit('2026-05-01', OLCU1), kayit('2026-06-01', TESLIM), kayit('2026-12-20', 'İmplant Üstü Protez Desimantasyonu (Abutment ile Çıktı)')];
    expect(isler(k)).toMatchObject([{ cikti: true, randevuVerilecek: true, siradaki: 'Protez yeniden takılacak' }]);
    // Aynı dişe yeniden açılan başlık ikinci bir iş oluşturmaz
    expect(isler([...k, kayit('2026-12-20', BASLIK)])).toHaveLength(1);
    expect(isler([...k, kayit('2026-12-24', 'İmplant Üstü Protez Resimantasyonu / Vidalama')])).toEqual([]);
  });

  it('60 gündür hareketi olmayan iş hareketsizdir; randevusu varsa değildir', () => {
    const k = [kayit('2026-10-01', OLCU1)];
    expect(isler(k)[0]).toMatchObject({ hareketsiz: true, beklemeGun: 86 });
    expect(isler(k, { appointments: [randevu('2026-12-29', OLCU2)] })[0].hareketsiz).toBe(false);
  });
});

describe('listeleme', () => {
  const kayitlar = [
    kayit('2026-12-20', OLCU1, '36', { hasta: 'Yeni' }),
    kayit('2026-11-20', OLCU1, '36', { hasta: 'Eski' }),
    kayit('2026-12-01', OLCU1, '36', { hasta: 'İki İşli' }),
    kayit('2026-12-05', `${SABIT}Ölçü`, '14', { hasta: 'iki işli' }),
  ];
  const l = liste(kayitlar, { hastalar: [{ id: 'h', hasta: 'İki İşli', telefon: '0555' }] });

  it('en uzun bekleyen üsttedir; aynı hastanın işleri tek satırda toplanır', () => {
    const v = protezListele(l, 'verilecek');
    expect(v.map((h) => [h.hasta, h.isler.length])).toEqual([['Eski', 1], ['İki İşli', 2], ['Yeni', 1]]);
    expect(v[1].telefon).toBe('0555');
  });

  it('tür filtresi hastada yalnız uyan işleri bırakır', () => {
    expect(protezListele(l, 'tumu', 'sabit').map((h) => [h.hasta, h.isler.map((i) => i.aile)])).toEqual([['İki İşli', ['sabit']]]);
  });

  it('mesaj işin aşamasına göre yazılır', () => {
    const [is] = l.find((h) => h.hasta === 'Yeni').isler;
    expect(protezMesaji('Yeni', is, 'Klinik')).toContain('protez tedavinizin bir sonraki aşaması için');
  });
});
