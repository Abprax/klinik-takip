import { describe, expect, it } from 'vitest';
import { kaydinRandevusu, planliKardesler, randevuKayitlari } from '../randevuIslemleri';

const appt = (o = {}) => ({
  id: 'a',
  tarih: '2026-12-28',
  baslangicSaati: '10:00',
  hasta: 'Işıl Yıldız',
  doktorId: 'd1',
  durum: 'Planlandı',
  islem: 'Çekim',
  ...o,
});
const satir = (o = {}) => ({
  id: 'a',
  baslangic_saati: '10:00',
  bitis_saati: '10:30',
  hasta: 'Işıl Yıldız',
  islem: 'Çekim',
  durum: 'Planlandı',
  ...o,
});
const kayit = (o = {}) => ({ id: 'k1', hasta: 'Işıl Yıldız', saat: '10:00 - 10:30', islem: 'Çekim', ...o });
const ids = (l) => l.map((x) => x.id);

describe('planliKardesler', () => {
  it('aynı gün, saat, hasta ve hekimdeki planlı satırları bulur', () => {
    const liste = [
      appt(),
      appt({ id: 'b', islem: 'Kompozit Dolgu', hasta: 'IŞIL YILDIZ' }),
      appt({ id: 'c', durum: 'Tamamlandı' }),
      appt({ id: 'd', baslangicSaati: '11:00' }),
      appt({ id: 'e', doktorId: 'd2' }),
      appt({ id: 'f', hasta: 'Başka Hasta' }),
      appt({ id: 'g', tarih: '2026-12-29' }),
    ];
    expect(ids(planliKardesler(appt(), liste))).toEqual(['b']);
  });
  it('hastası veya saati olmayan randevunun kardeşi yoktur', () => {
    expect(planliKardesler(appt({ hasta: '' }), [appt({ id: 'b', hasta: '' })])).toEqual([]);
    expect(planliKardesler(null, [appt()])).toEqual([]);
  });
});

describe('randevuKayitlari', () => {
  it('kardeş satır varsa yalnızca kendi işleminin kaydı bağlıdır', () => {
    const kayitlar = [kayit(), kayit({ id: 'k2', islem: 'Kompozit Dolgu' })];
    expect(ids(randevuKayitlari(satir(), kayitlar, { kardesVar: true }))).toEqual(['k1']);
  });
  it('yapılmamış işlem düzenlenince kardeşin kaydına dokunulmaz', () => {
    const kayitlar = [kayit()];
    const planli = satir({ id: 'b', islem: 'Kompozit Dolgu' });
    expect(randevuKayitlari(planli, kayitlar, { kardesVar: true, tamamlanmis: false })).toEqual([]);
    expect(randevuKayitlari(planli, kayitlar, { kardesVar: false, tamamlanmis: false })).toEqual([]);
  });
  it('tek satırlı tamamlanmış randevuda işlemi değişmiş kayıt da bağlıdır', () => {
    expect(ids(randevuKayitlari(satir(), [kayit({ islem: 'Kök Artığı / Komplike Çekim' })]))).toEqual(['k1']);
  });
  it('dikiş kaydı ameliyat randevusuyla birlikte döner, kardeş varsa dönmez', () => {
    const kayitlar = [kayit(), kayit({ id: 's', islem: 'Sütür Atma' })];
    expect(ids(randevuKayitlari(satir(), kayitlar, { dikisSorulan: true }))).toEqual(['k1', 's']);
    expect(ids(randevuKayitlari(satir(), kayitlar, { dikisSorulan: true, kardesVar: true }))).toEqual(['k1']);
  });
  it('başka saatin ve hastanın kaydı bağlı değildir', () => {
    const kayitlar = [kayit({ saat: '11:00 - 11:30' }), kayit({ saat: '10:00 - 11:00' }), kayit({ hasta: 'Başka' }), kayit({ saat: '' })];
    expect(randevuKayitlari(satir(), kayitlar)).toEqual([]);
  });
});

describe('kaydinRandevusu', () => {
  const cekim = satir();
  const dolgu = satir({ id: 'b', islem: 'Kompozit Dolgu' });

  it('aynı işlemli satırı seçer', () => {
    expect(kaydinRandevusu({ islem: 'KOMPOZİT DOLGU' }, [cekim, dolgu])).toBe(dolgu);
  });
  it('tek planlı satır yapılan işleme döner, tamamlanmış satırın üzerine yazılmaz', () => {
    expect(kaydinRandevusu({ islem: 'Detertraj' }, [cekim])).toBe(cekim);
    expect(kaydinRandevusu({ islem: 'Detertraj' }, [satir({ durum: 'Tamamlandı' })])).toBeUndefined();
  });
  it('birden çok işlem varken farklı işlem hiçbirinin üzerine yazılmaz', () => {
    expect(kaydinRandevusu({ islem: 'Detertraj' }, [cekim, dolgu])).toBeUndefined();
    expect(kaydinRandevusu({ islem: 'Detertraj' }, [satir({ durum: 'Tamamlandı' }), dolgu])).toBeUndefined();
  });
  it('randevudan girilen farklı işlem yalnızca o randevuyu değiştirir', () => {
    expect(kaydinRandevusu({ islem: 'Detertraj', randevuId: 'b' }, [cekim, dolgu])).toBe(dolgu);
    expect(
      kaydinRandevusu({ islem: 'Membran', randevuId: 'a' }, [satir({ durum: 'Tamamlandı' }), dolgu])
    ).toBeUndefined();
  });
  it('devam kaydı (dentin sonrası teslim) planlı satırı değiştirmez', () => {
    expect(kaydinRandevusu({ islem: 'Teslim', yalnizAyniIslem: true }, [dolgu])).toBeUndefined();
  });
  it('düzenlenen kayıt kendi satırını eski işlem adıyla bulur', () => {
    const rec = { islem: 'Kanal Dolumu', oldIslem: 'Kompozit Dolgu', isUpdate: true };
    expect(kaydinRandevusu(rec, [cekim, dolgu])).toBe(dolgu);
    expect(kaydinRandevusu({ ...rec, oldIslem: 'Yok' }, [cekim, dolgu])).toBeUndefined();
    expect(kaydinRandevusu({ ...rec, oldIslem: 'Yok' }, [cekim])).toBe(cekim);
  });
});
