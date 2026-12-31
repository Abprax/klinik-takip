import { describe, expect, it } from 'vitest';
import { cerrahiDurumlari, CERRAHI_ISLEM, cerrahiRandevuluListe, hesaplaCerrahiDurum } from '../cerrahi';
import { takipRandevusu } from '../protezTakip';

const BASLIK = 'İyileşme Başlığı Açma';
const OLCU = 'İmplant Üstü Porselen — Ölçü Postu ile Ölçü (1. Ölçü)';
const AMELIYAT = '2026-12-26';
const kayit = (id, tarih, islem, disNo = '36', not = '') => ({ id, hasta: 'Deneme', tarih, islem, disNo, doktorId: 'k', not });
const implant = (disNo = '36', id = 'i1') => kayit(id, AMELIYAT, CERRAHI_ISLEM.implant, disNo);
const dikisAlindi = kayit('d', '2027-01-04', CERRAHI_ISLEM.dikisAlma, '');
const film = (filmTarihi, ek = {}) => ({ id: `f${filmTarihi}`, hasta: 'Deneme', filmTarihi, filmSaati: '', filmTuru: 'Panoramik', disNo: '', karar: '', ...ek });
const randevu = (tarih, islem, disNo = '36', ek = {}) => ({ id: `r${tarih}`, hasta: 'Deneme', tarih, baslangicSaati: '10:00', durum: 'Planlandı', islem, disNo, ...ek });
const baslikli = (...disler) => disler.map((disNo) => ({ kayitId: 'i1', disNo, baslik: true }));
const durum = (todayIso, records = [implant(), dikisAlindi], ek = {}) => hesaplaCerrahiDurum({ hasta: 'Deneme', records, todayIso, ...ek });
const gorev = (d, tur) => d.gorevler.find((g) => g.tur === tur);

describe('film aylık kontrolü kapatır', () => {
  it('dikiş alımı kontrol gününü ertelemez', () => {
    const d = durum('2027-01-10');
    expect(gorev(d, 'kontrol').tarih).toBe('2027-01-26');
    expect(d.sonKontrol).toBe('');
  });

  it('dikiş görevi açıkken kontrol sorulmaz, ama gelen film sayılır', () => {
    const d = durum('2027-01-22', [implant()], { filmler: [film('2027-01-20')] });
    expect(gorev(d, 'dikis')).toBeTruthy();
    expect(gorev(d, 'kontrol')).toBeUndefined();
    expect(d.kontrolFilmleri.kontroller).toHaveLength(1);
    expect(d.sonKontrol).toBe('2027-01-20');
  });

  it('film gelince hatırlatma kalkar, film silinince geri gelir', () => {
    const acil = (filmler) => durum('2027-01-27', undefined, { filmler }).acilGorevler.map((g) => g.tur);
    expect(acil([film('2027-01-26')])).toEqual([]);
    expect(acil([])).toEqual(['kontrol']);
  });

  it('kemik tozlu hastada kontroller 5. ayda da sürer', () => {
    const d = durum('2027-05-26', [implant(), dikisAlindi, kayit('g', AMELIYAT, CERRAHI_ISLEM.greft)]);
    expect(gorev(d, 'kontrol')).toBeTruthy();
    expect(d.kontrolFilmleri).toMatchObject({ greftli: true, bitis: '2027-06-26', ameliyatTarihi: AMELIYAT, birakildi: false });
  });

  it('süresi farklı implantlarda kontroller, bekleyen son implantın süresine kadar sürer', () => {
    const records = [implant('36'), implant('46', 'i2'), dikisAlindi, kayit('g', AMELIYAT, CERRAHI_ISLEM.greft, '46')];
    expect(durum('2027-03-01', records).kontrolFilmleri.bitis).toBe('2027-06-26');
    const olculu = durum('2027-05-01', [...records, kayit('o', '2027-03-27', OLCU, '36')]);
    expect(olculu.kontrolFilmleri).toMatchObject({ bitis: '2027-06-26', disler: [46] });
    expect(gorev(olculu, 'kontrol')).toBeTruthy();
  });

  it('aynı işlemde girilen implantlardan yalnızca kemik tozu yapılanın süresi 6 aydır', () => {
    const d = durum('2027-01-10', [implant('36, 46'), dikisAlindi, kayit('g', AMELIYAT, CERRAHI_ISLEM.greft, '46')]);
    expect(d.gorevler.filter((g) => g.tur === 'ust_yapi').map((g) => [g.dis, g.tarih])).toEqual([['36', '2027-03-26'], ['46', '2027-06-26']]);
  });

  it('farklı günlerde iki ameliyat: ilk implantın ölçüsü alınınca önceki filmler ve kontroller şeritte kalır', () => {
    const peri = (tarih) => film(tarih, { filmTuru: 'Periapikal', disNo: '36' });
    const filmler = [film(AMELIYAT), peri('2027-01-26'), film('2027-02-10'), film('2027-03-10'), peri('2027-04-10')];
    const records = [implant(), dikisAlindi, kayit('i2', '2027-02-10', CERRAHI_ISLEM.implant, '46'), kayit('d2', '2027-02-18', CERRAHI_ISLEM.dikisAlma, '')];
    const olcu36 = kayit('o', '2027-03-27', OLCU, '36');
    const d = durum('2027-04-12', [...records, olcu36], { filmler });
    expect(d.kontrolFilmleri.filmler.map((f) => f.durum)).toEqual(['ameliyat', 'kontrol', 'ameliyat', 'kontrol', 'ara']);
    expect(d.kontrolFilmleri).toMatchObject({ disler: [46], bitis: '2027-05-10', siradaki: '2027-04-10', olaganSure: true });
    const bitti = durum('2027-05-20', [...records, olcu36, kayit('o2', '2027-05-12', OLCU, '46')], { filmler });
    expect(bitti.kontrolFilmleri.filmler).toHaveLength(5);
    expect(bitti.kontrolFilmleri.siradaki).toBe('');
  });

  it('aynı ameliyatta ölçüsü alınan dişin eski periapikali kontrol olarak kalır', () => {
    const peri = film('2027-01-26', { filmTuru: 'Periapikal', disNo: '36' });
    const d = durum('2027-02-20', [implant('36, 46'), dikisAlindi, kayit('o', '2027-02-10', OLCU, '36')], { filmler: [peri] });
    expect(d.sonKontrol).toBe('2027-01-26');
  });

  it('önceden bitmiş ya da sökülmüş eski implantın filmleri yeni ameliyatın şeridine girmez', () => {
    const eski = [kayit('e', '2026-03-01', CERRAHI_ISLEM.implant, '14'), kayit('eo', '2026-06-10', OLCU, '14')];
    const d = durum('2027-01-10', [...eski, implant(), dikisAlindi], { filmler: [film('2026-04-01'), film(AMELIYAT)] });
    expect(d.kontrolFilmleri).toMatchObject({ ameliyatTarihi: AMELIYAT, disler: [36] });
    expect(d.kontrolFilmleri.filmler).toHaveLength(1);
  });

  it('dişi yazılmamış implantta periapikal hangi dişe ait olursa olsun sayılır', () => {
    const peri = film('2027-01-26', { filmTuru: 'Periapikal', disNo: '36' });
    expect(durum('2027-01-27', [implant('Alt Çene'), dikisAlindi], { filmler: [peri] }).sonKontrol).toBe('2027-01-26');
  });

  it('elle verilen üst yapı tarihinden sonraya kontrol çıkmaz', () => {
    const kart = { id: 'c', asama: 'takip', ustYapiTarihi: '2027-02-20', ustYapiBaz: AMELIYAT };
    const d = durum('2027-02-01', undefined, { kart, filmler: [film('2027-01-26')] });
    expect(gorev(d, 'kontrol')).toBeUndefined();
    expect(gorev(d, 'ust_yapi').tarih).toBe('2027-02-20');
  });

  it('elle verilen kontrol günü zincire işlenir', () => {
    const kart = { id: 'c', asama: 'takip', sonrakiKontrol: '2027-02-10', sonrakiKontrolBaz: AMELIYAT };
    expect(gorev(durum('2027-01-10', undefined, { kart }), 'kontrol')).toMatchObject({ tarih: '2027-02-10', elle: true });
    expect(durum('2027-01-06', [implant()], { kart }).kontrolFilmleri).toMatchObject({ siradaki: '2027-02-10', elle: true });
    expect(durum('2027-01-10').kontrolFilmleri.elle).toBe(false);
    const sonra = durum('2027-02-12', undefined, { kart, filmler: [film('2027-02-10')] });
    expect(gorev(sonra, 'kontrol')).toMatchObject({ tarih: '2027-03-10', elle: false });
  });

  it('film eksik yalnızca takibi süren hastada uyarı olur', () => {
    const records = [implant(), dikisAlindi, kayit('k', '2027-01-26', CERRAHI_ISLEM.kontrol, '')];
    expect(durum('2027-01-27', records).filmEksik).toBe(true);
    expect(durum('2027-01-27', records, { filmler: [film('2027-01-26')] }).filmEksik).toBe(false);
    expect(durum('2027-04-02', [...records, kayit('o', '2027-04-01', OLCU)]).filmEksik).toBe(false);
  });

  it('üst yapısı biten ya da takipten çıkarılan hastada şerit kalır, hatırlatma çıkmaz', () => {
    const biten = durum('2027-02-10', [implant(), dikisAlindi, kayit('o', '2027-02-08', OLCU)], { filmler: [film('2027-01-26')] });
    expect(biten.kontrolFilmleri).toMatchObject({ siradaki: '', birakildi: false });
    expect(biten.kontrolFilmleri.filmler).toHaveLength(1);
    const cikan = durum('2027-01-27', undefined, { kart: { id: 'c', asama: 'bitti', asamaTarihi: '2027-01-10' } });
    expect(gorev(cikan, 'kontrol')).toBeUndefined();
    expect(cikan.kontrolFilmleri.siradaki).toBe('');
  });

  it('anamnez implantta film şeridi yoktur', () => {
    expect(durum('2027-02-01', [kayit('a', '2026-12-01', CERRAHI_ISLEM.implant, '36', '[Anamnez]')]).kontrolFilmleri).toBeNull();
  });

  it('film hastaya büyük / küçük harf farkına bakılmadan bağlanır', () => {
    const [d] = cerrahiDurumlari({
      hastalar: [{ id: 'h', hasta: 'Deneme Işık' }],
      records: [{ ...implant(), hasta: 'Deneme Işık' }],
      filmler: [film('2027-01-26', { hasta: 'DENEME IŞIK' })],
      kararHazir: true,
      todayIso: '2027-01-27',
    });
    expect(d.kontrolFilmleri.filmler).toHaveLength(1);
    expect(d.kontrolFilmleri.kararHazir).toBe(true);
  });
});

describe('takibin bırakılması', () => {
  const DURUMLAR = [
    ['başlıklı implantta 1. ölçü', OLCU, baslikli('36')],
    ['başlıksız implantta iyileşme başlığı', BASLIK, []],
    ['başlıksız implantta doğrudan ölçü', OLCU, []],
  ];

  it.each(DURUMLAR)('%s randevusu takibi bırakır', (_, islem, olculer) => {
    const d = durum('2027-01-27', undefined, { olculer, appointments: [randevu('2027-04-20', islem)] });
    expect(gorev(d, 'kontrol')).toBeUndefined();
    expect(gorev(d, 'ust_yapi')).toMatchObject({ birakildi: true, randevu: { id: 'r2027-04-20' } });
    expect([d.asama, d.acilGorevler, d.kontrolFilmleri.birakildi, d.kontrolFilmleri.siradaki]).toEqual(['takip', [], true, '']);
  });

  it.each(DURUMLAR)('%s işlemi takibi bırakır', (_, islem, olculer) => {
    const d = durum('2027-01-27', [implant(), dikisAlindi, kayit('x', '2027-01-25', islem)], { olculer });
    expect(d.gorevler).toEqual([]);
  });

  it('randevu silinince, iptal edilince ya da günü geçince takip geri başlar', () => {
    const kontrol = (appointments) => gorev(durum('2027-01-30', undefined, { appointments }), 'kontrol');
    expect(kontrol([randevu('2027-02-02', BASLIK)])).toBeUndefined();
    const geri = { tarih: '2027-01-26', durum: 'gecmis', gecikmeGun: 4 };
    expect(kontrol([])).toMatchObject(geri);
    expect(kontrol([randevu('2027-02-02', BASLIK, '36', { durum: 'İptal' })])).toMatchObject(geri);
    expect(kontrol([randevu('2027-01-29', BASLIK)])).toMatchObject(geri);
  });

  it('başlığı takılı implantta başlık randevusu takibi bırakmaz', () => {
    const d = durum('2027-01-10', undefined, { olculer: baslikli('36'), appointments: [randevu('2027-02-02', BASLIK)] });
    expect(gorev(d, 'kontrol')).toBeTruthy();
    expect(gorev(d, 'ust_yapi').birakildi).toBe(false);
  });

  it('bir implantın ölçü randevusu ötekinin kontrolünü durdurmaz', () => {
    const d = durum('2027-03-20', [implant('36, 46'), dikisAlindi], {
      olculer: baslikli('36', '46'),
      appointments: [randevu('2027-03-25', OLCU, '36')],
      filmler: [film('2027-01-26')],
    });
    expect(gorev(d, 'kontrol')).toMatchObject({ tarih: '2027-02-26', randevu: null });
    const ust = d.gorevler.filter((g) => g.tur === 'ust_yapi').map((g) => [g.dis, g.birakildi, g.randevu?.id || null]);
    expect(ust).toEqual(expect.arrayContaining([['36', true, 'r2027-03-25'], ['46', false, null]]));
    expect(d.kontrolFilmleri.birakildi).toBe(false);
  });

  it('başka dişin başlık randevusu kontrolü randevulu göstermez', () => {
    const d = durum('2027-01-27', [implant('36, 46'), dikisAlindi], { appointments: [randevu('2027-02-05', BASLIK, '36')] });
    expect(gorev(d, 'kontrol').randevu).toBeNull();
  });

  it.each(['ilk ölçü', 'İ.ÖLÇÜ', '1.ölçü'])('serbest yazılmış "%s" randevusu ölçü randevusu sayılır', (ad) => {
    const a = takipRandevusu(randevu('2027-02-05', ad, ''), [implant()]);
    expect(a.islem).toBe(ad);
    const d = durum('2027-01-27', undefined, { appointments: [a] });
    expect([gorev(d, 'kontrol'), d.kontrolFilmleri.birakildi, d.randevular]).toEqual([undefined, true, []]);
    expect(cerrahiRandevuluListe({ appointments: [a], todayIso: '2027-01-27' })).toEqual([]);
  });

  it('serbest yazılmış başka iş ve implantı olmayan hastanın randevusu değişmez', () => {
    const dolgu = randevu('2027-02-05', 'dolgu', '');
    expect(takipRandevusu(dolgu, [implant()])).toBe(dolgu);
    const olcu = randevu('2027-02-05', 'ilk ölçü', '');
    expect(takipRandevusu(olcu, [])).toBe(olcu);
  });

  it.each(['ölçü', 'total ölçü', 'teslim', 'simantasyon'])('implant yazmayan "%s" randevusu geciken kontrolü gizlemez', (ad) => {
    for (const kayitlar of [[implant(), dikisAlindi], [implant(), dikisAlindi, kayit('b', '2027-01-15', BASLIK)]]) {
      const a = randevu('2027-02-10', ad, '');
      expect(takipRandevusu(a, kayitlar)).toBe(a);
    }
    const d = durum('2027-01-30', undefined, { appointments: [takipRandevusu(randevu('2027-02-10', ad, ''), [implant(), dikisAlindi])] });
    expect(gorev(d, 'kontrol').durum).toBe('gecmis');
  });

  it.each(['2.ölçü', 'imp teslim', 'iyileşme başlığı', 'abutment ölçü'])('implantı açıkça yazan "%s" randevusu takibi bırakır', (ad) => {
    const a = takipRandevusu(randevu('2027-02-10', ad, ''), [implant(), dikisAlindi]);
    expect(durum('2027-01-30', undefined, { appointments: [a] }).kontrolFilmleri.birakildi).toBe(true);
  });

  it('süren protezin serbest yazılmış provası öteki implantın takibini bırakmaz', () => {
    const kayitlar = [
      kayit('e', '2026-08-01', CERRAHI_ISLEM.implant, '46'),
      kayit('o', '2026-12-10', OLCU, '46'),
      kayit('o2', '2026-12-20', 'İmplant Üstü Porselen — Abutment Seçimi ve Abutment Ölçüsü (2. Ölçü)', '46'),
      implant(),
      dikisAlindi,
    ];
    const a = takipRandevusu(randevu('2027-02-05', 'metal prova', ''), kayitlar);
    expect(a.takip).toMatchObject({ disNo: '46' });
    expect(gorev(durum('2027-01-27', kayitlar, { appointments: [a] }), 'kontrol')).toBeTruthy();
  });

  it('diş numarasız randevu bekleyen bütün implantları bırakır', () => {
    const d = durum('2027-01-27', [implant('36, 46'), dikisAlindi], { appointments: [randevu('2027-02-05', OLCU, '')] });
    expect(gorev(d, 'kontrol')).toBeUndefined();
    expect(d.kontrolFilmleri.birakildi).toBe(true);
  });
});
