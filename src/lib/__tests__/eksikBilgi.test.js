import { describe, expect, it } from 'vitest';
import {
  alanDenetle,
  dogumCoz,
  dogumGirisiBicimle,
  eksikAlanlar,
  eksikListesi,
  eksikSayilari,
  girisBicimle,
  girisDegeri,
  tcSaglamasiDogru,
} from '../eksikBilgi.js';

const bugunIso = '2026-12-25';
const h = (hastaAdi, ek = {}) => ({
  id: hastaAdi, hastaAdi, protokolNo: '', tcNo: '', dogumTarihi: '', telefon: '', gelen: false, sonTarih: '', ...ek,
});
const TAM = { protokolNo: '4821', tcNo: '10000000146', dogumTarihi: '1987-03-05', telefon: '0532 111 22 33' };
const denetle = (alan, giris, hasta = h('Ali'), hastalar = []) => alanDenetle(alan, giris, { hasta, hastalar, bugunIso });

describe('giriş biçimleri', () => {
  it('doğum tarihi rakamla da noktayla da yazılır', () => {
    expect(dogumGirisiBicimle('05031987')).toBe('05.03.1987');
    expect(dogumGirisiBicimle('5.3.1987')).toBe('05.03.1987');
    expect(dogumGirisiBicimle('5/3/1987')).toBe('05.03.1987');
    expect(dogumGirisiBicimle('1987-03-05')).toBe('05.03.1987');
    expect(dogumGirisiBicimle('050319875')).toBe('05.03.1987');
  });
  it('yazarken ve silerken kutu takılmaz', () => {
    const yaz = [...'05031987'].reduce((s, c) => dogumGirisiBicimle(s + c), '');
    expect(yaz).toBe('05.03.1987');
    let s = yaz;
    for (let i = 0; i < 12 && s; i += 1) s = dogumGirisiBicimle(s.slice(0, -1));
    expect(s).toBe('');
  });
  it('kayıtlı değer kutuda okunur biçimde görünür', () => {
    expect(girisDegeri('dogumTarihi', '1987-03-05')).toBe('05.03.1987');
    expect(girisDegeri('dogumTarihi', '')).toBe('');
    expect(girisBicimle('tcNo', '100 000 001 46x')).toBe('10000000146');
  });
});

describe('denetim', () => {
  it('TC sağlaması', () => {
    expect(tcSaglamasiDogru('10000000146')).toBe(true);
    expect(tcSaglamasiDogru('10000000145')).toBe(false);
    expect(tcSaglamasiDogru('00000000000')).toBe(false);
  });
  it('eksik TC kaydedilmez, kurala uymayan TC uyarıyla kaydedilir', () => {
    expect(denetle('tcNo', '1000000014')).toMatchObject({ degisti: false, deger: '' });
    expect(denetle('tcNo', '1000000014').hata).not.toBe('');
    expect(denetle('tcNo', '10000000145')).toMatchObject({ degisti: true, deger: '10000000145', hata: '' });
    expect(denetle('tcNo', '10000000145').uyari).not.toBe('');
    expect(denetle('tcNo', '10000000146')).toEqual({ degisti: true, deger: '10000000146', hata: '', uyari: '' });
  });
  it('olmayan, ileri veya yarım tarih kaydedilmez', () => {
    expect(dogumCoz('05.03.1987', bugunIso)).toEqual({ iso: '1987-03-05', hata: '' });
    expect(dogumCoz('29.02.2024', bugunIso).iso).toBe('2024-02-29');
    ['31.02.1987', '05.13.1987', '05.03.19', '05.03.0987', '26.12.2026', ''].forEach((t) =>
      expect(dogumCoz(t, bugunIso).hata).not.toBe('')
    );
  });
  it('yarım telefon kaydedilmez, sabit hat uyarıyla kaydedilir', () => {
    expect(denetle('telefon', '0532 111 22 3').hata).not.toBe('');
    expect(denetle('telefon', '0532 111 22 33')).toMatchObject({ degisti: true, hata: '', uyari: '' });
    const sabit = denetle('telefon', '0212 111 22 33');
    expect(sabit).toMatchObject({ degisti: true, hata: '' });
    expect(sabit.uyari).not.toBe('');
    expect(denetle('telefon', '+491701234567')).toMatchObject({ degisti: true, hata: '', uyari: '' });
  });
  it('başka hastadaki dosya no ve TC için o hastanın adını söyler', () => {
    const veli = h('Veli', TAM);
    expect(denetle('protokolNo', '4821', h('Ali'), [veli]).uyari).toContain('Veli');
    expect(denetle('tcNo', '10000000146', h('Ali'), [veli]).uyari).toContain('Veli');
    expect(denetle('telefon', '0532 111 22 33', h('Ali'), [veli]).uyari).toBe('');
    expect(denetle('protokolNo', '4822', veli, [veli])).toMatchObject({ degisti: true, uyari: '' });
  });
  it('dolu bilgi boşaltılarak silinmez, aynı değer değişiklik sayılmaz', () => {
    const veli = h('Veli', TAM);
    expect(denetle('telefon', '', veli)).toMatchObject({ degisti: false, deger: TAM.telefon });
    expect(denetle('dogumTarihi', '05.03.1987', veli).degisti).toBe(false);
  });
});

describe('liste', () => {
  const liste = [
    h('Şükrü Işık', { gelen: true, sonTarih: '2026-12-01' }),
    h('Ayşe Kaya', { telefon: '0532 111 22 33', gelen: true, sonTarih: '2026-12-20' }),
    h('Tam Hasta', { ...TAM, gelen: true, sonTarih: '2026-12-24' }),
    h('Kayahan Demir', { protokolNo: '3001' }),
  ];
  const adlar = (secenek) => eksikListesi(liste, secenek).map((x) => x.hastaAdi);

  it('eksikleri son gelene göre sıralar, süzgeç ve sayılar tutarlıdır', () => {
    expect(eksikAlanlar(liste[1])).toEqual(['protokolNo', 'tcNo', 'dogumTarihi']);
    expect(adlar()).toEqual(['Ayşe Kaya', 'Şükrü Işık', 'Kayahan Demir']);
    expect(adlar({ yalnizGelen: true })).toEqual(['Ayşe Kaya', 'Şükrü Işık']);
    expect(adlar({ suzgec: 'telefon' })).toEqual(['Şükrü Işık', 'Kayahan Demir']);
    expect(eksikSayilari(liste)).toEqual({ tumu: 3, protokolNo: 2, tcNo: 3, dogumTarihi: 3, telefon: 2, toplam: 4, tam: 1 });
    expect(eksikSayilari(liste, { yalnizGelen: true })).toMatchObject({ tumu: 2, toplam: 3, tam: 1 });
  });
  it('arama süzgece takılmaz ve Türkçe harf ayırmaz', () => {
    expect(adlar({ arama: 'sukru isik', suzgec: 'telefon', yalnizGelen: true })).toEqual(['Şükrü Işık']);
    expect(adlar({ arama: 'TAM', yalnizGelen: true })).toEqual(['Tam Hasta']);
    expect(adlar({ arama: 'kaya' })).toEqual(['Kayahan Demir', 'Ayşe Kaya']);
    expect(adlar({ arama: '3001' })).toEqual(['Kayahan Demir']);
    expect(adlar({ arama: '0532 111' })).toEqual(['Ayşe Kaya', 'Tam Hasta']);
  });
  it('az önce tamamlanan satır listede kalır', () => {
    expect(adlar({ acikKalan: new Set(['Tam Hasta']) })[0]).toBe('Tam Hasta');
  });
});
