import { describe, it, expect } from 'vitest';
import { computePatientOdontogram } from '../utils.js';

let seq = 0;
const rec = (islem, disNo, tarih, extra = {}) => ({
  id: `r${(seq += 1)}`,
  islem,
  disNo,
  tarih,
  saat: '10:00',
  not: '',
  teslimDurumu: '',
  ...extra,
});

const IMPL = 'İmplant Yerleştirme';
const IMPL_PREFIX = 'İmplant Üstü Porselen';

describe('odontogram: implant aşamaları', () => {
  it('implant yerleştirme: vida, aşama yok, kron yok', () => {
    const map = computePatientOdontogram([rec(IMPL, '36', '2026-01-01')]);
    expect(map[36].implant).toBe(true);
    expect(map[36].implantStage).toBe('');
    expect(map[36].prepared).toBe(false);
    expect(map[36].crown).toBe('');
  });

  it('iyileşme başlığı -> healing', () => {
    const map = computePatientOdontogram([
      rec(IMPL, '36', '2026-01-01'),
      rec('İyileşme Başlığı Açma', '36', '2026-02-01'),
    ]);
    expect(map[36].implant).toBe(true);
    expect(map[36].implantStage).toBe('healing');
  });

  it('1. ölçü: healing korunur', () => {
    const map = computePatientOdontogram([
      rec(IMPL, '36', '2026-01-01'),
      rec('İyileşme Başlığı Açma', '36', '2026-02-01'),
      rec(`${IMPL_PREFIX} — Ölçü Postu ile Ölçü (1. Ölçü)`, '36', '2026-03-01'),
    ]);
    expect(map[36].implantStage).toBe('healing');
  });

  it('2. ölçü / abutment -> abutment', () => {
    const map = computePatientOdontogram([
      rec(IMPL, '36', '2026-01-01'),
      rec(`${IMPL_PREFIX} — Ölçü Postu ile Ölçü (1. Ölçü)`, '36', '2026-03-01'),
      rec(`${IMPL_PREFIX} — Abutment Seçimi ve Abutment Ölçüsü (2. Ölçü)`, '36', '2026-04-01'),
    ]);
    expect(map[36].implantStage).toBe('abutment');
  });

  it('2. ölçü atlanıp prova girilse de abutment görünür', () => {
    const map = computePatientOdontogram([
      rec(IMPL, '36', '2026-01-01'),
      rec(`${IMPL_PREFIX} — Dentin Provası`, '36', '2026-04-01'),
    ]);
    expect(map[36].implantStage).toBe('abutment');
    expect(map[36].crown).toBe('in_progress');
  });

  it('implant sökümü -> implant yok, aşama sıfır', () => {
    const map = computePatientOdontogram([
      rec(IMPL, '36', '2026-01-01'),
      rec(`${IMPL_PREFIX} — Abutment Seçimi ve Abutment Ölçüsü (2. Ölçü)`, '36', '2026-04-01'),
      rec('İmplant Sökümü', '36', '2026-06-01'),
    ]);
    expect(map[36].implant).toBe(false);
    expect(map[36].implantStage).toBe('');
    expect(map[36].extracted).toBe(true);
  });
});

describe('odontogram: prep ve geçici protez', () => {
  it('preparasyon -> prepared', () => {
    const map = computePatientOdontogram([rec('Porselen Kron / Köprü — Preparasyon (Diş Kesimi)', '11', '2026-01-01')]);
    expect(map[11].prepared).toBe(true);
    expect(map[11].crown).toBe('');
  });

  it('kron / köprü sökümü -> prepared, kron yok', () => {
    const map = computePatientOdontogram([
      rec('Zirkon Kron / Köprü — Glaze / Bitim ve Simantasyon (Teslim)', '21', '2026-01-01', { teslimDurumu: 'Teslim Edildi' }),
      rec('Kron / Köprü Sökümü', '21', '2026-06-01'),
    ]);
    expect(map[21].prepared).toBe(true);
    expect(map[21].crown).toBe('');
  });

  it('geçici kron -> temp, prova -> in_progress, teslim -> delivered', () => {
    const prep = rec('Porselen Kron / Köprü — Preparasyon (Diş Kesimi)', '14', '2026-01-01');
    const temp = rec('Porselen Kron / Köprü — Geçici Kron / Köprü Yapımı ve Simantasyonu', '14', '2026-01-10');
    const prova = rec('Porselen Kron / Köprü — Dentin Provası', '14', '2026-02-01');
    const teslim = rec('Porselen Kron / Köprü — Glaze / Bitim ve Simantasyon (Teslim)', '14', '2026-03-01', {
      teslimDurumu: 'Teslim Edildi',
    });

    expect(computePatientOdontogram([prep, temp])[14].crown).toBe('temp');
    expect(computePatientOdontogram([prep, temp, prova])[14].crown).toBe('in_progress');
    expect(computePatientOdontogram([prep, temp, prova, teslim])[14].crown).toBe('delivered');
  });

  it('geçici köprü: gövde dahil temp', () => {
    const prep = rec('Porselen Kron / Köprü — Preparasyon (Diş Kesimi)', '13, 15', '2026-01-01');
    const cekim = rec('Diş Çekimi', '14', '2025-12-01');
    const temp = rec('Porselen Kron / Köprü — Geçici Kron / Köprü Yapımı ve Simantasyonu', '13, 14, 15', '2026-01-10');
    const map = computePatientOdontogram([cekim, prep, temp]);
    expect(map[13].crown).toBe('temp');
    expect(map[14].crown).toBe('temp');
    expect(map[14].pontic).toBe(true);
    expect(map[15].crown).toBe('temp');
  });
});

describe('odontogram: implant üstü protez çıktı / yeniden takıldı', () => {
  const DESIM = 'İmplant Üstü Protez Desimantasyonu (Abutment ile Çıktı)';
  const RESIM = 'İmplant Üstü Protez Resimantasyonu / Vidalama';
  const BASLIK = 'İyileşme Başlığı Açma';
  const anamnez = { not: '[Anamnez] [Tarih Belirsiz]', saat: '' };
  const eski = () => [
    rec('Çekim', '12, 23', '2026-12-14', anamnez),
    rec(IMPL, '12, 23', '2026-12-14', anamnez),
    rec(IMPL_PREFIX, '12', '2026-12-14', { ...anamnez, teslimDurumu: 'Teslim Edildi' }),
    rec(IMPL_PREFIX, '23', '2026-12-14', { ...anamnez, teslimDurumu: 'Teslim Edildi' }),
  ];
  const desim = () => rec(DESIM, '12', '2026-12-14', { saat: '14:15 - 14:45' });
  const baslik = () => rec(BASLIK, '12', '2026-12-14', { saat: '15:00 - 15:30' });

  it('abutment ile çıktı: kron ve abutment yok, implant duruyor; diğer implant etkilenmez', () => {
    const map = computePatientOdontogram([...eski(), desim()]);
    expect(map[12]).toMatchObject({ implant: true, implantStage: '', crown: '', extracted: false });
    expect(map[23]).toMatchObject({ implant: true, crown: 'delivered' });
  });

  it('ardından iyileşme başlığı: şemada başlık görünür', () => {
    const map = computePatientOdontogram([...eski(), desim(), baslik()]);
    expect(map[12]).toMatchObject({ implant: true, implantStage: 'healing', crown: '' });
  });

  it('resimantasyon: protez abutment ile geri gelir (teslim durumu boş olsa da)', () => {
    for (const teslimDurumu of ['Teslim Edildi', '']) {
      const map = computePatientOdontogram([...eski(), desim(), baslik(), rec(RESIM, '12', '2026-12-24', { teslimDurumu })]);
      expect(map[12]).toMatchObject({ implant: true, implantStage: 'abutment', crown: 'delivered' });
    }
  });

  it('resimantasyon yapılamadıysa (beklemede) iyileşme başlığı kalır', () => {
    const map = computePatientOdontogram([
      ...eski(), desim(), baslik(),
      rec(RESIM, '12', '2026-12-24', { teslimDurumu: 'Teslim Edilmedi (Beklemede)' }),
    ]);
    expect(map[12]).toMatchObject({ implantStage: 'healing', crown: '' });
  });

  it('köprü çıkınca gövde boşluk olur; öncesi girilmemiş tek dişte implant gösterilir', () => {
    const map = computePatientOdontogram([
      rec('Çekim', '14, 15, 16', '2026-01-01'),
      rec(IMPL, '14, 16', '2026-02-01'),
      rec(`${IMPL_PREFIX} — Simantasyon / Vidalama ve Teslim`, '14, 15, 16', '2026-06-01', { teslimDurumu: 'Teslim Edildi' }),
      rec(DESIM, '14, 15, 16', '2026-07-01'),
    ]);
    expect(map[14]).toMatchObject({ implant: true, crown: '' });
    expect(map[15]).toMatchObject({ implant: false, extracted: true, crown: '', pontic: false });
    expect(computePatientOdontogram([desim()])[12]).toMatchObject({ implant: true, crown: '' });
  });
});

describe('odontogram: implant sökümü', () => {
  const SOKUM = 'İmplant Sökümü';
  const anamnez = { not: '[Anamnez] [Tarih Belirsiz]' };

  it('sökülen implantın yeri boş yuva olur, çekilmiş diş (X) çizilmez', () => {
    const map = computePatientOdontogram([
      rec('Çekim', '45, 47', '2026-12-15', anamnez),
      rec(IMPL, '45, 47', '2026-12-15', anamnez),
      rec(SOKUM, '45', '2026-12-19'),
    ]);
    expect(map[45]).toMatchObject({ implant: false, extracted: true, extractedSource: 'anamnez' });
    expect(map[45].history.at(-1)).toContain(SOKUM);
    expect(map[47]).toMatchObject({ implant: true, extracted: false });
  });

  it('diş klinikte çekilmiş olsa da implant sökülünce yer boştur; yeni implant yeniden çizilir', () => {
    const kayitlar = [rec('Çekim', '45', '2026-01-01'), rec(IMPL, '45', '2026-02-01'), rec(SOKUM, '45', '2026-06-01')];
    expect(computePatientOdontogram(kayitlar.slice(0, 1))[45].extractedSource).toBe('klinik');
    expect(computePatientOdontogram(kayitlar)[45].extractedSource).toBe('anamnez');
    expect(computePatientOdontogram([...kayitlar, rec(IMPL, '45', '2026-10-01')])[45]).toMatchObject({ implant: true, extracted: false });
  });
});

describe('odontogram: tarihi belirsiz çoklu implant kaydı', () => {
  const BASLIK = 'İyileşme Başlığı Açma';
  const belirsiz = { saat: '', not: '[Tarih Belirsiz]' };

  it('bir dişe tarihli başlık girilince öteki dişin tarihsiz başlığı kaybolmaz', () => {
    const map = computePatientOdontogram([
      rec(IMPL, '14, 24, 25, 27', 'Belirsiz', belirsiz),
      rec(BASLIK, '14', 'Belirsiz', belirsiz),
      rec(BASLIK, '24, 25, 27', '2026-11-13'),
    ]);
    [14, 24, 25, 27].forEach((d) => {
      expect(map[d].implant).toBe(true);
      expect(map[d].implantStage).toBe('healing');
      expect(map[d].history).toHaveLength(2);
    });
  });

  it('bir dişe tarihli başlık girilince öteki dişin tarihsiz teslim edilmiş protezi kaybolmaz', () => {
    const map = computePatientOdontogram([
      rec(IMPL, '14, 24', 'Belirsiz', belirsiz),
      rec(IMPL_PREFIX, '14', 'Belirsiz', { ...belirsiz, teslimDurumu: 'Teslim Edildi' }),
      rec(BASLIK, '24', '2026-11-13'),
    ]);
    expect(map[14].implantStage).toBe('abutment');
    expect(map[14].crown).toBe('delivered');
    expect(map[24].implantStage).toBe('healing');
  });
});

describe('odontogram: immediat implant (ayrı çekim kaydı yok)', () => {
  const anamnez = { not: '[Anamnez] [Tarih Belirsiz]', saat: '' };

  it('çekilen dişin kanalı, dolgusu ve postu implantın üstüne çizilmez', () => {
    const map = computePatientOdontogram([
      rec('Dolgu (Anamnez)', '14, 15', '2026-12-11', anamnez),
      rec('Kanal Tedavisi (Anamnez)', '14, 15', '2026-12-11', anamnez),
      rec('Fiber Post', '14, 15', '2026-12-12'),
      rec('İmmediat İmplant Yerleştirme', '14', '2026-12-19', { baslikDisler: ['14'] }),
    ]);
    expect(map[14]).toMatchObject({ implant: true, implantStage: 'healing', canal: '', filling: '', post: false });
    expect(map[14].history).toHaveLength(4);
    expect(map[15]).toMatchObject({ implant: false, canal: 'done', filling: 'dolgu', post: true });
  });
});
