import { describe, it, expect } from 'vitest';
import { ODEME_SINIRI, hesaplaOdemeDurumu, buildOdemeyenler } from '../odemeTakip.js';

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

describe('buildOdemeyenler', () => {
  it('yalnızca geciken hastaları alır, en uzun süredir ödemeyeni üste koyar', () => {
    const list = buildOdemeyenler([
      { hastaAdi: 'Veli', odemeTakip: { gecikti: true, gecenGun: 40 } },
      { hastaAdi: 'Ayşe', odemeTakip: { gecikti: false, gecenGun: 10 } },
      { hastaAdi: 'Ali', odemeTakip: { gecikti: true, gecenGun: 90 } },
      { hastaAdi: 'Zeynep', odemeTakip: null },
      { hastaAdi: 'Bora', odemeTakip: { gecikti: true, gecenGun: null } },
      { hastaAdi: 'Ahmet', odemeTakip: { gecikti: true, gecenGun: null } },
    ]);
    expect(list.map((p) => p.hastaAdi)).toEqual(['Ahmet', 'Bora', 'Ali', 'Veli']);
  });

  it('ortak hesap üyelerini tek satırda toplar', () => {
    const list = buildOdemeyenler([
      { hastaAdi: 'Anne', ortakHesap: 'aile-1', odemeTakip: { gecikti: true, gecenGun: 50 } },
      { hastaAdi: 'Çocuk', ortakHesap: 'aile-1', odemeTakip: { gecikti: true, gecenGun: 50 } },
      { hastaAdi: 'Tekil', odemeTakip: { gecikti: true, gecenGun: 60 } },
    ]);
    expect(list.map((p) => p.hastaAdi)).toEqual(['Tekil', 'Anne']);
  });

  it('boş listede boş dizi döner', () => {
    expect(buildOdemeyenler()).toEqual([]);
    expect(buildOdemeyenler([])).toEqual([]);
  });
});
