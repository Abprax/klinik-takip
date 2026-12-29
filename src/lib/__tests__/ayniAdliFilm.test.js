import { describe, expect, it } from 'vitest';
import { ayniAdliHastalar, matchPatientName } from '../patientNameMatcher';

const HASTALAR = ['Ayşe Yıldız', 'Ayşe Yıldız (2)', 'Ayşe Demir', 'Mehmet Işık'];

describe('aynı adlı hastaların filmi', () => {
  it('birebir ad yazılsa bile otomatik bağlanmaz, iki aday da önerilir', () => {
    const res = matchPatientName('Ayşe Yıldız', HASTALAR);
    expect(res.action).toBe('review');
    expect(res.ayniAdli).toBe(true);
    expect(res.matchedPatient).toBeNull();
    expect(res.candidates.map((c) => c.hastaAdi)).toEqual(
      expect.arrayContaining(['Ayşe Yıldız', 'Ayşe Yıldız (2)'])
    );
  });

  it('yazım hatalı ad da aynı adlı sayılır', () => {
    const res = matchPatientName('Ayşe Yıldz', HASTALAR);
    expect(res.action).toBe('review');
    expect(res.ayniAdli).toBe(true);
  });

  it('adaşı olmayan hasta otomatik bağlanmaya devam eder', () => {
    const res = matchPatientName('Mehmet Işık', HASTALAR);
    expect(res.action).toBe('auto_match');
    expect(res.matchedPatient).toBe('Mehmet Işık');
    expect(res.ayniAdli).toBe(false);
  });

  it('ı/i farkı aynı ad, büyük/küçük harf farkı aynı hasta sayılır', () => {
    expect(ayniAdliHastalar('Nil Kaya', ['Nil Kaya', 'Nıl Kaya'])).toHaveLength(2);
    expect(ayniAdliHastalar('Mehmet Işık', ['Mehmet Işık', 'mehmet ışık'])).toHaveLength(1);
  });
});
