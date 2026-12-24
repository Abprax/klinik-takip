import { describe, it, expect } from 'vitest';
import { buildProtezVakalari, getActiveProtezQuickPresets } from '../protezVakalari.js';

const PORSELEN = 'İmplant Üstü Porselen';
const BASLIK = `${PORSELEN} — İyileşme Başlığı (Gingiva Former) Açma / Takma`;
const TESLIM = `${PORSELEN} — Simantasyon / Vidalama ve Teslim`;
const DESIM = 'İmplant Üstü Protez Desimantasyonu (Abutment ile Çıktı)';
const RESIM = 'İmplant Üstü Protez Resimantasyonu / Vidalama';

let seq = 0;
const rec = (islem, tarih, extra = {}) => {
  seq += 1;
  return { id: `r${seq}`, islem, disNo: '12', tarih, saat: '', not: '', teslimDurumu: '', olusturmaZamani: String(seq).padStart(4, '0'), ...extra };
};
const anamnez = { not: '[Anamnez] [Tarih Belirsiz]', teslimDurumu: 'Teslim Edildi' };

describe('protez vakaları: protez çıktıktan sonra takılan iyileşme başlığı', () => {
  it('anamnez protez çıktı, başlık takıldı: yeni vaka ve "1. ölçü" önerisi oluşmaz', () => {
    const records = [
      rec(PORSELEN, '2026-12-14', anamnez),
      rec('İmplant Yerleştirme', '2026-12-14', { not: anamnez.not }),
      rec(DESIM, '2026-12-14'),
      rec(BASLIK, '2026-12-14'),
    ];
    expect(getActiveProtezQuickPresets(records)).toEqual([]);
    expect(buildProtezVakalari({ records: [...records, rec(RESIM, '2026-12-24')] }).vakalar).toEqual([]);
  });

  it('klinikte teslim edilmiş protezde başlık aynı vakanın sonrasına yazılır', () => {
    const { vakalar } = buildProtezVakalari({
      records: [
        rec(TESLIM, '2026-06-01', { teslimDurumu: 'Teslim Edildi' }),
        rec(DESIM, '2026-07-01'),
        rec(BASLIK, '2026-07-01'),
        rec(RESIM, '2026-07-10'),
      ],
    });
    expect(vakalar).toHaveLength(1);
    expect(vakalar[0].teslim).toBe(true);
    expect(vakalar[0].sonrasi.map((e) => e.islem)).toEqual([DESIM, BASLIK, RESIM]);
  });

  it('desimantasyon yoksa ya da protez geri takıldıysa başlık yeni vaka açar', () => {
    expect(getActiveProtezQuickPresets([rec(BASLIK, '2026-01-01')])[0].siradakiKey).toBe('olcu1');
    const { vakalar } = buildProtezVakalari({
      records: [rec(DESIM, '2026-01-01'), rec(RESIM, '2026-01-10'), rec(BASLIK, '2026-05-01')],
    });
    expect(vakalar).toHaveLength(1);
    expect(vakalar[0].stageKeys).toEqual(['iyilesme']);
  });
});
