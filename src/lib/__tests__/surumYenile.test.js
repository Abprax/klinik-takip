import { describe, it, expect } from 'vitest';
import { sonrakiYenileme } from '../surumYenile.js';

const depo = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
};

describe('yeni sürümde otomatik yenileme', () => {
  it('artan beklemeyle üç kez dener, sonra durur', () => {
    const s = depo();
    expect([0, 1000, 5000, 14000].map((t) => sonrakiYenileme(s, 1e6 + t))).toEqual([0, 3000, 8000, null]);
  });

  it('bir dakika sonra (sonraki yayında) baştan başlar', () => {
    const s = depo();
    for (let i = 0; i < 4; i += 1) sonrakiYenileme(s, 1e6 + i);
    expect(sonrakiYenileme(s, 1e6 + 61000)).toBe(0);
  });
});
