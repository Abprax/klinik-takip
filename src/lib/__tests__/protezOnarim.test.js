import { describe, expect, it } from 'vitest';
import { cerrahiDurumlari } from '../cerrahi';
import { buildProtezListe } from '../protezTakip';
import { buildProtezVakalari } from '../protezVakalari';

// Klinikte yapımı kayıtlı olmayan (başka yerde / sistemden önce yapılmış) implant üstü protez: abutment ile çıktı,
// labda ayrıldı, geri takıldı. Yeni protez işi değildir: ölçü / prova beklenmez.
const BUGUN = '2026-12-27';
const DESIM = 'İmplant Üstü Protez Desimantasyonu (Abutment ile Çıktı)';
const RESIM = 'İmplant Üstü Protez Resimantasyonu / Vidalama';
let no = 0;
const kayit = (tarih, islem, disNo, ek = {}) => ({
  id: `k${(no += 1)}`, hasta: 'Ayşe Işık', tarih, saat: '', islem, disNo, doktorId: 'dt', not: '', teslimDurumu: '', olusturmaZamani: `${tarih}T10:00:00Z`, ...ek,
});
const ayirma = (yon, durum, tarih, ek = {}) => ({
  id: yon, hasta: 'Ayşe Işık', yon, durum, tarih, disNo: '12', lab: 'Osman Abi', protezTuru: 'İmplant Üstü Porselen',
  isAdi: yon === 'giden' ? 'Abutment Ayırma (Desimante Protez)' : 'Ayrılmış Protez + Abutment',
  kaynakId: yon === 'gelen' ? 'giden' : null, createdAt: '2026-12-14T11:00:00Z', ...ek,
});
const isler = (records, labItems, appointments = []) =>
  buildProtezListe({
    records, labItems, appointments, hastalar: [], todayIso: BUGUN,
    cerrahiIsleri: cerrahiDurumlari({ records, appointments, todayIso: BUGUN }).flatMap((d) => d.protezIsleri.map((p) => ({ ...p, hasta: d.hasta }))),
  }).flatMap((h) => h.isler);

describe('dışarıda yapılmış protezin abutmentı labda ayrıldı', () => {
  it('gidişi girilmemiş iş: protez takılınca listeden çıkar, ölçü beklemez (Adem Oltulu)', () => {
    const k = [
      kayit('2026-12-12', RESIM, '46'),
      kayit('2026-12-12', 'İmplant Yerleştirme', '46', { not: '[Anamnez] [Marka: Belirsiz] [Tarih Belirsiz]' }),
    ];
    const l = [ayirma('gelen', 'geldi', 'Belirsiz', { disNo: '46', kaynakId: null, createdAt: '2026-12-05T12:11:23Z' })];
    expect(isler(k, l)).toEqual([]);
    const [v] = buildProtezVakalari({ records: k, labItems: l }).vakalar;
    expect(v).toMatchObject({ teslim: true, teslimTarihi: '2026-12-12', eksikAdimlar: [], eklenebilirAdimlar: [] });
  });

  const cikan = [kayit('2026-12-14', DESIM, '12'), kayit('2026-12-14', 'İyileşme Başlığı Açma', '12')];
  const gelen = [ayirma('giden', 'gitti', '2026-12-14'), ayirma('gelen', 'geldi', '2026-12-15')];

  it('labdan geldi, takılmadı: sıradaki yeniden takmadır, ölçü ya da prova değil', () => {
    expect(isler(cikan, gelen)).toMatchObject([
      { durum: 'klinik', olcuBekliyor: false, randevuVerilecek: true, cikti: true, siradaki: 'Protez yeniden takılacak', siradakiIslem: RESIM },
    ]);
  });

  it('labdayken "Labda", takılınca kapanır; takılamadıysa açık kalır', () => {
    const labda = [gelen[0], ayirma('gelen', 'bekleniyor', '')];
    expect(isler(cikan, labda)).toMatchObject([{ durum: 'labda', olcuBekliyor: false, siradakiIslem: RESIM }]);
    expect(isler([...cikan, kayit('2026-12-24', RESIM, '12')], gelen)).toEqual([]);
    expect(isler([...cikan, kayit('2026-12-24', RESIM, '12', { teslimDurumu: 'Teslim Edilmedi (Beklemede)' })], gelen)).toHaveLength(1);
  });

  it('dişi yazılmamış lab işi de takılınca kapanır', () => {
    const l = gelen.map((i) => ({ ...i, disNo: '' }));
    expect(isler([], l)).toMatchObject([{ siradakiIslem: RESIM }]);
    expect(isler([kayit('2026-12-24', RESIM, '12')], l)).toEqual([]);
  });

  it('takıldıktan sonra yeniden çıkarsa yeniden açılır', () => {
    const k = [...cikan, kayit('2026-12-20', RESIM, '12'), kayit('2026-12-26', DESIM, '12')];
    expect(isler(k, gelen)).toMatchObject([{ cikti: true, siradakiIslem: RESIM }]);
  });

  it('aynı dişe yeni protez başlarsa olağan akış işler', () => {
    const k = [...cikan, kayit('2026-12-20', 'İmplant Üstü Porselen — Ölçü Postu ile Ölçü (1. Ölçü)', '12')];
    expect(isler(k, gelen)).toMatchObject([{ cikti: false, siradakiIslem: 'İmplant Üstü Porselen — Abutment Seçimi ve Abutment Ölçüsü (2. Ölçü)' }]);
  });
});
