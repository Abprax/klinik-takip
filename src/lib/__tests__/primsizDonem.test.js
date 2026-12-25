import { describe, it, expect } from 'vitest';
import { hekimPrimsizDonemde, primsizDonemde } from '../primsizDonem.js';

describe('primsiz dönem', () => {
  const acikUclu = { baslangic: '2026-12-24', bitis: '' };
  const bastanBeri = { baslangic: '', bitis: '2026-11-30' };

  it('dönemi olmayan hekim primlidir', () => {
    expect(primsizDonemde(null, '2026-12-25')).toBe(false);
  });

  it('açık uçlu dönem başlangıç günüyle başlar, bitmez', () => {
    expect(primsizDonemde(acikUclu, '2026-12-23')).toBe(false);
    expect(primsizDonemde(acikUclu, '2026-12-24')).toBe(true);
    expect(primsizDonemde(acikUclu, '2030-01-01')).toBe(true);
  });

  it('başlangıcı boş dönem bitiş gününü de kapsar', () => {
    expect(primsizDonemde(bastanBeri, '2020-01-01')).toBe(true);
    expect(primsizDonemde(bastanBeri, '2026-11-30')).toBe(true);
    expect(primsizDonemde(bastanBeri, '2026-12-01')).toBe(false);
  });

  it('tarihi belirsiz kayıtta girildiği gün esas alınır', () => {
    expect(primsizDonemde(acikUclu, 'Belirsiz', '2026-12-20T12:00:00Z')).toBe(false);
    expect(primsizDonemde(acikUclu, 'Belirsiz', '2026-12-26T12:00:00Z')).toBe(true);
  });

  it('yalnızca dönemi olan hekimi etkiler', () => {
    const doctors = [{ id: 'a', primsizDonem: acikUclu }, { id: 'b', primsizDonem: null }];
    expect(hekimPrimsizDonemde(doctors, 'a', '2026-12-25')).toBe(true);
    expect(hekimPrimsizDonemde(doctors, 'b', '2026-12-25')).toBe(false);
    expect(hekimPrimsizDonemde(doctors, '', '2026-12-25')).toBe(false);
  });
});
