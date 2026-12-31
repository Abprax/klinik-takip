// AYNI RANDEVUDA BİRDEN ÇOK İŞLEM
// Bir randevuda yapılacak her işlem `randevular` tablosunda ayrı satırdır: gün, saat, hasta ve hekim ortaktır,
// işlem / diş / not satıra özeldir. Prim, orto, cerrahi, protez ve lab akışları tek işlemli satırla çalışmaya
// devam eder. Buradaki kurallar "hangi satır, hangi işlem kaydına ait" sorusunu yanıtlar.
import { cekimSorulur, isCekim, isSutur } from './cerrahi';
import { parseTimeRange } from './utils';

const kucuk = (v) => String(v || '').trim().toLocaleLowerCase('tr-TR');
export const ayniIslem = (a, b) => Boolean(kucuk(a)) && kucuk(a) === kucuk(b);

/** Kayıt, immediat implantla birlikte eklenen çekim mi? (kendi randevu satırı yoktur, hekimi farklı olabilir) */
export const immediatCekimi = (kayitIslem, randevuIslem) => cekimSorulur(randevuIslem) && isCekim(kayitIslem);

/** Aynı randevunun henüz yapılmamış öteki işlemleri (aynı gün, saat, hasta ve hekim). */
export function planliKardesler(appt, randevular = []) {
  if (!appt?.tarih || !appt?.baslangicSaati || !kucuk(appt.hasta)) return [];
  return randevular.filter(
    (a) =>
      String(a.id) !== String(appt.id || '') &&
      a.durum === 'Planlandı' &&
      a.tarih === appt.tarih &&
      a.baslangicSaati === appt.baslangicSaati &&
      (a.doktorId || '') === (appt.doktorId || '') &&
      kucuk(a.hasta) === kucuk(appt.hasta)
  );
}

/**
 * Randevu satırına bağlı işlem kayıtları. Satırlar veritabanı biçimindedir (baslangic_saati, saat ...).
 * kardesVar: aynı saatte aynı hastanın başka randevu satırı var. O zaman yalnızca aynı işlemli kayıt bu satıra
 * aittir; ötekiler kardeş satırındır. tamamlanmis: satır "Tamamlandı" ise tek başına olduğu saatteki,
 * işlemi sonradan değişmiş kayıtlar da ona aittir.
 */
export function randevuKayitlari(appt, kayitlar = [], { kardesVar = false, tamamlanmis = true, dikisSorulan = false } = {}) {
  const bas = String(appt?.baslangic_saati || '').trim();
  const bit = String(appt?.bitis_saati || '').trim();
  if (!bas) return [];
  const saattekiler = kayitlar.filter((r) => {
    if (kucuk(r.hasta) !== kucuk(appt.hasta)) return false;
    const p = parseTimeRange(r.saat || '');
    if (p.start !== bas) return false;
    return bit && p.end ? p.end === bit : true;
  });
  const ayni = saattekiler.filter((r) => ayniIslem(r.islem, appt.islem));
  if (ayni.length > 0) {
    // İşlemin arkasına eklenen dikiş ve çekim kaydı da randevuyla birlikte hareket eder
    const ekler = kardesVar
      ? []
      : saattekiler.filter(
          (r) => !ayni.includes(r) && ((dikisSorulan && isSutur(r.islem)) || immediatCekimi(r.islem, appt.islem))
        );
    return [...ayni, ...ekler];
  }
  return tamamlanmis && !kardesVar ? saattekiler : [];
}

/**
 * Kaydedilen işlemin yazılacağı randevu satırı; yoksa undefined (yeni satır açılır).
 * satirlar: aynı hastanın aynı saatteki randevu satırları (veritabanı biçimi).
 * rec.randevuId: işlem belirli bir randevudan ("Geldi") girildiyse o satır.
 * rec.yalnizAyniIslem: işlem başka bir işlemin devamıdır, planlı satırın üzerine yazılmaz.
 */
export function kaydinRandevusu(rec, satirlar = []) {
  const islemli = (islem) => satirlar.find((a) => ayniIslem(a.islem, islem));
  const tek = satirlar.length === 1 ? satirlar[0] : undefined;
  if (rec.isUpdate) return islemli(rec.oldIslem) || islemli(rec.islem) || tek;

  const acik = (a) => Boolean(a) && String(a.durum || '').trim() !== 'Tamamlandı';
  const secilen = rec.randevuId ? satirlar.find((a) => String(a.id) === String(rec.randevuId)) : undefined;
  return (
    islemli(rec.islem) ||
    // Planlanandan farklı işlem yapıldı: planlı satır yapılan işleme döner
    (acik(secilen) ? secilen : undefined) ||
    // Aynı saatte başka işlem de varsa hangisinin yerine yapıldığı bilinemez, hiçbirinin üzerine yazılmaz
    (!rec.randevuId && !rec.yalnizAyniIslem && acik(tek) ? tek : undefined)
  );
}

/**
 * Tarihi veya hastası değişen kaydın eski günde kalan "Tamamlandı" satırı; yoksa undefined.
 * satirlar / kayitlar: eski günün randevu satırları ve işlem kayıtları (veritabanı biçimi).
 * MacroDental'den gelen satır klinikteki randevunun kendisidir, ona dokunulmaz.
 */
export function eskiGundeKalanRandevu(rec, satirlar = [], kayitlar = []) {
  const bas = parseTimeRange(rec.oldSaat || '').start;
  const islem = rec.oldIslem || rec.islem;
  const hasta = kucuk(rec.oldHasta || rec.hasta);
  if (!bas) return undefined;
  const baskaKayitVar = kayitlar.some(
    (k) =>
      String(k.id) !== String(rec.id) &&
      kucuk(k.hasta) === hasta &&
      ayniIslem(k.islem, islem) &&
      parseTimeRange(k.saat || '').start === bas
  );
  if (baskaKayitVar) return undefined;
  return satirlar.find(
    (a) =>
      kucuk(a.hasta) === hasta &&
      ayniIslem(a.islem, islem) &&
      String(a.baslangic_saati || '').trim() === bas &&
      String(a.durum || '').trim() === 'Tamamlandı' &&
      !a.macrodental_id
  );
}
