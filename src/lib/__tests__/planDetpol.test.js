import { describe, it, expect } from 'vitest';
import { getPlanKapanisDisleri } from '../utils';

describe('getPlanKapanisDisleri', () => {
  it('detpol tek seans sayılır, çene yazılsa da diş diş kapanmaz', () => {
    const islem = 'Detpol (Diş Taşı Temizliği & Polisaj)';
    expect(getPlanKapanisDisleri({ islem, disNo: 'Tüm Çene (Alt + Üst)' })).toEqual([]);
    expect(getPlanKapanisDisleri({ islem, disNo: '' })).toEqual([]);
  });

  it('diğer işlemler diş diş kapanır', () => {
    expect(getPlanKapanisDisleri({ islem: 'Dolgu', disNo: '16, 26' })).toEqual([16, 26]);
    expect(getPlanKapanisDisleri({ islem: 'Total Protez', disNo: 'Üst Çene' })).toHaveLength(16);
  });
});
