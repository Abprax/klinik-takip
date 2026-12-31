import { describe, expect, it } from 'vitest';
import { ilkVeSonFilm, kontrolZinciri, sabitlenecekKararlar } from '../implantKontrol';

let sira = 0;
const film = (filmTarihi, ek = {}) => ({
  id: `f${(sira += 1)}`, filmTarihi, filmSaati: '', filmTuru: 'Panoramik', disNo: '', karar: '', ...ek,
});
const zincir = (filmler = [], ek = {}) =>
  kontrolZinciri({
    ameliyatlar: ['2026-12-26'], bitis: '2027-03-26', disler: [36], filmler, kayitlar: [], todayIso: '2027-03-01', ...ek,
  });
const durumlar = (z) => z.filmler.map((f) => f.durum);

describe('film kontrolü kapatır', () => {
  it('kontrol gününden 8 gün önceki film kapatmaz, 7 gün önceki kapatır', () => {
    const erken = zincir([film('2027-01-18')]);
    expect([durumlar(erken), erken.siradaki]).toEqual([['ara'], '2027-01-26']);
    const uygun = zincir([film('2027-01-19')]);
    expect(uygun.filmler[0]).toMatchObject({ durum: 'kontrol', kontrolNo: 1, gunSonra: 24 });
    expect(uygun.siradaki).toBe('2027-02-19');
    expect(uygun.sonKontrol).toBe('2027-01-19');
  });

  it('geç film sonraki kontrolü kendi tarihinden kurar', () => {
    const z = zincir([film('2027-02-10')]);
    expect(z.kontroller).toEqual([{ no: 1, tarih: '2027-02-10', gunSonra: 46, filmEksik: false }]);
    expect(z.siradaki).toBe('2027-03-10');
  });

  it('süre sonuna denk gelen kontrol ayrıca çıkmaz', () => {
    expect(zincir([film('2027-01-26'), film('2027-02-26')]).siradaki).toBe('');
  });

  it('ameliyat günü çekilen film başlangıçtır, önceki film listeye girmez', () => {
    const z = zincir([film('2026-12-20'), film('2026-12-26')]);
    expect(z.filmler).toHaveLength(1);
    expect(z.filmler[0]).toMatchObject({ durum: 'ameliyat', kontrolNo: null, gunSonra: 0 });
    expect(z.siradaki).toBe('2027-01-26');
  });

  it('süre dolduktan sonra çekilen film süre sonu filmidir', () => {
    const z = zincir([film('2027-03-26')], { todayIso: '2027-04-01' });
    expect([durumlar(z), z.siradaki, z.kontroller]).toEqual([['sureSonu'], '', []]);
  });

  it('süre dolunca kontrol beklenmez', () => {
    expect(zincir([], { todayIso: '2027-03-25' }).siradaki).toBe('2027-01-26');
    expect(zincir([], { todayIso: '2027-03-26' }).siradaki).toBe('');
  });

  it('aynı gün çekilen iki film tek kontroldür', () => {
    const z = zincir([film('2027-01-26', { filmSaati: '11:00' }), film('2027-01-26', { filmSaati: '10:00' })]);
    expect(z.kontroller).toHaveLength(1);
    expect(z.filmler.map((f) => [f.filmSaati, f.durum, f.kontrolNo])).toEqual([['10:00', 'kontrol', 1], ['11:00', 'kontrol', 1]]);
  });

  it('bitewing kendiliğinden sayılmaz, elle sayılır; tomografi sayılır', () => {
    expect(durumlar(zincir([film('2027-01-26', { filmTuru: 'Bitewing' })]))).toEqual(['ara']);
    expect(durumlar(zincir([film('2027-01-26', { filmTuru: 'Bitewing', karar: 'say' })]))).toEqual(['kontrol']);
    expect(durumlar(zincir([film('2027-01-26', { filmTuru: 'Tomografi (CBCT)' })]))).toEqual(['kontrol']);
  });

  it('başka dişin periapikali kapatmaz, diş numarasız periapikal kapatır', () => {
    const peri = (disNo) => durumlar(zincir([film('2027-01-26', { filmTuru: 'Periapikal', disNo })]))[0];
    expect([peri('11'), peri('36'), peri('')]).toEqual(['ara', 'kontrol', 'kontrol']);
  });

  it('elle karar otomatik kuralın önüne geçer', () => {
    const say = zincir([film('2027-01-10', { karar: 'say' })]);
    expect([durumlar(say), say.siradaki]).toEqual([['kontrol'], '2027-02-10']);
    const sayma = zincir([film('2027-01-26', { karar: 'sayma' })]);
    expect([durumlar(sayma), sayma.siradaki]).toEqual([['ara'], '2027-01-26']);
  });

  it('tarihi boş, bozuk ya da ileri olan film yok sayılır', () => {
    expect(zincir([film(''), film('Belirsiz'), film(null), film('2027-05-05')]).filmler).toEqual([]);
    const sonra = { todayIso: '2027-03-10' };
    expect(zincir([film('2027-02-31'), film('2027-02-29'), film('2027-13-01'), film('2027-01-00')], sonra).filmler).toEqual([]);
    expect(zincir([], { ...sonra, kayitlar: ['2027-02-31'] }).kontroller).toEqual([]);
    expect(zincir([film('2027-02-28')], sonra).filmler).toHaveLength(1);
  });
});

describe('Kontrol Muayenesi kaydı', () => {
  it('filmsiz kayıt kontrolü kapatır, film eksik kalır', () => {
    const z = zincir([], { kayitlar: ['2027-01-26'] });
    expect([z.kontroller.length, z.filmEksik, z.siradaki]).toEqual([1, true, '2027-02-26']);
  });

  it('7 gün içinde gelen film uyarıyı kaldırır, ikinci kontrol oluşturmaz', () => {
    const icinde = zincir([film('2027-02-02')], { kayitlar: ['2027-01-26'] });
    expect([durumlar(icinde), icinde.kontroller.length, icinde.filmEksik, icinde.siradaki]).toEqual([['kontrol'], 1, false, '2027-02-26']);
    const disinda = zincir([film('2027-02-03')], { kayitlar: ['2027-01-26'] });
    expect([durumlar(disinda), disinda.filmEksik]).toEqual([['ara'], true]);
  });

  it('kayıttan en çok 7 gün önceki ara film o kontrole bağlanır', () => {
    const z = zincir([film('2027-01-13')], { kayitlar: ['2027-01-20'] });
    expect([durumlar(z), z.kontroller.length, z.filmEksik]).toEqual([['kontrol'], 1, false]);
    const eski = zincir([film('2027-01-12')], { kayitlar: ['2027-01-20'] });
    expect([durumlar(eski), eski.filmEksik]).toEqual([['ara'], true]);
  });

  it('aynı gün film ve kayıt tek kontroldür', () => {
    const z = zincir([film('2027-01-26')], { kayitlar: ['2027-01-26'] });
    expect([z.kontroller.length, z.filmEksik, z.siradaki]).toEqual([1, false, '2027-02-26']);
  });

  it('filmden sonraki 7 gün içinde girilen kayıt ayrı kontrol olmaz', () => {
    const z = zincir([film('2027-01-26')], { kayitlar: ['2027-01-29'] });
    expect([z.kontroller.length, z.siradaki]).toEqual([1, '2027-02-26']);
  });

  it('sayma denen film kayda bağlanmaz', () => {
    const z = zincir([film('2027-01-26', { karar: 'sayma' })], { kayitlar: ['2027-01-26'] });
    expect([durumlar(z), z.filmEksik]).toEqual([['ara'], true]);
  });

  it('ameliyat günündeki ve süre dolduktan sonraki kayıt aylık kontrol değildir', () => {
    const z = zincir([], { kayitlar: ['2026-12-26', '2027-03-28'], todayIso: '2027-04-01' });
    expect([z.kontroller, z.filmEksik]).toEqual([[], false]);
  });

  it('eski kontrolün film eksiği, sonraki filmli kontrolle uyarı olmaktan çıkar', () => {
    const z = zincir([film('2027-02-26')], { kayitlar: ['2027-01-26'] });
    expect(z.kontroller.map((k) => k.filmEksik)).toEqual([true, false]);
    expect(z.filmEksik).toBe(false);
  });
});

describe('kontrol günü', () => {
  it('elle verilen tarih geçerlidir, 7 günlük pencere ona göre işler', () => {
    const elle = { elleTarih: '2027-02-10', elleBaz: '2026-12-26' };
    expect(zincir([], elle).siradaki).toBe('2027-02-10');
    expect(durumlar(zincir([film('2027-01-26')], elle))).toEqual(['ara']);
    expect(durumlar(zincir([film('2027-02-03')], elle))).toEqual(['kontrol']);
  });

  it('ay sonunda taşmaz', () => {
    const son = { ameliyatlar: ['2026-12-31'], bitis: '2027-03-31' };
    expect(zincir([], son).siradaki).toBe('2027-01-31');
    expect(zincir([film('2027-01-31')], son).siradaki).toBe('2027-02-28');
  });

  it('ikinci ameliyat önceki kontrolleri silmez, sıradakini kendi gününden kurar', () => {
    const z = zincir([film('2027-01-26')], { ameliyatlar: ['2027-02-01', '2026-12-26'], bitis: '2027-05-01', todayIso: '2027-02-10' });
    expect(z.kontroller.map((k) => [k.no, k.tarih])).toEqual([[1, '2027-01-26']]);
    expect(z.siradaki).toBe('2027-03-01');
  });
});

describe('ilkVeSonFilm', () => {
  const sec = (...filmler) => ilkVeSonFilm(zincir(filmler, { todayIso: '2027-04-10' }).filmler).map((f) => f.filmTarihi);

  it('ameliyat filmini son kontrol filmiyle eşler, sonraki ara filmi atlar', () => {
    expect(sec(film('2026-12-26'), film('2027-01-26'), film('2027-02-26'), film('2027-03-01'))).toEqual(['2026-12-26', '2027-02-26']);
    expect(sec(film('2026-12-26'), film('2027-01-26'), film('2027-04-01'))).toEqual(['2026-12-26', '2027-04-01']);
  });

  it('ameliyat ya da kontrol filmi yoksa ilk ve son filmi alır', () => {
    expect(sec(film('2027-01-05'), film('2027-01-10'))).toEqual(['2027-01-05', '2027-01-10']);
    expect(sec(film('2027-01-26'), film('2027-01-28'))).toEqual(['2027-01-26', '2027-01-28']);
  });
});

describe('kontrol gününün elle değişmesi geçmişi değiştirmez', () => {
  // Kaydetme akışı: filmler o anki durumlarıyla sabitlenir, sonra yeni gün (ve varsa kontrol kaydı) işlenir
  const kaydet = (girdi, { elleTarih, elleBaz, kayit = '' }) => {
    const kararlar = new Map(sabitlenecekKararlar(girdi, { elleTarih, elleBaz, kayit }).map((k) => [k.filmId, k.karar]));
    return {
      ...girdi,
      filmler: girdi.filmler.map((f) => (kararlar.has(f.id) ? { ...f, karar: kararlar.get(f.id), otomatik: true } : f)),
      kayitlar: kayit ? [...girdi.kayitlar, kayit] : girdi.kayitlar,
      elleTarih,
      elleBaz,
    };
  };
  const girdi = (filmler, ek = {}) => ({
    ameliyatlar: ['2026-12-26'], bitis: '2027-06-26', disler: [36], filmler, kayitlar: [], elleTarih: '', elleBaz: '', todayIso: '2027-03-01', ...ek,
  });
  const gunler = (g) => kontrolZinciri(g).kontroller.map((k) => k.tarih);

  it('aynı kontrolün iki filmi, iki ziyaret sonra da tek kontroldür', () => {
    const ocak = [film('2027-01-20'), film('2027-01-26')];
    const ilk = kaydet(girdi(ocak, { todayIso: '2027-01-26' }), { elleTarih: '2027-03-01', elleBaz: '2027-01-26', kayit: '2027-01-26' });
    const ikinci = { ...ilk, filmler: [...ilk.filmler, film('2027-03-01')], todayIso: '2027-03-01' };
    const son = kaydet(ikinci, { elleTarih: '2027-03-20', elleBaz: '2027-03-01', kayit: '2027-03-01' });
    expect(gunler(son)).toHaveLength(2);
    expect(kontrolZinciri(son)).toMatchObject({ siradaki: '2027-03-20', filmEksik: false });
  });

  it('sonradan girilen eski kontrol kaydı, sonraki filmi kontrol olmaktan çıkarmaz', () => {
    const subat = film('2027-02-26');
    const son = kaydet(girdi([film('2027-01-26'), subat]), { elleTarih: '2027-04-05', elleBaz: '2027-02-26', kayit: '2027-01-20' });
    expect(kontrolZinciri(son)).toMatchObject({ sonKontrol: '2027-02-26', filmEksik: false, siradaki: '2027-04-05' });
  });

  it('karar tablosu olmasa da önceki kontroller durur', () => {
    const z = kontrolZinciri(girdi([film('2027-01-26'), film('2027-02-26')], { elleTarih: '2027-04-10', elleBaz: '2027-02-26' }));
    expect(z.kontroller.map((k) => k.tarih)).toEqual(['2027-01-26', '2027-02-26']);
    expect(z.siradaki).toBe('2027-04-10');
  });

  it('otomatik kuralın zaten aynı sonucu verdiği filme karar yazılmaz', () => {
    const g = girdi([film('2026-12-26'), film('2027-01-10'), film('2027-01-26')]);
    expect(sabitlenecekKararlar(g, { elleTarih: '2027-03-10', elleBaz: '2027-01-26' })).toEqual([]);
  });

  it('yeni günle durumu değişecek ara film ve önceki elle güne göre sayılmış film sabitlenir', () => {
    const ara = film('2027-01-10');
    expect(sabitlenecekKararlar(girdi([ara], { todayIso: '2027-01-11' }), { elleTarih: '2027-01-12', elleBaz: '2026-12-26' }))
      .toEqual([{ filmId: ara.id, karar: 'sayma' }]);
    const erken = film('2027-01-10');
    const g = girdi([erken], { elleTarih: '2027-01-12', elleBaz: '2026-12-26' });
    expect(gunler(g)).toEqual(['2027-01-10']);
    expect(sabitlenecekKararlar(g, { elleTarih: '2027-03-05', elleBaz: '2027-01-10' })).toEqual([{ filmId: erken.id, karar: 'say' }]);
  });

  it('aynı kayda bağlı erken filmlerden yalnızca biri sabitlenir, kontrol bölünmez', () => {
    // İlk kontrol elle 20 Ocak'a alınmış; 5 ve 8 Ocak filmleri 10 Ocak kaydına bağlı
    const g = girdi([film('2027-01-05'), film('2027-01-08')], { elleTarih: '2027-01-20', elleBaz: '2026-12-26', kayitlar: ['2027-01-10'] });
    const son = kaydet(g, { elleTarih: '2027-03-05', elleBaz: '2027-01-10' });
    expect(gunler(son)).toHaveLength(1);
    const ayniGun = [film('2027-01-10'), film('2027-01-10')];
    const h = girdi(ayniGun, { elleTarih: '2027-01-12', elleBaz: '2026-12-26' });
    const yeni = { elleTarih: '2027-03-05', elleBaz: '2027-01-10' };
    expect(sabitlenecekKararlar(h, yeni)).toHaveLength(1);
    expect(kontrolZinciri(kaydet(h, yeni)).filmler.map((f) => f.kontrolNo)).toEqual([1, 1]);
  });

  it('kendiliğinden sabitlenen film, sonradan girilen kontrol kaydına bağlanır; elle "sayma" bağlanmaz', () => {
    const yeni = { elleTarih: '2027-01-12', elleBaz: '2026-12-26' };
    const sonra = (f) => ({ ...kaydet(girdi([f], { todayIso: '2027-01-10' }), yeni), kayitlar: ['2027-01-12'], todayIso: '2027-01-12' });
    expect(kontrolZinciri({ ...sonra(film('2027-01-10')), kayitlar: [] }).kontroller).toEqual([]);
    const z = kontrolZinciri(sonra(film('2027-01-10')));
    expect([gunler(sonra(film('2027-01-10'))), z.filmEksik, z.filmler[0].durum]).toEqual([['2027-01-12'], false, 'kontrol']);
    expect(kontrolZinciri(sonra(film('2027-01-10', { karar: 'sayma' }))).filmEksik).toBe(true);
  });

  it('elle kararı olan filme dokunulmaz', () => {
    const g = girdi([film('2027-01-10', { karar: 'sayma' })], { todayIso: '2027-01-11' });
    expect(sabitlenecekKararlar(g, { elleTarih: '2027-01-12', elleBaz: '2026-12-26' })).toEqual([]);
  });
});
