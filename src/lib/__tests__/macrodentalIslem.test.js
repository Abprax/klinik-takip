import { describe, it, expect } from 'vitest';
import { isHamMacrodentalRandevu, macrodentalIslemOner } from '../macrodentalIslem.js';
import { PROCEDURE_TREE, PROTEZ_3LEVEL } from '../procedureCatalog.js';

let seq = 0;
const rec = (islem, disNo, tarih = '2026-10-01', extra = {}) => ({
  id: `r${(seq += 1)}`, islem, disNo, tarih, saat: '10:00', not: '', teslimDurumu: '', ...extra,
});
const oner = (metin, records = []) => macrodentalIslemOner(metin, { records });

const SECILEBILIR = new Set([
  ...PROCEDURE_TREE.flatMap((c) => c.subs.flatMap((s) => s.items)),
  ...PROTEZ_3LEVEL.flatMap((g) => g.materials.flatMap((m) => m.stages.map((s) => `${m.name} — ${s.replace(/^\d+\.\s*/, '')}`))),
]);
const IB = 'İmplant Üstü Porselen — İyileşme Başlığı (Gingiva Former) Açma / Takma';
const OLCU1 = 'İmplant Üstü Porselen — Ölçü Postu ile Ölçü (1. Ölçü)';
const OLCU2 = 'İmplant Üstü Porselen — Abutment Seçimi ve Abutment Ölçüsü (2. Ölçü)';

describe('MacroDental işlem eşleştirme: hastanın geçmişi gerekmeyenler', () => {
  it.each([
    ['DOLGU', 'Dolgu'],
    ['1 dolgu', 'Dolgu'],
    ['dolgusu düşmüş', 'Dolgu'],
    ['ESTETİK DOLGU', 'Estetik Dolgu'],
    ['kanal üstü dolgu', 'Kanal Üstü Dolgu'],
    ['İYİLEŞME BAŞLIĞI', IB],
    ['i.bşlığı', IB],
    ['İ.BAŞLIĞI DÜŞMÜŞ', IB],
    ['detpol', 'Detpol (Diş Taşı Temizliği & Polisaj)'],
    ['muayene', 'İlk Muayene & Teşhis'],
    ['muayane', 'İlk Muayene & Teşhis'],
    ['muayene (kanal)', 'İlk Muayene & Teşhis'],
    ['ağız içi muayene', 'İlk Muayene & Teşhis'],
    ['kontrol filmi', 'Kontrol Muayenesi'],
    ['rvg alınacak', 'Kontrol Muayenesi'],
    ['kanal başlangıç', 'Kanal Başlangıcı'],
    ['kanal dolum', 'Kanal Dolumu'],
    ['knal dolum', 'Kanal Dolumu'],
    ['rt', 'Kanal Başlangıcı (RT)'],
    ['posterior çekim', 'Çekim'],
    ['gömülü çekim', 'Gömülü Diş Çekimi (Kemik Retansiyonlu)'],
    ['kuafaj', 'Kuafaj (Direkt / İndirekt)'],
    ['dikiş', 'Alveolit Pansumanı / Sütür Alımı'],
    ['söküm', 'Kron / Köprü Sökümü'],
    ['2.ölçü abument', OLCU2],
    ['abutment ölçü', OLCU2],
    ['kron teslim', 'Porselen Kron / Köprü — Glaze / Bitim ve Simantasyon (Teslim)'],
    ['yükseklik alıncak abutment dilini kesmiş', 'Protez Yükseklik Kontrolü / Oklüzal Uyumlama'],
    ['çok ağrısı varmış', 'Acil Müdahale / Ağrı Giderme'],
    ['implant', 'İmplant Yerleştirme'],
  ])('%s → %s', (metin, beklenen) => {
    expect(oner(metin).islem).toBe(beklenen);
    expect(SECILEBILIR.has(beklenen)).toBe(true);
  });

  it.each([
    'Randevu', '', 'iade', '11.000 iade', '0501 000 00 00', 'akşam saatine aranıcak randevu olustur',
    'kaplama oynamaya başlamış', 'imp oynama varmış', 'kaplama 3ay önce teslim edilmiş ağrısı', 'kaplama yenileme',
    'cerrah geldiği güne randevu', 'yükseklik varmış', 'porselen abutment ayrıldı', 'üst yapı', 'prova', 'metal prova', 'ölçü', 'teslim',
  ])('"%s" tahmin edilmez', (metin) => {
    const s = oner(metin);
    expect(s.islem).toBe('');
    expect(s.neden).not.toBe('');
  });
});

describe('MacroDental işlem eşleştirme: adet ve birleşik işlemler', () => {
  it('üye sayısını okur', () => {
    expect(oner('2 üye iyileşme başlığı')).toMatchObject({ islem: IB, adet: 2 });
    expect(oner('iyileşme başlığı 1 üye')).toMatchObject({ islem: IB, adet: 1 });
  });
  it('kontrol filmi asıl işlemin önüne geçmez', () => {
    expect(oner('kontrol filmi + iyileşme başlığı')).toMatchObject({ islem: IB, digerleri: ['Kontrol Muayenesi'] });
    expect(oner('muayene+çekim').islem).toBe('Çekim');
  });
  it('ikinci işlem kaybolmaz', () => {
    expect(oner('çekim+dolgu')).toMatchObject({ islem: 'Çekim', digerleri: ['Dolgu'] });
    expect(oner('fiber post dolgu')).toMatchObject({ islem: 'Fiber Post / Vidalı Post Uygulaması', digerleri: ['Dolgu'] });
    expect(oner('kron söküm+kanal başlangıç')).toMatchObject({ islem: 'Kron / Köprü Sökümü', digerleri: ['Kanal Başlangıcı'] });
    expect(oner('kontrol filmi - ödeme')).toMatchObject({ islem: 'Kontrol Muayenesi', digerleri: ['ödeme'] });
  });
});

describe('MacroDental işlem eşleştirme: hastanın geçmişine göre', () => {
  const implant = [rec('İmplant Yerleştirme', '36, 37', '2026-06-01')];
  const zirkon = [
    rec('Zirkon Kron / Köprü — Preparasyon (Diş Kesimi)', '14, 15', '2026-11-01'),
    rec('Zirkon Kron / Köprü — Ölçü', '14, 15', '2026-11-01'),
  ];

  it('üst yapısız implantta "ölçü" implant ölçüsüdür, dişler gelir', () => {
    expect(oner('ilk ölçü', implant)).toMatchObject({ islem: OLCU1, disler: [36, 37] });
    expect(oner('3 üye iyileşme başlığı', implant).disler).toEqual([]);
  });
  it('malzeme ve dişler devam eden vakadan gelir', () => {
    const s = oner('PIRAVA', zirkon);
    expect(s.islem).toBe('Zirkon Kron / Köprü — Zirkonya Altyapı Provası');
    expect(s.disler).toEqual([15, 14]); // FDI şema sırası
    expect(oner('teslim', zirkon).islem).toBe('Zirkon Kron / Köprü — Glaze / Bitim ve Simantasyon (Teslim)');
    expect(oner('teslim', zirkon).disler).toEqual([]);
  });
  it('numaralı ölçü implantındır', () => {
    expect(oner('i.ölçü')).toMatchObject({ islem: OLCU1 });
    expect(oner('ikinci ölçü')).toMatchObject({ islem: OLCU2 });
    // Zirkon vakası sürerken "ilk ölçü" yine implantındır
    expect(oner('ilk ölçü', [...zirkon, ...implant])).toMatchObject({ islem: OLCU1, disler: [36, 37] });
    const total = [rec('Total Protez — Metal Kaşık ile Ölçü (1. Ölçü)', 'Üst Çene', '2026-11-01')];
    expect(oner('2. ölçü', total).islem).toBe('Total Protez — Kişisel Kaşık ile Fonksiyonel Ölçü (2. Ölçü)');
  });
  it('sabit protezde numarasız ölçü ve kron teslim', () => {
    expect(oner('kesim + ölçü').islem).toBe('Porselen Kron / Köprü — Preparasyon (Diş Kesimi)');
    expect(oner('ölçü', zirkon.slice(0, 1))).toMatchObject({ islem: 'Zirkon Kron / Köprü — Ölçü', disler: [15, 14] });
    const hbp = [rec('Hareketli Bölümlü Protez (HBP) — Dişli Prova', 'Üst Çene', '2026-12-10')];
    expect(oner('kuron teslim', hbp).islem).toBe('Porselen Kron / Köprü — Glaze / Bitim ve Simantasyon (Teslim)');
    expect(oner('teslim', hbp).islem).toBe('Hareketli Bölümlü Protez (HBP) — Protez Uyumlama ve Teslim');
  });

  describe('simantasyon', () => {
    const IMP_RESIM = 'İmplant Üstü Protez Resimantasyonu / Vidalama';
    const SABIT_RESIM = 'Diş Destekli Sabit Protez Resimantasyonu';
    const teslim = (malzeme, asama, disler, tarih = '2026-12-16', ek = {}) =>
      rec(`${malzeme} — ${asama}`, disler, tarih, { teslimDurumu: 'Teslim Edildi', ...ek });
    const impTeslim = [teslim('İmplant Üstü Porselen', 'Simantasyon / Vidalama ve Teslim', '14, 15')];
    const kronTeslim = [teslim('Zirkon Kron / Köprü', 'Glaze / Bitim ve Simantasyon (Teslim)', '24, 25')];
    const sim = (records, metin = 'simantasyon', tarih = '2026-12-23') => macrodentalIslemOner(metin, { records, tarih });

    it('teslim edilmiş protezde türüne göre resimantasyon, dişleriyle', () => {
      expect(sim(impTeslim)).toMatchObject({ islem: IMP_RESIM, disler: [14, 15] });
      expect(sim(kronTeslim, 'SİMANTE')).toMatchObject({ islem: SABIT_RESIM, disler: [24, 25] });
      expect(sim(kronTeslim, 'kaplaması düşmüş')).toMatchObject({ islem: SABIT_RESIM, disler: [24, 25] });
      expect(SECILEBILIR.has(IMP_RESIM) && SECILEBILIR.has(SABIT_RESIM)).toBe(true);
    });
    it('randevudan sonra (ya da o gün) teslim edilen protez düşmüş sayılmaz', () => {
      expect(sim(impTeslim, 'simantasyon', '2026-12-16').islem).toBe('');
    });
    it('bitmek üzere olan protezde teslimdir', () => {
      const prova = [...zirkon, rec('Zirkon Kron / Köprü — Zirkonya Altyapı Provası', '14, 15', '2026-12-09')];
      expect(sim([...impTeslim.map((r) => ({ ...r, disNo: '46' })), ...prova]).islem).toBe(
        'Zirkon Kron / Köprü — Glaze / Bitim ve Simantasyon (Teslim)'
      );
    });
    it('iki türden teslim varsa ya da protez başka klinikteyse seçmez', () => {
      expect(sim([...impTeslim, ...kronTeslim]).islem).toBe('');
      expect(sim([teslim('Porselen Kron / Köprü', 'Glaze / Bitim ve Simantasyon (Teslim)', '24', '2026-11-01', { not: '[Anamnez]' })]).islem).toBe('');
      expect(sim([])).toMatchObject({ islem: '' });
    });
  });

  it('iki vaka aynı aşamadaysa seçmez', () => {
    const iki = [...zirkon,
      rec('Porselen Kron / Köprü — Preparasyon (Diş Kesimi)', '34, 35', '2026-11-02'),
      rec('Porselen Kron / Köprü — Ölçü', '34, 35', '2026-11-02')];
    expect(oner('prova', iki)).toMatchObject({ islem: '', disler: [] });
    expect(oner('zirkon prova', iki).islem).toBe('Zirkon Kron / Köprü — Zirkonya Altyapı Provası');
  });
  it('açık kanal varsa "kanal" dolumdur ve tek dişse seçilir', () => {
    expect(oner('kanal', [rec('Kanal Başlangıcı', '26')])).toMatchObject({ islem: 'Kanal Dolumu', disler: [26] });
    expect(oner('kanal', [rec('Kanal Başlangıcı', '26'), rec('Kanal Dolumu', '26')]).islem).toBe('Kanal Başlangıcı');
  });
  it('kaydı olan hastada muayene kontroldür', () => {
    expect(oner('muayene', [rec('Dolgu', '26')]).islem).toBe('Kontrol Muayenesi');
    expect(oner('muayene', [rec('Dolgu', '26', '', { not: '[Anamnez]' })]).islem).toBe('İlk Muayene & Teşhis');
  });
});

describe('isHamMacrodentalRandevu', () => {
  const r = (islem, not = '[MacroDental]', durum = 'Planlandı') => ({ islem, not, durum });
  it('yalnız çevrilmemiş planlı MacroDental randevusu', () => {
    expect(isHamMacrodentalRandevu(r('dolgu'))).toBe(true);
    expect(isHamMacrodentalRandevu(r('Dolgu'))).toBe(false);
    expect(isHamMacrodentalRandevu(r(IB))).toBe(false);
    expect(isHamMacrodentalRandevu(r('dolgu', ''))).toBe(false);
    expect(isHamMacrodentalRandevu(r('dolgu', '[MacroDental]', 'Tamamlandı'))).toBe(false);
    expect(isHamMacrodentalRandevu(r('Özel İşlem')) && !isHamMacrodentalRandevu(r('Özel İşlem'), [{ islemAdi: 'Özel İşlem' }])).toBe(true);
  });
});
