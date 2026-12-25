import { describe, it, expect } from 'vitest';
import { ODEME_SINIRI, hesaplaOdemeDurumu } from '../odemeTakip.js';

describe('hesaplaOdemeDurumu', () => {
  it('borç yoksa borclu=false, gecenGun=null, gecikti=false döner', () => {
    const r = hesaplaOdemeDurumu({ borclar: [], odemeler: [], todayIso: '2026-06-01' });
    expect(r).toEqual({
      borclu: false,
      hicOdemedi: true,
      sonOdeme: '',
      borcTarihi: '',
      sayacBasi: '',
      gecenGun: null,
      gecikti: false,
      soz: null,
    });
  });

  it('tam ödemede borç kapanır ve gecikme olmaz', () => {
    const r = hesaplaOdemeDurumu({
      borclar: [{ tarih: '2026-01-01', tutar: 5000 }],
      odemeler: [
        { tarih: '2026-01-01', tutar: 2000 },
        { tarih: '2026-02-01', tutar: 3000 },
      ],
      todayIso: '2026-06-01',
    });
    expect(r.borclu).toBe(false);
    expect(r.hicOdemedi).toBe(false);
    expect(r.sonOdeme).toBe('2026-02-01');
    expect(r.gecenGun).toBeNull();
    expect(r.gecikti).toBe(false);
  });

  it('fazla ödemede (avans) borclu=false olur', () => {
    const r = hesaplaOdemeDurumu({
      borclar: [{ tarih: '2026-01-01', tutar: 1000 }],
      odemeler: [{ tarih: '2026-01-05', tutar: 1500 }],
      todayIso: '2026-06-01',
    });
    expect(r.borclu).toBe(false);
    expect(r.gecikti).toBe(false);
  });

  it('kuruşlu borç ve ödemelerde kayan nokta farkı borç bırakmaz', () => {
    const r = hesaplaOdemeDurumu({
      borclar: [{ tarih: '2026-01-01', tutar: 0.3 }],
      odemeler: [
        { tarih: '2026-01-02', tutar: 0.1 },
        { tarih: '2026-01-03', tutar: 0.2 },
      ],
      todayIso: '2026-06-01',
    });
    expect(r.borclu).toBe(false);
    expect(r.gecikti).toBe(false);
  });

  it('kısmi ödeme 1 ay sınırındayken gecikmez, 1 gün geçince gecikir', () => {
    expect(ODEME_SINIRI).toBe('1a');
    const base = {
      borclar: [{ tarih: '2026-01-01', tutar: 10000 }],
      odemeler: [{ tarih: '2026-01-15', tutar: 4000 }],
    };
    const sinirGunu = hesaplaOdemeDurumu({ ...base, todayIso: '2026-02-15' });
    expect(sinirGunu.borclu).toBe(true);
    expect(sinirGunu.sayacBasi).toBe('2026-01-15');
    expect(sinirGunu.gecenGun).toBe(31);
    expect(sinirGunu.gecikti).toBe(false);

    const birGunSonra = hesaplaOdemeDurumu({ ...base, todayIso: '2026-02-16' });
    expect(birGunSonra.gecenGun).toBe(32);
    expect(birGunSonra.gecikti).toBe(true);
  });

  it('ay sonu taşmasını doğru yönetir (31 Oca + 1a = 28 Şub)', () => {
    const base = {
      borclar: [{ tarih: '2026-01-31', tutar: 2000 }],
      odemeler: [],
    };
    expect(hesaplaOdemeDurumu({ ...base, todayIso: '2026-02-28' }).gecikti).toBe(false);
    expect(hesaplaOdemeDurumu({ ...base, todayIso: '2026-03-01' }).gecikti).toBe(true);
  });

  it('hiç ödeme yoksa süre borcun başladığı günden sayılır', () => {
    const r = hesaplaOdemeDurumu({
      borclar: [{ tarih: '2026-05-20', tutar: 3000 }],
      odemeler: [],
      todayIso: '2026-06-01',
    });
    expect(r.borclu).toBe(true);
    expect(r.hicOdemedi).toBe(true);
    expect(r.borcTarihi).toBe('2026-05-20');
    expect(r.sayacBasi).toBe('2026-05-20');
    expect(r.gecenGun).toBe(12);
    expect(r.gecikti).toBe(false);
  });

  it('eski borç kapandıktan sonra yeni tedavi eklenince sayaç yeni borç tarihinden başlar', () => {
    const r = hesaplaOdemeDurumu({
      borclar: [
        { tarih: '2025-01-01', tutar: 2000 },
        { tarih: '2026-05-25', tutar: 4000 },
      ],
      odemeler: [{ tarih: '2025-01-10', tutar: 2000 }],
      todayIso: '2026-06-01',
    });
    expect(r.borclu).toBe(true);
    expect(r.sonOdeme).toBe('2025-01-10');
    expect(r.borcTarihi).toBe('2026-05-25');
    expect(r.sayacBasi).toBe('2026-05-25');
    expect(r.gecenGun).toBe(7);
    expect(r.gecikti).toBe(false);
  });

  it('indirim (negatif borç satırı) borcu tamamen kapatabilir', () => {
    const r = hesaplaOdemeDurumu({
      borclar: [
        { tarih: '2026-01-01', tutar: 5000 },
        { tarih: '2026-01-10', tutar: -2000 },
      ],
      odemeler: [{ tarih: '2026-01-05', tutar: 3000 }],
      todayIso: '2026-06-01',
    });
    expect(r.borclu).toBe(false);
    expect(r.gecikti).toBe(false);
  });

  it('sıfır ve negatif ödemeler dikkate alınmaz', () => {
    const r = hesaplaOdemeDurumu({
      borclar: [{ tarih: '2026-01-01', tutar: 1000 }],
      odemeler: [
        { tarih: '2026-05-20', tutar: 0 },
        { tarih: '2026-05-25', tutar: -500 },
      ],
      todayIso: '2026-06-01',
    });
    expect(r.borclu).toBe(true);
    expect(r.hicOdemedi).toBe(true);
    expect(r.sonOdeme).toBe('');
    expect(r.gecikti).toBe(true);
  });

  it('yaklaşık tarihli ödemede bitiş tarihi baz alınır', () => {
    const r = hesaplaOdemeDurumu({
      borclar: [{ tarih: '2026-01-01', tutar: 5000 }],
      odemeler: [{ tarih: '2026-01-01', tarihBitis: '2026-05-20', tutar: 1000 }],
      todayIso: '2026-06-01',
    });
    expect(r.sonOdeme).toBe('2026-05-20');
    expect(r.sayacBasi).toBe('2026-05-20');
    expect(r.gecikti).toBe(false);
  });

  it('devir ödemesi sonOdeme alanına girmez ama sayaç başını ilerletir', () => {
    const r = hesaplaOdemeDurumu({
      borclar: [{ tarih: '2026-01-01', tutar: 5000 }],
      odemeler: [{ tarih: '2026-05-20', tutar: 1000, devir: true }],
      todayIso: '2026-06-01',
    });
    expect(r.hicOdemedi).toBe(false);
    expect(r.sonOdeme).toBe('');
    expect(r.sayacBasi).toBe('2026-05-20');
    expect(r.gecikti).toBe(false);
  });

  it('tarihi bilinmeyen borç gecikti=true ve gecenGun=null olarak işaretlenir', () => {
    const r = hesaplaOdemeDurumu({
      borclar: [{ tarih: '', tutar: 2500 }],
      odemeler: [],
      todayIso: '2026-06-01',
    });
    expect(r.borclu).toBe(true);
    expect(r.sayacBasi).toBe('');
    expect(r.gecenGun).toBeNull();
    expect(r.gecikti).toBe(true);
  });

  it('null / geçersiz tarih ve tutar alanlarıyla güvenli çalışır', () => {
    const r = hesaplaOdemeDurumu({
      borclar: [{ tarih: null, tutar: null }, { tarih: 'gecersiz', tutar: '500' }],
      odemeler: [{ tarih: undefined, tutar: null }],
      todayIso: '2026-06-01',
    });
    expect(r.borclu).toBe(true);
    expect(r.gecikti).toBe(true);
  });
});

describe('ödeme sözü', () => {
  const temel = { borclar: [{ tarih: '2026-01-01', tutar: 10000 }], odemeler: [{ tarih: '2026-02-01', tutar: 1000 }] };
  const soz = { id: 's1', verilis: '2026-05-20', tarih: '2026-06-10', not: 'maaş' };
  const durum = (ek) => hesaplaOdemeDurumu({ ...temel, sozler: [soz], todayIso: '2026-06-01', ...ek });

  it('günü gelene kadar geciken saymaz, günü geçince gecikir', () => {
    expect(durum()).toMatchObject({ gecikti: false, soz: { tarih: '2026-06-10', gecti: false, gun: 9 } });
    expect(durum({ todayIso: '2026-06-10' })).toMatchObject({ gecikti: false, soz: { gecti: false, gun: 0 } });
    expect(durum({ todayIso: '2026-06-11' })).toMatchObject({ gecikti: true, soz: { gecti: true, gun: -1 } });
  });

  it('son ödeme yeni olsa da günü geçen söz gecikendir', () => {
    const r = durum({ odemeler: [{ tarih: '2026-05-20', tutar: 1000 }], todayIso: '2026-06-11' });
    expect(r).toMatchObject({ gecenGun: 22, gecikti: true });
  });

  it('sözün verildiği günkü ödeme sözü kapatmaz, sonraki ödeme kapatır', () => {
    expect(durum({ odemeler: [{ tarih: '2026-05-20', tutar: 500 }] }).soz).not.toBeNull();
    expect(durum({ odemeler: [{ tarih: '2026-05-21', tutar: 500 }] }).soz).toBeNull();
  });

  it('aynı gün için verilen sözü o günkü ödeme kapatır', () => {
    const bugunluk = [{ id: 's', verilis: '2026-06-01', tarih: '2026-06-01' }];
    expect(durum({ sozler: bugunluk }).soz).toMatchObject({ gecti: false });
    expect(durum({ sozler: bugunluk, odemeler: [{ tarih: '2026-06-01', tutar: 500 }] }).soz).toBeNull();
  });

  it('en son verilen söz geçerlidir', () => {
    const yeni = { id: 's2', verilis: '2026-05-30', tarih: '2026-06-05' };
    expect(durum({ sozler: [yeni, soz] }).soz.id).toBe('s2');
  });

  it('sistemden önceki devir ödemesi sözü kapatmaz; borç bitince söz kalmaz', () => {
    expect(durum({ odemeler: [{ tarih: '2026-05-25', tutar: 500, devir: true }] }).soz).not.toBeNull();
    expect(durum({ odemeler: [{ tarih: '2026-05-20', tutar: 10000 }] }).soz).toBeNull();
  });
});
