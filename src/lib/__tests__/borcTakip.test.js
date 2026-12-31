import { describe, it, expect } from 'vitest';
import {
  BORC_SUZGECLERI,
  DEFAULT_ODEME_MESAJI,
  buildBorcHesaplari,
  hastaninBorcHesabi,
  iletisimDurumu,
  renderOdemeMesaji,
  siralaHesaplar,
  zamanCizgisi,
} from '../borcTakip.js';
import { hesaplaOdemeDurumu } from '../odemeTakip.js';

const BUGUN = '2026-12-25';

/** getPatientsOverview çıktısı biçiminde hasta */
function hasta(hastaAdi, { borc = 10000, borcTarihi = '2026-10-01', odemeler = [], sozler = [], ...ek } = {}) {
  const odenen = odemeler.reduce((t, o) => t + o.tutar, 0);
  return {
    id: `id-${hastaAdi}`, hastaAdi, telefon: '', telefon2: '', ortakHesap: '',
    toplamTutar: borc, toplamOdenen: odenen, bakiye: borc - odenen,
    odemeHareketleri: odemeler.map((o, i) => ({ id: `${hastaAdi}-${i}`, tarihBitis: '', devir: false, yontem: '', ...o })),
    odemeSozleri: sozler,
    odemeTakip: hesaplaOdemeDurumu({ borclar: [{ tarih: borcTarihi, tutar: borc }], odemeler, sozler, todayIso: BUGUN }),
    ...ek,
  };
}
const log = (ad, gun, ek = {}) => ({
  id: `l-${ad}-${gun}`, hasta: ad, tur: 'odeme', durum: 'gonderildi', kanal: 'baileys',
  gonderimZamani: `${gun}T10:00:00Z`, createdAt: `${gun}T09:00:00Z`, mesajMetni: 'm', hataMesaji: '', ...ek,
});
const kur = (patients, loglar = []) => buildBorcHesaplari({ patients, loglar, todayIso: BUGUN });
const suz = (id, list) => list.filter(BORC_SUZGECLERI.find((s) => s.id === id).test).map((h) => h.ad);

describe('buildBorcHesaplari', () => {
  it('yalnızca borçluları alır, ortak hesabı tek satırda toplar', () => {
    const list = kur([
      hasta('Zeynep', { ortakHesap: 'aile', telefon: '0532 111 22 33' }),
      hasta('Ahmet', { ortakHesap: 'aile' }),
      hasta('Can'),
      hasta('Ödedi', { odemeler: [{ tarih: '2026-11-01', tutar: 10000 }] }),
    ]);
    expect(list.map((h) => h.ad)).toEqual(['Ahmet + Zeynep', 'Can']);
    expect(list[0].kalan).toBe(10000);
    expect(list[0].telefon).toMatchObject({ gecerli: true, sahip: 'Zeynep' });
  });

  it('bu ay ödemeyen: ayın 1inden beri ödemesi olmayanlar; eski devir ödeme sayılmaz', () => {
    const list = kur([
      hasta('Kasım', { odemeler: [{ tarih: '2026-11-30', tutar: 100 }] }),
      hasta('Aralık', { odemeler: [{ tarih: '2026-12-01', tutar: 100 }, { tarih: '2026-12-10', tutar: 250 }] }),
      hasta('Devir', { odemeler: [{ tarih: '2026-12-05', tutar: 100, devir: true }] }),
      hasta('Yeni', { borcTarihi: '2026-12-03' }),
    ]);
    expect(suz('buay', list)).toEqual(['Kasım', 'Devir', 'Yeni']);
    expect(list.map((h) => h.buAyOdenen)).toEqual([0, 350, 0, 0]);
    expect(list.map((h) => h.yeni)).toEqual([false, false, false, true]);
  });

  it('mesaj kayıtlarını ada göre (Türkçe harf duyarsız) ve ortak hesapta her üyeden toplar', () => {
    const list = kur(
      [hasta('İPEK IŞIK', { ortakHesap: 'a' }), hasta('Eş', { ortakHesap: 'a' }), hasta('Can')],
      [log('ipek ışık', '2026-12-10')]
    );
    expect(list[0].iletisim.sonMesaj).toMatchObject({ tarih: '2026-12-10', gun: 15 });
    expect(suz('mesajsiz', list)).toEqual(['Can']);
  });
});

describe('hastaninBorcHesabi (ödeme kartındaki söz)', () => {
  const soz = { id: 's1', verilis: '2026-12-20', tarih: '2027-01-05', not: 'Maaş günü' };

  it('sözü Borçlar listesiyle aynı hesaptan okur', () => {
    const list = [hasta('Can', { sozler: [soz] }), hasta('Zeynep')];
    expect(hastaninBorcHesabi(list, 'can', BUGUN)).toEqual(kur(list).find((h) => h.ad === 'Can'));
    expect(hastaninBorcHesabi(list, 'Can', BUGUN).soz).toMatchObject({ id: 's1', gecti: false });
    expect(hastaninBorcHesabi(list, 'Zeynep', BUGUN).soz).toBeNull();
  });

  it('ortak hesapta hangi üyenin kartı açılırsa açılsın söz aynı üyeye yazılır', () => {
    const list = [hasta('Zeynep', { ortakHesap: 'aile' }), hasta('Can'), hasta('Ahmet', { ortakHesap: 'aile' })];
    const ilkUye = (ad) => hastaninBorcHesabi(list, ad, BUGUN).uyeler[0].id;
    expect(ilkUye('Zeynep')).toBe('id-Ahmet');
    expect(ilkUye('Ahmet')).toBe('id-Ahmet');
  });

  it('borcu olmayan ya da listede bulunmayan hastada boştur', () => {
    const list = [hasta('Ödedi', { odemeler: [{ tarih: '2026-11-01', tutar: 10000 }] })];
    expect(hastaninBorcHesabi(list, 'Ödedi', BUGUN)).toBeNull();
    expect(hastaninBorcHesabi(list, 'Yok', BUGUN)).toBeNull();
    expect(hastaninBorcHesabi([], 'Yok', BUGUN)).toBeNull();
  });
});

describe('toplu gönderim kuralı', () => {
  const tel = { telefon: '0532 111 22 33' };
  const neden = (loglar, ek = tel) => kur([hasta('A', ek)], loglar)[0].secilemez;

  it('telefonsuz, sıradaki ve son 7 günde mesaj alan seçilemez', () => {
    expect(neden([], {})).toBe('Telefon numarası yok');
    expect(neden([], { telefon: '0212 111 22 33' })).toBe('Telefon numarası yok');
    expect(neden([log('A', '2026-12-25', { durum: 'bekliyor', gonderimZamani: null })])).toBe('Sırada bekleyen mesaj var');
    expect(neden([log('A', '2026-12-19')])).toBe('Son 7 günde mesaj gönderildi');
    expect(neden([log('A', '2026-12-18')])).toBe('');
  });

  it('arama ve gönderilemeyen mesaj kilitlemez', () => {
    expect(neden([log('A', '2026-12-25', { tur: 'odeme_arama', kanal: 'manuel' })])).toBe('');
    expect(neden([log('A', '2026-12-25', { durum: 'hata', gonderimZamani: null })])).toBe('');
  });
});

describe('iletisimDurumu', () => {
  it('hata yalnızca sonrasında ulaşılamadıysa görünür', () => {
    const hata = log('A', '2026-12-20', { durum: 'hata', gonderimZamani: null, hataMesaji: 'koptu' });
    expect(iletisimDurumu([hata], BUGUN)).toMatchObject({ son: null, hata: { mesaj: 'koptu' } });
    expect(iletisimDurumu([hata, log('A', '2026-12-21')], BUGUN).hata).toBeNull();
    expect(iletisimDurumu([hata, log('A', '2026-12-10')], BUGUN).hata).not.toBeNull();
  });

  it('iptal edilen mesaj hiçbir duruma girmez', () => {
    const iptal = log('A', '2026-12-20', { durum: 'iptal', gonderimZamani: null });
    expect(iletisimDurumu([iptal], BUGUN)).toEqual({ son: null, sonMesaj: null, sirada: null, hata: null });
  });
});

describe('siralaHesaplar', () => {
  const gecti = [{ id: 's', verilis: '2026-12-01', tarih: '2026-12-10' }];
  const list = kur(
    [
      hasta('Az', { borc: 1000, borcTarihi: '2026-01-01' }),
      hasta('Çok', { borc: 9000 }),
      hasta('Sözlü', { borc: 500, sozler: gecti }),
      hasta('Tarihsiz', { borc: 2000, borcTarihi: '' }),
      hasta('Tarihsiz2', { borc: 3000, borcTarihi: '' }),
    ],
    [log('Çok', '2026-11-01'), log('Az', '2026-12-01')]
  );
  const ad = (s) => siralaHesaplar(list, s).map((h) => h.ad);

  it('söz günü geçen her sıralamada en üsttedir', () => {
    expect(suz('soz', list)).toEqual(['Sözlü']);
    expect(ad('borc')).toEqual(['Sözlü', 'Çok', 'Tarihsiz2', 'Tarihsiz', 'Az']);
    expect(ad('sure')).toEqual(['Sözlü', 'Tarihsiz2', 'Tarihsiz', 'Az', 'Çok']);
    expect(ad('mesaj')).toEqual(['Sözlü', 'Tarihsiz2', 'Tarihsiz', 'Çok', 'Az']);
  });
});

describe('zamanCizgisi', () => {
  it('en yeni üstte; sözün durumu ve iptal edilen mesaj', () => {
    const [h] = kur(
      [
        hasta('A', {
          odemeler: [{ tarih: '2026-11-10', tutar: 500 }],
          sozler: [
            { id: 's1', verilis: '2026-12-01', tarih: '2026-12-10', not: '' },
            { id: 's2', verilis: '2026-12-12', tarih: '2027-01-15', not: 'maaş' },
          ],
        }),
      ],
      [log('A', '2026-12-05'), log('A', '2026-12-06', { durum: 'iptal' })]
    );
    expect(zamanCizgisi(h).map((z) => [z.tip, z.gun, z.durum])).toEqual([
      ['soz', '2026-12-12', 'aktif'],
      ['mesaj', '2026-12-05', 'gonderildi'],
      ['soz', '2026-12-01', 'ertelendi'],
      ['odeme', '2026-11-10', undefined],
    ]);
  });

  it('sözden sonra ödeme geldiyse söz tutuldu sayılır', () => {
    const [h] = kur([
      hasta('A', {
        odemeler: [{ tarih: '2026-12-09', tutar: 500 }],
        sozler: [{ id: 's1', verilis: '2026-12-01', tarih: '2026-12-10', not: '' }],
      }),
    ]);
    expect(zamanCizgisi(h).find((z) => z.tip === 'soz').durum).toBe('tutuldu');
  });
});

describe('renderOdemeMesaji', () => {
  it('adı ve kliniği doldurur, tutar yazmaz', () => {
    const m = renderOdemeMesaji(DEFAULT_ODEME_MESAJI, { hasta: 'Ayşe $& Kaya', klinik: 'Dent' });
    expect(m).toMatch(/^Merhaba Ayşe \$& Kaya, Dent olarak/);
    expect(m).not.toMatch(/[{}\d₺]/);
  });
});
