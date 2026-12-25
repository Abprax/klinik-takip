import { describe, expect, it } from 'vitest';
import { buildOrtoListe, ORTO_ISLEM as I, ortoEksikYama, ortoKayittanAsama } from '../orto';
import { evreMetni, ortoListeyeGecmisEkle } from '../ortoDonem';

const todayIso = '2026-12-27';
const rec = (hasta, tarih, islem, disNo = '', not = '') => ({ hasta, tarih, islem, disNo, not, kategori: 'Ortodonti' });
const randevu = (hasta, tarih, islem, durum = 'Planlandı') => ({ id: hasta + tarih, hasta, tarih, islem, durum, baslangicSaati: '10:00', kategori: 'Ortodonti' });
const kur = ({ records = [], izRandevulari = [], ...x }) => {
  const appointments = izRandevulari.filter((a) => a.durum === 'Planlandı' && a.tarih >= todayIso);
  const liste = buildOrtoListe({ todayIso, records, appointments, izRandevulari, doktorId: 'orto', primYuzde: 55, ...x });
  return ortoListeyeGecmisEkle(liste, { todayIso, records });
};
const tek = (x) => kur(x).items[0];
const kart = (x) => ({
  id: 'k1', hastaId: 'h1', hasta: 'A', asama: 'aktif', tedaviTuru: '', cene: '', baslangicTarihi: '', sonKontrol: '',
  sonrakiKontrol: '', kontrolAraligi: '1a', primYuzde: 55, ...x,
});

describe('otomatik orto kartı', () => {
  it('kaydı olan hasta kart açılmadan listeye girer, bilinen dolar, bilinmeyen eksik kalır', () => {
    const i = tek({ records: [rec('AYŞE IŞIK', '2026-12-18', I.kontrol)], hastalar: [{ id: 'h1', hasta: 'Ayşe Işık', telefon: '0532' }] });
    expect(i).toMatchObject({
      otomatik: true, hasta: 'Ayşe Işık', hastaId: 'h1', telefon: '0532', doktorId: 'orto', asama: 'aktif',
      sonKontrol: '2026-12-18', sonrakiKontrol: '2027-01-18', baslangic: '', tedaviTuru: '', eksikler: ['tedavi', 'baslangic'],
    });
  });

  it('kartı olan hastaya ikinci kart türetilmez', () => {
    const l = kur({ kartlar: [kart({ hasta: 'Işıl' })], records: [rec('IŞIL', '2026-12-18', I.kontrol)] });
    expect(l.items.map((i) => i.id)).toEqual(['k1']);
  });

  it('anamnez, ileri tarihli kayıt ve hariç tutulan ad kart açmaz', () => {
    const l = kur({
      records: [rec('A', '2020-01-01', I.metal, '', '[Anamnez]'), rec('B', '2027-01-05', I.kontrol), rec('Dış', '2026-12-01', I.kontrol)],
      haric: (ad) => ad === 'Dış',
    });
    expect(l.items).toEqual([]);
  });

  it('yalnızca randevusu olan hasta da girer; aşaması randevudan anlaşılır ya da belirsizdir', () => {
    const l = kur({
      izRandevulari: [
        randevu('İptal', '2026-12-18', I.kontrol, 'İptal'),
        randevu('Muayene', '2026-12-18', I.muayene, 'Gelmedi'),
        randevu('Belirsiz', '2027-01-02', 'Randevu'),
      ],
    });
    const o = Object.fromEntries(l.items.map((i) => [i.hasta, [evreMetni(i), i.takip, i.eksikler]]));
    expect(o).toEqual({
      İptal: ['Aktif Tedavi', 'belirsiz', ['tedavi', 'baslangic']],
      Muayene: ['İlk Muayene', '', []],
      Belirsiz: ['Aşama Belirsiz', '', ['asama', 'tedavi', 'baslangic']],
    });
    expect(l.randevuluHastalar.map((i) => [i.hasta, Boolean(i.kartsiz)])).toEqual([['Belirsiz', false]]);
  });

  it('braket kaydından tür ve başlangıç gelir; çene yazmıyorsa yalnızca çene sorulur', () => {
    const i = tek({ records: [rec('A', '2026-12-18', I.metal)] });
    expect([i.asama, i.tedaviOzet, i.baslangic, i.eksikler]).toEqual(['aktif', 'Metal Tel', '2026-12-18', ['cene']]);
    expect(tek({ records: [rec('A', '2026-12-18', I.metal, 'Üst Çene')] }).eksikler).toEqual([]);
  });

  it('aşama kanıttan okunur', () => {
    const a = (...r) => ortoKayittanAsama(r.map(([t, i, d]) => rec('A', t, i, d)));
    expect(a(['2026-01-01', I.muayene])).toBe('ilk_muayene');
    expect(a(['2026-01-01', I.plakOlcu])).toBe('hazir');
    expect(a(['2025-01-01', I.metal], ['2026-01-01', I.sokum])).toBe('pekistirme');
    expect(a(['2025-01-01', I.metal], ['2026-01-01', I.sokum, 'Üst Çene'])).toBe('aktif');
    expect(a(['2025-01-01', I.metal, 'Üst Çene'], ['2026-01-01', I.sokum, 'Üst Çene'])).toBe('pekistirme');
    expect(a(['2025-01-01', I.sokum], ['2026-01-01', I.metal])).toBe('aktif');
    expect(a(['2026-01-01', I.sabitTel], ['2026-02-01', I.kontrol])).toBe('pekistirme');
    expect(a()).toBe('');
  });
});

describe('eksik bilgiler', () => {
  it('kaydedilmiş kartta da hesaplanır; bilgisi tam kartta sorulmaz', () => {
    expect(tek({ kartlar: [kart()] }).eksikler).toEqual(['tedavi', 'baslangic']);
    expect(tek({ kartlar: [kart({ baslangicTarihi: '2025-05-27' })] }).eksikler).toEqual(['tedavi']);
    expect(tek({ kartlar: [kart({ tedaviTuru: 'metal', cene: 'cift', baslangicTarihi: '2025-05-27' })] }).eksikler).toEqual([]);
    expect(tek({ kartlar: [kart({ asama: 'pekistirme' })] }).eksikler).toEqual(['tedavi']);
    expect(tek({ kartlar: [kart({ asama: 'pekistirme', pekistirmeAlt: 'tel' })] }).eksikler).toEqual([]);
    expect(tek({ kartlar: [kart({ asama: 'bitti' })] }).eksikler).toEqual([]);
  });

  const seans = { islem: I.kontrol, tarih: todayIso, disNo: '' };
  const oto = () => tek({ izRandevulari: [randevu('A', todayIso, 'Randevu')] });

  it('cevap yoksa kaydedilmiş kart değişmez, otomatik kart yalnızca kanıtla açılır', () => {
    expect(ortoEksikYama(tek({ kartlar: [kart()] }), {}, seans)).toEqual({});
    expect(ortoEksikYama(oto(), {}, seans)).toEqual({ asama: 'aktif', kontrolAraligi: '1a' });
    expect(ortoEksikYama(oto(), {}, { ...seans, islem: I.muayene }).asama).toBe('ilk_muayene');
    expect(ortoEksikYama(oto(), {}, { ...seans, islem: I.sokum }).asama).toBe('aktif');
  });

  it('cevaplar karta çene çene yazılır ve kart artık eksik sayılmaz', () => {
    const yama = ortoEksikYama(oto(), { ust: 'metal', alt: 'essix', baslangic: '2025-10-01' }, seans);
    expect(yama).toEqual({
      asama: 'aktif', kontrolAraligi: '1a', baslangicTarihi: '2025-10-01', tedaviTuru: 'metal', cene: 'ust',
      pekistirmeAlt: 'essix', pekistirmeAltTarih: todayIso,
    });
    const i = tek({ kartlar: [kart(yama)], records: [rec('A', todayIso, I.kontrol)] });
    expect([i.eksikler, i.aktifOzet, i.pekistirmeOzet]).toEqual([[], 'Üst: Metal Tel', 'Alt: Essix Plak']);
  });

  it('yalnızca pekiştirme takılıysa hasta 3 aylık pekiştirme takibine geçer', () => {
    expect(ortoEksikYama(oto(), { ust: 'tel', alt: 'tel' }, seans)).toMatchObject({ asama: 'pekistirme', kontrolAraligi: '3a', pekistirmeUst: 'tel' });
  });

  it('elle seçilmiş kontrol aralığını bozmaz', () => {
    expect(ortoEksikYama(tek({ kartlar: [kart({ kontrolAraligi: '6h' })] }), { ust: 'plak' }, seans).kontrolAraligi).toBeUndefined();
  });
});
