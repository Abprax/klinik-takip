import { describe, expect, it } from 'vitest';
import {
  hatirlatilanNotlar,
  hekimeOzelOzet,
  hekimeOzelTakipler,
  katlamaOzeti,
  katlanacaklar,
  randevuBolumleri,
  randevuGruplari,
  sonrakiRandevuGunu,
  sonucuGirilmedi,
  takipSatirlari,
} from '../anaSayfa';

let no = 0;
const r = (bas, hasta, durum = 'Planlandı', x = {}) => ({
  id: `r${(no += 1)}`, tarih: '2026-12-28', baslangicSaati: bas, bitisSaati: '', hasta, doktorId: 'd1', islem: 'Muayene', durum, ...x,
});
const adlar = (gruplar) => gruplar.map((g) => g.hasta);

describe('randevu grupları', () => {
  it('aynı saat, hasta ve hekimin işlemleri tek randevudur; biri bekliyorsa randevu bekliyordur', () => {
    const g = randevuGruplari([
      r('13:00', 'Işıl Ak', 'Tamamlandı'),
      r('13:00', 'IŞIL AK', 'Planlandı', { bitisSaati: '13:45' }),
      r('13:00', 'Işıl Ak', 'Planlandı', { doktorId: 'd2' }),
    ]);
    expect(g.map((x) => [x.islemler.length, x.durum, x.bit])).toEqual([[2, 'bekliyor', '13:45'], [1, 'bekliyor', '']]);
  });

  it('bütün işlemleri iptalse iptaldir, biri yapıldıysa bitmiştir', () => {
    expect(randevuGruplari([r('09:00', 'A', 'İptal')])[0].durum).toBe('iptal');
    expect(randevuGruplari([r('09:00', 'A', 'İptal'), r('09:00', 'A', 'Tamamlandı')])[0].durum).toBe('bitti');
  });
});

describe('katlama ve şimdi çizgisi', () => {
  const kur = () => randevuGruplari([
    r('09:00', 'A', 'Tamamlandı'), r('09:30', 'B', 'Gelmedi'), r('10:00', 'C'), r('10:30', 'D', 'İptal'), r('14:00', 'E'), r('15:00', 'F', 'Tamamlandı'),
  ]);

  it('şimdiden önce biten katlanır, bekleyen ve ileri saatteki katlanmaz', () => {
    const g = kur();
    const katli = katlanacaklar(g, '13:00');
    const b = randevuBolumleri(g, { simdi: '13:00', katli });
    expect(adlar(b.katlanan)).toEqual(['A', 'B', 'D']);
    expect(adlar(b.once)).toEqual(['C']);
    expect(adlar(b.sonra)).toEqual(['E', 'F']);
    expect(b.cizgi).toBe(true);
    expect(katlamaOzeti(b.katlanan)).toBe('Önceki 3 randevu · 1 tamamlandı, 1 gelmedi, 1 iptal');
  });

  it('sonradan işaretlenen randevu yerinde kalır', () => {
    const g = kur();
    const katli = katlanacaklar(g, '13:00');
    g[2] = { ...g[2], durum: 'bitti' };
    expect(adlar(randevuBolumleri(g, { simdi: '13:00', katli }).once)).toEqual(['C']);
  });

  it('bekleyen kalmadıysa hiçbiri katlanmaz ve çizgi çıkmaz', () => {
    const g = randevuGruplari([r('09:00', 'A', 'Tamamlandı'), r('10:00', 'B', 'Gelmedi')]);
    expect(katlanacaklar(g, '18:00').size).toBe(0);
    expect(randevuBolumleri(g, { simdi: '18:00', katli: new Set() }).cizgi).toBe(false);
  });

  it('hekim süzgeci bütün bölümlere uygulanır', () => {
    const g = randevuGruplari([r('09:00', 'A', 'Tamamlandı'), r('14:00', 'B', 'Planlandı', { doktorId: 'd2' })]);
    const b = randevuBolumleri(g, { simdi: '13:00', katli: katlanacaklar(g, '13:00'), hekim: 'd2' });
    expect([b.katlanan.length, b.once.length, adlar(b.sonra)]).toEqual([0, 0, ['B']]);
    const atanmamis = randevuGruplari([r('14:00', 'C', 'Planlandı', { doktorId: '' }), r('14:00', 'D')]);
    expect(adlar(randevuBolumleri(atanmamis, { simdi: '13:00', hekim: '' }).sonra)).toEqual(['C']);
  });

  it('sonuç uyarısı bitiş saatinden sonra çıkar; bitiş yoksa başlangıca bakılır', () => {
    const [a, b] = randevuGruplari([r('11:00', 'A', 'Planlandı', { bitisSaati: '12:00' }), r('11:30', 'B')]);
    expect([sonucuGirilmedi(a, '11:45'), sonucuGirilmedi(a, '12:00'), sonucuGirilmedi(b, '11:45')]).toEqual([false, true, true]);
    expect(sonucuGirilmedi({ ...a, durum: 'bitti' }, '13:00')).toBe(false);
  });
});

describe('sonraki randevulu gün', () => {
  const gun = (tarih, hasta) => r('09:00', hasta, 'Planlandı', { tarih });
  it('yarın boşsa ilk randevulu gün gelir, bugün sayılmaz', () => {
    const s = sonrakiRandevuGunu([gun('2026-12-26', 'A'), gun('2026-12-28', 'B'), gun('2026-12-28', 'C'), gun('2026-12-29', 'D')], '2026-12-26');
    expect([s.tarih, s.yarin, adlar(s.gruplar)]).toEqual(['2026-12-28', false, ['B', 'C']]);
  });
  it('yarını ay ve yıl sonunda da tanır; randevu yoksa null', () => {
    expect(sonrakiRandevuGunu([gun('2027-01-01', 'A')], '2026-12-31').yarin).toBe(true);
    expect(sonrakiRandevuGunu([gun('2026-12-31', 'A')], '2026-12-31')).toBe(null);
  });
});

describe('takip satırları', () => {
  const gorev = (x) => ({ tur: 'dikis', durum: 'gecmis', gecikmeGun: 3, dis: '36', randevu: null, ...x });
  const cerrahi = (x) => ({ hasta: 'C', telefon: '', acilGorevler: [], bilgiEksik: [], ...x });
  const orto = (x) => ({ id: 'o1', hasta: 'O', takip: 'normal', asama: 'aktif', evreler: [{ id: 'aktif', ay: 15 }], ...x });
  const is = (x) => ({ id: 'p1', malzeme: 'Zirkonyum', disler: [11], bolge: '', siradaki: 'Prova', beklemeGun: 14, hareketsiz: true, randevuVerilecek: true, ...x });

  it('kırmızılar önce, içinde cerrahi, protez, orto sırası', () => {
    const l = takipSatirlari({
      cerrahi: [cerrahi({ hasta: 'C2', acilGorevler: [gorev({ durum: 'zamani' })] }), cerrahi({ hasta: 'C1', acilGorevler: [gorev()] })],
      protez: [{ hasta: 'P', telefon: '', isler: [is()] }],
      orto: [orto({ takip: 'gecmis', kalanGun: -5 })],
    });
    expect(l.map((x) => [x.tur, x.hasta, x.acil, x.rozet])).toEqual([
      ['Cerrahi', 'C1', true, 'Dikiş · 3 gün geçti'],
      ['Protez', 'P', true, '14 gün hareketsiz'],
      ['Orto', 'O', true, '5 gün geçti'],
      ['Cerrahi', 'C2', false, 'Dikiş · zamanı geldi'],
    ]);
    expect(l.map((x) => x.ayrinti)).toEqual(['Diş 36', 'Zirkonyum · Diş 11 · Sıradaki: Prova', 'Aktif Tedavi, 15. ay', 'Diş 36']);
  });

  it('yalnızca formu eksik cerrahi hastası da listeye girer', () => {
    expect(takipSatirlari({ cerrahi: [cerrahi({ bilgiEksik: ['2026-12-20'] }), cerrahi({ hasta: 'Boş' })] })).toMatchObject([
      { hasta: 'C', rozet: 'Form verilmedi', acil: false, formTarihi: '2026-12-20', gorev: null },
    ]);
  });

  it('orto: takipte olmayan başlayacak, plak bekleyen ve aşaması eskimiş hasta bir kez yazılır', () => {
    const l = takipSatirlari({
      orto: [
        orto({ id: '1', asama: 'hazir', takip: '', evreler: [] }),
        orto({ id: '2', plakBekliyor: true, sokumVar: true }),
        orto({ id: '3', sokumVar: true }),
        orto({ id: '4' }),
        orto({ id: '5', takip: 'belirsiz' }),
      ],
    });
    expect(l.map((x) => [x.orto.id, x.rozet])).toEqual([
      ['5', 'Tarih belirsiz'], ['1', 'Randevu bekliyor'], ['2', 'Plak teslimi bekliyor'], ['3', 'Tedavi bitti, aşama Aktif'],
    ]);
  });

  it('randevusu olan protez işi listeye girmez; veri yoksa boş döner', () => {
    expect(takipSatirlari({ protez: [{ hasta: 'P', isler: [is({ randevuVerilecek: false })] }] })).toEqual([]);
    expect(takipSatirlari({})).toEqual([]);
  });
});

describe('hatırlatılan notlar', () => {
  const n = (id, tarih = '') => ({ id, tarih, icerik: id, doktorId: 'd1' });

  it('tarihsiz not her zaman, tarihli not o günden itibaren hatırlatılır; tarihi gelenler üstte', () => {
    const l = hatirlatilanNotlar([n('suresiz'), n('yarin', '2026-12-28'), n('bugun', '2026-12-27'), n('eski', '2026-12-11'), n('suresiz2')], '2026-12-27');
    expect(l.map((x) => x.id)).toEqual(['eski', 'bugun', 'suresiz', 'suresiz2']);
  });

  it('okunamayan tarih notu gizlemez', () => {
    expect(hatirlatilanNotlar([n('a', 'yakında')], '2026-12-27').map((x) => x.id)).toEqual(['a']);
    expect(hatirlatilanNotlar(undefined, '2026-12-27')).toEqual([]);
  });
});

describe('doktor hesabının ana sayfası', () => {
  const hastalar = new Set(['ışıl ak']);
  const x = (id, doktorId) => ({ id, doktorId });
  const idler = (l) => l.map((y) => y.id);

  it('randevu ve labda yalnızca kendi satırları kalır; genel klinik notu doktora da görünür', () => {
    const liste = [x('benim', 'd1'), x('baska', 'd2'), x('hekimsiz', '')];
    const o = hekimeOzelOzet(
      {
        todayIso: '2026-12-27',
        todayAppointments: liste, upcomingAppointments: liste, hatirlatilanNotlar: liste,
        pendingLabs: liste, delayedLabs: liste, arrivedTodayLabs: liste, waitingPickupLabs: liste, readyInClinicLabs: liste,
        kararBekleyenHastalar: [{ hastaAdi: ' IŞIL AK' }, { hastaAdi: 'Başka Hasta' }],
      },
      { doktorId: 'd1', hastalar }
    );
    expect(idler(o.hatirlatilanNotlar)).toEqual(['benim', 'hekimsiz']);
    ['todayAppointments', 'upcomingAppointments', 'pendingLabs', 'delayedLabs', 'arrivedTodayLabs', 'waitingPickupLabs', 'readyInClinicLabs']
      .forEach((k) => expect(idler(o[k])).toEqual(['benim']));
    expect(o.kararBekleyenHastalar).toHaveLength(1);
    expect(o.todayIso).toBe('2026-12-27');
  });

  it('hekimi tanımsız hesap başkasının ya da hekimsiz satırları görmez', () => {
    const o = hekimeOzelOzet({ todayAppointments: [x('a', ''), x('b', 'd2')] }, { doktorId: '', hastalar: new Set() });
    expect(o.todayAppointments).toEqual([]);
  });

  it('takiplerde sorumlusu olduğu hastalar ve kendi yaptığı işler kalır', () => {
    const t = hekimeOzelTakipler(
      {
        cerrahi: [
          { hasta: 'Işıl Ak', ameliyatlar: [{ doktorId: 'd9' }] },
          { hasta: 'Ameliyat Benim', ameliyatlar: [{ doktorId: 'd1' }] },
          { hasta: 'Başka', ameliyatlar: [{ doktorId: 'd9' }] },
        ],
        protez: [
          { hasta: 'Işıl Ak', isler: [x('p1', 'd2')] },
          { hasta: 'Ortak', isler: [x('p2', 'd1'), x('p3', 'd2')] },
          { hasta: 'Başka', isler: [x('p4', 'd2'), x('p5', '')] },
        ],
        orto: [{ hasta: 'Işıl Ak', doktorId: 'd8' }, { hasta: 'Kart Benim', doktorId: 'd1' }, { hasta: 'Başka', doktorId: 'd8' }],
      },
      { doktorId: 'd1', hastalar }
    );
    expect(t.cerrahi.map((i) => i.hasta)).toEqual(['Işıl Ak', 'Ameliyat Benim']);
    expect(t.protez.map((h) => [h.hasta, idler(h.isler)])).toEqual([['Işıl Ak', ['p1']], ['Ortak', ['p2']]]);
    expect(t.orto.map((i) => i.hasta)).toEqual(['Işıl Ak', 'Kart Benim']);
    expect(hekimeOzelTakipler({}, { doktorId: 'd1', hastalar })).toEqual({ cerrahi: [], protez: [], orto: [] });
  });
});
