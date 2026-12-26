import { describe, expect, it } from 'vitest';
import { IMPLANT_BRANDS } from '../constants';
import { getImplantBrandList } from '../procedureCatalog';

describe('implant markaları', () => {
  it('Macros seçilebilir, "Diğer" en sondadır ve iki liste aynı markaları içerir', () => {
    const liste = getImplantBrandList([]);
    expect(liste).toContain('Macros');
    expect(liste.at(-1)).toBe('Diğer');
    expect([...liste].sort()).toEqual([...IMPLANT_BRANDS].sort());
  });
});
