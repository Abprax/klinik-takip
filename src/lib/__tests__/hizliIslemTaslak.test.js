import { describe, expect, it } from 'vitest';
import {
  arsivYamasi,
  bosTaslak,
  islemHatasi,
  islemKaydi,
  islemSorulari,
  kayitMesaji,
  yeniTaslak,
} from '../../components/hizliIslemTaslak';
import { DEFAULT_TARIFE } from '../procedureCatalog';

// Uygulamadaki tarife biçimi; kanal dolumunun primi var
const TARIFE = DEFAULT_TARIFE.map((x) => ({
  islemAdi: x.islem_adi,
  kategori: x.kategori,
  birimPrim: /kanal dolumu/i.test(x.islem_adi) ? 500 : x.birim_prim,
  hastaUcreti: x.hasta_ucreti,
}));

const ortak = {
  hasta: 'Deneme Hasta',
  kayitsiz: false,
  doktorId: 'd1',
  tarih: '2026-12-27',
  saat: '10:00 - 10:30',
  tarihBelirsiz: false,
  anamnez: false,
  arsiv: false,
  isAdmin: true,
  tarife: TARIFE,
  doctors: [{ id: 'd1' }],
  records: [],
  recordsLoading: false,
};
const t = (islem, disNo = '', ek = {}) => ({ ...yeniTaslak(), islem, disNo, ...ek });
const KANAL = DEFAULT_TARIFE.find((x) => /kanal dolumu/i.test(x.islem_adi)).islem_adi;
const USTU = DEFAULT_TARIFE.find((x) => /kanal üstü dolgu/i.test(x.islem_adi)).islem_adi;
const IMPLANT = 'İmplant Yerleştirme';

describe('işlem ekle: birden çok işlem', () => {
  it('her işlem ayrı kayıttır; gün, saat, hekim ve hasta ortaktır', () => {
    const a = islemKaydi(t('Detertraj', '', { primsiz: true, birimUcret: 100 }), ortak);
    const b = islemKaydi(t(KANAL, '16', { birimUcret: 250, planItemId: 'p1' }), ortak);
    for (const k of [a, b]) {
      expect(k).toMatchObject({ tarih: '2026-12-27', saat: '10:00 - 10:30', hasta: 'Deneme Hasta', doktorId: 'd1' });
    }
    expect(a).toMatchObject({ primsiz: true, birimUcret: 100, planItemId: undefined });
    expect(b).toMatchObject({ primsiz: false, birimUcret: 250, disNo: '16', planItemId: 'p1' });
  });

  it('aynı işlem iki kez eklenmez', () => {
    const liste = [t(KANAL, '16'), t(KANAL, '26')];
    expect(islemHatasi(liste, 1, ortak)).toMatch(/zaten eklendi/);
  });

  it('kanal dolumu ve kanal üstü dolgu birlikte girilir, dolgu primi ikinci kez yazılmaz', () => {
    const kanal = t(KANAL, '16');
    const dolgu = t(USTU, '16');
    expect(islemHatasi([dolgu], 0, ortak)).not.toBe('');
    expect(islemHatasi([kanal, dolgu], 1, ortak)).toBe('');
    expect(islemSorulari(kanal, ortak).toplamPrim).toBeGreaterThan(0);
    expect(islemSorulari(dolgu, ortak, [kanal]).toplamPrim).toBe(0);
    // Kanal sonra kaydedilecekse dolgunun dayanağı yoktur
    expect(islemHatasi([dolgu, kanal], 0, ortak)).not.toBe('');
  });

  it('ortak seçim değişince her işlem yeniden denetlenir', () => {
    const implant = t(IMPLANT, '36');
    expect(islemHatasi([implant], 0, { ...ortak, anamnez: true })).toBe('');
    expect(islemHatasi([implant], 0, ortak)).toMatch(/Dikiş/);
    const tamam = { ...implant, dikis: { answer: 'Hayır', doktorId: '' }, baslik: { answer: 'Evet', haric: [] } };
    expect(islemHatasi([tamam], 0, ortak)).toBe('');
    expect(islemKaydi(tamam, ortak).baslik).toEqual({ answer: 'Evet', haric: [] });
    // Doktor hesabına başlık sorulmaz
    expect(islemKaydi(tamam, { ...ortak, isAdmin: false }).baslik).toBeNull();
  });

  it('arşiv: primsiz, saatsiz, labsız; kapanınca prim ve ücret geri gelir', () => {
    const kanal = t(KANAL, '16', { birimUcret: 250 });
    const arsivli = { ...kanal, ...arsivYamasi(kanal, true, TARIFE) };
    expect(islemKaydi(arsivli, { ...ortak, arsiv: true })).toMatchObject({ primsiz: true, saat: '', labAction: '', birimUcret: 0 });
    expect(arsivYamasi(arsivli, false, TARIFE)).toMatchObject({ primsiz: false, labAction: 'done' });
    // Anamnez, arşiv seçimini ezer
    expect(islemKaydi(kanal, { ...ortak, arsiv: true, anamnez: true })).toMatchObject({ arsiv: false, anamnez: true });
  });

  it('boş işlem ve sonuç mesajı', () => {
    expect(bosTaslak(yeniTaslak())).toBe(true);
    expect(bosTaslak(t('', '16'))).toBe(false);
    const res = (message) => ({ message });
    expect(kayitMesaji([{ islem: 'A', res: res('Diş 16 eklendi.') }])).toBe('Diş 16 eklendi.');
    expect(
      kayitMesaji([
        { islem: 'A', res: res('İşlem başarıyla kaydedildi.') },
        { islem: 'B', res: res('İşlem başarıyla kaydedildi. Dikiş kaydı eklendi.') },
      ])
    ).toBe('2 işlem kaydedildi. B: Dikiş kaydı eklendi.');
  });

  it('geçmiş arşiv implantında iyileşme başlığı sorulur, dikiş sorulmaz', () => {
    const arsiv = { ...ortak, tarih: '2026-05-05', arsiv: true };
    const implant = t(IMPLANT, '24, 26, 27');
    expect(islemSorulari(implant, arsiv)).toMatchObject({ showBaslik: true, showDikis: false });
    expect(islemHatasi([implant], 0, arsiv)).toMatch(/İyileşme başlığı/);
    const baslik = { answer: 'Evet', haric: ['24'] };
    expect(islemHatasi([{ ...implant, baslik }], 0, arsiv)).toBe('');
    expect(islemKaydi({ ...implant, baslik }, arsiv)).toMatchObject({ arsiv: true, baslik, dikis: null });
    expect(islemSorulari(implant, { ...arsiv, anamnez: true }).showBaslik).toBe(false);
    expect(islemSorulari(implant, { ...arsiv, tarihBelirsiz: true }).showBaslik).toBe(false);
  });
});
