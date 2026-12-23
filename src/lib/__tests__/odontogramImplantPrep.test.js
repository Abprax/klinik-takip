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
      rec(`${IMPL_PREFIX} — İyileşme Başlığı (Gingiva Former) Açma / Takma`, '36', '2026-02-01'),
    ]);
    expect(map[36].implant).toBe(true);
    expect(map[36].implantStage).toBe('healing');
  });

  it('1. ölçü: healing korunur', () => {
    const map = computePatientOdontogram([
      rec(IMPL, '36', '2026-01-01'),
      rec(`${IMPL_PREFIX} — İyileşme Başlığı (Gingiva Former) Açma / Takma`, '36', '2026-02-01'),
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
