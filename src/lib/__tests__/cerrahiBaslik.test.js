import { describe, expect, it } from 'vitest';
import { cerrahiRandevuTaslagi, CERRAHI_ISLEM, hesaplaCerrahiDurum } from '../cerrahi';

const BASLIK = 'İyileşme Başlığı Açma';
const OLCU = 'İmplant Üstü Porselen — Ölçü Postu ile Ölçü (1. Ölçü)';
const kayit = (id, tarih, islem, disNo, not = '') => ({ id, hasta: 'Deneme', tarih, islem, disNo, doktorId: 'k', not });
const implant = (disNo = '36', islem = CERRAHI_ISLEM.implant) => kayit('i1', '2026-09-01', islem, disNo);
const durum = (todayIso, records, { olculer = [], appointments = [] } = {}) =>
  hesaplaCerrahiDurum({ hasta: 'Deneme', records, olculer, appointments, todayIso });
const isaretli = (...disler) => ({ olculer: disler.map((disNo) => ({ kayitId: 'i1', disNo, baslik: true })) });
const gorev = (d, tur) => d.gorevler.find((g) => g.tur === tur);

describe('ameliyatta takılan iyileşme başlığı', () => {
  it('iyileşme süresini değiştirmez, dikişi sorar, ölçüyü erken istemez', () => {
    const d = durum('2026-09-09', [implant()], isaretli('36'));
    expect(gorev(d, 'dikis').tarih).toBe('2026-09-08');
    expect(gorev(d, 'baslik')).toBeUndefined();
    expect(gorev(d, 'ust_yapi').tarih).toBe('2026-12-01');
    expect(d.implantlar[0]).toMatchObject({ baslik: true, ustYapida: false, protez: '' });
  });

  it('greftli implantta 6 ay beklenir', () => {
    const g = gorev(durum('2026-10-20', [implant(), kayit('g', '2026-09-01', CERRAHI_ISLEM.greft, '36')], isaretli('36')), 'ust_yapi');
    expect([g.tarih, g.hedef]).toEqual(['2027-03-01', '2027-03-01']);
  });

  it('yalnızca greft yapılan hastada implant 6 ay sonra beklenir', () => {
    const g = gorev(durum('2026-10-20', [kayit('g', '2026-09-01', CERRAHI_ISLEM.greft, '36')]), 'implant');
    expect(g.tarih).toBe('2027-03-01');
  });

  it('süre dolmak üzereyken 1. ölçü önerir; başlıksız implantta başlık açma önerisi sürer', () => {
    const taslak = (secenek) => {
      const d = durum('2026-11-28', [implant()], secenek);
      return cerrahiRandevuTaslagi(d, gorev(d, 'ust_yapi'), { todayIso: '2026-11-28' });
    };
    expect(taslak(isaretli('36'))).toMatchObject({ islem: OLCU, disNo: '36' });
    expect(taslak({})).toMatchObject({ islem: BASLIK, disNo: '36' });
  });

  it('süre dolunca iş cerrahiden proteze geçer; başlıksız implant cerrahide kalır', () => {
    const d = durum('2026-12-02', [implant()], isaretli('36'));
    expect(d.gorevler).toEqual([]);
    expect(d.protezIsleri).toEqual([{ tur: 'ust_yapi', tarih: '2026-12-01', yeniden: false, dis: [36] }]);
    const basliksiz = durum('2026-12-02', [implant()]);
    expect(gorev(basliksiz, 'ust_yapi')).toBeTruthy();
    expect(basliksiz.protezIsleri).toEqual([]);
  });

  it('bir kısmı başlıklıysa açma yalnızca kalan dişler için önerilir', () => {
    const d = durum('2026-12-02', [implant('36, 46')], isaretli('36'));
    const g = gorev(d, 'ust_yapi');
    expect(g).toMatchObject({ dis: '36, 46', baslikli: true, hepsiBaslikli: false });
    expect(cerrahiRandevuTaslagi(d, g, { todayIso: '2026-12-02' })).toMatchObject({ islem: BASLIK, disNo: '46' });
  });

  it('1. ölçü randevusu verilince "üst yapı zamanı" randevulu sayılır, ölçü yapılınca kapanır', () => {
    const randevu = { id: 'r', hasta: 'Deneme', tarih: '2026-12-05', baslangicSaati: '10:00', durum: 'Planlandı', islem: OLCU, disNo: '36' };
    const secenek = { ...isaretli('36'), appointments: [randevu] };
    expect(gorev(durum('2026-11-28', [implant()], secenek), 'ust_yapi').randevu?.id).toBe('r');
    const olculu = durum('2026-12-06', [implant(), kayit('o', '2026-12-05', OLCU, '36')], isaretli('36'));
    expect(gorev(olculu, 'ust_yapi')).toBeUndefined();
  });

  it('aynı gün ayrı işlem olarak girilmiş başlık da ameliyatın parçası sayılır', () => {
    const d = durum('2026-09-09', [implant('36', CERRAHI_ISLEM.immediat), kayit('b', '2026-09-01', BASLIK, '36')]);
    expect(d.implantlar[0]).toMatchObject({ baslik: true, baslikKaydi: true, ustYapida: false });
    expect(gorev(d, 'baslik')).toBeUndefined();
    expect(gorev(d, 'dikis')).toBeTruthy();
    expect(gorev(d, 'ust_yapi').tarih).toBe('2026-12-01');
  });

  it('aynı gün başka dişteki eski implantın başlığı normal izlenir', () => {
    const d = durum('2026-09-09', [
      implant('36'),
      kayit('e', '2026-03-01', CERRAHI_ISLEM.implant, '46'),
      kayit('b', '2026-09-01', BASLIK, '46'),
    ]);
    expect(d.protezIsleri).toEqual([{ tur: 'baslik', tarih: '2026-09-01', yeniden: false, dis: [46] }]);
    expect(gorev(d, 'dikis').dis).toBe('36');
    expect(d.implantlar.find((i) => i.dis === '36')).toMatchObject({ baslik: false, ustYapida: false });
    expect(d.implantlar.find((i) => i.dis === '46').ustYapida).toBe(true);
  });

  it('sonradan takılan dikişsiz başlık doğrudan proteze geçer', () => {
    const d = durum('2026-12-12', [implant(), kayit('b', '2026-12-03', BASLIK, '36')]);
    expect(d.gorevler).toEqual([]);
    expect(d.protezIsleri).toMatchObject([{ tur: 'baslik', dis: [36], tarih: '2026-12-03' }]);
    expect(gorev(d, 'ust_yapi')).toBeUndefined();
    expect(d.implantlar[0].baslik).toBe(false);
  });

  it('dikişli başlık dikiş alınana kadar cerrahide, sonra protezdedir', () => {
    const kayitlar = [implant(), kayit('b', '2026-12-03', BASLIK, '36'), kayit('s', '2026-12-03', 'Sütür Atma', '36')];
    const once = durum('2026-12-12', kayitlar);
    expect(once.gorevler.map((g) => g.tur)).toEqual(['dikis']);
    expect(once.protezIsleri).toEqual([]);
    const sonra = durum('2026-12-12', [...kayitlar, kayit('a', '2026-12-11', CERRAHI_ISLEM.dikisAlma, '')]);
    expect(sonra.gorevler).toEqual([]);
    expect(sonra.asama).toBe('bitti');
    expect(sonra.protezIsleri).toMatchObject([{ tur: 'baslik', dis: [36] }]);
    // Dikiş alımı hiç girilmediyse 30 gün sonra hasta yine proteze geçer, listeden düşmez
    expect(durum('2027-01-10', kayitlar).protezIsleri).toHaveLength(1);
    expect(durum('2027-08-10', kayitlar).protezIsleri).toHaveLength(1);
  });

  it('ölçü yapılınca ya da takipten çıkarılınca protez işi kapanır', () => {
    const kayitlar = [implant(), kayit('b', '2026-12-03', BASLIK, '36')];
    expect(durum('2026-12-20', [...kayitlar, kayit('o', '2026-12-12', OLCU, '36')]).protezIsleri).toEqual([]);
    const kapali = hesaplaCerrahiDurum({
      hasta: 'Deneme', records: kayitlar, todayIso: '2026-12-20', kart: { id: 'c', asama: 'bitti', asamaTarihi: '2026-12-15' },
    });
    expect(kapali.protezIsleri).toEqual([]);
  });
});
