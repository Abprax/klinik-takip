import { describe, expect, it } from 'vitest';
import { ilkVeSonFilm, kontrolZinciri } from '../implantKontrol';
import { hesaplaCerrahiDurum } from '../cerrahi';

const film = (id, filmTarihi, filmSaati = '', ek = {}) => ({
  id, filmTarihi, filmSaati, filmTuru: 'Panoramik', disNo: '', karar: '', ...ek,
});
const zincir = (filmler, ek = {}) =>
  kontrolZinciri({
    ameliyatlar: ['2026-12-19'], bitis: '2027-03-19', disler: [36], filmler, todayIso: '2027-06-01', ...ek,
  });
const ozet = (z) => z.filmler.map((f) => [f.id, f.durum]);

describe('işlem günü çekilen öncesi / sonrası filmleri', () => {
  it('ameliyat gününde yalnızca son film başlangıçtır, ikisi birbiriyle karşılaştırılmaz', () => {
    const z = zincir([film('sonra', '2026-12-19', '13:41'), film('once', '2026-12-19', '12:33')]);
    expect(ozet(z)).toEqual([['sonra', 'ameliyat']]);
    const kontrollu = zincir([
      film('once', '2026-12-19', '12:33'), film('sonra', '2026-12-19', '13:41'), film('k1', '2027-01-19', '10:00'),
    ]);
    expect(ilkVeSonFilm(kontrollu.filmler).map((f) => f.id)).toEqual(['sonra', 'k1']);
  });

  it('ameliyat gününde panoramik, sonradan çekilen fotoğrafa ya da başka dişin periapikaline yenilmez', () => {
    const z = zincir([
      film('pano', '2026-12-19', '12:00'),
      film('foto', '2026-12-19', '12:30', { filmTuru: 'Ağız İçi Fotoğraf' }),
      film('peri', '2026-12-19', '12:40', { filmTuru: 'Periapikal', disNo: '11' }),
    ]);
    expect(ozet(z)).toEqual([['pano', 'ameliyat']]);
  });

  it('ölçü / söküm gününde yalnızca işlemden önceki film sayılır', () => {
    const filmler = [film('once', '2027-04-01', '12:50'), film('sonra', '2027-04-01', '13:00')];
    expect(ozet(zincir(filmler, { adimGunleri: ['2027-04-01'] }))).toEqual([['once', 'sureSonu']]);
  });

  it('başlık gününde birden çok film varsa hiçbiri takip filmi değildir', () => {
    const gun = { adimGunleri: ['2027-04-01'], baslikGunleri: ['2027-04-01'] };
    const ikili = [film('k', '2027-03-10'), film('a', '2027-04-01', '12:50'), film('b', '2027-04-01', '13:00')];
    expect(ozet(zincir(ikili, gun))).toEqual([['k', 'kontrol']]);
    const elle = ikili.map((f) => (f.id === 'b' ? { ...f, karar: 'say' } : f));
    expect(zincir(elle, gun).filmler.map((f) => f.id)).toEqual(['k', 'b']);
  });

  it('başlık gününün tek panoramiği, yanında fotoğraf olsa da sayılır', () => {
    const gun = { adimGunleri: ['2027-04-01'], baslikGunleri: ['2027-04-01'] };
    const filmler = [film('foto', '2027-04-01', '12:40', { filmTuru: 'Ağız İçi Fotoğraf' }), film('pano', '2027-04-01', '12:50')];
    expect(ozet(zincir(filmler, gun))).toEqual([['pano', 'sureSonu']]);
  });

  it('ameliyat gününde başka dişe başlık da takıldıysa ameliyat kuralı geçerlidir', () => {
    const filmler = [film('once', '2026-12-19', '12:33'), film('sonra', '2026-12-19', '13:41')];
    const gun = { adimGunleri: ['2026-12-19'], baslikGunleri: ['2026-12-19'] };
    expect(ozet(zincir(filmler, gun))).toEqual([['sonra', 'ameliyat']]);
  });

  it('takip bittikten sonraki film takip filmi değildir', () => {
    const filmler = [film('a', '2027-04-01', '12:50'), film('b', '2027-04-20')];
    expect(ozet(zincir(filmler, { takipSonu: '2027-04-01' }))).toEqual([['a', 'sureSonu']]);
  });

  it('elle kontrol sayılan film elenmez', () => {
    const filmler = [film('once', '2027-01-19', '12:50'), film('sonra', '2027-01-19', '13:00', { karar: 'say' })];
    expect(ozet(zincir(filmler, { adimGunleri: ['2027-01-19'] }))).toHaveLength(2);
  });

  it('işlem yapılmayan günün filmlerine dokunulmaz', () => {
    const z = zincir([film('a', '2027-01-19', '10:00'), film('b', '2027-01-19', '10:10')]);
    expect(z.filmler).toHaveLength(2);
  });
});

describe('cerrahi kayıtlarından işlem günleri', () => {
  const kayit = (id, tarih, islem, disNo) => ({ id, hasta: 'Test', tarih, islem, disNo, doktorId: '', not: '' });
  const durum = (records, filmler, todayIso = '2027-06-01') =>
    hesaplaCerrahiDurum({ hasta: 'Test', records, filmler, todayIso }).kontrolFilmleri;
  const implant = kayit('1', '2026-12-19', 'İmplant Yerleştirme', '36');

  it('başlık takılınca takip o gün biter; başlık günü ve sonrasındaki filmler şeride girmez', () => {
    const k = durum([implant, kayit('2', '2027-04-01', 'İyileşme Başlığı Açma', '36')], [
      film('amel', '2026-12-19', '14:00'), film('once', '2027-04-01', '12:50'),
      film('sonra', '2027-04-01', '13:00'), film('protez', '2027-05-10'),
    ]);
    expect(ozet(k)).toEqual([['amel', 'ameliyat']]);
  });

  it('başka dişin başlığı takibi bitirmez, ama o günün filmleri kontrol sayılmaz', () => {
    const k = durum([implant, kayit('2', '2027-01-19', 'İyileşme Başlığı Açma', '16')], [
      film('once', '2027-01-19', '12:50'), film('sonra', '2027-01-19', '13:00'), film('k2', '2027-02-19'),
    ], '2027-03-01');
    expect(ozet(k)).toEqual([['k2', 'kontrol']]);
  });
});
