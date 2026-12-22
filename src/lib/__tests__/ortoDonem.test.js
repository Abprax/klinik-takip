import { describe, expect, it } from 'vitest';
import { hesaplaOrtoDurum, ORTO_ISLEM } from '../orto';
import { acikCene, evreMetni, ortoGecmisiEkle, plakMetni, seansNotuAyir, seansNotuBirlestir, sureMetni } from '../ortoDonem';

const todayIso = '2026-12-22';
const UST = 'Üst Çene';
const ALT = 'Alt Çene';
const rec = (tarih, islem, disNo = '', not = '') => ({ hasta: 'A', tarih, islem, disNo, not });
const donem = (x) => ({ id: 'm1', cene: 'ust', tur: 'metal', baslangic: '', bitis: '', planli: false, ...x });
const hesapla = ({ kart = {}, records = [], manuel = [], appointments = [], gelinmeyen = [], payments = [] } = {}) => {
  const k = {
    hasta: 'A', asama: 'aktif', tedaviTuru: '', cene: '', baslangicTarihi: '', sonKontrol: '',
    sonrakiKontrol: '', kontrolAraligi: '1a', primYuzde: 50, ...kart,
  };
  const item = hesaplaOrtoDurum({ kart: k, records, appointments, payments, todayIso });
  return ortoGecmisiEkle({ item, manuel, records, gelinmeyen, payments, todayIso });
};
const ozet = (r) => r.donemler.map((d) => [d.cene, d.tur, d.baslangic, d.bitis, d.acik]);

describe('ortodonti tedavi dönemleri', () => {
  it('eski karttan iki çenenin dönemini çıkarır', () => {
    const r = hesapla({ kart: { tedaviTuru: 'metal', cene: 'cift', baslangicTarihi: '2025-06-10' } });
    expect(ozet(r)).toEqual([
      ['ust', 'metal', '2025-06-10', '', true],
      ['alt', 'metal', '2025-06-10', '', true],
    ]);
    expect(r.tedaviOzet).toBe('Üst + Alt: Metal Tel');
    expect(r.donemler[0].sure).toBe('1 yıl 6 ay');
  });

  it('üst çenede tel, alt çenede plak birlikte izlenir', () => {
    const r = hesapla({
      kart: { cene: 'cift' },
      records: [rec('2026-01-10', ORTO_ISLEM.metal, UST), rec('2026-02-10', ORTO_ISLEM.plak, ALT)],
    });
    expect(r.tedaviOzet).toBe('Üst: Metal Tel · Alt: Şeffaf Plak');
    expect(acikCene(r)).toBe('cift');
    expect(acikCene(r, (d) => d.tur === 'plak')).toBe('alt');
  });

  it('kart iki çene dese de kaydı olmayan çeneye tedavi uydurmaz', () => {
    const r = hesapla({
      kart: { tedaviTuru: 'metal', cene: 'cift', baslangicTarihi: '2026-01-10' },
      records: [rec('2026-01-10', ORTO_ISLEM.metal, UST)],
    });
    expect(ozet(r)).toEqual([['ust', 'metal', '2026-01-10', '', true]]);
  });

  it('bölgesiz söküm yalnızca teli kapatır, diğer çenedeki plak sürer', () => {
    const r = hesapla({
      kart: { cene: 'cift' },
      records: [
        rec('2025-01-10', ORTO_ISLEM.metal, UST),
        rec('2025-01-10', ORTO_ISLEM.plak, ALT),
        rec('2026-07-15', ORTO_ISLEM.sokum),
      ],
    });
    expect(ozet(r)).toEqual([
      ['ust', 'metal', '2025-01-10', '2026-07-15', false],
      ['alt', 'plak', '2025-01-10', '', true],
    ]);
    expect(r.donemler[0].sure).toBe('1 yıl 6 ay');
    expect(r.sokumVar).toBe(false);
  });

  it('pekiştirmede de çeneler farklı olabilir; plak tedavisi Essix teslimiyle biter', () => {
    const r = hesapla({
      kart: { cene: 'cift' },
      records: [
        rec('2025-01-10', ORTO_ISLEM.metal, UST),
        rec('2025-01-10', ORTO_ISLEM.plak, ALT),
        rec('2026-07-15', ORTO_ISLEM.sokum, UST),
        rec('2026-07-15', ORTO_ISLEM.sabitTel, UST),
        rec('2026-08-01', ORTO_ISLEM.essixTeslim, ALT),
      ],
    });
    expect(ozet(r)).toEqual([
      ['ust', 'metal', '2025-01-10', '2026-07-15', false],
      ['ust', 'sabit_tel', '2026-07-15', '', true],
      ['alt', 'plak', '2025-01-10', '2026-08-01', false],
      ['alt', 'essix', '2026-08-01', '', true],
    ]);
    expect([r.aktifOzet, r.pekistirmeOzet]).toEqual(['', 'Üst: Lingual Retainer · Alt: Essix Plak']);
    expect(r.kontroller.map((k) => k.gruplar)).toEqual([['pekistirme'], ['aktif'], ['pekistirme'], ['aktif'], ['aktif']]);
    expect(r.sokumVar).toBe(true); // iki çene de bitti, kart hâlâ aktif
  });

  it('tekrar işlenen plak kaydı yeni dönem açmaz; tür değişince önceki kapanır', () => {
    const r = hesapla({
      kart: { cene: 'ust' },
      records: [
        rec('2026-01-01', ORTO_ISLEM.metal, UST),
        rec('2026-05-01', ORTO_ISLEM.plak, UST),
        rec('2026-06-01', ORTO_ISLEM.plak, UST),
      ],
    });
    expect(ozet(r)).toEqual([
      ['ust', 'metal', '2026-01-01', '2026-05-01', false],
      ['ust', 'plak', '2026-05-01', '', true],
    ]);
  });

  it('elle düzeltilen dönem kayıttakinin yerine geçer, söküm onu da kapatır', () => {
    const records = [rec('2026-01-01', ORTO_ISLEM.metal, UST)];
    const manuel = [donem({ baslangic: '2025-11-01' })];
    const r = hesapla({ kart: { cene: 'ust' }, records, manuel });
    expect(ozet(r)).toEqual([['ust', 'metal', '2025-11-01', '', true]]);
    const ileri = hesapla({ kart: { cene: 'ust' }, records, manuel: [donem({ baslangic: '2026-01-15' })] });
    expect(ozet(ileri)).toEqual([['ust', 'metal', '2026-01-15', '', true]]);
    const s = hesapla({ kart: { cene: 'ust' }, records: [...records, rec('2026-12-01', ORTO_ISLEM.sokum, UST)], manuel });
    expect(s.donemler[0].bitis).toBe('2026-12-01');
  });

  it('karttaki tek türe karşı çeneye elle girilen farklı tür kazanır', () => {
    const r = hesapla({
      kart: { tedaviTuru: 'metal', cene: 'cift', baslangicTarihi: '2026-01-01' },
      manuel: [donem({ cene: 'alt', tur: 'plak', baslangic: '2026-01-01', plakNo: 8, plakToplam: 24 })],
    });
    expect(r.tedaviOzet).toBe('Üst: Metal Tel · Alt: Şeffaf Plak');
    expect(plakMetni(r.donemler[1])).toBe('8/24. plak');
  });

  it('pekiştirme ve bitti aşaması açık dönem bırakmaz; pekiştirmeden sonra yeni tedavi açılabilir', () => {
    const kart = { tedaviTuru: 'metal', cene: 'ust', baslangicTarihi: '2024-01-01', asama: 'pekistirme', pekistirmeBaslangic: '2026-01-01' };
    expect(ozet(hesapla({ kart }))).toEqual([['ust', 'metal', '2024-01-01', '2026-01-01', false]]);
    const nuks = hesapla({ kart, records: [rec('2026-09-01', ORTO_ISLEM.plak, UST)] });
    expect(ozet(nuks)[1]).toEqual(['ust', 'plak', '2026-09-01', '', true]);
    const bitti = hesapla({ kart: { ...kart, asama: 'bitti', pekistirmeBaslangic: '' } });
    expect(bitti.donemler[0]).toMatchObject({ acik: false, sure: '' });
  });

  it('planlanan tedavi başlamadan dönem sayılmaz', () => {
    const manuel = [donem({ planli: true }), donem({ id: 'm2', cene: 'alt', tur: 'plak', planli: true })];
    const r = hesapla({ kart: { asama: 'hazir' }, manuel });
    expect(r.donemler).toEqual([]);
    expect(r.tedaviOzet).toBe('Üst: Metal Tel · Alt: Şeffaf Plak');
  });

  it('kontroller hangi tedavi için olduğunu ve gelinmeyenleri gösterir', () => {
    const r = hesapla({
      kart: { cene: 'cift' },
      records: [
        rec('2026-01-10', ORTO_ISLEM.metal, UST),
        rec('2026-01-10', ORTO_ISLEM.plak, ALT),
        rec('2026-02-10', ORTO_ISLEM.kontrol, UST, '16 NiTi | Sonraki seans: Lastik'),
        rec('2025-12-01', ORTO_ISLEM.muayene),
      ],
      gelinmeyen: [{ tarih: '2026-03-10', islem: ORTO_ISLEM.kontrol, disNo: '', baslangicSaati: '10:00' }],
    });
    expect(r.kontroller.map((k) => [k.tarih, k.durum, k.tedavi])).toEqual([
      ['2026-03-10', 'gelmedi', 'Üst: Metal Tel · Alt: Şeffaf Plak'],
      ['2026-02-10', 'geldi', 'Üst: Metal Tel'],
      ['2026-01-10', 'geldi', 'Üst: Metal Tel'],
      ['2026-01-10', 'geldi', 'Alt: Şeffaf Plak'],
      ['2025-12-01', 'geldi', ''],
    ]);
    expect(r.kontroller[1]).toMatchObject({ not: '16 NiTi', sonraki: 'Lastik' });
    expect(r.gelmediSayisi).toBe(1);
  });

  it('tedavinin değiştiği gün yeni tedavi gösterilir', () => {
    const r = hesapla({ kart: { cene: 'ust' }, records: [rec('2026-01-01', ORTO_ISLEM.metal, UST), rec('2026-05-01', ORTO_ISLEM.plak, UST)] });
    expect(r.kontroller[0].tedavi).toBe('Üst: Şeffaf Plak');
  });

  it('peşinat ve kontrolde alınan ödemeler, ödemesiz kontrol ve aylık ortalama', () => {
    const r = hesapla({
      kart: { cene: 'ust' },
      records: ['2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01'].map((t, i) =>
        rec(t, i ? ORTO_ISLEM.kontrol : ORTO_ISLEM.metal, UST)
      ),
      manuel: [donem({ baslangic: '2026-08-01', tahminiBitis: '2027-06-22' })],
      payments: [
        { id: 1, ortoTur: 'orto', tarih: '2026-08-01', tutar: 20000, toplamTutar: 80000 },
        { id: 2, ortoTur: 'orto', tarih: '2026-09-01', tutar: 6000, toplamTutar: 0 },
        { id: 3, ortoTur: '', tarih: '2026-10-01', tutar: 999, toplamTutar: 0 },
      ],
    });
    expect(r.odemeler.map((o) => o.tutar)).toEqual([6000, 20000]);
    expect([r.kalan, r.odemesizKontrol, r.aylikGereken]).toEqual([54000, 2, 9000]);
  });

  it('bir çene aktif, diğeri pekiştirmedeyken ikisi ayrı gösterilir', () => {
    const r = hesapla({
      kart: { cene: 'cift' },
      records: [
        rec('2025-01-10', ORTO_ISLEM.metal),
        rec('2026-07-15', ORTO_ISLEM.sokum, UST),
        rec('2026-07-15', ORTO_ISLEM.sabitTel, UST),
        rec('2026-09-15', ORTO_ISLEM.kontrol),
      ],
    });
    expect([r.aktifOzet, r.pekistirmeOzet]).toEqual(['Alt: Metal Tel', 'Üst: Lingual Retainer']);
    expect(r.acikGruplar).toEqual(['aktif', 'pekistirme']);
    expect(r.kontroller[0].gruplar).toEqual(['aktif', 'pekistirme']);
  });

  it('Essix ölçüsü yalnızca o çenede bekler', () => {
    const r = hesapla({ kart: { cene: 'cift', asama: 'pekistirme' }, records: [rec('2026-12-01', ORTO_ISLEM.essixOlcu, UST)] });
    expect([r.plakBekliyor, r.plakBekleyenler]).toEqual([true, [{ cene: 'ust', tur: 'essix', tarih: '2026-12-01', gun: 21 }]]);
  });

  it('şeffaf plak ölçüsü teslime kadar bekler, süren teli kapatmaz', () => {
    const kart = { cene: 'cift' };
    const records = [rec('2026-01-10', ORTO_ISLEM.metal), rec('2026-12-15', ORTO_ISLEM.plakOlcu, ALT)];
    const r = hesapla({ kart, records });
    expect(r.plakBekleyenler).toEqual([{ cene: 'alt', tur: 'plak', tarih: '2026-12-15', gun: 7 }]);
    expect(evreMetni(r)).toBe('Aktif Tedavi 12. ay + Plak Teslimi Bekliyor 7 gün');
    const t = hesapla({ kart, records: [...records, rec('2026-12-22', ORTO_ISLEM.plak, ALT)] });
    expect(t.plakBekliyor).toBe(false);
    expect(t.tedaviOzet).toBe('Üst: Metal Tel · Alt: Şeffaf Plak');
    // Ölçüden sonra tedavi erken bitirildiyse plak beklenmez
    const erken = hesapla({
      kart: { ...kart, asama: 'pekistirme' },
      records,
      manuel: [donem({ cene: 'alt', baslangic: '2026-01-10', bitis: '2026-12-20', erkenNeden: 'Hasta istedi' })],
    });
    expect(erken.plakBekliyor).toBe(false);
    // Tedaviye plakla başlayacak hasta da teslim bekler
    expect(evreMetni(hesapla({ kart: { asama: 'hazir' }, records: [rec('2026-12-20', ORTO_ISLEM.plakOlcu, UST)] }))).toBe(
      'Plak Teslimi Bekliyor 2 gün'
    );
  });

  it('evre ayı: telden plağa geçişte sürer, pekiştirmede yeniden başlar', () => {
    const tel = [rec('2026-01-10', ORTO_ISLEM.metal, UST), rec('2026-06-10', ORTO_ISLEM.plak, UST)];
    expect(evreMetni(hesapla({ kart: { cene: 'ust' }, records: tel }))).toBe('Aktif Tedavi 12. ay');
    const pek = hesapla({
      kart: { cene: 'ust', asama: 'pekistirme', pekistirmeBaslangic: '2026-11-01' },
      records: [...tel, rec('2026-11-01', ORTO_ISLEM.essixTeslim, UST)],
    });
    expect(evreMetni(pek)).toBe('Pekiştirme 2. ay');
    expect(evreMetni(hesapla({ kart: { asama: 'ilk_muayene' } }))).toBe('İlk Muayene');
    expect(evreMetni(hesapla({ kart: { asama: 'bitti', tedaviTuru: 'metal', cene: 'ust', pekistirmeUst: 'tel' } }))).toBe('Bitti');
  });

  it('pekiştirmeden dönüşte geçmiş korunur, ay yeniden başlar', () => {
    const r = hesapla({
      kart: { tedaviTuru: 'metal', cene: 'ust', baslangicTarihi: '2024-01-01', pekistirmeUst: 'essix' },
      manuel: [
        donem({ baslangic: '2024-01-01', bitis: '2026-01-01' }),
        donem({ id: 'm2', tur: 'essix', baslangic: '2026-01-01', bitis: '2026-12-01' }),
        donem({ id: 'm3', baslangic: '2026-12-01', donusNeden: 'Essix plağı düzenli takmadı' }),
      ],
    });
    expect(ozet(r)).toEqual([
      ['ust', 'metal', '2024-01-01', '2026-01-01', false],
      ['ust', 'essix', '2026-01-01', '2026-12-01', false],
      ['ust', 'metal', '2026-12-01', '', true],
    ]);
    expect(evreMetni(r)).toBe('Aktif Tedavi 1. ay');
  });

  it('süre ve seans notu metinleri', () => {
    expect(sureMetni('2026-12-10', '2026-12-22')).toBe('12 gün');
    expect(sureMetni('2025-12-22', '2026-12-22')).toBe('1 yıl');
    expect(sureMetni('', '2026-12-22')).toBe('');
    expect(seansNotuAyir(seansNotuBirlestir('', 'Tel değişecek'))).toEqual({ not: '', sonraki: 'Tel değişecek' });
    expect(seansNotuAyir('Düz not')).toEqual({ not: 'Düz not', sonraki: '' });
  });
});
