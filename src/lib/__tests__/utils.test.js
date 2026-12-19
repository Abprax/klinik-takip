import { describe, it, expect } from 'vitest';
import {
  formatTL,
  formatDateTR,
  formatDateTimeTR,
  toTimeHHMM,
  toIsoDateLocal,
  isPreviousMonthOrEarlier,
  parseIsoDateLocal,
  addDaysIso,
  getMondayOfWeek,
  timeToMinutes,
  minutesToTime,
  addMinutesToTime,
  getNearest15MinSlot,
  parseTimeRange,
  parseSortTime,
  sortRecordsByDateDesc,
  findTariffItem,
  findTariffPrice,
  findTariffFee,
  getProtezTariffKey,
  getProtezDeliveryUnitPrim,
  getProtezDeliveryUnitFee,
  getDisSimantasyonUnitPrim,
  getProcedureUnitPrim,
  isAnteriorTooth,
  isToothBasedPrimProcedure,
  getToothBasedUnitPrim,
  getProcedureDefaultFee,
  hasPrimsizTag,
  stripPrimsizTag,
  addPrimsizTag,
} from '../utils.js';

describe('formatTL', () => {
  it('pozitif, sıfır, negatif ve kuruşlu tutarları Türkçe biçimlendirir', () => {
    expect(formatTL(0)).toBe('0 ₺');
    expect(formatTL(1500)).toBe('1.500 ₺');
    expect(formatTL(1234.56)).toBe('1.234,56 ₺');
    expect(formatTL(1234.567)).toBe('1.234,57 ₺');
    expect(formatTL(-250.5)).toBe('-250,5 ₺');
  });

  it('null / undefined / boş string için 0 ₺ döner', () => {
    expect(formatTL(null)).toBe('0 ₺');
    expect(formatTL(undefined)).toBe('0 ₺');
    expect(formatTL('')).toBe('0 ₺');
    expect(formatTL(NaN)).toBe('0 ₺');
  });

  // HATA: Number('abc' || 0) -> NaN, "NaN ₺" döndürüyor.
  it.fails('sayısal olmayan string girdide NaN ₺ üretmez', () => {
    expect(formatTL('abc')).toBe('0 ₺');
  });
});

describe('tarih ve saat fonksiyonları', () => {
  it('formatDateTR ISO tarihi GG.AA.YYYY biçimine çevirir ve özel durumları işler', () => {
    expect(formatDateTR('2026-03-05')).toBe('05.03.2026');
    expect(formatDateTR('2026-03-05T14:30:00Z')).toBe('05.03.2026');
    expect(formatDateTR('2026-03-05', '[Tarih Belirsiz]')).toBe('Tarih Belirsiz');
    expect(formatDateTR('Belirsiz')).toBe('Tarih Belirsiz');
    expect(formatDateTR('Tarih Belirsiz')).toBe('Tarih Belirsiz');
    expect(formatDateTR('')).toBe('');
    expect(formatDateTR(null)).toBe('');
    expect(formatDateTR('2026')).toBe('2026');
  });

  it('formatDateTimeTR tarih ve saati birleştirir', () => {
    expect(formatDateTimeTR('2026-03-05', '09:30:00')).toBe('05.03.2026 09:30');
    expect(formatDateTimeTR('2026-03-05', '')).toBe('05.03.2026');
    expect(formatDateTimeTR('2026-03-05', '09:30', '[Tarih Belirsiz]')).toBe('Tarih Belirsiz');
    expect(formatDateTimeTR('', '09:30')).toBe('');
  });

  it('toTimeHHMM ve toIsoDateLocal sıfır dolgulu yerel biçim üretir', () => {
    const d = new Date(2026, 2, 5, 8, 7);
    expect(toTimeHHMM(d)).toBe('08:07');
    expect(toIsoDateLocal(d)).toBe('2026-03-05');
  });

  it('isPreviousMonthOrEarlier önceki ayı ve geçersiz girdileri ayırt eder', () => {
    const ref = new Date(2026, 2, 15); // 2026-03-15
    expect(isPreviousMonthOrEarlier('2026-02-28', ref)).toBe(true);
    expect(isPreviousMonthOrEarlier('2025-12-31', ref)).toBe(true);
    expect(isPreviousMonthOrEarlier('2026-03-01', ref)).toBe(false);
    expect(isPreviousMonthOrEarlier('2026-04-01', ref)).toBe(false);
    expect(isPreviousMonthOrEarlier('', ref)).toBe(false);
    expect(isPreviousMonthOrEarlier(null, ref)).toBe(false);
  });

  it('parseIsoDateLocal, addDaysIso ve getMondayOfWeek ay/yıl sınırlarını aşar', () => {
    const d = parseIsoDateLocal('2024-02-28');
    expect(d.getFullYear()).toBe(2024);
    expect(d.getMonth()).toBe(1);
    expect(d.getDate()).toBe(28);

    expect(addDaysIso('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDaysIso('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDaysIso('2026-01-01', -1)).toBe('2025-12-31');

    // 2026-03-08 Pazar → Pazartesi 2026-03-02; 2026-03-02 Pazartesi → kendisi
    expect(getMondayOfWeek('2026-03-08')).toBe('2026-03-02');
    expect(getMondayOfWeek('2026-03-02')).toBe('2026-03-02');
    expect(getMondayOfWeek('2026-03-04')).toBe('2026-03-02');
  });

  it('timeToMinutes ve minutesToTime saat dönüşümü yapar', () => {
    expect(timeToMinutes('09:30')).toBe(570);
    expect(timeToMinutes('00:00')).toBe(0);
    expect(timeToMinutes('')).toBeNaN();
    expect(timeToMinutes(null)).toBeNaN();
    expect(timeToMinutes('abc')).toBeNaN();

    expect(minutesToTime(570)).toBe('09:30');
    expect(minutesToTime(1440)).toBe('00:00');
  });

  // HATA: minutesToTime negatif dakikada "-1:-15" üretiyor.
  it.fails('minutesToTime negatif dakikada geçerli HH:MM üretir', () => {
    expect(minutesToTime(-15)).toBe('23:45');
  });

  it('addMinutesToTime dakikayı ekler, geçersiz biçimde boş döner', () => {
    expect(addMinutesToTime('09:30', 45)).toBe('10:15');
    expect(addMinutesToTime('23:45', 30)).toBe('00:15');
    expect(addMinutesToTime('9:30', 30)).toBe('');
    expect(addMinutesToTime('', 30)).toBe('');
  });

  // HATA: (Number(addMins) || 30) yüzünden addMins=0 verildiğinde 30 dakika ekleniyor.
  it.fails('addMinutesToTime 0 dakika eklediğinde saati değiştirmez', () => {
    expect(addMinutesToTime('10:00', 0)).toBe('10:00');
  });

  it('getNearest15MinSlot en yakın 15 dk slota yuvarlar ve mesai sınırına kısıtlar', () => {
    expect(getNearest15MinSlot(new Date(2026, 0, 1, 10, 8))).toBe('10:15');
    expect(getNearest15MinSlot(new Date(2026, 0, 1, 10, 7))).toBe('10:00');
    expect(getNearest15MinSlot(new Date(2026, 0, 1, 6, 0))).toBe('08:30');
    expect(getNearest15MinSlot(new Date(2026, 0, 1, 23, 0))).toBe('21:30');
  });

  it('parseTimeRange ve parseSortTime tek saat ve aralığı ayrıştırır', () => {
    expect(parseTimeRange('09:00-09:45')).toEqual({ start: '09:00', end: '09:45' });
    expect(parseTimeRange('09:00')).toEqual({ start: '09:00', end: '09:30' });
    expect(parseTimeRange('')).toEqual({ start: '', end: '' });
    expect(parseSortTime('09:15-10:00')).toBe(555);
    expect(parseSortTime('')).toBe(-1);
  });

  it('sortRecordsByDateDesc yeniyi üste, tarihi belirsizleri en alta koyar', () => {
    const recs = [
      { id: 'belirsiz', tarih: 'Belirsiz' },
      { id: 'eski', tarih: '2026-01-01', saat: '10:00' },
      { id: 'yeni-sabah', tarih: '2026-02-01', saat: '09:00' },
      { id: 'yeni-ogle', tarih: '2026-02-01', saat: '12:00' },
    ];
    expect([...recs].sort(sortRecordsByDateDesc).map((r) => r.id)).toEqual([
      'yeni-ogle',
      'yeni-sabah',
      'eski',
      'belirsiz',
    ]);
  });
});

describe('tarife, prim ve hasta ücreti fonksiyonları', () => {
  const tarife = [
    { islemAdi: 'Dolgu', birimPrim: 350, hastaUcreti: 1500 },
    { islemAdi: 'Kanal Dolumu', birimPrim: 800, hastaUcreti: 3000 },
    { islemAdi: 'Kanal Tedavisi Yenileme (Retreatment)', birimPrim: 1200, hastaUcreti: 4500 },
    { islemAdi: 'Dış Hasta Simantasyonu', birimPrim: 200, hastaUcreti: 600 },
    { islemAdi: 'Çekim', birimPrim: 400, hastaUcreti: 1200 },
    { islemAdi: 'Çekim — Ön Diş (Anterior)', birimPrim: 250, hastaUcreti: 1000 },
    { islemAdi: 'Zirkon Kron / Köprü', birimPrim: 1000, hastaUcreti: 5000 },
    { islemAdi: 'Total Protez', birimPrim: 2500, hastaUcreti: 12000 },
  ];

  it('findTariffItem, findTariffPrice ve findTariffFee Türkçe harf duyarsız eşleşir', () => {
    expect(findTariffItem(tarife, 'dolgu')?.birimPrim).toBe(350);
    expect(findTariffPrice(tarife, 'DOLGU')).toBe(350);
    expect(findTariffFee(tarife, 'DOLGU')).toBe(1500);
    expect(findTariffItem(tarife, '')).toBeNull();
    expect(findTariffPrice([], 'Olmayan İşlem X')).toBeNull();
    expect(findTariffFee([], 'Olmayan İşlem X')).toBeNull();
  });

  it('getProtezTariffKey protez malzemelerini anahtarlara eşler', () => {
    expect(getProtezTariffKey('Zirkon Kron / Köprü — Teslim')).toBe('Zirkon');
    expect(getProtezTariffKey('Monolitik Zirkon — Ölçü')).toBe('Monolitik Zirkon');
    expect(getProtezTariffKey('Vakumlu Total Protez — Teslim')).toBe('Vakumlu Total');
    expect(getProtezTariffKey('Total Protez — Teslim')).toBe('Total');
    expect(getProtezTariffKey('Parsiyel Protez — Teslim')).toBe('Parsiyel');
    expect(getProtezTariffKey('Gece Plağı — Teslim')).toBe('Gece Plağı');
    expect(getProtezTariffKey('E-max Kron — Teslim')).toBe('E-max / Tam Seramik');
    expect(getProtezTariffKey('Porselen Kron / Köprü — Teslim')).toBe('Porselen');
    expect(getProtezTariffKey('')).toBe('');
  });

  it('getProcedureUnitPrim ve getProcedureDefaultFee ara seanslara 0, teslim aşamasına tarife verir', () => {
    // Kanal ara seansları ve pansuman: 0 prim, 0 ücret
    for (const s of ['Kanal Başlangıcı', 'Kanal Ara Seansı', 'Pansuman', 'Kanal İçi Pansuman']) {
      expect(getProcedureUnitPrim(s, tarife)).toBe(0);
      expect(getProcedureDefaultFee(s, tarife)).toBe(0);
    }

    // Kanal dolumu ve RT
    expect(getProcedureUnitPrim('Kanal Dolumu', tarife)).toBe(800);
    expect(getProcedureDefaultFee('Kanal Dolumu', tarife)).toBe(3000);
    expect(getProcedureUnitPrim('Kanal Dolumu (RT)', tarife)).toBe(1200);
    expect(getProcedureDefaultFee('Kanal Dolumu (RT)', tarife)).toBe(4500);

    // Kanal üstü dolgu tarifede yoksa Dolgu satırına düşer
    expect(getProcedureUnitPrim('Kanal Üstü Dolgu', tarife)).toBe(350);
    expect(getProcedureDefaultFee('Kanal Üstü Dolgu', tarife)).toBe(1500);

    // Dış hasta simantasyonu
    expect(getDisSimantasyonUnitPrim(tarife)).toBe(200);
    expect(getProcedureUnitPrim('Dış Hasta Simantasyonu', tarife)).toBe(200);

    // Protez: prova/ölçü 0, teslim tarifeden
    expect(getProcedureUnitPrim('Zirkon Kron / Köprü — Dentin Prova', tarife)).toBe(0);
    expect(getProcedureDefaultFee('Zirkon Kron / Köprü — Dentin Prova', tarife)).toBe(0);
    expect(getProcedureUnitPrim('Zirkon Kron / Köprü — Teslim (Simantasyon)', tarife)).toBe(1000);
    expect(getProcedureDefaultFee('Zirkon Kron / Köprü — Teslim (Simantasyon)', tarife)).toBe(5000);
    expect(getProtezDeliveryUnitPrim('Total Protez — Teslim', tarife, 'hareketli')).toBe(2500);
    expect(getProtezDeliveryUnitFee('Total Protez — Teslim', tarife, 'hareketli')).toBe(12000);

    // Boş / bilinmeyen işlem
    expect(getProcedureUnitPrim('', tarife)).toBeNull();
    expect(getProcedureUnitPrim(null, tarife)).toBeNull();
    expect(getProcedureDefaultFee('', tarife)).toBe(0);
    expect(getProcedureDefaultFee('Bilinmeyen İşlem Zzz', tarife)).toBe(0);
  });

  it('isAnteriorTooth ve getToothBasedUnitPrim ön/arka diş çekim primini doğru ortalar', () => {
    expect(isAnteriorTooth(11)).toBe(true);
    expect(isAnteriorTooth(23)).toBe(true);
    expect(isAnteriorTooth(52)).toBe(true);
    expect(isAnteriorTooth(14)).toBe(false);
    expect(isAnteriorTooth(48)).toBe(false);

    expect(isToothBasedPrimProcedure('Çekim')).toBe(true);
    expect(isToothBasedPrimProcedure('Dolgu')).toBe(false);

    // 1 ön diş → 250; 1 arka diş → 400
    expect(getToothBasedUnitPrim('Çekim', '11', 1, tarife)).toBe(250);
    expect(getToothBasedUnitPrim('Çekim', '46', 1, tarife)).toBe(400);
    // 1 ön + 2 arka = (250 + 400 + 400) / 3 = 350
    expect(getToothBasedUnitPrim('Çekim', '11, 46, 47', 3, tarife)).toBe(350);
    // 2 ön + 1 arka = (250 + 250 + 400) / 3 = 300
    expect(getToothBasedUnitPrim('Çekim', '11, 21, 36', 3, tarife)).toBe(300);
    // Diş sayısı adetle uyuşmazsa baz prime (400) döner
    expect(getToothBasedUnitPrim('Çekim', '11', 2, tarife)).toBe(400);
    expect(getToothBasedUnitPrim('Çekim', '', 1, tarife)).toBe(400);
    // Ön diş tarife satırı yoksa baz prime döner
    const noAntTarife = tarife.filter((t) => t.islemAdi !== 'Çekim — Ön Diş (Anterior)');
    expect(getToothBasedUnitPrim('Çekim', '11', 1, noAntTarife)).toBe(400);
    // Diğer işlemlerde doğrudan getProcedureUnitPrim sonucu
    expect(getToothBasedUnitPrim('Dolgu', '11', 1, tarife)).toBe(350);
  });

  it('hasPrimsizTag, stripPrimsizTag, addPrimsizTag çalışır', () => {
    expect(hasPrimsizTag('[Primsiz] Kontrol')).toBe(true);
    expect(hasPrimsizTag('Normal not')).toBe(false);
    expect(hasPrimsizTag(null)).toBe(false);
    expect(stripPrimsizTag('[Primsiz] Kontrol')).toBe('Kontrol');
    expect(addPrimsizTag('Kontrol')).toContain('[Primsiz]');
    expect(addPrimsizTag('[Primsiz] Kontrol').match(/\[Primsiz\]/g)?.length).toBe(1);
  });
});
